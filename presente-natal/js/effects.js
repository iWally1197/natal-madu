import * as THREE from 'three';
import { radialTexture } from './materials.js';

/* Partículas douradas/rosadas e borboletas */

export class Sparkles {
  constructor(count = 260) {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    this.seeds = new Float32Array(count);
    const palette = ['#ffe3b0', '#f8c3d1', '#ffffff', '#f1d39a'].map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 9;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 7;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 5 - 0.5;
      const c = palette[i % 4]; col.set([c.r, c.g, c.b], i * 3);
      this.seeds[i] = Math.random() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.mat = new THREE.PointsMaterial({
      size: 0.07, map: radialTexture([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']], 64),
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8
    });
    this.points = new THREE.Points(g, this.mat);
  }
  update(time, dt) {
    const p = this.points.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * (0.08 + (this.seeds[i] % 1) * 0.08);
      if (y > 3.6) y = -3.6;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(time * 0.5 + this.seeds[i]) * dt * 0.05);
    }
    p.needsUpdate = true;
  }
}

function wingTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(10, 64, 4, 30, 64, 110);
  grd.addColorStop(0, '#fffaf5'); grd.addColorStop(0.45, '#f7bfd0'); grd.addColorStop(0.85, '#e98aa6'); grd.addColorStop(1, '#d8b26e');
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(4, 64);
  g.bezierCurveTo(30, 0, 120, -6, 122, 34);
  g.bezierCurveTo(124, 56, 80, 64, 60, 66);
  g.bezierCurveTo(96, 74, 112, 112, 84, 124);
  g.bezierCurveTo(56, 132, 20, 96, 4, 64);
  g.fill();
  g.strokeStyle = 'rgba(216,178,110,.9)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.8)';
  [[96, 30, 5], [82, 104, 4], [70, 40, 3]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Butterflies {
  constructor(n = 3) {
    this.group = new THREE.Group();
    this.items = [];
    const mat = new THREE.MeshStandardMaterial({ map: wingTexture(), transparent: true, side: THREE.DoubleSide, alphaTest: 0.05, roughness: 0.6, depthWrite: false });
    const wingGeo = new THREE.PlaneGeometry(0.22, 0.22); wingGeo.translate(0.11, 0, 0);
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#7a5a4a', roughness: 0.6 });
    for (let i = 0; i < n; i++) {
      const b = new THREE.Group();
      const inner = new THREE.Group(); inner.rotation.x = -Math.PI / 2; b.add(inner);
      const L = new THREE.Mesh(wingGeo, mat), R = new THREE.Mesh(wingGeo, mat);
      R.scale.x = -1; inner.add(L, R);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.12, 4, 8), bodyMat);
      body.rotation.x = Math.PI / 2; b.add(body);
      b.scale.setScalar(0.8 + i * 0.15);
      this.group.add(b);
      this.items.push({ b, L, R, phase: i * 2.1, speed: 0.22 + i * 0.05, radius: 1.5 + i * 0.35 });
    }
    this.group.visible = false;
  }
  update(time) {
    if (!this.group.visible) return;
    const next = new THREE.Vector3();
    for (const it of this.items) {
      const t = time * it.speed + it.phase;
      const pos = (tt) => next.set(Math.cos(tt) * it.radius, 0.9 + Math.sin(tt * 2.3) * 0.5, Math.sin(tt) * it.radius * 0.55 + 0.4);
      it.b.position.copy(pos(t));
      it.b.lookAt(pos(t + 0.05));
      const flap = Math.sin(time * 14 + it.phase) * 0.9;
      it.L.rotation.y = flap; it.R.rotation.y = -flap;
    }
  }
}
