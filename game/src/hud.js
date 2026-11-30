// SCRAP KINGS — hud: health bars, timer, round pips, banners, the versus
// screen and the winner screen. All DOM over the 3D canvas.

import { FIGHTERS } from './fighters.js';

function el(id) { return document.getElementById(id); }

function moveRow(def, side) {
  const rows = def.keyMoves.map((km) => {
    const move = def.moves[km.key];
    const reachPct = Math.round((move.range / 2.7) * 100);
    return `<div class="move${km.key === 'super' ? ' super' : ''}">
      <div class="move-name">${km.key === 'super' ? '★ ' : ''}${move.label}</div>
      <div class="reach"><div class="reach-fill" style="width:${reachPct}%;background:${def.colorCss}"></div></div>
      <div class="move-note">${km.note}</div>
    </div>`;
  }).join('');
  const keys = side === 1
    ? 'A/D move · W jump · S block · F jab · G heavy · H special — at full SCRAP METER, H fires the SUPER'
    : 'Arrows move · Up jump · Down block · K jab · J lunge · ; special — at full SCRAP METER, ; fires the SUPER';
  return `<div class="fighter-card" style="--fc:${def.colorCss}">
    <div class="fighter-name">${def.name}</div>
    <div class="fighter-tag">${def.tagline}</div>
    ${rows}
    <div class="meter-note">SCRAP METER fills as your hits land. COUNTER-HIT: punish a whiffed heavy in its recovery for +50% damage.</div>
    <div class="fighter-keys">${keys}</div>
  </div>`;
}

export class Hud {
  constructor(onFight, onRematch, onToggleCpu) {
    this.onFight = onFight;
    this.onRematch = onRematch;
    this.onToggleCpu = onToggleCpu;
    this.cpuOn = true;
    this.buildVersus();
    el('fight-btn').addEventListener('click', () => this.onFight());
    el('rematch-btn').addEventListener('click', () => this.onRematch());
    el('cpu-toggle').addEventListener('click', () => this.onToggleCpu());
  }

  buildVersus() {
    el('versus-cards').innerHTML =
      moveRow(FIGHTERS.rustbucket, 1) +
      '<div class="vs-badge">VS</div>' +
      moveRow(FIGHTERS.sprocket, 2);
  }

  setCpu(on) {
    this.cpuOn = on;
    const b = el('cpu-toggle');
    b.textContent = on ? 'CPU P2: ON — solo play' : 'CPU P2: OFF — two humans';
    b.classList.toggle('on', on);
  }

  showVersus() {
    el('versus').classList.remove('hidden');
    el('winner').classList.add('hidden');
    el('hud').classList.add('hidden');
    this.setBanner('');
  }

  showHud() {
    el('versus').classList.add('hidden');
    el('winner').classList.add('hidden');
    el('hud').classList.remove('hidden');
  }

  setNames(p1, p2) {
    el('name-p1').textContent = p1.def.name;
    el('name-p2').textContent = p2.def.name;
    el('bar-p1').style.setProperty('--fc', p1.def.colorCss);
    el('bar-p2').style.setProperty('--fc', p2.def.colorCss);
  }

  update(p1, p2, secondsLeft) {
    el('hp-p1').style.width = `${Math.max(0, p1.hp)}%`;
    el('hp-p2').style.width = `${Math.max(0, p2.hp)}%`;
    // Ghost bars trail the real fill, so lost health reads as a chunk.
    el('ghost-p1').style.width = `${Math.max(0, p1.hp)}%`;
    el('ghost-p2').style.width = `${Math.max(0, p2.hp)}%`;
    el('meter-p1').style.width = `${Math.max(0, Math.min(100, p1.meter))}%`;
    el('meter-p2').style.width = `${Math.max(0, Math.min(100, p2.meter))}%`;
    el('meterbar-p1').classList.toggle('full', p1.meter >= 100);
    el('meterbar-p2').classList.toggle('full', p2.meter >= 100);
    el('timer').textContent = String(Math.max(0, Math.ceil(secondsLeft)));
    el('timer').classList.toggle('low', secondsLeft <= 10);
    el('pips-p1').textContent = '●'.repeat(p1.wins) + '○'.repeat(Math.max(0, 2 - p1.wins));
    el('pips-p2').textContent = '●'.repeat(p2.wins) + '○'.repeat(Math.max(0, 2 - p2.wins));
    el('hp-num-p1').textContent = Math.max(0, Math.round(p1.hp));
    el('hp-num-p2').textContent = Math.max(0, Math.round(p2.hp));
  }

  setBanner(text, sub = '') {
    const b = el('banner');
    b.innerHTML = text ? `<div class="banner-main">${text}</div>${sub ? `<div class="banner-sub">${sub}</div>` : ''}` : '';
    b.classList.toggle('hidden', !text);
  }

  flashTag(text) {
    const t = el('tag');
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(this._tagTimer);
    this._tagTimer = setTimeout(() => t.classList.add('hidden'), 650);
  }

  // Persistent tag for staged screenshots (no auto-hide).
  showTag(text) {
    clearTimeout(this._tagTimer);
    const t = el('tag');
    t.textContent = text;
    t.classList.remove('hidden');
  }

  // COUNTER! popup at the contact point. Stage x is in fighting-plane
  // units; the camera frames roughly ±5.8 units wide and y 1.15 centre,
  // so map the point straight to viewport percentages.
  showCounter(stageX, stageY) {
    const t = el('counter-pop');
    const leftPct = 50 + (stageX / 5.8) * 50;
    const topPct = 50 - ((stageY - 1.15) / 3.3) * 50;
    t.style.left = `${Math.max(8, Math.min(92, leftPct))}%`;
    t.style.top = `${Math.max(10, Math.min(80, topPct))}%`;
    t.classList.remove('hidden');
    t.classList.remove('pop');
    void t.offsetWidth; // restart the pop animation
    t.classList.add('pop');
    clearTimeout(this._counterTimer);
    this._counterTimer = setTimeout(() => t.classList.add('hidden'), 750);
  }

  // Persistent COUNTER! for staged screenshots (no auto-hide).
  showCounterStill(stageX, stageY) {
    clearTimeout(this._counterTimer);
    this.showCounter(stageX, stageY);
    clearTimeout(this._counterTimer);
  }

  showWinner(name, colorCss) {
    el('winner-name').textContent = `WINNER: ${name}`;
    el('winner-name').style.color = colorCss;
    el('winner').classList.remove('hidden');
  }
}
