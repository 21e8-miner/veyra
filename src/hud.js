// The interface is ordinary HTML laid over the 3D view, so text stays sharp at any size.
const WATCH_LABELS = {
  patrol: 'On patrol',
  investigate: 'Investigating',
  search: 'Searching',
  pursue: 'In pursuit',
  return: 'Returning to post',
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
    this.set(this.watch, 'watch', WATCH_LABELS[g.guard.state]);
    if (this.last.state !== g.guard.state) {
      this.last.state = g.guard.state;
      this.watch.dataset.state = g.guard.state;
    }
    if (this.last.charges !== g.player.charges) {
      this.last.charges = g.player.charges;
      [...this.charges.children].forEach((el, i) => el.classList.toggle('full', i < g.player.charges));
    }
  }

  say(text) {
    this.message.textContent = text;
    this.message.classList.add('on');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.message.classList.remove('on'), 2600);
  }
}
