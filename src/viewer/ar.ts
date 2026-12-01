import { ArSession } from '../ar-mode';
import type { Viewer } from './index';

/** Обёртка над src/ar-mode.ts: запуск/остановка WebXR AR-сессии поверх текущей сцены. */
export class ArModule {
  constructor(private readonly v: Viewer) {}

  /** Запускает AR-сессию WebXR (immersive-ar). Возвращает false, если не поддерживается. */
  async startAR(): Promise<boolean> {
    const s = this.v.state;
    if (s.arSession?.isActive()) return true;
    const session = new ArSession(this.v.renderer, this.v.scene, this.v.camera, () => s.modelRoot, {
      onEnd: () => {
        s.arSession = null;
        this.v.container.classList.remove('ar-active');
        s.onArStateChange?.(false);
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
}
