// Keyboard state. read() returns what the player wants this frame.
export class Input {
  constructor() {
    this.down = new Set();
    this.blinkQueued = false;
    const used = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
    window.addEventListener('keydown', (e) => {
      if (used.has(e.code)) e.preventDefault();
      if (e.code === 'Space' && !e.repeat) this.blinkQueued = true;
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
  }

  read() {
    const d = this.down;
    const has = (...codes) => codes.some((c) => d.has(c));
    const out = {
      dx: (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0),
      dy: (has('KeyS', 'ArrowDown') ? 1 : 0) - (has('KeyW', 'ArrowUp') ? 1 : 0),
      sneak: has('ShiftLeft', 'ShiftRight'),
      blink: this.blinkQueued,
    };
    this.blinkQueued = false;
    return out;
  }
}
