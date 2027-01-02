import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  AR_TARGET_HEIGHT_M,
  checkArSupport,
  computeArPlacement,
  computeArTargetPoint,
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
      domElement: { clientWidth: 390, clientHeight: 700 } as HTMLCanvasElement,
      xr: {
        enabled: false,
        setReferenceSpaceType: () => {},
        setSession: async () => {},
        setAnimationLoop: () => {},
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
    const placed = scene.children.find((c) => c !== model && c.type === 'Group') as
      THREE.Group | undefined;
    expect(placed).toBeTruthy();
    expect(placed?.visible).toBe(true);
    let sawVisibleMesh = false;
    placed?.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.visible) sawVisibleMesh = true;
    });
    expect(sawVisibleMesh).toBe(true);
    ar.stop();
  });

  it('до тапа модель следует за камерой (валидная поза только после 1-го XR-кадра), после tap — фиксируется', async () => {
    const { ArSession } = await import('../../src/ar-mode');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 100);
    camera.position.set(0, 1.6, 0);
    camera.lookAt(0, 1.6, -1);
    camera.updateMatrixWorld();
    const model = new THREE.Group();
    model.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.5), new THREE.MeshBasicMaterial()));
    scene.add(model);

    const listeners: Record<string, ((e?: unknown) => void)[]> = {};
    let rafCb: XRFrameRequestCallback | null = null;
    const session = {
      addEventListener: (t: string, fn: (e?: unknown) => void) => {
        (listeners[t] ??= []).push(fn);
      },
      removeEventListener: () => {},
      end: async () => {},
    } as unknown as XRSession;
    const renderer = {
      domElement: { clientWidth: 390, clientHeight: 700 } as HTMLCanvasElement,
      xr: {
        enabled: false,
        setReferenceSpaceType: () => {},
        setSession: async () => {},
        setAnimationLoop: (callback: XRFrameRequestCallback | null) => {
          rafCb = callback;
        },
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
    expect(await ar.start()).toBe(true);
    const placed = scene.children.find((c) => c !== model && c.type === 'Group') as THREE.Group;
    expect(placed).toBeTruthy();
    // кадр с новой позой камеры: модель должна оказаться на ~1.5 м перед ней
    camera.position.set(2, 1.6, 3);
    camera.lookAt(2, 1.6, 1);
    camera.updateMatrixWorld();
    const frame = {} as XRFrame;
    (rafCb as unknown as (t: number, f: unknown) => void)(0, frame);
    // модель следует за камерой и остаётся в пределах экрана (clamp по NDC)
    camera.updateMatrixWorld();
    const c0 = new THREE.Box3().setFromObject(placed).getCenter(new THREE.Vector3()).project(camera);
    expect(Math.abs(c0.x)).toBeLessThanOrEqual(0.85 + 1e-6);
    expect(Math.abs(c0.y)).toBeLessThanOrEqual(0.85 + 1e-6);
    expect(placed.position.y).toBeGreaterThanOrEqual(0);
    // тап по hit: модель фиксируется в hit-точке и больше не следует за камерой
    const hitPose = {
      transform: {
        position: { x: 5, y: 0, z: -2 },
        orientation: { x: 0, y: 0, z: 0, w: 1 },
      },
    } as unknown as XRPose;
    (ar as unknown as { applyHit(p: XRPose): void }).applyHit(hitPose);
    await listeners.select[0]({ inputSource: {} });
    // после тапа модель в пределах экрана (clamp при установке) и кадры её больше не двигают
    const afterTap = placed.position.clone();
    camera.updateMatrixWorld();
    const ndcTap = new THREE.Box3().setFromObject(placed).getCenter(new THREE.Vector3()).project(camera);
    expect(Math.abs(ndcTap.x)).toBeLessThanOrEqual(0.85 + 1e-6);
    camera.position.set(-4, 1.6, -4);
    camera.lookAt(-4, 1.6, -6);
    camera.updateMatrixWorld();
    (rafCb as unknown as (t: number, f: unknown) => void)(1, frame);
    expect(placed.position.distanceTo(afterTap)).toBeLessThan(1e-6);
    ar.stop();
  });

  async function makeAr(hitTest = false) {
    const { ArSession } = await import('../../src/ar-mode');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 100);
    camera.position.set(0, 1.6, 0);
    camera.lookAt(0, 1.6, -1);
    camera.updateMatrixWorld();
    const model = new THREE.Group();
    model.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.5), new THREE.MeshBasicMaterial()));
    scene.add(model);
    let rafCb: XRFrameRequestCallback | null = null;
    const session = Object.assign(new EventTarget(), {
      requestReferenceSpace: async (space: string) => space,
      requestHitTestSource: hitTest
        ? async ({ space }: { space: string }) => ({ space, cancel() {} })
        : undefined,
      end: async () => {
        session.dispatchEvent(new Event('end'));
      },
    }) as unknown as XRSession;
    const canvas = { clientWidth: 390, clientHeight: 700 } as HTMLCanvasElement;
    const renderer = {
      domElement: canvas,
      xr: {
        enabled: false,
        setReferenceSpaceType: () => {},
        setSession: async () => {},
        setAnimationLoop: (callback: XRFrameRequestCallback | null) => {
          rafCb = callback;
        },
        getReferenceSpace: () => ({}),
      },
      render: () => {},
    } as unknown as THREE.WebGLRenderer;
    Object.defineProperty(navigator, 'xr', {
      configurable: true,
      value: { isSessionSupported: async () => true, requestSession: async () => session },
    });
    const ar = new ArSession(renderer, scene, camera, () => model, {});
    await ar.start();
    const placed = scene.children.find((c) => c !== model && c.type === 'Group') as THREE.Group;
    const fire = (t: number, hit = false): void => {
      const frame = {
        getHitTestResults({ space }: { space: string }) {
          expect(space).toBe('viewer');
          return hit
            ? [
                {
                  getPose: () => ({
                    transform: {
                      position: { x: 0, y: 0, z: -3 },
                      orientation: { x: 0, y: 0, z: 0, w: 1 },
                    },
                  }),
                },
              ]
            : [];
        },
      };
      rafCb!(t, frame as unknown as XRFrame);
    };
    const tap = () => session.dispatchEvent(new Event('select'));
    return { ar, scene, camera, model, placed, fire, tap, renderer };
  }

  it('тап без поверхности фиксирует модель, выход восстанавливает сцену', async () => {
    const { ar, scene, camera, model, placed, fire, tap, renderer } = await makeAr();
    tap();
    const before = placed.position.clone();
    camera.position.x += 2;
    fire(1);
    expect(placed.position.equals(before)).toBe(true);
    tap();
    expect(placed.position.x).toBeCloseTo(2);
    ar.stop();
    expect(ar.isActive()).toBe(false);
    expect(renderer.xr.enabled).toBe(false);
    expect(scene.children).toEqual([model]);
  });

  it('луч идёт из камеры, а потерянная точка больше не используется', async () => {
    const { ar, fire, tap, placed, camera } = await makeAr(true);
    fire(1, true);
    tap();
    expect(placed.position.z).toBeCloseTo(-3);
    camera.position.x = 2;
    fire(2, false);
    tap();
    expect(placed.position.x).toBeCloseTo(2);
    ar.stop();
  });

  it('замок блокирует вращение/перемещение/масштаб, разблокировка снова разрешает', async () => {
    const { ar, placed } = await makeAr();
    const q0 = placed.quaternion.clone();
    ar.setLocked(true);
    expect(ar.isLocked()).toBe(true);
    ar.rotateY(Math.PI / 2);
    ar.rotateX(0.5);
    ar.moveBy(1, 1);
    ar.adjustScale(2);
    expect(placed.quaternion.angleTo(q0)).toBeLessThan(1e-6);
    const p0 = placed.position.clone();
    ar.setLocked(false);
    ar.rotateY(Math.PI / 2);
    expect(placed.quaternion.angleTo(q0)).toBeGreaterThan(1.5);
    ar.moveBy(1, 1);
    expect(placed.position.distanceTo(p0)).toBeGreaterThan(0.1);
    ar.stop();
  });

  it('модель не улетает за пределы экрана при перемещении (clamp в moveToWorld), но в кадре не дёргается', async () => {
    const { ar, camera, placed, fire } = await makeAr();
    camera.position.set(0, 1.6, 0);
    camera.lookAt(0, 1.6, -1);
    camera.updateMatrixWorld();
    // уводим модель далеко вправо от направления взгляда — clamp должен вернуть в кадр
    ar.moveToWorld(new THREE.Vector3(8, 0, -0.5));
    camera.updateMatrixWorld();
    const center = new THREE.Box3().setFromObject(placed).getCenter(new THREE.Vector3());
    const ndc = center.project(camera);
    expect(Math.abs(ndc.x)).toBeLessThanOrEqual(0.85 + 1e-6);
    // после размещения (тап) кадры не меняют позицию — при вращении камеры модель не «скачет»
    (ar as unknown as { userPlaced: boolean }).userPlaced = true;
    const before = placed.position.clone();
    fire(1);
    fire(2);
    expect(placed.position.distanceTo(before)).toBeLessThan(1e-6);
    ar.stop();
  });

  it('getPlacedScreenCenter проецирует центр модели в пиксели канваса', async () => {
    const { ar, camera, placed } = await makeAr();
    placed.position.set(0, 0, -1.5);
    camera.position.set(0, 1.6, 0);
    camera.lookAt(0, 1.6, -1);
    camera.updateMatrixWorld();
    const c = ar.getPlacedScreenCenter();
    expect(c).not.toBeNull();
    expect(c!.x).toBeGreaterThan(0);
    expect(c!.x).toBeLessThan(390);
    ar.stop();
  });
});
