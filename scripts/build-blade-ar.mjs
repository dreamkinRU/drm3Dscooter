// Build native Quick Look and Scene Viewer assets from the same model as the viewer.
// No camera access or third-party conversion service is needed on the website.
import { writeFile, mkdir } from 'node:fs/promises';
import { Canvas, createCanvas } from '@napi-rs/canvas';
import { createServer } from 'vite';
import { BufferAttribute } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { MeshoptSimplifier as simplify } from 'meshoptimizer';

globalThis.HTMLCanvasElement = Canvas;
globalThis.document = {
  createElement: () => {
    const canvas = createCanvas(1, 1);
    Object.defineProperty(canvas, 'data', { value: undefined });
    return canvas;
  },
};
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { buildModel } = await server.ssrLoadModule('/src/blade/model.ts');
  const { root, setKit } = buildModel();
  setKit(true);
  root.updateMatrixWorld(true);
  await simplify.ready;
  let triangles = 0;
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const g = mergeVertices(mesh.geometry, 0.000001);
    const [indices] = simplify.simplify(
      new Uint32Array(g.index.array),
      g.attributes.position.array,
      3,
      Math.max(3, Math.floor((g.index.count * 0.23) / 3) * 3),
      0.00087,
      ['ErrorAbsolute'],
    );
    const [map, count] = simplify.compactMesh(indices);
    for (const [name, attr] of Object.entries(g.attributes)) {
      const n = attr.itemSize;
      const data = new Float32Array(count * n);
      for (let i = 0; i < map.length; i++) {
        if (map[i] >= count) continue;
        data.set(attr.array.subarray(i * n, (i + 1) * n), map[i] * n);
      }
      g.setAttribute(name, new BufferAttribute(data, n));
    }
    g.setIndex(Array.from(indices));
    if (mesh.material.normalMap) g.computeTangents();
    triangles += indices.length / 3;
    mesh.geometry = g;
  });
  const dir = process.argv[2] || 'dist/blade';
  await mkdir(dir, { recursive: true });
  for (const name of ['blade-rebound', 'blade']) {
    if (name === 'blade') setKit(false);
    const glb = await new GLTFExporter().parseAsync(root, { binary: true, maxTextureSize: 768 });
    const usdz = await new USDZExporter().parseAsync(root, {
      quickLookCompatible: true,
      maxTextureSize: 1024,
    });
    console.log('Blade AR', { triangles, glb: glb.byteLength, usdz: usdz.byteLength });
    await writeFile(dir + '/' + name + '.glb', new Uint8Array(glb));
    await writeFile(dir + '/' + name + '.usdz', new Uint8Array(usdz));
  }
} finally {
  await server.close();
}
