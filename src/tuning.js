// THE settings file. Every number that changes how the game feels or looks lives here.
//
// Eric: change a number, save, and the game reloads with the new value. Every number
// here also shows up as a slider in the debug panel (press the ` key in the game).
//
// Agents: each top-level section belongs to one system. Only edit your own section,
// and add new values here rather than hard-coding them in your module. Values may
// only be numbers, true/false, or '#rrggbb' colours (the debug panel needs that).
// Units are metres, seconds, kilograms and degrees unless a comment says otherwise.

export const tuning = {
  world: {
    seed: 1, // same seed = same desert every time
    gravity: 9.81,
  },

  // --- Sky, sun and haze (src/render) ---------------------------------------------
  sun: {
    elevationDeg: 12, // height of the sun above the horizon
    azimuthDeg: 315, // compass direction of the sun (0 = -Z "north", 90 = +X "east")
    color: '#ffc58a',
    intensity: 3.0,
    skyFillColor: '#8fa9d8', // soft blue light in the shadows
    groundBounceColor: '#c9a070',
    fillIntensity: 1.1,
  },
  sky: {
    zenithColor: '#2f5aa8',
    horizonColor: '#f0b987',
    glowColor: '#ffd9a0',
    glowSize: 18, // bigger = tighter glow around the sun
    glowStrength: 0.9,
    sunDiscSizeDeg: 1.6,
  },
  atmosphere: {
    hazeColor: '#e8b88a',
    hazeStart: 120, // metres from the camera where haze begins
    hazeEnd: 900, // metres where dunes are fully hidden by haze
  },
  render: {
    exposure: 1.0,
  },

  // --- Dunes (src/terrain) --------------------------------------------------------
  terrain: {
    duneHeight: 14, // typical metres from trough to crest (ridges vary around this)
    maxDuneHeight: 25, // metres: no dune is ever taller than this
    duneSpacing: 130, // typical metres between crests
    heightVariation: 0.6, // how different neighbouring dunes are in height (0 = identical, 1 = very different)
    ridgeLength: 420, // metres along a crest before its height changes to something new
    leeSlopeDeg: 31, // angle of the steep downwind face (sand slides above about 34, so this is capped at 33)
    leeCurve: 1.15, // 1 = perfectly straight steep face; higher = rounder at the bottom
    windwardCurve: 1.5, // 1 = straight gentle slope, higher = flatter at the bottom, steeper near the crest
    fieldScale: 2600, // metres across a dune field or a flat stretch
    flatLevel: 0.25, // higher = more of the desert is nearly flat
    flatFloor: 0.05, // how tall dunes still are in the flattest parts (0 = dead flat, 1 = no flat parts)
    fieldEdgeWidth: 0.3, // how softly a dune field fades into the flat sand around it (small = sharp edge, large = slow fade)
    startFieldRadius: 700, // metres around the start that are always full dunes
    startFadeDistance: 900, // metres over which that fades into the normal desert
    warpAmount: 105, // metres the crest lines wander sideways
    warpScale: 950, // metres over which a wander repeats
    wiggleAmount: 10, // metres of smaller wiggle in the crest lines
    wiggleScale: 300, // metres over which a wiggle repeats
    secondHeight: 0.7, // height of the second, lower set of dunes, as a share of the main ones
    secondSpacing: 1.6, // spacing of that second set, as a multiple of the main spacing
    secondLean: 0.22, // how much the second set's crest lines lean away from the main ones (0 = parallel)
    secondBigWarp: -0.7, // how the second set follows the main set's big crest-line wander (1 = the same, 0 = ignores it, negative = bends the opposite way)
    secondSmallWarp: 1.3, // the same for the small wiggle (1 = the same, more than 1 = wigglier than the main set)
    crossHeight: 3.5, // metres: small ridges at another angle on the gentle slopes
    crossSpacing: 75, // metres between those small ridges
    crossAngleDeg: 35, // how far those small ridges are turned from the main crests
    crossBend: 1.6, // how much those small ridges bend (0 = ruler-straight)
    crossRise: 0.35, // how far up a gentle slope (0 = trough, 1 = crest) the small ridges are fully grown
    crossFadeStart: 0.55, // how far up the slope they start to fade away again, so they never reach the crest
    crossFadeEnd: 0.9, // how far up the slope they have fully faded (keep it above the fade start)
  },
  // --- Sand surface look (src/terrain/sandMaterial.js) ----------------------------
  sand: {
    color: '#e2c49a',
  },

  // --- Vehicles (src/vehicle) -----------------------------------------------------
  // A vehicle is defined entirely by one entry here, so a second vehicle later
  // (the sand yacht) is a new entry, not a rewrite.
  vehicles: {
    skiff: {
      // Stand-in arcade values. Task V1 replaces these with the real physics settings.
      standIn: {
        topSpeed: 25, // m/s (about 90 km/h)
        acceleration: 9,
        braking: 16,
        drag: 0.35,
        turnRateDeg: 70, // degrees per second at full steering
        rideHeight: 0.9,
      },
      size: { width: 2.6, height: 1.1, length: 5.2 },
    },
  },

  // --- Controls (src/input) -------------------------------------------------------
  input: {
    keyboardRamp: 0.2, // seconds for a key press to reach full throttle/steer
    touchSteerPixels: 90, // how far (in screen pixels) to drag a thumb for full steering
    touchDeadZonePixels: 8, // thumb movement smaller than this is ignored
  },

  // --- Camera (src/camera) --------------------------------------------------------
  camera: {
    fov: 60,
    distance: 9, // metres behind the vehicle
    height: 3.6, // metres above the vehicle
    lookAhead: 4, // metres in front of the vehicle the camera looks at
    minClearance: 1.0, // camera never gets closer than this to the sand
  },
};
