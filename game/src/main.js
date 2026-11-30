// SCRAP KINGS — main: boot, screens flow (versus → rounds → winner),
// the 60fps fixed-step loop, hit-stop, round/match flow, ?shot= staging
// and the debug hooks the play-test drives.

import * as THREE from 'three';
import { FIGHTERS, MAX_HP, ROUNDS_TO_WIN, ROUND_TIME_SECONDS } from './fighters.js';
import { createFighter, resetFighterForRound, updateFighter, facingEachOther, canAct } from './combat.js';
import { KeyboardInput, CpuBrain, P1_MAP, P2_MAP } from './input.js';
import { Stage } from './stage.js';
import { Effects } from './effects.js';
import { AudioSynth } from './audio.js';
import { Hud } from './hud.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;

export class Game {
  constructor() {
    this.container = document.getElementById('game');
    this.stage = new Stage(this.container);
    this.fx = new Effects(this.stage.scene, this.stage);
    this.audio = new AudioSynth();
    this.input = new KeyboardInput();
    this.cpu = new CpuBrain();
    this.cpuOn = true;
    this.rng = Math.random;

    this.p1 = createFighter(FIGHTERS.rustbucket, -2.2, 1);
    this.p2 = createFighter(FIGHTERS.sprocket, 2.2, -1);
    this.modelP1 = this.stage.buildFighter(FIGHTERS.rustbucket);
    this.modelP2 = this.stage.buildFighter(FIGHTERS.sprocket);

    this.screen = 'versus'; // versus | intro | fight | roundEnd | matchEnd
    this.round = 1;
    this.timerFrames = ROUND_TIME_SECONDS * 60;
    this.frame = 0;
    this.hitstop = 0;
    this.bannerTimer = 0;
    this.frozen = false; // shot mode: render the staged frame, never advance
    this.shotName = null;

    this.hud = new Hud(
      () => this.startMatch(),
      () => this.rematch(),
      () => this.toggleCpu(),
    );
    this.hud.setCpu(true);
    this.hud.setNames(this.p1, this.p2);
    this.hud.showVersus();

    this.ctx = {
      fx: this.fx,
      audio: this.audio,
      hitstop: 0,
      counter: null, // set by combat when a counter-hit lands this step
      super: null, // set by combat when a SUPER starts this step
    };
    this.counterCount = 0; // counter-hits this match (play-test evidence)

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' && this.screen === 'versus') this.startMatch();
      if (e.code === 'KeyR' && this.screen === 'matchEnd') this.rematch();
      if (e.code === 'KeyC' && this.screen === 'versus') this.toggleCpu();
      if (e.code === 'KeyM') { this.audio.muted = !this.audio.muted; }
    });
    window.addEventListener('resize', () => {
      this.stage.resize(this.container.clientWidth, this.container.clientHeight);
    });

    // Debug hooks for the headless play-test (never used by the game itself).
    window.__sk = {
      game: this,
      state: () => ({
        screen: this.screen, round: this.round, counters: this.counterCount,
        p1: { x: +this.p1.x.toFixed(2), y: +this.p1.y.toFixed(2), hp: this.p1.hp, state: this.p1.state, wins: this.p1.wins, move: this.p1.moveId, meter: this.p1.meter, moveFrame: this.p1.moveFrame },
        p2: { x: +this.p2.x.toFixed(2), y: +this.p2.y.toFixed(2), hp: this.p2.hp, state: this.p2.state, wins: this.p2.wins, move: this.p2.moveId, meter: this.p2.meter, moveFrame: this.p2.moveFrame },
        timer: Math.ceil(this.timerFrames / 60),
      }),
      setTimer: (s) => { this.timerFrames = Math.max(0, Math.round(s * 60)); },
      setHp: (who, hp) => { (who === 'p1' ? this.p1 : this.p2).hp = hp; },
      setMeter: (who, v) => { (who === 'p1' ? this.p1 : this.p2).meter = v; },
      setPos: (who, x) => { (who === 'p1' ? this.p1 : this.p2).x = x; },
      setCpu: (on) => { this.cpuOn = on; this.hud.setCpu(on); },
      start: () => this.startMatch(),
      errors: [],
    };
    window.addEventListener('error', (e) => window.__sk.errors.push(String(e.message)));
    window.addEventListener('unhandledrejection', (e) => window.__sk.errors.push(String(e.reason)));

    // DOM bridge for headless play-testing: this harness's page.evaluate runs
    // in an isolated world and cannot read the page's own window globals, so
    // state and command results travel through DOM attributes instead.
    // (The game itself never reads these; they are test-only plumbing.)
    this.debugEl = document.createElement('div');
    this.debugEl.id = 'sk-debug';
    this.debugEl.style.display = 'none';
    document.body.appendChild(this.debugEl);
    window.addEventListener('sk-cmd', (e) => {
      const { cmd, args, id } = e.detail || {};
      let result = null;
      try {
        const fn = window.__sk[cmd];
        result = typeof fn === 'function' ? fn(...(args || [])) : { error: `no such command: ${cmd}` };
      } catch (err) { result = { error: String(err && err.message ? err.message : err) }; }
      document.body.setAttribute(`data-sk-result-${id}`, JSON.stringify(result ?? null));
    });

    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (shot) {
      this.shotName = shot;
      this.frozen = true;
      stageShot(shot, this);
    }

    this.last = performance.now();
    this.acc = 0;
    requestAnimationFrame((t) => this.loop(t));
  }

  toggleCpu() {
    this.cpuOn = !this.cpuOn;
    this.hud.setCpu(this.cpuOn);
    this.audio.uiClick();
  }

  startMatch() {
    this.audio.ensure();
    this.audio.uiClick();
    this.p1.wins = 0;
    this.p2.wins = 0;
    this.p1.meter = 0; // meter carries between rounds, never between matches
    this.p2.meter = 0;
    this.counterCount = 0;
    this.round = 1;
    this.startRound();
  }

  rematch() {
    this.startMatch();
  }

  startRound() {
    resetFighterForRound(this.p1, -2.2, 1);
    resetFighterForRound(this.p2, 2.2, -1);
    this.timerFrames = ROUND_TIME_SECONDS * 60;
    this.hitstop = 0;
    this.screen = 'intro';
    this.bannerTimer = 75; // "ROUND N" then "FIGHT!"
    this.hud.showHud();
    this.hud.setNames(this.p1, this.p2);
    this.hud.update(this.p1, this.p2, ROUND_TIME_SECONDS);
    this.hud.setBanner(`ROUND ${this.round}`, 'First to 2 rounds takes the scrapyard');
  }

  endRound(winner) {
    const loser = winner === this.p1 ? this.p2 : this.p1;
    winner.wins += 1;
    winner.state = 'victory';
    winner.stateFrame = 0;
    loser.state = 'down';
    loser.stateFrame = 0;
    loser.hp = Math.max(0, loser.hp);
    this.screen = 'roundEnd';
    this.bannerTimer = 150;
    this.audio.bell();
    this.fx.spawnDust(loser.x, 0.05);
    this.hud.setBanner('K.O.', `${winner.def.name} takes round ${this.round}`);
    this.hud.update(this.p1, this.p2, Math.ceil(this.timerFrames / 60));
  }

  endRoundTimeout() {
    const winner = this.p1.hp === this.p2.hp
      ? (this.p1.x < this.p2.x ? this.p1 : this.p2) // exact tie: nearer centre wins
      : (this.p1.hp > this.p2.hp ? this.p1 : this.p2);
    const loser = winner === this.p1 ? this.p2 : this.p1;
    winner.wins += 1;
    winner.state = 'victory';
    winner.stateFrame = 0;
    loser.state = 'down';
    loser.stateFrame = 0;
    this.screen = 'roundEnd';
    this.bannerTimer = 150;
    this.audio.bell();
    this.hud.setBanner('TIME UP', `${winner.def.name} takes round ${this.round} on health`);
    this.hud.update(this.p1, this.p2, 0);
  }

  endMatch(winner) {
    this.screen = 'matchEnd';
    this.hud.setBanner('');
    this.hud.showWinner(winner.def.name, winner.def.colorCss);
    this.audio.bell();
  }

  step() {
    this.stepInner();
    this.input.endFrame(); // consume this frame's edge-triggered presses
  }

  stepInner() {
    this.frame += 1;
    if (this.hitstop > 0) { this.hitstop -= 1; return; }

    if (this.screen === 'intro') {
      this.bannerTimer -= 1;
      if (this.bannerTimer === 30) this.hud.setBanner('FIGHT!');
      if (this.bannerTimer <= 0) {
        this.screen = 'fight';
        this.hud.setBanner('');
      }
      return;
    }
    if (this.screen === 'roundEnd') {
      this.bannerTimer -= 1;
      if (this.bannerTimer <= 0) {
        if (this.p1.wins >= ROUNDS_TO_WIN || this.p2.wins >= ROUNDS_TO_WIN) {
          this.endMatch(this.p1.wins >= ROUNDS_TO_WIN ? this.p1 : this.p2);
        } else {
          this.round += 1;
          this.startRound();
        }
      }
      return;
    }
    if (this.screen !== 'fight') return;

    this.timerFrames -= 1;
    if (this.timerFrames <= 0) {
      this.endRoundTimeout();
      return;
    }

    facingEachOther(this.p1, this.p2);
    const in1 = this.input.readPlayer(P1_MAP, 'p1');
    let in2;
    if (this.cpuOn) {
      in2 = this.cpu.decide(this.p2, this.p1, this.frame, this.rng);
      // CPU never dashes into the void: keep its plan sane.
      in2 = { move: in2.move, jump: !!in2.jump, block: !!in2.block, attack: in2.attack, dash: in2.dash || 0 };
    } else {
      in2 = this.input.readPlayer(P2_MAP, 'p2');
    }
    this.applyDash(this.p1, in1);
    this.applyDash(this.p2, in2);

    this.ctx.hitstop = 0;
    this.ctx.counter = null;
    this.ctx.super = null;
    updateFighter(this.p1, this.p2, in1, this.ctx, this.frame);
    updateFighter(this.p2, this.p1, in2, this.ctx, this.frame);
    if (this.ctx.hitstop > 0) this.hitstop = this.ctx.hitstop;

    // Blocked-hit feedback tag.
    if (this.p1.blockFlash === 12 || this.p2.blockFlash === 12) {
      this.hud.flashTag('BLOCKED');
    }
    // SUPER launch and counter-hit feedback.
    if (this.ctx.super) this.hud.flashTag('SUPER!');
    if (this.ctx.counter) {
      this.counterCount += 1;
      this.hud.showCounter(this.ctx.counter.x, this.ctx.counter.y);
    }

    // KO check.
    if (this.p1.hp <= 0) this.endRound(this.p2);
    else if (this.p2.hp <= 0) this.endRound(this.p1);

    this.hud.update(this.p1, this.p2, this.timerFrames / 60);
  }

  applyDash(f, input) {
    if (input.dash && canAct(f) && f.y === 0) {
      f.dashTimer = 12;
      f.dashDir = input.dash;
      this.audio.whoosh();
    }
  }

  loop(t) {
    requestAnimationFrame((nt) => this.loop(nt));
    const now = t;
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.25) dt = 0.25;
    if (!this.frozen) {
      this.acc += dt;
      let guard = 0;
      while (this.acc >= STEP && guard < 5) {
        this.step();
        this.acc -= STEP;
        guard += 1;
      }
      this.fx.update();
    }
    const time = this.frame / 60;
    if (this.screen === 'versus' || this.screen === 'matchEnd') {
      // Versus / winner backdrop: fighters posed large, facing the camera.
      this.stage.poseVersus(this.modelP1, -2.6, true);
      this.stage.poseVersus(this.modelP2, 2.6, true);
      this.stage.poseFighter(this.modelP1, this.p1, time);
      this.stage.poseFighter(this.modelP2, this.p2, time);
      // Keep the versus pose: re-assert position after poseFighter.
      this.modelP1.group.position.set(-2.6, Math.abs(Math.sin(time * 2)) * 0.03, 0);
      this.modelP2.group.position.set(2.6, Math.abs(Math.sin(time * 2 + 2)) * 0.03, 0);
      this.modelP1.group.rotation.y = 0.35;
      this.modelP2.group.rotation.y = -0.35;
    } else {
      this.stage.poseFighter(this.modelP1, this.p1, time);
      this.stage.poseFighter(this.modelP2, this.p2, time);
      this.stage.updateRimLights(this.p1, this.p2);
    }
    this.stage.render(time);
    if (this.shotName && !window.__shotReady) {
      window.__shotReady = true;
      document.body.setAttribute('data-shot-ready', '1');
    }
    // Keep the DOM debug bridge fresh for the headless play-test.
    if (this.debugEl) {
      this.debugEl.textContent = JSON.stringify({
        ...window.__sk.state(),
        errors: window.__sk.errors,
      });
    }
  }
}

new Game();
