import { Game } from './game.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { View } from './render/view.js';

const game = new Game();
const input = new Input();
const view = new View(game, document.getElementById('view'));
const hud = new Hud(game);

let last = performance.now();
function frame(now) {
  view.adapt((now - last) / 1000);
  const dt = Math.min(now - last, 50) / 1000;
  last = now;
  const wants = input.read();
  wants.aim = view.pick(input.mouse);
  if (wants.restart && game.job.done) location.reload(); // run the job again
  game.update(dt, wants);
  view.render(dt);
  hud.update();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handy in the browser console while developing.
window.veyra = { game, view, hud, input };
