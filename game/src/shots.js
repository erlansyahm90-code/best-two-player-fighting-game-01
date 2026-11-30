// SCRAP KINGS — screenshot scenes, behind ?shot=cover|block|ko|versus|counter.
// Each scene drives the real game objects into a posed moment (the same
// fighters, HUD and overlays a player sees), renders it, and the main loop
// sets window.__shotReady so the maker's screenshot tool knows the frame
// is final. Nothing here runs in a normal game.

import { resetFighterForRound, startMove } from './combat.js';

export function stageShot(name, game) {
  const { p1, p2 } = game;
  game.hud.setNames(p1, p2);

  if (name === 'versus') {
    game.screen = 'versus';
    game.hud.showVersus();
    resetFighterForRound(p1, -2.6, 1);
    resetFighterForRound(p2, 2.6, -1);
    return;
  }

  // Every fight scene starts a real match, then poses it.
  game.screen = 'fight';
  game.hud.showHud();
  game.timerFrames = 47 * 60;
  resetFighterForRound(p1, -0.9, 1);
  resetFighterForRound(p2, 1.15, -1);

  if (name === 'cover') {
    // Rustbucket's piston fist FULLY EXTENDED at max range, sparks erupting
    // on Sprocket's cheek, Sprocket's feet leaving the ground from knockback.
    p1.hp = 100;
    p2.hp = 62; // chunked health bar
    p1.meter = 100; // SCRAP METER full and glowing: SUPER ready
    p2.meter = 35;
    // At max range: far enough left that the fully extended fist lands ON
    // Sprocket's surface instead of disappearing inside the body sphere.
    resetFighterForRound(p1, -1.65, 1);
    startMove(p1, 'heavy');
    p1.moveFrame = 14; // first active frame: fist at full extension
    p2.state = 'hitstun';
    p2.stateFrame = 2;
    p2.y = 0.5; // feet clearly off the ground
    p2.lastMoveDamage = 14;
    p2.flash = 8;
    // Bursts at the contact point on Sprocket's near cheek, fist proud.
    game.fx.spawnHitSparks(0.6, 1.8, 'big');
    game.fx.spawnHitSparks(0.45, 1.5, 'small');
    game.hud.update(p1, p2, 47);
    game.hud.setBanner('');
    return;
  }

  if (name === 'block') {
    // Sprocket's spin dash meets Rustbucket's BLOCK: shield arc + clank
    // sparks, chip damage only on the health bar.
    p1.hp = 97; // chip only
    p2.hp = 100;
    p1.meter = 40;
    p2.meter = 65;
    p1.state = 'block';
    p1.blocking = true;
    p1.blockFlash = 12;
    startMove(p2, 'special');
    p2.moveFrame = 9; // active, spinning into the block
    p2.x = 0.75; // clear of the shield's edge, body readable
    game.fx.spawnBlockSparks(-0.35, 1.4);
    game.hud.update(p1, p2, 38);
    game.hud.showTag('BLOCKED'); // persistent: the flash tag would hide before capture
    game.timerFrames = 38 * 60;
    return;
  }

  if (name === 'ko') {
    // K.O. moment: loser flat on the ground, banner + round pips at 1-0,
    // winner in victory bounce.
    p1.wins = 1;
    p1.hp = 78;
    p2.hp = 0;
    p1.meter = 80;
    p2.meter = 20;
    p1.state = 'victory';
    p1.stateFrame = 0;
    p2.state = 'down';
    p2.stateFrame = 0;
    p2.x = 1.6;
    game.screen = 'roundEnd';
    game.fx.spawnDust(1.6, 0.05);
    game.hud.update(p1, p2, 21);
    game.hud.setBanner('K.O.', 'RUSTBUCKET takes round 1');
    game.timerFrames = 21 * 60;
    return;
  }

  if (name === 'counter') {
    // COUNTER-HIT: Rustbucket's piston punch WHIFFED at full extension and
    // Sprocket reads it — its spark jab lands during the long recovery.
    // The bold COUNTER! popup sits at the contact point.
    resetFighterForRound(p1, -0.85, 1);
    resetFighterForRound(p2, 0.62, -1);
    p1.hp = 71; // already bitten once, about to be bitten harder
    p2.hp = 88;
    p1.meter = 30;
    p2.meter = 58;
    startMove(p1, 'heavy');
    p1.moveFrame = 14 + 4 + 9; // whiffed: 9 frames into the 30-frame recovery
    startMove(p2, 'light');
    p2.moveFrame = 4; // first active frame: the jab connects
    p1.flash = 8;
    game.fx.spawnHitSparks(-0.4, 1.6, 'big');
    game.hud.update(p1, p2, 41);
    game.hud.showCounterStill(-0.4, 2.1);
    game.timerFrames = 41 * 60;
    return;
  }

  // Unknown shot name: plain mid-fight frame.
  game.hud.update(p1, p2, 47);
}
