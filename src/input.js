// Keyboard and mouse state. read() returns what the player wants this frame.
export class Input {
  constructor(target = window) {
    this.down = new Set();
    this.queued = { blink: false, echo: false, thread: false, restart: false, climb: false };
    this.mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const used = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
    window.addEventListener('keydown', (e) => {
      if (used.has(e.code)) e.preventDefault();
      if (!e.repeat) {
        if (e.code === 'Space') this.queued.blink = true;
        if (e.code === 'KeyE') this.queued.echo = true;
        if (e.code === 'KeyQ') this.queued.thread = true;
        if (e.code === 'KeyR') this.queued.restart = true;
        if (e.code === 'KeyF') this.queued.climb = true;
      }
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    target.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    target.addEventListener('mousedown', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      if (e.button === 0) this.queued.echo = true;
      if (e.button === 2) this.queued.thread = true;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  read() {
    const d = this.down;
    const has = (...codes) => codes.some((c) => d.has(c));
    const out = {
      dx: (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0),
      dy: (has('KeyS', 'ArrowDown') ? 1 : 0) - (has('KeyW', 'ArrowUp') ? 1 : 0),
      sneak: has('ShiftLeft', 'ShiftRight'),
      ...this.queued,
    };
    this.queued = { blink: false, echo: false, thread: false, restart: false, climb: false };
    return out;
  }
}
