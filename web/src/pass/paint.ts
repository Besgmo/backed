// Draws the two faces of a pass on a canvas. The same four materials appear in
// the 3D card, the tier swatches and the picture the realm draws on chain.

export interface Face {
  tier: number; // 0..3
  tierName: string;
  title: string; // the campaign
  edition: string; // "No. 3 of 40"
  amount: string; // "150 GNOT"
  foot: string; // "Pass 12 · block 345"
  perks?: string;
  stamp?: string; // "Refunded"
}

export interface Skin {
  stops: [number, string][];
  ink: string;
  soft: string;
  edge: string;
  swatch: string; // CSS background for flat swatches
}

export const SKINS: Skin[] = [
  { stops: [[0, '#f8f3e8'], [1, '#e8ddc6']], ink: '#17120f', soft: 'rgba(23,18,15,.62)', edge: '#d9ccb0', swatch: 'linear-gradient(135deg,#f8f3e8,#e2d5ba)' },
  { stops: [[0, '#d7e7ff'], [1, '#8fb6fb']], ink: '#0b1d44', soft: 'rgba(11,29,68,.66)', edge: '#7ea6ef', swatch: 'linear-gradient(135deg,#d7e7ff,#86aef8)' },
  { stops: [[0, '#dfe2e7'], [0.36, '#8d939f'], [0.6, '#d3d6dc'], [1, '#7d8390']], ink: '#0f1116', soft: 'rgba(15,17,22,.72)', edge: '#8f95a1', swatch: 'linear-gradient(135deg,#e6e8ec,#8d939f 45%,#d8dbe0 70%,#7d8390)' },
  { stops: [[0, '#1a1315'], [0.5, '#201528'], [0.78, '#0e2b2e'], [1, '#161012']], ink: '#fbf7f0', soft: 'rgba(251,247,240,.68)', edge: '#2a2026', swatch: 'conic-gradient(from 210deg at 60% 40%,#17110f,#6b3b74,#1f6f6c,#c46b3a,#17110f)' },
];

export const MARK = 'M8 0H36a8 8 0 0 1 8 8V19a9 9 0 0 0 0 18V48a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8Z';
export const FLAME = '#ff4d1f';

export const FACE_W = 1000;
export const FACE_H = 1400;

const SANS = '"Mona Sans Variable", system-ui, sans-serif';
const MONO = '"Martian Mono Variable", ui-monospace, monospace';

// A material is the same on every card, so it is drawn once for each size and then copied.
const grounds = new Map<string, HTMLCanvasElement>();

function ground(ctx: CanvasRenderingContext2D, tier: number) {
  const { width, height } = ctx.canvas;
  const key = `${tier}:${width}`;
  let made = grounds.get(key);
  if (!made) {
    made = Object.assign(document.createElement('canvas'), { width, height });
    const own = made.getContext('2d')!;
    own.scale(width / FACE_W, height / FACE_H);
    material(own, tier);
    grounds.set(key, made);
  }
  ctx.drawImage(made, 0, 0, FACE_W, FACE_H);
}

function material(ctx: CanvasRenderingContext2D, tier: number) {
  const skin = SKINS[tier];
  const g = ctx.createLinearGradient(0, 0, FACE_W, FACE_H);
  skin.stops.forEach(([at, c]) => g.addColorStop(at, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FACE_W, FACE_H);

  // A little grain, so that paper reads as paper and metal as brushed metal.
  let seed = 7 + tier;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (tier === 2) {
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(20,22,27,.05)';
      ctx.fillRect(rand() * FACE_W - 100, rand() * FACE_H, 120 + rand() * 380, 1.6);
    }
  } else if (tier === 3) {
    const blobs: [number, number, number, string][] = [[760, 250, 520, '255,86,170'], [220, 860, 600, '40,214,196'], [880, 1180, 520, '255,160,70'], [380, 220, 380, '120,110,255']];
    ctx.globalCompositeOperation = 'screen';
    for (const [x, y, r, rgb] of blobs) {
      const blob = ctx.createRadialGradient(x, y, 0, x, y, r);
      blob.addColorStop(0, `rgba(${rgb},.34)`);
      blob.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = blob;
      ctx.fillRect(0, 0, FACE_W, FACE_H);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(255,255,255,.07)';
    ctx.lineWidth = 2;
    for (let x = -FACE_H; x < FACE_W; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, FACE_H);
      ctx.lineTo(x + FACE_H, 0);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(40,30,20,.06)';
      ctx.fillRect(rand() * FACE_W, rand() * FACE_H, 3, 3);
    }
  }
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, font: string, color: string, stretch: CanvasFontStretch = 'normal') {
  ctx.fontStretch = stretch;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

/** Largest size, from `size` down, at which `value` fits in `width`. */
function fit(ctx: CanvasRenderingContext2D, value: string, width: number, size: number, weight: number, stretch: CanvasFontStretch): number {
  ctx.fontStretch = stretch;
  ctx.font = `${weight} ${size}px ${SANS}`;
  const wide = ctx.measureText(value).width;
  return wide <= width ? size : Math.max(40, Math.floor((size * width) / wide));
}

function lines(ctx: CanvasRenderingContext2D, value: string, width: number, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of value.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  if (out.length > max) {
    out.length = max;
    out[max - 1] += '…';
  }
  return out;
}

function mark(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(MARK));
  ctx.restore();
}

export function paintFront(ctx: CanvasRenderingContext2D, f: Face) {
  const skin = SKINS[f.tier];
  ground(ctx, f.tier);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  mark(ctx, 84, 88, 1.75, FLAME);
  text(ctx, 'Backed', 188, 163, `720 66px ${SANS}`, skin.ink, 'expanded');

  const size = fit(ctx, f.tierName, 800, 190, 760, 'expanded');
  text(ctx, f.tierName, 80, 450, `760 ${size}px ${SANS}`, skin.ink, 'expanded');
  text(ctx, f.edition, 86, 532, `500 54px ${SANS}`, skin.soft);

  ctx.fontStretch = 'normal';
  ctx.font = `600 78px ${SANS}`;
  lines(ctx, f.title, 720, 2).forEach((line, i) => text(ctx, line, 84, 868 + i * 90, `600 78px ${SANS}`, skin.ink));

  const amountSize = fit(ctx, f.amount, 830, 128, 700, 'semi-expanded');
  text(ctx, f.amount, 80, 1142, `700 ${amountSize}px ${SANS}`, skin.ink, 'semi-expanded');
  text(ctx, f.foot, 84, 1322, `400 34px ${MONO}`, skin.soft, 'semi-condensed');

  if (f.stamp) stamp(ctx, f.stamp);
}

export function paintBack(ctx: CanvasRenderingContext2D, f: Face) {
  const skin = SKINS[f.tier];
  ground(ctx, f.tier);
  ctx.textAlign = 'left';
  mark(ctx, 84, 88, 1.75, FLAME);
  text(ctx, f.tierName, 188, 163, `720 66px ${SANS}`, skin.ink, 'expanded');

  // The bite sits on the left of this face, so the words keep clear of it.
  text(ctx, 'This pass opens', 180, 380, `500 52px ${SANS}`, skin.soft);
  ctx.fontStretch = 'normal';
  ctx.font = `600 80px ${SANS}`;
  lines(ctx, f.perks || 'A numbered record of your support.', 750, 6).forEach((line, i) =>
    text(ctx, line, 180, 510 + i * 100, `600 80px ${SANS}`, skin.ink));

  ctx.font = `600 60px ${SANS}`;
  text(ctx, lines(ctx, f.title, 750, 1)[0] ?? '', 180, 1150, `600 60px ${SANS}`, skin.ink);
  // On the right, because punches from the front show through on the left here.
  ctx.textAlign = 'right';
  text(ctx, f.foot, 916, 1322, `400 34px ${MONO}`, skin.soft, 'semi-condensed');
  ctx.textAlign = 'left';
}

function stamp(ctx: CanvasRenderingContext2D, label: string) {
  ctx.save();
  ctx.translate(500, 690);
  ctx.rotate(-0.26);
  ctx.strokeStyle = FLAME;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(-360, -92, 720, 184, 28);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  text(ctx, label.toUpperCase(), 0, 6, `800 108px ${SANS}`, FLAME, 'expanded');
  ctx.restore();
}
