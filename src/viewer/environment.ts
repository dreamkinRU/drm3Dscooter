import * as THREE from 'three';
import type { Viewer } from './index';

/**
 * Простое окружение «комната»: пол + стены, чтобы модель стояла на полу, а не висела в пустоте.
 * Вкл/выкл через setVisible; fitToModel подгоняет пол под нижнюю границу модели (bbox.min.y).
 */
export class EnvironmentModule {
  readonly group = new THREE.Group();

  constructor(private readonly v: Viewer) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x171c25, roughness: 0.95, metalness: 0 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 1, metalness: 0 });

    // пол (круг) — в локальной плоскости y=0, группа потом сдвигается под модель
    const floor = new THREE.Mesh(new THREE.CircleGeometry(7, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.name = 'env-floor';
    this.group.add(floor);

    // «коврик» под моделью
    const rug = new THREE.Mesh(
      new THREE.CircleGeometry(1.6, 48),
      new THREE.MeshStandardMaterial({ color: 0x1d232e, roughness: 1 }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = 0.001;
    rug.name = 'env-rug';
    this.group.add(rug);

    // стены: задняя + боковые (комната-уголок)
    const wallGeo = new THREE.PlaneGeometry(14, 5);
    const back = new THREE.Mesh(wallGeo, wallMat);
    back.position.set(0, 2.5, -4);
    back.name = 'env-wall-back';
    this.group.add(back);
    const left = new THREE.Mesh(wallGeo, wallMat);
    left.position.set(-4, 2.5, 0);
    left.rotation.y = Math.PI / 2;
    left.name = 'env-wall-left';
    this.group.add(left);
    const right = new THREE.Mesh(wallGeo, wallMat);
    right.position.set(4, 2.5, 0);
    right.rotation.y = -Math.PI / 2;
    right.name = 'env-wall-right';
    this.group.add(right);

    this.group.name = 'environment';
    this.group.visible = true;
    v.scene.add(this.group);
  }

  setVisible(on: boolean): void {
    this.group.visible = on;
    this.v.scene.background = on ? new THREE.Color(0x0d1117) : null;
    this.v.requestRender();
  }

  isVisible(): boolean {
    return this.group.visible;
  }

  /** Пол под нижнюю границу модели: модель стоит на полу, а не висит. */
  fitToModel(root: THREE.Object3D): void {
    const bbox = new THREE.Box3().setFromObject(root);
    if (bbox.isEmpty()) return;
    this.group.position.y = bbox.min.y;
    this.v.requestRender();
  }
}
