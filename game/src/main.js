// main.js — boots Senja Cup: canvas scaling, the fixed-step game loop, menu
// keys, and the deterministic screenshot scenes (?shot=cover|action|goal|
// fulltime). The game runs offline from these static files only.

import { VIEW } from './config.js';
import { createMatch, handleMenuKeys, updateMatch } from './match.js';
import { draw } from './render.js';
import { applyShot } from './shots.js';
import { attachInput, consumeFrame, mouse } from './input.js';
import { isMuted, setMuted, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const matchSeconds = Number(params.get('seconds') || 0) || undefined;
const mutedParam = params.get('mute') === '1';

const state = createMatch(matchSeconds);
if (mutedParam) setMuted(true);

/** Map a browser pixel to a logical 1280x800 coordinate. */
function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const scale = Math.min(canvas.width / VIEW.w, canvas.height / VIEW.h);
  const ox = (canvas.width - VIEW.w * scale) / 2;
  const oy = (canvas.height - VIEW.h * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  return { scale, ox, oy, dpr };
}

let view = fitCanvas();
window.addEventListener('resize', () => {
  view = fitCanvas();
});

function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = ((clientX - rect.left) / rect.width) * canvas.width;
  const y = ((clientY - rect.top) / rect.height) * canvas.height;
  return { x: (x - view.ox) / view.scale, y: (y - view.oy) / view.scale };
}

attachInput(canvas, toLogical);

function announce() {
  if (!statusEl) return;
  const phase = state.paused ? 'paused' : state.phase;
  statusEl.textContent =
    `Senja Cup, ${phase}. SENJA FC ${state.score.home}, BIRU LAUT ${state.score.away}. ` +
    `${state.lastEvent || ''}`;
}

// Screenshot scenes freeze the match: one fixed frame, rendered by the
// same code the player sees, so the shot is a real render, not a mock-up.
// The render loop keeps running (the compositor needs frames for a
// screenshot) but the match never advances: animTime stays fixed, so every
// frame is byte-identical.
let frozen = false;
if (shotName && applyShot(state, shotName)) {
  frozen = true;
  document.title = `Senja Cup — ${shotName}`;
}

// Title-screen buttons are clickable: a click on the KICK OFF / PLAY
// AGAIN button starts the match (the button spans the middle of the screen).
canvas.addEventListener('click', () => {
  unlockAudio();
  if (state.phase === 'title' || state.phase === 'fulltime') {
    if (mouse.y > 380 && mouse.y < 500) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    }
  }
});
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });

let last = performance.now();
let announcedAt = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (!frozen) {
    const menuResult = handleMenuKeys(state);
    if (menuResult === 'mute') {
      setMuted(!isMuted());
      state.lastEvent = isMuted() ? 'Sound muted (M to unmute).' : 'Sound on.';
    }
    updateMatch(state, dt);
    if (now - announcedAt > 1000) {
      announcedAt = now;
      announce();
    }
    consumeFrame();
  }
  draw(ctx, state);
}

requestAnimationFrame(frame);

// A small debug hook for automated play-tests: the state, plus helpers to
// start a match and to force a goal. It changes nothing the player sees.
window.__senja = {
  state,
  start() {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  },
  goal(team) {
    state.score[team] += 1;
    state.stats.goals += 1;
  },
};
