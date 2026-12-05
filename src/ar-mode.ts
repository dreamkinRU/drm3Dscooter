import * as THREE from 'three';

/** Целевая высота модели в AR (м): типичный электросамокат ~1.1–1.2 м. */
export const AR_TARGET_HEIGHT_M = 0.6;

/** Минимальный интерфейс WebXR, чтобы checkArSupport был тестируемым без браузера. */
export interface XrLike {
  isSessionSupported?: (mode: XRSessionMode) => Promise<boolean>;
  requestSession?: (mode: XRSessionMode, init?: XRSessionInit) => Promise<XRSession>;
}

/** Проверка поддержки immersive-ar. По умолчанию берём navigator.xr; параметр — для unit-тестов. */
export async function checkArSupport(
  xr: XrLike | null | undefined = (navigator as Navigator & { xr?: XrLike }).xr,
): Promise<boolean> {
  if (!xr?.isSessionSupported) return false;
  try {
    return await xr.isSessionSupported('immersive-ar');
  } catch {
    return false;
  }
}

/**
 * Масштаб и смещение внутренней группы: модель высотой targetHeight ставится основанием на «пол» (y=0),
 * центр по XZ уходит в точку размещения (0,0,0) — дальше внешняя группа ставится в hit-позу.
 */
export function computeArPlacement(
  bbox: THREE.Box3,
  targetHeight: number = AR_TARGET_HEIGHT_M,
): { scale: number; position: THREE.Vector3 } {
  const size = bbox.getSize(new THREE.Vector3());
  const center = bbox.getCenter(new THREE.Vector3());
  const height = size.y > 1e-6 ? size.y : 1;
  const scale = targetHeight / height;
  return {
    scale,
    position: new THREE.Vector3(-center.x * scale, -bbox.min.y * scale, -center.z * scale),
  };
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/**
 * Точка размещения модели в AR: если hit-точка ближе minDist к камере (модель «под ногами»),
 * выносим её на placeDist метров вперёд по направлению взгляда (по XZ), высоту берём из hit.
 */
export function computeArTargetPoint(hit: Vec3Like, camPos: Vec3Like, minDist = 1.0, placeDist = 1.2): Vec3Like {
  const dx = hit.x - camPos.x;
  const dz = hit.z - camPos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < minDist && dist > 1e-4) {
    return { x: camPos.x + (dx / dist) * placeDist, y: hit.y, z: camPos.z + (dz / dist) * placeDist };
  }
  return { x: hit.x, y: hit.y, z: hit.z };
}

export interface ArSessionOptions {
  onStart?: () => void;
  onEnd?: () => void;
  onPlaced?: () => void;
  targetHeight?: number;
}

/**
 * AR-сессия WebXR (immersive-ar, local-floor + hit-test): reticle в точке попадания по полу,
 * по tap текущая модель ставится в реальном масштабе (высота ~1.15 м), повторный tap переносит.
 * Рендер идёт через session.requestAnimationFrame (требование WebXR), а не через основной rAF.
 */
export class ArSession {
  private session: XRSession | null = null;
  private hitTestSource: XRHitTestSource | null = null;
  private pendingTransientSource: XRTransientInputHitTestSource | null = null;
  private readonly reticle: THREE.Mesh;
  private placed: THREE.Group | null = null;
  private inner: THREE.Group | null = null;
  private baseScale = 1;
  private scaleFactor = 1;
  private rafId = 0;
  private active = false;
  private lastHitPose: XRPose | null = null;
  /** true, когда пользователь поставил модель тапом по hit — до этого фолбэк следует за камерой. */
  private userPlaced = false;
  /** Замок: блокирует перемещение/вращение/масштаб модели (тап-размещение разрешён всегда). */
  private locked = false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly getModel: () => THREE.Object3D | null,
    private readonly options: ArSessionOptions = {},
  ) {
    this.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.08, 0.1, 32),
      new THREE.MeshBasicMaterial({
        color: 0x9db0c2,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    this.reticle.rotation.x = -Math.PI / 2;
    this.reticle.visible = false;
    this.scene.add(this.reticle);
  }

  isActive(): boolean {
    return this.active;
  }

  /** true, если сессия стартовала; false — WebXR immersive-ar не поддерживается. */
  async start(): Promise<boolean> {
    const xr = (navigator as Navigator & { xr?: XrLike }).xr;
    if (!(await checkArSupport(xr)) || !xr?.requestSession) return false;
    let session: XRSession;
    try {
      session = await xr.requestSession('immersive-ar', {
        requiredFeatures: ['local-floor'],
        optionalFeatures: ['hit-test'],
      });
    } catch {
      return false;
    }
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');
    await this.renderer.xr.setSession(session);
    this.session = session;
    this.active = true;
    this.userPlaced = false;
    this.options.onStart?.();
    // модель должна быть видна сразу при входе в AR, не дожидаясь tap/hit-test
    this.placeFallback();
    session.addEventListener('end', this.handleEnd);
    session.addEventListener('select', this.handleSelect);
    session.addEventListener('selectend', this.handleSelect);
    try {
      const space = this.renderer.xr.getReferenceSpace();
      if (space && session.requestHitTestSource) {
        const source = await session.requestHitTestSource({ space });
        this.hitTestSource = source ?? null;
      }
    } catch {
      this.hitTestSource = null;
    }
    const loop = (_time: number, frame: XRFrame): void => {
      if (!this.active || !this.session) return;
      this.rafId = this.session.requestAnimationFrame(loop);
      this.onFrame(frame);
    };
    this.rafId = session.requestAnimationFrame(loop);
    return true;
  }

  stop(): void {
    if (this.session) void this.session.end();
    else this.handleEnd();
  }

  private onFrame(frame: XRFrame): void {
    const session = this.session;
    if (!session || !this.active) return;
    const space = this.renderer.xr.getReferenceSpace();
    if (space) {
      if (this.hitTestSource) {
        const results = frame.getHitTestResults(this.hitTestSource);
        const pose = results.length > 0 ? results[0].getPose(space) : undefined;
        this.applyHit(pose ?? null);
      }
      if (this.pendingTransientSource) {
        const results = frame.getHitTestResultsForTransientInput(this.pendingTransientSource);
        const pose = results[0]?.results[0]?.getPose(space);
        if (pose) {
          this.placeModel(pose);
          this.pendingTransientSource = null;
        }
      }
    }
    // до первого тапа по hit держим модель на 1.5 м перед камерой: в start() поза камеры ещё
    // десктопная (до 1-го XR-кадра), и модель могла оказаться не в поле зрения
    if (this.placed && !this.userPlaced) this.placeFallback(false);
    // clamp в каждом кадре НЕ делаем: при вращении камеры модель временно уходит за край —
    // и не должна дёргаться; «анти-вылет» применяем только при установке/перемещении (placeAt/moveToWorld)
    this.renderer.render(this.scene, this.camera);
  }

  setLocked(v: boolean): void {
    this.locked = v;
  }

  isLocked(): boolean {
    return this.locked;
  }

  /** Поворот модели вокруг мировой вертикальной оси Y (кольцо «вертикаль» / two-finger twist). */
  rotateY(delta: number): void {
    if (this.locked || !this.placed) return;
    this.placed.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), delta);
  }

  /** Поворот модели вокруг мировой горизонтальной оси X (кольцо «горизонталь»). */
  rotateX(delta: number): void {
    if (this.locked || !this.placed) return;
    this.placed.rotateOnWorldAxis(new THREE.Vector3(1, 0, 0), delta);
  }

  /** Центр размещённой модели в CSS-пикселях канваса (для позиционирования колец поверх модели). */
  getPlacedScreenCenter(): { x: number; y: number } | null {
    if (!this.placed) return null;
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || 0;
    const h = canvas.clientHeight || 0;
    if (!w || !h) return null;
    this.camera.updateMatrixWorld();
    const center = new THREE.Box3().setFromObject(this.placed).getCenter(new THREE.Vector3());
    const ndc = center.clone().project(this.camera);
    if (ndc.z < -1 || ndc.z > 1) return null;
    return { x: ((ndc.x + 1) / 2) * w, y: ((1 - ndc.y) / 2) * h };
  }

  /** Держит центр модели в пределах экрана (NDC с запасом margin): тянет назад на плоскость пола. */
  private clampPlacedToScreen(margin = 0.85): void {
    if (!this.placed) return;
    const canvas = this.renderer.domElement;
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    this.camera.updateMatrixWorld();
    const center = new THREE.Box3().setFromObject(this.placed).getCenter(new THREE.Vector3());
    const ndc = center.clone().project(this.camera);
    // за камерой (пользователь отвернулся) — не дёргаем, иначе модель «скачет» при повороте
    if (ndc.z > 1) return;
    const nx = Math.min(Math.max(ndc.x, -margin), margin);
    const ny = Math.min(Math.max(ndc.y, -margin), margin);
    if (nx === ndc.x && ny === ndc.y) return;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.placed.position.y);
    const hit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, hit)) {
      this.placed.position.x = hit.x;
      this.placed.position.z = hit.z;
    }
  }

  private applyHit(pose: XRPose | null): void {
    if (!pose) {
      this.reticle.visible = false;
      return;
    }
    this.lastHitPose = pose;
    this.reticle.visible = true;
    const p = pose.transform.position;
    const q = pose.transform.orientation;
    this.reticle.position.set(p.x, p.y, p.z);
    this.reticle.quaternion.set(q.x, q.y, q.z, q.w);
  }

  private readonly handleSelect = async (event: XRInputSourceEvent): Promise<void> => {
    const session = this.session;
    if (!session || !this.active) return;
    try {
      await this.handleSelectInner(event);
    } catch {
      // tap не должен молча ронять размещение — фолбэк перед камерой
      this.placeFallback();
    }
  };

  private async handleSelectInner(event: XRInputSourceEvent): Promise<void> {
    const session = this.session;
    if (!session || !this.active) return;
    if (this.lastHitPose) {
      this.placeModel(this.lastHitPose);
      return;
    }
    // нет hit-результата — всегда ставим/передвигаем модель перед камерой, чтобы tap работал
    this.placeFallback();
    // фолбэк, если persistent hit-test недоступен: transient hit-test по источнику ввода
    // (в @types/webxr сигнатура задекларирована как options-объект, по спеку — сам inputSource)
    if (session.requestHitTestSourceForTransientInput && event.inputSource) {
      try {
        const request = session.requestHitTestSourceForTransientInput as unknown as (
          inputSource: XRInputSource,
        ) => Promise<XRTransientInputHitTestSource> | undefined;
        const source = await request(event.inputSource);
        if (this.active) this.pendingTransientSource = source ?? null;
      } catch {
        this.pendingTransientSource = null;
      }
    }
  };

  /** Ставит (или переносит) модель в hit-позу, в реальном масштабе. */
  private placeModel(pose: XRPose | null): void {
    if (!pose) return;
    const p = pose.transform.position;
    const q = pose.transform.orientation;
    const camPos = new THREE.Vector3();
    this.camera.getWorldPosition(camPos);
    const target = computeArTargetPoint(p, camPos);
    this.userPlaced = true;
    this.placeAt(target.x, target.y, target.z, q.x, q.y, q.z, q.w);
  }

  private placeAt(px: number, py: number, pz: number, qx: number, qy: number, qz: number, qw: number, notify = true): void {
    const model = this.getModel();
    if (!model) return;
    // модель никогда не должна уйти под пол
    const floorY = Math.max(py, 0);
    if (!this.placed) {
      const clone = model.clone(true);
      // исходная модель в AR скрыта (onStart) — клон делаем явно видимым
      clone.visible = true;
      clone.traverse((o) => {
        o.visible = true;
      });
      clone.updateMatrixWorld(true);
      const bbox = new THREE.Box3().setFromObject(clone);
      if (bbox.isEmpty()) return;
      const { scale, position } = computeArPlacement(bbox, this.options.targetHeight ?? AR_TARGET_HEIGHT_M);
      // внешняя группа — поза из AR, внутренняя — масштаб/центровка модели
      const inner = new THREE.Group();
      inner.add(clone);
      inner.scale.setScalar(scale);
      inner.position.copy(position);
      const outer = new THREE.Group();
      outer.add(inner);
      this.scene.add(outer);
      this.placed = outer;
      this.inner = inner;
      this.baseScale = scale;
      this.scaleFactor = 1;
    }
    this.placed.position.set(px, floorY, pz);
    this.placed.quaternion.set(qx, qy, qz, qw);
    this.placed.visible = true;
    // модель не должна улетать за пределы экрана из-за неверного позиционирования
    this.clampPlacedToScreen();
    if (notify) this.options.onPlaced?.();
  }

  /** Фолбэк: нет hit-точки — ставим модель на 1.5 м перед камерой на уровне пола. */
  private placeFallback(notify = true): void {
    const camPos = new THREE.Vector3();
    this.camera.getWorldPosition(camPos);
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    forward.normalize();
    this.placeAt(camPos.x + forward.x * 1.5, 0, camPos.z + forward.z * 1.5, 0, 0, 0, 1, notify);
  }

  /** Увеличить/уменьшить размещённую модель (итоговый множитель 0.3..2.5 от базового масштаба). */
  adjustScale(factor: number): void {
    if (this.locked) return;
    this.scaleFactor = Math.min(2.5, Math.max(0.3, this.scaleFactor * factor));
    if (this.inner) this.inner.scale.setScalar(this.baseScale * this.scaleFactor);
  }

  /** Сдвинуть размещённую модель в мировой плоскости XZ. */
  moveBy(dx: number, dz: number): void {
    if (this.locked || !this.placed) return;
    this.placed.position.x += dx;
    this.placed.position.z += dz;
    this.clampPlacedToScreen();
  }

  /** Переместить модель в указанную точку плоскости XZ (для drag по экрану). */
  moveToWorld(p: THREE.Vector3): void {
    if (this.locked || !this.placed) return;
    this.placed.position.x = p.x;
    this.placed.position.z = p.z;
    this.clampPlacedToScreen();
  }

  /** Y размещённой модели (плоскость перетаскивания) либо null. */
  getPlacedY(): number | null {
    return this.placed ? this.placed.position.y : null;
  }

  private readonly handleEnd = (): void => {
    this.active = false;
    const session = this.session;
    if (session) {
      session.removeEventListener('end', this.handleEnd);
      session.removeEventListener('select', this.handleSelect);
      session.removeEventListener('selectend', this.handleSelect);
      if (this.rafId) session.cancelAnimationFrame(this.rafId);
      this.hitTestSource?.cancel();
      this.pendingTransientSource?.cancel();
    }
    this.session = null;
    this.hitTestSource = null;
    this.pendingTransientSource = null;
    void this.renderer.xr.setSession(null);
    this.renderer.xr.enabled = false;
    this.inner = null;
    this.scene.remove(this.reticle);
    this.reticle.geometry.dispose();
    (this.reticle.material as THREE.Material).dispose();
    if (this.placed) {
      this.scene.remove(this.placed);
      this.placed = null;
    }
    this.options.onEnd?.();
  };
}
