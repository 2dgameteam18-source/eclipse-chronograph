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
  down: false,
};

let elapsed = 0;
let lastTime = 0;

// Playfield layout entities (Phase 2: static/ambient layout)
const relays = [
  { id: 'R1', x: 170, y: 155, radius: 22, phase: 0.15, synced: false },
  { id: 'R2', x: 330, y: 120, radius: 22, phase: 0.45, synced: true },
  { id: 'R3', x: 630, y: 120, radius: 22, phase: 0.75, synced: false },
  { id: 'R4', x: 790, y: 155, radius: 22, phase: 0.35, synced: false },
];

const masterBelt = {
  x: 190,
  y: 235,
  width: 580,
  height: 28,
};

const beam = {
  cx: LOGICAL_WIDTH / 2,
  cy: 390,
  length: 340,
  angle: 0.04, // slight tilt
  crystalOffset: 0, // centered
};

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
  const x = ((clientX - rect.left) / rect.width) * LOGICAL_WIDTH;
  const y = ((clientY - rect.top) / rect.height) * LOGICAL_HEIGHT;
  return { x, y };
}

function isPointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.width && py >= r.y && py <= r.y + r.height;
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
  pointer.down = true;

  if (isPointInRect(pos.x, pos.y, RETRY_BTN)) {
    elapsed = 0;
  }
});

canvas.addEventListener('pointerup', () => {
  pointer.down = false;
});

function update(dt) {
  elapsed += dt;
  // Gentle ambient oscillation for the tilting beam preview
  beam.angle = Math.sin(elapsed * 0.8) * 0.05;
}

function drawObservatoryDome() {
  // Deep sky inside dome
  const skyGrad = ctx.createLinearGradient(0, PLAYFIELD.y, 0, PLAYFIELD.y + PLAYFIELD.height);
  skyGrad.addColorStop(0, '#090d1a');
  skyGrad.addColorStop(1, '#12192e');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(PLAYFIELD.x, PLAYFIELD.y, PLAYFIELD.width, PLAYFIELD.height);

  // Observatory dome arch
  ctx.save();
  ctx.strokeStyle = '#26334d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(LOGICAL_WIDTH / 2, 470, 410, Math.PI, 0, false);
  ctx.stroke();

  // Inner dome ribs
  ctx.strokeStyle = 'rgba(56, 78, 117, 0.35)';
  ctx.lineWidth = 1.5;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(LOGICAL_WIDTH / 2, 470, 410 - Math.abs(i) * 95, 410, 0, Math.PI, 0, false);
    ctx.stroke();
  }
  ctx.restore();

  // Observatory dome balconies (left & right tiered platforms)
  ctx.fillStyle = '#182238';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;

  // Left balcony
  ctx.beginPath();
  ctx.roundRect(70, 145, 310, 46, 8);
  ctx.fill();
  ctx.stroke();

  // Right balcony
  ctx.beginPath();
  ctx.roundRect(580, 145, 310, 46, 8);
  ctx.fill();
  ctx.stroke();
}

function drawCreepingPenumbra() {
  // Sweeping solar penumbra shadow band across the playfield
  const sweepX = ((elapsed * 36) % (LOGICAL_WIDTH + 260)) - 130;
  const grad = ctx.createLinearGradient(sweepX - 110, 0, sweepX + 110, 0);
  grad.addColorStop(0, 'rgba(5, 7, 15, 0)');
  grad.addColorStop(0.5, 'rgba(5, 7, 15, 0.62)');
  grad.addColorStop(1, 'rgba(5, 7, 15, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(PLAYFIELD.x, PLAYFIELD.y, PLAYFIELD.width, PLAYFIELD.height);
}

function drawMasterBelt() {
  const { x, y, width, height } = masterBelt;
  ctx.fillStyle = '#141c2f';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 14);
  ctx.fill();
  ctx.stroke();

  // Timing notches along the master belt
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  for (let nx = x + 24; nx < x + width - 16; nx += 32) {
    ctx.beginPath();
    ctx.moveTo(nx, y + 5);
    ctx.lineTo(nx, y + height - 5);
    ctx.stroke();
  }

  // Sync pulse marker
  const pulseX = x + 20 + ((elapsed * 120) % (width - 40));
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(pulseX, y + height / 2, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MASTER CHRONOGRAPH BELT', LOGICAL_WIDTH / 2, y - 8);
}

function drawRelays() {
  relays.forEach((r) => {
    // Connector line to master belt
    ctx.strokeStyle = r.synced ? 'rgba(56, 189, 248, 0.5)' : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + r.radius);
    ctx.lineTo(r.x, masterBelt.y);
    ctx.stroke();

    // Relay dial
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = r.synced ? '#38bdf8' : '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Relay hand
    const angle = r.phase * Math.PI * 2 + elapsed * 0.8;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x + Math.cos(angle) * (r.radius - 6), r.y + Math.sin(angle) * (r.radius - 6));
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.id, r.x, r.y - r.radius - 7);
  });
}

function drawTiltingBeamAndCrystal() {
  ctx.save();
  ctx.translate(beam.cx, beam.cy);

  // Fulcrum base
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
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-beam.length / 2, -7, beam.length, 14, 6);
  ctx.fill();
  ctx.stroke();

  // Center target zone
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.strokeRect(-24, -9, 48, 18);

  // Fragile crystal payload
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(beam.crystalOffset, -28);
  ctx.lineTo(beam.crystalOffset + 12, -14);
  ctx.lineTo(beam.crystalOffset, -2);
  ctx.lineTo(beam.crystalOffset - 12, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TILTING BEAM & CRYSTAL PAYLOAD', beam.cx, beam.cy + 48);
}

function drawHUD() {
  // Top reserved bar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, LOGICAL_WIDTH, HUD_HEIGHT);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, HUD_HEIGHT);
  ctx.lineTo(LOGICAL_WIDTH, HUD_HEIGHT);
  ctx.stroke();

  // Title & status
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ECLIPSE CHRONOGRAPH', 18, HUD_HEIGHT / 2);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 13px system-ui, sans-serif';
  ctx.fillText('Relays: 1/4 Synced   |   Crystal: Centered', 250, HUD_HEIGHT / 2);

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

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'Instructions: Synchronize staggered balcony relays to the master belt while keeping the crystal centered. Time adjustments around creeping solar penumbras.',
    LOGICAL_WIDTH / 2,
    y + INSTRUCTIONS_HEIGHT / 2
  );
}

function render() {
  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  drawObservatoryDome();
  drawMasterBelt();
  drawRelays();
  drawTiltingBeamAndCrystal();
  drawCreepingPenumbra();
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

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
requestAnimationFrame(gameLoop);
