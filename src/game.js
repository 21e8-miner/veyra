import { TILE } from './config.js';
import { CityMap, PLACES } from './map.js';
import { Player } from './player.js';
import { Guard } from './guard.js';

const centre = (t) => t * TILE + TILE / 2;

// The whole game state and its rules. It knows nothing about how it is drawn:
// the view and the interface read from it and listen to the two callbacks.
export class Game {
  constructor() {
    this.map = new CityMap();
    this.start = { x: centre(PLACES.playerStart.x), y: centre(PLACES.playerStart.y) };
    this.goal = { x: centre(PLACES.bankDoor.x), y: centre(PLACES.bankDoor.y) };
    this.player = new Player(this.map, this.start.x, this.start.y);
    this.guard = new Guard(this.map, PLACES.marketPatrol);
    this.guard.onCatch = () => this.caught();
    this.reachedGoal = false;
    this.objective = 'Cross the market to the bank door without being caught';
    this.region = '';
    this.onMessage = null;
    this.onCaught = null;
  }

  update(dt, input) {
    this.player.update(dt, input);
    this.guard.update(dt, this.player);
    this.region = this.map.regionAt(Math.floor(this.player.x / TILE), Math.floor(this.player.y / TILE));

    if (!this.reachedGoal && Math.hypot(this.player.x - this.goal.x, this.player.y - this.goal.y) < 12) {
      this.reachedGoal = true;
      this.objective = 'Done. The bank interior comes in a later step.';
      if (this.onMessage) this.onMessage('You reached the bank door.');
    }
  }

  // Nothing is lost yet: loot and heat come in later steps.
  caught() {
    this.player.moveTo(this.start.x, this.start.y);
    this.guard.reset();
    if (this.onCaught) this.onCaught();
    if (this.onMessage) this.onMessage('Caught. You wake at the hideout.');
  }
}
