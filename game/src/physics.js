// physics.js — the ball and the players, and nothing else. Movement is
// acceleration based with exponential damping, so a sprint feels weighty and
// a shot keeps travelling. All units are pixels and seconds.

import { BALL_RADIUS, GOAL, PITCH, PLAYER_RADIUS, TUNING, clamp } from './config.js';

/** Move a player toward a desired velocity, capped by speed and stamina.
 * Dribbling with the ball is slower than running free, so a presser can
 * catch a carrier and force a pass, a shot or a tackle. */
export function stepPlayer(player, dt, wantX, wantY, sprinting, withBall = false) {
  const tired = player.stamina < TUNING.tiredBelow;
  let top = sprinting ? TUNING.sprintSpeed : TUNING.walkSpeed;
  if (tired) top *= 0.75;
  if (withBall) top *= 0.88;
  const len = Math.hypot(wantX, wantY);
  const tx = len > 0.001 ? (wantX / len) * top : 0;
  const ty = len > 0.001 ? (wantY / len) * top : 0;
  player.vx += (tx - player.vx) * Math.min(1, (TUNING.accel / top) * dt);
  player.vy += (ty - player.vy) * Math.min(1, (TUNING.accel / top) * dt);
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Sprinting drains stamina; standing off the sprint key restores it.
  if (sprinting && len > 0.1) {
    player.stamina = Math.max(0, player.stamina - TUNING.sprintDrain * dt);
  } else {
    player.stamina = Math.min(TUNING.staminaMax, player.stamina + TUNING.staminaRegen * dt);
  }

  // Players stay on the pitch (goalkeepers may step into the goal mouth).
  const margin = player.role === 'gk' ? GOAL.depth + 4 : 0;
  player.x = clamp(player.x, PITCH.x - margin, PITCH.x + PITCH.w + margin);
  player.y = clamp(player.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.h - PLAYER_RADIUS);
  if (player.role !== 'gk') {
    player.x = clamp(player.x, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.w - PLAYER_RADIUS);
  }

  // Face the direction of travel so the renderer's run cycle reads.
  if (Math.hypot(player.vx, player.vy) > 30) {
    player.facing = Math.atan2(player.vy, player.vx);
  }
}

/** Keep two players from standing inside each other. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 4;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/**
 * Step a free ball. Returns 'goal-home' | 'goal-away' | 'miss' | null:
 * a goal when it crosses a goal line between the posts, 'miss' when it
 * crosses a goal line outside the posts (for the crowd's "ooh").
 */
export function stepBall(ball, dt) {
  const damp = Math.exp(-TUNING.ballFriction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Height: a shot rises and falls back to the grass.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 520 * dt; // gravity on the rising ball
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }

  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const cy = PITCH.y + PITCH.h / 2;
  const inMouth = Math.abs(ball.y - cy) < GOAL.half;
  const leftLine = PITCH.x;
  const rightLine = PITCH.x + PITCH.w;

  if (ball.x < leftLine - GOAL.depth) {
    if (inMouth && ball.z < 46) return 'goal-away'; // away attacks the left goal
    return 'miss';
  }
  if (ball.x > rightLine + GOAL.depth) {
    if (inMouth && ball.z < 46) return 'goal-home';
    return 'miss';
  }
  // Side walls: the ball bounces off the touchlines, never out of play.
  if (ball.y < PITCH.y + BALL_RADIUS) {
    ball.y = PITCH.y + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.y + PITCH.h - BALL_RADIUS) {
    ball.y = PITCH.y + PITCH.h - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  // Goal-line walls outside the mouth.
  if (!inMouth) {
    if (ball.x < leftLine + BALL_RADIUS) {
      ball.x = leftLine + BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x > rightLine - BALL_RADIUS) {
      ball.x = rightLine - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }
  return null;
}

/** Kick the ball from a player toward a point, with speed and lift. */
export function kickBall(ball, fromX, fromY, toX, toY, speed, lift = 0) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const clamped = Math.min(speed, TUNING.ballMaxSpeed);
  ball.vx = Math.cos(angle) * clamped;
  ball.vy = Math.sin(angle) * clamped;
  ball.vz = lift;
  ball.owner = null;
  ball.freeTimer = 0.16; // nobody may trap it until it has travelled a touch
  ball.lastTouch = null;
}
