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

const RETRY_BTN = {
  x: LOGICAL_WIDTH - 106,
  y: 10,
  width: 90,
  height: 28,
};

// Pointer & keyboard state
const pointer = {
  x: LOGICAL_WIDTH / 2,
  y: LOGICAL_HEIGHT / 2,
  inside: false,
  down: false,
};

const keys = {
  left: false,
  right: false,
};

// Game state
let elapsed = 0;
let lastTime = 0;
let gameState = 'playing'; // 'playing' | 'won' | 'lost'
let feedbackText = '';
let feedbackTimer = 0;

// Interactive objects (each with position, shape, and state)
let masterBelt = null;
let relays = [];
let beam = null;
let crystal = null;
let penumbra = null;

function createInitialState() {
  elapsed = 0;
  gameState = 'playing';
  feedbackText = '';
  feedbackTimer = 0;

  masterBelt = {
    x: 190,
    y: 248,
    width: 580,
    height: 30,
    beatPeriod: 1.6,
    beatTolerance: 0.22,
    beatProgress: 0,
    state: 'idle', // 'idle' | 'on_beat'
  };

  relays = [
    { id: 'R1', x: 180, y: 155, radius: 26, phaseOffset: 0.2, state: 'unsynced' },
    { id: 'R2', x: 350, y: 125, radius: 26, phaseOffset: 0.45, state: 'unsynced' },
    { id: 'R3', x: 610, y: 125, radius: 26, phaseOffset: 0.7, state: 'unsynced' },
    { id: 'R4', x: 780, y: 155, radius: 26, phaseOffset: 0.85, state: 'unsynced' },
  ];

  beam = {
    cx: LOGICAL_WIDTH / 2,
    cy: 405,
    length: 320,
    thickness: 14,
    angle: 0.03,
    angularVelocity: 0,
    maxAngle: 0.32,
    state: 'balanced', // 'balanced' | 'tilting' | 'collapsed'
  };

  crystal = {
    offset: 0, // position along beam (-length/2 .. +length/2)
    velocity: 0,
    size: 13, // diamond half-size
    safeZone: 32,
    maxOffset: 145,
    state: 'centered', // 'centered' | 'drifting' | 'shattered'
  };

  penumbra = {
    x: -140,
    width: 190,
    speed: 68,
    state: 'creeping',
  };
}

function resizeCanvas() {
  const scale = Math.min(
    window.innerWidth / LOGICAL_WIDTH,
    window.innerHeight / LOGICAL_HEIGHT
  );
  const displayWidth = Math.floor(LOGICAL_WIDTH * scale);
  const displayHeight = Math.floor(LOGICAL_HEIGHT * scale);

  canvas.width = LOGICAL_WIDTH;
  canvas.height = LOGICAL_HEIGHT;
  canvas.style.width = `${displayWidth}px`;
  canvas.style.height = `${displayHeight}px`;
}

function mapPointerToLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) {
    return { x: 0, y: 0 };
  }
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
  return Math.abs(x - penumbra.x) <= penumbra.width * 0.5;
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

  if (isPointInRect(pos.x, pos.y, RETRY_BTN)) {
    createInitialState();
    return;
  }

  if (gameState !== 'playing') return;

  // Check relay clicks
  for (const r of relays) {
    if (r.state !== 'synced' && isPointInCircle(pos.x, pos.y, r.x, r.y, r.radius + 6)) {
      if (isInPenumbra(r.x)) {
        showFeedback(`${r.id} shadowed by penumbra!`);
        return;
      }
      if (masterBelt.state === 'on_beat') {
        r.state = 'synced';
        showFeedback(`${r.id} Synchronized!`);
        if (relays.every((relay) => relay.state === 'synced')) {
          gameState = 'won';
          showFeedback('All Relays Synchronized!', 2.5);
        }
      } else {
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
  if (e.key === 'r' || e.key === 'R') createInitialState();
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
});

function update(dt) {
  if (feedbackTimer > 0) {
    feedbackTimer = Math.max(0, feedbackTimer - dt);
  }

  if (gameState !== 'playing') return;

  elapsed += dt;

  // Update master beat
  masterBelt.beatProgress = (elapsed % masterBelt.beatPeriod) / masterBelt.beatPeriod;
  const onBeat =
    masterBelt.beatProgress <= masterBelt.beatTolerance ||
    masterBelt.beatProgress >= 1 - masterBelt.beatTolerance;
  masterBelt.state = onBeat ? 'on_beat' : 'idle';

  // Update creeping solar penumbra
  penumbra.x += penumbra.speed * dt;
  if (penumbra.x - penumbra.width * 0.5 > LOGICAL_WIDTH) {
    penumbra.x = -penumbra.width * 0.5;
  }

  // Update relay shadow state
  for (const r of relays) {
    if (r.state !== 'synced') {
      r.state = isInPenumbra(r.x) ? 'blocked' : 'unsynced';
    }
  }

  // Beam control input (keyboard or pointer hold on left/right side of beam)
  let tiltInput = 0;
  if (keys.left) tiltInput -= 1;
  if (keys.right) tiltInput += 1;
  if (pointer.down && pointer.y > 320 && pointer.y < PLAYFIELD.y + PLAYFIELD.height) {
    tiltInput += pointer.x < beam.cx ? -1 : 1;
  }

  // Penumbra dampens beam control if beam center is shadowed
  const controlStrength = isInPenumbra(beam.cx) ? 0.35 : 1.0;

  // Gentle solar disturbance + player counter-tilt
  const disturbance = Math.sin(elapsed * 1.1) * 0.14;
  beam.angularVelocity += (tiltInput * 0.9 * controlStrength + disturbance - beam.angle * 1.4) * dt;
  beam.angularVelocity *= 0.92;
  beam.angle = Math.max(-beam.maxAngle, Math.min(beam.maxAngle, beam.angle + beam.angularVelocity * dt));
  beam.state = Math.abs(beam.angle) > 0.08 ? 'tilting' : 'balanced';

  // Crystal physics on the tilting beam
  crystal.velocity += Math.sin(beam.angle) * 260 * dt;
  crystal.velocity *= 0.985;
  crystal.offset += crystal.velocity * dt;

  if (Math.abs(crystal.offset) > crystal.maxOffset) {
    crystal.state = 'shattered';
    beam.state = 'collapsed';
    gameState = 'lost';
    showFeedback('Crystal Payload Shattered!', 2.5);
  } else if (Math.abs(crystal.offset) <= crystal.safeZone) {
    crystal.state = 'centered';
  } else {
    crystal.state = 'drifting';
  }
}

function drawBackground() {
  const skyGrad = ctx.createLinearGradient(0, PLAYFIELD.y, 0, PLAYFIELD.y + PLAYFIELD.height);
  skyGrad.addColorStop(0, '#060812');
  skyGrad.addColorStop(1, '#0b1020');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(PLAYFIELD.x, PLAYFIELD.y, PLAYFIELD.width, PLAYFIELD.height);

  // Observatory dome arch & ribs
  ctx.save();
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(LOGICAL_WIDTH / 2, 470, 410, Math.PI, 0, false);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
  ctx.lineWidth = 1.2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(LOGICAL_WIDTH / 2, 470, 410 - Math.abs(i) * 95, 410, 0, Math.PI, 0, false);
    ctx.stroke();
  }
  ctx.restore();

  // Observatory balconies
  ctx.fillStyle = '#0f1629';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(75, 145, 340, 44, 8);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(545, 145, 340, 44, 8);
  ctx.fill();
  ctx.stroke();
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
    ctx.lineTo(
      r.x + Math.cos(angle) * (r.radius - 7),
      r.y + Math.sin(angle) * (r.radius - 7)
    );
    ctx.stroke();

    ctx.fillStyle = r.state === 'synced' ? '#38bdf8' : r.state === 'blocked' ? '#64748b' : '#f8fafc';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.id, r.x, r.y - r.radius - 10);
  });
}

function drawTiltingBeamAndCrystal() {
  ctx.save();
  ctx.translate(beam.cx, beam.cy);

  // Fulcrum
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(-18, 28);
  ctx.lineTo(18, 28);
  ctx.lineTo(0, 4);
  ctx.closePath();
  ctx.fill();

  // Tilting beam
  ctx.rotate(beam.angle);
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = beam.state === 'collapsed' ? '#ef4444' : '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-beam.length / 2, -beam.thickness / 2, beam.length, beam.thickness, 6);
  ctx.fill();
  ctx.stroke();

  // Center safe zone
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.strokeRect(-crystal.safeZone, -beam.thickness / 2 - 2, crystal.safeZone * 2, beam.thickness + 4);

  // Fragile crystal payload
  if (crystal.state !== 'shattered') {
    ctx.fillStyle = crystal.state === 'centered' ? '#38bdf8' : '#f59e0b';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(crystal.offset, -beam.thickness / 2 - crystal.size * 2);
    ctx.lineTo(crystal.offset + crystal.size, -beam.thickness / 2 - crystal.size);
    ctx.lineTo(crystal.offset, -beam.thickness / 2);
    ctx.lineTo(crystal.offset - crystal.size, -beam.thickness / 2 - crystal.size);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TILTING BEAM & CRYSTAL PAYLOAD (A/D or Click Sides)', beam.cx, beam.cy + 46);
}

function drawPenumbra() {
  const halfW = penumbra.width * 0.5;
  const grad = ctx.createLinearGradient(penumbra.x - halfW, 0, penumbra.x + halfW, 0);
  grad.addColorStop(0, 'rgba(4, 6, 14, 0)');
  grad.addColorStop(0.5, 'rgba(4, 6, 14, 0.68)');
  grad.addColorStop(1, 'rgba(4, 6, 14, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(PLAYFIELD.x, PLAYFIELD.y, PLAYFIELD.width, PLAYFIELD.height);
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

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ECLIPSE CHRONOGRAPH', 18, HUD_HEIGHT / 2);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(
    `Relays: ${syncedCount}/${relays.length}   |   Crystal: ${crystal.state.toUpperCase()}`,
    255,
    HUD_HEIGHT / 2
  );

  const hovered = pointer.inside && isPointInRect(pointer.x, pointer.y, RETRY_BTN);
  ctx.fillStyle = hovered ? '#334155' : '#1e293b';
  ctx.strokeStyle = hovered ? '#38bdf8' : '#475569';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(RETRY_BTN.x, RETRY_BTN.y, RETRY_BTN.width, RETRY_BTN.height, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Retry', RETRY_BTN.x + RETRY_BTN.width / 2, RETRY_BTN.y + RETRY_BTN.height / 2);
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

  drawBackground();
  drawMasterBelt();
  drawRelays();
  drawTiltingBeamAndCrystal();
  drawPenumbra();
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

createInitialState();
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
requestAnimationFrame(gameLoop);
