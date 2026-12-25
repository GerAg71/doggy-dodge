// Every tunable number lives here.
var CONFIG = {
  width: 800,
  height: 600,
  rowHeight: 100,       // six rows: start sidewalk, lanes 1-4, finish sidewalk
  laneCount: 4,

  lives: 3,
  pointsPerCar: 10,

  dogWidth: 44,
  dogHeight: 44,
  sidewaysHop: 50,

  carWidth: 90,
  carHeight: 50,
  laneSpeeds: [120, 170, 200, 150],  // px per second, lanes 1 to 4
  laneDirections: [1, 1, -1, -1],    // 1 = moving right, -1 = moving left
  gapMin: 170,
  gapMax: 320,

  hitPauseMs: 800,
  hitboxInset: 5,       // hitboxes shrink by this much on every side
  maxFrameMs: 50,
  swipeMinPx: 24,       // a shorter touch movement counts as a tap

  // One entry per stage, played in order.
  stages: [
    { speedScale: 1, maxBirds: 0, veering: false, catcher: false },
    { speedScale: 1, maxBirds: 2, veering: false, catcher: false },
    { speedScale: 1.2, maxBirds: 2, veering: true, catcher: false },
    { speedScale: 1.35, maxBirds: 3, veering: true, catcher: true }
  ],
  bonusLives: 1,        // earned for clearing a stage that is not the last
  stageClearMs: 2500,

  birdWidth: 40,
  birdHeight: 30,
  birdSpeed: 330,       // px per second while diving
  birdWarnMs: 800,      // time a bird hovers at the top before it dives
  birdIntervalMinMs: 1200,
  birdIntervalMaxMs: 2800,
  birdSpawnSpread: 260, // how far left or right of the dog a bird may appear

  veerIntervalMinMs: 2500,
  veerIntervalMaxMs: 5000,
  veerWarnMs: 700,      // hazard lights flash this long before the swerve
  veerDriftSpeed: 130,  // sideways px per second during the swerve
  crashMs: 600,         // how long the crash stays on the road

  catcherWidth: 40,
  catcherHeight: 52,    // body plus the net held out in front
  catcherSpeed: 110,    // px per second
  catcherDelayMs: 1500, // wait on the far sidewalk before the chase starts

  effects: {
    hopAnimMs: 120,
    shakeMs: 350,
    shakePx: 8,
    popupMs: 900,
    volume: 0.12
  },

  colors: {
    collar: '#d23b3b',
    heart: '#d23b3b',
    sidewalk: '#b9b4a8',
    sidewalkEdge: '#8f8a7e',
    road: '#3a3d45',
    laneLine: '#e8e8e8',
    centerLine: '#f2c230',
    dogBody: '#c98a3c',
    dogDark: '#8a5a22',
    dogLight: '#f3dcb5',
    birdBody: '#2f3e5c',
    birdWing: '#4d6391',
    birdBeak: '#f2a230',
    hazard: '#ff9d1e',
    catcherUniform: '#5b6b3a',
    catcherCap: '#3c4726',
    catcherSkin: '#e2b48c',
    catcherNet: '#f4f1e6',
    confetti: ['#ff4da6', '#ffcf56', '#7df9ec', '#7bd36b', '#ffffff'],
    carPaints: ['#d94f4f', '#3f7fd9', '#e0a530', '#4caf6a', '#9a5fd0', '#e8e8ee']
  }
};

if (typeof module !== 'undefined') module.exports = CONFIG;
