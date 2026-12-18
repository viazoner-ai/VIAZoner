// Заглушка WebGLRenderer для headless-тестов: реальный three, но без GPU.
// Импортируем сборку three напрямую, чтобы не попасть под alias 'three' → этот файл.
export * from '../node_modules/three/build/three.module.js';

export class WebGLRenderer {
  constructor() {
    this.domElement = document.createElement('canvas');
    this.shadowMap = { enabled: false, type: 0 };
    this.toneMapping = 0;
    this.toneMappingExposure = 1;
    this.info = { render: { calls: 0, triangles: 0 } };
    this.calls = 0;
  }
  setPixelRatio() {}
  setSize(w, h) { this.domElement.width = w; this.domElement.height = h; }
  render(scene, camera) {
    this.calls++;
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
  }
  dispose() {}
}
