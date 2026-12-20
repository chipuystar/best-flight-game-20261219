// Keyboard and mouse stick: mouse position steers, keys trim,
// the wheel works the throttle, clicks press the HUD buttons.

export function createInput(canvas, hooks) {
  const keys = new Set();
  const input = {
    bank: 0, pitch: 0, mouseX: 0, mouseY: 0,
    throttleUp: false, throttleDown: false, boost: false, brake: false,
  };
  let mouseSeen = false;

  function refresh() {
    input.bank = (keys.has('d') || keys.has('arrowright') ? 1 : 0)
      - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    input.pitch = (keys.has('arrowup') ? 1 : 0) - (keys.has('arrowdown') ? 1 : 0);
    input.throttleUp = keys.has('w');
    input.throttleDown = keys.has('s');
    input.boost = keys.has('shift');
    input.brake = keys.has(' ');
  }

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys.add(k); refresh(); hooks.wake();
    if (e.repeat) return;
    if (k === 'c') hooks.camera();
    if (k === 'p') hooks.pause();
    if (k === 'r') hooks.restart();
    if (k === 'm') hooks.mute();
    if (k === 'f') hooks.drop();
    if (k === '1' || k === '2' || k === '3') hooks.sortie(Number(k) - 1);
    if (k === 'enter' && hooks.phase() === 'debrief') hooks.next();
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); refresh(); });
  window.addEventListener('blur', () => { keys.clear(); refresh(); });

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    mouseSeen = true;
    input.mouseX = Math.abs(nx) < 0.08 ? 0 : nx * 0.85;
    input.mouseY = Math.abs(ny) < 0.1 ? 0 : -ny * 0.7;
  });
  canvas.addEventListener('pointerleave', () => { input.mouseX = 0; input.mouseY = 0; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); hooks.wake();
    hooks.wheel(e.deltaY < 0 ? 0.06 : -0.06);
  }, { passive: false });
  canvas.addEventListener('pointerdown', (e) => {
    hooks.wake();
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * 1280;
    const y = (e.clientY - r.top) / r.height * 720;
    hooks.click(x, y);
  });

  return { input, get mouseSeen() { return mouseSeen; } };
}
