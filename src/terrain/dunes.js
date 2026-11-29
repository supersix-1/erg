// The shape of the dunes: give it a spot on the map (x, z) and it returns how high
// the sand is there. Pure maths with no randomness at run time, so the same seed
// always rebuilds exactly the same desert.
//
// The wind blows toward +X. Every dune therefore has a long, gentle slope facing the
// wind (the "windward" side, facing -X), a sharp crest, and a short steep face on the
// far side (the "lee" side, facing +X). Real sand piles up to a steepest stable angle
// of about 34 degrees (the "angle of repose") and then slides, so nothing here is
// ever steeper than that.
//
// The height is built in layers:
//   1. a very slow "field" mask: big dune fields with nearly flat sand between them;
//   2. the main dune ridges: a lopsided sawtooth along X, bent by "domain warping"
//      (sliding every spot sideways by a smooth random amount) so the crest lines
//      wander and curve instead of running dead straight. A second, lower set of
//      ridges is warped differently and leans a little, so crest lines drift across
//      each other and merge and fork like real ones;
//   3. a smaller set of gentle ridges at another angle, riding on the windward slopes;
//   4. nothing finer: ripples are surface shading, not shape (task R1).
//
// This runs hundreds of thousands of times while terrain builds, so it allocates
// nothing and does only three smooth-noise lookups plus about ten cheap hashes.
import { DEG2RAD } from '../core/math.js';
import { hash2 } from '../core/rng.js';

// Steepest angle allowed for the lee face, whatever the tuning slider says. Dry sand
// slides at about 34 degrees; this leaves about a degree of room for the small slope
// the warping adds on top.
const MAX_LEE_DEG = 33;
// Smallest and largest share of a dune's width the steep face may take. These are
// safety limits (they stop a face from becoming a needle or taking over the whole
// dune), not looks, so they are not sliders.
const MIN_LEE_SHARE = 0.06;
const MAX_LEE_SHARE = 0.45;
// Where on the windward slope (0 = trough, 1 = crest) the small cross ridges are
// fully grown, and where they have faded away again. Fixed (not sliders): they only
// exist so the cross ridges join up with the neighbouring dunes without a seam.
const CROSS_RISE = 0.35;
const CROSS_FADE_START = 0.55;
const CROSS_FADE_END = 0.9;
// The second ridge set is warped by these shares of the big and the small warp used
// for the first. Different shares (one even reversed) make its crest lines curve
// differently, so they cross the first set's lines instead of running beside them.
const SECOND_BIG_WARP = -0.7;
const SECOND_SMALL_WARP = 1.3;

// A different number mixed into the seed for each layer so the layers never line up.
const SALT_FIELD = 0x2f1b3a5d;
const SALT_WARP = 0x5bd1e995;
const SALT_WIGGLE = 0x1b873593;
const SALT_RIDGE_A = 0x68e31da4;
const SALT_RIDGE_B = 0x1f83d9ab;
const SALT_CROSS = 0x3c6ef372;
const SALT_PHASE_A = 0x7f4a7c15;
const SALT_PHASE_B = 0x510e527f;

// Scratch spots for extra results, so no result objects are allocated. Each one is
// always written immediately before it is read, so the function stays pure.
let noiseDx = 0; // slope of the last valueNoise() along X ...
let noiseDz = 0; // ... and along Z
let ridgeWindward = 0; // 1 on the gentle slope of the last ridgeLayer() spot, 0 on its steep face, 0 at its crest

/** The larger of v and floor. Keeps lengths from reaching zero. */
function atLeast(v, floor) {
  return v > floor ? v : floor;
}

/**
 * Smooth "value noise": random numbers 0..1 at whole-number grid corners, blended
 * smoothly in between. Also leaves the slope of the noise in noiseDx / noiseDz.
 * @param {number} x
 * @param {number} z
 * @param {number} salt
 * @returns {number} 0..1
 */
function valueNoise(x, z, salt) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const a = hash2(ix, iz, salt);
  const b = hash2(ix + 1, iz, salt);
  const c = hash2(ix, iz + 1, salt);
  const d = hash2(ix + 1, iz + 1, salt);
  // Quintic blend curve: flat at both ends, so no creases show along the grid lines.
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const dux = 30 * fx * fx * (1 - fx) * (1 - fx);
  const duz = 30 * fz * fz * (1 - fz) * (1 - fz);
  const k1 = b - a;
  const k2 = c - a;
  const k3 = a - b - c + d;
  noiseDx = (k1 + k3 * uz) * dux;
  noiseDz = (k2 + k3 * ux) * duz;
  return a + k1 * ux + k2 * uz + k3 * ux * uz;
}

/**
 * One set of parallel, lopsided dune ridges.
 * @param {number} u  How many dunes along X we are (whole part = which ridge, fraction = where across it).
 * @param {number} z
 * @param {number} gx  How fast u changes along X, in dune widths per layerSpacing metres (1 = unwarped).
 * @param {number} gz  Same along Z.
 * @param {number} layerSpacing  Metres between crests when unwarped.
 * @param {number} sd  Seed mixed with this layer's own number.
 * @param {number} fullHeight  Typical height of a ridge in this set, before it is varied.
 * @param {number} tanLee  Tangent of the steep face's angle.
 * @param {typeof import('../tuning.js').tuning.terrain} t
 * @returns {number} Height in metres (0 in the troughs). Leaves ridgeWindward set.
 */
function ridgeLayer(u, z, gx, gz, layerSpacing, sd, fullHeight, tanLee, t) {
  const ridge = Math.floor(u);
  const p = u - ridge;

  // The warp squeezes or stretches the dunes. g is how many "dune widths" we cross per
  // layerSpacing of real distance (1 = unwarped). Dunes that get stretched grow taller,
  // like real ones, and the steep face is resized so its slope stays the same.
  const g = Math.sqrt(gx * gx + gz * gz);
  // Steep face = a gentle curve (height ~ (1 - q)^leeCurve across the face) that stays
  // near-straight down the face and only rounds off at the toe; steepest at the crest.
  // Below 1 the toe would turn into a cliff, so it is held at 1 or more.
  const leeCurve = atLeast(t.leeCurve, 1);
  const stretch = Math.sqrt(1 / (g < 0.55 ? 0.55 : g));

  // Each ridge gets its own height, which also drifts slowly along its length.
  const along = z / atLeast(t.ridgeLength, 1);
  const zi = Math.floor(along);
  const zf = along - zi;
  const zs = zf * zf * (3 - 2 * zf);
  const ra = hash2(ridge, zi, sd);
  const rb = hash2(ridge, zi + 1, sd);
  const variation = t.heightVariation < 0 ? 0 : t.heightVariation > 1 ? 1 : t.heightVariation;
  const ridgeFactor = 1 + variation * (2 * (ra + (rb - ra) * zs) - 1);

  let height = fullHeight * ridgeFactor * stretch;
  if (height > t.maxDuneHeight) height = t.maxDuneHeight;

  // Width of the steep face, as a share of one dune. It is chosen so the face's slope
  // is the lee angle. A very small dune would get a needle-thin face, so it is left
  // wider (and therefore gentler); one too tall for its width is cut down.
  let leeShare = (leeCurve * height * g) / (layerSpacing * tanLee);
  if (leeShare > MAX_LEE_SHARE) {
    leeShare = MAX_LEE_SHARE;
    height = (MAX_LEE_SHARE * layerSpacing * tanLee) / (leeCurve * g);
  } else if (leeShare < MIN_LEE_SHARE) {
    leeShare = MIN_LEE_SHARE;
  }

  // Lopsided profile: slow rise to a sharp crest, then the steep face.
  const crestAt = 1 - leeShare;
  if (p >= crestAt) {
    ridgeWindward = 0;
    return height * Math.pow(1 - (p - crestAt) / leeShare, leeCurve);
  }
  const s = p / crestAt;

  // Gentle slope. Tell the caller how gentle this spot is: cross ridges are only
  // allowed to grow here. They fade to nothing at the trough (so they join up with the
  // steep face's toe on the next dune) and well before the crest.
  const rise = s >= CROSS_RISE ? 1 : (s / CROSS_RISE) * (s / CROSS_RISE) * (3 - 2 * (s / CROSS_RISE));
  const fadeOut = (s - CROSS_FADE_START) / (CROSS_FADE_END - CROSS_FADE_START);
  ridgeWindward = rise * (fadeOut <= 0 ? 1 : fadeOut >= 1 ? 0 : 1 - fadeOut * fadeOut * (3 - 2 * fadeOut));
  return height * Math.pow(s, t.windwardCurve);
}

/**
 * @param {number} x  World metres. The wind blows toward +X, so crests run roughly along Z.
 * @param {number} z  World metres.
 * @param {number} seed
 * @param {typeof import('../tuning.js').tuning.terrain} t  tuning.terrain (read live)
 * @returns {number} Height in metres.
 */
export function duneHeight(x, z, seed, t) {
  const sd = (seed * 7919) | 0;
  // A slider dragged all the way to 0 must not divide by zero and turn the desert to NaN.
  const spacing = atLeast(t.duneSpacing, 1);
  const tanLee = Math.tan(Math.min(t.leeSlopeDeg, MAX_LEE_DEG) * DEG2RAD);

  // --- 1. Field mask: 1 inside a dune field, down to flatFloor in the flat stretches.
  const fieldK = 1 / atLeast(t.fieldScale, 1);
  const fieldNoise = valueNoise(x * fieldK, z * fieldK, sd ^ SALT_FIELD);
  let m = (fieldNoise - t.flatLevel) / 0.3;
  m = m < 0 ? 0 : m > 1 ? 1 : m * m * (3 - 2 * m);
  // The spot where the game starts is always inside a dune field, so the first thing
  // you see is dunes. The boost fades out smoothly over the next stretch of desert.
  const fromStart = Math.sqrt(x * x + z * z);
  let boost = (fromStart - t.startFieldRadius) / atLeast(t.startFadeDistance, 1);
  boost = boost <= 0 ? 1 : boost >= 1 ? 0 : 1 - boost * boost * (3 - 2 * boost);
  if (boost > m) m = boost;
  const field = t.flatFloor + (1 - t.flatFloor) * m;

  // --- 2. Warp. Two smooth random sideways shifts (a big slow one and a smaller faster
  // one), each with the rate at which it changes along X and Z (needed to keep slopes right).
  const bigK = 1 / atLeast(t.warpScale, 1);
  const bigNoise = valueNoise(x * bigK, z * bigK, sd ^ SALT_WARP);
  const bigGain = 2 * t.warpAmount;
  const bigShift = (bigNoise - 0.5) * bigGain;
  const bigDx = noiseDx * bigGain * bigK;
  const bigDz = noiseDz * bigGain * bigK;
  const smallK = 1 / atLeast(t.wiggleScale, 1);
  const smallNoise = valueNoise(x * smallK, z * smallK, sd ^ SALT_WIGGLE);
  const smallGain = 2 * t.wiggleAmount;
  const smallShift = (smallNoise - 0.5) * smallGain;
  const smallDx = noiseDx * smallGain * smallK;
  const smallDz = noiseDz * smallGain * smallK;

  // Main ridges.
  const shiftA = bigShift + smallShift;
  const uA = (x + shiftA) / spacing + hash2(0, 0, sd ^ SALT_PHASE_A);
  const heightA = ridgeLayer(
    uA,
    z,
    1 + bigDx + smallDx,
    bigDz + smallDz,
    spacing,
    sd ^ SALT_RIDGE_A,
    field * t.duneHeight,
    tanLee,
    t,
  );
  const windwardA = ridgeWindward;

  // Second, lower set: warped differently and leaning, so its crest lines cross the first
  // set's at a shallow angle. Where the two meet the higher one wins, which makes
  // crests merge and split.
  const spacingB = spacing * atLeast(t.secondSpacing, 0.2);
  const shiftB = SECOND_BIG_WARP * bigShift + SECOND_SMALL_WARP * smallShift + t.secondLean * z;
  const uB = (x + shiftB) / spacingB + hash2(0, 0, sd ^ SALT_PHASE_B);
  const heightB = ridgeLayer(
    uB,
    z,
    1 + SECOND_BIG_WARP * bigDx + SECOND_SMALL_WARP * smallDx,
    SECOND_BIG_WARP * bigDz + SECOND_SMALL_WARP * smallDz + t.secondLean,
    spacingB,
    sd ^ SALT_RIDGE_B,
    field * t.duneHeight * t.secondHeight,
    tanLee,
    t,
  );
  const windwardB = ridgeWindward;
  let result = heightA > heightB ? heightA : heightB;

  // --- 3. Cross ridges at another angle: gentle, and only where both ridge sets are on
  // a gentle slope, so they never steepen a steep face.
  const weight = windwardA < windwardB ? windwardA : windwardB;
  if (weight > 0) {
    const angle = t.crossAngleDeg * DEG2RAD;
    const v =
      ((x + shiftA) * Math.cos(angle) + z * Math.sin(angle)) / atLeast(t.crossSpacing, 1) +
      (bigNoise - 0.5) * t.crossBend +
      hash2(1, 1, sd ^ SALT_PHASE_A) * 7;
    const crossRidge = Math.floor(v);
    const q = v - crossRidge;
    const tri = 1 - Math.abs(2 * q - 1);
    const crossAmp = t.crossHeight * (0.5 + hash2(crossRidge, 0, sd ^ SALT_CROSS));
    result += crossAmp * tri * tri * (3 - 2 * tri) * weight * Math.sqrt(field);
  }

  return result;
}
