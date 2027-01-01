import * as T from 'three';

function finish(name: string, color: number, metalness: number, roughness: number) {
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
function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d')!;
}
function map(ctx: CanvasRenderingContext2D, srgb = false) {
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
function relief(ctx: CanvasRenderingContext2D, base: number, noise: number) {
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
    c.translate(0, 256 + side * 185);
    c.scale(1, side);
    c.fillStyle = '#999';
    c.font = 'bold 23px sans-serif';
    for (let i = 0; i < 4; i++) c.fillText('11″    •    TUBELESS      ///', 512 * i + 100, 10);
    c.restore();
  }
  return relief(c, 34, 0.135);
}
export function grip() {
  const ctx = canvas(1024, 256);
  ctx.fillStyle = '#eee';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#666';
  ctx.lineWidth = 3;
  for (let i = -256; i < 1280; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.moveTo(i, 0);
    ctx.lineTo(i - 256, 256);
    ctx.stroke();
  }
  return relief(ctx, 32, 0.18);
}

export function brushedDisc() {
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
  return m;
}
