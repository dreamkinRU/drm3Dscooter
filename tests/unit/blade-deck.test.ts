import { createCanvas } from '@napi-rs/canvas';
import { Raycaster, Vector3, type Mesh, type MeshStandardMaterial } from 'three';
import { expect, it, vi } from 'vitest';
import { buildModel } from '../../src/blade/model';

it('надпись и резина деки образуют одну непрозрачную поверхность', () => {
  vi.stubGlobal('document', { createElement: () => createCanvas(1, 1) });
  try {
    const { node } = buildModel().components.deck;
    node.updateWorldMatrix(true, true);
    // Inspect the top millimetres at both ends of the logo and outside it.
    const ray = new Raycaster(undefined, new Vector3(0, -1, 0), 0, 0.004);
    for (const x of [-0.28, -0.084, 0.074, 0.28]) {
      ray.ray.origin.set(x, node.position.y + 0.057, 0.005);
      const hits = ray.intersectObject(node);
      expect(hits).toHaveLength(1);
      const material = (hits[0].object as Mesh).material as MeshStandardMaterial;
      expect(material.name).toBe('Blade GT grip');
      expect(material.alphaTest).toBe(0);
      expect(material.map?.generateMipmaps).toBe(true);
    }
  } finally {
    vi.unstubAllGlobals();
  }
}, 15000);
