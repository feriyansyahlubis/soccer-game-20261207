// match.js — the match itself: state machine, clock, kick-off, goals,
// celebrations and full time. It owns the state object; the renderer only
// reads it and the AI only advises it.

import {
  FORMATION,
  GOAL,
  GOAL_CELEBRATION_SECONDS,
  KICKOFF_FREEZE_SECONDS,
  MATCH_SECONDS,
  PITCH,
  TEAMS,
  TUNING,
  clamp,
  dist,
  mulberry32,
} from './config.js';
import { decidePlayer, anchorPosition, pickPassTarget, tryTackle } from './ai.js';
import { kickBall, separatePlayers, stepBall, stepPlayer } from './physics.js';
import { isDown, moveVector, mouse, sprintHeld, shootHeld, wasPressed } from './input.js';
import { playCrowdOoh, playGoalCheer, playKick, playPass, playWhistle } from './audio.js';

export const PHASES = ['title', 'kickoff', 'play', 'goal', 'fulltime'];

/** Build a fresh match. `seconds` overrides the match length (for tests);
 * `seed` overrides the deterministic generator (for balance simulations). */
export function createMatch(seconds = MATCH_SECONDS, seed = 20261207) {
  const rng = mulberry32(seed);
  const state = {
    phase: 'title',
    paused: false,
    clock: 0,
    matchSeconds: seconds,
    score: { home: 0, away: 0 },
    scorers: [],
    players: [],
    ball: { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, freeTimer: 0, lastTouch: null },
    phaseTimer: 0,
    kickoffTeam: 'home',
    concededTeam: null,
    controlled: null, // the human's player
    shotCharge: 0,
    shotCharging: false,
    crowdExcite: 0,
    shake: 0,
    confetti: [],
    goalBanner: '',
    crowd: [],
    rng,
    animTime: 0,
    stats: { passes: 0, shots: 0, tackles: 0, goals: 0 },
    lastEvent: '',
  };
  for (const team of ['home', 'away']) {
    for (let slot = 0; slot < 5; slot++) {
      const anchor = anchorPosition(team, slot, PITCH.x + PITCH.w / 2);
      state.players.push({
        team,
        slot,
        role: FORMATION[slot].role,
        number: slot + 1,
        x: anchor.x,
        y: anchor.y,
        vx: 0,
        vy: 0,
        facing: TEAMS[team].attacks > 0 ? 0 : Math.PI,
        stamina: TUNING.staminaMax,
        kickCooldown: 0,
        pressTimer: 0,
      });
    }
  }
  // The crowd: fixed dots in both stands, seeded so screenshots are stable.
  const crowdRng = mulberry32(77);
  const palette = ['#ffd166', '#f4f1de', '#e07a5f', '#81b29a', '#f2cc8f', '#a8dadc', '#ff8fa3', '#cdb4db'];
  for (let i = 0; i < 520; i++) {
    const top = i < 260;
    state.crowd.push({
      x: 24 + crowdRng() * (1280 - 48),
      y: top ? 8 + crowdRng() * 78 : 716 + crowdRng() * 76,
      r: 2.5 + crowdRng() * 3.5,
      color: palette[Math.floor(crowdRng() * palette.length)],
      phase: crowdRng() * Math.PI * 2,
      speed: 2 + crowdRng() * 3,
    });
  }
  resetKickoff(state, 'home');
  return state;
}

/** Put everyone on their formation spots and the ball on the centre spot. */
export function resetKickoff(state, team) {
  for (const p of state.players) {
    const anchor = anchorPosition(p.team, p.slot, PITCH.x + PITCH.w / 2);
    // The kick-off team's forwards start tight on the centre spot.
    if (p.team === team && p.role === 'fw') {
      p.x = PITCH.x + PITCH.w / 2 + (team === 'home' ? -34 : 34) * (p.slot === 3 ? 1 : -1);
      p.y = PITCH.y + PITCH.h / 2 + (p.slot === 3 ? -14 : 14);
    } else {
      p.x = anchor.x;
      p.y = anchor.y;
    }
    p.vx = 0;
    p.vy = 0;
    p.pressTimer = 0;
    p.facing = TEAMS[p.team].attacks > 0 ? 0 : Math.PI;
  }
  const taker = state.players.find((p) => p.team === team && p.slot === 3);
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = PITCH.y + PITCH.h / 2;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.owner = taker;
  state.ball.lastTouch = taker;
  state.kickoffTeam = team;
  state.shotCharge = 0;
  state.shotCharging = false;
  pickControlled(state);
}

/** The human controls the outfielder nearest the ball on their team. */
export function pickControlled(state) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 'home' || p.role === 'gk') continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  state.controlled = best;
}

function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function clockText(state) {
  return formatClock(Math.min(state.clock, state.matchSeconds));
}

function startMatch(state) {
  state.phase = 'kickoff';
  state.phaseTimer = KICKOFF_FREEZE_SECONDS;
  state.clock = 0;
  state.score = { home: 0, away: 0 };
  state.scorers = [];
  state.stats = { passes: 0, shots: 0, tackles: 0, goals: 0 };
  state.crowdExcite = 0;
  state.confetti = [];
  resetKickoff(state, 'home');
  playWhistle('kickoff');
  state.lastEvent = 'Kick-off! SENJA FC start the match.';
}

/**
 * A shot over the bar used to sail into the void beyond the goal, where no
 * pitch-clamped player could ever reach it — the rest of the match then
 * played out with a lost ball (proved by a traced scripted shot: the ball
 * drifted to x=1750, y=-5 and never came back). Recover it at once with a
 * goal kick: the defending goalkeeper takes the ball at their goal and the
 * AI distributes it (see decidePlayer), so play resumes immediately.
 */
function takeGoalKick(state) {
  const ball = state.ball;
  // The goal the ball just missed: the right line is the away goal.
  const defending = ball.x > PITCH.x + PITCH.w / 2 ? 'away' : 'home';
  const gk = state.players.find((p) => p.team === defending && p.role === 'gk');
  const dir = TEAMS[defending].attacks; // home attacks right, so +1 is inward from the left goal
  const gx = defending === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  gk.x = gx + dir * 70;
  gk.y = PITCH.y + PITCH.h / 2;
  gk.vx = 0;
  gk.vy = 0;
  ball.owner = gk;
  ball.lastTouch = gk;
  ball.x = gk.x + dir * 20;
  ball.y = gk.y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.freeTimer = 0;
  state.lastEvent = `Off target! Goal kick — ${TEAMS[defending].name} restart from the back.`;
  pickControlled(state);
}

function celebrateGoal(state, team) {
  state.phase = 'goal';
  state.phaseTimer = GOAL_CELEBRATION_SECONDS;
  state.score[team] += 1;
  state.stats.goals += 1;
  const scorer = state.ball.lastTouch;
  // An own goal: the last touch came from the team that conceded, so
  // credit the player who actually touched it — under their own team and
  // marked (OG) — never invent a scorer for the team that benefited.
  const ownGoal = scorer && scorer.team !== team;
  const name = scorer
    ? ownGoal
      ? `${TEAMS[scorer.team].name} #${scorer.number} (OG)`
      : `${TEAMS[team].name} #${scorer.number}`
    : TEAMS[team].name;
  state.scorers.push({ team, name, at: clockText(state) });
  state.goalBanner = `GOAL! ${TEAMS[team].name}`;
  state.crowdExcite = 1;
  state.shake = 9;
  state.concededTeam = team === 'home' ? 'away' : 'home';
  state.lastEvent = ownGoal
    ? `Own goal! ${TEAMS[scorer.team].name} #${scorer.number} turns it into their own net.`
    : `GOAL — ${name} scores for ${TEAMS[team].name}!`;
  // Confetti bursts from both stands above the goal that was scored.
  const gx = team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: gx + (state.rng() - 0.5) * 320,
      y: PITCH.y + 30 + state.rng() * 60,
      vx: (state.rng() - 0.5) * 260,
      vy: 60 + state.rng() * 160,
      color: ['#ffd166', '#ff7a1a', '#1f6bff', '#ffffff', '#ef476f'][Math.floor(state.rng() * 5)],
      size: 3 + state.rng() * 4,
      rot: state.rng() * Math.PI * 2,
      vr: (state.rng() - 0.5) * 9,
    });
  }
  playGoalCheer();
  playWhistle('goal');
}

function endMatch(state) {
  state.phase = 'fulltime';
  state.phaseTimer = 0;
  state.ball.owner = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  const { home, away } = state.score;
  state.lastEvent =
    home > away ? 'Full time — SENJA FC win the Senja Cup!' :
    away > home ? 'Full time — BIRU LAUT win the Senja Cup!' :
    'Full time — all square at the Senja Cup!';
  playWhistle('fulltime');
}

/** Human controls: move, sprint, pass, charge and release a shot. When the
 * player holds no movement key, the controlled player drifts toward the
 * ball on their own — an arcade assist so the game stays alive for a
 * casual player and the human never watches their team stand still. */
function updateHuman(state, dt) {
  const player = state.controlled;
  if (!player) return;
  const move = moveVector();
  let wishX = move.x;
  let wishY = move.y;
  const hasBall = state.ball.owner === player;
  // Idle with the ball: play like an AI carrier — dribble, pass when
  // pressed, shoot in range — instead of standing still with it.
  if (hasBall && move.x === 0 && move.y === 0 && !shootHeld()) {
    const wish = decidePlayer(state, player, dt, state.rng);
    stepPlayer(player, dt, wish.x, wish.y, wish.sprint, true);
    if (Math.hypot(wish.x, wish.y) > 0.1) player.facing = Math.atan2(wish.y, wish.x);
    return;
  }
  if (move.x === 0 && move.y === 0) {
    const ball = state.ball;
    if (ball.owner === null) {
      wishX = ball.x + ball.vx * 0.12 - player.x;
      wishY = ball.y + ball.vy * 0.12 - player.y;
    } else if (ball.owner.team !== 'home') {
      wishX = ball.owner.x - player.x;
      wishY = ball.owner.y - player.y;
    } else if (ball.owner !== player) {
      const anchor = anchorPosition('home', player.slot, ball.x);
      wishX = anchor.x - player.x;
      wishY = anchor.y - player.y;
    }
  }
  const sprinting = sprintHeld() && player.stamina > 0;
  stepPlayer(player, dt, wishX, wishY, sprinting, hasBall);
  if (Math.hypot(wishX, wishY) > 0.1) {
    player.facing = Math.atan2(wishY, wishX);
  }

  const hasBallNow = state.ball.owner === player;
  // Pass: Z / C, or right-click toward the pointer.
  if ((wasPressed('z') || wasPressed('c') || mouse.rightClicked) && hasBallNow && player.kickCooldown <= 0) {
    let target = pickPassTarget(state, player);
    if (mouse.rightClicked && mouse.inside) {
      // Right-click passes toward the nearest teammate in that direction.
      const mates = state.players.filter((p) => p.team === 'home' && p !== player && p.role !== 'gk');
      let best = null;
      let bestScore = -Infinity;
      for (const mate of mates) {
        const toMate = Math.atan2(mate.y - player.y, mate.x - player.x);
        const toClick = Math.atan2(mouse.y - player.y, mouse.x - player.x);
        let diff = Math.abs(toMate - toClick);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        const score = -diff * 3 - dist(player.x, player.y, mate.x, mate.y) * 0.002;
        if (score > bestScore) {
          bestScore = score;
          best = mate;
        }
      }
      if (best) target = best;
    }
    if (target) {
      const d = dist(player.x, player.y, target.x, target.y);
      kickBall(state.ball, player.x, player.y, target.x + target.vx * 0.2, target.y + target.vy * 0.2, clamp(d * 1.9, 300, TUNING.passSpeed + 120), 0);
      state.ball.lastTouch = player;
      player.kickCooldown = 0.3;
      state.stats.passes += 1;
      playPass();
      state.lastEvent = `Pass — SENJA #${player.number} finds #${target.number}.`;
    }
  }
  // Shoot: hold Space / X to charge, release to strike. Left-click shoots
  // toward the pointer instead.
  if (hasBallNow) {
    if (shootHeld() && player.kickCooldown <= 0) {
      state.shotCharging = true;
      state.shotCharge = Math.min(1, state.shotCharge + dt / TUNING.shotChargeSeconds);
    } else if (state.shotCharging && !shootHeld()) {
      shoot(state, player, null);
    }
    if (mouse.leftClicked && player.kickCooldown <= 0) {
      shoot(state, player, { x: mouse.x, y: mouse.y });
    }
  } else if (!shootHeld()) {
    state.shotCharging = false;
    state.shotCharge = 0;
  }
}

function shoot(state, player, aimPoint) {
  const charge = state.shotCharge;
  state.shotCharging = false;
  state.shotCharge = 0;
  const theirGoal = { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h / 2 };
  let tx = theirGoal.x;
  let ty = theirGoal.y;
  if (aimPoint) {
    tx = aimPoint.x;
    ty = aimPoint.y;
  } else {
    // Aim with the movement keys: up/down bends the shot toward a post.
    const move = moveVector();
    ty += move.y * GOAL.half * 0.9;
    tx += 10;
  }
  const speed = TUNING.shotMinSpeed + charge * (TUNING.shotMaxSpeed - TUNING.shotMinSpeed);
  kickBall(state.ball, player.x, player.y, tx, ty, speed, 120 + charge * 260);
  state.ball.lastTouch = player;
  player.kickCooldown = 0.4;
  state.stats.shots += 1;
  state.shake = Math.max(state.shake, 3 + charge * 4);
  playKick(0.4 + charge * 0.6);
  state.lastEvent = `Shot! SENJA #${player.number} strikes at goal.`;
}

/** One fixed step of the match. `rng` is the match's seeded generator. */
export function updateMatch(state, dt) {
  state.animTime += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 22);
  state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.25);
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 60 * dt;
    c.rot += c.vr * dt;
  }
  state.confetti = state.confetti.filter((c) => c.y < PITCH.y + PITCH.h + 40);

  if (state.paused) return;

  if (state.phase === 'title') {
    // Idle attract mode: the ball sits on the centre spot, players sway.
    for (const p of state.players) {
      const anchor = anchorPosition(p.team, p.slot, PITCH.x + PITCH.w / 2);
      p.x += (anchor.x - p.x) * dt * 0.5;
      p.y += (anchor.y - p.y) * dt * 0.5;
    }
    return;
  }

  if (state.phase === 'kickoff') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.phase = 'play';
      // The kick-off taker taps the ball into play.
      const taker = state.ball.owner;
      if (taker) {
        const mate = pickPassTarget(state, taker);
        if (mate) {
          kickBall(state.ball, taker.x, taker.y, mate.x, mate.y, TUNING.passSpeed * 0.8, 0);
          state.ball.lastTouch = taker;
        }
      }
    }
    return;
  }

  if (state.phase === 'goal') {
    state.phaseTimer -= dt;
    // Scorers run to the corner flag; everyone else jogs back.
    for (const p of state.players) {
      const anchor = anchorPosition(p.team, p.slot, PITCH.x + PITCH.w / 2);
      p.x += (anchor.x - p.x) * dt * 0.4;
      p.y += (anchor.y - p.y) * dt * 0.4;
    }
    if (state.phaseTimer <= 0) {
      // The team that conceded the goal kicks off again.
      const conceding = state.concededTeam || (state.kickoffTeam === 'home' ? 'away' : 'home');
      state.kickoffTeam = conceding;
      resetKickoff(state, conceding);
      state.phase = 'kickoff';
      state.phaseTimer = KICKOFF_FREEZE_SECONDS;
      playWhistle('kickoff');
    }
    return;
  }

  if (state.phase === 'fulltime') return;

  // --- phase 'play' ---
  state.clock += dt;
  if (state.clock >= state.matchSeconds) {
    endMatch(state);
    return;
  }

  for (const p of state.players) p.kickCooldown = Math.max(0, p.kickCooldown - dt);

  // The ball is loose: the nearest player who reaches it traps it.
  const ball = state.ball;
  if (ball.owner === null) {
    if (ball.freeTimer > 0) ball.freeTimer -= dt;
    const result = stepBall(ball, dt);
    if (result === 'goal-home') {
      celebrateGoal(state, 'home');
      return;
    }
    if (result === 'goal-away') {
      celebrateGoal(state, 'away');
      return;
    }
    if (result === 'miss') {
      takeGoalKick(state);
      playCrowdOoh();
    }
    // Shot-blocking: a fast ball touched last by the other team can be
    // blocked by a body in its path — the goalkeeper's save, or a defender
    // throwing themself at a shot. The ball deflects away, slowed and lifted.
    // The ball must have travelled 40 px from the kicker first: without
    // this, the keeper's first pass after winning a tackle was blocked
    // point-blank by the tackled player still standing on top of them —
    // and deflected straight into their own net (a traced flood of own
    // goals by the #1s). A time-based guard was tried first and rejected:
    // it also made every close-range shot unblockable and doubled scoring
    // (mean 3.7 to 6.8 goals a match). The distance guard only suppresses
    // blocks in the kicker's immediate vicinity, so the keeper can still
    // save a shot from anywhere beyond point-blank range.
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const kickerClear = ball.lastTouch && dist(ball.x, ball.y, ball.lastTouch.x, ball.lastTouch.y) > 40;
    if (kickerClear && ballSpeed > 300 && ball.lastTouch) {
      for (const p of state.players) {
        if (p.kickCooldown > 0) continue;
        if (ball.lastTouch.team === p.team) continue;
        const d = dist(p.x, p.y, ball.x, ball.y);
        // Goalkeepers cover more of the goal mouth than outfielders.
        const blockRange = p.role === 'gk' ? 30 : 20;
        if (d < blockRange) {
          const away = Math.atan2(ball.y - p.y, ball.x - p.x);
          const kept = ballSpeed * 0.5;
          ball.vx = Math.cos(away) * kept;
          ball.vy = Math.sin(away) * kept;
          ball.vz = 130;
          // lastTouch stays with the shooter: the save is a touch, not
          // possession, so a goal after a rebound still credits the shooter.
          ball.freeTimer = 0.12;
          p.kickCooldown = 0.5;
          state.stats.saves = (state.stats.saves || 0) + 1;
          state.lastEvent = p.role === 'gk'
            ? `Save! ${TEAMS[p.team].name} #${p.number} gets a glove to it.`
            : `Blocked! ${TEAMS[p.team].name} #${p.number} throws a body at it.`;
          playKick(0.25);
          break;
        }
      }
    }
    if (ball.freeTimer <= 0 && Math.hypot(ball.vx, ball.vy) < 300) {
      let best = null;
      let bestD = Infinity;
      for (const p of state.players) {
        const d = dist(p.x, p.y, ball.x, ball.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best && bestD < TUNING.possessRange) {
        ball.owner = best;
        ball.lastTouch = best;
      }
    }
  } else {
    // The carrier dribbles: the ball rides just ahead of their feet.
    const carrier = ball.owner;
    ball.x = carrier.x + Math.cos(carrier.facing) * 20;
    ball.y = carrier.y + Math.sin(carrier.facing) * 20;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    // Tackles from the other team.
    for (const p of state.players) {
      if (p.team !== carrier.team && tryTackle(state, p, dt)) {
        state.stats.tackles += 1;
        state.lastEvent = `Tackle! ${TEAMS[p.team].name} #${p.number} wins it back.`;
        break;
      }
    }
  }

  // Move everyone: the human first, then the AI.
  updateHuman(state, dt);
  for (const p of state.players) {
    if (p === state.controlled) continue;
    const wish = decidePlayer(state, p, dt, state.rng);
    stepPlayer(p, dt, wish.x, wish.y, wish.sprint, state.ball.owner === p);
  }
  separatePlayers(state.players);
  // Re-pick the controlled player when the ball changes hands.
  if (state.ball.owner && state.ball.owner.team === 'home' && state.controlled !== state.ball.owner) {
    pickControlled(state);
  } else if (!state.ball.owner) {
    pickControlled(state);
  }
}

/** Top-level key handling: menus, pause, restart, mute. */
export function handleMenuKeys(state) {
  if (wasPressed('enter') || wasPressed(' ')) {
    if (state.phase === 'title' || state.phase === 'fulltime') {
      startMatch(state);
      return true;
    }
  }
  if (wasPressed('p') || wasPressed('escape')) {
    if (state.phase === 'play' || state.phase === 'kickoff' || state.phase === 'goal') {
      state.paused = !state.paused;
      return true;
    }
  }
  if (wasPressed('r')) {
    if (state.phase === 'fulltime' || state.paused) {
      startMatch(state);
      return true;
    }
  }
  if (wasPressed('m')) {
    return 'mute';
  }
  return false;
}

export { isDown };
