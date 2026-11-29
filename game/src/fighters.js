// SCRAP KINGS — fighter + move DATA. One table holds every number that makes
// the match-up: frame data, reach, damage, speed. The numbers ARE the depth.
// Frames are 60fps logic frames. Range is in stage units on the fighting plane.

export const ROUND_TIME_SECONDS = 60;
export const MAX_HP = 100;
export const ROUNDS_TO_WIN = 2;
export const STAGE_HALF_WIDTH = 6.4;

export const FIGHTERS = {
  rustbucket: {
    id: 'rustbucket',
    name: 'RUSTBUCKET',
    tagline: 'The long arm of the law of scrap',
    color: 0xc8502e, // rust red-orange
    colorCss: '#ff7a3c',
    darkCss: '#8a2f16',
    height: 2.35,
    width: 0.95,
    walkSpeed: 1.7, // slow walk — the price of reach
    dashSpeed: 4.6,
    jumpVel: 7.4,
    moves: {
      // Quick piston jab: medium reach, fast, low damage.
      light: {
        label: 'PISTON JAB', startup: 6, active: 4, recovery: 10,
        range: 1.55, damage: 5, chip: 1, hitstop: 4, knockback: 0.22, pushback: 0.1,
      },
      // Full-extension piston punch: LONGEST reach in the game, big damage,
      // 12-frame hit-stop + shake. WHIFF = 30-frame recovery: punishable.
      heavy: {
        label: 'PISTON PUNCH', startup: 14, active: 4, recovery: 30,
        range: 2.65, damage: 14, chip: 2, hitstop: 12, knockback: 0.85, pushback: 0.3,
        shake: 0.5,
      },
      // Two quick piston extensions, medium-long reach.
      special: {
        label: 'DOUBLE BARRAGE', startup: 10, active: 10, recovery: 18,
        range: 2.05, damage: 4, hits: 2, hitInterval: 6, chip: 1,
        hitstop: 5, knockback: 0.35, pushback: 0.18,
      },
    },
    keyMoves: [
      { key: 'light', note: 'Fast jab · reach 1.6' },
      { key: 'heavy', note: 'LONGEST reach · 2.7 · punishable whiff' },
      { key: 'special', note: 'Double piston barrage' },
    ],
  },
  sprocket: {
    id: 'sprocket',
    name: 'SPROCKET',
    tagline: 'Small, round, and already behind you',
    color: 0x1f9d8a, // teal-green
    colorCss: '#2fd6b8',
    darkCss: '#0d5a4e',
    height: 1.55,
    width: 1.05,
    walkSpeed: 2.7, // fast walk — the way inside
    dashSpeed: 6.6,
    jumpVel: 8.0,
    moves: {
      // Fast short jab: shortest reach in the game, minimal recovery.
      light: {
        label: 'SPARK JAB', startup: 4, active: 3, recovery: 7,
        range: 1.0, damage: 4, chip: 1, hitstop: 4, knockback: 0.15, pushback: 0.08,
      },
      // Lunging kick: lunges forward most of the gap, medium reach.
      // Sprocket's reliable way inside; trades with the piston arm.
      medium: {
        label: 'LUNGING KICK', startup: 10, active: 4, recovery: 14,
        range: 1.7, damage: 9, chip: 2, hitstop: 6, knockback: 0.5, pushback: 0.2,
        lunge: 1.15,
      },
      // Spinning dash: closes distance fast, multi-hit on contact,
      // punishable if blocked.
      special: {
        label: 'SPIN DASH', startup: 8, active: 16, recovery: 20,
        range: 1.1, damage: 3, hits: 3, hitInterval: 5, chip: 1,
        hitstop: 4, knockback: 0.3, pushback: 0.15, dash: 7.5,
      },
    },
    keyMoves: [
      { key: 'light', note: 'Fastest jab · reach 1.0' },
      { key: 'medium', note: 'Lunging kick · closes the gap' },
      { key: 'special', note: 'Spin dash · multi-hit' },
    ],
  },
};

export const MOVE_ORDER = ['light', 'medium', 'heavy', 'special'];
