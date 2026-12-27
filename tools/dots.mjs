// Draws every halftone picture on the site as an SVG of dots, into assets/dots/.
// No dependencies: node tools/dots.mjs
//
// A picture is a grid of cells; each cell is empty or holds one dot of one colour. Objects are
// small signed-distance models, lit from the top left, then dithered between a light and a dark
// dot. Runs of dots are stored as dashed lines (dash 0, gap 1, round caps), so files stay small.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'assets', 'dots');
const C = { sky: '#bcc7ff', blue: '#1d3fe6', lit: '#8fa3ff', ink: '#0c1440', cream: '#fbf8f1', sun: '#ffe066', deep: '#1229a6', white: '#ffffff' };

/* ---------- writing ---------- */

// cells: rows of keys into `styles`; styles[key] = [colour, dot diameter in cells]
function save(name, cells, styles) {
  const h = cells.length, w = Math.max(...cells.map(r => r.length));
  let paths = '';
  for (const [key, [colour, size]] of Object.entries(styles)) {
    let d = '';
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (cells[y][x] !== key) continue;
        let n = 1;
        while (cells[y][x + n] === key) n++;
        d += `M${x + .5} ${y + .5}h${n - 1 + .02}`;
        x += n - 1;
      }
    }
    if (d) paths += `<path stroke="${colour}" stroke-width="${size}" d="${d}"/>`;
  }
  writeFileSync(join(out, `${name}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 6}" height="${h * 6}"><g fill="none" stroke-linecap="round" stroke-dasharray="0 1">${paths}</g></svg>\n`);
  console.log(name, `${w}x${h}`);
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* ---------- fields: dots that grow along one axis, used as repeating backgrounds ---------- */

function field(name, colour, n, { axis = 'y', from = .12, to = .86, tail = 0, tailColour } = {}) {
  const span = 6;
  let s = '';
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const r = (from + (to - from) * Math.pow(t, .8)) / 2;
    const c = tail && i >= n - tail ? tailColour : colour;
    for (let k = 0; k < span; k++) {
      const [x, y] = axis === 'y' ? [k + .5, i + .5] : [i + .5, k + .5];
      s += `<circle cx="${x}" cy="${y}" r="${r.toFixed(3)}" fill="${c}"/>`;
    }
  }
  const [w, h] = axis === 'y' ? [span, n] : [n, span];
  writeFileSync(join(out, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 8}" height="${h * 8}">${s}</svg>\n`);
}

/* ---------- objects: a tiny signed-distance renderer ---------- */

const len = (...v) => Math.hypot(...v);
const box = ([x, y, z], [a, b, c], r = 0) => {
  const qx = Math.abs(x) - a + r, qy = Math.abs(y) - b + r, qz = Math.abs(z) - c + r;
  return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
const capsule = (p, a, b, r) => {
  const pa = p.map((v, i) => v - a[i]), ba = b.map((v, i) => v - a[i]);
  const h = clamp(pa.reduce((s, v, i) => s + v * ba[i], 0) / ba.reduce((s, v) => s + v * v, 0));
  return len(...pa.map((v, i) => v - ba[i] * h)) - r;
};
const torus = ([x, y, z], R, r) => len(len(x, y) - R, z) - r;
const off = (p, x, y, z = 0) => [p[0] - x, p[1] - y, p[2] - z];
const rot = ([x, y, z], ax, ay, az = 0) => {
  let c = Math.cos(az), s = Math.sin(az); [x, y] = [c * x - s * y, s * x + c * y];
  c = Math.cos(ay); s = Math.sin(ay); [x, z] = [c * x + s * z, -s * x + c * z];
  c = Math.cos(ax); s = Math.sin(ax); [y, z] = [c * y - s * z, s * y + c * z];
  return [x, y, z];
};
const norm = v => { const l = len(...v); return v.map(a => a / l); };
const LIGHT = norm([-.62, .66, .55]);

// scene(p) -> distance; paint(p, n) -> a style key to force, or undefined for light and shade
function render(name, { w, h, scale, scene, paint = () => {}, tilt = [.32, .5, 0], centre = [0, 0], light, gain = 1.15, bias = -.12, small = .7 }) {
  // The camera looks down -z at a model turned by `tilt`; turning the ray is the same thing.
  const [ax, ay, az] = tilt;
  const inv = p => { // inverse of rot
    let [x, y, z] = p;
    let c = Math.cos(-ax), s = Math.sin(-ax); [y, z] = [c * y - s * z, s * y + c * z];
    c = Math.cos(-ay); s = Math.sin(-ay); [x, z] = [c * x + s * z, -s * x + c * z];
    c = Math.cos(-az); s = Math.sin(-az); [x, y] = [c * x - s * y, s * x + c * y];
    return [x, y, z];
  };
  const dir = inv([0, 0, -1]), L = inv(LIGHT);
  const cells = [];
  for (let j = 0; j < h; j++) {
    const row = [];
    for (let i = 0; i < w; i++) {
      const o = inv([(i + .5 - w / 2) / scale + centre[0], -(j + .5 - h / 2) / scale + centre[1], 6]);
      let t = 0, hit = false;
      for (let k = 0; k < 160 && t < 14; k++) {
        const d = scene(o.map((v, q) => v + dir[q] * t));
        if (d < .002) { hit = true; break; }
        t += d * .8;
      }
      if (!hit) { row.push(' '); continue; }
      const p = o.map((v, q) => v + dir[q] * t), e = .004;
      const n = norm([0, 1, 2].map(q => { const a = [...p], b = [...p]; a[q] += e; b[q] -= e; return scene(a) - scene(b); }));
      const forced = paint(p, n, i, j);
      if (forced) { row.push(forced); continue; }
      const dot = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
      const v = clamp(dot * gain + bias);
      if (v > bayer(i, j)) row.push('l');
      else row.push(dot < .12 ? 'd' : 'm');
    }
    cells.push(row);
  }
  save(name, cells, { l: [light, .84], m: [C.ink, small], d: [C.ink, .94], y: [C.sun, .88], k: [C.ink, .9], p: [C.sky, .84], w: [C.white, .9], b: [C.blue, .9] });
}

const FONT = { '0': ['111', '101', '101', '101', '111'], B: ['110', '101', '110', '101', '110'], Y: ['101', '101', '010', '010', '010'], T: ['111', '010', '010', '010', '010'], E: ['111', '100', '110', '100', '111'], S: ['111', '100', '111', '001', '111'], ' ': ['0', '0', '0', '0', '0'] };
const pixelText = text => { const rows = ['', '', '', '', '']; for (const ch of text) FONT[ch].forEach((r, i) => { rows[i] += r + '0'; }); return rows; };

// COCO's mark, in the units of assets/logo-mark.svg (100 x 120)
function inMark(x, y) {
  if (x < 0 || x > 100 || y < 0 || y > 120) return false;
  if (y > 70 && len(x - 50, y - 70) > 50) return false;
  if (x < 30 && y < 30 && len(x - 30, y - 30) > 30) return false;
  if (x > 72 && y < 28 && len(x - 72, y - 28) > 28) return false;
  const cut = [[-12, 102], [21, 71], [38, 64], [62, 64], [79, 57], [114, 24]];
  return !cut.some((q, i) => i && capsule([x, y, 0], [...cut[i - 1], 0], [...q, 0], 8.5) < 0);
}

// The hero: an AI processor. A package with pins, a die carrying the mark, six memory stacks.
function processor() {
  const H = 1.5;                                            // half the package's width
  const stacks = [-1.02, 1.02].flatMap(x => [-.74, 0, .74].map(z => [x, z]));
  const parts = [[-.42, 1.08], [-.14, 1.08], [.14, 1.08], [.42, 1.08], [-.42, -1.08], [-.14, -1.08], [.14, -1.08], [.42, -1.08]];
  const pins = 11, pitch = .25;
  const pin = p => { // legs on all four sides: out, then down
    const one = (u, v) => { // u runs along the side, v points out of it
      const k = clamp(Math.round(u / pitch), -(pins - 1) / 2, (pins - 1) / 2) * pitch;
      return Math.min(box([u - k, p[1] - .02, v - H - .07], [.062, .04, .13], .01), box([u - k, p[1] + .13, v - H - .18], [.062, .17, .04], .01));
    };
    return Math.min(one(p[0], Math.abs(p[2])), one(p[2], Math.abs(p[0])));
  };
  const scene = p => {
    let d = box(p, [H, .11, H], .03);
    d = Math.min(d, box(off(p, 0, .26), [.66, .2, .66], .03));
    for (const [x, z] of stacks) d = Math.min(d, box([p[0] - x, p[1] - .26, p[2] - z], [.24, .24, .31], .02));
    for (const [x, z] of parts) d = Math.min(d, box([p[0] - x, p[1] - .13, p[2] - z], [.08, .07, .12], .01));
    return Math.min(d, pin(p)) * .9;
  };
  const paint = (p, n, i, j) => {
    const [x, y, z] = p, top = n[1] > .7;
    const inBox = (cx, cz, a, c, m = 0) => Math.abs(x - cx) < a + m && Math.abs(z - cz) < c + m;
    if (Math.max(Math.abs(x), Math.abs(z)) > H + .005) return n[2] > .6 ? 'k' : 'y';
    if (top && y > .42 && inBox(0, 0, .66, .66)) {           // the die, with a thin frame
      if (Math.max(Math.abs(x), Math.abs(z)) > .57) return 'w';
      return inMark((x + .37) / .74 * 100, (z + .444) / .888 * 120) ? 'w' : 'b';
    }
    if (top && y > .42) return bayer(i, j) < .82 ? 'p' : 'w';
    if (top && y > .16) return 'y';
    if (top) {                                              // the board, with traces to every pin
      const near = (u, v) => Math.abs(u) < 1.3 && Math.abs(u - Math.round(u / pitch) * pitch) < .032 && v > .72 && v < H - .1;
      return Math.abs(z) > Math.abs(x) + .04 ? (near(x, Math.abs(z)) ? 'p' : 'k') : near(z, Math.abs(x)) ? 'p' : 'k';
    }
    if (y > .1 && Math.abs(Math.abs(x) - 1.02) < .26) return Math.floor((y - .1) / .066) % 2 ? 'p' : n[0] < -.6 ? 'b' : 'k'; // stacked layers
    return n[0] < -.6 ? 'b' : 'k';
  };
  render('processor', { w: 192, h: 132, scale: 41, scene, paint, centre: [0, .1], light: C.sky, tilt: [.66, Math.PI / 4, 0] });
}

function padlock() {
  const scene = p => {
    const body = box(off(p, 0, -.42), [.98, .78, .4], .16);
    const s = off(p, 0, .62);
    const arch = Math.max(torus(s, .58, .155), -s[1]);
    const legs = Math.min(capsule(p, [-.58, .1, 0], [-.58, .62, 0], .155), capsule(p, [.58, .1, 0], [.58, .62, 0], .155));
    return Math.min(body, arch, legs);
  };
  const paint = (p, n) => {
    if (p[2] < .3 || n[2] < .8) return;
    const x = p[0], y = p[1] + .34;
    if (len(x, y) < .2 || (y < 0 && y > -.42 && Math.abs(x) < .09 + -y * .12)) return 'y';
  };
  render('padlock', { w: 92, h: 96, scale: 36, scene, paint, centre: [0, .06], light: C.sky, tilt: [.26, .42, 0] });
}

function plug() {
  const cable = (() => { // a hanging S curve
    const pts = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push([Math.sin(t * 5.2) * .62 * t, -.78 - t * 1.02 + Math.sin(t * 3.1) * .1, 0]); }
    return pts;
  })();
  const scene = p => {
    const taper = clamp((p[1] + .75) / 1.1);
    const body = box(off(p, 0, -.12), [.36 + .3 * taper, .52, .3 + .06 * taper], .13);
    const rim = box(off(p, 0, .36), [.76, .13, .42], .08);
    const prong = Math.min(box(off(p, -.33, .86), [.085, .44, .15], .03), box(off(p, .33, .86), [.085, .44, .15], .03));
    let c = 9;
    for (let i = 0; i < cable.length - 1; i++) c = Math.min(c, capsule(p, cable[i], cable[i + 1], .1));
    return Math.min(body * .8, rim, prong, c);
  };
  const paint = (p, n) => (p[1] > .5 && Math.abs(p[0]) < .6 && n[0] * -.3 + n[1] * .5 + n[2] > .35 ? 'y' : undefined);
  render('plug', { w: 84, h: 92, scale: 29, scene, paint, centre: [.1, -.22], light: C.sky, tilt: [.22, .55, -.2], gain: 1.25 });
}

function key() {
  const scene = p => {
    const bow = Math.max(torus(off(p, 0, .82), .5, .2), Math.abs(p[2]) - .15);
    const collar = box(off(p, 0, .2), [.24, .09, .2], .05);
    const shaft = capsule(p, [0, .25, 0], [0, -1.28, 0], .13);
    const teeth = Math.min(box(off(p, .3, -1.12), [.27, .11, .1], .03), box(off(p, .24, -.76), [.2, .11, .1], .03), box(off(p, .2, -.95), [.1, .2, .1], .03));
    return Math.min(bow, collar, shaft, teeth);
  };
  render('key', { w: 84, h: 92, scale: 31, scene, centre: [.02, .02], light: C.blue, tilt: [.3, .5, -.62], gain: 1.3 });
}

function receipt() {
  const zig = x => -1.3 + Math.abs(((x * 2.6) % 1 + 1) % 1 - .5) * .3;
  const bend = p => [p[0], p[1], p[2] - .16 * Math.sin(p[1] * 1.7)];
  const scene = q => {
    const p = bend(q);
    return Math.max(box(off(p, 0, 0), [.98, 1.34, .13], .02), zig(p[0]) - p[1]) * .75;
  };
  // "0 / BYTES" in 3 x 5 pixel letters on a yellow panel
  const lines = [['0', .5], ['BYTES', -.06]].map(([t, y]) => ({ rows: pixelText(t), y }));
  const unit = .078;
  const paint = (q, n) => {
    const [x, y] = bend(q);
    if (n[2] < .6) return;
    if (Math.abs(y - 1.1) < .05 && x > -.76 && x < .1) return 'k';
    if (Math.abs(y - .88) < .035 && ((x > -.76 && x < -.2) || (x > .42 && x < .76))) return 'k';
    if (y < .66 && y > -.62 && Math.abs(x) < .84) {
      for (const l of lines) {
        const u = Math.floor((x + .74) / unit), v = Math.floor((l.y - y) / unit / 1.18);
        if (u >= 0 && l.rows[v]?.[u] === '1') return 'k';
      }
      return 'y';
    }
    if (Math.abs(y + .84) < .035 && x > -.76 && x < .5) return 'k';
    return 'p';
  };
  render('receipt', { w: 84, h: 92, scale: 33, scene, paint, centre: [0, 0], light: C.blue, tilt: [.1, .3, .05] });
}

function bubble() {
  const scene = p => {
    const body = box(off(p, 0, .2), [1.12, .74, .34], .3);
    const tail = capsule(p, [-.5, -.4, 0], [-.86, -.92, 0], .1 + .16 * clamp((p[1] + .92) / .6));
    const dots = Math.min(...[-.52, 0, .52].map(x => len(...off(p, x, .2, .34)) - .17));
    return Math.min(body, tail * .7, dots);
  };
  const paint = p => ([-.52, 0, .52].some(x => len(...off(p, x, .2, .34)) < .185) ? 'y' : undefined);
  render('bubble', { w: 74, h: 62, scale: 27, scene, paint, centre: [0, -.02], light: C.blue, tilt: [.3, .48, 0] });
}

/* ---------- flat pictures for the three steps ---------- */

const grid = (w, h, f) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => f(x, y) || ' '));

function steps() {
  // 1. A claw lowers a brick: the model arriving.
  const label = ['1110110', '1010101', '1110110', '0010101', '1110110'];
  save('step-model', grid(42, 26, (x, y) => {
    const cx = Math.abs(x - 20.5);
    if (cx < 1 && y < 4) return 'k';
    if (cx < 4 && y >= 4 && y < 6) return 'k';
    if (y >= 6 && y < 10 && cx > 2.4 + (y - 6) * 2.4 && cx < 5.6 + (y - 6) * 2.4) return 'k';
    if (y >= 10 && y < 17 && cx > 12 && cx < 15) return 'k';
    if (y >= 17 && y < 19 && cx > 10.6 && cx < 14) return 'k';
    if (cx < 11 && y >= 9 && y < 20) {
      if (y < 11) return Math.floor(cx / 2.01) % 2 === 0 && cx < 10.9 && cx > 1 ? 'c' : undefined;
      return label[y - 13]?.[x - 17] === '1' ? 'y' : 'c';
    }
    if (y >= 23 && y < 25 && cx < 20) return 'k';
  }), { k: [C.sky, .86], c: [C.cream, .86], y: [C.ink, .86] });

  // 2. Radio waves that stop at a wall.
  save('step-seal', grid(42, 26, (x, y) => {
    if (x >= 30 && x < 36) return (y % 5 === 4 || (x + (((y / 5) | 0) % 2) * 3) % 6 === 5) ? 'c' : 'k';
    const d = Math.hypot(x - 3, y - 12.5), a = Math.abs(Math.atan2(y - 12.5, x - 3));
    if (d < 3) return 'o';
    if (x < 28 && a < .72 && ((d > 7 && d < 9.4) || (d > 13 && d < 15.4) || (d > 19 && d < 21.4))) return 'k';
  }), { k: [C.ink, .86], c: [C.cream, .86], o: [C.blue, .9] });

  // 3. A page with the line that answers you.
  save('step-ask', grid(42, 26, (x, y) => {
    const l = 10, r = 32;
    if (x < l || x >= r || x - r + 6 > y) return;
    if (x >= r - 6 && y <= 5 && x - r + 6 === y) return 'k';
    if (x >= r - 6 && y < 6) return 'o';
    const line = (yy, a, b) => y === yy && x >= a && x < b;
    if (y >= 11 && y < 15 && x >= l + 2 && x < r - 2) return 'y';
    if (line(4, l + 3, l + 12) || line(7, l + 3, r - 4) || line(17, l + 3, r - 4) || line(20, l + 3, r - 8) || line(9, l + 3, l + 14) || line(22, l + 3, l + 9)) return 'c';
    return 'k';
  }), { k: [C.ink, .86], c: [C.cream, .86], y: [C.sun, .9], o: [C.blue, .86] });
}

/* ---------- small icons, drawn by hand ---------- */

function icons() {
  const art = {
    legal: ['.....#.....', '###########', '.#...#...#.', '#.#..#..#.#', '#.#..#..#.#', '###..#..###', '.#...#...#.', '.....#.....', '.....#.....', '...#####...'],
    health: ['...###...', '...###...', '...###...', '#########', '#########', '#########', '...###...', '...###...', '...###...', '.........'],
    finance: ['.........oo', '.........oo', '......##.oo', '......##.oo', '...##.##.oo', '...##.##.oo', '##.##.##.oo', '##.##.##.oo', '...........', '###########'],
    code: ['##.........', '.##........', '..##.......', '...##......', '....##.....', '...##......', '..##.......', '.##........', '##...oooooo', '.....oooooo'],
    notes: ['.####.####.', '#....#....#', '#.oo.#.oo.#', '#....#....#', '#.oo.#.oo.#', '#....#....#', '#.oo.#....#', '#....#....#', '.####.####.', '.....#.....'],
    proof: ['...#####...', '..#.....#..', '.#.......#.', '#.......o.#', '#......o..#', '#.o...o...#', '#..o.o....#', '.#..o....#.', '..#.....#..', '...#####...'],
    doc: ['#######..', '#.....##.', '#.....###', '#.ooo...#', '#.......#', '#.ooooo.#', '#.......#', '#.ooooo.#', '#.......#', '#########'],
    board: ['###########', '#.........#', '#.......o.#', '#......o..#', '#.o...o...#', '#..o.o....#', '#...o.....#', '###########', '...#...#...', '..#.....#..'],
    memory: ['..#.#.#..', '#########', '#.......#', '#.ooooo.#', '#.o...o.#', '#.o...o.#', '#.ooooo.#', '#.......#', '#########', '..#.#.#..'],
    register: ['#######...', '#.....##..', '#.....###.', '#.oooo...#', '#........#', '#.oooooo.#', '#........#', '#.oooo...#', '#........#', '##########'],
    attest: ['....###....', '.###...###.', '#.........#', '#.......o.#', '#......oo.#', '#.oo..oo..#', '.#.oooo..#.', '.#..oo...#.', '..##...##..', '....###....'],
    release: ['..####.....', '.#....#....', '#..oo..#...', '#..oo..####', '#......####', '.#....#.#.#', '..####..#.#'],
    run: ['...#####...', '..##...##..', '..##...##..', '..##...##..', '###########', '#####o#####', '####ooo####', '#####o#####', '#####o#####', '###########'],
  };
  const tint = { // the icon's main and accent colour
    legal: [C.sky, C.sun], health: [C.ink, C.ink], finance: [C.ink, C.blue], code: [C.ink, C.blue], notes: [C.ink, C.blue], proof: [C.sky, C.sun],
    doc: [C.ink, C.blue], board: [C.ink, C.blue], memory: [C.ink, C.blue],
    register: [C.sky, C.sun], attest: [C.sky, C.sun], release: [C.sky, C.sun], run: [C.sky, C.sun],
  };
  for (const [name, rows] of Object.entries(art)) {
    const w = Math.max(...rows.map(r => r.length));
    save(`i-${name}`, rows.map(r => [...r.padEnd(w, '.')].map(c => (c === '.' ? ' ' : c))), { '#': [tint[name][0], .9], o: [tint[name][1], .9] });
  }
}

/* ---------- the wordmark: tools/wordmark.txt is "COCO" in Newsreader Light, one character a cell ---------- */

function wordmark() {
  const file = join(here, 'wordmark.txt');
  if (!existsSync(file)) return console.log('wordmark.txt missing, skipped');
  save('wordmark', readFileSync(file, 'utf8').trimEnd().split('\n').map(r => [...r].map(c => (c === '#' ? '#' : ' '))), { '#': [C.lit, .84] });
}

field('field-hero', C.blue, 44, { tail: 2, tailColour: C.deep });
field('field-film', C.blue, 34);
field('field-cta', C.deep, 56, { axis: 'x', from: .05, to: .5 });
processor(); padlock(); plug(); key(); receipt(); bubble(); steps(); icons(); wordmark();
