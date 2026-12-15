import { TILE } from './config.js';
import { CityMap, PLACES } from './map.js';
import { Player } from './player.js';
import { Guard } from './guard.js';
import { Camera } from './camera.js';

const centre = (t) => t * TILE + TILE / 2;
const ECHO_RANGE = 10 * TILE;
const THREAD_RANGE = 7 * TILE;
const THREAD_PICK = 1.6 * TILE; // how close the cursor must be to a Thread target
const TRIP_RADIUS = 2.2 * TILE;
const REACH = 1.5 * TILE; // how close you must be to pick something up
const DOOR_REACH = 1.25 * TILE;
const CONSOLE_REACH = 1.6 * TILE;
const HUNT_FOR = 12; // seconds after the alarm during which the watch knows roughly where you are
const HUNT_EVERY = 2.5;
const WHISTLE_RANGE = 14 * TILE; // a chasing guard's whistle brings others this close
const NAMES = { key: 'the security key', ledger: 'the ledger with the vault code', core: 'the Veil core', purse: 'a purse of crowns' };

// The whole game state and its rules. It knows nothing about how it is drawn:
// the view and the interface read from it and listen to the callbacks.
export class Game {
  constructor() {
    this.map = new CityMap();
    const m = this.map;
    this.start = { x: centre(PLACES.playerStart.x), y: centre(PLACES.playerStart.y) };
    this.goal = this.start; // where to bring the haul
    this.player = new Player(m, this.start.x, this.start.y);
    this.warden = new Guard(m, PLACES.wardenPatrol, {
      kind: 'warden',
      range: 6 * TILE,
      halfCone: 0.55,
      fill: 1.3,
      leash: { x0: 65, y0: 2, x1: 84, y1: 13 },
    });
    this.guards = [
      new Guard(m, PLACES.marketPatrol),
      new Guard(m, [PLACES.sentryPost], { post: { facing: PLACES.sentryPost.facing } }),
      this.warden,
      // Two watchmen wait inside the City Watch post until the alarm calls them out.
      new Guard(m, [PLACES.watchDoor], { post: { facing: Math.PI / 2 }, reserve: true }),
      new Guard(m, [{ x: PLACES.watchDoor.x - 2, y: PLACES.watchDoor.y }], { post: { facing: Math.PI / 2 }, reserve: true }),
      ...PLACES.checkpoints.map((cp) => new Guard(m, [cp.post], { post: { facing: cp.facing }, reserve: true, spawn: cp.spawn, halfCone: 0.8, range: 8 * TILE })),
    ];
    for (const g of this.guards) g.onCatch = () => this.caught();
    this.cameras = m.cameras.map((spec) => new Camera(m, spec));
    this.aim = { x: this.start.x, y: this.start.y }; // where the mouse points, in map pixels
    this.region = '';
    this.resetJob();
    // Callbacks the view and interface set.
    this.onMessage = null;
    this.onCaught = null;
    this.onEcho = null; // (point, luredAnyone)
    this.onThread = null; // (target, result)
    this.onFizzle = null; // (reason)
    this.onAlarm = null;
    this.onDone = null;
  }

  // Everything about the current robbery. Reset when you are caught.
  resetJob() {
    this.job = { key: false, code: false, core: false, crowns: 0, alarm: false, security: true, done: false, alarmCause: '' };
    this.map.resetBank();
    for (const c of this.cameras) c.reset();
    this.nagged = {}; // so "it's locked" is said once per visit, not every frame
  }

  update(dt, input) {
    if (this.job.done) return;
    this.clock = (this.clock || 0) + dt;
    if (input.aim) this.aim = input.aim;
    if (input.climb) this.player.startClimb();
    this.player.update(dt, input);
    if (input.echo) this.castEcho();
    if (input.thread) this.castThread();
    this.interact();

    const p = this.player;
    const b = this.map.beams;
    const tx = Math.floor(p.x / TILE);
    const ty = Math.floor(p.y / TILE);
    if (b.on && tx >= b.x0 && tx <= b.x1 && ty >= b.y0 && ty <= b.y1) this.raiseAlarm('You broke a beam.');
    for (const c of this.cameras) if (c.update(dt, p)) this.raiseAlarm('A camera saw you.');

    this.wasCaught = false;
    for (const g of this.guards) {
      g.update(dt, p);
      if (this.wasCaught) return;
    }
    if (this.warden.state === 'pursue') this.raiseAlarm('The warden saw you.');
    this.whistle(dt);
    this.hunt();
    p.updateHiding(this.guards.some((g) => g.seesPlayer));
    this.region = this.map.regionAt(tx, ty);

    if (this.job.core && Math.hypot(p.x - this.goal.x, p.y - this.goal.y) < 1.2 * TILE) {
      // You cannot lead the watch to your own door.
      if (this.guards.some((g) => g.active && g.state === 'pursue')) {
        if (!this.nagged.home) this.say("You can't lead the watch home. Lose them first.");
        this.nagged.home = true;
      } else this.finish();
    } else this.nagged.home = false;
  }

  // Things that happen by walking up to them: picking up items, unlocking doors, the console.
  interact() {
    const p = this.player;
    const m = this.map;
    const near = (x, y, r) => Math.hypot(p.x - x, p.y - y) < r;

    for (const item of m.items) if (!item.taken && near(item.x, item.y, REACH)) this.take(item);

    for (const [id, door] of Object.entries(m.doors)) {
      if (door.open) continue;
      const close = near(centre(door.x), centre(door.y), DOOR_REACH);
      if (!close) {
        this.nagged[id] = false;
        continue;
      }
      if (this.job[door.needs]) {
        m.setDoor(door, true);
        this.say(id === 'vault' ? 'You dial the code. The vault door swings open.' : 'The key turns. The security room is open.');
      } else if (!this.nagged[id]) {
        this.nagged[id] = true;
        this.say(id === 'vault' ? 'The vault needs a code.' : 'Locked. The key must be somewhere in the bank.');
      }
    }

    if (this.job.security && near(m.console.x, m.console.y, CONSOLE_REACH)) {
      this.job.security = false;
      m.beams.on = false;
      for (const c of this.cameras) c.enabled = false;
      this.say('You throw the breaker. Cameras and beams are down.');
    }
  }

  take(item, viaThread = false) {
    item.taken = true;
    const target = this.map.threadTargets.find((t) => t.item === item);
    if (target) target.active = false;
    if (item.kind === 'key') this.job.key = true;
    if (item.kind === 'ledger') this.job.code = true;
    if (item.kind === 'core') this.job.core = true;
    this.job.crowns += item.value || 0;
    const extra = item.kind === 'core' ? ' Now get it back to the hideout.' : '';
    this.say(`${viaThread ? 'Threaded' : 'Took'} ${NAMES[item.kind]}.${extra}`);
  }

  // A guard who is chasing you and can see you blows a whistle: others nearby come running
  // to where you are. Once every couple of seconds, so a chase builds rather than snowballs.
  whistle(dt) {
    this.whistleWait = Math.max(0, (this.whistleWait || 0) - dt);
    if (this.whistleWait > 0) return;
    const p = this.player;
    const caller = this.guards.find((g) => g.active && g.state === 'pursue' && g.seesPlayer);
    if (!caller) return;
    this.whistleWait = 2;
    for (const g of this.guards) {
      if (g !== caller && Math.hypot(g.x - caller.x, g.y - caller.y) < WHISTLE_RANGE) g.respond(p.x, p.y, p.level);
    }
    if (this.onWhistle) this.onWhistle(caller);
  }

  // Just after the alarm, bystanders and bells give you away: every few seconds the street
  // watch is sent to where you are. Hiding in a barrel or getting onto the roofs breaks it.
  get hunted() {
    return this.job.alarm && this.clock < this.job.huntUntil;
  }

  hunt() {
    if (!this.hunted || this.clock < this.job.nextHunt) return;
    this.job.nextHunt = this.clock + HUNT_EVERY;
    const p = this.player;
    if (p.hidden) return;
    for (const g of this.guards) if (g !== this.warden && !g.spawn) g.respond(p.x, p.y, p.level); // checkpoints hold their posts
  }

  raiseAlarm(cause) {
    if (this.job.alarm) return;
    this.job.alarm = true;
    this.job.alarmCause = cause;
    this.job.huntUntil = (this.clock || 0) + HUNT_FOR;
    this.job.nextHunt = (this.clock || 0) + 1.5; // give them a moment to hear the bells
    for (const g of this.guards) g.alerted = true;
    this.warden.alert(this.player);
    const door = { x: centre(PLACES.bankDoor.x), y: centre(PLACES.bankDoor.y) };
    for (const g of this.guards) if (g.reserve) g.callOut();
    for (const g of this.guards) if (g !== this.warden && !g.spawn) g.respond(door.x, door.y);
    this.say(`${cause} The alarm is ringing.`);
    if (this.onAlarm) this.onAlarm();
  }

  finish() {
    this.job.done = true;
    if (this.onDone) this.onDone(this.job);
  }

  // The current goal in a sentence, for the interface.
  get objective() {
    const j = this.job;
    if (j.done) return 'The job is done.';
    if (j.core && j.alarm) return 'The watch is out and holding the crossings. Lose them over the rooftops or in a rain barrel, and get the core home.';
    if (j.core) return 'Get the Veil core back to the hideout.';
    if (j.alarm) return 'The alarm is up. Grab the core or get out.';
    return 'Rob the Bank of the Veil. Its vault holds the Veil core.';
  }

  // A short hint about what you can do right here, for the interface. Empty when there is none.
  get prompt() {
    const p = this.player;
    if (p.climb) return '';
    if (p.hidden) return 'Hidden. Move to leave the barrel.';
    const ladder = p.ladderInReach();
    if (ladder) return p.level === 'roof' ? (ladder.fireEscape ? 'F  climb down the fire escape' : 'F  climb down') : ladder.fireEscape ? 'F  climb the fire escape' : 'F  climb';
    if (p.level === 'ground' && this.map.hideSpotAt(Math.floor(p.x / TILE), Math.floor(p.y / TILE))) {
      return this.guards.some((g) => g.seesPlayer) ? 'Someone is watching. You cannot hide yet.' : 'Stand still to hide in the barrel.';
    }
    return '';
  }

  // The checklist the interface shows under the objective.
  get tasks() {
    const j = this.job;
    return [
      { text: 'Vault code: a ledger in the records room', done: j.code },
      { text: 'Security key: the side office (optional)', done: j.key },
      { text: 'Security console: cameras and beams off (optional)', done: !j.security },
      { text: 'The Veil core, in the vault', done: j.core },
      { text: 'Back to the hideout', done: j.done },
    ];
  }

  // What Echo would do at the cursor right now: { ok } or { ok: false, reason }.
  echoCheck() {
    const p = this.player;
    const a = this.aim;
    if (p.charges <= 0) return { ok: false, reason: 'No lumen' };
    if (Math.hypot(a.x - p.x, a.y - p.y) > ECHO_RANGE) return { ok: false, reason: 'Too far' };
    if (this.map.blocksSightPx(a.x, a.y)) return { ok: false, reason: 'Out of sight' };
    // From the rooftops you can see down over the walls.
    if (p.level !== 'roof' && !this.map.lineOfSight(p.x, p.y, a.x, a.y, true)) return { ok: false, reason: 'Out of sight' };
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
      if (!t.active) continue;
      const d = Math.hypot(t.x - this.aim.x, t.y - this.aim.y);
      if (d <= THREAD_PICK && (!best || d < best.d)) best = { target: t, d };
    }
    if (!best) return { ok: false, reason: 'Nothing to Thread there' };
    const t = best.target;
    if (p.charges <= 0) return { ok: false, target: t, reason: 'No lumen' };
    if (Math.hypot(t.x - p.x, t.y - p.y) > THREAD_RANGE) return { ok: false, target: t, reason: 'Too far' };
    if (p.level !== 'roof' && !this.map.lineOfSight(p.x, p.y, t.x, t.y, true)) return { ok: false, target: t, reason: 'Out of sight' };
    return { ok: true, target: t };
  }

  // Thread: pull a marked object from a distance. A lever works its gate; a barrel is yanked
  // over and trips any guard close to it; a vent grate comes off; an item flies to your hand.
  castThread() {
    const check = this.threadCheck();
    if (!check.ok) return this.fizzle(check.reason);
    const t = check.target;
    this.player.charges--;
    const result = { tripped: 0 };
    if (t.kind === 'lever') {
      this.map.setGate(!this.map.gate.open);
      result.gateOpen = this.map.gate.open;
      this.say(result.gateOpen ? 'The gate drops open.' : 'The gate rises shut.');
    } else if (t.kind === 'vent') {
      this.map.setVent(true);
      this.say('The grate comes away. The vent is big enough to crawl through.');
    } else if (t.kind === 'item') {
      this.take(t.item, true);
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

  say(text) {
    if (this.onMessage) this.onMessage(text);
  }

  // Caught: the haul is lost and the bank is put back as it was. Spells and charges stay.
  caught() {
    this.wasCaught = true;
    const hadLoot = this.job.core || this.job.crowns > 0;
    this.player.moveTo(this.start.x, this.start.y);
    for (const g of this.guards) g.reset();
    this.resetJob();
    if (this.onCaught) this.onCaught();
    this.say(hadLoot ? 'Caught. The haul is gone; you wake at the hideout.' : 'Caught. You wake at the hideout.');
  }
}
