// Local evaluator for the sim: node tests/sim.test.mjs
import assert from 'node:assert';
import { makeRng } from '../game/src/engine/rng.js';
import { castQuality, pickFish, rollWeight, newFight, fightTick, scoreCatch, newRun, recordCatch, recordMiss } from '../game/src/sim/fishing.js';
import { FISH } from '../game/src/data/fish.js';

let pass = 0; const ok = (name, fn) => { fn(); pass++; console.log('ok -', name); };

ok('cast rings ordered', () => {
  assert.equal(castQuality(0.8).id, 'perfect');
  assert.equal(castQuality(0.6).id, 'good');
  assert.equal(castQuality(0.3).id, 'shallow');
  assert.equal(castQuality(0.99).id, 'snag');
  assert.ok(castQuality(0.8).rareShift > castQuality(0.3).rareShift);
});

ok('species pool respects water, boot appears on bad casts', () => {
  const rng = makeRng(7); let boots = 0;
  for (let i = 0; i < 2000; i++) {
    const f = pickFish(rng, 1, -0.08);
    assert.ok(f.water === 1 || f.id === 'boot', f.id);
    if (f.id === 'boot') boots++;
  }
  assert.ok(boots > 40, `boots=${boots}`);
});

ok('rare shift raises epic+legendary rate', () => {
  const rate = (shift) => {
    const rng = makeRng(42); let hi = 0;
    for (let i = 0; i < 6000; i++) if (pickFish(rng, 2, shift).rarity >= 3) hi++;
    return hi / 6000;
  };
  assert.ok(rate(0.3) > rate(-0.1) * 1.6, `${rate(0.3)} vs ${rate(-0.1)}`);
});

ok('weights inside species range, skewed small', () => {
  const rng = makeRng(3); const carp = FISH.find(f => f.id === 'lantern_carp');
  let sum = 0;
  for (let i = 0; i < 1000; i++) { const kg = rollWeight(rng, carp); assert.ok(kg >= 8 && kg <= 18); sum += kg; }
  assert.ok(sum / 1000 < 12, `mean=${sum / 1000}`);
});

// A competent bot: reel in green, release in red. Must land most fish,
// and the boss must be a real fight (longer, some losses).
function botFight(fish, seed, gear = {}) {
  const rng = makeRng(seed); const f = newFight(fish, gear); let t = 0;
  while (!f.done && t < 60) {
    const hold = f.tension < 0.72;
    fightTick(f, 1 / 60, hold, rng); t += 1 / 60;
  }
  return { done: f.done, t };
}
ok('bot lands commons fast, boss is a fight', () => {
  const dace = FISH.find(f => f.id === 'silver_dace');
  const carp = FISH.find(f => f.id === 'lantern_carp');
  let landed = 0, tSum = 0;
  for (let s = 1; s <= 40; s++) { const r = botFight(dace, s); if (r.done === 'landed') { landed++; tSum += r.t; } }
  assert.ok(landed >= 36, `dace landed ${landed}/40`);
  assert.ok(tSum / landed < 6, `dace avg ${tSum / landed}s`);
  let bossLanded = 0, bossT = 0;
  for (let s = 1; s <= 40; s++) { const r = botFight(carp, s, { rod: 2, line: 2 }); if (r.done === 'landed') { bossLanded++; bossT += r.t; } }
  assert.ok(bossLanded >= 18, `boss landed ${bossLanded}/40`);
  assert.ok(bossT / Math.max(1, bossLanded) > 7, `boss avg ${bossT / bossLanded}s`);
});

ok('holding forever snaps, never holding escapes', () => {
  const snapper = FISH.find(f => f.id === 'mangrove_snapper');
  const rng1 = makeRng(9); const f1 = newFight(snapper);
  for (let i = 0; i < 60 * 20 && !f1.done; i++) fightTick(f1, 1 / 60, true, rng1);
  assert.equal(f1.done, 'snapped');
  const rng2 = makeRng(9); const f2 = newFight(snapper);
  for (let i = 0; i < 60 * 20 && !f2.done; i++) fightTick(f2, 1 / 60, false, rng2);
  assert.equal(f2.done, 'escaped');
});

ok('scoring: rarity, size, combo, perfect all pay', () => {
  const dace = FISH.find(f => f.id === 'silver_dace');
  const carp = FISH.find(f => f.id === 'lantern_carp');
  assert.ok(scoreCatch(carp, 18, 0, 'good') > scoreCatch(dace, 0.9, 0, 'good') * 20);
  assert.ok(scoreCatch(dace, 0.9, 8, 'perfect') > scoreCatch(dace, 0.2, 0, 'shallow') * 2);
});

ok('run: combo, quests, time bonus, miss resets', () => {
  const run = newRun(1, { basket: 2 });
  assert.equal(run.timeLeft, 64);
  const koi = FISH.find(f => f.id === 'ember_koi');
  for (let i = 0; i < 5; i++) recordCatch(run, koi, 1.5, 'perfect');
  assert.equal(run.combo, 5);
  assert.ok(run.quests.find(q => q.id === 'five').done);
  assert.ok(run.quests.find(q => q.id === 'combo5').done);
  const before = run.timeLeft;
  recordCatch(run, FISH.find(f => f.id === 'lantern_carp'), 12, 'good');
  assert.ok(run.timeLeft > before, 'legendary buys time');
  recordMiss(run, 'snapped');
  assert.equal(run.combo, 0); assert.equal(run.snapped, 1);
});

console.log(`\n${pass}/8 sim tests passed`);
