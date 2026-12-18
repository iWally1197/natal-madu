import * as THREE from 'three';
import { petalMat, stemMat, leafMat, satin, paper } from './materials.js';

/* ---------- Geometrias ---------- */

function petalGeometry(w, h, cup, bulge) {
  const U = 12, V = 16, pos = [], col = [], idx = [];
  const base = new THREE.Color('#eef3cf'), mid = new THREE.Color('#ef93ae'),
        tip = new THREE.Color('#fcd6e0'), edge = new THREE.Color('#fde6ec');
  const c = new THREE.Color();
  for (let j = 0; j <= V; j++) {
    const v = j / V;
    const half = w * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.1)), 0.6) + 0.004;
    for (let i = 0; i <= U; i++) {
      const u = (i / U) * 2 - 1;
      const x = u * half;
      const z = -cup * u * u * half * 1.4 + bulge * Math.sin(Math.PI * v * 0.85) - 0.02 * v * v;
      pos.push(x, v * h, z);
      if (v < 0.18) c.copy(base).lerp(mid, v / 0.18);
      else c.copy(mid).lerp(tip, Math.pow((v - 0.18) / 0.82, 1.4));
      c.lerp(edge, Math.pow(Math.abs(u), 4) * 0.5);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = j * (U + 1) + i, b = a + U + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function leafGeometry(L, w) {
  const U = 6, V = 18, pos = [], idx = [];
  for (let j = 0; j <= V; j++) {
    const v = j / V;
    const half = w * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.7)), 0.8) + 0.002;
    for (let i = 0; i <= U; i++) {
      const u = (i / U) * 2 - 1;
      pos.push(u * half, v * L, 0.32 * L * v * v - Math.abs(u) * half * 0.7);
    }
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = j * (U + 1) + i, b = a + U + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const PETAL_OUT = petalGeometry(0.15, 0.44, 0.55, 0.05);
const PETAL_IN = petalGeometry(0.13, 0.41, 0.6, 0.04);

/* ---------- Tulipa ---------- */

class Tulip {
  constructor(base, top, phase, scale = 1) {
    this.group = new THREE.Group();
    this.phase = phase;
    this.state = { grow: 0, leaf: 0, bloom: 0 };

    const mid = base.clone().lerp(top, 0.55).add(new THREE.Vector3((top.x - base.x) * 0.25, 0, (top.z - base.z) * 0.25));
    this.curve = new THREE.CatmullRomCurve3([base, mid, top]);
    const stemGeo = new THREE.TubeGeometry(this.curve, 48, 0.017 * scale, 7, false);
    this.stem = new THREE.Mesh(stemGeo, stemMat);
    this.stem.castShadow = true;
    this.stemCount = stemGeo.index.count;
    this.group.add(this.stem);

    // Cabeça
    this.head = new THREE.Group();
    this.headScale = scale;
    this.hinges = [];
    const addPetal = (geo, angle, r, inner) => {
      const rot = new THREE.Group(); rot.rotation.y = angle;
      const hinge = new THREE.Group(); hinge.position.z = r;
      const m = new THREE.Mesh(geo, petalMat); m.castShadow = true;
      hinge.add(m); rot.add(hinge); this.head.add(rot);
      this.hinges.push({ hinge, inner });
    };
    for (let k = 0; k < 3; k++) addPetal(PETAL_OUT, k * 2.094 + phase, 0.05, false);
    for (let k = 0; k < 3; k++) addPetal(PETAL_IN, k * 2.094 + 1.047 + phase, 0.03, true);
    const pistil = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: '#d9e3a8', roughness: 0.6 }));
    pistil.position.y = 0.08; this.head.add(pistil);
    const recept = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), stemMat);
    recept.scale.y = 0.7; this.head.add(recept);
    this.group.add(this.head);

    // Folhas
    this.leaves = [];
    const nLeaves = 1 + (phase * 10 | 0) % 2;
    for (let i = 0; i < nLeaves; i++) {
      const t = 0.28 + i * 0.2;
      const p = this.curve.getPointAt(t);
      const leaf = new THREE.Mesh(leafGeometry(0.75 - i * 0.15, 0.075), leafMat);
      leaf.castShadow = true;
      const out = Math.atan2(p.x, p.z) + (i ? 2.3 : -0.4) + phase;
      leaf.position.copy(p);
      leaf.rotation.set(0, out, 0, 'YXZ');
      leaf.userData.tilt = -0.25 - i * 0.15;
      this.leaves.push(leaf); this.group.add(leaf);
    }
    this.apply(0);
  }

  apply(time) {
    const s = this.state;
    this.stem.geometry.setDrawRange(0, Math.floor(this.stemCount * s.grow / 6) * 6);
    const g = Math.max(s.grow, 0.0001);
    const p = this.curve.getPointAt(g), tan = this.curve.getTangentAt(g);
    this.head.position.copy(p);
    this.head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    const hs = THREE.MathUtils.smoothstep(s.grow, 0.55, 1);
    this.head.scale.setScalar(Math.max(hs, 0.0001) * this.headScale);
    const breeze = Math.sin(time * 1.3 + this.phase * 6) * 0.035 * s.bloom;
    this.head.rotation.z += breeze;
    this.head.rotation.x += Math.cos(time * 1.1 + this.phase * 4) * 0.02 * s.bloom;
    for (const { hinge, inner } of this.hinges) {
      const open = inner ? THREE.MathUtils.lerp(-0.1, 0.32, s.bloom) : THREE.MathUtils.lerp(-0.06, 0.62, s.bloom);
      hinge.rotation.x = open + Math.sin(time * 2 + this.phase * 9) * 0.015 * s.bloom;
    }
    for (const leaf of this.leaves) {
      leaf.scale.setScalar(Math.max(s.leaf, 0.0001));
      leaf.rotation.x = leaf.userData.tilt + Math.sin(time * 1.2 + this.phase * 5) * 0.04 * s.leaf;
    }
  }
}

/* ---------- Embrulho e laço ---------- */

function wrapLayer(profile, phiStart, phiLen, mat, wave, seed) {
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 64, phiStart, phiLen);
  const p = geo.attributes.position, maxY = profile[profile.length - 1][1];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(x, z), k = Math.max(0, (y + 1.2) / (maxY + 1.2));
    const crinkle = 1 + Math.sin(a * 9 + seed) * 0.035 * k + Math.sin(a * 23 + seed * 2) * 0.012 * k;
    p.setXYZ(i, x * crinkle, y + (y > maxY - 0.05 ? Math.sin(a * 5 + seed) * wave : 0), z * crinkle);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function makeBow(mat, size = 1) {
  const bow = new THREE.Group();
  const loopGeo = new THREE.TorusGeometry(0.15, 0.035, 14, 40);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(loopGeo, mat);
    loop.scale.set(1.15, 0.62, 0.5);
    loop.position.set(0.15 * s, 0.03, 0);
    loop.rotation.z = 0.32 * s;
    loop.castShadow = true;
    loop.name = 'loop';
    bow.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), mat);
  knot.scale.set(1, 0.85, 0.7); bow.add(knot);
  // Pontas
  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.035, 0); tailShape.lineTo(0.035, 0); tailShape.lineTo(0.045, -0.42); tailShape.lineTo(0, -0.37); tailShape.lineTo(-0.045, -0.42);
  const tailGeo = new THREE.ShapeGeometry(tailShape, 4);
  for (const s of [-1, 1]) {
    const tail = new THREE.Mesh(tailGeo, mat);
    tail.rotation.set(0.15, 0.2 * s, 0.28 * s);
    tail.position.set(0.02 * s, -0.02, 0.02);
    tail.name = 'tail';
    tail.castShadow = true;
    bow.add(tail);
  }
  bow.scale.setScalar(size);
  return bow;
}

/* ---------- Buquê ---------- */

export class Bouquet {
  constructor() {
    this.group = new THREE.Group();
    this.tulips = [];

    const heads = [
      [0, 1.95, 0.05, 1.05], [0.36, 1.72, 0.2, 1], [-0.38, 1.76, 0.16, 1], [0.18, 1.52, 0.5, 0.95],
      [-0.22, 1.48, 0.48, 0.95], [0.62, 1.4, -0.12, 0.92], [-0.62, 1.44, -0.1, 0.92],
      [0.12, 1.74, -0.4, 0.95], [-0.2, 1.66, -0.36, 0.95]
    ];
    heads.forEach(([x, y, z, s], i) => {
      const base = new THREE.Vector3(x * 0.08, -1.45, z * 0.08);
      const t = new Tulip(base, new THREE.Vector3(x, y, z), (i * 0.37) % 1, s);
      this.tulips.push(t); this.group.add(t.group);
    });

    // Embrulho: papel de seda creme + papel rosa
    const tissue = wrapLayer([[0.04, -1.9], [0.18, -1.55], [0.32, -1.05], [0.52, -0.35], [0.78, 0.3], [0.98, 0.62]],
      0, Math.PI * 2, paper('#fff3ee'), 0.06, 1.3);
    const front = wrapLayer([[0.06, -1.95], [0.2, -1.6], [0.35, -1.08], [0.55, -0.45], [0.8, 0.12], [0.94, 0.34]],
      -Math.PI * 0.62, Math.PI * 1.24, paper('#f3b3c3'), 0.05, 2.1);
    const back = wrapLayer([[0.06, -1.95], [0.2, -1.6], [0.36, -1.06], [0.58, -0.3], [0.86, 0.42], [1.05, 0.78]],
      Math.PI * 0.45, Math.PI * 1.1, paper('#f6c4d0'), 0.07, 3.7);
    this.wrap = new THREE.Group();
    this.wrap.add(tissue, front, back);

    // Laço de cetim na cintura do buquê
    const ribbonMat = satin('#f8d7df');
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.305, 0.11, 48, 1, true), ribbonMat);
    band.position.y = -1.12; band.castShadow = true;
    this.wrap.add(band);
    this.bow = makeBow(ribbonMat, 1.15);
    this.bow.position.set(0, -1.1, 0.34);
    this.bow.rotation.x = -0.18;
    this.wrap.add(this.bow);
    this.group.add(this.wrap);
    this.group.position.y = -0.05;
  }

  /* Linha do tempo do florescimento (GSAP) */
  grow() {
    const tl = gsap.timeline();
    this.wrap.scale.setScalar(0.001);
    tl.to(this.wrap.scale, { x: 1, y: 1, z: 1, duration: 1.6, ease: 'back.out(1.2)' }, 0)
      .from(this.wrap.rotation, { y: -1.2, duration: 2, ease: 'power3.out' }, 0);
    this.tulips.forEach((t, i) => {
      tl.to(t.state, { grow: 1, duration: 2.6, ease: 'power2.inOut' }, 1 + i * 0.12);
      tl.to(t.state, { leaf: 1, duration: 1.8, ease: 'back.out(1.4)' }, 2.4 + i * 0.1);
      tl.to(t.state, { bloom: 1, duration: 3.4, ease: 'power1.inOut' }, 4.2 + i * 0.18);
    });
    return tl;
  }

  reset() {
    this.tulips.forEach((t) => Object.assign(t.state, { grow: 0, leaf: 0, bloom: 0 }));
    this.wrap.scale.setScalar(0.001);
    this.wrap.rotation.set(0, 0, 0);
    this.group.visible = true;
    this.group.scale.setScalar(1);
  }

  update(time) {
    this.group.rotation.y = Math.sin(time * 0.25) * 0.18;
    this.tulips.forEach((t) => t.apply(time));
  }
}
