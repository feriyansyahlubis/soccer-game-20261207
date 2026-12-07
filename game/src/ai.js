// ai.js — how the nine computer-controlled players think. Teammates hold a
// shifting formation and offer passing lanes; opponents press the carrier
// and cover their goal; goalkeepers track the ball and dive at hard shots.
// The human always controls the outfielder nearest the ball on their team.

import { FORMATION, GOAL, PITCH, TEAMS, TUNING, clamp, dist } from './config.js';
import { kickBall } from './physics.js';

/** Where a formation anchor sits on the pitch for a team. */
export function anchorPosition(team, slot, ballX) {
  const f = FORMATION[slot];
  // The whole shape slides toward the ball so the team stays compact.
  const shift = ((ballX - (PITCH.x + PITCH.w / 2)) / (PITCH.w / 2)) * 0.16;
  let fx = f.x + shift;
  if (team === 'away') fx = 1 - fx;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + f.y * PITCH.h,
  };
}

function goalTarget(team) {
  const gx = team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  return { x: gx, y: PITCH.y + PITCH.h / 2 };
}

function ownGoal(team) {
  const gx = team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  return { x: gx, y: PITCH.y + PITCH.h / 2 };
}

/** The best passing target for `carrier`: the most open teammate upfield. */
export function pickPassTarget(state, carrier) {
  const mates = state.players.filter((p) => p.team === carrier.team && p !== carrier && p.role !== 'gk');
  if (mates.length === 0) return null;
  const dir = TEAMS[carrier.team].attacks;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const upfield = (mate.x - carrier.x) * dir;
    const openness = nearestOpponentDistance(state, mate);
    const score = upfield * 0.9 + openness * 1.6 - dist(carrier.x, carrier.y, mate.x, mate.y) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function nearestOpponentDistance(state, player) {
  let best = Infinity;
  for (const p of state.players) {
    if (p.team !== player.team) best = Math.min(best, dist(p.x, p.y, player.x, player.y));
  }
  return best;
}

function nearestOpponent(state, player) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== player.team) {
      const d = dist(p.x, p.y, player.x, player.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
  }
  return { player: best, distance: bestD };
}

/** Decide one AI player's movement + actions for this frame. */
export function decidePlayer(state, player, dt, rng) {
  const ball = state.ball;
  const carrier = ball.owner;
  const myGoal = ownGoal(player.team);
  const theirGoal = goalTarget(player.team);
  const dir = TEAMS[player.team].attacks;

  // --- Goalkeeper: hold the line, track the ball, dive at hard shots,
  // and come out to claim a loose ball rolling near the goal. ---
  if (player.role === 'gk') {
    // With the ball at their feet (a goal kick, or a claimed loose ball),
    // distribute it to the most open teammate at once. A keeper who never
    // passed would shuffle along their line with the ball until someone
    // tackled them in front of their own goal.
    if (carrier === player) {
      const target = pickPassTarget(state, player);
      if (target) {
        kickBall(ball, player.x, player.y, target.x, target.y, TUNING.passSpeed, 0);
        ball.lastTouch = player;
        player.kickCooldown = 0.3;
        state.stats.passes += 1;
      }
      return { x: 0, y: 0, sprint: false };
    }
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const shotComing =
      ball.owner === null &&
      ballSpeed > 420 &&
      ((dir === 1 && ball.vx < -80) || (dir === -1 && ball.vx > 80));
    let tx = myGoal.x + dir * 26;
    let ty = PITCH.y + PITCH.h / 2 + clamp((ball.y - (PITCH.y + PITCH.h / 2)) * 0.65, -GOAL.half, GOAL.half);
    if (shotComing) {
      // A keeper needs a beat to react: hold the line for a blink before
      // diving, or every close-range shot would be saved.
      if (player.diveDelay === undefined) player.diveDelay = 0.16;
      if (player.diveDelay > 0) {
        player.diveDelay -= dt;
        return { x: tx - player.x, y: ty - player.y, sprint: false };
      }
      // Dive: sprint toward where the ball will cross the line. The keeper
      // reads the shot but not perfectly — a misread leaves a corner open.
      const t = Math.abs((myGoal.x - ball.x) / (ball.vx || 1));
      const crossY = ball.y + ball.vy * t + (rng() - 0.5) * 36;
      tx = myGoal.x + dir * 10;
      ty = clamp(crossY, PITCH.y + PITCH.h / 2 - GOAL.half - 20, PITCH.y + PITCH.h / 2 + GOAL.half + 20);
      return { x: tx - player.x, y: ty - player.y, sprint: true };
    }
    player.diveDelay = 0.16;
    if (ball.owner === null && dist(player.x, player.y, ball.x, ball.y) < 170) {
      return { x: ball.x - player.x, y: ball.y - player.y, sprint: true };
    }
    return { x: tx - player.x, y: ty - player.y, sprint: false };
  }

  // --- Ball carrier (AI): dribble upfield, pass when pressed, shoot in range. ---
  if (carrier === player) {
    const goalDist = dist(player.x, player.y, theirGoal.x, theirGoal.y);
    const press = nearestOpponentDistance(state, player);
    // Shoot when close and roughly in front of goal.
    if (goalDist < TUNING.aiShootRange && Math.abs(player.y - theirGoal.y) < 190 && rng() < dt * 0.9) {
      const aimY = theirGoal.y + (rng() - 0.5) * (GOAL.half * 2.1);
      kickBall(ball, player.x, player.y, theirGoal.x, aimY, TUNING.shotMinSpeed + rng() * 260, 90 + rng() * 160);
      ball.lastTouch = player;
      player.kickCooldown = 0.35;
      state.stats.shots += 1;
      return { x: 0, y: 0, sprint: false };
    }
    // Pass when a defender is breathing down the carrier's neck.
    if (press < 46 && rng() < dt * TUNING.aiPassWhenPressed) {
      const target = pickPassTarget(state, player);
      if (target) {
        const lead = 0.22;
        kickBall(
          ball,
          player.x,
          player.y,
          target.x + target.vx * lead,
          target.y + target.vy * lead,
          TUNING.passSpeed,
          0,
        );
        ball.lastTouch = player;
        player.kickCooldown = 0.3;
        state.stats.passes += 1;
        return { x: 0, y: 0, sprint: false };
      }
    }
    // Dribble: toward goal, veering away from the nearest opponent.
    const foe = nearestOpponent(state, player).player;
    let ax = theirGoal.x - player.x;
    let ay = (theirGoal.y - player.y) * 0.55;
    if (foe) {
      const d = dist(player.x, player.y, foe.x, foe.y);
      if (d < 90) {
        ax += (player.x - foe.x) * 0.9;
        ay += (player.y - foe.y) * 0.9;
      }
    }
    return { x: ax, y: ay, sprint: goalDist > 240 };
  }

  // --- The ball is loose: the nearest outfielder of each team chases it,
  // the rest take cover. A loose ball must never sit dead on the grass. ---
  if (!carrier) {
    const mates = state.players.filter((p) => p.team === player.team && p.role !== 'gk');
    const chaser = mates.reduce((best, p) =>
      dist(p.x, p.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? p : best,
    );
    if (chaser === player) {
      const lead = 0.12;
      return { x: ball.x + ball.vx * lead - player.x, y: ball.y + ball.vy * lead - player.y, sprint: true };
    }
    const anchor = anchorPosition(player.team, player.slot, ball.x);
    return { x: anchor.x - player.x, y: anchor.y - player.y, sprint: false };
  }

  // --- Our team has the ball: offer a lane, don't crowd the carrier. ---
  if (carrier && carrier.team === player.team) {
    const anchor = anchorPosition(player.team, player.slot, ball.x);
    // Push upfield of the ball to stretch the defence.
    const tx = anchor.x + dir * 60;
    const ty = anchor.y + (carrier.y < PITCH.y + PITCH.h / 2 ? -30 : 30) * 0.4;
    return { x: tx - player.x, y: ty - player.y, sprint: false };
  }

  // --- They have the ball: nearest outfielder presses, the rest cover. ---
  const mates = state.players.filter((p) => p.team === player.team && p.role !== 'gk');
  const presser = mates.reduce((best, p) =>
    dist(p.x, p.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? p : best,
  );
  if (presser === player && carrier) {
    return { x: carrier.x - player.x, y: carrier.y - player.y, sprint: true };
  }
  // Cover: goal-side of the ball, between ball and own goal.
  const anchor = anchorPosition(player.team, player.slot, ball.x);
  const tx = anchor.x * 0.45 + ball.x * 0.35 + myGoal.x * 0.2;
  const ty = anchor.y * 0.6 + ball.y * 0.4;
  return { x: tx - player.x, y: ty - player.y, sprint: false };
}

/**
 * Try to win the ball: an opponent in contact with the carrier for
 * stealPressSeconds takes possession. Returns true when a steal happened.
 */
export function tryTackle(state, defender, dt) {
  const carrier = state.ball.owner;
  if (!carrier || carrier.team === defender.team) return false;
  if (dist(defender.x, defender.y, carrier.x, carrier.y) > TUNING.tackleRange) {
    defender.pressTimer = 0;
    return false;
  }
  defender.pressTimer = (defender.pressTimer || 0) + dt;
  if (defender.pressTimer >= TUNING.stealPressSeconds) {
    defender.pressTimer = 0;
    state.ball.owner = defender;
    state.ball.lastTouch = defender;
    return true;
  }
  return false;
}
