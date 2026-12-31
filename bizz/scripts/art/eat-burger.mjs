// The drawing on the « Où manger ? » card: a hungry burger with its fries, looking at the button beside it.
// Hand-inked look (brush outlines that swell and taper, marker fills that slip past the line, hatching), made
// with the seeded brush kit of the `illustration-ink-sketch` skill, so a re-run gives the same drawing.
//
//   node scripts/art/eat-burger.mjs /tmp/eat-burger.svg
//
// The app shows assets/images/art/eat-burger.png: this SVG rendered at 3x on a transparent ground, cut out like a
// sticker (a cream border following the drawing, so the ink line reads on the black card), 480 px wide.
// The SVG itself is not used in the app: its paper-grain filters are not drawn by react-native-svg.
import * as K from '../../../.claude/skills/illustration-ink-sketch/scripts/ink-kit.mjs';
const { PAL, OUT, C } = K;
K.setPrefix('bz-');

// a layer: slipped fill, mottle, a dark streak low on the shape, outline in two strokes with a gap at the start
function layer(key, ctrl, fam, { off = [-2.6, 2], streak = null, gloss = null, cuts = [[0.03, 0.5], [0.53, 0.98]], k = 0.32, hair = 3, mottleOp = 0.42 } = {}) {
  const xs = ctrl.map(p => p[0]), ys = ctrl.map(p => p[1]);
  const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const loop = K.fillShape(key, ctrl, fam.c, { off, j: 1.3 });
  K.mottle(loop, fam.d, mottleOp);
  K.clipOpen(loop);
  if (streak) K.stroke(key + 'st', streak, { w: 9, t0: 16, t1: 18, wob: 1.2 }, fam.d, 0.45);
  if (gloss) K.stroke(key + 'gl', gloss, { w: 5, t0: 8, t1: 12 }, '#ffffff', 0.92);
  K.clipClose();
  const dl = K.resample(K.catmull(ctrl, true, 10), 1);
  const st = cuts.map(([a, b], i) => K.stroke(key + 'o' + i, i ? K.ext(K.loopSlice(dl, a, b), 3) : K.loopSlice(dl, a, b), { ...OUT(c, k), dense: true, t0: 10, t1: 8 }));
  if (hair) K.hairs(key + 'h', st[0].C, hair, { c });
  return { loop, c, dl };
}

// ---- contact shadows
K.hatch('cast', K.arc(214, 309, 132, 7, 0, 360, 10), { ang: -58, sp: 3, w: 1.0, inset: 1.2, over: 0.4, op: 0.9 });

// ---- fries, behind the burger's shoulder: sticks first, then the cone that holds them, its shadow side hatched
K.hatch('cast2', K.arc(362, 301, 42, 5, 0, 360, 10), { ang: -58, sp: 3.1, w: 1.0, inset: 1.2, over: 0.4, op: 0.9 });
const sticks = [[[334, 214], [322, 130]], [[346, 214], [343, 100]], [[358, 214], [366, 112]], [[370, 214], [390, 126]], [[380, 214], [408, 152]]];
sticks.forEach((s, i) => {
  const T = K.tube(K.resample(K.catmull([s[0], [(s[0][0] + s[1][0]) / 2 + (i % 2 ? 2 : -2), (s[0][1] + s[1][1]) / 2], s[1]], false, 14), 1.2), () => 13);
  K.shadeTube('fry' + i, T, PAL.yellow, { sh: -0.7, streak: 5, rib: false });
  K.limbOutline('fry' + i, T, { w: 3.6, max: 3.4, hairsN: i === 1 ? 2 : 0 });
});
const cone = [[316, 196], [340, 202], [364, 203], [396, 196], [394, 232], [390, 264], [384, 296], [360, 300], [336, 298], [326, 264], [320, 232]];
const box = layer('cone', cone, PAL.red, { off: [2.8, 2], streak: K.arc(358, 250, 34, 46, -40, 80, 6), cuts: [[0.04, 0.47], [0.5, 0.97]] });
K.clipOpen(box.loop);
K.hatch('coneh', [[370, 204], [398, 198], [388, 298], [364, 300], [370, 204]], { ang: -52, sp: 2.8, w: 1.05, inset: 0.6, over: 0.8 });
K.stroke('conerim', [[320, 212], [344, 217], [366, 218], [394, 212]], { w: 1.6, t0: 4, t1: 6 }, K.INK, 0.7);
K.clipClose();
const tag = K.arc(358, 254, 13, 10, 0, 360, 30).slice(0, -1);
K.fillShape('tag', tag, C.paper, { off: [-1, 0.8], j: 0.5 });
K.stroke('tago', K.arc(358, 254, 13, 10, 20, 330, 12), { w: 2, t0: 3, t1: 4, nib: 0.45 });
K.stroke('tagm', [[351, 252], [354, 257], [358, 259], [362, 257], [365, 252]], { w: 2, t0: 2, t1: 3, nib: 0.45 }, PAL.red.d);

// ---- the burger, bottom to top
const bunB = [[98, 274], [150, 271], [210, 270], [270, 271], [324, 274], [327, 288], [314, 301], [278, 307], [210, 309], [142, 307], [108, 301], [95, 288]];
layer('bunB', bunB, PAL.wood, { streak: K.arc(214, 286, 108, 18, 0, 110, 6) });
const patty = [[90, 249], [150, 245], [210, 244], [270, 245], [332, 249], [338, 259], [329, 269], [270, 273], [210, 274], [150, 273], [93, 269], [84, 259]];
const pat = layer('patty', patty, { c: C.soil, d: C.mouth }, { off: [2.4, -2], streak: K.arc(214, 262, 116, 10, 10, 120, 6), hair: 2, mottleOp: 0.5 });
K.clipOpen(pat.loop);
[104, 128, 152, 200, 224, 248, 300, 320].forEach((x, i) => K.stroke('grill' + i, [[x, 268], [x + 9, 252]], { w: 2.2, t0: 3, t1: 4, wob: 0.4 }, C.mouth, 0.75));
[[118, 256], [176, 262], [236, 258], [272, 264], [312, 258]].forEach(([x, y], i) => K.fleck('crumb' + i, x, y, 1.2));
K.clipClose();
const cheese = [[92, 237], [150, 235], [210, 234], [270, 235], [332, 237], [336, 244], [306, 247], [292, 258], [283, 266], [274, 257], [262, 247], [190, 247], [176, 256], [166, 260], [157, 255], [146, 247], [96, 247], [89, 242]];
const chz = layer('cheese', cheese, PAL.yellow, { off: [-2.4, 2.6], hair: 0, cuts: [[0.3, 0.62], [0.64, 0.9]] });
K.clipOpen(chz.loop);
K.stroke('chzgl', [[110, 239], [170, 238], [230, 238]], { w: 2.6, t0: 8, t1: 12 }, '#ffffff', 0.9);
K.stroke('chzsh', [[268, 250], [280, 262], [290, 252]], { w: 5, t0: 4, t1: 5 }, PAL.yellow.d, 0.5);
K.clipClose();
const tomato = [[100, 225], [155, 223], [210, 222], [265, 223], [322, 225], [327, 231], [321, 237], [265, 239], [210, 240], [155, 239], [102, 237], [95, 231]];
const tom = layer('tomato', tomato, PAL.red, { off: [3, 1.8], hair: 0, cuts: [[0.42, 0.62], [0.9, 1.08]] });
K.clipOpen(tom.loop);
K.stroke('tomgl', [[112, 227], [150, 226], [188, 226]], { w: 2.2, t0: 6, t1: 9 }, '#ffffff', 0.85);
[[214, 232], [246, 233], [282, 232], [306, 231]].forEach(([x, y], i) => K.stroke('tomsd' + i, [[x, y - 1.6], [x + 1.2, y + 1.8]], { w: 1.8, t0: 1, t1: 1.5 }, PAL.red.l, 0.95));
K.clipClose();
const lettuce = [[84, 210], [140, 206], [210, 205], [280, 206], [338, 210], [342, 218], [328, 228], [308, 219], [288, 229], [266, 220], [244, 230], [222, 221], [200, 230], [178, 221], [156, 230], [134, 221], [112, 229], [92, 222], [80, 216]];
const let_ = layer('lettuce', lettuce, PAL.green, { off: [-3, 2.2], hair: 2, cuts: [[0.3, 0.64], [0.66, 0.97]] });
K.clipOpen(let_.loop);
K.stroke('letfold', [[92, 219], [150, 224], [214, 224], [280, 224], [336, 219]], { w: 6, t0: 14, t1: 16, wob: 1.4 }, PAL.green.d, 0.42);
[[112, 229], [156, 230], [200, 230], [244, 230], [288, 229], [328, 228]].forEach(([x, y], i) => K.stroke('vein' + i, [[x + (i % 2 ? 3 : -3), 209], [x + 1, 218], [x, y - 2]], { w: 1.3, t0: 2, t1: 4 }, PAL.green.d, 0.85));
K.stroke('letgl', [[100, 211], [132, 209], [164, 209]], { w: 2.2, t0: 6, t1: 8 }, PAL.green.l, 0.9);
K.clipClose();
const bunT = [[92, 204], [96, 172], [114, 142], [148, 120], [194, 109], [240, 110], [282, 124], [312, 150], [328, 182], [331, 206], [296, 212], [210, 214], [124, 212]];
const top = layer('bunT', bunT, PAL.wood, { off: [-3, 2.4], streak: K.arc(214, 176, 104, 60, -8, 70, 6), gloss: K.arc(212, 168, 96, 50, 204, 244, 4), cuts: [[0.02, 0.4], [0.43, 0.74], [0.78, 0.97]], hair: 4 });
K.clipOpen(top.loop);
const cres = [...K.arc(214, 170, 122, 66, -4, 84, 6), ...K.arc(196, 150, 118, 62, 84, -4, 6)]; cres.push(cres[0]);
K.hatch('bunh', cres, { ang: -55, sp: 2.8, w: 1.05, inset: 0.6, over: 0.8 });
K.clipClose();
K.clipOpen(top.loop);
K.stroke('bungl2', K.arc(212, 168, 108, 58, 250, 262, 3), { w: 4, t0: 4, t1: 6 }, '#ffffff', 0.9);
K.stroke('bunrim', [[104, 206], [160, 209], [214, 210], [270, 209], [322, 205]], { w: 5, t0: 16, t1: 18, wob: 1.2 }, PAL.wood.d, 0.4);
K.clipClose();
// a toothpick with a little flag, planted in the bun
K.stroke('pick', [[252, 116], [257, 92], [262, 62]], { w: 2.8, t0: 2, t1: 3, nib: 0.45 });
const flag = [[262, 60], [278, 60], [296, 66], [280, 72], [265, 80]];
const fl = K.fillShape('flag', flag, PAL.red.c, { off: [1.6, 1.2], j: 0.6 });
K.mottle(fl, PAL.red.d, 0.42);
K.stroke('flago1', [[262, 60], [278, 60], [296, 66]], { w: 2.6, t0: 2, t1: 4, nib: 0.45 });
K.stroke('flago2', [[296, 66], [280, 72], [265, 80]], { w: 2.6, t0: 3, t1: 3, nib: 0.45 });
// sesame seeds: small pale drops with an open ink edge
[[128, 168, -30], [146, 138, -18], [270, 132, 26], [300, 160, 40], [304, 190, 12], [206, 122, 4], [118, 192, -8]].forEach(([x, y, a], i) => {
  const seed = K.arc(x, y, 5.2, 2.6, 0, 360, 30).map(p => K.rot(p, [x, y], a));
  K.fillShape('sd' + i, seed.slice(0, -1), C.paper, { off: [-0.8, 0.6], j: 0.3 });
  K.stroke('sdo' + i, K.arc(x, y, 5.2, 2.6, 10, 250, 20).map(p => K.rot(p, [x, y], a)), { w: 1.4, t0: 2, t1: 3 });
});
// the face: eyes on the fries, a hungry open mouth
K.eye('eL', [178, 164], 22, [170, 171], 11);
K.eye('eR', [226, 160], 24.5, [217, 168], 12.2);
K.blush('bl', 150, 192); K.blush('br', 262, 190);
const mouth = [[196, 187], [208, 185], [222, 187], [226, 194], [218, 203], [206, 204], [197, 198]];
const mo = K.fillShape('mouth', mouth, C.mouth, { off: [0.4, 0.3], j: 0.4 });
K.clipOpen(mo); K.fillShape('tongue', [[202, 198], [210, 195], [220, 199], [218, 206], [206, 207]], '#ff7f86', { off: [0, 0], j: 0.3 }); K.clipClose();
K.stroke('mouthO', K.resample(K.catmull(mouth, true, 10), 1), { w: 2.6, t0: 3, t1: 4, nib: 0.45, press: 0.4, pf: 8, dense: true });
const star = (key, x, y, r) => {
  const pts = []; for (let i = 0; i < 8; i++) { const a = (i * 45 - 90) * K.deg, rr = i % 2 ? r * 0.36 : r; pts.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]); }
  const lp = K.fillShape(key, pts, PAL.yellow.c, { off: [-1.2, 1], j: 0.4, dense: true });
  K.mottle(lp, PAL.yellow.d, 0.4);
  K.stroke(key + 'o1', [...pts.slice(0, 5)], { w: 2.4, t0: 3, t1: 4, nib: 0.45, dense: true });
  K.stroke(key + 'o2', [...pts.slice(4), pts[0]], { w: 2.4, t0: 3, t1: 3, nib: 0.45, dense: true });
};
star('st1', 96, 100, 17);
star('st2', 66, 142, 10);
K.svgOut(process.argv[2] ?? 'eat-burger.svg', { label: 'Hungry burger, Ink sketch style' });
