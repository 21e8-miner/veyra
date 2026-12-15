// The interface is ordinary HTML laid over the 3D view, so text stays sharp at any size.
// When guards are in different states, the interface shows the most urgent one.
const URGENCY = ['pursue', 'investigate', 'search', 'return', 'stunned', 'patrol'];

const WATCH_LABELS = {
  patrol: 'On patrol',
  investigate: 'Investigating',
  search: 'Searching',
  pursue: 'In pursuit',
  return: 'Returning to post',
  stunned: 'Stunned',
};

export class Hud {
  constructor(game) {
    this.game = game;
    const $ = (id) => document.getElementById(id);
    this.region = $('region');
    this.objective = $('objective');
    this.watch = $('watch');
    this.charges = $('charges');
    this.message = $('message');
    this.flash = $('flash');
    this.last = {};
    this.timer = null;

    for (let i = 0; i < game.player.maxCharges; i++) {
      this.charges.appendChild(document.createElement('i'));
    }
    game.onMessage = (text) => this.say(text);
    game.onFizzle = (reason) => this.say(reason, 900);
    game.onCaught = () => {
      this.flash.classList.remove('on');
      void this.flash.offsetWidth; // restart the animation
      this.flash.classList.add('on');
    };
  }

  set(el, key, value) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    el.textContent = value;
  }

  update() {
    const g = this.game;
    this.set(this.region, 'region', g.region);
    this.set(this.objective, 'objective', g.objective);
    const state = URGENCY.find((s) => g.guards.some((guard) => guard.state === s));
    this.set(this.watch, 'watch', WATCH_LABELS[state]);
    if (this.last.state !== state) {
      this.last.state = state;
      this.watch.dataset.state = state;
    }
    if (this.last.charges !== g.player.charges) {
      this.last.charges = g.player.charges;
      [...this.charges.children].forEach((el, i) => el.classList.toggle('full', i < g.player.charges));
    }
  }

  say(text, ms = 2600) {
    this.message.textContent = text;
    this.message.classList.add('on');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.message.classList.remove('on'), ms);
  }
}
