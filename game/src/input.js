// SCRAP KINGS — input: both players' keyboard maps, double-tap dash,
// and the CPU opponent brain (simple reactive AI) for solo play.

export const P1_MAP = {
  left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
  light: 'KeyF', medium: 'KeyT', heavy: 'KeyG', special: 'KeyH',
};
export const P2_MAP = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
  light: 'KeyK', medium: 'KeyJ', heavy: 'KeyL', special: 'Semicolon',
};

const DASH_WINDOW_FRAMES = 18;

export class KeyboardInput {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered, consumed once per frame
    this.lastTap = { p1: { left: -99, right: -99 }, p2: { left: -99, right: -99 } };
    this.frame = 0;
    this.onKeyDown = (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Semicolon'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.keys.add(e.code);
        this.pressed.add(e.code);
      }
    };
    this.onKeyUp = (e) => this.keys.delete(e.code);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  // Returns { move, jump, block, attack } for one player this frame.
  readPlayer(map, tag) {
    const k = this.keys;
    const move = (k.has(map.right) ? 1 : 0) - (k.has(map.left) ? 1 : 0);
    const jump = this.pressed.has(map.jump);
    const block = k.has(map.block);
    let attack = null;
    if (this.pressed.has(map.light)) attack = 'light';
    else if (this.pressed.has(map.heavy)) attack = 'heavy';
    else if (this.pressed.has(map.special)) attack = 'special';
    else if (this.pressed.has(map.medium)) attack = 'medium';

    // Double-tap a direction to dash. Returns the dash through `dash`.
    let dash = 0;
    for (const [code, dir] of [[map.left, -1], [map.right, 1]]) {
      if (this.pressed.has(code)) {
        const last = this.lastTap[tag][dir < 0 ? 'left' : 'right'];
        if (this.frame - last <= DASH_WINDOW_FRAMES) dash = dir;
        this.lastTap[tag][dir < 0 ? 'left' : 'right'] = this.frame;
      }
    }
    return { move, jump, block, attack, dash };
  }

  endFrame() {
    this.pressed.clear();
    this.frame += 1;
  }
}

// --- CPU brain: approach, block sometimes, attack in range. ---
export class CpuBrain {
  constructor() {
    this.nextDecision = 0;
    this.plan = { move: 0, jump: false, block: false, attack: null, dash: 0 };
    this.aggression = 0.55;
  }

  decide(me, opp, frame, rng) {
    if (frame < this.nextDecision) return this.plan;
    this.nextDecision = frame + 10 + Math.floor(rng() * 10);
    const dist = Math.abs(me.x - opp.x);
    const dir = me.x < opp.x ? 1 : -1;
    const plan = { move: 0, jump: false, block: false, attack: null, dash: 0 };

    const oppAttacking = opp.state === 'attack';
    const oppInStartup = oppAttacking && opp.moveFrame < (opp.def.moves[opp.moveId]?.startup ?? 99);

    if (oppInStartup && dist < 3 && rng() < 0.45) {
      plan.block = true; // read the incoming piston, sometimes
    } else if (dist > 2.2) {
      plan.move = dir; // close the gap
      if (dist > 4 && rng() < 0.25) plan.dash = dir;
      if (rng() < 0.12) plan.jump = true;
    } else if (dist > 1.3) {
      plan.move = dir;
      if (rng() < this.aggression * 0.5) plan.attack = rng() < 0.5 ? 'medium' : 'special';
    } else {
      // In range: mix fast jabs with the occasional big swing.
      const r = rng();
      if (r < 0.45) plan.attack = 'light';
      else if (r < 0.65) plan.attack = 'heavy';
      else if (r < 0.85) plan.attack = 'special';
      else plan.block = true;
      if (rng() < 0.2) plan.move = -dir; // step back, reset spacing
    }
    // Sprocket's lunge is the CPU's favourite way inside.
    if (me.def.id === 'sprocket' && dist > 1.3 && dist < 3.2 && rng() < 0.4) {
      plan.attack = 'medium';
      plan.move = 0;
    }
    this.plan = plan;
    return plan;
  }
}
