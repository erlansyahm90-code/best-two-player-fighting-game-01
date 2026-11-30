// SCRAP KINGS — combat: move state machines, hit detection on the fighting
// plane, block + chip damage, hit-stop, knockdown and KO. No physics engine:
// two bodies on a 1D plane, gravity only for jumps.

import { MAX_HP, METER_MAX, STAGE_HALF_WIDTH } from './fighters.js';

export const GRAVITY = 22;
export const HITSTUN_PER_DAMAGE = 2; // frames of stun per point of damage, capped
export const BLOCKSTUN = 10;
// COUNTER-HIT: a clean hit on an opponent caught in the RECOVERY of their
// committed heavy-class swing (the move flagged `whiff: true` in the data
// table — Rustbucket's PISTON PUNCH, Sprocket's LUNGING KICK) deals bonus
// damage and pops a COUNTER! tag at the contact point. Reading the whiff
// and punishing it is the highest-value play in the match-up.
export const COUNTER_DAMAGE_MULT = 1.5;

export function createFighter(def, x, facing) {
  return {
    def, x, y: 0, vx: 0, vy: 0, facing,
    hp: MAX_HP,
    meter: 0, // SCRAP METER 0..METER_MAX; full + special input = SUPER
    state: 'idle', // idle | walk | jump | block | attack | hitstun | blockstun | down | victory
    stateFrame: 0,
    moveId: null,
    moveFrame: 0,
    hitsLanded: 0,
    hasHit: false,
    lastHitFrame: -99,
    blocking: false,
    dashTimer: 0,
    dashDir: 0,
    wins: 0,
    airborne: false,
    flash: 0, // white hit-flash timer (frames)
    blockFlash: 0,
  };
}

export function resetFighterForRound(f, x, facing) {
  f.x = x; f.y = 0; f.vx = 0; f.vy = 0; f.facing = facing;
  f.hp = MAX_HP; f.state = 'idle'; f.stateFrame = 0; f.moveId = null; f.moveFrame = 0;
  f.hitsLanded = 0; f.hasHit = false; f.blocking = false;
  f.dashTimer = 0; f.dashDir = 0; f.airborne = false; f.flash = 0; f.blockFlash = 0;
}

function gap(a, b) {
  return Math.abs(a.x - b.x);
}

export function facingEachOther(a, b) {
  // Facing locks during an attack, knockdown or victory pose.
  if (a.state !== 'attack' && a.state !== 'down' && a.state !== 'victory') a.facing = a.x < b.x ? 1 : -1;
  if (b.state !== 'attack' && b.state !== 'down' && b.state !== 'victory') b.facing = b.x < a.x ? 1 : -1;
}

export function startMove(f, moveId) {
  const move = f.def.moves[moveId];
  if (!move) return false;
  f.moveId = moveId;
  f.moveFrame = 0;
  f.state = 'attack';
  f.stateFrame = 0;
  f.hitsLanded = 0;
  f.hasHit = false;
  f.lastHitFrame = -99;
  f.vx = 0;
  return true;
}

export function isAttackActive(f) {
  if (f.state !== 'attack' || !f.moveId) return false;
  const m = f.def.moves[f.moveId];
  return f.moveFrame >= m.startup && f.moveFrame < m.startup + m.active;
}

export function canAct(f) {
  return f.state === 'idle' || f.state === 'walk';
}

// Apply one hit from attacker to defender. Returns 'hit' | 'blocked' | 'none'.
export function applyHit(attacker, defender, ctx, frame) {
  const m = attacker.def.moves[attacker.moveId];
  if (!m) return 'none';
  const inRange = gap(attacker, defender) <= m.range + defender.def.width * 0.5;
  if (!inRange) return 'none';
  // Multi-hit moves land again only after their interval.
  if (attacker.hitsLanded > 0 && frame - attacker.lastHitFrame < (m.hitInterval || 99)) return 'none';
  if (m.hits && attacker.hitsLanded >= m.hits) return 'none';

  attacker.hitsLanded += 1;
  attacker.lastHitFrame = frame;
  const blocked = defender.state === 'block' || (defender.blocking && canAct(defender));
  const dir = defender.x >= attacker.x ? 1 : -1;
  const contactX = defender.x - dir * 0.45;

  if (blocked) {
    defender.hp = Math.max(0, defender.hp - m.chip);
    defender.state = 'blockstun';
    defender.stateFrame = 0;
    defender.blockFlash = 12;
    defender.x += dir * m.pushback * 0.5;
    // A landed-but-blocked hit still feeds the attacker's meter, a little.
    attacker.meter = Math.min(METER_MAX, attacker.meter + Math.ceil((m.meter || 0) * 0.3));
    ctx.fx.spawnBlockSparks(defender.x - dir * 0.4, 1.4);
    ctx.audio.clank();
    ctx.hitstop = Math.max(ctx.hitstop, 3);
    return 'blocked';
  }

  // Counter-hit: the defender is caught mid-recovery of a whiffed
  // heavy-class swing — their commitment is read and punished.
  let damage = m.damage;
  let counter = false;
  if (defender.state === 'attack' && defender.moveId) {
    const dm = defender.def.moves[defender.moveId];
    if (dm && dm.whiff && defender.moveFrame >= dm.startup + dm.active) {
      counter = true;
      damage = Math.ceil(m.damage * COUNTER_DAMAGE_MULT);
    }
  }

  defender.hp = Math.max(0, defender.hp - damage);
  defender.lastMoveDamage = damage;
  defender.flash = 8;
  defender.state = 'hitstun';
  defender.stateFrame = 0;
  defender.vx = dir * m.knockback * 6;
  defender.x += dir * m.knockback;
  attacker.meter = Math.min(METER_MAX, attacker.meter + (m.meter || 0));
  ctx.fx.spawnHitSparks(contactX, 1.5, damage >= 10 || counter ? 'big' : 'small');
  if (counter) ctx.counter = { x: contactX, y: 1.9 }; // main loop pops COUNTER!
  if (damage >= 10) ctx.audio.bong(); else ctx.audio.clang();
  ctx.hitstop = Math.max(ctx.hitstop, counter ? m.hitstop + 4 : m.hitstop);
  if (m.shake) ctx.fx.shake(m.shake);
  return counter ? 'counter' : 'hit';
}

export function updateFighter(f, opp, input, ctx, frame) {
  f.stateFrame += 1;
  if (f.flash > 0) f.flash -= 1;
  if (f.blockFlash > 0) f.blockFlash -= 1;

  // --- hit-stop freezes the whole world; main loop skips updates while set.
  switch (f.state) {
    case 'hitstun': {
      const m = f.lastMoveDamage || 6;
      const stun = Math.min(26, 8 + m * HITSTUN_PER_DAMAGE);
      if (f.stateFrame >= stun) { f.state = 'idle'; f.stateFrame = 0; f.vx = 0; }
      break;
    }
    case 'blockstun': {
      if (f.stateFrame >= BLOCKSTUN) { f.state = 'idle'; f.stateFrame = 0; }
      break;
    }
    case 'down':
    case 'victory':
      break; // posed by the round flow
    case 'attack': {
      const m = f.def.moves[f.moveId];
      f.moveFrame += 1;
      // Lunge / dash moves carry the body forward during startup+active.
      if (m.lunge && f.moveFrame >= m.startup && f.moveFrame < m.startup + m.active) {
        f.x += f.facing * (m.lunge / m.active);
      }
      if (m.dash && f.moveFrame >= m.startup && f.moveFrame < m.startup + m.active) {
        f.x += f.facing * (m.dash / m.active) * 0.28;
      }
      if (isAttackActive(f)) {
        const r = applyHit(f, opp, ctx, frame);
        if (r === 'hit') f.lastMoveDamage = m.damage;
      }
      const total = m.startup + m.active + m.recovery;
      if (f.moveFrame >= total) { f.state = 'idle'; f.stateFrame = 0; f.moveId = null; }
      break;
    }
    case 'jump': {
      f.vy -= GRAVITY * (1 / 60);
      f.y += f.vy * (1 / 60);
      f.x += f.vx * (1 / 60);
      if (f.y <= 0) {
        f.y = 0; f.vy = 0; f.vx = 0; f.airborne = false; f.state = 'idle'; f.stateFrame = 0;
        ctx.fx.spawnDust(f.x, 0.05);
        ctx.audio.thud();
      }
      break;
    }
    default: { // idle / walk / block — player-controlled
      f.blocking = !!input.block;
      if (input.block && f.y === 0) {
        if (f.state !== 'block') { f.state = 'block'; f.stateFrame = 0; }
      } else if (f.state === 'block') {
        f.state = 'idle'; f.stateFrame = 0;
      }
      if (f.dashTimer > 0) {
        f.dashTimer -= 1;
        f.x += f.dashDir * f.def.dashSpeed * (1 / 60);
        f.state = 'walk';
      } else if (input.move !== 0 && f.state !== 'block') {
        f.state = 'walk';
        f.x += input.move * f.def.walkSpeed * (1 / 60);
      } else if (f.state === 'walk') {
        f.state = 'idle'; f.stateFrame = 0;
      }
      if (input.jump && f.y === 0 && f.state !== 'block') {
        f.state = 'jump'; f.stateFrame = 0; f.airborne = true;
        f.vy = f.def.jumpVel;
        f.vx = input.move * f.def.walkSpeed * 0.8;
        ctx.audio.whoosh();
      }
      if (input.attack && f.state !== 'block' && f.y === 0) {
        let moveId = input.attack;
        // Full SCRAP METER turns the special input into the SUPER; the
        // meter is spent only if the super actually starts.
        if (moveId === 'special' && f.meter >= METER_MAX && f.def.moves.super) {
          if (startMove(f, 'super')) {
            f.meter = 0;
            ctx.super = f.def.name; // main loop flashes the SUPER! tag
            ctx.audio.super();
            ctx.audio.whoosh();
            break;
          }
          moveId = 'special'; // fall through to the normal special
        }
        startMove(f, moveId);
        ctx.audio.whoosh();
      }
      break;
    }
  }

  // Keep both fighters on the stage and apart (soft body push).
  f.x = Math.max(-STAGE_HALF_WIDTH, Math.min(STAGE_HALF_WIDTH, f.x));
  const minGap = (f.def.width + opp.def.width) * 0.45;
  if (gap(f, opp) < minGap && f.y === 0 && opp.y === 0) {
    const push = (minGap - gap(f, opp)) / 2;
    const dir = f.x < opp.x ? -1 : 1;
    f.x += dir * push * 0.5;
  }
  if (f.state !== 'hitstun') f.vx *= 0.8;
}
