// Game loop, input, sound and drawing.
(function () {
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var colors = CONFIG.colors;
  var effects = CONFIG.effects;
  var game = Logic.createGame();
  var lastTime = 0;

  // Drawing-only state. Nothing here affects the rules.
  var view = newView();

  function newView() {
    return { facing: 'up', hopAge: 1, popups: [], confetti: [], time: 0 };
  }

  var HOP_KEYS = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right'
  };
  var FACING_ANGLE = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };

  // ---- Sound ----

  var audio = null;
  var muted = false;

  // Each note: start frequency, end frequency, delay, duration (seconds), wave.
  var SOUNDS = {
    hop: [[420, 640, 0, 0.08, 'square']],
    score: [[880, 880, 0, 0.09, 'square'], [1175, 1175, 0.09, 0.14, 'square']],
    hit: [[240, 50, 0, 0.45, 'sawtooth']],
    win: [[523, 523, 0, 0.12, 'square'], [659, 659, 0.12, 0.12, 'square'],
          [784, 784, 0.24, 0.12, 'square'], [1047, 1047, 0.36, 0.3, 'square']],
    stageClear: [[523, 523, 0, 0.1, 'square'], [784, 784, 0.1, 0.1, 'square'],
                 [1047, 1047, 0.2, 0.25, 'square']],
    birdDive: [[1500, 800, 0, 0.16, 'square']],
    veer: [[330, 330, 0, 0.12, 'sawtooth'], [330, 330, 0.18, 0.16, 'sawtooth']],
    catcherStart: [[1900, 2100, 0, 0.12, 'sine'], [2100, 1700, 0.14, 0.3, 'sine']],
    net: [[900, 180, 0, 0.3, 'triangle'], [220, 90, 0.05, 0.4, 'sawtooth']],
    crash: [[170, 40, 0, 0.4, 'sawtooth'], [95, 30, 0, 0.45, 'square']],
    gameover: [[392, 392, 0, 0.2, 'triangle'], [330, 330, 0.2, 0.2, 'triangle'],
               [262, 196, 0.4, 0.5, 'triangle']]
  };

  // Browsers only allow audio after a key press, so this runs from onKeyDown.
  function unlockAudio() {
    var AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!audio && AudioContext) audio = new AudioContext();
    if (audio && audio.state === 'suspended') audio.resume();
  }

  function playNote(freq, endFreq, delay, duration, wave) {
    var osc = audio.createOscillator();
    var gain = audio.createGain();
    var start = audio.currentTime + delay;
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    gain.gain.setValueAtTime(effects.volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(start);
    osc.stop(start + duration);
  }

  function play(name) {
    if (muted || !audio) return;
    SOUNDS[name].forEach(function (note) { playNote.apply(null, note); });
  }

  // ---- Input ----

  function startGame() {
    game = Logic.startGame();
    view = newView();
    play('hop');
  }

  function addPopup(text) {
    var r = Logic.dogRect(game.dog);
    view.popups.push({ text: text, x: r.x + r.w / 2, y: r.y, age: 0 });
  }

  function hop(direction) {
    if (game.state !== 'playing') return;
    var scoreBefore = game.score;
    Logic.hopDog(game, direction);
    view.facing = direction;
    view.hopAge = 0;
    var gained = game.score - scoreBefore;
    if (gained > 0) addPopup('+' + gained);
    var sound = { won: 'win', stageclear: 'stageClear' }[game.state];
    play(sound || (gained > 0 ? 'score' : 'hop'));
  }

  function tryStart() {
    if (Logic.canStart(game)) startGame();
  }

  function onKeyDown(event) {
    var isArrow = event.code.indexOf('Arrow') === 0;
    if (isArrow || event.code === 'Space') event.preventDefault();
    if (event.repeat) return; // holding a key must not repeat the hop
    unlockAudio();
    if (event.code === 'KeyM') muted = !muted;
    if (event.code === 'Space') tryStart();
    if (HOP_KEYS[event.code]) hop(HOP_KEYS[event.code]);
  }

  // ---- Touch input ----

  var touchUi = false;   // true once we know the player is on a touch screen
  var swipeStart = null;

  // Shows the on-screen buttons and switches the prompts from keys to taps.
  function enableTouchUi() {
    touchUi = true;
    document.body.classList.add('touch');
  }

  function detectTouch() {
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (coarse) enableTouchUi();
  }

  function noteTouch(event) {
    if (event.pointerType === 'touch' && !touchUi) enableTouchUi();
  }

  function swipeDirection(dx, dy) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < CONFIG.swipeMinPx) return null; // a tap
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'down' : 'up';
  }

  function onCanvasDown(event) {
    event.preventDefault();
    noteTouch(event);
    unlockAudio();
    swipeStart = { x: event.clientX, y: event.clientY };
  }

  // A swipe hops that way. A tap starts the game, or hops forward during play.
  function onCanvasUp(event) {
    if (!swipeStart) return;
    var direction = swipeDirection(event.clientX - swipeStart.x, event.clientY - swipeStart.y);
    swipeStart = null;
    if (direction) return hop(direction);
    if (Logic.canStart(game)) return startGame();
    hop('up');
  }

  function onButtonDown(event) {
    event.preventDefault();
    noteTouch(event);
    unlockAudio();
    var button = event.currentTarget;
    if (button.dataset.hop) hop(button.dataset.hop);
    if (button.dataset.action === 'start') tryStart();
    if (button.dataset.action === 'mute') muted = !muted;
  }

  function setUpTouch() {
    detectTouch();
    canvas.addEventListener('pointerdown', onCanvasDown);
    canvas.addEventListener('pointerup', onCanvasUp);
    canvas.addEventListener('pointercancel', function () { swipeStart = null; });
    var buttons = document.querySelectorAll('.touch-btn');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('pointerdown', onButtonDown);
    }
  }

  function prompt(action) {
    return (touchUi ? 'Tap' : 'Press Space') + ' to ' + action;
  }

  // ---- Drawing helpers ----

  function fillEllipse(x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function fillRoundRect(x, y, w, h, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.fill();
  }

  // ---- Road ----

  function drawSidewalk(row) {
    var top = Logic.rowTop(row);
    ctx.fillStyle = colors.sidewalk;
    ctx.fillRect(0, top, CONFIG.width, CONFIG.rowHeight);
    ctx.strokeStyle = colors.sidewalkEdge;
    ctx.lineWidth = 1;
    for (var x = 0; x <= CONFIG.width; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + CONFIG.rowHeight);
      ctx.stroke();
    }
    // Curb on the side that faces the road.
    var curbY = row === 0 ? top : top + CONFIG.rowHeight - 6;
    ctx.fillStyle = colors.sidewalkEdge;
    ctx.fillRect(0, curbY, CONFIG.width, 6);
  }

  function drawLine(y, color, dash) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CONFIG.width, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawRoad() {
    var roadTop = Logic.rowTop(CONFIG.laneCount);
    ctx.fillStyle = colors.road;
    ctx.fillRect(0, roadTop, CONFIG.width, CONFIG.laneCount * CONFIG.rowHeight);

    var centerY = Logic.rowTop(2); // boundary between lanes 2 and 3
    drawLine(Logic.rowTop(1), colors.laneLine, [30, 30]);
    drawLine(Logic.rowTop(3), colors.laneLine, [30, 30]);
    drawLine(centerY - 5, colors.centerLine, []);
    drawLine(centerY + 5, colors.centerLine, []);
  }

  // ---- Cars ----

  function drawCarLights(w, h) {
    ctx.fillStyle = '#fff6c2'; // headlights
    ctx.fillRect(w - 5, 6, 5, 9);
    ctx.fillRect(w - 5, h - 15, 5, 9);
    ctx.fillStyle = '#b3261e'; // tail lights
    ctx.fillRect(0, 6, 4, 9);
    ctx.fillRect(0, h - 15, 4, 9);
  }

  function drawCarBody(w, h, paint) {
    ctx.fillStyle = '#16171b'; // wheels
    [14, 60].forEach(function (x) {
      ctx.fillRect(x, -3, 16, 6);
      ctx.fillRect(x, h - 3, 16, 6);
    });
    fillRoundRect(0, 0, w, h, 10, paint);
    fillRoundRect(66, 5, 18, h - 10, 5, 'rgba(255, 255, 255, 0.14)'); // hood shine
    fillRoundRect(22, 7, 40, h - 14, 6, 'rgba(0, 0, 0, 0.2)');        // roof
    fillRoundRect(56, 9, 12, h - 18, 4, '#bfe3f2');                   // windshield
    fillRoundRect(20, 9, 8, h - 18, 3, '#9cc7d8');                    // rear window
    ctx.fillStyle = paint; // mirrors
    ctx.fillRect(58, -4, 5, 4);
    ctx.fillRect(58, h, 5, 4);
  }

  // Top-down car. It is drawn facing right and flipped for left-moving lanes.
  function drawCar(r, dir, paint, angle) {
    fillRoundRect(r.x + 4, r.y + 6, r.w, r.h, 10, 'rgba(0, 0, 0, 0.3)'); // shadow
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.rotate(angle);
    ctx.scale(dir, 1);
    ctx.translate(-r.w / 2, -r.h / 2);
    drawCarBody(r.w, r.h, colors.carPaints[paint]);
    drawCarLights(r.w, r.h);
    ctx.restore();
  }

  function drawCars() {
    game.lanes.forEach(function (lane) {
      lane.cars.forEach(function (car) {
        drawCar(Logic.carRect(lane, car), lane.dir, car.paint, 0);
      });
    });
  }

  function isBlinkOn() {
    return Math.floor(view.time * 8) % 2 === 0;
  }

  function drawCrash(r, progress) {
    var cx = r.x + r.w / 2;
    var cy = r.y + r.h / 2;
    ctx.globalAlpha = 1 - progress;
    fillEllipse(cx, cy, 40 + 35 * progress, 30 + 30 * progress, colors.hazard);
    fillEllipse(cx, cy, 22 + 20 * progress, 16 + 16 * progress, '#fff2a8');
    ctx.globalAlpha = 0.5 * (1 - progress);
    fillEllipse(cx - 10, cy - 20 - 30 * progress, 18, 14, '#555'); // smoke
    fillEllipse(cx + 16, cy - 10 - 40 * progress, 14, 11, '#555');
    ctx.globalAlpha = 1;
  }

  // The swerving car: hazard lights first, then it tilts toward the lane it
  // is heading for, and finally it crashes.
  function drawRogue() {
    var rogue = game.rogue;
    if (!rogue) return;
    var r = Logic.rogueRect(rogue);
    var heading = Logic.rowTop(rogue.toRow) > r.y ? 1 : -1; // 1 = down the screen
    var angle = rogue.phase === 'warn' ? 0 : heading * rogue.dir * 0.4;
    if (rogue.phase === 'crash') {
      var progress = 1 - rogue.timer / (CONFIG.crashMs / 1000);
      drawCar(r, rogue.dir, rogue.paint, angle + progress * 2);
      return drawCrash(r, progress);
    }
    drawCar(r, rogue.dir, rogue.paint, angle);
    if (!isBlinkOn()) return;
    ctx.fillStyle = colors.hazard;
    [[4, 2], [r.w - 14, 2], [4, r.h - 10], [r.w - 14, r.h - 10]].forEach(function (p) {
      ctx.fillRect(r.x + p[0], r.y + p[1], 10, 8);
    });
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', r.x + r.w / 2, r.y + r.h / 2 + heading * 48);
  }

  // ---- Dog catcher ----

  function drawNet() {
    ctx.strokeStyle = '#7a5a36'; // pole
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(9, 6);
    ctx.lineTo(4, -10);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244, 241, 230, 0.35)';
    ctx.strokeStyle = colors.catcherNet;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(2, -17, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1; // mesh
    ctx.beginPath();
    [-4, 0, 4].forEach(function (offset) {
      ctx.moveTo(2 + offset, -25); ctx.lineTo(2 + offset, -9);
      ctx.moveTo(-6, -17 + offset); ctx.lineTo(10, -17 + offset);
    });
    ctx.stroke();
  }

  // Drawn around (0, 0) facing up, inside a 40 x 52 box.
  function drawCatcherShape(stride) {
    fillEllipse(-6, 14 + stride, 4, 6, '#2a2c33'); // boots
    fillEllipse(6, 14 - stride, 4, 6, '#2a2c33');
    fillEllipse(0, 10, 15, 9, colors.catcherUniform); // shoulders
    fillEllipse(-13, 8, 4, 6, colors.catcherSkin);    // hands
    fillEllipse(10, 6, 4, 5, colors.catcherSkin);
    drawNet();
    fillEllipse(0, 8, 8, 8, colors.catcherSkin);      // head
    fillEllipse(0, 9, 8, 7, colors.catcherCap);       // cap
    fillEllipse(0, 2, 6, 3, colors.catcherCap);       // brim
  }

  function drawCatcher() {
    var catcher = game.catcher;
    if (!catcher) return;
    var r = Logic.catcherRect(catcher);
    var walking = catcher.wait <= 0 && game.state === 'playing';
    var stride = walking ? 4 * Math.sin(view.time * 12) : 0;
    fillEllipse(r.x + r.w / 2 + 3, r.y + r.h / 2 + 8, 16, 12, 'rgba(0, 0, 0, 0.25)');
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.rotate(catcher.angle + Math.PI / 2);
    drawCatcherShape(stride);
    ctx.restore();
  }

  // ---- Birds ----

  // Drawn around (0, 0) with the beak pointing up.
  function drawBirdShape(flap) {
    ctx.fillStyle = colors.birdWing;
    [-1, 1].forEach(function (side) {
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(side * 21 * flap, 3);
      ctx.lineTo(0, 7);
      ctx.fill();
    });
    ctx.beginPath(); // tail
    ctx.moveTo(-5, 8);
    ctx.lineTo(0, 17);
    ctx.lineTo(5, 8);
    ctx.fill();
    fillEllipse(0, 1, 6, 11, colors.birdBody);
    fillEllipse(0, -9, 5, 5, colors.birdBody);
    ctx.fillStyle = colors.birdBeak;
    ctx.beginPath();
    ctx.moveTo(-3, -12);
    ctx.lineTo(0, -19);
    ctx.lineTo(3, -12);
    ctx.fill();
  }

  function drawBird(bird) {
    var r = Logic.birdRect(bird);
    var cx = r.x + r.w / 2;
    var cy = r.y + r.h / 2;
    var hovering = bird.warn > 0;
    var flap = 0.65 + 0.35 * Math.sin(view.time * (hovering ? 30 : 16));
    fillEllipse(cx + 10, cy + 16, 13, 6, 'rgba(0, 0, 0, 0.22)'); // shadow on the ground
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(hovering ? Math.PI : Math.atan2(bird.vy, bird.vx) + Math.PI / 2);
    drawBirdShape(flap);
    ctx.restore();
    if (hovering && isBlinkOn()) {
      ctx.fillStyle = colors.heart;
      ctx.font = 'bold 26px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('!', cx, r.y + r.h + 6);
    }
  }

  // ---- Dog ----

  function drawDogEyes(dazed) {
    if (!dazed) {
      fillEllipse(-5, -10, 1.8, 1.8, '#222');
      fillEllipse(5, -10, 1.8, 1.8, '#222');
      return;
    }
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    [-5, 5].forEach(function (x) {
      ctx.moveTo(x - 2, -12); ctx.lineTo(x + 2, -8);
      ctx.moveTo(x + 2, -12); ctx.lineTo(x - 2, -8);
    });
    ctx.stroke();
  }

  // Drawn around (0, 0) facing up, inside a 44 x 44 box.
  function drawDogShape(dazed) {
    [[-11, -6], [11, -6], [-11, 15], [11, 15]].forEach(function (paw) {
      fillEllipse(paw[0], paw[1], 4, 5, colors.dogLight);
    });
    fillEllipse(0, 18, 3, 4, colors.dogDark);        // tail
    fillEllipse(0, 6, 12, 14, colors.dogBody);       // body
    fillEllipse(0, 9, 6, 7, colors.dogLight);        // back patch
    ctx.fillStyle = colors.collar;
    ctx.fillRect(-9, -3, 18, 4);
    fillEllipse(-11, -10, 5, 9, colors.dogDark);     // ears
    fillEllipse(11, -10, 5, 9, colors.dogDark);
    fillEllipse(0, -9, 11, 11, colors.dogBody);      // head
    fillEllipse(0, -16, 6, 5, colors.dogLight);      // muzzle
    fillEllipse(0, -19, 2.5, 2, '#222');             // nose
    drawDogEyes(dazed);
  }

  function hitElapsed() {
    return CONFIG.hitPauseMs / 1000 - game.hitTimer;
  }

  function drawDog(dog) {
    var r = Logic.dogRect(dog);
    var isHit = game.state === 'hit';
    var hopProgress = Math.min(view.hopAge / (effects.hopAnimMs / 1000), 1);
    var scale = 1 + 0.25 * Math.sin(Math.PI * hopProgress); // little jump
    fillEllipse(r.x + r.w / 2 + 2, r.y + r.h / 2 + 5, 15, 17, 'rgba(0, 0, 0, 0.25)');
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.rotate(FACING_ANGLE[view.facing] + (isHit ? hitElapsed() * 14 : 0));
    ctx.scale(scale, scale);
    drawDogShape(isHit);
    ctx.restore();
  }

  // ---- HUD and screens ----

  function drawHeart(x, y, size, filled) {
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.3);
    ctx.bezierCurveTo(x - size * 0.1, y - size * 0.2, x - size, y - size * 0.1, x - size, y + size * 0.45);
    ctx.bezierCurveTo(x - size, y + size, x - size * 0.3, y + size * 1.3, x, y + size * 1.7);
    ctx.bezierCurveTo(x + size * 0.3, y + size * 1.3, x + size, y + size, x + size, y + size * 0.45);
    ctx.bezierCurveTo(x + size, y - size * 0.1, x + size * 0.1, y - size * 0.2, x, y + size * 0.3);
    ctx.fillStyle = filled ? colors.heart : 'rgba(0, 0, 0, 0.15)';
    ctx.fill();
  }

  function drawHud() {
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#2a2c33';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Score: ' + game.score, 16, 14);
    ctx.textAlign = 'right';
    ctx.fillText('Lives:', CONFIG.width - 16 - game.maxLives * 28, 14);
    for (var i = 0; i < game.maxLives; i++) {
      drawHeart(CONFIG.width - 28 - (game.maxLives - 1 - i) * 28, 15, 10, i < game.lives);
    }
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText('Stage ' + game.stage + ' of ' + CONFIG.stages.length, CONFIG.width / 2, 10);
    ctx.fillStyle = '#5c5a52';
    ctx.font = '13px Arial, sans-serif';
    var soundKey = touchUi ? '' : ' (M)';
    ctx.fillText((muted ? 'Sound off' : 'Sound on') + soundKey, CONFIG.width / 2, 34);
  }

  function drawPopups() {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = 'bold 24px Arial, sans-serif';
    view.popups.forEach(function (popup) {
      var progress = popup.age / (effects.popupMs / 1000);
      ctx.globalAlpha = 1 - progress;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#1d1f27';
      ctx.strokeText(popup.text, popup.x, popup.y - progress * 40);
      ctx.fillStyle = colors.centerLine;
      ctx.fillText(popup.text, popup.x, popup.y - progress * 40);
    });
    ctx.globalAlpha = 1;
  }

  function drawOverlay() {
    ctx.fillStyle = 'rgba(15, 16, 22, 0.78)';
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  function drawText(text, y, size) {
    ctx.font = 'bold ' + size + 'px Arial, sans-serif';
    ctx.fillText(text, CONFIG.width / 2, y);
  }

  function drawStartScreen() {
    drawOverlay();
    drawText('Doggy Doge', 190, 72);
    drawText('Get the dog across the road, ' + CONFIG.stages.length + ' stages in a row.', 270, 24);
    drawText(touchUi ? 'Swipe, or use the buttons, to hop' : 'Arrow keys or WASD to hop', 315, 24);
    drawText(touchUi ? 'A tap hops forward' : 'M to mute the sound', 355, 20);
    ctx.fillStyle = colors.centerLine;
    drawText(prompt('start'), 440, 32);
  }

  function drawEndScreen(title, promptText) {
    drawOverlay();
    drawText(title, 230, 56);
    drawText('Final score: ' + game.score, 305, 28);
    ctx.fillStyle = colors.centerLine;
    drawText(promptText, 400, 28);
  }

  var STAGE_HINTS = {
    2: 'Next: birds dive from the sky. Keep moving!',
    3: 'Next: faster traffic, and some cars swerve and crash.',
    4: 'Next: even faster, more birds, and a dog catcher is after you!'
  };

  function drawStageClear() {
    drawOverlay();
    drawText('Stage ' + game.stage + ' clear!', 220, 56);
    ctx.fillStyle = colors.heart;
    drawText('+' + CONFIG.bonusLives + ' life', 290, 30);
    ctx.fillStyle = '#ffffff';
    drawText(STAGE_HINTS[game.stage + 1] || '', 360, 22);
  }

  function drawWinScreen() {
    drawOverlay();
    drawConfetti();
    ctx.fillStyle = '#ffffff';
    drawText('You made it!', 200, 64 + 4 * Math.sin(view.time * 6));
    drawText('All ' + CONFIG.stages.length + ' stages cleared', 270, 26);
    drawText('Final score: ' + game.score, 320, 28);
    ctx.fillStyle = colors.centerLine;
    drawText(prompt('play again'), 410, 28);
  }

  function updateConfetti(dt) {
    if (game.state !== 'won') return;
    for (var i = 0; i < 3 && view.confetti.length < 160; i++) {
      view.confetti.push({
        x: Math.random() * CONFIG.width, y: -10,
        speed: 120 + Math.random() * 160,
        sway: Math.random() * Math.PI * 2,
        color: colors.confetti[Math.floor(Math.random() * colors.confetti.length)]
      });
    }
    view.confetti.forEach(function (piece) { piece.y += piece.speed * dt; });
    view.confetti = view.confetti.filter(function (piece) { return piece.y < CONFIG.height; });
  }

  function drawConfetti() {
    view.confetti.forEach(function (piece) {
      var wobble = Math.sin(view.time * 5 + piece.sway);
      ctx.fillStyle = piece.color;
      ctx.fillRect(piece.x + wobble * 12, piece.y, 8, 4 + 4 * Math.abs(wobble));
    });
  }

  // ---- Frame ----

  // 1 at the moment of impact, fading to 0 over the shake time.
  function hitStrength() {
    if (game.state !== 'hit') return 0;
    return Math.max(0, 1 - hitElapsed() * 1000 / effects.shakeMs);
  }

  function drawScene() {
    drawRoad();
    drawCars();
    drawRogue();
    drawSidewalk(0);
    drawSidewalk(Logic.FINISH_ROW);
    drawDog(game.dog);
    drawCatcher();
    game.birds.forEach(drawBird);
    drawPopups();
  }

  function drawHitFlash(strength) {
    ctx.fillStyle = 'rgba(220, 40, 40, ' + (0.35 * strength) + ')';
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
  }

  function draw() {
    var strength = hitStrength();
    var shake = strength * effects.shakePx;
    ctx.fillStyle = colors.road; // shows at the edges while shaking
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    ctx.save();
    ctx.translate((Math.random() * 2 - 1) * shake, (Math.random() * 2 - 1) * shake);
    drawScene();
    ctx.restore();
    if (strength > 0) drawHitFlash(strength);
    if (game.state === 'start') return drawStartScreen();
    drawHud();
    if (game.state === 'stageclear') drawStageClear();
    if (game.state === 'won') drawWinScreen();
    if (game.state === 'gameover') drawEndScreen('Game over', prompt('try again'));
  }

  function updateView(dt) {
    view.time += dt;
    view.hopAge += dt;
    updateConfetti(dt);
    view.popups.forEach(function (popup) { popup.age += dt; });
    view.popups = view.popups.filter(function (popup) {
      return popup.age < effects.popupMs / 1000;
    });
  }

  function onStateChange(before) {
    if (game.state === 'hit') play(game.hitBy === 'catcher' ? 'net' : 'hit');
    if (game.state === 'gameover') play('gameover');
    if (before === 'hit' || before === 'stageclear') view.facing = 'up'; // dog is back at the start
  }

  function frame(time) {
    var dt = Math.min(time - lastTime, CONFIG.maxFrameMs) / 1000;
    lastTime = time;
    var before = game.state;
    Logic.update(game, dt);
    if (game.state !== before) onStateChange(before);
    game.events.splice(0).forEach(play);
    updateView(dt);
    draw();
    requestAnimationFrame(frame);
  }

  window.addEventListener('keydown', onKeyDown);
  setUpTouch();
  requestAnimationFrame(frame);
})();
