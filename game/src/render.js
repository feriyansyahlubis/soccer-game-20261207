// render.js — everything the eye sees, drawn on one canvas in logical
// 1280x800 coordinates. The pitch is mown in stripes, the stands hold a
// living crowd, and the scoreboard banner hangs over the top stand so the
// score and the clock read even when the frame is shrunk to a thumbnail.

import { GOAL, GOAL_CELEBRATION_SECONDS, PITCH, PLAYER_RADIUS, TEAMS, VIEW, clamp } from './config.js';
import { clockText } from './match.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSkyAndStands(ctx, state) {
  // Dusk sky: deep violet at the top melting into sunset orange.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  sky.addColorStop(0, '#2b1a4d');
  sky.addColorStop(0.35, '#7a2d5e');
  sky.addColorStop(0.62, '#e2603a');
  sky.addColorStop(1, '#f7a54a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Floodlight glow in the four corners, kept soft so it never washes out
  // the stands or the pitch.
  for (const [fx, fy] of [[70, 60], [VIEW.w - 70, 60], [70, VIEW.h - 60], [VIEW.w - 70, VIEW.h - 60]]) {
    const glow = ctx.createRadialGradient(fx, fy, 4, fx, fy, 120);
    glow.addColorStop(0, 'rgba(255, 244, 200, 0.30)');
    glow.addColorStop(1, 'rgba(255, 244, 200, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 120, fy - 120, 240, 240);
  }

  // Stands: dark terraces above and below the pitch.
  ctx.fillStyle = '#241a33';
  ctx.fillRect(0, 0, VIEW.w, PITCH.y - 14);
  ctx.fillRect(0, PITCH.y + PITCH.h + 14, VIEW.w, VIEW.h - PITCH.y - PITCH.h - 14);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, PITCH.y - 14, VIEW.w, 3);
  ctx.fillRect(0, PITCH.y + PITCH.h + 11, VIEW.w, 3);

  // The crowd: dots that bob, and jump when a goal goes in.
  const t = state.animTime;
  const jump = state.crowdExcite;
  for (const fan of state.crowd) {
    const bob = Math.sin(t * fan.speed + fan.phase) * 1.2 + jump * Math.abs(Math.sin(t * 9 + fan.phase)) * 7;
    ctx.fillStyle = fan.color;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - bob, fan.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // A few flags and banners in the stands. Only the cup banner is drawn:
  // a second line here ("~ EST. 2026 ~") sat under the crowd dots, its
  // leading tilde eaten by them, and dissolved into noise at thumbnail
  // size, so it was removed rather than kept as clutter.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('★ SENJA CUP ★', 150, 34);
}

function drawPitch(ctx) {
  // Mown stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3d9e4d' : '#358a44';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  // Subtle centre glow from the floodlights.
  const glow = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, 60, VIEW.w / 2, VIEW.h / 2, 620);
  glow.addColorStop(0, 'rgba(255,255,220,0.10)');
  glow.addColorStop(1, 'rgba(255,255,220,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, penalty spots and arcs.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH.y + 110, 150, PITCH.h - 220);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), PITCH.y + 190, 62, PITCH.h - 380);
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, PITCH.y + PITCH.h / 2, 58, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0],
    [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI],
    [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    // Net: white mesh fading into the dusk.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(x0, x0 + dir * GOAL.depth), cy - GOAL.half, GOAL.depth, GOAL.half * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const gx = x0 + (dir * GOAL.depth * i) / 5;
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL.half);
      ctx.lineTo(gx, cy + GOAL.half);
      ctx.stroke();
    }
    for (let i = 1; i < 7; i++) {
      const gy = cy - GOAL.half + (GOAL.half * 2 * i) / 7;
      ctx.beginPath();
      ctx.moveTo(Math.min(x0, x0 + dir * GOAL.depth), gy);
      ctx.lineTo(Math.max(x0, x0 + dir * GOAL.depth), gy);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = GOAL.post;
    ctx.beginPath();
    ctx.moveTo(x0, cy - GOAL.half);
    ctx.lineTo(x0, cy + GOAL.half);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x0, cy - GOAL.half, GOAL.post, 0, Math.PI * 2);
    ctx.arc(x0, cy + GOAL.half, GOAL.post, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, state, player) {
  const team = TEAMS[player.team];
  const isControlled = state.controlled === player;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x + 3, player.y + PLAYER_RADIUS * 0.85, PLAYER_RADIUS * 0.95, PLAYER_RADIUS * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Selection ring + arrow for the human's player.
  if (isControlled && (state.phase === 'play' || state.phase === 'kickoff')) {
    ctx.strokeStyle = '#ffe66d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 7, 0, Math.PI * 2);
    ctx.stroke();
    const bounce = Math.sin(state.animTime * 6) * 3;
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - PLAYER_RADIUS - 22 + bounce);
    ctx.lineTo(player.x - 8, player.y - PLAYER_RADIUS - 32 + bounce);
    ctx.lineTo(player.x + 8, player.y - PLAYER_RADIUS - 32 + bounce);
    ctx.closePath();
    ctx.fill();
  }
  // Body: shirt circle with a darker ring, shorts wedge at the back.
  ctx.fillStyle = team.shorts;
  ctx.beginPath();
  ctx.arc(player.x, player.y + 6, PLAYER_RADIUS * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS - 1.5, 0, Math.PI * 2);
  ctx.stroke();
  // Facing tick (the player's nose) and shirt number.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(player.x + Math.cos(player.facing) * (PLAYER_RADIUS - 6), player.y + Math.sin(player.facing) * (PLAYER_RADIUS - 6));
  ctx.lineTo(player.x + Math.cos(player.facing) * (PLAYER_RADIUS + 2), player.y + Math.sin(player.facing) * (PLAYER_RADIUS + 2));
  ctx.stroke();
  ctx.fillStyle = team.trim;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 0.5);
  // Goalkeepers wear gloves: white dots on the hands side.
  if (player.role === 'gk') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(player.x + Math.cos(player.facing) * (PLAYER_RADIUS + 5), player.y + Math.sin(player.facing) * (PLAYER_RADIUS + 5) - 4, 3.4, 0, Math.PI * 2);
    ctx.arc(player.x + Math.cos(player.facing) * (PLAYER_RADIUS + 5), player.y + Math.sin(player.facing) * (PLAYER_RADIUS + 5) + 4, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stamina arc under the controlled player.
  if (isControlled) {
    const frac = clamp(player.stamina / 100, 0, 1);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = frac > 0.5 ? '#7CFC9A' : frac > 0.25 ? '#ffd166' : '#ef476f';
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 13, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  // Motion trail when the ball is flying.
  if (speed > 380) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 34, ball.y - (ball.vy / speed) * 34);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
  }
  // Shadow on the grass (shrinks as the ball rises), then the ball itself.
  const lift = ball.z;
  const shadowScale = clamp(1 - lift / 260, 0.45, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 8, 11 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - lift;
  const spin = state.animTime * (2 + speed / 240);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1d3557';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ball.x, by, 10, 0, Math.PI * 2);
  ctx.stroke();
  // Pentagon patches, rotating with the ball's roll.
  ctx.fillStyle = '#1d3557';
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 5.5, by + Math.sin(a) * 5.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ball.x, by, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, state) {
  const w = 470;
  const h = 62;
  const x = VIEW.w / 2 - w / 2;
  const y = 14;
  ctx.fillStyle = 'rgba(16, 12, 30, 0.88)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  // Home side: orange chip + name + score.
  ctx.fillStyle = TEAMS.home.shirt;
  roundRect(ctx, x + 10, y + 10, 16, 42, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SENJA FC', x + 34, y + h / 2 + 1);
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(state.score.home), x + 178, y + h / 2 + 1);

  // Clock in the middle.
  ctx.fillStyle = '#ffe66d';
  ctx.font = 'bold 26px system-ui, monospace';
  ctx.fillText(clockText(state), x + w / 2, y + h / 2 - 1);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillText('SENJA CUP • 2:00', x + w / 2, y + h - 12);

  // Away side.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(String(state.score.away), x + w - 178, y + h / 2 + 1);
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('BIRU LAUT', x + w - 34, y + h / 2 + 1);
  ctx.fillStyle = TEAMS.away.shirt;
  roundRect(ctx, x + w - 26, y + 10, 16, 42, 4);
  ctx.fill();
}

function drawHud(ctx, state) {
  drawScoreboard(ctx, state);
  // Shot-charge bar above the controlled player.
  if (state.shotCharging && state.controlled) {
    const p = state.controlled;
    const w = 64;
    const h = 8;
    const x = p.x - w / 2;
    const y = p.y - PLAYER_RADIUS - 46;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 4);
    ctx.fill();
    ctx.fillStyle = state.shotCharge > 0.85 ? '#ef476f' : state.shotCharge > 0.5 ? '#ffd166' : '#7CFC9A';
    roundRect(ctx, x, y, w * state.shotCharge, h, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER', p.x, y - 8);
  }
  // Event ticker along the bottom stand.
  if (state.lastEvent && state.phase !== 'title') {
    ctx.fillStyle = 'rgba(16, 12, 30, 0.75)';
    roundRect(ctx, VIEW.w / 2 - 330, VIEW.h - 34, 660, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.lastEvent, VIEW.w / 2, VIEW.h - 21);
  }
  // The controls live on the title screen; during play only the ticker
  // speaks, so nothing collides with it along the bottom stand.
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}

function drawGoalBanner(ctx, state) {
  const t = GOAL_CELEBRATION_SECONDS - state.phaseTimer;
  const pop = t < 0.25 ? t / 0.25 : 1;
  ctx.save();
  ctx.translate(VIEW.w / 2, 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(16, 12, 30, 0.82)';
  roundRect(ctx, -260, -52, 520, 104, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  roundRect(ctx, -260, -52, 520, 104, 18);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -8);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${state.goalBanner}  •  ${state.score.home} — ${state.score.away}`, 0, 30);
  ctx.restore();
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(20, 10, 40, 0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('SENJA CUP', VIEW.w / 2, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('5-a-side soccer at dusk — SENJA FC vs BIRU LAUT', VIEW.w / 2, 312);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('Two minutes on the clock. Build the move, pick your moment, beat the keeper.', VIEW.w / 2, 348);
  // Start button.
  const pulse = 1 + Math.sin(state.animTime * 3) * 0.03;
  ctx.save();
  ctx.translate(VIEW.w / 2, 430);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff7a1a';
  roundRect(ctx, -170, -32, 340, 64, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  roundRect(ctx, -170, -32, 340, 64, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('▶  KICK OFF  (Enter)', 0, 1);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — move    •    SHIFT — sprint (stamina)    •    Z — pass    •    SPACE — shoot (hold to charge)', VIEW.w / 2, 520);
  ctx.fillText('Mouse: click to shoot toward the pointer, right-click to pass that way    •    P pause    •    M mute', VIEW.w / 2, 548);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('An original game — no licensed teams, kits or music. Built for the make.fun soccer bounty.', VIEW.w / 2, 600);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(20, 10, 40, 0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', VIEW.w / 2, 360);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Press P to resume — R to restart the match', VIEW.w / 2, 420);
}

function drawFulltime(ctx, state) {
  ctx.fillStyle = 'rgba(20, 10, 40, 0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const { home, away } = state.score;
  const title = home > away ? 'SENJA FC WIN!' : away > home ? 'BIRU LAUT WIN!' : 'IT\'S A DRAW!';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.w / 2, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(title, VIEW.w / 2, 280);
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText(`SENJA FC  ${home} — ${away}  BIRU LAUT`, VIEW.w / 2, 350);
  // Scorers.
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  if (state.scorers.length === 0) {
    ctx.fillText('No goals — a goalless dusk derby.', VIEW.w / 2, 420);
  } else {
    state.scorers.forEach((s, i) => {
      ctx.fillText(`${s.at}   ${s.name}`, VIEW.w / 2, 410 + i * 28);
    });
  }
  const y0 = 410 + Math.max(1, state.scorers.length) * 28 + 18;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(
    `Match stats — passes ${state.stats.passes} • shots ${state.stats.shots} • tackles ${state.stats.tackles}`,
    VIEW.w / 2,
    y0,
  );
  // Restart button.
  ctx.fillStyle = '#ff7a1a';
  roundRect(ctx, VIEW.w / 2 - 170, y0 + 30, 340, 60, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  roundRect(ctx, VIEW.w / 2 - 170, y0 + 30, 340, 60, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.fillText('↻  PLAY AGAIN  (Enter)', VIEW.w / 2, y0 + 61);
}

/** Draw the whole frame. `state` is read-only here. */
export function draw(ctx, state) {
  ctx.save();
  if (state.shake > 0.4) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawSkyAndStands(ctx, state);
  drawPitch(ctx);
  drawGoals(ctx);
  // Depth order: players sorted by y so lower ones overlap upper ones.
  const players = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of players) drawPlayer(ctx, state, p);
  drawBall(ctx, state);
  drawConfetti(ctx, state);
  ctx.restore();

  drawHud(ctx, state);
  if (state.phase === 'goal') drawGoalBanner(ctx, state);
  if (state.paused) drawPaused(ctx);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'fulltime') drawFulltime(ctx, state);
}
