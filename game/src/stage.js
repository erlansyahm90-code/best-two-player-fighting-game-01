// SCRAP KINGS — stage: the three.js scene, fighter models built from
// primitives with procedural canvas textures, and procedural animation.
// No rigs: limbs are pivots driven by fighter state each frame.

import * as THREE from 'three';
import { FIGHTERS } from './fighters.js';

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rustTexture(base, fleck) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${Math.random() > 0.5 ? '60,30,10' : fleck},${0.12 + Math.random() * 0.25})`;
      const r = 1 + Math.random() * 5;
      g.beginPath(); g.arc(Math.random() * s, Math.random() * s, r, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 12; i++) {
      g.beginPath(); g.moveTo(Math.random() * s, 0); g.lineTo(Math.random() * s, s); g.stroke();
    }
  });
}

function hazardTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#d8a018'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#1c1a18';
    for (let x = -s; x < s * 2; x += 32) {
      g.beginPath(); g.moveTo(x, s); g.lineTo(x + 16, 0); g.lineTo(x + 32, 0); g.lineTo(x + 16, s); g.fill();
    }
  });
}

function concreteTexture() {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = '#4a4640'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1600; i++) {
      const v = 50 + Math.random() * 50;
      g.fillStyle = `rgba(${v},${v - 4},${v - 10},0.35)`;
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.strokeRect(0, 0, s, s);
  });
}

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2b1d3a'); grad.addColorStop(0.55, '#7a3b2e'); grad.addColorStop(1, '#e08a3c');
  g.fillStyle = grad; g.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  return m;
}

export class Stage {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = skyTexture();
    this.scene.fog = new THREE.Fog(0x3a2530, 14, 30);

    this.camera = new THREE.PerspectiveCamera(38, container.clientWidth / container.clientHeight, 0.1, 60);
    this.baseCamPos = new THREE.Vector3(0, 1.9, 9.5);
    this.baseCamLook = new THREE.Vector3(0, 1.15, 0);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseCamLook);
    this.shakeMag = 0;

    // --- lights: warm dusk key, cool fill, one rim light per fighter colour.
    this.scene.add(new THREE.AmbientLight(0x604a55, 1.1));
    const key = new THREE.DirectionalLight(0xffb36b, 1.8);
    key.position.set(4, 8, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x5a6a8a, 0.7);
    fill.position.set(-6, 4, 5);
    this.scene.add(fill);
    this.rimP1 = new THREE.PointLight(FIGHTERS.rustbucket.color, 9, 10);
    this.rimP2 = new THREE.PointLight(FIGHTERS.sprocket.color, 9, 10);
    this.scene.add(this.rimP1, this.rimP2);

    this.buildFloor();
    this.buildBackdrop();
    this.fighterModels = {};
  }

  buildFloor() {
    const tex = concreteTexture();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 2);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 14),
      new THREE.MeshStandardMaterial({ map: tex, color: 0x6e6963, roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -2);
    floor.receiveShadow = true;
    this.scene.add(floor);
    // Painted duel line down the middle of the fighting plane.
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 9),
      new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.8 }),
    );
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = Math.PI / 2;
    line.position.set(0, 0.01, 0.5);
    this.scene.add(line);
  }

  buildBackdrop() {
    // Desaturated, darker props BEHIND the fighting plane so fighters pop.
    const dark = new THREE.MeshStandardMaterial({ color: 0x292420, roughness: 1 });
    const dark2 = new THREE.MeshStandardMaterial({ color: 0x1e1a21, roughness: 1 });
    const rust = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 1 });
    const add = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; this.scene.add(m); return m; };

    // Scrap piles left and right.
    for (const [sx, mat] of [[-8.5, dark], [8.5, dark2]]) {
      add(box(3.2, 1.6, 2.2, mat), sx, 0.8, -4.5);
      add(cyl(0.7, 0.7, 2.6, rust), sx - 0.8, 0.5, -4.2, 10).rotation.z = Math.PI / 2;
      add(box(1.8, 1.1, 1.6, rust), sx + 0.6, 2.1, -4.6, 0.4);
      add(cyl(0.45, 0.45, 1.4, mat), sx + 1.2, 0.7, -3.6, 10);
    }
    // Crane silhouette centre-back.
    add(box(0.5, 7, 0.5, dark2), 0, 3.5, -7);
    const arm = add(box(7, 0.4, 0.4, dark2), -2.5, 6.8, -7);
    arm.rotation.z = 0.12;
    add(box(0.9, 0.9, 0.9, rust), -5.6, 6.2, -7);
    // Barrels and a fence line.
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      add(cyl(0.42, 0.42, 1.05, i % 2 ? rust : dark), i * 2.1 + 0.4, 0.53, -5.6, 10);
    }
    // Low sun disc.
    const sun = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 32),
      new THREE.MeshBasicMaterial({ color: 0xffc27a, fog: false }),
    );
    sun.position.set(-4.6, 5.2, -9.5);
    this.scene.add(sun);
  }

  buildFighter(def) {
    const g = new THREE.Group();
    const main = new THREE.MeshStandardMaterial({
      map: rustTexture(def.id === 'rustbucket' ? '#c1441c' : '#0d9a82', '#e8e0d0'),
      roughness: 0.75, metalness: 0.35,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.9, metalness: 0.4 });
    const accent = new THREE.MeshStandardMaterial({
      color: def.color, roughness: 0.5, metalness: 0.3,
      emissive: def.color, emissiveIntensity: 0.45,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x111111, emissive: 0xffe08a, emissiveIntensity: 1.6,
    });
    const parts = { armL: null, armR: null, legL: null, legR: null, head: null, body: null, fistR: null, fistL: null };
    const flashMats = [main, accent];

    if (def.id === 'rustbucket') {
      // TALL and lanky: narrow torso, long piston arms, antenna head.
      const body = box(0.85, 1.05, 0.55, main, 0, 1.45, 0);
      body.castShadow = true;
      g.add(body);
      parts.body = body;
      g.add(box(0.95, 0.16, 0.6, accent, 0, 2.0, 0)); // chest plate
      const head = new THREE.Group();
      head.position.set(0, 2.18, 0);
      head.add(box(0.5, 0.42, 0.45, main));
      head.add(box(0.34, 0.1, 0.05, eyeMat, 0, 0.03, 0.23)); // visor eyes
      const ant = cyl(0.03, 0.03, 0.5, dark, 0.16, 0.42, 0);
      head.add(ant);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeMat);
      tip.position.set(0.16, 0.68, 0);
      head.add(tip);
      head.children.forEach((m) => { m.castShadow = true; });
      g.add(head);
      parts.head = head;
      // Piston arms: shoulder pivot -> upper cylinder -> piston rod -> big fist.
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.52, 1.85, 0);
        const upper = cyl(0.14, 0.14, 0.55, main, 0, -0.28, 0);
        const rod = cyl(0.12, 0.12, 0.5, accent, 0, -0.72, 0);
        const fist = box(0.36, 0.36, 0.36, main, 0, -1.02, 0);
        fist.castShadow = true;
        pivot.add(upper, rod, fist);
        pivot.rotation.z = side * 0.25; // hang slightly out
        g.add(pivot);
        if (side < 0) { parts.armL = pivot; parts.fistL = fist; }
        else { parts.armR = pivot; parts.fistR = fist; }
      }
      for (const side of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(side * 0.22, 0.95, 0);
        leg.add(cyl(0.1, 0.12, 0.9, dark, 0, -0.45, 0));
        leg.add(box(0.26, 0.14, 0.5, main, 0, -0.92, 0.08));
        g.add(leg);
        if (side < 0) parts.legL = leg; else parts.legR = leg;
      }
    } else {
      // SMALL and round: ball body, dome head, stub arms, wheel feet.
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 16), main);
      body.scale.set(1, 0.92, 0.85);
      body.position.set(0, 0.95, 0);
      body.castShadow = true;
      g.add(body);
      parts.body = body;
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.07, 10, 24), accent);
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.95;
      g.add(belt);
      const head = new THREE.Group();
      head.position.set(0, 1.62, 0);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), main);
      dome.castShadow = true;
      head.add(dome);
      head.add(box(0.24, 0.08, 0.05, eyeMat, 0, 0.02, 0.33));
      const ant = cyl(0.025, 0.025, 0.34, dark, 0, 0.48, 0);
      head.add(ant);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), accent);
      tip.position.set(0, 0.66, 0);
      head.add(tip);
      g.add(head);
      parts.head = head;
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.6, 1.15, 0);
        pivot.add(cyl(0.08, 0.08, 0.4, dark, 0, -0.2, 0));
        const fist = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), main);
        fist.position.set(0, -0.44, 0);
        fist.castShadow = true;
        pivot.add(fist);
        pivot.rotation.z = side * 0.5;
        g.add(pivot);
        if (side < 0) { parts.armL = pivot; parts.fistL = fist; }
        else { parts.armR = pivot; parts.fistR = fist; }
      }
      for (const side of [-1, 1]) {
        const wheel = cyl(0.24, 0.24, 0.14, dark, side * 0.28, 0.24, 0, 16);
        wheel.rotation.x = Math.PI / 2;
        wheel.castShadow = true;
        g.add(wheel);
        if (side < 0) parts.legL = wheel; else parts.legR = wheel;
      }
    }

    // Block shield: translucent arc, visible only while blocking.
    const shield = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 24, -Math.PI / 2.6, Math.PI / 1.3),
      new THREE.MeshBasicMaterial({
        color: def.color, transparent: true, opacity: 0.3,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    shield.position.set(0, 1.3, 0.35);
    shield.visible = false;
    g.add(shield);
    parts.shield = shield;

    g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    this.scene.add(g);
    const model = { group: g, parts, flashMats, def };
    this.fighterModels[def.id] = model;
    return model;
  }

  // Pose one fighter from its combat state. `time` is seconds of wall clock.
  // The model faces local +X (group.rotation.y flips it when facing left),
  // so a punch toward the opponent is a rotation about Z: down (-Y) -> +X.
  poseFighter(model, f, time) {
    const { group, parts } = model;
    const def = f.def;
    const faceSign = f.facing;
    const isRust = def.id === 'rustbucket';
    const armBaseZ = isRust ? 0.25 : 0.5; // arms hang slightly out
    group.position.set(f.x, f.y, 0);
    group.rotation.y = faceSign > 0 ? 0 : Math.PI;
    group.rotation.z = 0;
    group.rotation.x = 0;

    // Reset every limb each frame: a pose must never leak into the next one.
    for (const [arm, side] of [[parts.armL, -1], [parts.armR, 1]]) {
      arm.rotation.set(0, 0, side * armBaseZ);
    }
    if (isRust) {
      parts.legL.rotation.x = 0;
      parts.legR.rotation.x = 0;
    }

    const bob = Math.sin(time * 2.2 + (isRust ? 0 : 2)) * 0.035;
    let armRExt = 0; // how far the right arm extends toward the opponent (0..1)
    let armLExt = 0;
    let spin = 0;
    let lean = 0;

    if (f.state === 'idle' || f.state === 'walk') {
      group.position.y = f.y + bob + (f.state === 'walk' ? Math.abs(Math.sin(time * 9)) * 0.05 : 0);
      if (isRust) {
        const swing = f.state === 'walk' ? Math.sin(time * 9) * 0.5 : 0;
        parts.legL.rotation.x = swing;
        parts.legR.rotation.x = -swing;
        parts.armL.rotation.x = -swing * 0.6;
        parts.armR.rotation.x = swing * 0.6;
      }
    } else if (f.state === 'jump') {
      group.position.y = f.y + 0.05;
      if (isRust) { parts.legL.rotation.x = 0.7; parts.legR.rotation.x = -0.4; }
    } else if (f.state === 'block' || f.state === 'blockstun') {
      // Arms crossed in front, shield arc on.
      parts.armL.rotation.x = -1.25; parts.armR.rotation.x = -1.25;
      parts.armL.rotation.z = -0.5; parts.armR.rotation.z = 0.5;
      lean = -0.08;
    } else if (f.state === 'attack' && f.moveId) {
      const m = def.moves[f.moveId];
      const mf = f.moveFrame;
      const active = mf >= m.startup && mf < m.startup + m.active;
      const winding = mf < m.startup ? mf / m.startup : 0;
      const ext = active ? 1 : (mf < m.startup ? winding * 0.4 : Math.max(0, 1 - (mf - m.startup - m.active) / m.recovery));
      if (f.moveId === 'light' || f.moveId === 'heavy') {
        // Piston punch: the front arm drives straight at the opponent.
        armRExt = ext;
        parts.armR.rotation.z = Math.PI / 2 * ext;
        parts.armR.rotation.x = 0;
      } else if (f.moveId === 'super' && isRust) {
        // PISTON FRENZY: both pistons at full extension, alternating twice
        // as fast as the barrage — a wall of fists.
        const phase = Math.floor(mf / 2) % 2 === 0;
        armRExt = phase ? ext : ext * 0.35;
        armLExt = phase ? ext * 0.35 : ext;
        parts.armR.rotation.z = Math.PI / 2 * armRExt;
        parts.armL.rotation.z = Math.PI / 2 * armLExt;
        lean = 0.18 * ext;
      } else if (f.moveId === 'super' && !isRust) {
        spin = mf * 0.95; // CYCLONE SPIN: faster, harder spin than the dash
        lean = 0.32;
      } else if (f.moveId === 'special' && isRust) {
        // Double barrage: both pistons alternate.
        const phase = Math.floor(mf / 3) % 2 === 0;
        armRExt = phase ? ext : ext * 0.3;
        armLExt = phase ? ext * 0.3 : ext;
        parts.armR.rotation.z = Math.PI / 2 * armRExt;
        parts.armL.rotation.z = Math.PI / 2 * armLExt;
      } else if (f.moveId === 'medium') {
        // Lunging kick (Sprocket, wheel feet): whole body lunges, front arm
        // drives out, sharp forward lean. The lunge itself is in combat.js.
        armRExt = ext * 0.8;
        parts.armR.rotation.z = Math.PI / 2 * armRExt;
        lean = 0.3 * ext;
      } else if (f.moveId === 'special' && !isRust) {
        spin = mf * 0.55; // spin dash: the whole body spins
        lean = 0.25;
      }
      group.position.y = f.y + bob * 0.4;
    } else if (f.state === 'hitstun') {
      lean = -0.22; // reeling back
      parts.armL.rotation.x = -0.6; parts.armR.rotation.x = -0.6;
    } else if (f.state === 'down') {
      // Flattened on the ground.
      group.rotation.z = faceSign * Math.PI * 0.46;
      group.position.y = 0.22;
      parts.armL.rotation.z = -0.9; parts.armR.rotation.z = 0.9;
    } else if (f.state === 'victory') {
      group.position.y = f.y + Math.abs(Math.sin(time * 6)) * 0.35; // victory bounce
      parts.armR.rotation.x = -2.6; // fists in the air
      parts.armL.rotation.x = -2.6;
      parts.armR.rotation.z = 0.25; parts.armL.rotation.z = -0.25;
    }

    // Apply piston extension: slide the arm pivots toward the opponent.
    // (Cosmetic only — hit detection is range-based in combat.js.)
    if (parts.armR) parts.armR.position.x = (isRust ? 0.52 : 0.6) + armRExt * (isRust ? 0.6 : 0.4);
    if (parts.armL) parts.armL.position.x = -(isRust ? 0.52 : 0.6) - armLExt * (isRust ? 0.6 : 0.4);
    if (spin) group.rotation.y += spin;
    group.rotation.z += lean * faceSign;

    // Hit flash: the fighter's own colour flares brighter — never white, so
    // the silhouette's colour survives even in a frozen staged shot, where
    // the flash never decays. (The sparks already sell the impact.)
    const flashing = f.flash > 0;
    for (const mat of model.flashMats) {
      mat.emissive.setHex(def.color);
      mat.emissiveIntensity = flashing ? 1.1 : 0.45;
    }
    // Block flash: shield pulses.
    parts.shield.visible = f.state === 'block' || f.state === 'blockstun';
    parts.shield.material.opacity = f.blockFlash > 0 ? 0.6 : 0.3;
    parts.shield.position.x = 0.55;
  }

  poseVersus(model, x, faceCamera) {
    const { group } = model;
    group.position.set(x, 0, 0);
    group.rotation.set(0, faceCamera ? Math.PI * 0.12 : 0, 0);
    group.rotation.y = x < 0 ? 0.35 : -0.35;
  }

  updateRimLights(p1, p2) {
    // Rim lights sit BEHIND the fighters so they edge-light silhouettes
    // instead of blasting the camera-facing side.
    this.rimP1.position.set(p1.x - 1.2, 2.2, -1.5);
    this.rimP2.position.set(p2.x + 1.2, 2.2, -1.5);
  }

  shake(mag) { this.shakeMag = Math.max(this.shakeMag, mag); }

  render(time) {
    if (this.shakeMag > 0.001) {
      const s = this.shakeMag;
      this.camera.position.set(
        this.baseCamPos.x + (Math.random() - 0.5) * s,
        this.baseCamPos.y + (Math.random() - 0.5) * s,
        this.baseCamPos.z,
      );
      this.shakeMag *= 0.86;
    } else {
      this.camera.position.copy(this.baseCamPos);
    }
    this.camera.lookAt(this.baseCamLook);
    this.renderer.render(this.scene, this.camera);
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
}
