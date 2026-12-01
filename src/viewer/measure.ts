import * as THREE from 'three';
import type { Measurement } from './types';
import type { Viewer } from './index';

/** Режим «рулетки»: клики по модели ставят точки, каждые 2 точки дают замер (1 ед. сцены = 1 м). */
export class MeasureModule {
  constructor(private readonly v: Viewer) {}

  setMeasureMode(on: boolean): void {
    const s = this.v.state;
    s.measureMode = on;
    if (!on) s.measurePoints.length = 0;
    this.v.renderer.domElement.style.cursor = on ? 'crosshair' : '';
    // в режиме замеров метки не должны перехватывать клики по модели
    this.v.container.classList.toggle('measure-mode', on);
    this.v.requestRender();
  }

  isMeasureMode(): boolean {
    return this.v.state.measureMode;
  }

  getMeasurements(): { distanceMm: number }[] {
    return this.v.state.measurements.map((m) => ({ distanceMm: m.a.distanceTo(m.b) * 1000 }));
  }

  clearMeasurements(): void {
    const s = this.v.state;
    for (const m of s.measurements) {
      this.v.scene.remove(m.line);
      m.line.geometry.dispose();
      (m.line.material as THREE.Material).dispose();
      m.label.remove();
    }
    s.measurements.length = 0;
    s.measurePoints.length = 0;
    this.v.requestRender();
  }

  handleMeasureClick(event: MouseEvent): void {
    const s = this.v.state;
    this.v.parts.updatePointer(event);
    s.raycaster.setFromCamera(s.pointer, this.v.camera);
    const hits = s.modelRoot
      ? s.raycaster
          .intersectObjects(s.modelRoot.children, true)
          .filter((h) => (h.object as THREE.Mesh).isMesh)
      : [];
    if (hits.length === 0) return;
    s.measurePoints.push(hits[0].point.clone());
    if (s.measurePoints.length >= 2) {
      const [a, b] = s.measurePoints.splice(0, 2);
      this.addMeasurement(a, b);
    }
    this.v.requestRender();
  }

  private addMeasurement(a: THREE.Vector3, b: THREE.Vector3): void {
    const s = this.v.state;
    const geometry = new THREE.BufferGeometry().setFromPoints([a, b]);
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x9db4cc }));
    this.v.scene.add(line);
    const label = document.createElement('div');
    label.className = 'measure-label';
    label.dataset.testid = 'measure-label';
    label.textContent = `${(a.distanceTo(b) * 1000).toFixed(0)} мм`;
    label.title = 'Нажмите, чтобы удалить замер';
    const measurement: Measurement = { a, b, line, label };
    label.addEventListener('click', (event) => {
      event.stopPropagation();
      this.removeMeasurement(measurement);
    });
    this.v.container.appendChild(label);
    s.measurements.push(measurement);
    this.v.requestRender();
  }

  private removeMeasurement(m: Measurement): void {
    const s = this.v.state;
    const i = s.measurements.indexOf(m);
    if (i >= 0) s.measurements.splice(i, 1);
    this.v.scene.remove(m.line);
    m.line.geometry.dispose();
    (m.line.material as THREE.Material).dispose();
    m.label.remove();
    this.v.requestRender();
  }

  updateMeasurementLabels(): void {
    const s = this.v.state;
    const rect = this.v.renderer.domElement.getBoundingClientRect();
    const mid = new THREE.Vector3();
    for (const m of s.measurements) {
      mid.addVectors(m.a, m.b).multiplyScalar(0.5).project(this.v.camera);
      const inFront = mid.z < 1;
      m.label.classList.toggle('hotspot-hidden', !inFront);
      if (!inFront) continue;
      const x = ((mid.x + 1) / 2) * rect.width;
      const y = ((1 - mid.y) / 2) * rect.height;
      m.label.style.transform = `translate(-50%, -120%) translate(${x}px, ${y}px)`;
    }
  }
}
