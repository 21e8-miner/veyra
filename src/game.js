import { TILE } from './config.js';
import { CityMap, PLACES, T } from './map.js';
import { Player } from './player.js';
import { Guard } from './guard.js';

const centre = (t) => t * TILE + TILE / 2;
const ECHO_RANGE = 10 * TILE;
const THREAD_RANGE = 7 * TILE;
const THREAD_PICK = 1.6 * TILE; // how close the cursor must be to a Thread target
const TRIP_RADIUS = 2.2 * TILE;

// The whole game state and its rules. It knows nothing about how it is drawn:
// the view and the interface read from it and listen to the callbacks.
export class Game {
  constructor() {
    this.map = new CityMap();
    this.start = { x: centre(PLACES.playerStart.x), y: centre(PLACES.playerStart.y) };
    this.goal = { x: centre(PLACES.goal.x), y: centre(PLACES.goal.y) };
    this.player = new Player(this.map, this.start.x, this.start.y);
    this.guards = [
      new Guard(this.map, PLACES.marketPatrol),
      new Guard(this.map, [PLACES.sentryPost], { facing: PLACES.sentryPost.facing }),
    ];
    for (const g of this.guards) g.onCatch = () => this.caught();
    this.aim = { x: this.start.x, y: this.start.y }; // where the mouse points, in map pixels
    this.reachedGoal = false;
    this.objective = "Get into the bank's service yard: lure the sentry with Echo, then Thread the gate lever";
    this.region = '';
    // Callbacks the view and interface set.
    this.onMessage = null;
    this.onCaught = null;
    this.onEcho = null; // (point, luredAnyone)
    this.onThread = null; // (target, result)
    this.onFizzle = null; // (reason)
  }

  update(dt, input) {
    if (input.aim) this.aim = input.aim;
    this.player.update(dt, input);
    if (input.echo) this.castEcho();
    if (input.thread) this.castThread();
    for (const g of this.guards) {
      g.update(dt, this.player);
      if (this.wasCaught) break;
    }
    this.wasCaught = false;
    this.region = this.map.regionAt(Math.floor(this.player.x / TILE), Math.floor(this.player.y / TILE));

    if (!this.reachedGoal && Math.hypot(this.player.x - this.goal.x, this.player.y - this.goal.y) < 14) {
      this.reachedGoal = true;
      this.objective = 'Done. The bank interior comes in a later step.';
      if (this.onMessage) this.onMessage('You are inside the service yard.');
    }
  }

  // What Echo would do at the cursor right now: { ok } or { ok: false, reason }.
  echoCheck() {
    const p = this.player;
    const a = this.aim;
    if (p.charges <= 0) return { ok: false, reason: 'No lumen' };
    if (Math.hypot(a.x - p.x, a.y - p.y) > ECHO_RANGE) return { ok: false, reason: 'Too far' };
    if (this.map.tileAtPx(a.x, a.y) === T.WALL) return { ok: false, reason: 'Out of sight' };
    if (!this.map.lineOfSight(p.x, p.y, a.x, a.y, true)) return { ok: false, reason: 'Out of sight' };
    return { ok: true };
  }

  // Echo: a sound at the cursor. Guards in earshot walk over to look.
  castEcho() {
    const check = this.echoCheck();
    if (!check.ok) return this.fizzle(check.reason);
    this.player.charges--;
    const point = { x: this.aim.x, y: this.aim.y };
    let lured = false;
    for (const g of this.guards) if (g.hear(point.x, point.y) === 'lured') lured = true;
    if (this.onEcho) this.onEcho(point, lured);
    return true;
  }

  // The Thread target nearest the cursor, with whether it can be pulled from here.
  threadCheck() {
    const p = this.player;
    let best = null;
    for (const t of this.map.threadTargets) {
      const d = Math.hypot(t.x - this.aim.x, t.y - this.aim.y);
      if (d <= THREAD_PICK && (!best || d < best.d)) best = { target: t, d };
    }
    if (!best) return { ok: false, reason: 'Nothing to Thread there' };
    const t = best.target;
    if (p.charges <= 0) return { ok: false, target: t, reason: 'No lumen' };
    if (Math.hypot(t.x - p.x, t.y - p.y) > THREAD_RANGE) return { ok: false, target: t, reason: 'Too far' };
    if (!this.map.lineOfSight(p.x, p.y, t.x, t.y, true)) return { ok: false, target: t, reason: 'Out of sight' };
    return { ok: true, target: t };
  }

  // Thread: pull a marked object from a distance. A lever works its gate;
  // a barrel is yanked over and trips any guard standing close to it.
  castThread() {
    const check = this.threadCheck();
    if (!check.ok) return this.fizzle(check.reason);
    const t = check.target;
    this.player.charges--;
    const result = { tripped: 0 };
    if (t.kind === 'lever') {
      this.map.setGate(!this.map.gate.open);
      result.gateOpen = this.map.gate.open;
      if (this.onMessage) this.onMessage(result.gateOpen ? 'The gate drops open.' : 'The gate rises shut.');
    } else {
      for (const g of this.guards) {
        if (Math.hypot(g.x - t.x, g.y - t.y) <= TRIP_RADIUS) {
          g.trip();
          result.tripped++;
        }
      }
    }
    if (this.onThread) this.onThread(t, result);
    return true;
  }

  fizzle(reason) {
    if (this.onFizzle) this.onFizzle(reason);
    return false;
  }

  // Nothing is lost yet: loot and heat come in later steps. An opened gate stays open.
  caught() {
    this.wasCaught = true;
    this.player.moveTo(this.start.x, this.start.y);
    for (const g of this.guards) g.reset();
    if (this.onCaught) this.onCaught();
    if (this.onMessage) this.onMessage('Caught. You wake at the hideout.');
  }
}
