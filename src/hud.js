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
    this.tasks = $('tasks');
    this.prompt = $('prompt');
    this.done = $('done');
    this.last = {};
    this.timer = null;

    for (let i = 0; i < game.player.maxCharges; i++) {
      this.charges.appendChild(document.createElement('i'));
    }
    game.onMessage = (text) => this.say(text);
    game.onFizzle = (reason) => this.say(reason, 900);
    game.onDone = (job) => this.showDone(job);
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
    let state = URGENCY.find((s) => g.guards.some((guard) => guard.state === s));
    if (g.job.alarm) state = 'alarm';
    this.set(this.watch, 'watch', state === 'alarm' ? (g.hunted ? 'Alarm: they know where you are' : 'Alarm raised') : WATCH_LABELS[state]);
    this.set(this.prompt, 'prompt', g.prompt);
    this.prompt.classList.toggle('on', !!g.prompt);
    if (this.last.state !== state) {
      this.last.state = state;
      this.watch.dataset.state = state;
    }
    // The job checklist, shown while you are on the job. Done items are filled diamonds.
    const list = g.tasks.map((t) => `${t.done ? 1 : 0}${t.text}`).join('|');
    if (this.last.tasks !== list) {
      this.last.tasks = list;
      this.tasks.innerHTML = '';
      for (const t of g.tasks) {
        const li = document.createElement('li');
        li.textContent = t.text;
        if (t.done) li.className = 'done';
        this.tasks.appendChild(li);
      }
    }
    if (this.last.charges !== g.player.charges) {
      this.last.charges = g.player.charges;
      [...this.charges.children].forEach((el, i) => el.classList.toggle('full', i < g.player.charges));
    }
  }

  showDone(job) {
    const purses = Math.round((job.crowns - (job.core ? 1000 : 0)) / 120);
    document.getElementById('done-haul').textContent =
      `The Veil core${purses ? ` and ${purses} purse${purses > 1 ? 's' : ''} of crowns` : ''}: ${job.crowns.toLocaleString()} crowns in all.`;
    document.getElementById('done-style').textContent = job.alarm
      ? `A loud job. ${job.alarmCause} The watch will remember.`
      : 'A clean job. No alarm was raised.';
    this.done.classList.add('on');
  }

  say(text, ms = 2600) {
    this.message.textContent = text;
    this.message.classList.add('on');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.message.classList.remove('on'), ms);
  }
}
