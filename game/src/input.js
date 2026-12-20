// Keyboard + mouse. Held keys steer; one-shot presses queue as flags.
export function createInput(canvas) {
  const held = new Set();
  const input = { steer: 0, climb: 0, throttle: 0, spray: false, mouseX: 0, mouseY: 0,
    pressed: new Set() };
  const keys = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', ArrowDown: 'down', KeyW: 'w', KeyS: 's', ShiftLeft: 'spray', ShiftRight: 'spray',
  };
  window.addEventListener('keydown', e => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (keys[e.code]) held.add(keys[e.code]);
    if (!e.repeat) input.pressed.add(e.code);
  });
  window.addEventListener('keyup', e => { if (keys[e.code]) held.delete(keys[e.code]); });
  canvas.addEventListener('pointermove', e => {
    input.mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
    input.mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
  });
  input.poll = () => {
    input.steer = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    input.climb = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);
    input.throttle = (held.has('w') ? 1 : 0) - (held.has('s') ? 1 : 0);
    input.spray = held.has('spray');
    return input;
  };
  input.take = code => { const had = input.pressed.has(code); input.pressed.delete(code); return had; };
  return input;
}
