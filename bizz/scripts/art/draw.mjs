// The drawings on the cards of the app: food for « Où manger ? », a trainer and a cake for the quick searches, a bag
// and a calendar for « Objets » and « Services ». Hand-inked look (a brush line that swells and tapers, colour
// that slips past the line, hatching), made with the seeded brush kit of the `illustration-ink-sketch` skill,
// so a re-run gives the same drawings. No faces: the owner asked for the things alone.
//
//   node scripts/art/draw.mjs <out-dir>          every drawing, as <name>.svg
//   node scripts/art/draw.mjs <out-dir> cake     one drawing
//
// The app shows assets/images/art/<name>.png: each SVG rendered at 3x on a transparent ground and cropped to the
// drawing. The drawings shown on a black card also come as <name>-dark, the same with its line in cream.
// The SVGs are not used in the app: their paper-grain filters are not drawn by react-native-svg.
import fs from 'node:fs';
import path from 'node:path';

import * as K from '../../../.claude/skills/illustration-ink-sketch/scripts/ink-kit.mjs';
const { PAL, OUT, C } = K;

// The look chosen by the owner (« moins enfant », 2026-12-31): a fine line, a light wash, and the colours of the
// app only (ink, orange, lime, sand). The kit's bright marker palette is remapped here, once, for every drawing.
const LINE = 0.6;
const WASH = 0.45;
Object.assign(PAL.red, { c: '#FF5A1F', d: '#D9480F', l: '#FF8A5C', deep: '#B93A0A' });
Object.assign(PAL.yellow, { c: '#FFD9A0', d: '#F2B56B', l: '#FFF0D6' });
Object.assign(PAL.green, { c: '#D7FF3E', d: '#B4DC1E', l: '#EEFBB8' });
// bread and biscuit: a toasted sand (a plain sand read as grey once hatched)
Object.assign(PAL.wood, { c: '#F0D2A4', d: '#DDB47A', l: '#FBEBD0', deep: '#C99A5B' });
/** Coins: the one gold of the set. */
const GOLD = { c: '#FFCB6B', d: '#F0A93A', l: '#FFE9B8' };
Object.assign(C, { soil: '#4A3428', mouth: '#26221f', petal: '#FFB79B', blushTick: '#F2875C', paper: '#FFFDF8', paperFold: '#E8DFCC' });
/** On a black card the ink line is drawn in cream instead. */
const CREAM_LINE = '#FFF3DC';
// the watercolour patch over a fill, lighter than the kit's
const wash = (loop, col, op) => K.mottle(loop, col, op * WASH);
const PAPER = { c: C.paper, d: C.paperFold };

// a layer: slipped fill, mottle, a dark streak low on the shape, outline in two strokes with a gap at the start
function layer(key, ctrl, fam, { off = [-2.6, 2], streak = null, gloss = null, cuts = [[0.03, 0.5], [0.53, 0.98]], k = 0.32, mottleOp = 0.42 } = {}) {
  const xs = ctrl.map(p => p[0]), ys = ctrl.map(p => p[1]);
  const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const loop = K.fillShape(key, ctrl, fam.c, { off, j: 1.3 });
  wash(loop, fam.d, mottleOp);
  K.clipOpen(loop);
  if (streak) K.stroke(key + 'st', streak, { w: 9, t0: 16, t1: 18, wob: 1.2 }, fam.d, 0.45);
  if (gloss) K.stroke(key + 'gl', gloss, { w: 5, t0: 8, t1: 12 }, '#ffffff', 0.92);
  K.clipClose();
  const dl = K.resample(K.catmull(ctrl, true, 10), 1);
  const st = cuts.map(([a, b], i) => K.stroke(key + 'o' + i, i ? K.ext(K.loopSlice(dl, a, b), 3) : K.loopSlice(dl, a, b), { ...OUT(c, k), dense: true, t0: 10, t1: 8 }));
  return { loop, c, dl };
}
// control points of a box with soft corners, and of a disc
const box = (x0, y0, x1, y1, r = 8) => { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; return [[x0 + r, y0], [cx, y0 - 1], [x1 - r, y0], [x1, y0 + r], [x1 + 1, cy], [x1, y1 - r], [x1 - r, y1], [cx, y1 + 1], [x0 + r, y1], [x0, y1 - r], [x0 - 1, cy], [x0, y0 + r]]; };
const disc = (cx, cy, rx, ry = rx, n = 12) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i * 360 / n - 90) * K.deg), cy + ry * Math.sin((i * 360 / n - 90) * K.deg)]);
const cast = (key, cx, cy, rx) => K.hatch(key, K.arc(cx, cy, rx, 6, 0, 360, 10), { ang: -58, sp: 3, w: 1.0, inset: 1.2, over: 0.4, op: 0.9 });
// a hatched shadow side, clipped to a shape
const shade = (key, loop, poly) => { K.clipOpen(loop); K.hatch(key, [...poly, poly[0]], { ang: -54, sp: 2.8, w: 1.05, inset: 0.6, over: 0.8 }); K.clipClose(); };
// a four-point star
const star = (key, x, y, r) => {
  const pts = []; for (let i = 0; i < 8; i++) { const a = (i * 45 - 90) * K.deg, rr = i % 2 ? r * 0.36 : r; pts.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]); }
  const lp = K.fillShape(key, pts, PAL.yellow.c, { off: [-1.2, 1], j: 0.4, dense: true });
  wash(lp, PAL.yellow.d, 0.4);
  K.stroke(key + 'o1', [...pts.slice(0, 5)], { w: 2.4, t0: 3, t1: 4, nib: 0.45, dense: true });
  K.stroke(key + 'o2', [...pts.slice(4), pts[0]], { w: 2.4, t0: 3, t1: 3, nib: 0.45, dense: true });
};

function burger({ fries = false, flag = false, stars = false, double = false } = {}) {
  // ---- contact shadows
  K.hatch('cast', K.arc(214, 309, 132, 7, 0, 360, 10), { ang: -58, sp: 3, w: 1.0, inset: 1.2, over: 0.4, op: 0.9 });

    if (fries) {
    // ---- fries, behind the burger's shoulder: sticks first, then the cone that holds them, its shadow side hatched
    K.hatch('cast2', K.arc(362, 301, 42, 5, 0, 360, 10), { ang: -58, sp: 3.1, w: 1.0, inset: 1.2, over: 0.4, op: 0.9 });
    const sticks = [[[334, 214], [322, 130]], [[346, 214], [343, 100]], [[358, 214], [366, 112]], [[370, 214], [390, 126]], [[380, 214], [408, 152]]];
    sticks.forEach((s, i) => {
      const T = K.tube(K.resample(K.catmull([s[0], [(s[0][0] + s[1][0]) / 2 + (i % 2 ? 2 : -2), (s[0][1] + s[1][1]) / 2], s[1]], false, 14), 1.2), () => 13);
      K.shadeTube('fry' + i, T, PAL.yellow, { sh: -0.7, streak: 5, rib: false });
      K.limbOutline('fry' + i, T, { w: 3.6, max: 3.4, hairsN: i === 1 ? 2 : 0 });
    });
    const cone = [[316, 196], [340, 202], [364, 203], [396, 196], [394, 232], [390, 264], [384, 296], [360, 300], [336, 298], [326, 264], [320, 232]];
    const coneL = layer('cone', cone, PAL.red, { off: [2.8, 2], streak: K.arc(358, 250, 34, 46, -40, 80, 6), cuts: [[0.04, 0.47], [0.5, 0.97]] });
    K.clipOpen(coneL.loop);
    K.hatch('coneh', [[370, 204], [398, 198], [388, 298], [364, 300], [370, 204]], { ang: -52, sp: 2.8, w: 1.05, inset: 0.6, over: 0.8 });
    K.stroke('conerim', [[320, 212], [344, 217], [366, 218], [394, 212]], { w: 1.6, t0: 4, t1: 6 }, K.INK, 0.7);
    K.clipClose();
    const tag = K.arc(358, 254, 13, 10, 0, 360, 30).slice(0, -1);
    K.fillShape('tag', tag, C.paper, { off: [-1, 0.8], j: 0.5 });
    K.stroke('tago', K.arc(358, 254, 13, 10, 20, 330, 12), { w: 2, t0: 3, t1: 4, nib: 0.45 });
    }
  // ---- the burger, bottom to top
  const bunB = [[98, 274], [150, 271], [210, 270], [270, 271], [324, 274], [327, 288], [314, 301], [278, 307], [210, 309], [142, 307], [108, 301], [95, 288]];
  layer('bunB', bunB, PAL.wood, { streak: K.arc(214, 286, 108, 18, 0, 110, 6) });
  // the meat and its cheese; a « grosse faim » burger has two of each
  const meat = (id) => {
    const patty = [[90, 249], [150, 245], [210, 244], [270, 245], [332, 249], [338, 259], [329, 269], [270, 273], [210, 274], [150, 273], [93, 269], [84, 259]];
    const pat = layer('patty' + id, patty, { c: C.soil, d: C.mouth }, { off: [2.4, -2], streak: K.arc(214, 262, 116, 10, 10, 120, 6), mottleOp: 0.5 });
    K.clipOpen(pat.loop);
    [104, 128, 152, 200, 224, 248, 300, 320].forEach((x, i) => K.stroke('grill' + id + i, [[x, 268], [x + 9, 252]], { w: 2.2, t0: 3, t1: 4, wob: 0.4 }, C.mouth, 0.75));
    [[118, 256], [176, 262], [236, 258], [272, 264], [312, 258]].forEach(([x, y], i) => K.fleck('crumb' + id + i, x, y, 1.2));
    K.clipClose();
    const cheese = [[92, 237], [150, 235], [210, 234], [270, 235], [332, 237], [336, 244], [306, 247], [292, 258], [283, 266], [274, 257], [262, 247], [190, 247], [176, 256], [166, 260], [157, 255], [146, 247], [96, 247], [89, 242]];
    const chz = layer('cheese' + id, cheese, PAL.yellow, { off: [-2.4, 2.6], cuts: [[0.3, 0.62], [0.64, 0.9]] });
    K.clipOpen(chz.loop);
    K.stroke('chzgl' + id, [[110, 239], [170, 238], [230, 238]], { w: 2.6, t0: 8, t1: 12 }, '#ffffff', 0.9);
    K.stroke('chzsh' + id, [[268, 250], [280, 262], [290, 252]], { w: 5, t0: 4, t1: 5 }, PAL.yellow.d, 0.5);
    K.clipClose();
  };
  meat('');
  // everything above the first patty moves up by the height of the second one
  if (double) { K.add('<g transform="translate(0 -34)">'); meat('2'); }
  const tomato = [[100, 225], [155, 223], [210, 222], [265, 223], [322, 225], [327, 231], [321, 237], [265, 239], [210, 240], [155, 239], [102, 237], [95, 231]];
  const tom = layer('tomato', tomato, PAL.red, { off: [3, 1.8], cuts: [[0.42, 0.62], [0.9, 1.08]] });
  K.clipOpen(tom.loop);
  K.stroke('tomgl', [[112, 227], [150, 226], [188, 226]], { w: 2.2, t0: 6, t1: 9 }, '#ffffff', 0.85);
  [[214, 232], [246, 233], [282, 232], [306, 231]].forEach(([x, y], i) => K.stroke('tomsd' + i, [[x, y - 1.6], [x + 1.2, y + 1.8]], { w: 1.8, t0: 1, t1: 1.5 }, PAL.red.l, 0.95));
  K.clipClose();
  const lettuce = [[84, 210], [140, 206], [210, 205], [280, 206], [338, 210], [342, 218], [328, 228], [308, 219], [288, 229], [266, 220], [244, 230], [222, 221], [200, 230], [178, 221], [156, 230], [134, 221], [112, 229], [92, 222], [80, 216]];
  const let_ = layer('lettuce', lettuce, PAL.green, { off: [-3, 2.2], cuts: [[0.3, 0.64], [0.66, 0.97]] });
  K.clipOpen(let_.loop);
  K.stroke('letfold', [[92, 219], [150, 224], [214, 224], [280, 224], [336, 219]], { w: 6, t0: 14, t1: 16, wob: 1.4 }, PAL.green.d, 0.42);
  [[112, 229], [156, 230], [200, 230], [244, 230], [288, 229], [328, 228]].forEach(([x, y], i) => K.stroke('vein' + i, [[x + (i % 2 ? 3 : -3), 209], [x + 1, 218], [x, y - 2]], { w: 1.3, t0: 2, t1: 4 }, PAL.green.d, 0.85));
  K.stroke('letgl', [[100, 211], [132, 209], [164, 209]], { w: 2.2, t0: 6, t1: 8 }, PAL.green.l, 0.9);
  K.clipClose();
  const bunT = [[92, 204], [96, 172], [114, 142], [148, 120], [194, 109], [240, 110], [282, 124], [312, 150], [328, 182], [331, 206], [296, 212], [210, 214], [124, 212]];
  const top = layer('bunT', bunT, PAL.wood, { off: [-3, 2.4], streak: K.arc(214, 176, 104, 60, -8, 70, 6), gloss: K.arc(212, 168, 96, 50, 204, 244, 4), cuts: [[0.02, 0.4], [0.43, 0.74], [0.78, 0.97]] });
  K.clipOpen(top.loop);
  const cres = [...K.arc(214, 170, 122, 66, -4, 84, 6), ...K.arc(196, 150, 118, 62, 84, -4, 6)]; cres.push(cres[0]);
  K.hatch('bunh', cres, { ang: -55, sp: 2.8, w: 1.05, inset: 0.6, over: 0.8 });
  K.clipClose();
  K.clipOpen(top.loop);
  K.stroke('bungl2', K.arc(212, 168, 108, 58, 250, 262, 3), { w: 4, t0: 4, t1: 6 }, '#ffffff', 0.9);
  K.stroke('bunrim', [[104, 206], [160, 209], [214, 210], [270, 209], [322, 205]], { w: 5, t0: 16, t1: 18, wob: 1.2 }, PAL.wood.d, 0.4);
  K.clipClose();
  if (flag) {
    // a toothpick with a little flag, planted in the bun
    K.stroke('pick', [[252, 116], [257, 92], [262, 62]], { w: 2.8, t0: 2, t1: 3, nib: 0.45 });
    const flag = [[262, 60], [278, 60], [296, 66], [280, 72], [265, 80]];
    const fl = K.fillShape('flag', flag, PAL.red.c, { off: [1.6, 1.2], j: 0.6 });
    wash(fl, PAL.red.d, 0.42);
    K.stroke('flago1', [[262, 60], [278, 60], [296, 66]], { w: 2.6, t0: 2, t1: 4, nib: 0.45 });
    K.stroke('flago2', [[296, 66], [280, 72], [265, 80]], { w: 2.6, t0: 3, t1: 3, nib: 0.45 });
  }
  // sesame seeds: small pale drops with an open ink edge
  [[128, 168, -30], [146, 138, -18], [270, 132, 26], [300, 160, 40], [304, 190, 12], [206, 122, 4], [118, 192, -8], [176, 150, -12], [232, 142, 14], [198, 178, 6], [158, 186, -20], [250, 176, 24], [222, 196, -4]].forEach(([x, y, a], i) => {
    const seed = K.arc(x, y, 5.2, 2.6, 0, 360, 30).map(p => K.rot(p, [x, y], a));
    K.fillShape('sd' + i, seed.slice(0, -1), C.paper, { off: [-0.8, 0.6], j: 0.3 });
    K.stroke('sdo' + i, K.arc(x, y, 5.2, 2.6, 10, 250, 20).map(p => K.rot(p, [x, y], a)), { w: 1.4, t0: 2, t1: 3 });
  });
  if (double) K.add('</g>');
  if (stars) { star('st1', 96, 100, 17); star('st2', 66, 142, 10); }
}

// a trainer, side view, toe to the right
function sneaker() {
  cast('cast', 240, 298, 146);
  const sole = [[104, 264], [160, 267], [240, 269], [320, 267], [374, 258], [380, 270], [374, 285], [330, 293], [240, 295], [150, 295], [108, 291], [99, 277]];
  const so = layer('sole', sole, PAPER, { off: [2, 2.4], mottleOp: 0.5 });
  K.clipOpen(so.loop); K.stroke('mid', [[110, 280], [240, 284], [368, 274]], { w: 1.6, t0: 6, t1: 8 }, K.INK, 0.7); K.clipClose();
  const upper = [[110, 264], [106, 222], [110, 178], [126, 152], [148, 150], [166, 166], [190, 172], [208, 160], [220, 141], [240, 140], [252, 157], [276, 187], [308, 215], [344, 233], [368, 245], [375, 259], [330, 267], [240, 269], [160, 267]];
  const up = layer('upper', upper, PAL.red, { off: [-2.8, 2.2], streak: [[150, 250], [240, 256], [330, 252]], gloss: [[124, 190], [130, 168], [140, 158]], cuts: [[0.02, 0.36], [0.38, 0.7], [0.72, 0.98]] });
  K.clipOpen(up.loop);
  K.fillShape('toe', [[330, 224], [350, 234], [372, 246], [380, 262], [330, 270], [322, 246]], C.paper, { off: [0.6, 0.4], j: 0.5 });
  K.stroke('toeo', [[334, 220], [322, 246], [329, 268]], { w: 2.6, t0: 3, t1: 4, nib: 0.45 });
  const heel = K.fillShape('heel', [[100, 170], [140, 166], [150, 210], [146, 268], [100, 268]], PAL.yellow.c, { off: [0.4, 0.6], j: 0.5 });
  wash(heel, PAL.yellow.d, 0.4);
  K.stroke('heelo', [[141, 166], [151, 212], [147, 266]], { w: 2.6, t0: 3, t1: 4, nib: 0.45 });
  K.hatch('uph', [[250, 236], [372, 246], [374, 266], [250, 268], [250, 236]], { ang: -54, sp: 2.8, w: 1.05, inset: 0.6, over: 0.8 });
  K.clipClose();
  // laces across the tongue
  [0, 1, 2, 3].forEach(i => { const cx = 236 + 17 * i, cy = 158 + 16 * i; K.stroke('lace' + i, [[cx + 9, cy - 10], [cx, cy], [cx - 10, cy + 9]], { w: 3.2, t0: 2, t1: 3, nib: 0.45 }); });
  K.stroke('collar', [[150, 152], [168, 168], [192, 174], [210, 162]], { w: 1.8, t0: 3, t1: 4 }, K.INK, 0.75);
}

// a small cake on its plate, icing running down, a cherry on top
function cake() {
  cast('cast', 240, 302, 150);
  layer('plate', disc(240, 290, 150, 11, 14), PAPER, { off: [2, 1.6], mottleOp: 0.5, cuts: [[0.3, 0.72], [0.76, 1.24]] });
  const body = layer('body', box(142, 196, 338, 288, 10), { c: PAL.wood.l, d: PAL.wood.c }, { off: [2.6, 2], streak: [[300, 210], [322, 246], [316, 282]] });
  K.clipOpen(body.loop);
  K.stroke('cream', [[142, 248], [240, 252], [338, 248]], { w: 7, t0: 2, t1: 2, wob: 0.8 }, C.paper, 0.95);
  K.stroke('creamo', [[146, 254], [240, 258], [334, 254]], { w: 1.4, t0: 6, t1: 8 }, K.INK, 0.6);
  K.clipClose();
  shade('bodyh', body.loop, [[290, 236], [340, 236], [340, 290], [290, 290]]);
  const icing = [[134, 197], [150, 177], [200, 169], [240, 167], [280, 169], [330, 177], [346, 197], [344, 216], [333, 231], [322, 214], [306, 206], [293, 222], [283, 238], [271, 221], [250, 208], [233, 216], [223, 233], [211, 218], [192, 208], [177, 220], [167, 235], [155, 218], [140, 212]];
  layer('icing', icing, { c: C.petal, d: C.blushTick }, { off: [-2.6, 2.2], gloss: [[160, 186], [200, 178], [236, 176]], cuts: [[0.02, 0.28], [0.3, 0.66], [0.68, 0.98]] });
  K.stroke('stem', [[241, 140], [246, 122], [258, 112]], { w: 2.6, t0: 2, t1: 3, nib: 0.45 });
  layer('cherry', disc(240, 152, 16, 15), PAL.red, { off: [-1.6, 1.2], gloss: [[232, 146], [236, 142]], cuts: [[0.06, 0.52], [0.56, 0.98]] });
}

// a shopping bag with two handles
function bag() {
  cast('cast', 240, 300, 112);
  K.stroke('h2', K.arc(240, 152, 31, 44, 182, 358, 6), { w: 3.2, t0: 3, t1: 4, nib: 0.45 }, K.INK, 0.8);
  const body = [[150, 152], [195, 149], [240, 148], [285, 149], [330, 152], [333, 200], [337, 250], [340, 288], [290, 294], [240, 296], [190, 294], [140, 288], [143, 250], [147, 200]];
  const b = layer('body', body, PAL.yellow, { off: [-2.8, 2.2], streak: [[310, 170], [320, 230], [322, 284]], gloss: [[160, 180], [162, 220]], cuts: [[0.02, 0.3], [0.33, 0.64], [0.67, 0.98]] });
  shade('bodyh', b.loop, [[296, 150], [336, 150], [342, 296], [306, 296]]);
  K.clipOpen(b.loop); K.stroke('fold', [[150, 178], [240, 174], [330, 178]], { w: 1.8, t0: 5, t1: 7 }, K.INK, 0.75); K.clipClose();
  K.stroke('h1', K.arc(240, 154, 46, 60, 180, 360, 6), { w: 4.4, t0: 3, t1: 5, nib: 0.4, press: 0.4 });
  layer('seal', disc(240, 232, 21, 20), PAL.red, { off: [-1.6, 1.2], gloss: [[230, 224], [236, 219]], cuts: [[0.06, 0.52], [0.56, 0.98]] });
}

// a wall calendar: a grid of days, one of them booked, a corner of the page lifting
function calendar() {
  cast('cast', 240, 302, 122);
  const page = layer('page', box(132, 128, 348, 292, 12), PAPER, { off: [2.4, 2.2], mottleOp: 0.5, cuts: [[0.02, 0.3], [0.33, 0.64], [0.67, 0.98]] });
  K.clipOpen(page.loop);
  const band = K.fillShape('band', [[128, 124], [352, 124], [352, 176], [240, 174], [128, 176]], PAL.red.c, { off: [0.6, 0.4], j: 0.5 });
  wash(band, PAL.red.d, 0.42);
  K.stroke('bandgl', [[146, 140], [200, 138], [250, 139]], { w: 3, t0: 8, t1: 12 }, '#ffffff', 0.85);
  K.stroke('bando', [[134, 176], [240, 174], [346, 176]], { w: 2.8, t0: 4, t1: 5, nib: 0.45 });
  // the days: three rows of four small squares
  [196, 230, 264].forEach((y, r) => [158, 205, 252, 299].forEach((x, c) => {
    const booked = r === 1 && c === 2;
    const cell = K.fillShape(`d${r}${c}`, box(x - 15, y - 11, x + 15, y + 11, 4), booked ? PAL.red.c : PAL.wood.l, { off: [0.6, 0.6], j: 0.5 });
    if (booked) wash(cell, PAL.red.d, 0.42);
    K.stroke(`do${r}${c}`, [[x - 15, y + 11], [x + 15, y + 11.6], [x + 15.4, y - 9]], { w: 1.6, t0: 3, t1: 4 }, K.INK, booked ? 0.95 : 0.55);
  }));
  K.stroke('check', [[244, 230], [250, 236], [261, 223]], { w: 3.4, t0: 2, t1: 3, nib: 0.45 }, '#ffffff');
  K.hatch('pageh', [[306, 286], [350, 244], [350, 294], [306, 294], [306, 286]], { ang: -54, sp: 2.8, w: 1.05, inset: 0.6, over: 0.8 });
  K.clipClose();
  // the corner of the page lifting
  layer('curl', [[318, 292], [348, 262], [346, 284], [338, 292]], { c: C.paperFold, d: PAL.wood.deep }, { off: [0.8, 0.6], mottleOp: 0.4, cuts: [[0.02, 0.5], [0.52, 0.98]] });
  [[186, 108], [294, 108]].forEach(([x, y], i) => {
    K.fillShape('hole' + i, disc(x, y + 34, 6, 5), C.paper, { off: [0.3, 0.3], j: 0.3 });
    K.stroke('ring' + i, [[x, y], [x + 0.6, y + 18], [x, y + 36]], { w: 5.6, t0: 2, t1: 2, nib: 0.3 });
  });
}

// a sandwich cut in a wedge: bread, salad, tomato, cheese, bread
function sandwich() {
  cast('cast', 240, 298, 138);
  layer('breadB', [[118, 268], [180, 265], [240, 264], [300, 265], [362, 268], [365, 280], [356, 290], [300, 294], [240, 295], [180, 294], [124, 290], [115, 280]], PAL.wood, { streak: [[250, 286], [320, 286], [356, 280]] });
  const cheese = layer('cheese', [[114, 255], [180, 252], [240, 251], [300, 252], [366, 255], [368, 262], [330, 265], [318, 277], [306, 265], [240, 265], [180, 265], [116, 264]], PAL.yellow, { off: [-2.4, 2.4], cuts: [[0.3, 0.62], [0.64, 0.9]] });
  void cheese;
  layer('tomato', [[122, 242], [180, 240], [240, 239], [300, 240], [358, 242], [362, 248], [356, 254], [240, 256], [124, 254], [118, 248]], PAL.red, { off: [3, 1.8], cuts: [[0.42, 0.62], [0.9, 1.08]] });
  const lt = layer('lettuce', [[108, 228], [170, 224], [240, 223], [310, 224], [372, 228], [375, 236], [360, 246], [340, 237], [318, 247], [296, 238], [274, 248], [252, 239], [230, 248], [208, 239], [186, 248], [164, 239], [142, 247], [120, 240], [105, 234]], PAL.green, { off: [-3, 2.2], cuts: [[0.3, 0.64], [0.66, 0.97]] });
  K.clipOpen(lt.loop); K.stroke('fold', [[116, 238], [240, 242], [366, 238]], { w: 6, t0: 14, t1: 16, wob: 1.4 }, PAL.green.d, 0.42); K.clipClose();
  const top = [[112, 226], [140, 204], [182, 178], [226, 156], [252, 148], [272, 158], [306, 182], [340, 206], [366, 226], [300, 230], [240, 231], [180, 230]];
  const t = layer('breadT', top, { c: PAL.wood.l, d: PAL.wood.c }, { off: [-2.8, 2.4], gloss: [[150, 208], [190, 184], [222, 168]], cuts: [[0.02, 0.4], [0.43, 0.72], [0.75, 0.97]] });
  K.clipOpen(t.loop);
  K.stroke('crust', [[112, 222], [182, 174], [252, 144], [320, 188], [368, 224]], { w: 11, t0: 6, t1: 6, wob: 1 }, PAL.wood.c, 0.9);
  K.hatch('breadh', [[270, 160], [372, 230], [270, 232], [270, 160]], { ang: -54, sp: 2.8, w: 1.05, inset: 0.6, over: 0.8 });
  [[190, 204], [226, 190], [240, 214], [206, 220]].forEach(([x, y], i) => K.fleck('crumb' + i, x, y, 1.3));
  K.clipClose();
}

// a cup to take away, with its lid and a straw
function cup() {
  cast('cast', 240, 300, 84);
  const T = K.tube(K.resample(K.catmull([[258, 150], [268, 108], [284, 66]], false, 14), 1.2), () => 11);
  K.shadeTube('straw', T, PAL.yellow, { sh: -0.7, streak: 4, rib: false });
  K.limbOutline('straw', T, { w: 3.4, max: 3.2, hairsN: 2 });
  const body = [[178, 164], [240, 162], [302, 164], [298, 206], [294, 250], [288, 288], [240, 294], [192, 288], [186, 250], [182, 206]];
  const b = layer('body', body, PAL.red, { off: [-2.8, 2.2], streak: [[282, 180], [278, 240], [272, 284]], gloss: [[196, 182], [198, 222]], cuts: [[0.04, 0.47], [0.5, 0.97]] });
  K.clipOpen(b.loop);
  const sleeve = K.fillShape('sleeve', [[174, 204], [306, 204], [300, 250], [180, 250]], C.paper, { off: [0.4, 0.4], j: 0.5, dense: true });
  wash(sleeve, C.paperFold, 0.5);
  K.stroke('sl1', [[180, 204], [240, 206], [300, 204]], { w: 2.4, t0: 4, t1: 5, nib: 0.45 });
  K.stroke('sl2', [[184, 250], [240, 252], [296, 250]], { w: 2.4, t0: 4, t1: 5, nib: 0.45 });
  K.hatch('bodyh', [[268, 162], [304, 162], [290, 292], [262, 292], [268, 162]], { ang: -54, sp: 2.8, w: 1.05, inset: 0.6, over: 0.8 });
  K.clipClose();
  layer('lid', [[166, 142], [240, 137], [314, 142], [319, 154], [312, 165], [240, 168], [168, 165], [161, 154]], PAPER, { off: [2, 1.8], mottleOp: 0.5, cuts: [[0.04, 0.47], [0.5, 0.97]] });
}

// a plate seen from above, a fork and a knife beside it
function plate() {
  K.hatch('cast', [...K.arc(246, 206, 96, 92, -10, 150, 6), ...K.arc(236, 196, 92, 88, 150, -10, 6), K.arc(246, 206, 96, 92, -10, 150, 6)[0]], { ang: -56, sp: 3, w: 1.0, inset: 0.8, over: 0.6, op: 0.9 });
  const pl = layer('plate', disc(240, 198, 90, 87, 16), PAPER, { off: [-2.6, 2.2], mottleOp: 0.5, cuts: [[0.04, 0.34], [0.37, 0.68], [0.71, 0.98]] });
  K.clipOpen(pl.loop);
  K.stroke('rim1', K.arc(240, 198, 60, 58, 200, 420, 6), { w: 2.2, t0: 8, t1: 10 }, K.INK, 0.7);
  K.stroke('rim2', K.arc(240, 198, 60, 58, 70, 180, 6), { w: 1.8, t0: 6, t1: 8 }, K.INK, 0.55);
  K.stroke('rimsh', K.arc(240, 198, 74, 72, -20, 110, 6), { w: 9, t0: 16, t1: 18, wob: 1.2 }, C.paperFold, 0.7);
  K.clipClose();
  // the fork, on the left
  const F = K.tube(K.resample([[110, 302], [110, 204]], 1.2), () => 13);
  K.shadeTube('fork', F, PAPER, { sh: -0.7, streak: 4, rib: false, mottle: 0.5 });
  K.limbOutline('fork', F, { w: 3.6, max: 3.4, hairsN: 0 });
  const head = layer('forkh', [[94, 206], [110, 210], [126, 206], [129, 176], [128, 120], [121, 120], [120, 168], [113, 168], [113, 120], [107, 120], [107, 168], [100, 168], [99, 120], [92, 120], [91, 176]], PAPER, { off: [1.4, 1.2], mottleOp: 0.5, cuts: [[0.02, 0.48], [0.5, 0.98]] });
  void head;
  // the knife, on the right
  const N = K.tube(K.resample([[370, 302], [370, 204]], 1.2), () => 13);
  K.shadeTube('knife', N, PAPER, { sh: -0.7, streak: 4, rib: false, mottle: 0.5 });
  K.limbOutline('knife', N, { w: 3.6, max: 3.4, hairsN: 0 });
  layer('blade', [[360, 208], [380, 208], [384, 170], [381, 136], [370, 112], [361, 132], [358, 170]], PAPER, { off: [1.6, 1.2], mottleOp: 0.5, cuts: [[0.06, 0.5], [0.54, 0.98]] });
}

// one coin, face on, with its euro sign drawn by hand
function coinAt(key, cx, cy, r) {
  const co = layer(key, disc(cx, cy, r, r * 0.97, 14), GOLD, { off: [-2.4, 2], streak: K.arc(cx, cy, r * 0.8, r * 0.78, -10, 110, 6), gloss: K.arc(cx, cy, r * 0.76, r * 0.74, 200, 240, 4), cuts: [[0.04, 0.34], [0.37, 0.68], [0.71, 0.98]] });
  K.clipOpen(co.loop);
  K.stroke(key + 'ring', K.arc(cx, cy, r * 0.74, r * 0.72, 250, 520, 6), { w: 1.8, t0: 6, t1: 10 }, K.INK, 0.6);
  K.clipClose();
  K.stroke(key + 'e', K.arc(cx + r * 0.08, cy, r * 0.3, r * 0.36, 50, 310, 8), { w: Math.max(3, r * 0.075), t0: 2, t1: 3, nib: 0.45 });
  K.stroke(key + 'b1', [[cx - r * 0.38, cy - r * 0.09], [cx + r * 0.1, cy - r * 0.09]], { w: Math.max(2.4, r * 0.06), t0: 1, t1: 2, nib: 0.45 });
  K.stroke(key + 'b2', [[cx - r * 0.38, cy + r * 0.09], [cx + r * 0.06, cy + r * 0.09]], { w: Math.max(2.4, r * 0.06), t0: 1, t1: 2, nib: 0.45 });
}
// a pile of `n` coins seen from the side: the edges of the coins, a lit top
function stackAt(key, cx, base, n, r = 44) {
  const t = 12, ry = r * 0.3, top = base - n * t;
  const side = [[cx - r, top], [cx - r, (top + base) / 2], [cx - r, base], [cx - r * 0.72, base + ry * 0.72], [cx, base + ry], [cx + r * 0.72, base + ry * 0.72], [cx + r, base], [cx + r, (top + base) / 2], [cx + r, top], [cx, top - ry * 0.4]];
  const sd = layer(key + 'sd', side, GOLD, { off: [2.2, 1.8], streak: [[cx + r * 0.55, top + 4], [cx + r * 0.6, base]], cuts: [[0.02, 0.3], [0.32, 0.86]] });
  K.clipOpen(sd.loop);
  for (let i = 1; i < n; i++) K.stroke(key + 'e' + i, K.arc(cx, base - i * t, r, ry, 4, 176, 8), { w: 1.9, t0: 4, t1: 5 }, K.INK, 0.8);
  K.hatch(key + 'h', [[cx + r * 0.35, top], [cx + r + 2, top], [cx + r + 2, base + ry], [cx + r * 0.35, base + ry], [cx + r * 0.35, top]], { ang: -54, sp: 2.8, w: 1.05, inset: 0.6, over: 0.8 });
  K.clipClose();
  const lid = layer(key + 'tp', disc(cx, top, r, ry, 14), { c: GOLD.l, d: GOLD.c }, { off: [-1.6, 1.2], gloss: K.arc(cx, top, r * 0.7, ry * 0.62, 200, 250, 6), cuts: [[0.04, 0.5], [0.53, 0.98]] });
  K.clipOpen(lid.loop);
  K.stroke(key + 'rg', K.arc(cx, top, r * 0.66, ry * 0.62, 20, 340, 8), { w: 1.5, t0: 5, t1: 8 }, K.INK, 0.55);
  K.clipClose();
}
// under 10 euros: a short pile and one coin; 10 to 20: three piles going up
function coin() { cast('cast', 232, 292, 118); stackAt('s1', 196, 268, 3, 58); coinAt('c1', 312, 232, 46); }
function coins() { cast('cast', 240, 296, 150); stackAt('s1', 136, 276, 3); stackAt('s2', 240, 276, 6); stackAt('s3', 344, 276, 9); }
// « peu importe, on se fait plaisir »: three stars
function treat() { star('s1', 232, 196, 84); star('s2', 338, 112, 30); star('s3', 136, 284, 24); }

const DRAWINGS = {
  'eat-burger': () => burger({ fries: true, flag: true, stars: true }),
  burger: () => burger({ double: true }),
  sandwich, cup, plate, coin, coins, treat, sneaker, cake, bag, calendar,
};

/** Shown on a black card: the « Où manger ? » card, and the two doors when open. */
const ON_BLACK = ['eat-burger', 'bag', 'calendar'];

const [outDir, only] = process.argv.slice(2);
if (!outDir) { console.error('usage: node scripts/art/draw.mjs <out-dir> [name]'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
for (const [name, draw] of Object.entries(DRAWINGS)) {
  if (only && only !== name) continue;
  K.reset();
  K.setWScale(LINE);
  K.setPrefix('bz-' + name.replace(/[^a-z]/g, '') + '-');
  draw();
  const svg = K.svgOut(path.join(outDir, name + '.svg'), { label: name + ', ink sketch style' });
  if (ON_BLACK.includes(name)) fs.writeFileSync(path.join(outDir, name + '-dark.svg'), svg.replaceAll(K.INK, CREAM_LINE));
}
