// glyphs.js - Doily's glyphs: an INVENTED alphabet and number system (made-up fun for the bonus saucer courses), as
// data. The same table draws the cockpit panel and the rim marquee, and Ground School imports it to teach and quiz
// the glyphs, so the course and the model can never disagree. Pure data and math (no three.js, no page).
//
// Letters: each of the 26 is one of three frames (a ring, a cup open at the top, a cap open at the bottom), crossed by
// one of three marks (a vertical stroke, a level stroke, a rising slash), with none, one or two dots above.
// Digits: saucer folk count in EIGHTS (base 8), and each digit is a small ring with that many petals, like the lace a
// doily is named after (0 = the ring inside a circle). Marks: space, period, question mark, exclamation mark.
//
// Strokes live in a unit box, x right and y DOWN (canvas and SVG order):
//   { type: 'ring', cx, cy, r }                       a full circle
//   { type: 'arc', cx, cy, r, a0, a1 }                part of a circle, angles in degrees (0 = right, 90 = down)
//   { type: 'line', x0, y0, x1, y1 }
//   { type: 'dot', cx, cy, r }                        filled
//   { type: 'petal', cx, cy, angle, r0, r1, w }       a pointed loop from r0 to r1 out from (cx, cy) at angle (deg)

export const GLYPH_BASE = 8;
const FRAMES = [
  { name: 'ring', stroke: { type: 'ring', cx: 0.5, cy: 0.5, r: 0.3 } },
  { name: 'cup', stroke: { type: 'arc', cx: 0.5, cy: 0.42, r: 0.3, a0: 0, a1: 180 } },
  { name: 'cap', stroke: { type: 'arc', cx: 0.5, cy: 0.62, r: 0.3, a0: 180, a1: 360 } },
];
const MARKS = [
  { name: 'stem', stroke: { type: 'line', x0: 0.5, y0: 0.14, x1: 0.5, y1: 0.9 } },
  { name: 'bar', stroke: { type: 'line', x0: 0.12, y0: 0.55, x1: 0.88, y1: 0.55 } },
  { name: 'slash', stroke: { type: 'line', x0: 0.22, y0: 0.86, x1: 0.8, y1: 0.24 } },
];
const DOTS = [[], [{ type: 'dot', cx: 0.84, cy: 0.12, r: 0.055 }], [{ type: 'dot', cx: 0.16, cy: 0.12, r: 0.055 }, { type: 'dot', cx: 0.84, cy: 0.12, r: 0.055 }]];
// a made-up spoken name for each letter (for the course's pronunciation guide)
const SOUNDS = ['oon', 'ree', 'tal', 'vek', 'mo', 'sif', 'qua', 'dax', 'lu', 'nee', 'pim', 'zor', 'eb', 'yul', 'kas', 'tov', 'hi', 'wem', 'jor', 'fen', 'gli', 'bo', 'ux', 'cha', 'ith', 'zee'];

/** The 26 letters: { char, kind: 'letter', name, frame, mark, dots, strokes }. */
export const LETTERS = Array.from({ length: 26 }, (_, i) => {
  const f = FRAMES[i % 3], m = MARKS[Math.floor(i / 3) % 3], d = Math.floor(i / 9) % 3;
  return Object.freeze({ char: String.fromCharCode(65 + i), kind: 'letter', name: SOUNDS[i], frame: f.name, mark: m.name, dots: d, strokes: [f.stroke, m.stroke, ...DOTS[d]] });
});
/** The 8 digits (0..7) of the base-8 numbers: a small ring with `value` petals. */
export const DIGITS = Array.from({ length: GLYPH_BASE }, (_, v) => {
  const strokes = [{ type: 'ring', cx: 0.5, cy: 0.5, r: 0.1 }];
  if (v === 0) strokes.push({ type: 'ring', cx: 0.5, cy: 0.5, r: 0.36 });
  for (let k = 0; k < v; k++) strokes.push({ type: 'petal', cx: 0.5, cy: 0.5, angle: -90 + (360 * k) / v, r0: 0.13, r1: 0.42, w: 0.1 });
  return Object.freeze({ char: String(v), kind: 'digit', value: v, name: `${v} petal${v === 1 ? '' : 's'}`, strokes });
});
export const MARKS_TABLE = [
  Object.freeze({ char: ' ', kind: 'mark', name: 'space', strokes: [] }),
  Object.freeze({ char: '.', kind: 'mark', name: 'stop', strokes: [{ type: 'dot', cx: 0.5, cy: 0.8, r: 0.07 }] }),
  Object.freeze({ char: '?', kind: 'mark', name: 'question', strokes: [{ type: 'arc', cx: 0.5, cy: 0.42, r: 0.22, a0: 180, a1: 360 }, { type: 'line', x0: 0.5, y0: 0.42, x1: 0.5, y1: 0.64 }, { type: 'dot', cx: 0.5, cy: 0.84, r: 0.06 }] }),
  Object.freeze({ char: '!', kind: 'mark', name: 'exclaim', strokes: [{ type: 'line', x0: 0.5, y0: 0.14, x1: 0.5, y1: 0.64 }, { type: 'dot', cx: 0.5, cy: 0.84, r: 0.06 }] }),
];
/** Every glyph in one list: letters, digits, marks. */
export const GLYPHS = Object.freeze([...LETTERS, ...DIGITS, ...MARKS_TABLE]);
export const GLYPH_MAP = Object.freeze(Object.fromEntries(GLYPHS.map((g) => [g.char, g])));

/** The glyph for one character (letters in either case), or null when the saucer has none (8, 9, most marks). */
export const glyphFor = (ch) => GLYPH_MAP[String(ch ?? '').toUpperCase()] || null;
/** Text cleaned to what the glyphs can show: upper case, unknown characters dropped, runs of spaces folded, cut to `max`. */
export function cleanGlyphText(text, max = 32) {
  return String(text ?? '').toUpperCase().split('').filter((c) => GLYPH_MAP[c]).join('').replace(/ {2,}/g, ' ').trim().slice(0, max);
}
/** The glyphs for a text (after cleanGlyphText). */
export const glyphsFor = (text, max = 32) => cleanGlyphText(text, max).split('').map((c) => GLYPH_MAP[c]);

/** A whole number written in saucer digits (base 8): 12 -> '14'. Throws on negative or fractional numbers. */
export function toSaucerNumber(n) {
  if (!Number.isInteger(n) || n < 0) throw new Error(`saucer numbers are whole and not negative (got ${n})`);
  return n.toString(GLYPH_BASE);
}
/** Saucer digits back to a number: '14' -> 12. Throws on 8, 9 or anything else. */
export function fromSaucerNumber(s) {
  const t = String(s ?? '').trim();
  if (!/^[0-7]+$/.test(t)) throw new Error(`"${t}" is not a saucer number (digits 0-7 only)`);
  return parseInt(t, GLYPH_BASE);
}

const f = (x) => +(x * 100).toFixed(2);
/** One glyph as an SVG path `d` in a 100 x 100 box (strokes; dots as tiny closed circles). Ground School draws these. */
export function glyphPath(g) {
  const glyph = typeof g === 'string' ? glyphFor(g) : g;
  if (!glyph) return '';
  const out = [];
  for (const s of glyph.strokes) {
    if (s.type === 'ring' || s.type === 'dot') out.push(`M${f(s.cx - s.r)} ${f(s.cy)}a${f(s.r)} ${f(s.r)} 0 1 0 ${f(2 * s.r)} 0a${f(s.r)} ${f(s.r)} 0 1 0 ${f(-2 * s.r)} 0`);
    else if (s.type === 'arc') {
      const p = (a) => [s.cx + s.r * Math.cos((a * Math.PI) / 180), s.cy + s.r * Math.sin((a * Math.PI) / 180)];
      const [x0, y0] = p(s.a0), [x1, y1] = p(s.a1);
      out.push(`M${f(x0)} ${f(y0)}A${f(s.r)} ${f(s.r)} 0 ${s.a1 - s.a0 > 180 ? 1 : 0} 1 ${f(x1)} ${f(y1)}`);
    } else if (s.type === 'line') out.push(`M${f(s.x0)} ${f(s.y0)}L${f(s.x1)} ${f(s.y1)}`);
    else if (s.type === 'petal') {
      const a = (s.angle * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux, mid = (s.r0 + s.r1) / 2;
      const P = (r, w) => [s.cx + ux * r + px * w, s.cy + uy * r + py * w];
      const [ax, ay] = P(s.r0, 0), [bx, by] = P(s.r1, 0), [c1x, c1y] = P(mid, s.w), [c2x, c2y] = P(mid, -s.w);
      out.push(`M${f(ax)} ${f(ay)}Q${f(c1x)} ${f(c1y)} ${f(bx)} ${f(by)}Q${f(c2x)} ${f(c2y)} ${f(ax)} ${f(ay)}Z`);
    }
  }
  return out.join('');
}
/** A whole text as one SVG string (glyphs side by side, `size` px tall), e.g. for a course page. */
export function glyphSvg(text, { size = 48, color = 'currentColor', stroke = 7 } = {}) {
  const gs = glyphsFor(text), w = Math.max(1, gs.length) * size;
  const body = gs.map((g, i) => `<path transform="translate(${i * 100} 0)" d="${glyphPath(g)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.max(1, gs.length) * 100} 100" width="${w}" height="${size}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${cleanGlyphText(text)}">${body}</svg>`;
}

/** Draw a glyph on a 2D canvas at (x, y) (top left), `size` px; dots and petals are filled. */
export function drawGlyph(ctx, g, x, y, size, { color = '#8dffb0', width = 0.07 } = {}) {
  const glyph = typeof g === 'string' ? glyphFor(g) : g;
  if (!glyph) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of glyph.strokes) {
    ctx.beginPath();
    if (s.type === 'ring') { ctx.arc(s.cx, s.cy, s.r, 0, Math.PI * 2); ctx.stroke(); }
    else if (s.type === 'arc') { ctx.arc(s.cx, s.cy, s.r, (s.a0 * Math.PI) / 180, (s.a1 * Math.PI) / 180); ctx.stroke(); }
    else if (s.type === 'line') { ctx.moveTo(s.x0, s.y0); ctx.lineTo(s.x1, s.y1); ctx.stroke(); }
    else if (s.type === 'dot') { ctx.arc(s.cx, s.cy, s.r, 0, Math.PI * 2); ctx.fill(); }
    else if (s.type === 'petal') {
      const a = (s.angle * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux, mid = (s.r0 + s.r1) / 2;
      ctx.moveTo(s.cx + ux * s.r0, s.cy + uy * s.r0);
      ctx.quadraticCurveTo(s.cx + ux * mid + px * s.w, s.cy + uy * mid + py * s.w, s.cx + ux * s.r1, s.cy + uy * s.r1);
      ctx.quadraticCurveTo(s.cx + ux * mid - px * s.w, s.cy + uy * mid - py * s.w, s.cx + ux * s.r0, s.cy + uy * s.r0);
      ctx.fill();
    }
  }
  ctx.restore();
}
/** Draw a text of glyphs in a row; returns the width used. */
export function drawGlyphText(ctx, text, x, y, size, opts = {}) {
  const gs = glyphsFor(text, opts.max ?? 32), gap = size * (opts.gap ?? 0.12);
  gs.forEach((g, i) => drawGlyph(ctx, g, x + i * (size + gap), y, size, opts));
  return gs.length * (size + gap);
}

/** A few ready phrases (the demo's 8 key steps through them). */
export const GLYPH_PHRASES = ['HELLO', 'WE COME IN PEACE', 'TAKE ME TO YOUR LEADER', 'MIND THE BEAM', 'BACK SOON', 'PAD 14'];
