// shots.js — deterministic staged scenes for the screenshots. Each scene is
// built from the game's own state and rendered by the game's own renderer,
// so every screenshot is a real render of the game's code: the scene only
// freezes the match at a chosen moment with fixed positions and a fixed
// animation time.

import { GOAL, PITCH, TEAMS, mulberry32 } from './config.js';
import { resetKickoff } from './match.js';

function place(state, team, slot, x, y) {
  const p = state.players.find((pl) => pl.team === team && pl.slot === slot);
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  return p;
}

function faceAll(state) {
  for (const p of state.players) {
    p.facing = TEAMS[p.team].attacks > 0 ? 0 : Math.PI;
  }
}

/**
 * Build the scene named `name` on `state` and return true. The match is
 * left in 'play' with the clock stopped at a fixed animation time, so the
 * frame renders exactly the same on every run.
 */
export function applyShot(state, name) {
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  const rng = mulberry32(name === 'cover' ? 11 : name === 'action' ? 22 : name === 'goal' ? 33 : 44);
  state.animTime = 1.7;
  state.paused = false;

  if (name === 'cover') {
    // The richest single frame: both goals, both teams spread across the
    // pitch, the ball at the centre spot, scoreboard 1-0, clock 01:07.
    state.phase = 'play';
    state.clock = 67;
    state.score = { home: 1, away: 0 };
    // Scorer numbers must be players who exist: 5-a-side squads wear 1-5.
    // #4 is the home striker (slot 3); he scored at 00:41, so the same
    // scorer and minute carry through the action and goal scenes.
    state.scorers = [{ team: 'home', name: 'SENJA FC #4', at: '00:41' }];
    resetKickoff(state, 'home');
    state.ball.owner = null;
    state.ball.x = cx;
    state.ball.y = cy;
    state.ball.vx = 0;
    state.ball.vy = 0;
    // Spread the teams into a live midfield shape.
    place(state, 'home', 1, PITCH.x + 300, PITCH.y + 130);
    place(state, 'home', 2, PITCH.x + 330, PITCH.y + 430);
    place(state, 'home', 3, cx - 190, PITCH.y + 190);
    place(state, 'home', 4, cx - 120, PITCH.y + 390);
    place(state, 'away', 1, PITCH.x + 800, PITCH.y + 150);
    place(state, 'away', 2, PITCH.x + 760, PITCH.y + 420);
    place(state, 'away', 3, cx + 150, PITCH.y + 200);
    place(state, 'away', 4, cx + 230, PITCH.y + 360);
    const gkHome = place(state, 'home', 0, PITCH.x + 42, cy);
    const gkAway = place(state, 'away', 0, PITCH.x + PITCH.w - 42, cy);
    gkHome.facing = 0;
    gkAway.facing = Math.PI;
    state.controlled = state.players.find((p) => p.team === 'home' && p.slot === 3);
    state.lastEvent = 'SENJA FC lead 1-0 — the derby is alive.';
    state.crowdExcite = 0.25;
    return true;
  }

  if (name === 'action') {
    // A shot in flight: the striker has just struck it, the ball rises
    // toward the far goal, the keeper dives.
    state.phase = 'play';
    state.clock = 83;
    state.score = { home: 1, away: 0 };
    state.scorers = [{ team: 'home', name: 'SENJA FC #4', at: '00:41' }];
    resetKickoff(state, 'home');
    const striker = place(state, 'home', 3, PITCH.x + PITCH.w - 340, cy - 60);
    striker.facing = 0;
    place(state, 'home', 4, PITCH.x + PITCH.w - 420, cy + 120);
    place(state, 'home', 1, PITCH.x + 520, PITCH.y + 160);
    place(state, 'home', 2, PITCH.x + 560, PITCH.y + 430);
    place(state, 'away', 1, PITCH.x + PITCH.w - 260, cy - 130);
    place(state, 'away', 2, PITCH.x + PITCH.w - 300, cy + 150);
    place(state, 'away', 3, PITCH.x + 700, PITCH.y + 190);
    place(state, 'away', 4, PITCH.x + 660, PITCH.y + 400);
    const gk = place(state, 'away', 0, PITCH.x + PITCH.w - 46, cy + 26);
    gk.facing = Math.PI;
    place(state, 'home', 0, PITCH.x + 42, cy);
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.w - 250;
    state.ball.y = cy - 40;
    state.ball.z = 26;
    state.ball.vx = 760;
    state.ball.vy = 40;
    state.ball.vz = 120;
    state.ball.lastTouch = striker;
    state.controlled = striker;
    state.shotCharge = 0.9;
    state.shotCharging = true; // show the SHOT POWER bar above the striker
    state.lastEvent = 'Shot! SENJA #4 strikes at goal.';
    state.shake = 0;
    return true;
  }

  if (name === 'goal') {
    // The celebration: GOAL banner, confetti, the crowd on its feet.
    state.phase = 'goal';
    state.phaseTimer = 2.2;
    state.clock = 96;
    state.score = { home: 2, away: 0 };
    state.scorers = [
      { team: 'home', name: 'SENJA FC #4', at: '00:41' },
      { team: 'home', name: 'SENJA FC #5', at: '01:36' },
    ];
    state.goalBanner = 'GOAL! SENJA FC';
    state.crowdExcite = 1;
    resetKickoff(state, 'home');
    // Scorers run to the corner; the keeper is beaten on the turf.
    place(state, 'home', 3, PITCH.x + PITCH.w - 90, PITCH.y + 90);
    place(state, 'home', 4, PITCH.x + PITCH.w - 150, PITCH.y + 130);
    place(state, 'home', 1, PITCH.x + PITCH.w - 260, PITCH.y + 200);
    place(state, 'home', 2, PITCH.x + 700, PITCH.y + 430);
    place(state, 'away', 0, PITCH.x + PITCH.w - 60, cy + 40);
    place(state, 'away', 1, PITCH.x + PITCH.w - 200, cy - 160);
    place(state, 'away', 2, PITCH.x + 760, cy + 170);
    place(state, 'away', 3, PITCH.x + 640, PITCH.y + 180);
    place(state, 'away', 4, PITCH.x + 620, PITCH.y + 390);
    place(state, 'home', 0, PITCH.x + 42, cy);
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.w + 12;
    state.ball.y = cy + 10;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.confetti = [];
    for (let i = 0; i < 90; i++) {
      state.confetti.push({
        x: PITCH.x + PITCH.w - 200 + rng() * 420,
        y: PITCH.y + 40 + rng() * 260,
        vx: (rng() - 0.5) * 120,
        vy: 40 + rng() * 90,
        color: ['#ffd166', '#ff7a1a', '#1f6bff', '#ffffff', '#ef476f'][Math.floor(rng() * 5)],
        size: 3 + rng() * 4,
        rot: rng() * Math.PI * 2,
        vr: (rng() - 0.5) * 9,
      });
    }
    state.lastEvent = 'GOAL — SENJA FC #5 scores for SENJA FC!';
    state.shake = 0;
    return true;
  }

  if (name === 'fulltime') {
    // The final whistle: full-time overlay over the settled pitch.
    state.phase = 'fulltime';
    state.clock = 120;
    state.score = { home: 2, away: 1 };
    state.scorers = [
      { team: 'home', name: 'SENJA FC #4', at: '00:41' },
      { team: 'away', name: 'BIRU LAUT #4', at: '01:12' },
      { team: 'home', name: 'SENJA FC #5', at: '01:36' },
    ];
    state.stats = { passes: 14, shots: 9, tackles: 6, goals: 3 };
    state.lastEvent = 'Full time — SENJA FC win the Senja Cup!';
    resetKickoff(state, 'home');
    faceAll(state);
    state.ball.owner = null;
    state.ball.x = cx;
    state.ball.y = cy;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.crowdExcite = 0.4;
    return true;
  }

  return false;
}
