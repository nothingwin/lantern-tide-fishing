// Pure fishing sim: cast quality, species pick, tension fight, scoring, combo.
// No DOM, no canvas: tests drive this directly, the renderer only reads state.
import { FISH, RARITIES, QUESTS } from '../data/fish.js';
import { clamp } from '../engine/rng.js';

export const RUN_SECONDS = 60;

// Cast power 0..1 maps to a landing ring. The sweet ring (perfect) is where
// the lantern light pools; too short = shallows (junk), too far = snag risk.
export function castQuality(power) {
  if (power >= 0.72 && power <= 0.86) return { id: 'perfect', label: 'PERFECT CAST', rareShift: 0.10, biteBonus: 0.5 };
  if (power >= 0.55 && power < 0.72) return { id: 'good', label: 'Good cast', rareShift: 0.04, biteBonus: 0.25 };
  if (power > 0.86 && power <= 0.96) return { id: 'deep', label: 'Deep water', rareShift: 0.06, biteBonus: 0 };
  if (power > 0.96) return { id: 'snag', label: 'Snag risk!', rareShift: -0.05, biteBonus: -0.3 };
  return { id: 'shallow', label: 'Shallows', rareShift: -0.08, biteBonus: -0.2 };
}

// Pick a species for a water. rareShift (cast + lure) moves probability mass
// from common toward the top tiers; the boot haunts bad casts in every water.
export function pickFish(rng, waterIdx, rareShift = 0) {
  if (rng.chance(clamp(0.05 - rareShift, 0.01, 0.16))) {
    return FISH.find((f) => f.id === 'boot');
  }
  const pool = FISH.filter((f) => f.water === waterIdx);
  const tiers = RARITIES.map((r, i) => ({
    rarity: i,
    weight: Math.max(0.2, r.weight * (1 + rareShift * (i - 1) * 2.2)),
  })).filter((t) => pool.some((f) => f.rarity === t.rarity));
  const tier = rng.weighted(tiers).rarity;
  const inTier = pool.filter((f) => f.rarity === tier);
  return inTier[Math.floor(rng.next() * inTier.length)];
}

export function rollWeight(rng, fish) {
  const [lo, hi] = fish.kg;
  // Skew small: giants are events, not the median.
  return +(lo + (hi - lo) * Math.pow(rng.next(), 1.6)).toFixed(2);
}

// One fight tick. Player holds to reel (tension climbs, fish comes closer)
// and releases to bleed tension while the fish surges. Tension in the green
// band reels fastest; red risks a snap, slack risks the hook shaking free.
export function newFight(fish, gear = {}) {
  return {
    fish,
    dist: 1,                       // 1 = far, 0 = landed
    tension: 0.35,                 // 0 slack .. 1 snap
    stamina: fish.fight.stam,
    surgeT: 0, surge: 0,
    slackT: 0, redT: 0,
    reelPower: 0.19 + 0.04 * (gear.rod || 0),
    lineBonus: 0.05 * (gear.line || 0),
    done: null,                    // 'landed' | 'snapped' | 'escaped'
  };
}

export function fightTick(f, dt, holding, rng) {
  if (f.done) return f;
  // Surge scheduling: stronger fish surge harder and oftener.
  f.surgeT -= dt;
  if (f.surgeT <= 0) {
    f.surge = f.fish.fight.surge * rng.range(0.5, 1.15);
    f.surgeT = rng.range(0.7, 1.6) / f.fish.fight.speed;
  }
  f.surge = Math.max(0, f.surge - dt * 1.4);

  const greenLo = 0.38, greenHi = 0.78 + f.lineBonus;
  if (holding) {
    f.tension += dt * (0.55 + f.surge * 0.55);
    const inGreen = f.tension >= greenLo && f.tension <= greenHi;
    const rate = f.reelPower * (inGreen ? 1.35 : 0.55) / (0.6 + f.stamina * 0.45);
    f.dist -= dt * rate;
    f.stamina = Math.max(0.15, f.stamina - dt * (inGreen ? 0.30 : 0.12));
  } else {
    f.tension -= dt * 0.85;
    f.dist += dt * 0.035 * f.surge;          // fish takes line back
    f.stamina = Math.min(f.fish.fight.stam, f.stamina + dt * 0.05);
  }
  f.tension = clamp(f.tension, 0, 1.15);

  if (f.tension > 1) f.redT += dt; else f.redT = Math.max(0, f.redT - dt * 2);
  if (f.tension < 0.08) f.slackT += dt; else f.slackT = Math.max(0, f.slackT - dt * 2);
  if (f.redT > 0.45) f.done = 'snapped';
  else if (f.slackT > 1.1) f.done = 'escaped';
  else if (f.dist <= 0) { f.dist = 0; f.done = 'landed'; }
  return f;
}

export function scoreCatch(fish, kg, combo, castId) {
  const rarity = RARITIES[fish.rarity];
  const sizeFrac = (kg - fish.kg[0]) / Math.max(0.01, fish.kg[1] - fish.kg[0]);
  const sizeBonus = 1 + sizeFrac * 0.9;
  const comboMult = 1 + Math.min(combo, 12) * 0.15;
  const castMult = castId === 'perfect' ? 1.5 : castId === 'good' ? 1.15 : 1;
  return Math.round(fish.base * rarity.mult * sizeBonus * comboMult * castMult);
}

export function coinsFor(score) { return Math.max(1, Math.round(score / 12)); }

// Run bookkeeping: quests, combo, tallies. Renderer reads, sim decides.
export function newRun(waterIdx, gear = {}) {
  return {
    water: waterIdx,
    timeLeft: RUN_SECONDS + 2 * (gear.basket || 0),
    score: 0, coins: 0, caught: [], combo: 0, bestCombo: 0,
    perfects: 0, rare: 0, legend: 0, maxKg: 0, snapped: 0, escaped: 0,
    quests: QUESTS.slice(0, 3).map((q) => ({ ...q, done: false })),
  };
}

export function recordCatch(run, fish, kg, castId) {
  run.combo += 1;
  run.bestCombo = Math.max(run.bestCombo, run.combo);
  if (castId === 'perfect') run.perfects += 1;
  if (fish.rarity >= 2) run.rare += 1;
  if (fish.rarity >= 4) run.legend += 1;
  run.maxKg = Math.max(run.maxKg, kg);
  const gained = scoreCatch(fish, kg, run.combo, castId);
  run.score += gained;
  run.coins += coinsFor(gained);
  run.caught.push({ id: fish.id, name: fish.name, kg, rarity: fish.rarity, score: gained });
  // Rare fish buy time: the lantern burns a little longer.
  if (fish.rarity >= 3) run.timeLeft += 3;
  if (fish.rarity >= 4) run.timeLeft += 4;
  const finished = [];
  for (const q of run.quests) {
    if (q.done) continue;
    const v = q.metric === 'caught' ? run.caught.length
      : q.metric === 'rare' ? run.rare
      : q.metric === 'combo' ? run.bestCombo
      : q.metric === 'kg' ? run.maxKg
      : q.metric === 'perfect' ? run.perfects
      : run.legend;
    if (v >= q.goal) { q.done = true; run.score += q.bonus; run.coins += coinsFor(q.bonus); finished.push(q); }
  }
  return { gained, finished };
}

export function recordMiss(run, kind) {
  run.combo = 0;
  if (kind === 'snapped') run.snapped += 1;
  if (kind === 'escaped') run.escaped += 1;
}
