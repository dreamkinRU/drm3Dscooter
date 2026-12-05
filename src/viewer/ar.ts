import * as THREE from 'three';
import type { Viewer } from './index';

/** Обёртка над src/ar-mode.ts: запуск/остановка WebXR AR-сессии поверх текущей сцены. */
export class ArModule {
  constructor(private readonly v: Viewer) {}

  /** Запускает AR-сессию WebXR (immersive-ar). Возвращает false, если не поддерживается. */
  async startAR(): Promise<boolean> {
    const s = this.v.state;
    if (s.arSession?.isActive()) return true;
    // AR-модуль грузим лениво: WebXR-код не нужен большинству пользователей и не тянет initial bundle
    let ArSession: typeof import('../ar-mode').ArSession;
    try {
      ({ ArSession } = await import('../ar-mode'));
    } catch {
      return false; //チャンク — покажем «AR не поддерживается» вместо тихого падения
    }
    const session = new ArSession(this.v.renderer, this.v.scene, this.v.camera, () => s.modelRoot, {
      // в AR не должно быть десктопного вида: прячем «пол», фон сцены и саму модель в исходной позе —
      // в AR показываем только размещённый клон; по выходу всё вернём
      onStart: () => {
        if (s.ground) s.ground.visible = false;
        this.v.scene.background = null;
        if (s.modelRoot) s.modelRoot.visible = false;
      },
      onPlaced: () => s.onArPlaced?.(),
      onEnd: () => {
        s.arSession = null;
        this.v.container.classList.remove('ar-active');
        s.onArStateChange?.(false);
        if (s.modelRoot) s.modelRoot.visible = true;
        this.v.core.setEnvironment(s.environment);
        this.v.requestRender();
      },
    });
    const ok = await session.start();
    if (!ok) return false;
    s.arSession = session;
    this.v.container.classList.add('ar-active');
    s.onArStateChange?.(true);
    return true;
  }

  stopAR(): void {
    this.v.state.arSession?.stop();
  }

  isArActive(): boolean {
    return this.v.state.arSession?.isActive() ?? false;
  }

  /** Увеличить/уменьшить модель в AR (кнопки +/-). */
  adjustScale(factor: number): void {
    this.v.state.arSession?.adjustScale(factor);
  }

  /** Замок редактирования в AR: блокирует перемещение/вращение/масштаб. */
  setLocked(v: boolean): void {
    this.v.state.arSession?.setLocked(v);
  }

  isLocked(): boolean {
    return this.v.state.arSession?.isLocked() ?? false;
  }

  /** Поворот модели в AR вокруг вертикальной оси (кольцо/twist). */
  rotateY(delta: number): void {
    this.v.state.arSession?.rotateY(delta);
  }

  /** Поворот модели в AR вокруг горизонтальной оси (кольцо). */
  rotateX(delta: number): void {
    this.v.state.arSession?.rotateX(delta);
  }

  /** Центр модели в CSS-пикселях канваса для позиционирования AR-колец. */
  placedScreenCenter(): { x: number; y: number } | null {
    return this.v.state.arSession?.getPlacedScreenCenter() ?? null;
  }

  private readonly raycaster = new THREE.Raycaster();

  /** Перетаскивание модели в AR пальцем: пересечение луча с плоскостью размещённой модели. */
  screenDragTo(clientX: number, clientY: number): void {
    const session = this.v.state.arSession;
    if (!session) return;
    const y = session.getPlacedY();
    if (y === null) return;
    const rect = this.v.renderer.domElement.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
    );
    this.raycaster.setFromCamera(ndc, this.v.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(plane, hit)) session.moveToWorld(hit);
  }
}
