// SCRAP KINGS — effects: hit sparks (star bursts at the exact contact
// point), block clank sparks, dust puffs, screen shake.

import * as THREE from 'three';

const SPARK_COLORS = { small: 0xffd23c, big: 0xff7a3c, block: 0x9fd8ff };

export class Effects {
  constructor(scene, stage) {
    this.scene = scene;
    this.stage = stage;
    this.bursts = []; // { group, parts, life, maxLife }
  }

  _burst(x, y, kind, count, speed) {
    const group = new THREE.Group();
    group.position.set(x, y, 0.4);
    const color = SPARK_COLORS[kind] ?? 0xffd23c;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
    const parts = [];
    for (let i = 0; i < count; i++) {
      // Star burst: long radiating spikes + a hot core, sized to read at
      // thumbnail scale.
      const spike = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.075, 0.075), mat);
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      spike.rotation.z = a;
      spike.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0);
      const v = speed * (0.6 + Math.random() * 0.8);
      parts.push({ mesh: spike, vx: Math.cos(a) * v, vy: Math.sin(a) * v, spin: (Math.random() - 0.5) * 12 });
      group.add(spike);
    }
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(kind === 'big' ? 0.34 : 0.21, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }),
    );
    group.add(core);
    parts.push({ mesh: core, vx: 0, vy: 0, spin: 0, core: true });
    this.scene.add(group);
    this.bursts.push({ group, parts, life: 0, maxLife: kind === 'big' ? 22 : 14 });
  }

  spawnHitSparks(x, y, size = 'small') {
    this._burst(x, y, size, size === 'big' ? 16 : 10, size === 'big' ? 8.5 : 6);
  }

  spawnBlockSparks(x, y) {
    this._burst(x, y, 'block', 10, 5);
  }

  spawnDust(x, y) {
    const group = new THREE.Group();
    group.position.set(x, y, 0.3);
    const mat = new THREE.MeshBasicMaterial({ color: 0x9a8f80, transparent: true, opacity: 0.55 });
    const parts = [];
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mat);
      puff.scale.y = 0.5;
      const a = Math.random() * Math.PI * 2;
      parts.push({ mesh: puff, vx: Math.cos(a) * 1.2, vy: 0.8 + Math.random(), spin: 0 });
      group.add(puff);
    }
    this.scene.add(group);
    this.bursts.push({ group, parts, life: 0, maxLife: 20, dust: true });
  }

  shake(mag) { this.stage.shake(mag); }

  update() {
    for (const b of this.bursts) {
      b.life += 1;
      const t = b.life / b.maxLife;
      for (const p of b.parts) {
        p.mesh.position.x += p.vx * (1 / 60);
        p.mesh.position.y += p.vy * (1 / 60);
        p.vy -= (b.dust ? 0.5 : 3) * (1 / 60);
        p.mesh.rotation.z += p.spin * (1 / 60);
        if (p.core) p.mesh.scale.setScalar(Math.max(0.01, 1 - t * 1.4));
        else if (b.dust) p.mesh.scale.setScalar(1 + t * 1.6);
        else p.mesh.scale.setScalar(Math.max(0.01, 1 - t));
      }
      b.group.children.forEach((m) => { if (m.material) m.material.opacity = Math.max(0, 1 - t); });
      if (b.life >= b.maxLife) {
        this.scene.remove(b.group);
        b.group.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
        b.dead = true;
      }
    }
    this.bursts = this.bursts.filter((b) => !b.dead);
  }
}
