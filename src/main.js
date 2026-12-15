import { VIEW_W, VIEW_H } from './config.js';
import { CityScene } from './scenes/CityScene.js';

// Whole-number scaling only, so every game pixel is the same size on screen.
const zoom = () =>
  Math.max(1, Math.floor(Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H)));

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  pixelArt: true,
  roundPixels: true,
  backgroundColor: '#111827',
  scale: { mode: Phaser.Scale.NONE, zoom: zoom() },
  scene: [CityScene],
});

window.addEventListener('resize', () => game.scale.setZoom(zoom()));
window.game = game; // handy in the browser console while developing
