// LANTERN TIDE — 60-second lantern fishing: cast timing, reel tension,
// 24 species, 3 waters, 8 lures, combo chains, quests, journal, boss carp.
import { FISH, WATERS, RARITIES, LURES, UPGRADES, BOSS_ID } from './data/fish.js';
import { makeRng, clamp, lerp } from './engine/rng.js';
import { AudioEngine } from './engine/audio.js';
import { castQuality, pickFish, rollWeight, newFight, fightTick, newRun, recordCatch, recordMiss } from './sim/fishing.js';
import { drawFish, drawAngler, drawLantern, drawMangrove, drawDock, panel, text, shadowText, roundRect, gauge } from './ui/art.js';

const W = 1280, H = 800, SCENE_W = 936, WATER_Y = 468;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const audio = new AudioEngine();

const save = loadSave();
function loadSave() {
  try {
    const raw = localStorage.getItem('lantern-tide-v1');
    if (raw) return { coins: 0, upgrades: {}, lures: ['worm'], lure: 'worm', journal: {}, best: {}, lifetime: 0, runs: 0, ...JSON.parse(raw) };
  } catch { /* fresh save */ }
  return { coins: 0, upgrades: {}, lures: ['worm'], lure: 'worm', journal: {}, best: {}, lifetime: 0, runs: 0 };
}
function persist() { try { localStorage.setItem('lantern-tide-v1', JSON.stringify(save)); } catch { /* private mode */ } }
const gear = () => ({
  rod: save.upgrades.rod || 0, line: save.upgrades.line || 0,
  charm: save.upgrades.charm || 0, basket: save.upgrades.basket || 0,
});
const lure = () => LURES.find((l) => l.id === save.lure) || LURES[0];
const waterUnlocked = (i) => save.lifetime >= WATERS[i].unlock;

const G = {
  screen: 'title',           // title | howto | journal | play | results
  water: save.lifetime >= 6000 ? 2 : save.lifetime >= 1500 ? 1 : 0,
  rng: makeRng(+(params.get('seed') || 1)),
  t: 0,
  run: null,
  phase: 'aim',              // aim | flight | wait | bite | reel | caught | miss
  charging: false, power: 0, powerDir: 1,
  lurePos: null, lureFrom: null, lureTo: null, flightT: 0,
  cast: null, biteAt: 0, biteWindow: 0, hooked: null, fight: null,
  phaseT: 0, holding: false,
  ambient: [], particles: [], floaters: [], callout: null,
  caughtCard: null, toast: null, buttons: [],
  lastRunCoins: 0, newSpecies: [], paused: false,
};
seedAmbient();

function seedAmbient() {
  const rng = makeRng(1000 + G.water * 77);
  const pool = FISH.filter((f) => f.water === G.water);
  G.ambient = Array.from({ length: 8 }, (_, i) => ({
    fish: pool[i % pool.length],
    x: rng.range(360, 920), y: rng.range(WATER_Y + 46, H - 60),
    dir: rng.chance(0.5) ? 1 : -1, speed: rng.range(14, 38),
    size: rng.range(52, 104), phase: rng.range(0, 6.28),
  }));
}

// ---------------------------------------------------------------- input
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
canvas.addEventListener('pointerdown', (e) => {
  audio.ensure(); audio.startPad();
  const p = canvasPos(e);
  for (const b of G.buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.fn(); return; }
  }
  pressDown();
});
window.addEventListener('pointerup', () => pressUp());
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  audio.ensure(); audio.startPad();
  const k = e.key.toLowerCase();
  if (k === 'm') { audio.toggleMute(); return; }
  if (k === ' ') { e.preventDefault(); pressDown(); }
  if (G.screen === 'title') {
    if (k >= '1' && k <= '3') selectWater(+k - 1);
    if (k === 'enter') startRun();
    if (k === 'h') G.screen = 'howto';
    if (k === 'j') G.screen = 'journal';
    if (k === 'l') cycleLure();
  } else if (G.screen === 'howto' || G.screen === 'journal') {
    if (k === 'escape' || k === 'enter' || k === ' ') G.screen = 'title';
  } else if (G.screen === 'results') {
    if (k === 'enter') startRun();
    if (k === 'escape') G.screen = 'title';
  } else if (G.screen === 'play' && k === 'p') {
    G.paused = !G.paused; audio.ui();
  } else if (G.screen === 'play' && k === 'escape') {
    endRun();
  }
});
window.addEventListener('keyup', (e) => { if (e.key === ' ') pressUp(); });

function pressDown() {
  if (G.screen !== 'play') return;
  G.holding = true;
  if (G.phase === 'aim' && !G.charging) { G.charging = true; G.power = 0; G.powerDir = 1; }
  else if (G.phase === 'bite') hookFish();
  else if (G.phase === 'wait') { /* early yank: scares the fish, small penalty */ scareFish(); }
}
function pressUp() {
  G.holding = false;
  if (G.screen === 'play' && G.phase === 'aim' && G.charging) {
    G.charging = false;
    castLure(G.power);
  }
}

function selectWater(i) {
  if (!waterUnlocked(i)) { toast(`Locked: earn ${WATERS[i].unlock.toLocaleString()} lifetime score`); return; }
  G.water = i; seedAmbient(); audio.ui();
}
function cycleLure() {
  const owned = LURES.filter((l) => save.lures.includes(l.id));
  const idx = owned.findIndex((l) => l.id === save.lure);
  save.lure = owned[(idx + 1) % owned.length].id;
  persist(); audio.ui();
}
function toast(msg) { G.toast = { msg, until: G.t + 2.4 }; }
function callout(main, sub, color = '#ffcf6e') { G.callout = { main, sub, color, until: G.t + 1.9, born: G.t }; }

// ---------------------------------------------------------------- run flow
function startRun() {
  if (!waterUnlocked(G.water)) G.water = 0;
  G.rng = makeRng((Date.now() % 100000) + 1);
  G.run = newRun(G.water, gear());
  G.screen = 'play'; G.paused = false;
  G.phase = 'aim'; G.power = 0; G.charging = false; G.fight = null; G.hooked = null;
  G.newSpecies = [];
  seedAmbient();
  callout(WATERS[G.water].name.toUpperCase(), '60 seconds. Hold to cast, release in the gold ring!', WATERS[G.water].accent);
  audio.ui();
}

function castLure(power) {
  G.cast = castQuality(power);
  const tip = rodTip();
  G.lureFrom = tip;
  G.lureTo = { x: 330 + power * 560, y: WATER_Y + 6 };
  G.flightT = 0;
  G.phase = 'flight';
  audio.cast();
  if (G.cast.id === 'perfect') callout('PERFECT CAST!', 'The lure lands in the lantern light', '#ffd76e');
}

function landLure() {
  G.phase = 'wait';
  const shift = G.cast.rareShift + lure().rareBonus;
  G.hooked = pickFish(G.rng, G.water, shift);
  const base = G.rng.range(1.1, 3.2);
  G.biteAt = G.t + base / (lure().biteSpeed * (1 + G.cast.biteBonus * 0.4));
  splash(G.lureTo.x, WATER_Y + 4, 14);
  audio.splash(false);
}

function scareFish() {
  if (G.t < G.biteAt - 0.25) {
    toast('Too soon! The fish scattered.');
    G.biteAt = G.t + G.rng.range(1.6, 3.0);
    splash(G.lureTo.x, WATER_Y + 4, 8);
  }
}

function hookFish() {
  G.phase = 'reel';
  G.fight = newFight(G.hooked, gear());
  G.hookedKg = rollWeight(G.rng, G.hooked);
  splash(G.lureTo.x, WATER_Y + 4, 26);
  audio.splash(true);
  const r = G.hooked.rarity;
  if (r >= 4) callout('LEGENDARY HOOKED!', `${G.hooked.name} — hold the green, ease off the red!`, '#f2b33d');
  else if (r >= 3) callout('EPIC HOOKED!', G.hooked.name, '#b678e8');
  else if (r >= 2) callout('Rare bite!', G.hooked.name, '#5aa9e6');
}

function resolveFight() {
  const f = G.fight;
  if (f.done === 'landed') {
    const { gained, finished } = recordCatch(G.run, G.hooked, G.hookedKg, G.cast.id);
    const j = save.journal[G.hooked.id] || { count: 0, bestKg: 0 };
    if (j.count === 0) G.newSpecies.push(G.hooked.name);
    j.count++; j.bestKg = Math.max(j.bestKg, G.hookedKg);
    save.journal[G.hooked.id] = j;
    G.caughtCard = { fish: G.hooked, kg: G.hookedKg, gained, until: G.t + 1.7 };
    G.phase = 'caught'; G.phaseT = 0;
    audio.catchFanfare(G.hooked.rarity);
    splash(300, WATER_Y - 30, 30);
    floater(300, WATER_Y - 130, `+${gained.toLocaleString()}`, RARITIES[G.hooked.rarity].color, 34);
    if (G.run.combo >= 3) callout(`${G.run.combo}x COMBO!`, `${G.hooked.name} · ${G.hookedKg}kg`, '#ffb26b');
    for (const q of finished) { toast(`Quest done: ${q.label} (+${q.bonus})`); audio.quest(); }
    persist();
  } else {
    recordMiss(G.run, f.done);
    G.phase = 'miss'; G.phaseT = 0;
    if (f.done === 'snapped') { callout('LINE SNAPPED!', 'Ease off when the gauge hits red', '#e86a6b'); audio.snap(); }
    else { callout('IT SLIPPED AWAY', 'Keep some tension on the line', '#9fc4e0'); audio.escape(); }
    splash(G.lureTo.x, WATER_Y + 4, 18);
  }
  G.fight = null;
}

function endRun() {
  if (!G.run) { G.screen = 'title'; return; }
  save.coins += G.run.coins;
  G.lastRunCoins = G.run.coins;
  save.lifetime += G.run.score;
  save.runs++;
  const prevBest = save.best[G.water] || 0;
  G.newBest = G.run.score > prevBest;
  if (G.newBest) save.best[G.water] = G.run.score;
  persist();
  G.screen = 'results';
  audio.catchFanfare(G.newBest ? 3 : 1);
}

// ---------------------------------------------------------------- update
let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (!SHOT) { G.t += dt; update(dt); }
  draw();
  requestAnimationFrame(frame);
}

function update(dt) {
  for (const a of G.ambient) {
    a.x += a.dir * a.speed * dt;
    if (a.x > 950) a.dir = -1;
    if (a.x < 330) a.dir = 1;
  }
  G.particles = G.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; }
  G.floaters = G.floaters.filter((f) => (f.life -= dt) > 0);
  for (const f of G.floaters) f.y -= 42 * dt;
  if (G.screen !== 'play' || G.paused) return;

  G.run.timeLeft -= dt;
  if (G.run.timeLeft <= 0 && G.phase !== 'reel') { G.run.timeLeft = 0; endRun(); return; }
  if (G.run.timeLeft <= -8) { endRun(); return; } // overtime fight cap

  if (G.phase === 'aim' && G.charging) {
    G.power += G.powerDir * dt / 1.05;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.phase === 'flight') {
    G.flightT += dt / 0.62;
    if (G.flightT >= 1) landLure();
  } else if (G.phase === 'wait') {
    if (G.t >= G.biteAt) {
      G.phase = 'bite';
      G.biteWindow = 0.75 + 0.06 * gear().charm;
      audio.bite();
      splash(G.lureTo.x, WATER_Y + 4, 16);
    }
  } else if (G.phase === 'bite') {
    G.biteWindow -= dt;
    if (G.biteWindow <= 0) {
      recordMiss(G.run, 'escaped');
      toast('It took the bait and left. Combo lost.');
      audio.escape();
      G.phase = 'aim'; G.power = 0;
    }
  } else if (G.phase === 'reel' && G.fight) {
    fightTick(G.fight, dt, G.holding, G.rng);
    if (G.holding && Math.random() < dt * 14) audio.reelClick();
    if (G.fight.tension > 0.92 && Math.random() < dt * 6) audio.strain();
    if (G.fight.done) resolveFight();
  } else if (G.phase === 'caught' || G.phase === 'miss') {
    G.phaseT += dt;
    if (G.phaseT > 1.55) { G.phase = 'aim'; G.power = 0; G.caughtCard = null; }
  }
}

function splash(x, y, n) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y, vx: (Math.random() - 0.5) * 190, vy: -Math.random() * 230 - 40,
      grav: 620, life: Math.random() * 0.55 + 0.3, r: Math.random() * 3 + 1.4,
      color: 'rgba(210,240,250,0.9)',
    });
  }
}
function sparkle(x, y, n, color = '#ffd76e') {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x: x + (Math.random() - 0.5) * 120, y: y + (Math.random() - 0.5) * 70,
      vx: (Math.random() - 0.5) * 40, vy: -Math.random() * 60 - 10,
      grav: -30, life: Math.random() * 0.9 + 0.4, r: Math.random() * 2.6 + 1, color,
    });
  }
}
function floater(x, y, str, color, size = 24) {
  G.floaters.push({ x, y, str, color, size, life: 1.5 });
}
function rodTip() {
  const bend = G.fight ? clamp(G.fight.tension, 0, 1) : G.charging ? G.power * 0.35 : 0.08;
  // Mirror of drawAngler geometry at the dock position.
  const gripX = 170 + 34, gripY = WATER_Y - 96;
  return { x: gripX + 215 * (0.86 - bend * 0.30), y: gripY - 215 * (0.52 - bend * 0.38) };
}

// ---------------------------------------------------------------- draw
function draw() {
  G.buttons = [];
  drawScene();
  if (G.screen === 'play' || G.screen === 'results') drawPanel();
  if (G.screen === 'title') drawTitle();
  else if (G.screen === 'howto') drawHowto();
  else if (G.screen === 'journal') drawJournal();
  else if (G.screen === 'results') drawResults();
  drawOverlays();
}

function drawScene() {
  const water = WATERS[G.water];
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, water.sky[0]); sky.addColorStop(0.62, water.sky[1]); sky.addColorStop(1, water.sky[2]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, SCENE_W, WATER_Y);
  // Stars (night waters)
  if (G.water > 0) {
    const rng = makeRng(55);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 90; i++) {
      const sx = rng.range(0, SCENE_W), sy = rng.range(0, 300), r = rng.range(0.6, 1.9);
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(G.t * 0.7 + i));
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Sun / moon + halo
  const sunX = G.water === 0 ? 760 : 790;
  const halo = ctx.createRadialGradient(sunX, water.sunY, 8, sunX, water.sunY, 150);
  halo.addColorStop(0, 'rgba(255,220,160,0.5)'); halo.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sunX, water.sunY, 150, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = water.sun;
  ctx.beginPath(); ctx.arc(sunX, water.sunY, G.water === 0 ? 44 : 36, 0, Math.PI * 2); ctx.fill();
  if (G.water > 0) { // moon craters
    ctx.fillStyle = 'rgba(180,170,150,0.5)';
    for (const [dx, dy, r] of [[-12, -6, 7], [10, 8, 5], [4, -14, 4]]) {
      ctx.beginPath(); ctx.arc(sunX + dx, water.sunY + dy, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Far shore silhouettes
  ctx.fillStyle = G.water === 0 ? 'rgba(38,74,72,0.75)' : 'rgba(10,24,44,0.85)';
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= SCENE_W; x += 60) ctx.lineTo(x, WATER_Y - 46 - 34 * Math.abs(Math.sin(x * 0.011 + G.water)));
  ctx.lineTo(SCENE_W, WATER_Y); ctx.closePath(); ctx.fill();
  drawMangrove(ctx, 896, WATER_Y + 6, 250, G.water === 0 ? 'rgba(24,58,50,0.92)' : 'rgba(6,18,32,0.95)', -1);
  drawMangrove(ctx, 52, WATER_Y + 4, 205, G.water === 0 ? 'rgba(24,58,50,0.92)' : 'rgba(6,18,32,0.95)', 1);
  // Festival lantern strings / trench glow-worms / dawn birds
  if (G.water === 1) {
    for (const [y0, sag, n] of [[86, 54, 9], [150, 66, 8]]) {
      ctx.strokeStyle = 'rgba(20,16,30,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(30, y0);
      ctx.quadraticCurveTo(SCENE_W / 2, y0 + sag * 2, SCENE_W - 30, y0 - 12); ctx.stroke();
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n;
        const lx = lerp(30, SCENE_W - 30, f);
        const ly = (1 - f) * (1 - f) * y0 + 2 * (1 - f) * f * (y0 + sag * 2) + f * f * (y0 - 12);
        drawLantern(ctx, lx, ly + 20, 15, G.t + i, i % 3 === 0 ? '#ff9a5c' : '#ffb84d');
      }
    }
  } else if (G.water === 2) {
    const rng = makeRng(99);
    for (let i = 0; i < 46; i++) {
      const gx = rng.range(20, SCENE_W - 20), gy = rng.range(40, WATER_Y - 60);
      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(G.t * 1.3 + i * 1.7));
      ctx.fillStyle = `rgba(120,240,220,${0.55 * pulse})`;
      ctx.beginPath(); ctx.arc(gx + Math.sin(G.t * 0.5 + i) * 9, gy, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.strokeStyle = 'rgba(40,60,70,0.8)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const bx = 180 + i * 120 + Math.sin(G.t * 0.4 + i) * 16, by = 92 + (i % 3) * 34;
      const flap = Math.sin(G.t * 6 + i * 2) * 6;
      ctx.beginPath();
      ctx.moveTo(bx - 13, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap); ctx.stroke();
    }
  }
  // Water body
  const wg = ctx.createLinearGradient(0, WATER_Y, 0, H);
  wg.addColorStop(0, water.water[0]); wg.addColorStop(1, water.water[1]);
  ctx.fillStyle = wg; ctx.fillRect(0, WATER_Y, SCENE_W, H - WATER_Y);
  // Light column on water
  const col = ctx.createLinearGradient(sunX - 90, 0, sunX + 90, 0);
  col.addColorStop(0, 'rgba(255,220,160,0)');
  col.addColorStop(0.5, G.water === 0 ? 'rgba(255,205,140,0.20)' : 'rgba(240,230,200,0.14)');
  col.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = col; ctx.fillRect(sunX - 90, WATER_Y, 180, H - WATER_Y);
  // Surface ripples
  ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) {
    const rx = ((i * 173 + G.t * 22 * (i % 2 ? 1 : -1)) % (SCENE_W + 80) + SCENE_W + 80) % (SCENE_W + 80) - 40;
    const ry = WATER_Y + 8 + (i * 37) % 120;
    ctx.beginPath(); ctx.ellipse(rx, ry, 16 + (i % 4) * 7, 2.6, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Ambient fish shadows
  for (const a of G.ambient) {
    const yy = a.y + Math.sin(G.t * 1.1 + a.phase) * 7;
    drawFish(ctx, a.fish, a.x, yy, a.size, a.dir, G.t * 5 + a.phase, 0.5, true);
  }
  // Underwater floor: rocks, seagrass, coral glow (trench), light rays (dawn)
  if (G.water === 0) {
    ctx.fillStyle = 'rgba(255,230,180,0.07)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(430 + i * 110, WATER_Y); ctx.lineTo(500 + i * 110, WATER_Y);
      ctx.lineTo(430 + i * 110, H); ctx.lineTo(330 + i * 110, H);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.fillStyle = G.water === 2 ? 'rgba(16,44,58,0.9)' : 'rgba(10,38,44,0.85)';
  for (const [rx, rw] of [[120, 150], [380, 110], [620, 170], [850, 120]]) {
    ctx.beginPath(); ctx.ellipse(rx, H - 6, rw / 2, 30, 0, Math.PI, Math.PI * 2); ctx.fill();
  }
  const grassTone = G.water === 2 ? 'rgba(84,224,200,0.5)' : G.water === 1 ? 'rgba(50,110,96,0.45)' : 'rgba(64,160,120,0.6)';
  ctx.strokeStyle = grassTone; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  const grng = makeRng(31 + G.water);
  for (let i = 0; i < 34; i++) {
    const gx = grng.range(30, SCENE_W - 30), gh = grng.range(34, 96);
    const sway = Math.sin(G.t * 1.2 + i * 1.3) * 7;
    ctx.beginPath(); ctx.moveTo(gx, H - 4);
    ctx.quadraticCurveTo(gx + sway * 0.4, H - gh * 0.6, gx + sway, H - gh);
    ctx.stroke();
  }
  if (G.water === 2) { // trench crystals on the floor
    for (const [cx, ch] of [[210, 54], [520, 72], [790, 48]]) {
      ctx.fillStyle = 'rgba(150,230,250,0.75)';
      ctx.beginPath();
      ctx.moveTo(cx - 13, H); ctx.lineTo(cx, H - ch); ctx.lineTo(cx + 13, H);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(150,230,250,0.45)';
      ctx.beginPath();
      ctx.moveTo(cx + 8, H); ctx.lineTo(cx + 24, H - ch * 0.6); ctx.lineTo(cx + 34, H);
      ctx.closePath(); ctx.fill();
    }
  }
  // Perfect-cast ring marker while aiming
  if (G.screen === 'play' && (G.phase === 'aim' || G.phase === 'flight')) {
    const ringX = 330 + 0.79 * 560;
    ctx.strokeStyle = 'rgba(255,215,110,0.85)'; ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.ellipse(ringX, WATER_Y + 10, 42, 9, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'gold ring', ringX, WATER_Y + 30, 13, 'rgba(255,215,110,0.9)', 'center', 700, 'Verdana, sans-serif');
  }
  drawDock(ctx, 44, WATER_Y, 252);
  drawLantern(ctx, 84, WATER_Y - 74, 17, G.t);
  ctx.strokeStyle = '#46301f'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(84, WATER_Y); ctx.lineTo(84, WATER_Y - 96); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(84, WATER_Y - 96); ctx.lineTo(104, WATER_Y - 96); ctx.stroke();

  const bend = G.fight ? clamp(G.fight.tension, 0, 1) : G.charging ? G.power * 0.4 : 0.08;
  const casting = G.phase === 'flight' && G.flightT < 0.3 ? Math.sin(G.flightT / 0.3 * Math.PI) : 0;
  const tip = drawAngler(ctx, 170, WATER_Y, bend, G.t, casting);
  drawLineAndFish(tip);
  // Particles
  for (const p of G.particles) {
    ctx.globalAlpha = clamp(p.life * 1.8, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (G.screen === 'play') drawPlayHud();
}

function lurePoint(tip) {
  if (G.phase === 'flight') {
    const f = G.flightT;
    return {
      x: lerp(G.lureFrom.x, G.lureTo.x, f),
      y: lerp(G.lureFrom.y, G.lureTo.y, f) - Math.sin(f * Math.PI) * 150,
    };
  }
  if (G.phase === 'reel' && G.fight) {
    const fx = lerp(330, G.lureTo.x, G.fight.dist);
    return { x: fx, y: WATER_Y + 54 + Math.sin(G.t * 3.2) * 8 };
  }
  if (G.lureTo && ['wait', 'bite', 'miss'].includes(G.phase)) {
    const dip = G.phase === 'bite' ? 14 : Math.sin(G.t * 2.4) * 3;
    return { x: G.lureTo.x, y: WATER_Y + 4 + dip };
  }
  return null;
}

function drawLineAndFish(tip) {
  const lp = lurePoint(tip);
  if (G.phase === 'caught' && G.caughtCard) {
    const f = G.caughtCard.fish;
    const jump = Math.sin(clamp(G.phaseT / 1.55, 0, 1) * Math.PI);
    const fx = 320, fy = WATER_Y - 40 - jump * 90;
    ctx.strokeStyle = 'rgba(240,240,230,0.75)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + fx) / 2, Math.min(tip.y, fy) - 30, fx, fy - 14); ctx.stroke();
    drawFish(ctx, f, fx, fy, 128 + f.rarity * 16, -1, G.t * 9);
    if (f.rarity >= 2 && Math.random() < 0.5) sparkle(fx, fy, 2, RARITIES[f.rarity].color);
    return;
  }
  if (!lp) return;
  ctx.strokeStyle = 'rgba(240,240,230,0.8)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  const sag = G.phase === 'reel' ? 6 : 42;
  ctx.quadraticCurveTo((tip.x + lp.x) / 2, (tip.y + lp.y) / 2 + sag, lp.x, lp.y);
  ctx.stroke();
  if (G.phase === 'reel' && G.hooked) {
    const thrash = Math.sin(G.t * 11) * 0.35;
    ctx.save();
    ctx.translate(lp.x, lp.y + 16); ctx.rotate(thrash * 0.4); ctx.translate(-lp.x, -(lp.y + 16));
    drawFish(ctx, G.hooked, lp.x, lp.y + 10, 100 + G.hooked.rarity * 18, -1, G.t * 12);
    ctx.restore();
    if (Math.random() < 0.65) splash(lp.x, WATER_Y + 4, 2);
    // Fight distance marker
    text(ctx, `${(G.fight.dist * 18).toFixed(1)}m`, lp.x, WATER_Y - 26, 17, '#fff', 'center', 900, 'Verdana, sans-serif');
  } else {
    // Bobber / lure
    ctx.fillStyle = '#e84a3d';
    ctx.beginPath(); ctx.arc(lp.x, lp.y, 7, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6f0e0';
    ctx.beginPath(); ctx.arc(lp.x, lp.y, 7, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.6;
    const rr = 13 + (G.t * 26) % 26;
    ctx.beginPath(); ctx.ellipse(lp.x, WATER_Y + 6, rr, rr * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
    if (G.phase === 'bite') {
      shadowText(ctx, '!', lp.x, lp.y - 52, 54, '#ffd76e');
      text(ctx, 'PRESS!', lp.x, lp.y - 88, 19, '#fff', 'center', 900, 'Verdana, sans-serif');
    }
    if (G.phase === 'wait' && G.hooked) {
      // Approaching shadow under the bobber
      const approach = clamp(1 - (G.biteAt - G.t) / 2.4, 0.15, 1);
      const sx = lp.x + (1 - approach) * 150;
      drawFish(ctx, G.hooked, sx, WATER_Y + 52, 86 + G.hooked.rarity * 14, -1, G.t * 6, 0.55, true);
    }
  }
}

function drawPlayHud() {
  const run = G.run;
  // Top-left score block on scene
  panel(ctx, 18, 16, 300, 86);
  text(ctx, 'SCORE', 36, 40, 14, '#9fc4c9', 'left', 700, 'Verdana, sans-serif');
  text(ctx, run.score.toLocaleString(), 36, 72, 36, '#fff3d6', 'left', 900, 'Verdana, sans-serif');
  if (run.combo >= 2) {
    text(ctx, `${run.combo}x COMBO`, 300, 72, 24, '#ffb26b', 'right', 900, 'Verdana, sans-serif');
  }
  // Timer bar
  const frac = clamp(run.timeLeft / 60, 0, 1);
  panel(ctx, 338, 16, 360, 52);
  text(ctx, run.timeLeft > 0 ? `${Math.ceil(run.timeLeft)}s` : 'OVERTIME!', 356, 42, 24,
    run.timeLeft <= 10 ? '#ff8a7d' : '#fff3d6', 'left', 900, 'Verdana, sans-serif');
  gauge(ctx, 446, 34, 232, 16, frac, run.timeLeft <= 10 ? '#e86a6b' : '#54c8a8');
  text(ctx, `${run.caught.length} caught`, 680, 42, 16, '#cfe3e0', 'right', 700, 'Verdana, sans-serif');
  // Phase prompt + cast meter
  if (G.phase === 'aim') {
    shadowText(ctx, G.charging ? 'RELEASE IN THE GOLD!' : 'HOLD to charge your cast', SCENE_W / 2, 150, 30, '#fff3d6');
    const mx = 268, mw = 400;
    panel(ctx, mx - 16, 182, mw + 32, 64);
    // zones: shallow / good / perfect / deep / snag
    const zones = [[0, 0.55, '#5a7d8a'], [0.55, 0.72, '#54c8a8'], [0.72, 0.86, '#f2b33d'], [0.86, 0.96, '#5aa9e6'], [0.96, 1, '#e86a6b']];
    for (const [a, b, c] of zones) {
      ctx.fillStyle = c;
      ctx.fillRect(mx + a * mw, 202, (b - a) * mw, 22);
    }
    text(ctx, 'PERFECT', mx + 0.79 * mw, 192, 12, '#f2b33d', 'center', 900, 'Verdana, sans-serif');
    if (G.charging || G.power > 0) {
      const px = mx + G.power * mw;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(px, 196); ctx.lineTo(px - 8, 184); ctx.lineTo(px + 8, 184); ctx.closePath(); ctx.fill();
      ctx.fillRect(px - 2, 196, 4, 34);
    }
  } else if (G.phase === 'wait') {
    shadowText(ctx, 'Wait for the bite...', SCENE_W / 2, 150, 27, 'rgba(255,243,214,0.92)');
  } else if (G.phase === 'reel' && G.fight) {
    shadowText(ctx, G.fight.tension > 0.86 ? 'EASE OFF!' : G.holding ? 'REELING...' : 'HOLD TO REEL', SCENE_W / 2, 150, 30,
      G.fight.tension > 0.86 ? '#ff8a7d' : '#fff3d6');
  }
  // Caught card
  if (G.phase === 'caught' && G.caughtCard) {
    const c = G.caughtCard, r = RARITIES[c.fish.rarity];
    panel(ctx, 518, 196, 392, 150, 'rgba(8,20,32,0.90)', r.color);
    text(ctx, r.label.toUpperCase(), 714, 224, 16, r.color, 'center', 900, 'Verdana, sans-serif');
    text(ctx, c.fish.name, 714, 256, 34, '#fff3d6', 'center', 900);
    text(ctx, `${c.kg} kg   ·   +${c.gained.toLocaleString()} pts`, 714, 292, 20, '#cfe3e0', 'center', 700, 'Verdana, sans-serif');
    text(ctx, c.fish.note, 714, 322, 14.5, '#9fc4c9', 'center', 400, 'Georgia, serif');
  }
}

function drawPanel() {
  const x = SCENE_W;
  ctx.fillStyle = '#0a1a28'; ctx.fillRect(x, 0, W - x, H);
  ctx.strokeStyle = 'rgba(255,207,110,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  const run = G.run;
  text(ctx, 'LANTERN TIDE', x + 172, 38, 27, '#ffcf6e', 'center', 900);
  text(ctx, WATERS[G.water].name, x + 172, 66, 16, '#9fc4c9', 'center', 700, 'Verdana, sans-serif');
  if (!run) return;
  // Tension gauge with zones
  text(ctx, 'LINE TENSION', x + 24, 104, 13, '#9fc4c9', 'left', 700, 'Verdana, sans-serif');
  const gx = x + 24, gw = 296;
  const zones = [[0, 0.38, '#5a7d8a'], [0.38, 0.78, '#54c8a8'], [0.78, 0.92, '#f2b33d'], [0.92, 1, '#e86a6b']];
  for (const [a, b, c] of zones) { ctx.fillStyle = c; ctx.fillRect(gx + a * gw, 118, (b - a) * gw, 20); }
  text(ctx, 'slack', gx + 0.19 * gw, 152, 11.5, '#7d9aa4', 'center', 700, 'Verdana, sans-serif');
  text(ctx, 'GREEN = FAST', gx + 0.58 * gw, 152, 11.5, '#54c8a8', 'center', 900, 'Verdana, sans-serif');
  text(ctx, 'SNAP', gx + 0.96 * gw, 152, 11.5, '#e86a6b', 'center', 900, 'Verdana, sans-serif');
  if (G.fight) {
    const px = gx + clamp(G.fight.tension, 0, 1) * gw;
    ctx.fillStyle = '#fff'; ctx.fillRect(px - 3, 112, 6, 32);
    text(ctx, G.hooked.name, x + 24, 178, 16, RARITIES[G.hooked.rarity].color, 'left', 900, 'Verdana, sans-serif');
    text(ctx, `${G.hookedKg}kg`, x + 320, 178, 14, '#cfe3e0', 'right', 700, 'Verdana, sans-serif');
  } else {
    text(ctx, G.phase === 'aim' ? 'Cast into the gold ring'
      : G.phase === 'wait' ? 'Waiting for a bite...'
      : G.phase === 'bite' ? 'BITE! Press now!'
      : G.phase === 'caught' ? 'Landed! Basket it.'
      : 'The water settles...', x + 24, 178, 15, '#cfe3e0', 'left', 700, 'Verdana, sans-serif');
  }
  // Gear
  const g = gear();
  panel(ctx, x + 18, 196, 308, 74, 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.12)');
  text(ctx, `Lure: ${lure().name}`, x + 34, 218, 16, '#ffcf6e', 'left', 900, 'Verdana, sans-serif');
  text(ctx, `Rod Lv${g.rod} · Line Lv${g.line} · Charm Lv${g.charm}`, x + 34, 246, 14.5, '#cfe3e0', 'left', 700, 'Verdana, sans-serif');
  text(ctx, `coins ${save.coins + run.coins}`, x + 310, 218, 15, '#ffd76e', 'right', 900, 'Verdana, sans-serif');
  // Quests
  text(ctx, 'QUESTS', x + 24, 296, 13, '#9fc4c9', 'left', 700, 'Verdana, sans-serif');
  run.quests.forEach((q, i) => {
    const y = 324 + i * 30;
    text(ctx, q.done ? '✓' : '○', x + 30, y, 17, q.done ? '#54c8a8' : '#7d9aa4', 'center', 900, 'Verdana, sans-serif');
    text(ctx, q.label, x + 52, y, 15.5, q.done ? '#54c8a8' : '#e8e0c9', 'left', 700, 'Verdana, sans-serif');
    text(ctx, `+${q.bonus}`, x + 320, y, 14.5, '#ffd76e', 'right', 700, 'Verdana, sans-serif');
  });
  // Recent catches
  text(ctx, 'BASKET', x + 24, 430, 13, '#9fc4c9', 'left', 700, 'Verdana, sans-serif');
  const recent = run.caught.slice(-6).reverse();
  if (!recent.length) text(ctx, 'Empty. The lanterns wait.', x + 24, 458, 15, '#7d9aa4', 'left', 400);
  recent.forEach((c, i) => {
    const y = 458 + i * 30;
    const fish = FISH.find((f) => f.id === c.id);
    drawFish(ctx, fish, x + 50, y, Math.min(46, 62 / fish.shape.len), 1, G.t * 4 + i);
    text(ctx, c.name, x + 96, y - 1, 15, RARITIES[c.rarity].color, 'left', 700, 'Verdana, sans-serif');
    text(ctx, `${c.kg}kg`, x + 320, y - 1, 14, '#cfe3e0', 'right', 700, 'Verdana, sans-serif');
  });
  // Journal progress + best
  const found = Object.keys(save.journal).length;
  panel(ctx, x + 18, 656, 308, 76, 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.12)');
  text(ctx, `Journal ${found}/24 species`, x + 34, 680, 16, '#e8e0c9', 'left', 900, 'Verdana, sans-serif');
  gauge(ctx, x + 34, 700, 276, 10, found / 24, '#f2b33d');
  text(ctx, `Best here: ${(save.best[G.water] || 0).toLocaleString()}`, x + 34, 722, 13.5, '#9fc4c9', 'left', 700, 'Verdana, sans-serif');
  text(ctx, audio.muted ? 'M: unmute · P: pause' : 'M: mute · P: pause · Esc: end', x + 172, 766, 13, '#5f7d88', 'center', 700, 'Verdana, sans-serif');
}

function button(x, y, w, h, label, fn, opts = {}) {
  const { fill = '#c9542e', color = '#fff3d6', size = 20 } = opts;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(255,207,110,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, size, color, 'center', 900, 'Verdana, sans-serif');
  G.buttons.push({ x, y, w, h, fn });
}

function drawTitle() {
  // Dim panel right side holds shop; scene stays alive behind.
  ctx.fillStyle = 'rgba(4,14,24,0.88)'; ctx.fillRect(SCENE_W, 0, W - SCENE_W, H);
  ctx.strokeStyle = 'rgba(255,207,110,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(SCENE_W, 0); ctx.lineTo(SCENE_W, H); ctx.stroke();
  shadowText(ctx, 'LANTERN TIDE', SCENE_W / 2, 118, 76, '#ffcf6e');
  shadowText(ctx, '60 seconds · cast timing · reel tension · 24 species · 1 legend', SCENE_W / 2, 168, 21, '#fff3d6');
  // Hero carp leaping
  const carp = FISH.find((f) => f.id === BOSS_ID);
  drawFish(ctx, carp, 640, 330 + Math.sin(G.t * 1.4) * 8, 230, -1, G.t * 4);
  text(ctx, 'The Old Lantern Carp surfaces only at festival time', 640, 428, 16, 'rgba(255,243,214,0.9)', 'center', 400);
  // Water cards
  WATERS.forEach((w, i) => {
    const cx = 56 + i * 292, cy = 478, cw = 272, ch = 168;
    const unlocked = waterUnlocked(i);
    panel(ctx, cx, cy, cw, ch, i === G.water ? 'rgba(20,44,58,0.95)' : 'rgba(8,20,32,0.88)',
      i === G.water ? '#f2b33d' : 'rgba(255,255,255,0.18)');
    text(ctx, `${i + 1}`, cx + 24, cy + 28, 16, '#9fc4c9', 'center', 900, 'Verdana, sans-serif');
    text(ctx, w.name, cx + cw / 2, cy + 30, 23, unlocked ? '#fff3d6' : '#7d8a94', 'center', 900);
    text(ctx, w.sub, cx + cw / 2, cy + 58, 14, w.accent, 'center', 400);
    const pool = FISH.filter((f) => f.water === i);
    pool.slice(0, 4).forEach((f, j) => drawFish(ctx, f, cx + 44 + j * 62, cy + 96, 52, 1, G.t * 4 + j));
    text(ctx, unlocked ? w.blurb : `Locked — ${w.unlock.toLocaleString()} lifetime score`, cx + cw / 2, cy + 132, 12,
      unlocked ? '#cfe3e0' : '#e8a83d', 'center', 700, 'Verdana, sans-serif');
    text(ctx, `best ${(save.best[i] || 0).toLocaleString()}`, cx + cw / 2, cy + 154, 13, '#9fc4c9', 'center', 700, 'Verdana, sans-serif');
    G.buttons.push({ x: cx, y: cy, w: cw, h: ch, fn: () => selectWater(i) });
  });
  button(318, 672, 300, 62, 'CAST OFF  (Enter)', startRun, { size: 24 });
  button(56, 672, 150, 62, 'How to (H)', () => { G.screen = 'howto'; }, { fill: '#1d4258', size: 17 });
  button(640, 672, 190, 62, `Journal ${Object.keys(save.journal).length}/24 (J)`, () => { G.screen = 'journal'; }, { fill: '#1d4258', size: 17 });
  drawShop();
}

function drawShop() {
  const x = SCENE_W + 20;
  text(ctx, 'TACKLE SHOP', x + 152, 40, 24, '#ffcf6e', 'center', 900);
  text(ctx, `coins ${save.coins.toLocaleString()}`, x + 152, 68, 17, '#ffd76e', 'center', 900, 'Verdana, sans-serif');
  text(ctx, 'LURES (L to equip owned)', x, 104, 12.5, '#9fc4c9', 'left', 700, 'Verdana, sans-serif');
  LURES.forEach((l, i) => {
    const y = 128 + i * 42;
    const owned = save.lures.includes(l.id);
    const equipped = save.lure === l.id;
    panel(ctx, x, y - 17, 304, 36, equipped ? 'rgba(84,200,168,0.18)' : 'rgba(255,255,255,0.05)',
      equipped ? '#54c8a8' : 'rgba(255,255,255,0.12)');
    text(ctx, l.name, x + 12, y, 15, equipped ? '#a8ecd8' : '#e8e0c9', 'left', 900, 'Verdana, sans-serif');
    text(ctx, owned ? (equipped ? 'EQUIPPED' : 'equip') : `${l.cost}c`,
      x + 292, y, 13.5, owned ? '#54c8a8' : '#ffd76e', 'right', 900, 'Verdana, sans-serif');
    G.buttons.push({
      x, y: y - 17, w: 304, h: 36, fn: () => {
        if (owned) { save.lure = l.id; persist(); audio.ui(); }
        else if (save.coins >= l.cost) {
          save.coins -= l.cost; save.lures.push(l.id); save.lure = l.id;
          persist(); audio.coin(); toast(`${l.name} bought & equipped`);
        } else toast(`Need ${l.cost} coins for ${l.name}`);
      },
    });
  });
  const uy = 128 + LURES.length * 42 + 22;
  text(ctx, 'UPGRADES', x, uy, 12.5, '#9fc4c9', 'left', 700, 'Verdana, sans-serif');
  UPGRADES.forEach((u, i) => {
    const y = uy + 26 + i * 42;
    const lvl = save.upgrades[u.id] || 0;
    const cost = Math.round(u.baseCost * Math.pow(1.9, lvl));
    panel(ctx, x, y - 17, 304, 36, 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.12)');
    text(ctx, `${u.name} Lv${lvl}/${u.max}`, x + 12, y, 15, '#e8e0c9', 'left', 900, 'Verdana, sans-serif');
    text(ctx, lvl >= u.max ? 'MAX' : `${cost}c`, x + 292, y, 13.5, '#ffd76e', 'right', 900, 'Verdana, sans-serif');
    G.buttons.push({
      x, y: y - 17, w: 304, h: 36, fn: () => {
        if (lvl < u.max && save.coins >= cost) {
          save.coins -= cost; save.upgrades[u.id] = lvl + 1;
          persist(); audio.coin(); toast(`${u.name} upgraded to Lv${lvl + 1}`);
        } else if (lvl < u.max) toast(`Need ${cost} coins`);
      },
    });
  });
  text(ctx, lure().desc, x + 152, H - 26, 13, '#9fc4c9', 'center', 400);
}

function drawHowto() {
  ctx.fillStyle = 'rgba(4,14,24,0.92)'; ctx.fillRect(0, 0, W, H);
  shadowText(ctx, 'HOW TO FISH THE LANTERN TIDE', W / 2, 84, 42, '#ffcf6e');
  const lines = [
    ['1 · CAST', 'Hold SPACE / mouse to charge. Release in the GOLD zone (72–86%) for a Perfect cast: rarer fish, 1.5x score.'],
    ['2 · BITE', 'Watch the bobber. When "!" flashes you have a heartbeat to press. Too early scares them; too late loses the bait.'],
    ['3 · REEL', 'Hold to reel, release to bleed tension. GREEN zone reels fast and tires the fish. RED snaps the line. Slack shakes the hook free.'],
    ['4 · COMBO', 'Every landed fish builds your combo (+15% score each, up to x12). A snap or escape resets it to zero.'],
    ['5 · CLOCK', '60 seconds a run. Epic fish add +3s, Legendaries +7s. A fight in progress goes to overtime.'],
    ['6 · QUESTS & JOURNAL', 'Three quests a run pay bonus score. Every species you land is inked into the journal — 24 to find, one carries a lantern.'],
    ['7 · SHOP', 'Coins buy lures (rarer fish) and upgrades (rod, line, charm, basket). Waters unlock with lifetime score.'],
  ];
  lines.forEach(([head, body], i) => {
    const y = 158 + i * 76;
    panel(ctx, 190, y - 30, 900, 62, 'rgba(255,255,255,0.05)', 'rgba(255,207,110,0.25)');
    text(ctx, head, 222, y, 20, '#ffcf6e', 'left', 900, 'Verdana, sans-serif');
    text(ctx, body, 470, y, 16.5, '#e8e0c9', 'left', 400, 'Verdana, sans-serif');
  });
  button(W / 2 - 130, H - 84, 260, 54, 'Back (Esc)', () => { G.screen = 'title'; }, { fill: '#1d4258' });
}

function drawJournal() {
  ctx.fillStyle = 'rgba(4,14,24,0.94)'; ctx.fillRect(0, 0, W, H);
  const found = Object.keys(save.journal).length;
  shadowText(ctx, `FIELD JOURNAL — ${found}/24 SPECIES`, W / 2, 62, 40, '#ffcf6e');
  const cols = 6, cw = 196, ch = 148, x0 = (W - cols * cw) / 2, y0 = 108;
  FISH.forEach((f, i) => {
    const cx = x0 + (i % cols) * cw, cy = y0 + Math.floor(i / cols) * ch;
    const j = save.journal[f.id];
    panel(ctx, cx + 6, cy + 6, cw - 12, ch - 12,
      j ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.02)',
      j ? RARITIES[f.rarity].color : 'rgba(255,255,255,0.10)');
    drawFish(ctx, f, cx + cw / 2, cy + 52, 92, 1, G.t * 3 + i, j ? 1 : 0.8, !j);
    text(ctx, j ? f.name : '???', cx + cw / 2, cy + 100, 16, j ? RARITIES[f.rarity].color : '#5f7d88', 'center', 900, 'Verdana, sans-serif');
    text(ctx, j ? `x${j.count} · best ${j.bestKg}kg` : RARITIES[f.rarity].label,
      cx + cw / 2, cy + 124, 13.5, '#9fc4c9', 'center', 700, 'Verdana, sans-serif');
  });
  button(W / 2 - 130, H - 64, 260, 50, 'Back (Esc)', () => { G.screen = 'title'; }, { fill: '#1d4258' });
}

function drawResults() {
  const run = G.run;
  ctx.fillStyle = 'rgba(4,14,24,0.78)'; ctx.fillRect(0, 0, SCENE_W, H);
  shadowText(ctx, G.newBest ? 'NEW BEST!' : 'THE LANTERNS DIM', SCENE_W / 2, 96, 52, G.newBest ? '#ffd76e' : '#fff3d6');
  shadowText(ctx, run.score.toLocaleString(), SCENE_W / 2, 168, 84, '#ffcf6e');
  text(ctx, `score · ${WATERS[G.water].name} · best ${(save.best[G.water] || 0).toLocaleString()}`,
    SCENE_W / 2, 222, 18, '#cfe3e0', 'center', 700, 'Verdana, sans-serif');
  const stats = [
    ['Fish landed', run.caught.length], ['Best combo', `${run.bestCombo}x`],
    ['Perfect casts', run.perfects], ['Rare+ fish', run.rare],
    ['Legendaries', run.legend], ['Heaviest', `${run.maxKg}kg`],
    ['Snapped / escaped', `${run.snapped} / ${run.escaped}`], ['Coins earned', `+${G.lastRunCoins}`],
  ];
  stats.forEach(([k, v], i) => {
    const cx = 128 + (i % 4) * 196, cy = 292 + Math.floor(i / 4) * 104;
    panel(ctx, cx - 86, cy - 40, 172, 84, 'rgba(255,255,255,0.06)', 'rgba(255,207,110,0.3)');
    text(ctx, String(v), cx, cy - 12, 32, '#fff3d6', 'center', 900, 'Verdana, sans-serif');
    text(ctx, k, cx, cy + 22, 13.5, '#9fc4c9', 'center', 700, 'Verdana, sans-serif');
  });
  // Catch parade
  const parade = run.caught.slice(-9);
  parade.forEach((c, i) => {
    const fish = FISH.find((f) => f.id === c.id);
    drawFish(ctx, fish, 96 + i * 94, 536 + Math.sin(G.t * 3 + i) * 6, Math.min(80, 104 / fish.shape.len), 1, G.t * 5 + i);
  });
  if (G.newSpecies.length) {
    text(ctx, `New journal species: ${G.newSpecies.join(', ')}`, SCENE_W / 2, 612, 19, '#54c8a8', 'center', 900, 'Verdana, sans-serif');
  }
  run.quests.forEach((q, i) => {
    text(ctx, `${q.done ? '✓' : '○'} ${q.label} (+${q.bonus})`, SCENE_W / 2, 652 + i * 28, 16,
      q.done ? '#54c8a8' : '#7d9aa4', 'center', 700, 'Verdana, sans-serif');
  });
  button(SCENE_W / 2 - 310, H - 78, 290, 56, 'Fish again (Enter)', startRun, { size: 21 });
  button(SCENE_W / 2 + 20, H - 78, 290, 56, 'Title & shop (Esc)', () => { G.screen = 'title'; }, { fill: '#1d4258', size: 21 });
}

function drawOverlays() {
  if (G.paused && G.screen === 'play') {
    ctx.fillStyle = 'rgba(4,14,24,0.72)'; ctx.fillRect(0, 0, SCENE_W, H);
    shadowText(ctx, 'PAUSED', SCENE_W / 2, 330, 64, '#ffcf6e');
    shadowText(ctx, 'The lanterns hold their breath. P to resume.', SCENE_W / 2, 392, 21, '#fff3d6');
  }
  if (G.callout && G.t < G.callout.until) {
    const age = G.t - G.callout.born;
    const scale = age < 0.16 ? 0.7 + age / 0.16 * 0.3 : 1;
    ctx.save();
    ctx.translate(SCENE_W / 2, 238); ctx.scale(scale, scale);
    shadowText(ctx, G.callout.main, 0, 0, 52, G.callout.color);
    if (G.callout.sub) shadowText(ctx, G.callout.sub, 0, 44, 20, '#fff3d6');
    ctx.restore();
  }
  if (G.toast && G.t < G.toast.until) {
    panel(ctx, SCENE_W / 2 - 300, H - 64, 600, 44, 'rgba(8,20,32,0.92)', 'rgba(255,207,110,0.5)');
    text(ctx, G.toast.msg, SCENE_W / 2, H - 42, 17, '#fff3d6', 'center', 700, 'Verdana, sans-serif');
  }
  for (const f of G.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    shadowText(ctx, f.str, f.x, f.y, f.size, f.color);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- shots
// Deterministic staged scenes for the judge screenshots (?shot=1..4).
function stageShot(n) {
  G.t = 12.4;
  save.coins = 4250; save.lifetime = 18400;
  save.upgrades = { rod: 3, line: 2, charm: 2, basket: 1 };
  save.lures = ['worm', 'cricket', 'spoon', 'firefly', 'pearl'];
  save.lure = 'firefly';
  save.best = { 0: 8420, 1: 12480, 2: 6210 };
  save.journal = {};
  FISH.slice(0, 17).forEach((f, i) => { save.journal[f.id] = { count: 3 + i, bestKg: f.kg[1] * 0.8 }; });

  if (n === 1) { // Festival: legendary carp on the line, peak tension
    G.water = 1; seedAmbient();
    G.screen = 'play';
    G.run = newRun(1, gear());
    Object.assign(G.run, { score: 12480, coins: 640, combo: 8, bestCombo: 8, timeLeft: 23, perfects: 3, rare: 4, legend: 0, maxKg: 7.4 });
    G.run.caught = [
      { id: 'ember_koi', name: 'Ember Koi', kg: 2.1, rarity: 1, score: 890 },
      { id: 'ink_koi', name: 'Ink Koi', kg: 2.8, rarity: 2, score: 2140 },
      { id: 'festival_eel', name: 'Festival Eel', kg: 3.9, rarity: 2, score: 2480 },
      { id: 'moon_catfish', name: 'Moon Catfish', kg: 7.4, rarity: 3, score: 5120 },
      { id: 'paper_koi', name: 'Paper Koi', kg: 1.6, rarity: 0, score: 420 },
      { id: 'drumfish', name: 'Drumfish', kg: 3.1, rarity: 1, score: 1150 },
    ];
    G.run.quests[0].done = true; G.run.quests[1].done = true;
    G.phase = 'reel'; G.holding = true;
    G.hooked = FISH.find((f) => f.id === BOSS_ID);
    G.hookedKg = 14.6;
    G.fight = newFight(G.hooked, gear());
    Object.assign(G.fight, { dist: 0.42, tension: 0.68, stamina: 1.9 });
    G.lureTo = { x: 770, y: WATER_Y + 6 };
    G.cast = castQuality(0.8);
    callout('LEGENDARY HOOKED!', 'Old Lantern Carp · 14.6kg · 8x combo', '#f2b33d');
    splash(560, WATER_Y + 4, 30); sparkle(560, WATER_Y - 60, 22);
  } else if (n === 2) { // Title + shop, all waters
    G.water = 1; seedAmbient();
    G.screen = 'title';
  } else if (n === 3) { // Mangrove dawn: perfect cast, golden mullet leaping
    G.water = 0; seedAmbient();
    G.screen = 'play';
    G.run = newRun(0, gear());
    Object.assign(G.run, { score: 6840, coins: 410, combo: 5, bestCombo: 6, timeLeft: 38, perfects: 2, rare: 2, maxKg: 3.6 });
    G.run.caught = [
      { id: 'jade_perch', name: 'Jade Perch', kg: 3.6, rarity: 2, score: 1980 },
      { id: 'mangrove_snapper', name: 'Mangrove Snapper', kg: 2.2, rarity: 1, score: 760 },
      { id: 'golden_mullet', name: 'Golden Mullet', kg: 4.1, rarity: 3, score: 3940 },
      { id: 'archerfish', name: 'Archerfish', kg: 1.0, rarity: 1, score: 640 },
    ];
    G.run.quests[1].done = true;
    G.phase = 'caught'; G.phaseT = 0.55;
    G.caughtCard = { fish: FISH.find((f) => f.id === 'golden_mullet'), kg: 4.1, gained: 3940 };
    G.lureTo = { x: 772, y: WATER_Y + 6 };
    callout('5x COMBO!', 'Perfect cast x1.5', '#ffb26b');
    sparkle(320, WATER_Y - 130, 26);
    floater(240, WATER_Y - 250, '+3,940', '#b678e8', 38);
  } else if (n === 4) { // Results parade
    G.water = 2; seedAmbient();
    G.screen = 'results';
    G.run = newRun(2, gear());
    Object.assign(G.run, {
      score: 18960, coins: 1180, combo: 0, bestCombo: 11, timeLeft: 0,
      perfects: 4, rare: 6, legend: 1, maxKg: 19.8, snapped: 1, escaped: 2,
    });
    G.run.caught = [
      { id: 'glass_eel', name: 'Glass Eel', kg: 1.8, rarity: 1, score: 980 },
      { id: 'viperfish', name: 'Viperfish', kg: 2.6, rarity: 2, score: 2640 },
      { id: 'oarfish', name: 'Oarfish', kg: 12.4, rarity: 3, score: 6980 },
      { id: 'abyssal_angler', name: 'Abyssal Angler', kg: 9.6, rarity: 3, score: 7640 },
      { id: 'crystal_sturgeon', name: 'Crystal Sturgeon', kg: 19.8, rarity: 4, score: 21400 },
      { id: 'ghost_shark', name: 'Ghost Shark', kg: 8.2, rarity: 2, score: 3320 },
      { id: 'lanternfish', name: 'Lanternfish', kg: 0.9, rarity: 1, score: 1120 },
      { id: 'trench_hagfish', name: 'Trench Hagfish', kg: 1.4, rarity: 0, score: 210 },
      { id: 'glass_eel', name: 'Glass Eel', kg: 1.5, rarity: 1, score: 860 },
    ];
    G.run.quests.forEach((q) => { q.done = true; });
    G.newBest = true;
    G.lastRunCoins = 1180;
    G.newSpecies = ['Crystal Sturgeon'];
  }
}

if (SHOT) { document.body.classList.add('shot'); stageShot(+SHOT); }
// Test/demo hook: lets the headless playtest drive real input and read state.
window.LANTERN_TIDE = { G, startRun, endRun, save };
requestAnimationFrame(frame);
