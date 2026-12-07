// config.js — every tunable number for Senja Cup lives here, so the rest of
// the game reads plain constants instead of magic numbers.
//
// Senja Cup is a 5-a-side arcade soccer match played at dusk under
// floodlights: SENJA FC (sunset orange) attacks right, BIRU LAUT (sea blue)
// attacks left. One match lasts MATCH_SECONDS of game clock.

export const VIEW = { w: 1280, h: 800 };

// The pitch sits between the two stands. The stands are drawn above and
// below it; the scoreboard banner hangs over the top stand.
export const PITCH = { x: 64, y: 104, w: 1152, h: 560 };
export const GOAL = { half: 62, depth: 30, post: 5 };

export const MATCH_SECONDS = 120; // two-minute matches: short, tense, replayable
export const GOAL_CELEBRATION_SECONDS = 3.5;
export const KICKOFF_FREEZE_SECONDS = 0.9;

export const PLAYER_RADIUS = 17;
export const BALL_RADIUS = 9;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'SENJA FC',
    short: 'SEN',
    shirt: '#ff7a1a',
    shirtDark: '#c85a00',
    trim: '#fff3e0',
    shorts: '#5c2400',
    attacks: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'BIRU LAUT',
    short: 'BIR',
    shirt: '#1f6bff',
    shirtDark: '#1448b8',
    trim: '#dbeafe',
    shorts: '#0b2a6b',
    attacks: -1, // attacks the left-hand goal
  },
};

// Formation anchors, as fractions of the pitch, from the team's own goal
// (0 = own goal line, 1 = opponent goal line). Index 0 is the goalkeeper.
export const FORMATION = [
  { x: 0.045, y: 0.5, role: 'gk' },
  { x: 0.26, y: 0.26, role: 'df' },
  { x: 0.26, y: 0.74, role: 'df' },
  { x: 0.47, y: 0.32, role: 'fw' },
  { x: 0.47, y: 0.68, role: 'fw' },
];

export const TUNING = {
  walkSpeed: 235,
  sprintSpeed: 335,
  accel: 1700,
  friction: 0.86, // per-second velocity retention while coasting, applied as pow
  staminaMax: 100,
  sprintDrain: 26, // stamina per second while sprinting
  staminaRegen: 13, // stamina per second while not sprinting
  tiredBelow: 25, // under this stamina a player runs 25% slower
  ballFriction: 0.9, // exponential damping per second on a free ball
  ballMaxSpeed: 980,
  passSpeed: 430,
  shotMinSpeed: 560,
  shotMaxSpeed: 940,
  shotChargeSeconds: 0.75,
  stealPressSeconds: 0.45, // how long a tackle must hold contact to win the ball
  tackleRange: 34,
  possessRange: 24,
  aiShootRange: 330,
  aiPassWhenPressed: 0.55, // chance per second to pass when closely pressed
  gkDiveSpeed: 430,
};

/** Deterministic RNG (mulberry32) so staged screenshots render identically. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}
