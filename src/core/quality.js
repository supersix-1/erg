// Quality presets: how much visual work to do on this device. The numbers come from
// the "Performance budget" table in docs/SPEC.md. Task P1 adds the automatic benchmark;
// for now we guess from the kind of device, and ?quality=low|medium|high overrides it.

/**
 * @typedef {object} Quality
 * @property {'low'|'medium'|'high'} name
 * @property {number} particles          Size of the spray particle pool.
 * @property {number} deformationSize    Deformation patch resolution in pixels per side.
 * @property {number} shadowCascades     0 = no real-time shadows.
 * @property {'full'|'minimal'} post     'minimal' = tonemap + vignette only.
 * @property {number} renderScale        Fraction of native resolution to draw at.
 * @property {number} maxPixelRatio      Cap on the screen's device-pixel-ratio.
 * @property {boolean} slumping          Run the rut-wall crumbling pass.
 * @property {boolean} motionBlur
 */

/** @type {Record<string, Quality>} */
export const QUALITY_PRESETS = {
  low: {
    name: 'low',
    particles: 5000,
    deformationSize: 512,
    shadowCascades: 1,
    post: 'minimal',
    renderScale: 0.7,
    maxPixelRatio: 2,
    slumping: false,
    motionBlur: false,
  },
  medium: {
    name: 'medium',
    particles: 10000,
    deformationSize: 1024,
    shadowCascades: 2,
    post: 'full',
    renderScale: 0.85,
    maxPixelRatio: 2,
    slumping: true,
    motionBlur: false,
  },
  high: {
    name: 'high',
    particles: 20000,
    deformationSize: 1024,
    shadowCascades: 3,
    post: 'full',
    renderScale: 1,
    maxPixelRatio: 2,
    slumping: true,
    motionBlur: true,
  },
};

/**
 * Pick a preset. Pure function so it can be tested.
 * @param {{requested?: string|null, isPhone?: boolean}} info
 * @returns {Quality}
 */
export function pickQuality({ requested = null, isPhone = false } = {}) {
  if (requested && QUALITY_PRESETS[requested]) return { ...QUALITY_PRESETS[requested] };
  return { ...QUALITY_PRESETS[isPhone ? 'low' : 'high'] };
}

/** Rough "is this a phone or tablet" guess: the main pointer is a finger. */
export function detectIsPhone() {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}
