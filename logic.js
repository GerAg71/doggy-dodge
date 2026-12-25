// Game rules only: no drawing and no DOM access in this file.
var Logic = (function () {
  var C = typeof CONFIG !== 'undefined' ? CONFIG : require('./config.js');
  var FINISH_ROW = C.laneCount + 1;

  // Row 0 is the start sidewalk at the bottom of the canvas.
  function rowTop(row) {
    return C.height - (row + 1) * C.rowHeight;
  }

  function startDog() {
    return { x: (C.width - C.dogWidth) / 2, row: 0 };
  }

  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  function randomGap() {
    return randomBetween(C.gapMin, C.gapMax);
  }

  function stageConfig(game) {
    return C.stages[game.stage - 1];
  }

  function makeCar(x) {
    return { x: x, paint: Math.floor(Math.random() * C.colors.carPaints.length) };
  }

  // Cars are kept oldest first, so the last one is nearest the entry edge.
  function createLane(index, speedScale) {
    var lane = {
      row: index + 1,
      speed: C.laneSpeeds[index] * speedScale,
      dir: C.laneDirections[index],
      cars: [],
      nextGap: randomGap(),
      paid: false
    };
    fillLane(lane);
    return lane;
  }

  // Pre-fill the visible road so a new game starts with traffic.
  function fillLane(lane) {
    // Laid out as if moving right, then mirrored for left-moving lanes.
    var x = C.width - C.carWidth - Math.random() * C.gapMax;
    // The last car placed is already off screen, waiting to drive in.
    while (true) {
      lane.cars.push(makeCar(lane.dir === 1 ? x : C.width - C.carWidth - x));
      if (x <= -C.carWidth) break;
      x -= C.carWidth + randomGap();
    }
  }

  // Empty road between the entry edge and the newest car.
  function entryGap(lane) {
    if (lane.cars.length === 0) return Infinity;
    var newest = lane.cars[lane.cars.length - 1];
    return lane.dir === 1 ? newest.x : C.width - (newest.x + C.carWidth);
  }

  // The new car is placed exactly one gap behind the newest, so frame
  // timing never stretches or shrinks the gap.
  function spawnCar(lane) {
    var gap = entryGap(lane);
    var offscreen = (gap === Infinity ? 0 : gap - lane.nextGap) - C.carWidth;
    lane.cars.push(makeCar(lane.dir === 1 ? offscreen : C.width - C.carWidth - offscreen));
    lane.nextGap = randomGap();
  }

  function isOffRoad(lane, car) {
    return lane.dir === 1 ? car.x > C.width : car.x + C.carWidth < 0;
  }

  function updateLane(lane, dt) {
    lane.cars.forEach(function (car) { car.x += lane.speed * lane.dir * dt; });
    if (entryGap(lane) >= lane.nextGap) spawnCar(lane);
    lane.cars = lane.cars.filter(function (car) { return !isOffRoad(lane, car); });
  }

  function updateCars(game, dt) {
    game.lanes.forEach(function (lane) { updateLane(lane, dt); });
  }

  function carRect(lane, car) {
    return {
      x: car.x,
      y: rowTop(lane.row) + (C.rowHeight - C.carHeight) / 2,
      w: C.carWidth,
      h: C.carHeight
    };
  }

  // ---- Birds (stage 2 onward) ----

  function birdDelay() {
    return randomBetween(C.birdIntervalMinMs, C.birdIntervalMaxMs) / 1000;
  }

  // A new bird hovers at the top edge, somewhere near the dog's column.
  function spawnBird(game) {
    var x = game.dog.x + randomBetween(-C.birdSpawnSpread, C.birdSpawnSpread);
    game.birds.push({
      x: clamp(x, 0, C.width - C.birdWidth),
      y: 6, vx: 0, vy: 0,
      warn: C.birdWarnMs / 1000
    });
  }

  // Aim at where the dog is right now; the bird does not steer afterwards.
  function startDive(game, bird) {
    var dog = dogRect(game.dog);
    var dx = dog.x + dog.w / 2 - (bird.x + C.birdWidth / 2);
    var dy = dog.y + dog.h / 2 - (bird.y + C.birdHeight / 2);
    var length = Math.sqrt(dx * dx + dy * dy);
    bird.vx = dx / length * C.birdSpeed;
    bird.vy = dy / length * C.birdSpeed;
    game.events.push('birdDive');
  }

  function updateBird(game, bird, dt) {
    if (bird.warn > 0) {
      bird.warn -= dt;
      if (bird.warn <= 0) startDive(game, bird);
      return;
    }
    bird.x += bird.vx * dt;
    bird.y += bird.vy * dt;
  }

  function birdIsOnScreen(bird) {
    return bird.y < C.height && bird.x < C.width && bird.x + C.birdWidth > 0;
  }

  function updateBirds(game, dt) {
    game.birds.forEach(function (bird) { updateBird(game, bird, dt); });
    game.birds = game.birds.filter(birdIsOnScreen);
    if (game.birds.length >= stageConfig(game).maxBirds) return;
    game.birdTimer -= dt;
    if (game.birdTimer > 0) return;
    spawnBird(game);
    game.birdTimer = birdDelay();
  }

  function birdRect(bird) {
    return { x: bird.x, y: bird.y, w: C.birdWidth, h: C.birdHeight };
  }

  // ---- Swerving car (stage 3) ----

  function veerDelay() {
    return randomBetween(C.veerIntervalMinMs, C.veerIntervalMaxMs) / 1000;
  }

  // A car may swerve only if it is fully on screen, has road left to finish
  // the move, and is not the newest in its lane (spawning measures from that one).
  function canVeer(lane, car, index) {
    if (index === lane.cars.length - 1) return false;
    if (car.x < 0 || car.x + C.carWidth > C.width) return false;
    var seconds = C.veerWarnMs / 1000 + C.rowHeight / C.veerDriftSpeed;
    var roadAhead = lane.dir === 1 ? C.width - (car.x + C.carWidth) : car.x;
    return roadAhead >= lane.speed * seconds;
  }

  function veerCandidates(game) {
    var found = [];
    game.lanes.forEach(function (lane) {
      lane.cars.forEach(function (car, index) {
        if (canVeer(lane, car, index)) found.push({ lane: lane, index: index });
      });
    });
    return found;
  }

  // The car leaves its lane's list and becomes the one rogue car.
  function startVeer(game) {
    var options = veerCandidates(game);
    if (options.length === 0) return;
    var pick = options[Math.floor(Math.random() * options.length)];
    var lane = pick.lane;
    var car = lane.cars.splice(pick.index, 1)[0];
    var toRow = lane.row === 1 ? 2 : lane.row === C.laneCount ? lane.row - 1
      : lane.row + (Math.random() < 0.5 ? 1 : -1);
    game.rogue = {
      x: car.x, y: carRect(lane, car).y, paint: car.paint,
      dir: lane.dir, speed: lane.speed, toRow: toRow,
      phase: 'warn', timer: C.veerWarnMs / 1000
    };
    game.veerTimer = veerDelay();
    game.events.push('veer');
  }

  function rogueRect(rogue) {
    return { x: rogue.x, y: rogue.y, w: C.carWidth, h: C.carHeight };
  }

  function crashRogue(game) {
    game.rogue.phase = 'crash';
    game.rogue.timer = C.crashMs / 1000;
    game.events.push('crash');
  }

  function driftRogue(game, dt) {
    var rogue = game.rogue;
    var lane = game.lanes[rogue.toRow - 1];
    var targetY = rowTop(rogue.toRow) + (C.rowHeight - C.carHeight) / 2;
    var step = C.veerDriftSpeed * dt;
    rogue.y += clamp(targetY - rogue.y, -step, step);
    var hitsCar = lane.cars.some(function (car) {
      return overlaps(rogueRect(rogue), carRect(lane, car));
    });
    if (hitsCar || rogue.y === targetY) crashRogue(game);
  }

  function updateRogue(game, dt) {
    var rogue = game.rogue;
    rogue.timer -= dt;
    if (rogue.phase === 'crash') {
      if (rogue.timer <= 0) game.rogue = null;
      return;
    }
    rogue.x += rogue.speed * rogue.dir * dt;
    if (rogue.phase === 'warn' && rogue.timer <= 0) rogue.phase = 'drift';
    if (rogue.phase === 'drift') driftRogue(game, dt);
  }

  function updateVeering(game, dt) {
    if (game.rogue) return updateRogue(game, dt);
    if (!stageConfig(game).veering) return;
    game.veerTimer -= dt;
    if (game.veerTimer <= 0) startVeer(game);
  }

  // ---- Dog catcher (stage 4) ----

  // He waits on the far sidewalk, then walks straight at the dog. Nothing in
  // the game checks him against cars or birds, so they cannot hurt him.
  function createCatcher() {
    return {
      x: (C.width - C.catcherWidth) / 2,
      y: rowTop(FINISH_ROW) + (C.rowHeight - C.catcherHeight) / 2,
      angle: Math.PI / 2, // direction he faces, in radians; this is down the screen
      wait: C.catcherDelayMs / 1000
    };
  }

  function catcherRect(catcher) {
    return { x: catcher.x, y: catcher.y, w: C.catcherWidth, h: C.catcherHeight };
  }

  // Where his top-left corner would be if he stood on the dog. He never
  // goes lower than lane 1, so the start sidewalk stays out of his reach.
  function catcherTarget(game) {
    var dog = dogRect(game.dog);
    var lowestY = rowTop(1) + (C.rowHeight - C.catcherHeight) / 2;
    return {
      x: dog.x + (dog.w - C.catcherWidth) / 2,
      y: Math.min(dog.y + (dog.h - C.catcherHeight) / 2, lowestY)
    };
  }

  function stepCatcher(game, dt) {
    var catcher = game.catcher;
    var target = catcherTarget(game);
    var dx = target.x - catcher.x;
    var dy = target.y - catcher.y;
    var distance = Math.sqrt(dx * dx + dy * dy);
    var step = C.catcherSpeed * dt;
    if (distance <= step) {
      catcher.x = target.x;
      catcher.y = target.y;
      return;
    }
    catcher.x += dx / distance * step;
    catcher.y += dy / distance * step;
    catcher.angle = Math.atan2(dy, dx);
  }

  function updateCatcher(game, dt) {
    var catcher = game.catcher;
    if (!catcher) return;
    if (catcher.wait > 0) {
      catcher.wait -= dt;
      if (catcher.wait <= 0) game.events.push('catcherStart');
      return;
    }
    stepCatcher(game, dt);
  }

  // ---- Stages ----

  // Fresh traffic and hazards for one stage. Score and lives are untouched.
  function beginStage(game, stage) {
    game.stage = stage;
    game.lanes = [];
    for (var i = 0; i < C.laneCount; i++) {
      game.lanes.push(createLane(i, stageConfig(game).speedScale));
    }
    game.dog = startDog();
    game.birds = [];
    game.birdTimer = birdDelay();
    game.rogue = null;
    game.veerTimer = veerDelay();
    game.catcher = stageConfig(game).catcher ? createCatcher() : null;
  }

  function clearStage(game) {
    if (game.stage === C.stages.length) {
      game.state = 'won';
      return;
    }
    game.state = 'stageclear';
    game.clearTimer = C.stageClearMs / 1000;
    game.lives += C.bonusLives;
    game.maxLives = Math.max(game.maxLives, game.lives);
  }

  function updateStageClear(game, dt) {
    game.clearTimer -= dt;
    if (game.clearTimer > 0) return;
    beginStage(game, game.stage + 1);
    game.state = 'playing';
  }

  function createGame() {
    var game = {
      state: 'start', score: 0, lives: C.lives, maxLives: C.lives,
      hitTimer: 0, hitBy: null, clearTimer: 0,
      events: [] // names of things that just happened, for sounds
    };
    beginStage(game, 1);
    return game;
  }

  // A brand new game object is the full reset: stage, score, lives, dog, cars, payouts.
  function startGame() {
    var game = createGame();
    game.state = 'playing';
    return game;
  }

  function canStart(game) {
    return game.state === 'start' || game.state === 'won' || game.state === 'gameover';
  }

  function shrink(rect, inset) {
    return { x: rect.x + inset, y: rect.y + inset, w: rect.w - 2 * inset, h: rect.h - 2 * inset };
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }

  function touchesDog(dogBox, rect) {
    return overlaps(dogBox, shrink(rect, C.hitboxInset));
  }

  // Returns what hit the dog ('car', 'rogue', 'catcher' or 'bird'), or null.
  function findHit(game) {
    var dogBox = shrink(dogRect(game.dog), C.hitboxInset);
    var lane = game.lanes[game.dog.row - 1]; // undefined on a sidewalk
    var byCar = lane && lane.cars.some(function (car) {
      return touchesDog(dogBox, carRect(lane, car));
    });
    if (byCar) return 'car';
    if (game.rogue && touchesDog(dogBox, rogueRect(game.rogue))) return 'rogue';
    if (game.catcher && touchesDog(dogBox, catcherRect(game.catcher))) return 'catcher';
    var byBird = game.birds.some(function (bird) {
      return touchesDog(dogBox, birdRect(bird));
    });
    return byBird ? 'bird' : null;
  }

  // Leaving 'playing' here is what stops one collision costing two lives.
  function checkCollision(game) {
    if (game.state !== 'playing') return;
    var hitBy = findHit(game);
    if (!hitBy) return;
    game.hitBy = hitBy;
    game.lives -= 1;
    game.state = 'hit';
    game.hitTimer = C.hitPauseMs / 1000;
  }

  // Birds are cleared and the catcher sent back, so the dog is never hit
  // again the moment it returns.
  function updateHit(game, dt) {
    game.hitTimer -= dt;
    if (game.hitTimer > 0) return;
    game.dog = startDog();
    game.birds = [];
    game.birdTimer = birdDelay();
    if (game.catcher) game.catcher = createCatcher();
    game.state = game.lives > 0 ? 'playing' : 'gameover';
  }

  // Advance the game by dt seconds.
  function update(game, dt) {
    if (game.state === 'hit') updateHit(game, dt);
    if (game.state === 'stageclear') updateStageClear(game, dt);
    if (game.state !== 'playing') return;
    updateCars(game, dt);
    updateBirds(game, dt);
    updateVeering(game, dt);
    updateCatcher(game, dt);
    checkCollision(game);
  }

  function dogRect(dog) {
    return {
      x: dog.x,
      y: rowTop(dog.row) + (C.rowHeight - C.dogHeight) / 2,
      w: C.dogWidth,
      h: C.dogHeight
    };
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function isVisible(car) {
    return car.x < C.width && car.x + C.carWidth > 0;
  }

  // Pays once per stage, even if the dog later re-enters and leaves again.
  function scoreLane(game, lane) {
    if (lane.paid) return;
    lane.paid = true;
    game.score += lane.cars.filter(isVisible).length * C.pointsPerCar;
  }

  function hopForward(game) {
    var dog = game.dog;
    if (dog.row === FINISH_ROW) return;
    var laneLeft = game.lanes[dog.row - 1];
    dog.row += 1;
    if (laneLeft) scoreLane(game, laneLeft);
    if (dog.row === FINISH_ROW) clearStage(game);
  }

  // One call is one hop. Direction is 'up', 'down', 'left' or 'right'.
  function hopDog(game, direction) {
    if (game.state !== 'playing') return;
    var dog = game.dog;
    if (direction === 'up') hopForward(game);
    if (direction === 'down') dog.row = clamp(dog.row - 1, 0, FINISH_ROW);
    if (direction === 'left') dog.x -= C.sidewaysHop;
    if (direction === 'right') dog.x += C.sidewaysHop;
    dog.x = clamp(dog.x, 0, C.width - C.dogWidth);
  }

  return {
    FINISH_ROW: FINISH_ROW,
    rowTop: rowTop,
    createGame: createGame,
    startGame: startGame,
    canStart: canStart,
    dogRect: dogRect,
    carRect: carRect,
    birdRect: birdRect,
    rogueRect: rogueRect,
    catcherRect: catcherRect,
    beginStage: beginStage,
    updateCars: updateCars,
    checkCollision: checkCollision,
    update: update,
    hopDog: hopDog
  };
})();

if (typeof module !== 'undefined') module.exports = Logic;
