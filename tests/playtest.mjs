// Headless playtest: drives the real game in Chromium via CDP with real
// keyboard events. A bot casts in the gold ring, strikes the bite, and
// reels by the tension gauge. Run: node tests/playtest.mjs
import { spawn, execSync } from 'node:child_process';
import { globSync } from 'node:fs';

const chrome = globSync(`${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell`)[0];
const server = spawn('node', ['serve.ts', '--port', '18098'], { stdio: 'ignore' });
const browser = spawn(chrome, [
  '--no-sandbox', '--disable-gpu', '--remote-debugging-port=19222',
  '--window-size=1280,860', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch('http://localhost:19222/json')).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('chrome CDP never came up');
}

let id = 0;
const pending = new Map();
const errors = [];
let ws;
function send(method, params = {}) {
  return new Promise((resolve) => {
    const msgId = ++id;
    pending.set(msgId, resolve);
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
}
async function evaluate(expr) {
  const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails).slice(0, 400));
  return res.result?.value;
}
const key = (type, k = ' ') => send('Input.dispatchKeyEvent', {
  type, key: k, code: k === ' ' ? 'Space' : `Key${k.toUpperCase()}`,
  windowsVirtualKeyCode: k === ' ' ? 32 : k.toUpperCase().charCodeAt(0),
});
const state = () => evaluate(`(() => { const G = window.LANTERN_TIDE?.G; return G && {
  screen: G.screen, phase: G.phase, power: G.power,
  tension: G.fight?.tension ?? null, dist: G.fight?.dist ?? null,
  caught: G.run?.caught.length ?? 0, score: G.run?.score ?? 0,
  combo: G.run?.combo ?? 0, timeLeft: G.run?.timeLeft ?? 0,
  cast: G.cast?.id ?? null, hooked: G.hooked?.name ?? null,
}; })()`);

let passed = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'ok' : 'FAIL'} - ${name} ${extra}`);
  if (cond) passed++; else process.exitCode = 1;
};

try {
  await sleep(900);
  ws = new WebSocket(await connect());
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails?.text);
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(msg.params.entry.text);
  });
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Page.navigate', { url: 'http://localhost:18098/?seed=5' });
  await sleep(1600);
  let s = await state();
  check('title screen loads', s?.screen === 'title', JSON.stringify(s));

  await key('keyDown', 'Enter'); await key('keyUp', 'Enter');
  await sleep(300);
  s = await state();
  check('Enter starts a run', s?.screen === 'play' && s?.phase === 'aim', JSON.stringify(s));

  // Bot loop: up to 5 casts or until 2 fish landed.
  let casts = 0;
  while (casts < 5) {
    s = await state();
    if (s.caught >= 2 || s.screen !== 'play') break;
    if (s.phase !== 'aim') { await sleep(200); continue; }
    casts++;
    await key('keyDown');                       // charge
    for (let i = 0; i < 60; i++) {              // release in gold ring
      await sleep(16);
      const p = (await state()).power;
      if (p >= 0.79) break;
    }
    await key('keyUp');
    await sleep(120);
    s = await state();
    check(`cast ${casts} lands (${s.cast})`, ['flight', 'wait'].includes(s.phase) || s.cast === 'perfect', JSON.stringify(s));
    // Wait for bite, strike fast.
    let struck = false;
    for (let i = 0; i < 160; i++) {
      await sleep(40);
      s = await state();
      if (s.phase === 'bite') { await key('keyDown'); await sleep(60); await key('keyUp'); struck = true; break; }
      if (s.phase === 'aim') break;
    }
    if (!struck) { console.log(`  cast ${casts}: no bite window caught, phase=${s.phase}`); continue; }
    await sleep(150);
    s = await state();
    check(`cast ${casts} hooked ${s.hooked}`, s.phase === 'reel', JSON.stringify(s));
    // Reel bot: hold below 0.72 tension, release above.
    let holding = false;
    for (let i = 0; i < 500; i++) {
      s = await state();
      if (s.phase !== 'reel') break;
      const want = s.tension < 0.72;
      if (want && !holding) { await key('keyDown'); holding = true; }
      if (!want && holding) { await key('keyUp'); holding = false; }
      await sleep(45);
    }
    if (holding) await key('keyUp');
    await sleep(300);
    s = await state();
    console.log(`  cast ${casts}: phase=${s.phase} caught=${s.caught} score=${s.score} combo=${s.combo}`);
  }
  s = await state();
  check('bot landed at least 1 fish', s.caught >= 1, JSON.stringify(s));
  check('score accumulated', s.score > 0, `score=${s.score}`);

  // Fast-forward to results.
  await evaluate('window.LANTERN_TIDE.G.run.timeLeft = 0.05');
  for (let i = 0; i < 40 && (await state()).screen === 'play'; i++) await sleep(200);
  s = await state();
  check('run ends on results screen', s.screen === 'results', JSON.stringify(s));
  check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300));
  console.log(`\nplaytest: ${passed} checks passed, casts=${casts}, caught=${s.caught}, score=${s.score}`);
} finally {
  try { ws?.close(); } catch { /* done */ }
  browser.kill(); server.kill();
}
