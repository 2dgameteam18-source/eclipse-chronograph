const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Reserved UI regions in logical coordinates (960x540)
const HUD_HEIGHT = 48;
const INSTRUCTIONS_HEIGHT = 44;
const PLAYFIELD = {
  x: 0,
  y: HUD_HEIGHT,
  width: LOGICAL_WIDTH,
  height: LOGICAL_HEIGHT - HUD_HEIGHT - INSTRUCTIONS_HEIGHT,
};

const MENU_BTN_HUD = { x: LOGICAL_WIDTH - 204, y: 10, width: 88, height: 28 };
const RETRY_BTN = { x: LOGICAL_WIDTH - 106, y: 10, width: 90, height: 28 };

// Main Menu buttons
const MENU_BUTTONS = {
  play: { x: 350, y: 215, width: 260, height: 46, label: 'Play' },
  levels: { x: 350, y: 275, width: 260, height: 46, label: 'Level Selection' },
  howto: { x: 350, y: 335, width: 260, height: 46, label: 'How to Play' },
  sound: { x: 350, y: 395, width: 260, height: 46, label: 'Sound: ON' },
};

const LEVEL_BUTTONS = [
  { level: 1, x: 260, y: 185, width: 440, height: 56, title: 'Level 1: The First Light', desc: 'Observatory dawn — master beat alignment' },
  { level: 2, x: 260, y: 255, width: 440, height: 56, title: 'Level 2: The Moving Shadow', desc: 'Creeping solar penumbra & tilting crystal beam' },
  { level: 3, x: 260, y: 325, width: 440, height: 56, title: 'Level 3: Eclipse Surge', desc: 'Faster beat, swift penumbra, strong tilt' },
];

const BACK_BTN = { x: 380, y: 420, width: 200, height: 42, label: 'Back to Menu' };

// Pointer & keyboard state
const pointer = { x: LOGICAL_WIDTH / 2, y: LOGICAL_HEIGHT / 2, inside: false, down: false };
const keys = { left: false, right: false };

// App & Audio state
let screen = 'menu'; // 'menu' | 'levels' | 'howto' | 'playing'
let currentLevel = 1;
let unlockedLevel = 1;
let soundEnabled = true;
let audioCtx = null;

// Game state
let elapsed = 0;
let lastTime = 0;
let score = 0;
let gameState = 'playing'; // 'playing' | 'won' | 'lost'
let feedbackText = '';
let feedbackTimer = 0;

let masterBelt = null;
let masterClock = null;
let relays = [];
let beam = null;
let crystal = null;
let penumbra = null;
let umbra = null;

function playTone(freq, duration = 0.12, type = 'sine', volume = 0.12) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}

function createInitialState(level = currentLevel) {
  currentLevel = level;
  elapsed = 0;
  score = 0;
  gameState = 'playing';
  feedbackText = '';
  feedbackTimer = 0;

  const isTutorial = level === 1;
  const isHard = level === 3;

  masterBelt = {
    x: 190,
    y: 248,
    width: 580,
    height: 30,
    beatPeriod: isHard ? 1.25 : 1.6,
    beatTolerance: isHard ? 0.18 : 0.22,
    beatProgress: 0,
    state: 'idle',
  };

  masterClock = {
    cx: LOGICAL_WIDTH / 2,
    cy: 138,
    radius: 50,
    state: 'active', // 'active' | 'interactive' | 'synchronized'
  };

  relays = isTutorial
    ? [{ id: 'R1', x: 240, y: 155, radius: 28, phaseOffset: 0.25, progress: 0, stepsRequired: 1, state: 'unsynced' }]
    : level === 2
    ? [
        { id: 'R1', x: 240, y: 155, radius: 28, phaseOffset: 0.25, progress: 0, stepsRequired: 2, state: 'unsynced' },
        { id: 'R2', x: 720, y: 155, radius: 28, phaseOffset: 0.65, progress: 0, stepsRequired: 2, state: 'unsynced' },
      ]
    : [
        { id: 'R1', x: 180, y: 155, radius: 26, phaseOffset: 0.2, progress: 0, stepsRequired: 2, state: 'unsynced' },
        { id: 'R2', x: 350, y: 125, radius: 26, phaseOffset: 0.45, progress: 0, stepsRequired: 2, state: 'unsynced' },
        { id: 'R3', x: 610, y: 125, radius: 26, phaseOffset: 0.7, progress: 0, stepsRequired: 2, state: 'unsynced' },
        { id: 'R4', x: 780, y: 155, radius: 26, phaseOffset: 0.85, progress: 0, stepsRequired: 2, state: 'unsynced' },
      ];

  beam = {
    cx: LOGICAL_WIDTH / 2,
    cy: 405,
    length: 320,
    thickness: 14,
    angle: isTutorial ? 0 : 0.03,
    angularVelocity: 0,
    maxAngle: 0.32,
    active: true,
    disturbanceAmp: isTutorial ? 0.08 : isHard ? 0.25 : 0.19,
    gravityFactor: isTutorial ? 240 : isHard ? 320 : 290,
    state: 'balanced',
  };

  crystal = {
    offset: 0,
    velocity: 0,
    friction: isTutorial ? 0.982 : isHard ? 0.993 : 0.99,
    fallY: 0,
    fallVy: 0,
    size: 13,
    safeZone: 32,
    maxOffset: 145,
    state: 'centered', // 'centered' | 'drifting' | 'falling' | 'shattered'
  };

  penumbra = {
    x: -140,
    width: 190,
    speed: isHard ? 98 : 68,
    active: !isTutorial,
    state: isTutorial ? 'inactive' : 'creeping',
  };

  umbra = {
    x: 140,
    y: 190,
    vx: isHard ? 115 : 80,
    vy: isHard ? 65 : 45,
    radius: 72,
    active: !isTutorial,
  };
}

function resizeCanvas() {
  const scale = Math.min(
    window.innerWidth / LOGICAL_WIDTH,
    window.innerHeight / LOGICAL_HEIGHT
  );
  canvas.width = LOGICAL_WIDTH;
  canvas.height = LOGICAL_HEIGHT;
  canvas.style.width = `${Math.floor(LOGICAL_WIDTH * scale)}px`;
  canvas.style.height = `${Math.floor(LOGICAL_HEIGHT * scale)}px`;
}

function mapPointerToLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
  return {
    x: ((clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
    y: ((clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
  };
}

function isPointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.width && py >= r.y && py <= r.y + r.height;
}

function isPointInCircle(px, py, cx, cy, radius) {
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function isInPenumbra(x) {
  return penumbra.active && Math.abs(x - penumbra.x) <= penumbra.width * 0.5;
}

function isInUmbra(x, y) {
  return umbra.active && isPointInCircle(x, y, umbra.x, umbra.y, umbra.radius);
}

function isRelayShadowed(r) {
  return isInPenumbra(r.x) || isInUmbra(r.x, r.y);
}

function checkWinCondition() {
  if (gameState !== 'playing') return;
  const allSynced = relays.every((relay) => relay.state === 'synced');
  if (!allSynced) return;

  if (crystal.state === 'centered') {
    gameState = 'won';
    score += Math.max(0, Math.round(1000 - elapsed * 20));
    if (currentLevel >= unlockedLevel && unlockedLevel < 3) {
      unlockedLevel = currentLevel + 1;
    }
    playTone(880, 0.25);
    showFeedback('All Relays Synchronized!', 2.5);
  } else {
    showFeedback('Center the crystal to complete!', 0.6);
  }
}

function showFeedback(text, duration = 1.0) {
  feedbackText = text;
  feedbackTimer = duration;
}

canvas.addEventListener('pointermove', (e) => {
  const pos = mapPointerToLogical(e.clientX, e.clientY);
  pointer.x = pos.x;
  pointer.y = pos.y;
  pointer.inside = true;
});

canvas.addEventListener('pointerleave', () => {
  pointer.inside = false;
  pointer.down = false;
});

canvas.addEventListener('pointerdown', (e) => {
  const pos = mapPointerToLogical(e.clientX, e.clientY);
  pointer.x = pos.x;
  pointer.y = pos.y;
  pointer.down = true;

  if (screen === 'menu') {
    if (isPointInRect(pos.x, pos.y, MENU_BUTTONS.play)) {
      playTone(520, 0.1);
      createInitialState(currentLevel);
      screen = 'playing';
    } else if (isPointInRect(pos.x, pos.y, MENU_BUTTONS.levels)) {
      playTone(440, 0.08);
      screen = 'levels';
    } else if (isPointInRect(pos.x, pos.y, MENU_BUTTONS.howto)) {
      playTone(440, 0.08);
      screen = 'howto';
    } else if (isPointInRect(pos.x, pos.y, MENU_BUTTONS.sound)) {
      soundEnabled = !soundEnabled;
      MENU_BUTTONS.sound.label = `Sound: ${soundEnabled ? 'ON' : 'OFF'}`;
      if (soundEnabled) playTone(660, 0.1);
    }
    return;
  }

  if (screen === 'levels') {
    for (const btn of LEVEL_BUTTONS) {
      if (isPointInRect(pos.x, pos.y, btn)) {
        if (btn.level > unlockedLevel) {
          playTone(180, 0.12, 'sawtooth', 0.08);
          return;
        }
        playTone(540, 0.1);
        createInitialState(btn.level);
        screen = 'playing';
        return;
      }
    }
    if (isPointInRect(pos.x, pos.y, BACK_BTN)) {
      playTone(380, 0.08);
      screen = 'menu';
    }
    return;
  }

  if (screen === 'howto') {
    if (isPointInRect(pos.x, pos.y, BACK_BTN)) {
      playTone(380, 0.08);
      screen = 'menu';
    }
    return;
  }

  // Playing screen
  if (isPointInRect(pos.x, pos.y, MENU_BTN_HUD)) {
    playTone(380, 0.08);
    screen = 'menu';
    return;
  }

  if (isPointInRect(pos.x, pos.y, RETRY_BTN)) {
    playTone(440, 0.08);
    createInitialState(currentLevel);
    return;
  }

  if (gameState !== 'playing') return;

  if (isPointInCircle(pos.x, pos.y, masterClock.cx, masterClock.cy, masterClock.radius)) {
    playTone(masterBelt.state === 'on_beat' ? 720 : 480, 0.1);
    showFeedback(`Master Clock: ${masterClock.state.toUpperCase()}`);
    return;
  }

  for (const r of relays) {
    if (r.state !== 'synced' && isPointInCircle(pos.x, pos.y, r.x, r.y, r.radius + 6)) {
      if (isRelayShadowed(r)) {
        playTone(180, 0.15, 'sawtooth', 0.08);
        showFeedback(`${r.id} blocked by shadow!`);
        return;
      }
      if (masterBelt.state === 'on_beat') {
        r.progress = Math.min(1, r.progress + 1 / r.stepsRequired);
        score += 250;
        if (r.progress >= 1) {
          r.state = 'synced';
          score += 250;
          playTone(680, 0.14);
          showFeedback(`${r.id} Synchronized!`);
          checkWinCondition();
        } else {
          playTone(540, 0.1);
          showFeedback(`${r.id} Sync: ${Math.round(r.progress * 100)}%`);
        }
      } else {
        playTone(260, 0.1, 'triangle');
        showFeedback('Wait for the center beat!');
      }
      return;
    }
  }
});

canvas.addEventListener('pointerup', () => {
  pointer.down = false;
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
  if ((e.key === 'r' || e.key === 'R') && screen === 'playing') {
    createInitialState(currentLevel);
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
});

function update(dt) {
  if (screen !== 'playing') return;

  if (feedbackTimer > 0) {
    feedbackTimer = Math.max(0, feedbackTimer - dt);
  }
  if (gameState !== 'playing') return;

  if (isPointInCircle(pos.x, pos.y, masterClock.cx, masterClock.cy, masterClock.radius)) {
    playTone(masterBelt.state === 'on_beat' ? 720 : 480, 0.1);
    showFeedback(`Master Clock: ${masterClock.state.toUpperCase()}`);
    return;
  }

  elapsed += dt;

  masterBelt.beatProgress = (elapsed % masterBelt.beatPeriod) / masterBelt.beatPeriod;
  const onBeat =
    masterBelt.beatProgress <= masterBelt.beatTolerance ||
    masterBelt.beatProgress >= 1 - masterBelt.beatTolerance;
  masterBelt.state = onBeat ? 'on_beat' : 'idle';

  const allSynced = relays.every((r) => r.state === 'synced');
  const clockHovered =
    pointer.inside && isPointInCircle(pointer.x, pointer.y, masterClock.cx, masterClock.cy, masterClock.radius);
  masterClock.state = allSynced ? 'synchronized' : clockHovered ? 'interactive' : 'active';

  if (penumbra.active) {
    penumbra.x += penumbra.speed * dt;
    if (penumbra.x - penumbra.width * 0.5 > LOGICAL_WIDTH) {
      penumbra.x = -penumbra.width * 0.5;
    }
  }

  if (umbra.active) {
    umbra.x += umbra.vx * dt;
    umbra.y += umbra.vy * dt;
    if (umbra.x - umbra.radius < PLAYFIELD.x || umbra.x + umbra.radius > PLAYFIELD.width) {
      umbra.vx *= -1;
      umbra.x = Math.max(PLAYFIELD.x + umbra.radius, Math.min(PLAYFIELD.width - umbra.radius, umbra.x));
    }
    if (umbra.y - umbra.radius < PLAYFIELD.y || umbra.y + umbra.radius > PLAYFIELD.y + PLAYFIELD.height) {
      umbra.vy *= -1;
      umbra.y = Math.max(PLAYFIELD.y + umbra.radius, Math.min(PLAYFIELD.y + PLAYFIELD.height - umbra.radius, umbra.y));
    }
  }

  for (const r of relays) {
    if (r.state !== 'synced') {
      r.state = isRelayShadowed(r) ? 'blocked' : 'unsynced';
    }
  }

  if (beam.active) {
    if (crystal.state === 'falling') {
      crystal.fallVy += 680 * dt;
      crystal.fallY += crystal.fallVy * dt;
      crystal.offset += crystal.velocity * dt;
      if (crystal.fallY > 110) {
        crystal.state = 'shattered';
        beam.state = 'collapsed';
        gameState = 'lost';
        playTone(140, 0.3, 'sawtooth', 0.14);
        showFeedback('Game Over — Crystal Shattered!', 2.5);
      }
      return;
    }

    let tiltInput = 0;
    if (keys.left) tiltInput -= 1;
    if (keys.right) tiltInput += 1;
    if (pointer.down && pointer.y > 320 && pointer.y < PLAYFIELD.y + PLAYFIELD.height) {
      tiltInput += pointer.x < beam.cx ? -1 : 1;
    }

    const controlStrength = isInPenumbra(beam.cx) ? 0.35 : 1.0;
    const disturbance = Math.sin(elapsed * 1.1) * beam.disturbanceAmp;
    beam.angularVelocity += (tiltInput * 0.95 * controlStrength + disturbance - beam.angle * 1.4) * dt;
    beam.angularVelocity *= 0.92;
    beam.angle = Math.max(-beam.maxAngle, Math.min(beam.maxAngle, beam.angle + beam.angularVelocity * dt));
    beam.state = Math.abs(beam.angle) > 0.08 ? 'tilting' : 'balanced';

    crystal.velocity += Math.sin(beam.angle) * beam.gravityFactor * dt;
    crystal.velocity *= crystal.friction;
    crystal.offset += crystal.velocity * dt;

    if (Math.abs(crystal.offset) > crystal.maxOffset) {
      crystal.state = 'falling';
      crystal.fallVy = 40;
      playTone(220, 0.2, 'triangle', 0.12);
    } else if (Math.abs(crystal.offset) <= crystal.safeZone) {
      crystal.state = 'centered';
      checkWinCondition();
    } else {
      crystal.state = 'drifting';
    }
  }
}

function drawButton(btn, label = btn.label, sublabel = '') {
  const hovered = pointer.inside && isPointInRect(pointer.x, pointer.y, btn);
  ctx.fillStyle = hovered ? '#1e293b' : '#0f172a';
  ctx.strokeStyle = hovered ? '#38bdf8' : '#475569';
  ctx.lineWidth = hovered ? 2.5 : 1.5;
  ctx.beginPath();
  ctx.roundRect(btn.x, btn.y, btn.width, btn.height, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hovered ? '#f8fafc' : '#e2e8f0';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, btn.x + btn.width / 2, btn.y + (sublabel ? btn.height / 2 - 9 : btn.height / 2));

  if (sublabel) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 12px system-ui, sans-serif';
    ctx.fillText(sublabel, btn.x + btn.width / 2, btn.y + btn.height / 2 + 11);
  }
}

function drawMenuBackdrop() {
  const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  grad.addColorStop(0, '#060812');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Subtle observatory eclipse motif
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(LOGICAL_WIDTH / 2, 118, 52, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#060812';
  ctx.beginPath();
  ctx.arc(LOGICAL_WIDTH / 2 + 10, 114, 46, 0, Math.PI * 2);
  ctx.fill();
}

function drawMainMenu() {
  drawMenuBackdrop();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ECLIPSE CHRONOGRAPH', LOGICAL_WIDTH / 2, 120);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 13px system-ui, sans-serif';
  ctx.fillText(`Selected: Level ${currentLevel}`, LOGICAL_WIDTH / 2, 165);

  drawButton(MENU_BUTTONS.play);
  drawButton(MENU_BUTTONS.levels);
  drawButton(MENU_BUTTONS.howto);
  drawButton(MENU_BUTTONS.sound);
}

function drawLevelSelect() {
  drawMenuBackdrop();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SELECT LEVEL', LOGICAL_WIDTH / 2, 115);

  for (const btn of LEVEL_BUTTONS) {
    const locked = btn.level > unlockedLevel;
    drawButton(
      btn,
      locked ? `${btn.title} [LOCKED]` : btn.title,
      locked ? `Complete Level ${btn.level - 1} to unlock` : btn.desc
    );
  }
  drawButton(BACK_BTN);
}

function drawHowToPlay() {
  drawMenuBackdrop();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HOW TO PLAY', LOGICAL_WIDTH / 2, 110);

  const lines = [
    '1. Watch the amber pulse on the Master Beat Belt.',
    '2. Click each staggered balcony relay when the pulse enters the center beat zone.',
    '3. Keep the fragile crystal centered on the tilting beam using A / D (or click beam sides).',
    '4. Time every adjustment around creeping solar penumbras — shadowed relays are blocked!',
    '5. Press R or click Retry anytime to reset the room.',
  ];

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  lines.forEach((line, i) => {
    ctx.fillText(line, 150, 185 + i * 38);
  });

  drawButton(BACK_BTN);
}

function drawBackground() {
  const isFirstLight = currentLevel === 1;
  const isMovingShadow = currentLevel === 2;

  const skyGrad = ctx.createLinearGradient(0, PLAYFIELD.y, 0, PLAYFIELD.y + PLAYFIELD.height);
  if (isFirstLight) {
    skyGrad.addColorStop(0, '#060812');
    skyGrad.addColorStop(0.7, '#131b33');
    skyGrad.addColorStop(1, '#2a1f2d');
  } else if (isMovingShadow) {
    skyGrad.addColorStop(0, '#070412');
    skyGrad.addColorStop(0.65, '#170d2b');
    skyGrad.addColorStop(1, '#241028');
  } else {
    skyGrad.addColorStop(0, '#060812');
    skyGrad.addColorStop(1, '#0b1020');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(PLAYFIELD.x, PLAYFIELD.y, PLAYFIELD.width, PLAYFIELD.height);

  // Level-specific atmospheric lighting
  if (isFirstLight) {
    const dawnGlow = ctx.createRadialGradient(
      LOGICAL_WIDTH / 2,
      PLAYFIELD.y + PLAYFIELD.height,
      20,
      LOGICAL_WIDTH / 2,
      PLAYFIELD.y + PLAYFIELD.height,
      360
    );
    dawnGlow.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
    dawnGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = dawnGlow;
    ctx.fillRect(PLAYFIELD.x, PLAYFIELD.y, PLAYFIELD.width, PLAYFIELD.height);
  } else if (isMovingShadow) {
    // Eclipsed corona glow in upper dome
    const corona = ctx.createRadialGradient(LOGICAL_WIDTH / 2, 138, 30, LOGICAL_WIDTH / 2, 138, 280);
    corona.addColorStop(0, 'rgba(167, 139, 250, 0.22)');
    corona.addColorStop(0.6, 'rgba(244, 63, 94, 0.08)');
    corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = corona;
    ctx.fillRect(PLAYFIELD.x, PLAYFIELD.y, PLAYFIELD.width, PLAYFIELD.height);
  }

  ctx.save();
  ctx.strokeStyle = isFirstLight
    ? 'rgba(100, 116, 139, 0.45)'
    : isMovingShadow
    ? 'rgba(139, 92, 246, 0.32)'
    : 'rgba(51, 65, 85, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(LOGICAL_WIDTH / 2, 470, 410, Math.PI, 0, false);
  ctx.stroke();

  ctx.strokeStyle = isMovingShadow ? 'rgba(91, 33, 182, 0.3)' : 'rgba(30, 41, 59, 0.45)';
  ctx.lineWidth = 1.2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(LOGICAL_WIDTH / 2, 470, 410 - Math.abs(i) * 95, 410, 0, Math.PI, 0, false);
    ctx.stroke();
  }
  ctx.restore();

  // Observatory balcony platforms
  ctx.fillStyle = isMovingShadow ? '#120e24' : '#0f1629';
  ctx.strokeStyle = isFirstLight ? '#334155' : isMovingShadow ? '#5b21b6' : '#1e293b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(75, 145, 340, 44, 8);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(545, 145, 340, 44, 8);
  ctx.fill();
  ctx.stroke();

  // Glowing observatory beacons on platforms
  const beacons = [100, 390, 570, 860];
  for (const bx of beacons) {
    const glow = ctx.createRadialGradient(bx, 145, 2, bx, 145, 22);
    glow.addColorStop(0, isMovingShadow ? 'rgba(167, 139, 250, 0.7)' : 'rgba(251, 191, 36, 0.65)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, 145, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isMovingShadow ? '#ddd6fe' : '#fef08a';
    ctx.beginPath();
    ctx.arc(bx, 145, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMasterClock() {
  const { cx, cy, radius, state } = masterClock;
  const isSynced = state === 'synchronized';
  const isInteractive = state === 'interactive';
  const onBeat = masterBelt.state === 'on_beat';

  // Outer halo
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.6, cx, cy, radius + 18);
  halo.addColorStop(0, isSynced ? 'rgba(56, 189, 248, 0.35)' : onBeat ? 'rgba(251, 191, 36, 0.3)' : 'rgba(251, 191, 36, 0.08)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 18, 0, Math.PI * 2);
  ctx.fill();

  // Clock face
  ctx.fillStyle = isSynced ? '#0c2d48' : isInteractive ? '#1e293b' : '#0f172a';
  ctx.strokeStyle = isSynced ? '#38bdf8' : isInteractive ? '#fef08a' : onBeat ? '#fbbf24' : '#64748b';
  ctx.lineWidth = isSynced || isInteractive ? 3 : 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 12 hour tick marks
  ctx.strokeStyle = isSynced ? '#7dd3fc' : '#94a3b8';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (radius - 8), cy + Math.sin(a) * (radius - 8));
    ctx.lineTo(cx + Math.cos(a) * (radius - 3), cy + Math.sin(a) * (radius - 3));
    ctx.stroke();
  }

  // Rotating hands (fast second/beat hand + slower minute hand)
  const beatAngle = masterBelt.beatProgress * Math.PI * 2 - Math.PI / 2;
  const slowAngle = (elapsed * 0.25) % (Math.PI * 2) - Math.PI / 2;

  ctx.strokeStyle = isSynced ? '#bae6fd' : '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(slowAngle) * (radius - 20), cy + Math.sin(slowAngle) * (radius - 20));
  ctx.stroke();

  ctx.strokeStyle = isSynced ? '#38bdf8' : '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(beatAngle) * (radius - 10), cy + Math.sin(beatAngle) * (radius - 10));
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // State label
  ctx.fillStyle = isSynced ? '#38bdf8' : isInteractive ? '#fef08a' : '#cbd5e1';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`MASTER CLOCK: ${state.toUpperCase()}`, cx, cy - radius - 10);
}

function drawMasterBelt() {
  const { x, y, width, height, beatProgress, state } = masterBelt;
  const onBeat = state === 'on_beat';

  ctx.fillStyle = '#162038';
  ctx.strokeStyle = onBeat ? '#fbbf24' : '#64748b';
  ctx.lineWidth = onBeat ? 2.5 : 2;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 15);
  ctx.fill();
  ctx.stroke();

  const centerX = LOGICAL_WIDTH / 2;
  ctx.fillStyle = onBeat ? 'rgba(251, 191, 36, 0.3)' : 'rgba(251, 191, 36, 0.12)';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(centerX - 28, y - 4, 56, height + 8, 8);
  ctx.fill();
  ctx.stroke();

  const pulseX = x + beatProgress * width;
  ctx.fillStyle = onBeat ? '#fef08a' : '#f59e0b';
  ctx.beginPath();
  ctx.arc(pulseX, y + height / 2, onBeat ? 9 : 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MASTER BEAT BELT', centerX, y - 14);
}

function drawRelays() {
  relays.forEach((r) => {
    const hovered =
      r.state === 'unsynced' &&
      pointer.inside &&
      isPointInCircle(pointer.x, pointer.y, r.x, r.y, r.radius + 6);

    ctx.strokeStyle =
      r.state === 'synced'
        ? '#38bdf8'
        : r.state === 'blocked'
        ? 'rgba(100, 116, 139, 0.35)'
        : 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = r.state === 'synced' ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.radius);
    ctx.lineTo(r.x, masterBelt.y);
    ctx.stroke();

    ctx.fillStyle =
      r.state === 'synced' ? '#0c2d48' : r.state === 'blocked' ? '#0f172a' : hovered ? '#292524' : '#1e293b';
    ctx.strokeStyle =
      r.state === 'synced' ? '#38bdf8' : r.state === 'blocked' ? '#475569' : hovered ? '#fef08a' : '#fbbf24';
    ctx.lineWidth = hovered || r.state === 'synced' ? 3 : 2.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const beatAngle = masterBelt.beatProgress * Math.PI * 2 - Math.PI / 2;
    const angle = r.state === 'synced' ? beatAngle : beatAngle + r.phaseOffset * Math.PI * 2;
    ctx.strokeStyle = r.state === 'synced' ? '#bae6fd' : r.state === 'blocked' ? '#64748b' : '#fde68a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x + Math.cos(angle) * (r.radius - 7), r.y + Math.sin(angle) * (r.radius - 7));
    ctx.stroke();

    ctx.fillStyle = r.state === 'synced' ? '#38bdf8' : r.state === 'blocked' ? '#64748b' : '#f8fafc';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.id, r.x, r.y - r.radius - 10);

    // Individual relay synchronization progress arc & status
    if (r.progress > 0 && r.state !== 'synced') {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius + 5, -Math.PI / 2, -Math.PI / 2 + r.progress * Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = r.state === 'synced' ? '#38bdf8' : r.state === 'blocked' ? '#64748b' : '#cbd5e1';
    ctx.font = '600 10px system-ui, sans-serif';
    const statusLabel = r.state === 'synced' ? 'SYNCED' : r.state === 'blocked' ? 'SHADOWED' : `${Math.round(r.progress * 100)}%`;
    ctx.fillText(statusLabel, r.x, r.y + r.radius + 14);
  });
}

function drawTiltingBeamAndCrystal() {
  ctx.save();
  ctx.translate(beam.cx, beam.cy);
  if (!beam.active) ctx.globalAlpha = 0.35;

  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(-18, 28);
  ctx.lineTo(18, 28);
  ctx.lineTo(0, 4);
  ctx.closePath();
  ctx.fill();

  ctx.rotate(beam.angle);
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = beam.state === 'collapsed' ? '#ef4444' : '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-beam.length / 2, -beam.thickness / 2, beam.length, beam.thickness, 6);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.strokeRect(-crystal.safeZone, -beam.thickness / 2 - 2, crystal.safeZone * 2, beam.thickness + 4);

  if (crystal.state !== 'shattered') {
    const cy = -beam.thickness / 2 - crystal.size + crystal.fallY;
    const glow = ctx.createRadialGradient(crystal.offset, cy, 2, crystal.offset, cy, crystal.size * 2.6);
    glow.addColorStop(0, crystal.state === 'centered' ? 'rgba(56, 189, 248, 0.7)' : 'rgba(245, 158, 11, 0.7)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(crystal.offset, cy, crystal.size * 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = crystal.state === 'centered' ? '#38bdf8' : crystal.state === 'falling' ? '#ef4444' : '#f59e0b';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(crystal.offset, cy - crystal.size);
    ctx.lineTo(crystal.offset + crystal.size, cy);
    ctx.lineTo(crystal.offset, cy + crystal.size);
    ctx.lineTo(crystal.offset - crystal.size, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  ctx.fillStyle = beam.active ? '#94a3b8' : 'rgba(148, 163, 184, 0.45)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    beam.active ? 'TILTING BEAM & CRYSTAL PAYLOAD (A/D or Click Sides)' : 'CRYSTAL BEAM: INACTIVE (TUTORIAL)',
    beam.cx,
    beam.cy + 46
  );
}

function drawPenumbra() {
  if (!penumbra.active) return;
  const halfW = penumbra.width * 0.5;
  const grad = ctx.createLinearGradient(penumbra.x - halfW, 0, penumbra.x + halfW, 0);
  grad.addColorStop(0, 'rgba(4, 6, 14, 0)');
  grad.addColorStop(0.5, 'rgba(4, 6, 14, 0.68)');
  grad.addColorStop(1, 'rgba(4, 6, 14, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(PLAYFIELD.x, PLAYFIELD.y, PLAYFIELD.width, PLAYFIELD.height);
}

function drawUmbra() {
  if (!umbra.active) return;
  const grad = ctx.createRadialGradient(umbra.x, umbra.y, umbra.radius * 0.35, umbra.x, umbra.y, umbra.radius);
  grad.addColorStop(0, 'rgba(2, 4, 10, 0.88)');
  grad.addColorStop(0.75, 'rgba(4, 6, 16, 0.65)');
  grad.addColorStop(1, 'rgba(4, 6, 16, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(umbra.x, umbra.y, umbra.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(umbra.x, umbra.y, umbra.radius * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(203, 213, 225, 0.6)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UMBRA', umbra.x, umbra.y);
}

function drawHUD() {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, LOGICAL_WIDTH, HUD_HEIGHT);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, HUD_HEIGHT);
  ctx.lineTo(LOGICAL_WIDTH, HUD_HEIGHT);
  ctx.stroke();

  const syncedCount = relays.filter((r) => r.state === 'synced').length;
  const syncProgress = Math.round(
    (relays.reduce((sum, r) => sum + r.progress, 0) / relays.length) * 100
  );
  const stability =
    crystal.state === 'shattered' || crystal.state === 'falling'
      ? 0
      : Math.max(0, Math.round((1 - Math.abs(crystal.offset) / crystal.maxOffset) * 100));

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`LVL ${currentLevel}`, 16, HUD_HEIGHT / 2);

  // Relay status & Synchronization progress
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(`Relays: ${syncedCount}/${relays.length}`, 72, HUD_HEIGHT / 2);
  ctx.fillText(`Sync: ${syncProgress}%`, 158, HUD_HEIGHT / 2);

  // Stability meter
  ctx.fillText('Stability:', 235, HUD_HEIGHT / 2);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(296, HUD_HEIGHT / 2 - 7, 96, 14);
  ctx.fillStyle = stability > 60 ? '#38bdf8' : stability > 25 ? '#f59e0b' : '#ef4444';
  ctx.fillRect(296, HUD_HEIGHT / 2 - 7, (96 * stability) / 100, 14);
  ctx.strokeStyle = '#475569';
  ctx.strokeRect(296, HUD_HEIGHT / 2 - 7, 96, 14);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`${stability}%`, 398, HUD_HEIGHT / 2);

  // Timer & Score
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`Time: ${elapsed.toFixed(1)}s`, 450, HUD_HEIGHT / 2);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(`Score: ${score}`, 548, HUD_HEIGHT / 2);

  drawButton(MENU_BTN_HUD, 'Menu');
  drawButton(RETRY_BTN, 'Retry');
}

function drawInstructionsBar() {
  const y = LOGICAL_HEIGHT - INSTRUCTIONS_HEIGHT;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, y, LOGICAL_WIDTH, INSTRUCTIONS_HEIGHT);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(LOGICAL_WIDTH, y);
  ctx.stroke();

  ctx.fillStyle = gameState === 'won' ? '#38bdf8' : gameState === 'lost' ? '#f87171' : '#cbd5e1';
  ctx.font = '500 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    gameState === 'won'
      ? 'Success! All relays synchronized. Click Retry or press R to reset.'
      : gameState === 'lost'
      ? 'Crystal shattered! Click Retry or press R to reset.'
      : 'Click unshadowed relays on the center beat; use A/D (or click beam sides) to keep the crystal centered.',
    LOGICAL_WIDTH / 2,
    y + INSTRUCTIONS_HEIGHT / 2
  );
}

function drawFeedback() {
  if (feedbackTimer <= 0 || !feedbackText) return;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.beginPath();
  ctx.roundRect(LOGICAL_WIDTH / 2 - 140, 305, 280, 30, 8);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(feedbackText, LOGICAL_WIDTH / 2, 320);
}

function render() {
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  if (screen === 'menu') {
    drawMainMenu();
    return;
  }
  if (screen === 'levels') {
    drawLevelSelect();
    return;
  }
  if (screen === 'howto') {
    drawHowToPlay();
    return;
  }

  drawBackground();
  drawMasterClock();
  drawMasterBelt();
  drawRelays();
  drawTiltingBeamAndCrystal();
  drawPenumbra();
  drawUmbra();
  drawFeedback();
  drawHUD();
  drawInstructionsBar();
}

function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.1);
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

createInitialState(currentLevel);
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
requestAnimationFrame(gameLoop);
