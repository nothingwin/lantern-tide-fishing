// LANTERN TIDE species table: 24 fish across 3 waters, 5 rarity tiers, 1 boss.
// Each species carries its own palette, body shape and fight profile so the
// procedural renderer and the tension sim never need per-fish special cases.

export const RARITIES = [
  { id: 'common',    label: 'Common',    color: '#b8c7c9', mult: 1,  weight: 46 },
  { id: 'uncommon',  label: 'Uncommon',  color: '#7fd08a', mult: 2,  weight: 27 },
  { id: 'rare',      label: 'Rare',      color: '#5aa9e6', mult: 4,  weight: 15 },
  { id: 'epic',      label: 'Epic',      color: '#b678e8', mult: 8,  weight: 8 },
  { id: 'legendary', label: 'Legendary', color: '#f2b33d', mult: 16, weight: 4 },
];

export const WATERS = [
  {
    id: 'mangrove', name: 'Mangrove Dawn', sub: 'Roots, mist and first light',
    sky: ['#2b4a5e', '#7fb0a5', '#f4c98a'], water: ['#1d5c5c', '#0d363e'],
    sun: '#ffd9a0', sunY: 150, accent: '#ffb26b', unlock: 0,
    blurb: 'Calm shallows, honest fights.',
  },
  {
    id: 'festival', name: 'Lantern Festival', sub: 'Paper lights on black water',
    sky: ['#101a3d', '#27356e', '#6b4a8a'], water: ['#16324f', '#081a2e'],
    sun: '#f6ead2', sunY: 96, accent: '#ffcf6e', unlock: 1500,
    blurb: 'Bold fish chase the lantern glow.',
  },
  {
    id: 'trench', name: 'The Glass Trench', sub: 'Bioluminescent deep, no moon',
    sky: ['#04101f', '#0a2438', '#123a4a'], water: ['#0a2e3e', '#03141f'],
    sun: '#9fe8ff', sunY: 70, accent: '#54e0c8', unlock: 6000,
    blurb: 'The deep keeps its monsters.',
  },
];

// shape: body proportions for the renderer. fight: stamina / surge / speed.
export const FISH = [
  // Mangrove Dawn
  { id:'mudskipper', name:'Mudskipper', water:0, rarity:0, base:40,  kg:[0.1,0.5],  body:'#8a9a6b', belly:'#d8dcb8', fin:'#6b7d4f', pattern:'spots',  shape:{len:0.8,h:0.34,tail:0.5}, fight:{stam:0.5,surge:0.4,speed:0.8}, note:'Walks the mud at low tide, judging you.' },
  { id:'silver_dace', name:'Silver Dace', water:0, rarity:0, base:55, kg:[0.2,0.9],  body:'#c3d2d6', belly:'#eef4f2', fin:'#8fb3ba', pattern:'stripe', shape:{len:1.0,h:0.30,tail:0.7}, fight:{stam:0.6,surge:0.5,speed:1.1}, note:'A coin-flash school fish, quick as gossip.' },
  { id:'mangrove_snapper', name:'Mangrove Snapper', water:0, rarity:1, base:110, kg:[0.8,2.6], body:'#c96f4a', belly:'#f2c9a4', fin:'#9c4f30', pattern:'bands', shape:{len:1.05,h:0.42,tail:0.6}, fight:{stam:1.0,surge:0.9,speed:0.9}, note:'Lives in the roots, bites like a door slam.' },
  { id:'archerfish', name:'Archerfish', water:0, rarity:1, base:130, kg:[0.4,1.2], body:'#d9c98a', belly:'#f6eec9', fin:'#a8945a', pattern:'bands', shape:{len:0.95,h:0.38,tail:0.55}, fight:{stam:0.8,surge:0.7,speed:1.2}, note:'Spits water jets at insects. And at anglers.' },
  { id:'jade_perch', name:'Jade Perch', water:0, rarity:2, base:240, kg:[1.2,3.8], body:'#3f9a72', belly:'#bfe6cf', fin:'#2b7355', pattern:'scales', shape:{len:1.1,h:0.46,tail:0.65}, fight:{stam:1.4,surge:1.1,speed:0.9}, note:'Scales the colour of river glass after rain.' },
  { id:'golden_mullet', name:'Golden Mullet', water:0, rarity:3, base:480, kg:[1.5,4.5], body:'#e8b33d', belly:'#fbe3a1', fin:'#c48f22', pattern:'stripe', shape:{len:1.15,h:0.40,tail:0.75}, fight:{stam:1.8,surge:1.5,speed:1.3}, note:'Leaps at dawn. Half the village has a story.' },
  { id:'root_king', name:'The Root King', water:0, rarity:4, base:1100, kg:[6,14], body:'#5d7d3a', belly:'#d9c98a', fin:'#425c28', pattern:'moss', shape:{len:1.5,h:0.55,tail:0.8}, fight:{stam:3.2,surge:2.2,speed:0.8}, note:'Older than the dock. Roots grow from his back.' },
  // Lantern Festival
  { id:'paper_koi', name:'Paper Koi', water:1, rarity:0, base:60, kg:[0.5,1.8], body:'#f2e3c9', belly:'#fff8ea', fin:'#e8b33d', pattern:'patch', shape:{len:1.1,h:0.44,tail:0.9}, fight:{stam:0.7,surge:0.5,speed:0.7}, note:'White as festival paper, drifting with the lights.' },
  { id:'ember_koi', name:'Ember Koi', water:1, rarity:1, base:150, kg:[0.8,2.4], body:'#e86a3d', belly:'#fbd9b8', fin:'#c24e28', pattern:'patch', shape:{len:1.12,h:0.45,tail:0.95}, fight:{stam:1.0,surge:0.9,speed:0.9}, note:'Glows faintly when the drums start.' },
  { id:'ink_koi', name:'Ink Koi', water:1, rarity:2, base:300, kg:[1.0,3.2], body:'#2e3448', belly:'#8a93b8', fin:'#1c2130', pattern:'patch', shape:{len:1.15,h:0.44,tail:1.0}, fight:{stam:1.5,surge:1.2,speed:1.0}, note:'A brushstroke that learned to swim.' },
  { id:'festival_eel', name:'Festival Eel', water:1, rarity:2, base:340, kg:[1.4,4.2], body:'#6b4a8a', belly:'#c9aee0', fin:'#4d3366', pattern:'stripe', shape:{len:1.9,h:0.26,tail:0.4}, fight:{stam:1.9,surge:1.6,speed:1.2}, note:'Ties itself in knots around lantern poles.' },
  { id:'moon_catfish', name:'Moon Catfish', water:1, rarity:3, base:620, kg:[3,9], body:'#7d8aa8', belly:'#dfe6f2', fin:'#5a6a88', pattern:'spots', shape:{len:1.35,h:0.50,tail:0.7}, fight:{stam:2.4,surge:1.8,speed:0.8}, note:'Whiskers longer than the fishing line.' },
  { id:'lantern_carp', name:'Old Lantern Carp', water:1, rarity:4, base:1500, kg:[8,18], body:'#f2b33d', belly:'#fff0c9', fin:'#e86a3d', pattern:'scales', shape:{len:1.6,h:0.62,tail:1.0}, fight:{stam:3.8,surge:2.6,speed:0.9}, note:'Carries a lit lantern in its mouth, every festival, 40 years.' },
  { id:'drumfish', name:'Drumfish', water:1, rarity:1, base:170, kg:[1.2,3.6], body:'#a85a6b', belly:'#eec9d2', fin:'#7d3f4f', pattern:'bands', shape:{len:1.1,h:0.52,tail:0.6}, fight:{stam:1.2,surge:1.3,speed:0.8}, note:'Booms from the deep in time with the parade.' },
  { id:'spark_minnow', name:'Spark Minnow', water:1, rarity:0, base:45, kg:[0.05,0.3], body:'#ffd76e', belly:'#fff3c9', fin:'#e8a83d', pattern:'stripe', shape:{len:0.7,h:0.28,tail:0.6}, fight:{stam:0.4,surge:0.6,speed:1.5}, note:'A living firework that never quite goes off.' },
  // Glass Trench
  { id:'glass_eel', name:'Glass Eel', water:2, rarity:1, base:220, kg:[0.6,2.0], body:'#a8d8e0', belly:'#e8f7f9', fin:'#7fb8c4', pattern:'glass', shape:{len:1.8,h:0.24,tail:0.4}, fight:{stam:1.3,surge:1.0,speed:1.1}, note:'Transparent. You see the hook through it.' },
  { id:'lanternfish', name:'Lanternfish', water:2, rarity:1, base:260, kg:[0.3,1.1], body:'#3a5a7d', belly:'#9fc4e0', fin:'#2b4560', pattern:'glow', shape:{len:0.9,h:0.46,tail:0.6}, fight:{stam:1.1,surge:0.9,speed:1.0}, note:'Its own headlamp, forever searching.' },
  { id:'viperfish', name:'Viperfish', water:2, rarity:2, base:460, kg:[0.8,2.8], body:'#2b3a4a', belly:'#6b8aa0', fin:'#1a2836', pattern:'glow', shape:{len:1.25,h:0.40,tail:0.7}, fight:{stam:1.9,surge:1.9,speed:1.3}, note:'Teeth too big for its mouth. A trench classic.' },
  { id:'oarfish', name:'Oarfish', water:2, rarity:3, base:900, kg:[5,15], body:'#c9d6de', belly:'#f2f7f9', fin:'#e86a6b', pattern:'ribbon', shape:{len:2.4,h:0.30,tail:0.3}, fight:{stam:2.8,surge:1.7,speed:1.0}, note:'A silver ribbon longer than the boat.' },
  { id:'abyssal_angler', name:'Abyssal Angler', water:2, rarity:3, base:1050, kg:[4,12], body:'#241f33', belly:'#5a5178', fin:'#171327', pattern:'glow', shape:{len:1.2,h:0.68,tail:0.55}, fight:{stam:3.0,surge:2.3,speed:0.7}, note:'It was fishing for you first.' },
  { id:'crystal_sturgeon', name:'Crystal Sturgeon', water:2, rarity:4, base:2200, kg:[10,26], body:'#bfe8f2', belly:'#ffffff', fin:'#8ad0e0', pattern:'crystal', shape:{len:1.8,h:0.52,tail:0.8}, fight:{stam:4.4,surge:2.8,speed:0.9}, note:'Armoured in trench glass. Sings under pressure.' },
  { id:'trench_hagfish', name:'Trench Hagfish', water:2, rarity:0, base:90, kg:[0.5,1.6], body:'#8a7d8a', belly:'#d2c9d2', fin:'#6b5f6b', pattern:'plain', shape:{len:1.5,h:0.28,tail:0.35}, fight:{stam:0.9,surge:0.7,speed:0.7}, note:'Slime for days. The journal entry writes itself.' },
  { id:'ghost_shark', name:'Ghost Shark', water:2, rarity:2, base:560, kg:[3,10], body:'#9ab8c4', belly:'#eef6f8', fin:'#7498a8', pattern:'plain', shape:{len:1.7,h:0.48,tail:0.9}, fight:{stam:2.6,surge:2.1,speed:1.2}, note:'Dead eyes, living hunger, no reflection.' },
  { id:'boot', name:'Old Boot', water:-1, rarity:0, base:5, kg:[0.8,1.2], body:'#6b4a33', belly:'#8a6547', fin:'#4d3322', pattern:'boot', shape:{len:0.9,h:0.6,tail:0.2}, fight:{stam:0.2,surge:0.1,speed:0.2}, note:'Someone, somewhere, hops home.' },
];

export const BOSS_ID = 'lantern_carp';

export const LURES = [
  { id:'worm',    name:'River Worm',    icon:'~',  rareBonus:0,    biteSpeed:1.0,  cost:0,   desc:'Honest bait. Everything nibbles.' },
  { id:'cricket', name:'Cricket',       icon:'c',  rareBonus:0.02, biteSpeed:1.15, cost:150, desc:'Louder splash, faster bites.' },
  { id:'spoon',   name:'Brass Spoon',   icon:'o',  rareBonus:0.04, biteSpeed:1.05, cost:400, desc:'Flashes like a drowning coin.' },
  { id:'firefly', name:'Firefly Jar',   icon:'*',  rareBonus:0.07, biteSpeed:1.1,  cost:900, desc:'Night fish cannot resist the glow.' },
  { id:'pearl',   name:'Moon Pearl',    icon:'O',  rareBonus:0.10, biteSpeed:0.95, cost:1800,desc:'Slow bite, rich fish.' },
  { id:'crystal', name:'Trench Crystal',icon:'<>', rareBonus:0.14, biteSpeed:1.0,  cost:3500,desc:'Sings at a pitch only legends hear.' },
  { id:'lantern', name:'Mini Lantern',  icon:'[]', rareBonus:0.18, biteSpeed:1.2,  cost:6000,desc:'A festival in miniature. The Carp approves.' },
  { id:'star',    name:'Fallen Star',   icon:'+',  rareBonus:0.24, biteSpeed:1.25, cost:10000,desc:'It fell. You tied string to it. Fair.' },
];

export const UPGRADES = [
  { id:'rod',   name:'Rod',   max:5, baseCost:200, desc:'+reel power each level', per:'reel' },
  { id:'line',  name:'Line',  max:5, baseCost:200, desc:'+tension headroom each level', per:'line' },
  { id:'charm', name:'Charm', max:5, baseCost:300, desc:'+combo window each level', per:'charm' },
  { id:'basket',name:'Basket',max:5, baseCost:250, desc:'+2s run time each level', per:'time' },
];

export const QUESTS = [
  { id:'five',   label:'Catch 5 fish',        goal:5,  metric:'caught', bonus:300 },
  { id:'rare',   label:'Catch a Rare+',       goal:1,  metric:'rare',   bonus:400 },
  { id:'combo5', label:'Reach x5 combo',      goal:5,  metric:'combo',  bonus:500 },
  { id:'heavy',  label:'Land a 5kg+ fish',    goal:5,  metric:'kg',     bonus:450 },
  { id:'perfect',label:'2 Perfect casts',     goal:2,  metric:'perfect',bonus:350 },
  { id:'legend', label:'Catch a Legendary',   goal:1,  metric:'legend', bonus:1500 },
];
