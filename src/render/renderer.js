// Creates the renderer: the part of Three.js that draws the 3D scene onto the canvas.
// It uses WebGPU (the modern graphics system) when the browser has it, and falls back
// to WebGL 2 (the older one) when it does not. Add ?webgl=1 to the URL to force WebGL.
import * as THREE from 'three/webgpu';

/**
 * @param {HTMLCanvasElement} canvas
 * @param {import('../core/quality.js').Quality} quality
 * @param {{forceWebGL?: boolean}} [opts]
 */
export async function createRenderer(canvas, quality, { forceWebGL = false } = {}) {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL });
  await renderer.init();

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  /** @type {'webgpu'|'webgl'} */
  const backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl';

  /** Match the drawing size to the window. Returns the new size in CSS pixels. */
  function resize() {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio) * quality.renderScale;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    return { width, height };
  }

  return { renderer, backend, resize };
}
