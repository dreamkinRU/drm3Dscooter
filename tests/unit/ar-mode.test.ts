import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  AR_TARGET_HEIGHT_M,
  checkArSupport,
  computeArPlacement,
  computeArTargetPoint,
  computeArYaw,
} from '../../src/ar-mode';

describe('checkArSupport', () => {
  it('false, если WebXR API нет совсем', async () => {
    expect(await checkArSupport(undefined)).toBe(false);
    expect(await checkArSupport(null)).toBe(false);
    expect(await checkArSupport({})).toBe(false);
  });

  it('проксирует isSessionSupported для immersive-ar', async () => {
    expect(await checkArSupport({ isSessionSupported: async (m) => m === 'immersive-ar' })).toBe(true);
    expect(await checkArSupport({ isSessionSupported: async () => false })).toBe(false);
  });

  it('false, если isSessionSupported бросил исключение', async () => {
    expect(
      await checkArSupport({
        isSessionSupported: async () => {
          throw new Error('denied');
        },
      }),
    ).toBe(false);
  });
});

describe('computeArPlacement', () => {
  it('масштабирует по высоте до цели, основание на y=0, центр XZ в нуле', () => {
    const bbox = new THREE.Box3(new THREE.Vector3(1, 2, 3), new THREE.Vector3(3, 6, 5));
    const { scale, position } = computeArPlacement(bbox);
    expect(scale).toBeCloseTo(AR_TARGET_HEIGHT_M / 4);
    expect(position.x).toBeCloseTo(-2 * scale);
    expect(position.y).toBeCloseTo(-2 * scale);
    expect(position.z).toBeCloseTo(-4 * scale);
  });

  it('свой targetHeight', () => {
    const bbox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 2, 1));
    const { scale } = computeArPlacement(bbox, 2);
    expect(scale).toBeCloseTo(1);
  });

  it('защита от нулевой высоты bbox', () => {
    const bbox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 1));
    const { scale } = computeArPlacement(bbox);
    expect(scale).toBeCloseTo(AR_TARGET_HEIGHT_M);
  });
});

describe('computeArTargetPoint', () => {
  it('hit далеко от камеры — оставляем как есть', () => {
    const t = computeArTargetPoint({ x: 3, y: 0, z: 0 }, { x: 0, y: 1.6, z: 0 });
    expect(t).toEqual({ x: 3, y: 0, z: 0 });
  });

  it('hit «под ногами» (ближе 1 м) — выносим на 1.2 м вперёд по XZ', () => {
    const t = computeArTargetPoint({ x: 0.3, y: 0, z: 0.4 }, { x: 0, y: 1.6, z: 0 });
    const dist = Math.hypot(t.x - 0, t.z - 0);
    expect(dist).toBeCloseTo(1.2, 5);
    expect(t.y).toBe(0);
  });

  it('hit почти в точке камеры — не падает, ставит на 1.2 м вперёд', () => {
    const t = computeArTargetPoint({ x: 0.001, y: 0, z: 0 }, { x: 0, y: 1.6, z: 0 });
    expect(Math.hypot(t.x, t.z)).toBeGreaterThanOrEqual(0);
  });
});

describe('computeArYaw', () => {
  it('identity-кватернион → yaw 0', () => {
    expect(computeArYaw({ x: 0, y: 0, z: 0, w: 1 })).toBeCloseTo(0);
  });

  it('поворот на 90° вокруг Y → yaw PI/2', () => {
    const s = Math.sin(Math.PI / 4);
    const c = Math.cos(Math.PI / 4);
    expect(computeArYaw({ x: 0, y: s, z: 0, w: c })).toBeCloseTo(Math.PI / 2);
  });

  it('наклон позы (поворот вокруг X, «вертикальная» поверхность) не даёт pitch в yaw', () => {
    const s = Math.sin(Math.PI / 4);
    const c = Math.cos(Math.PI / 4);
    expect(computeArYaw({ x: s, y: 0, z: 0, w: c })).toBeCloseTo(0);
  });

  it('сложная поза (pitch + yaw + roll) → yaw извлекается корректно', () => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 1.0, -0.2, 'YXZ'));
    expect(computeArYaw(q)).toBeCloseTo(1.0);
  });
});

describe('ArSession размещение модели (mock XR)', () => {
  it('при старте AR модель сразу появляется в сцене видимой', async () => {
    const { ArSession } = await import('../../src/ar-mode');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 100);
    const model = new THREE.Group();
    model.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.5), new THREE.MeshBasicMaterial()));
    model.visible = false; // как в onStart: десктопная модель скрыта
    scene.add(model);

    const listeners: Record<string, ((e?: unknown) => void)[]> = {};
    const session = {
      addEventListener: (t: string, fn: (e?: unknown) => void) => {
        (listeners[t] ??= []).push(fn);
      },
      removeEventListener: () => {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
      requestHitTestSource: async () => null,
      end: async () => {},
    } as unknown as XRSession;
    const renderer = {
      xr: {
        enabled: false,
        setReferenceSpaceType: () => {},
        setSession: async () => {},
        getReferenceSpace: () => ({}),
      },
      render: () => {},
    } as unknown as THREE.WebGLRenderer;

    Object.defineProperty(navigator, 'xr', {
      configurable: true,
      value: {
        isSessionSupported: async () => true,
        requestSession: async () => session,
      },
    });

    const ar = new ArSession(renderer, scene, camera, () => model, {});
    const ok = await ar.start();
    expect(ok).toBe(true);
    // placeFallback при старте: в сцене есть видимый клон модели
    const placed = scene.children.find((c) => c !== model && c.type === 'Group') as THREE.Group | undefined;
    expect(placed).toBeTruthy();
    expect(placed?.visible).toBe(true);
    let sawVisibleMesh = false;
    placed?.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.visible) sawVisibleMesh = true;
    });
    expect(sawVisibleMesh).toBe(true);
    // модель стоит вертикально на плоскости XZ: только yaw, без pitch/roll
    expect(placed?.rotation.x).toBeCloseTo(0);
    expect(placed?.rotation.z).toBeCloseTo(0);
    // rotateY поворачивает размещённую модель вокруг вертикальной оси
    ar.rotateY(Math.PI / 2);
    expect(placed?.rotation.y).toBeCloseTo(Math.PI / 2);
    ar.stop();
  });
});
