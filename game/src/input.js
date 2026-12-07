// input.js — keyboard and mouse state, translated into logical pitch
// coordinates. The game reads this each frame; nothing here knows about
// match rules, so it can be unit-tested on its own.

import { VIEW } from './config.js';

const keys = new Set();
const pressed = new Set(); // keys pressed since the last frame was consumed

export const mouse = {
  x: VIEW.w / 2,
  y: VIEW.h / 2,
  inside: false,
  leftClicked: false, // consumed by the game once per click
  leftDown: false,
  rightClicked: false,
};

/** Movement keys, as a normalised {x, y} vector (WASD or arrows). */
export function moveVector() {
  let x = 0;
  let y = 0;
  if (keys.has('arrowleft') || keys.has('a')) x -= 1;
  if (keys.has('arrowright') || keys.has('d')) x += 1;
  if (keys.has('arrowup') || keys.has('w')) y -= 1;
  if (keys.has('arrowdown') || keys.has('s')) y += 1;
  if (x !== 0 && y !== 0) {
    x *= Math.SQRT1_2;
    y *= Math.SQRT1_2;
  }
  return { x, y };
}

export function isDown(code) {
  return keys.has(code);
}

export function sprintHeld() {
  return keys.has('shiftleft') || keys.has('shiftright');
}

export function shootHeld() {
  return keys.has(' ') || keys.has('x');
}

/** True once for the frame in which the key went down. */
export function wasPressed(code) {
  return pressed.has(code);
}

export function consumeFrame() {
  pressed.clear();
  mouse.leftClicked = false;
  mouse.rightClicked = false;
}

function keyName(event) {
  return event.key.length === 1 ? event.key.toLowerCase() : event.key.toLowerCase();
}

export function attachInput(canvas, toLogical) {
  window.addEventListener('keydown', (event) => {
    const name = keyName(event);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(name)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(name);
    keys.add(name);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyName(event));
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
  });
  canvas.addEventListener('mouseleave', () => {
    mouse.inside = false;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    if (event.button === 0) {
      mouse.leftDown = true;
      mouse.leftClicked = true;
    }
    if (event.button === 2) mouse.rightClicked = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouse.leftDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}
