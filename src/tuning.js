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
    hazeColor: '#e8b88a', // the sky's horizon uses this too, so the join is invisible
    hazeStart: 120, // metres from the camera where haze begins
    hazeEnd: 900, // metres where dunes are fully hidden by haze (no matter how high they are)
    hazeSolidStart: 650, // metres where haze starts turning fully solid, so the far edge of the world can never show
    hazeDensity: 0.0025, // how thick the haze is near the ground (bigger = dunes fade sooner)
    hazeHeightFalloff: 0.03, // how fast haze thins going up (per metre; bigger = thinner on high crests)
    hazeBaseHeight: 0, // height in metres at which haze is at its full thickness
    hazeSunTint: 1, // glow added to haze toward the sun (1 = exactly like the sky; 0 = none)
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
    color: '#e2c49a', // middle colour, between trough and crest
    crestColor: '#f0dcb8', // paler on the high crests
    troughColor: '#cf9d6c', // warmer and darker in the low troughs
    troughHeight: -4, // height in metres where sand is fully "trough" coloured
    crestHeight: 14, // height in metres where sand is fully "crest" coloured
    steepColor: '#b9805a', // colour that steep faces lean toward
    steepAmount: 0.25, // how strongly steep faces lean toward steepColor (0 = not at all)
    steepStartDeg: 10, // slope angle where that starts
    steepEndDeg: 35, // slope angle where it is at full strength
  },

  // --- Vehicles (src/vehicle) -----------------------------------------------------
  // A vehicle is defined entirely by one entry here, so a second vehicle later
  // (the sand yacht) is a new entry, not a rewrite.
  vehicles: {
    skiff: {
      // Hull box. The model's origin and the body's position are the middle of this box.
      // Hull-local axes: +X right, +Y up, -Z forward (so +Z is the back).
      size: { width: 2.6, height: 1.1, length: 5.2 },

      // How the placeholder model looks and moves (src/vehicle/skiffVisual.js, task V2). Only the
      // picture changes: none of these touch the driving. Wheels and skis follow the hidden
      // spring contacts below, so they always sit on the sand the physics sees.
      visual: {
        // Road wheels (4 per tread).
        wheelRadius: 0.4, // metres
        wheelWidth: 0.44,
        wheelSmoothing: 30, // per second: how tightly a wheel follows its spring (bigger = snappier, smaller = smoother but laggier)
        postWidth: 0.14, // the post joining each wheel to the tread block
        // The flat block over each tread, which the wheels hang from and rise into.
        treadBlockWidth: 0.5,
        treadBlockHeight: 0.7,
        treadBlockY: 0, // height of the block's middle above the hull centre
        treadBlockMargin: 0.1, // metres the block sticks out past the first and last wheel
        // Hull slab, cab and cargo box (shares of the hull box in 'size').
        hullShare: 0.62, // how much of the hull's height the slab takes (the cab and cargo box fill the rest)
        cabLength: 0.3, // share of the hull length
        cabZ: -0.22, // where the cab's middle is, as a share of the hull length (negative = toward the front)
        cargoLength: 0.25,
        cargoZ: 0.25,
        // Skis and their arms.
        skiWidth: 0.45,
        skiLength: 1.6,
        skiThickness: 0.08,
        skiMaxPitchDeg: 35, // a ski never tilts further than this
        skiSmoothing: 30, // per second, like wheelSmoothing
        skiArmThickness: 0.14,
        skiArmInset: 0.7, // where the arm joins the hull: this share of the ski's sideways distance...
        skiArmBack: 1.0, // ...this many metres back from the nose...
        skiArmHeight: 0.2, // ...and this many metres above the belly
      },

      // Weight and balance. The centre of mass is measured from the hull centre: low,
      // and a little toward the back so the skiff lands tail-first and stays planted.
      mass: 3000, // kg
      comY: -0.45, // metres; negative = below the hull centre
      comZ: 0.3, // metres; positive = toward the back
      // How hard it is to start the hull spinning (kg m^2). Bigger = lazier, steadier.
      inertiaPitch: 9000, // nose up/down
      inertiaYaw: 10000, // turning left/right
      inertiaRoll: 3500, // leaning side to side

      // Stiff safety springs at the hull's 8 corners so it can never sink into the sand
      // (they also let it rest and slide on its belly or roof after a flip).
      hull: {
        stiffness: 100000, // N per metre of sinking
        damping: 6000, // N s/m
        maxForce: 80000, // N per corner
        grip: 0.5, // sliding friction of the hull on sand
        gripStiffness: 12000, // how firmly the hull friction holds (higher = sticks instead of creeping)
      },

      // The two rear tread units. Each is a row of hidden spring contacts. They carry
      // most of the weight and all of the drive.
      tread: {
        x: 1.3, // metres each side of the centre line
        frontZ: -0.2, // first contact (front of the tread), hull-local Z
        rearZ: 2.4, // last contact (back of the tread)
        count: 6, // contacts per tread (more than the 4 visible wheels)
        // Spring and damper, per contact.
        travel: 0.8, // metres from fully extended to fully squeezed
        stiffness: 8000, // N per metre of compression
        compressionDamping: 800, // N s/m while squeezing
        reboundDamping: 1500, // N s/m while springing back out (more than squeezing, so it settles instead of bouncing)
        // Landings (task V3). The damper gets extra strength the faster the spring is squeezed, so ordinary
        // bumps stay smooth but a big drop is caught: damping force = (damping + dampingQuad x speed) x speed.
        dampingQuad: 200, // N s^2/m^2, for squeezing and springing back alike
        // Bump stop: in the last part of the travel the spring stiffens smoothly and the damper strengthens,
        // so a landing is caught firmly instead of bottoming out, and its energy is soaked up, not thrown back.
        bumpStart: 0.8, // fraction of the travel where the bump stop begins (0.8 = the last 20%)
        bumpForce: 20000, // N the bump stop adds to the spring at full travel
        bumpDamping: 10, // times more damping at full travel (10 = eleven times the usual)
        maxForce: 30000, // N: no single contact can push harder than this
        // Grip, per contact. A contact can never push sideways or lengthwise harder
        // than (how hard it presses into the sand) x (these friction numbers).
        muLong: 1.3, // lengthwise: strong, so the tread can really drive
        muSide: 0.9, // sideways: medium, so the tail can slide out
        gripStiffness: 8000, // how quickly grip builds up as slip grows (higher = holds firmer, but too high jitters)
        speedSoftening: 3, // m/s: grip builds up more gently at speed (lower = softer, smoother steering at speed)
        // Engine and brakes, per tread.
        driveForce: 9500, // N of push at a standstill
        topSpeed: 28.5, // m/s: the engine has no push left at this track speed
        reverseTopSpeed: 8, // m/s backwards
        reverseFactor: 0.5, // reverse pushes this fraction as hard
        brakeForce: 10000, // N of braking
        idleBrakeForce: 5000, // N of gentle holding brake when no pedal is pressed (stops it creeping down slopes)
        idleBrakeSpeed: 2, // m/s: the holding brake fades out by this speed
        parkSpeed: 0.3, // m/s: with no pedal pressed and slower than this, the treads lock (parked)
        trackMass: 400, // kg: weight of the spinning track and drivetrain (it makes the skiff feel a bit heavier when accelerating)
        rollingResistance: 0.06, // fraction of the load lost to rolling through sand
        // Tank-style steering: at low speed the outer tread pushes harder and the
        // inner one less, by this fraction, fading out by 'differentialFadeSpeed'.
        turnDifferential: 0.45,
        differentialFadeSpeed: 8, // m/s
      },

      // The two front skis. They carry little weight, barely resist going forward,
      // and refuse to slide sideways along the way they point: that is what steers.
      ski: {
        x: 1.1,
        frontZ: -2.9,
        rearZ: -2.3,
        count: 2, // contacts per ski
        travel: 0.9,
        stiffness: 4700,
        compressionDamping: 400,
        reboundDamping: 900,
        // Landing damping and bump stop, as for the treads. A landing is shared out between skis and treads, and
        // too little here lets the nose dive, so the ski damper is nearly as strong as the tread's.
        dampingQuad: 190,
        bumpStart: 0.8,
        bumpForce: 6000,
        bumpDamping: 10,
        maxForce: 20000,
        muLong: 0.06, // very low: skis glide
        muSide: 1.0, // sideways: skis bite hard (a little harder than the treads, so the nose lets go before the tail does)
        gripStiffness: 3000,
        speedSoftening: 3,
        maxSteerDeg: 30, // ski angle at full steering when going slowly
        // At speed, full steering is limited: the ski angle never goes past the one that would give
        // this much sideways acceleration (m/s^2) if the skis did not slip. They do slip, so the real
        // sideways acceleration is a fraction of it. Higher = sharper turns at speed; too high and a
        // full-lock turn at speed spins out.
        maxLateralAccel: 16,
      },

      // Driving helpers (src/vehicle/assists.js, task V4): small invisible nudges. Each has an
      // on/off number (1 = on, 0 = off) and its strengths.
      assists: {
        // In the air, steering leans the skiff and throttle/brake tip its nose, so you can line up a landing.
        airControl: 1,
        airRollTorque: 2500, // N m of lean at full steering (about 20 degrees of lean after holding it for one second)
        airPitchTorque: 4500, // N m of nose tipping at full throttle (nose down) or brake (nose up): about 14 degrees after one second
        airControlRamp: 0.1, // seconds in the air before it is at full strength (so tiny hops over bumps do not wobble)
        airRollLimitDeg: 40, // air control never leans the skiff further than this (holding a key through a long jump will not roll it over)
        airPitchLimitDeg: 40, // ...or tips the nose further than this
        airLimitSoftDeg: 15, // degrees before a limit where the push fades out and a brake builds up
        airLimitBrake: 3, // that brake, as a multiple of the push: it stops a skiff that is still turning toward a limit
        // A gentle push back toward upright once the skiff is leaned well past any normal turn.
        antiFlip: 1,
        antiFlipStartDeg: 60, // lean angle where it starts (a hard turn leans about 15 to 25)
        antiFlipRampDeg: 30, // degrees further over where it is at full strength
        antiFlipTorque: 12000, // N m at full strength
        // R stands the skiff upright and at rest, this far up, facing the way it was heading.
        flipReset: 1,
        flipResetLift: 1, // metres
        // The sand resists more the harder the treads press into it, so climbing a soft face is work.
        sandDrag: 1,
        sandDragStrength: 0.03, // extra resistance as a fraction of the load on the treads (0.03 = 3%)
        sandDragFadeSpeed: 1.5, // m/s: slower than this the drag fades out, so a parked skiff stays put
        sandDragMaxLoad: 2, // the load counted never exceeds this many times the skiff's weight (hard landings are not extra sticky)
        // Slightly more sideways grip when heading down a slope: descents feel fast but controllable.
        downhillBoost: 1,
        downhillGrip: 0.2, // extra sideways grip at full effect (0.2 = 20% more)
        downhillFullDeg: 20, // slope where that is reached
        downhillSpeed: 6, // m/s: it fades in with speed, so nothing changes at a crawl
      },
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
    // The chase camera has a "resting" view (these four) and a "flat out" view (the far* values).
    // It slides smoothly from one to the other as your speed goes from 0 to speedFull.
    fov: 60, // field of view in degrees at rest (bigger = wider picture)
    distance: 9, // metres behind the vehicle at rest
    height: 3.6, // metres above the vehicle at rest
    lookAhead: 4, // metres in front of the vehicle the camera looks at, at rest
    minClearance: 1.0, // camera never gets closer than this to the sand
    // Pulling back with speed (task C2).
    speedFull: 28, // m/s at which the camera is fully pulled back
    speedRate: 2, // how quickly the view follows your speed (bigger = quicker)
    farFov: 74, // field of view at speedFull
    farDistance: 14, // metres behind the vehicle at speedFull
    farHeight: 4.8, // metres above the vehicle at speedFull
    farLookAhead: 9, // metres ahead the camera looks at speedFull
    // Swinging round in turns and slides.
    headingRate: 3.5, // how quickly the camera swings behind you (smaller = more lag, more side-on view)
    movementBlend: 0.7, // 0 = stay behind where the nose points, 1 = stay behind where you are travelling (0..1)
    movementMinSpeed: 3, // m/s: slower than this the camera ignores the travel direction
    movementFullSpeed: 9, // m/s: faster than this the travel direction counts fully
    reverseSpeed: 1, // m/s backwards before the camera treats you as reversing (so it does not swing round)
    // Height follow and jumps.
    verticalRate: 5, // how quickly the camera follows the vehicle up and down on the ground
    airVerticalRate: 0.9, // the same while airborne: low, so the camera holds its height and jumps look big
    airDelay: 0.05, // seconds in the air before the camera starts holding its height
    airBlendRate: 6, // how quickly the camera switches between ground and air following
    airMaxLag: 3, // metres the vehicle may rise above or fall below the camera's aim, so it stays in frame
    // Keeping dunes out of the way.
    sightHeight: 0.5, // metres above the vehicle centre that the camera tries to see
    lineClearance: 0.3, // metres the line from camera to vehicle keeps above the sand
    liftRelease: 2.5, // how quickly the camera sinks back after being raised over a crest

    // Landing shake and the speed rumble (task C3). "Trauma" is a 0..1 number that jumps up on a
    // hard landing and drains away. The shake grows with trauma squared, so small bumps are subtle
    // and big ones thump. The player can switch shake off in settings.
    shakeMaxOffset: 0.35, // metres: the most the picture can slide sideways or up and down (at full trauma)
    shakeMaxTiltDeg: 2.5, // degrees: the most the picture can tilt (at full trauma)
    shakeFrequency: 7, // how fast the shake wobbles (bigger = a faster, more jittery shudder)
    shakeDecay: 1.4, // trauma drained per second (bigger = a shorter shake)
    shakeLandingMinSpeed: 3, // m/s: touching down slower than this adds no shake
    shakeLandingFullSpeed: 12, // m/s: touching down this fast (or faster) gives the biggest shake
    shakeLandingTrauma: 1, // trauma added by a landing at shakeLandingFullSpeed (0..1)
    rumbleOffset: 0.03, // metres of constant tremble at rumbleSpeed (0 = no rumble)
    rumbleTiltDeg: 0.2, // degrees of constant tilt wobble at rumbleSpeed
    rumbleSpeed: 28, // m/s at which the rumble is at full strength (it grows smoothly from standstill)
    rumbleFrequency: 23, // how fast the rumble trembles (per second)

    // Cinematic view (task C3): low, just outside the right tread, looking forward along the vehicle.
    cineSide: 3.0, // metres to the right of the vehicle's centre line
    cineBack: 1.5, // metres behind the vehicle's centre
    cineDrop: 0.45, // metres below the vehicle's centre (about 0.45 m above the sand)
    cineMinClearance: 0.45, // the view never gets closer to the sand than this
    cineLookAhead: 8, // metres in front of the vehicle that the view aims at
    cineLookIn: 3.8, // how far the aim point is moved across, toward the vehicle (0 = look straight along it)
    cineLookHeight: 0.15, // metres above the vehicle's centre that it aims at
    cineFov: 72, // field of view in degrees at rest
    cineFarFov: 88, // field of view at speedFull (a wide lens at speed makes the sand streak past)
    cineHeadingRate: 4, // how quickly the view swings round with the vehicle (smaller = more lag)
    cineVerticalRate: 8, // how quickly the view follows the vehicle up and down

    // Orbit view (task C3): circle the vehicle by dragging, zoom with the wheel or a pinch.
    orbitFov: 50, // field of view in degrees (a calmer lens than the chase view, good for screenshots)
    orbitStartDistance: 10, // metres from the vehicle when you switch to this view
    orbitStartPitchDeg: 15, // how high it starts, in degrees above the level of the vehicle
    orbitStartAzimuthDeg: 35, // how far round to the vehicle's right it starts (0 = straight behind, 90 = beside it)
    orbitMinDistance: 4.5, // metres: closest you can zoom (the vehicle is 5 m long, so this keeps the lens outside it)
    orbitMaxDistance: 80, // metres: farthest you can zoom
    orbitMinPitchDeg: -10, // lowest the view can look from, in degrees above the level of the vehicle
    orbitMaxPitchDeg: 85, // highest (90 would be straight down)
    orbitMinClearance: 0.5, // the view never gets closer to the sand than this, however you drag
    orbitFocusHeight: 0.6, // metres above the vehicle's centre that the view circles around
    orbitDragDegPerPixel: 0.3, // degrees of circling per pixel of mouse or finger drag
    orbitZoomRate: 0.0015, // zoom per mouse-wheel unit (a wheel notch is about 100 units)
    orbitRate: 12, // how quickly the view catches up with your drag (bigger = snappier)
    orbitSpinDeg: 8, // degrees per second the view circles by itself, until you first drag or zoom (0 = never)
  },
};
