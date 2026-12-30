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

// Pointer state in logical coordinates
const pointer = {
  x: LOGICAL_WIDTH / 2,
  y: LOGICAL_HEIGHT / 2,
  inside: false,
};

let elapsed = 0;
let lastTime = 0;
let firstSuccessAchieved = false;
let feedbackText = '';
let feedbackTimer = 0;

// Master beat cycle (1.6 seconds per beat)
const BEAT_PERIOD = 1.6;
const BEAT_TOLERANCE = 0.22; // +/- normalized window around beat

// Usable staggered relays (high-contrast interactive objects)
let relays = [];

const masterBelt = {
  x: 190,
  y: 250,
  width: 580,
  height: 30,
};

// Later hazards (inactive in controlled tutorial room)
const beam = {
  cx: LOGICAL_WIDTH / 2,
  cy: 405,
  length: 300,
};

function resetTutorial() {
  elapsed = 0;
  firstSuccessAchieved = false;
  feedbackText = '';
  feedbackTimer = 0;
  relays = [
    { id: 'R1', x: 180, y: 155, radius: 26, phaseOffset: 0.2, synced: false },
    { id: 'R2', x: 350, y: 125, radius: 26, phaseOffset: 0.45, synced: false },
    { id: 'R3', x: 610, y: 125, radius: 26, phaseOffset: 0.7, synced: false },
    { id: 'R4', x: 780, y: 155, radius: 26, phaseOffset: 0.85, synced: false },
  ];
}

/**
 * Fit the 960x540 logical canvas to the window while preserving 16:9 aspect ratio.
 */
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

/**
 * Map client pointer coordinates to logical 960x540 canvas coordinates
 * using the canvas bounding rectangle.
 */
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

function getBeatProgress() {
  return (elapsed % BEAT_PERIOD) / BEAT_PERIOD;
}

function isOnMasterBeat() {
  const p = getBeatProgress();
  return p <= BEAT_TOLERANCE || p >= 1 - BEAT_TOLERANCE;
}

canvas.addEventListener('pointermove', (e) => {
  const pos = mapPointerToLogical(e.clientX, e.clientY);
  pointer.x = pos.x;
  pointer.y = pos.y;
  pointer.inside = true;
});

canvas.addEventListener('pointerleave', () => {
  pointer.inside = false;
});

canvas.addEventListener('pointerdown', (e) => {
  const pos = mapPointerToLogical(e.clientX, e.clientY);
  pointer.x = pos.x;
  pointer.y = pos.y;

  if (isPointInRect(pos.x, pos.y, RETRY_BTN)) {
    resetTutorial();
    return;
  }

  for (const r of relays) {
    if (!r.synced && isPointInCircle(pos.x, pos.y, r.x, r.y, r.radius + 6)) {
      if (isOnMasterBeat()) {
        r.synced = true;
        firstSuccessAchieved = true;
        feedbackText = `${r.id} Synchronized!`;
        feedbackTimer = 1.1;
      } else {
        feedbackText = 'Wait for the center beat!';
        feedbackTimer = 0.9;
      }
      break;
    }
  }
});

function update(dt) {
  elapsed += dt;
  if (feedbackTimer > 0) {
    feedbackTimer = Math.max(0, feedbackTimer - dt);
  }
}

/**
 * Low-contrast muted background: observatory dome, stars, and dormant balconies.
 */
function drawBackground() {
  const skyGrad = ctx.createLinearGradient(0, PLAYFIELD.y, 0, PLAYFIELD.y + PLAYFIELD.height);
  skyGrad.addColorStop(0, '#060812');
  skyGrad.addColorStop(1, '#0b1020');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(PLAYFIELD.x, PLAYFIELD.y, PLAYFIELD.width, PLAYFIELD.height);

  // Subtle background stars
  ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
  const stars = [
    [120, 85], [240, 70], [410, 90], [560, 75], [710, 88], [840, 100],
    [150, 210], [810, 215], [480, 130], [290, 195], [670, 195],
  ];
  for (const [sx, sy] of stars) {
    ctx.beginPath();
    ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Muted observatory dome arch & ribs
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

  // Low-contrast observatory balconies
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

  // Dormant / inactive hazard indicator (Penumbra & Crystal Beam)
  ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
  ctx.font = '500 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SOLAR PENUMBRA: INACTIVE (TUTORIAL)', LOGICAL_WIDTH / 2, 72);
}

/**
 * High-contrast usable Master Chronograph Belt.
 */
function drawMasterBelt() {
  const { x, y, width, height } = masterBelt;
  const onBeat = isOnMasterBeat();

  ctx.fillStyle = '#162038';
  ctx.strokeStyle = onBeat ? '#fbbf24' : '#64748b';
  ctx.lineWidth = onBeat ? 2.5 : 2;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 15);
  ctx.fill();
  ctx.stroke();

  // Center beat target zone
  const centerX = LOGICAL_WIDTH / 2;
  ctx.fillStyle = onBeat ? 'rgba(251, 191, 36, 0.3)' : 'rgba(251, 191, 36, 0.12)';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(centerX - 28, y - 4, 56, height + 8, 8);
  ctx.fill();
  ctx.stroke();

  // Moving beat pulse
  const progress = getBeatProgress();
  const pulseX = x + progress * width;
  ctx.fillStyle = onBeat ? '#fef08a' : '#f59e0b';
  ctx.beginPath();
  ctx.arc(pulseX, y + height / 2, onBeat ? 9 : 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MASTER BEAT BELT', centerX, y - 14);
}

/**
 * High-contrast usable Staggered Relays.
 */
function drawRelays() {
  const onBeat = isOnMasterBeat();

  relays.forEach((r, idx) => {
    const hovered =
      !r.synced &&
      pointer.inside &&
      isPointInCircle(pointer.x, pointer.y, r.x, r.y, r.radius + 6);

    // Connector line to master belt
    ctx.strokeStyle = r.synced ? '#38bdf8' : 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = r.synced ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.radius);
    ctx.lineTo(r.x, masterBelt.y);
    ctx.stroke();

    // Relay body (high contrast)
    ctx.fillStyle = r.synced ? '#0c2d48' : hovered ? '#292524' : '#1e293b';
    ctx.strokeStyle = r.synced ? '#38bdf8' : hovered ? '#fef08a' : '#fbbf24';
    ctx.lineWidth = hovered || r.synced ? 3 : 2.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Relay hand (aligned to master beat when synced, staggered otherwise)
    const beatAngle = getBeatProgress() * Math.PI * 2 - Math.PI / 2;
    const angle = r.synced ? beatAngle : beatAngle + r.phaseOffset * Math.PI * 2;
    ctx.strokeStyle = r.synced ? '#bae6fd' : '#fde68a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(
      r.x + Math.cos(angle) * (r.radius - 7),
      r.y + Math.sin(angle) * (r.radius - 7)
    );
    ctx.stroke();

    // Label
    ctx.fillStyle = r.synced ? '#38bdf8' : '#f8fafc';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.id, r.x, r.y - r.radius - 10);

    // First interaction hint (removed after first success)
    if (idx === 0 && !firstSuccessAchieved && !r.synced) {
      ctx.fillStyle = onBeat ? '#fef08a' : '#fbbf24';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText('Click relay on the beat', r.x, r.y + r.radius + 18);
    }
  });
}

/**
 * Inactive crystal pedestal (kept dormant in tutorial room).
 */
function drawInactiveCrystalPedestal() {
  ctx.save();
  ctx.translate(beam.cx, beam.cy);
  ctx.globalAlpha = 0.35;

  // Fulcrum
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(-16, 24);
  ctx.lineTo(16, 24);
  ctx.lineTo(0, 4);
  ctx.closePath();
  ctx.fill();

  // Level beam
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-beam.length / 2, -6, beam.length, 12, 5);
  ctx.fill();
  ctx.stroke();

  // Dormant crystal
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(10, -12);
  ctx.lineTo(0, -2);
  ctx.lineTo(-10, -12);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.font = '500 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CRYSTAL BEAM: LOCKED (TUTORIAL)', beam.cx, beam.cy + 42);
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

  const syncedCount = relays.filter((r) => r.synced).length;

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ECLIPSE CHRONOGRAPH — TUTORIAL', 18, HUD_HEIGHT / 2);

  ctx.fillStyle = syncedCount === relays.length ? '#38bdf8' : '#cbd5e1';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(`Relays Synced: ${syncedCount}/${relays.length}`, 340, HUD_HEIGHT / 2);

  // Retry button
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

  const allSynced = relays.every((r) => r.synced);
  ctx.fillStyle = allSynced ? '#38bdf8' : '#cbd5e1';
  ctx.font = '500 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    allSynced
      ? 'Tutorial Complete! All relays synchronized to the master beat. Click Retry to practice again.'
      : 'Tutorial: Click each staggered relay when the amber pulse enters the center beat zone.',
    LOGICAL_WIDTH / 2,
    y + INSTRUCTIONS_HEIGHT / 2
  );
}

function drawFeedback() {
  if (feedbackTimer <= 0 || !feedbackText) return;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.beginPath();
  ctx.roundRect(LOGICAL_WIDTH / 2 - 120, 305, 240, 30, 8);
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
  drawInactiveCrystalPedestal();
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

resetTutorial();
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
requestAnimationFrame(gameLoop);
