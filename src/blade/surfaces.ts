import * as T from 'three';

export function finish(name: string, color: number, metalness: number, roughness: number) {
  const m = new T.MeshStandardMaterial({ color, metalness, roughness });
  m.name = name;
  return m;
}
export const paint = finish('Anodized graphite', 0x303138, 0.66, 0.31),
  trim = finish('Graphite polymer', 0x1c1e22, 0.15, 0.4),
  soft = finish('Rubber', 0x151619, 0, 0.62),
  cap = finish('Black oxide', 0x1c1b1b, 0.73, 0.265),
  orange = finish('Signal orange', 0xff6a0a, 0.19, 0.32),
  gold = finish('Brass', 0xd39d53, 0.78, 0.28),
  steel = finish('Machined alloy', 0xbab9b6, 0.9, 0.24),
  satin = finish('Satin aluminium', 0x92979e, 0.84, 0.38),
  glass = finish('Instrument glass', 0x090c13, 0.3, 0.11),
  tail = finish('Reflector', 0xae0800, 0.25, 0.21),
  white = finish('LED', 0xdde8fa, 0.1, 0.2),
  blue = finish('Cell wrap', 0x206192, 0.08, 0.42);
white.emissive.setHex(0xd0e3ff);
tail.emissive.setHex(0x550000);
export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d')!;
}
export function map(ctx: CanvasRenderingContext2D, srgb = false) {
  const tex = new T.CanvasTexture(ctx.canvas);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
export function decal(text: string) {
  const ctx = canvas(1024, 128);
  ctx.fillStyle = 'white';
  ctx.textAlign = 'center';
  ctx.font = 'italic 1000 116px Arial,sans-serif';
  ctx.fillText(text, 512, 108, 1010);
  const mat = finish(text, 0xf4f5f8, 0.32, 0.44);
  mat.map = map(ctx, true);
  mat.alphaTest = 0.38;
  return mat;
}
// The surface maps use the same path for the rubber colour and the sloped groove walls.
export function relief(ctx: CanvasRenderingContext2D, base: number, noise: number) {
  const { width: w, height: h } = ctx.canvas;
  const data = ctx.getImageData(0, 0, w, h);
  const normal = canvas(w, h),
    color = canvas(w, h);
  const n = normal.createImageData(w, h),
    c = color.createImageData(w, h);
  let seed = 352;
  const sample = (x: number, y: number) => data.data[4 * (((y + h) % h) * w + ((x + w) % w))] / 255;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = (seed / 4294967296 - 0.5) * noise;
      const dx = (sample(x - 2, y) - sample(x + 2, y)) * 1.6 + grain;
      const dy = (sample(x, y + 2) - sample(x, y - 2)) * 1.6 + grain * 0.67;
      const scale = 127 / Math.hypot(dx, dy, 1);
      n.data[i] = 128 + scale * dx;
      n.data[i + 1] = 128 + scale * dy;
      n.data[i + 2] = 128 + scale;
      n.data[i + 3] = 255;
      const v = base * (0.09 + 0.91 * sample(x, y) + grain * 0.7);
      c.data[i] = v;
      c.data[i + 1] = v;
      c.data[i + 2] = v * 1.04;
      c.data[i + 3] = 255;
    }
  normal.putImageData(n, 0, 0);
  color.putImageData(c, 0, 0);
  const m = finish('Moulded rubber', 0xffffff, 0, 0.52);
  m.normalMap = map(normal);
  m.map = map(color, true);
  return m;
}
export function tyre() {
  const c = canvas(2048, 512);
  c.fillStyle = '#eee';
  c.fillRect(0, 0, 2048, 512);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let i = -1; i < 33; i++)
    for (const side of [-1, 1]) {
      c.save();
      c.translate(i * 64 + (side < 0 ? 32 : 0), 256);
      c.scale(1, side);
      c.beginPath();
      c.moveTo(6, 23);
      c.bezierCurveTo(45, 50, 45, 95, 67, 130);
      c.lineWidth = 12;
      c.strokeStyle = '#555';
      c.stroke();
      c.lineWidth = 8;
      c.strokeStyle = '#070707';
      c.stroke();
      c.beginPath();
      c.moveTo(34, 9);
      c.lineTo(42, 19);
      c.moveTo(24, 93);
      c.lineTo(38, 134);
      c.stroke();
      c.beginPath();
      c.moveTo(0, 145);
      c.lineTo(6, 158);
      c.lineWidth = 3;
      c.strokeStyle = '#989898';
      c.stroke();
      c.restore();
    }
  for (const side of [-1, 1]) {
    c.save();
    c.translate(2048, 256 + side * 185);
    c.scale(-1, side);
    c.fillStyle = '#999';
    c.font = 'bold 23px sans-serif';
    for (let i = 0; i < 4; i++) c.fillText('11″    •    TUBELESS      ///', 512 * i + 100, 10);
    c.restore();
  }
  const rubber = relief(c, 31, 0.195);
  const color = rubber.map!.image as HTMLCanvasElement;
  const ink = color.getContext('2d')!;
  for (const [y, tint] of [
    [225, '#71b63a'],
    [244, '#3596dc'],
  ] as const) {
    ink.fillStyle = tint;
    for (let i = 0; i < 32; i++) ink.fillRect(i * 64 + 13, y, 51, 3.8);
  }
  return rubber;
}
function deckLogo(c: CanvasRenderingContext2D) {
  c.translate(42, 14);
  c.transform(1, 0, -0.17, 1, 0, 0);
  // Angular moulded lettering. Each glyph uses the same cut corners as the pad.
  const strokes = [
    [
      [0, 0, 115, 0, 115, 80, 95, 90, 115, 102, 115, 184, 0, 184, 0, 0],
      [36, 35, 36, 72, 78, 72, 78, 35],
      [36, 108, 36, 150, 78, 150, 78, 108],
    ],
    [[0, 0, 37, 0, 37, 146, 110, 146, 110, 184, 0, 184]],
    [
      [0, 17, 14, 0, 116, 0, 116, 184, 79, 184, 79, 119, 36, 119, 36, 184, 0, 184],
      [36, 34, 36, 85, 79, 85, 79, 34],
    ],
    [
      [0, 0, 94, 0, 116, 21, 116, 162, 94, 184, 0, 184],
      [36, 35, 36, 149, 79, 149, 79, 35],
    ],
    [
      [
        0, 0, 110, 0, 110, 35, 37, 35, 37, 74, 96, 74, 96, 108, 37, 108, 37, 148, 110, 148, 110, 184, 0,
        184,
      ],
    ],
    [
      [
        16, 0, 117, 0, 117, 35, 38, 35, 38, 149, 80, 149, 80, 112, 59, 112, 59, 78, 117, 78, 117, 184, 14,
        184, 0, 168, 0, 16,
      ],
    ],
    [[0, 0, 118, 0, 118, 36, 78, 36, 78, 184, 40, 184, 40, 36, 0, 36]],
  ];
  strokes.forEach((glyph, i) => {
    if (i === 5) c.translate(42, 0);
    c.fillStyle = i < 5 ? '#f8f6ee' : '#ff6114';
    c.beginPath();
    for (const pts of glyph) {
      c.moveTo(pts[0], pts[1]);
      for (let j = 2; j < pts.length; j += 2) c.lineTo(pts[j], pts[j + 1]);
      c.closePath();
    }
    c.fill('evenodd');
    c.translate(132, 0);
  });
}

export function grip(width: number, depth: number) {
  const ctx = canvas(1536, 512);
  ctx.fillStyle = '#eee';
  ctx.fillRect(0, 0, 1536, 512);
  ctx.lineJoin = 'bevel';
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(0, 256);
    ctx.scale(1, s);
    for (let i = -1; i < 13; i++) {
      const x = i * 144;
      ctx.beginPath();
      ctx.moveTo(x - 15, 243);
      ctx.lineTo(x + 65, 162);
      ctx.lineTo(x + 102, 162);
      ctx.lineTo(x + 174, 92);
      ctx.lineTo(x + 105, 92);
      ctx.lineTo(x + 53, 143);
      ctx.lineTo(x + 16, 143);
      ctx.lineTo(x - 82, 243);
      ctx.closePath();
      ctx.fillStyle = '#bbb';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#656565';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 15, 112);
      ctx.lineTo(x + 69, 58);
      ctx.stroke();
    }
    ctx.restore();
  }
  const mat = relief(ctx, 39, 0.3);
  mat.name = 'Blade GT grip';
  mat.roughness = 0.76;
  mat.normalScale.set(0.5, 0.5);
  // Paint directly onto opaque rubber so mipmaps filter fine strokes instead of
  // switching pixels on and off at an alpha-test threshold. Keep relief independent.
  const color = canvas(3072, 1024);
  color.drawImage(mat.map!.image, 0, 0, color.canvas.width, color.canvas.height);
  color.translate(color.canvas.width / 2, color.canvas.height / 2);
  color.scale((-228 * color.canvas.width) / (width * 1024), (-47 * color.canvas.height) / (depth * 216));
  color.translate(-512, -108);
  deckLogo(color);
  mat.map!.image = color.canvas;
  mat.map!.anisotropy = 16;
  return mat;
}

// A fine, non-periodic-looking powder coat on cast parts. Keep the same UV scale
// on the web and bevels, including surfaces with originally unwrapped extrusion UVs.
export function powderCoat() {
  if (orange.normalMap) return;
  const c = canvas(256, 256);
  c.fillStyle = '#eee';
  c.fillRect(0, 0, 256, 256);
  const texture = relief(c, 220, 0.36);
  orange.normalMap = texture.normalMap;
  orange.normalScale.set(0.44, 0.44);
  orange.roughnessMap = texture.map;
  orange.roughness = 0.57;
  orange.color.setHex(0xff6315);
  orange.metalness = 0.13;
}

let discFinish: T.MeshStandardMaterial;
export function brushedDisc() {
  if (discFinish) return discFinish;
  const ctx = canvas(1024, 1024);
  const g = ctx.createConicGradient(0, 512, 512);
  for (let i = 0; i <= 12; i++)
    g.addColorStop(i / 12, ['#f5f5f4', '#b3b6b9', '#d5d5d5', '#fafafa', '#c1c2c5', '#a3a6a7'][i % 6]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 1024);
  for (let r = 1; r < 512; r += 0.9) {
    ctx.strokeStyle = r % 3 < 1 ? '#ffffff3c' : '#14151527';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(512, 512, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const m = finish('Brushed rotor', 0xffffff, 0.82, 0.34);
  m.map = map(ctx, true);
  discFinish = m;
  return m;
}
