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
    duneHeight: 14, // metres from trough to crest (placeholder dunes)
    duneSpacing: 130, // metres between crests (placeholder dunes)

    // The endless mesh (src/terrain/terrain.js and chunks.js, task T2). The sand is built from
    // square pieces around the vehicle; every piece has the same number of points, so far ones
    // are automatically coarser.
    splitFactor: 1.5, // a square splits into four when the vehicle is closer than this x its size (bigger = sharper far dunes, more triangles)
    minCell: 16, // metres: the smallest square, right under the vehicle (0.5 m between points)
    cellVerts: 33, // points along one side of every square
    viewDistance: 2000, // metres: squares farther than this are not drawn (the haze hides the edge)
    skirtDepth: 0.02, // how far each square's edge strip hangs down, as a fraction of the square's size
    buildBudgetMs: 3, // most milliseconds per frame spent building new squares (used when many are waiting)
    calmBuildMs: 1, // ...and when only a few are waiting, so the work is spread thinly instead of in bursts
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
