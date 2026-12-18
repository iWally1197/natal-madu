import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { satin, radialTexture } from './materials.js';
import { makeBow } from './bouquet.js';

/* Caixa de presente rosa 3D com fita e laço de cetim */
export class Gift {
  constructor() {
    this.group = new THREE.Group();
    this.group.position.y = -1.55;
    const W = 1.2, H = 0.9;

    const boxMat = new THREE.MeshPhysicalMaterial({
      color: '#f5bfcd', roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.3,
      sheen: 0.6, sheenColor: new THREE.Color('#fff0f4')
    });
    this.ribbonMat = satin('#fbe3d2');
    this.ribbonMat.transparent = true;
    this.ribbonMat.color.set('#f7e1c9');

    const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, W, 4, 0.035), boxMat);
    body.position.y = H / 2; body.castShadow = body.receiveShadow = true;
    this.group.add(body);

    // Interior iluminado
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.06, W - 0.06),
      new THREE.MeshStandardMaterial({ color: '#ffd9e2', emissive: '#ffcf9e', emissiveIntensity: 0 }));
    inner.rotation.x = -Math.PI / 2; inner.position.y = H + 0.002;
    this.inner = inner; this.group.add(inner);

    // Fitas do corpo
    this.bands = [];
    const bandA = new THREE.Mesh(new THREE.BoxGeometry(0.16, H + 0.004, W + 0.012), this.ribbonMat);
    const bandB = new THREE.Mesh(new THREE.BoxGeometry(W + 0.012, H + 0.004, 0.16), this.ribbonMat);
    [bandA, bandB].forEach((b) => { b.position.y = H / 2; b.castShadow = true; this.group.add(b); this.bands.push(b); });

    // Tampa com dobradiça na borda traseira
    this.lidPivot = new THREE.Group();
    this.lidPivot.position.set(0, H, -W / 2 - 0.05);
    const lid = new THREE.Group();
    lid.position.set(0, 0, W / 2 + 0.05);
    const lidMesh = new THREE.Mesh(new RoundedBoxGeometry(W + 0.1, 0.22, W + 0.1, 4, 0.035), boxMat);
    lidMesh.position.y = 0.09; lidMesh.castShadow = true;
    lid.add(lidMesh);
    const lidA = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.226, W + 0.112), this.ribbonMat);
    const lidB = new THREE.Mesh(new THREE.BoxGeometry(W + 0.112, 0.226, 0.16), this.ribbonMat);
    [lidA, lidB].forEach((b) => { b.position.y = 0.09; lid.add(b); this.bands.push(b); });
    this.bow = makeBow(this.ribbonMat, 1.35);
    this.bow.position.y = 0.26; this.bow.rotation.x = -0.35;
    lid.add(this.bow);
    this.lidPivot.add(lid);
    this.group.add(this.lidPivot);

    // Luz que surge do interior
    this.light = new THREE.PointLight('#ffd6a8', 0, 6, 1.6);
    this.light.position.y = H + 0.2;
    this.group.add(this.light);
    const glowTex = radialTexture([[0, 'rgba(255,240,215,1)'], [0.25, 'rgba(255,205,190,.75)'], [0.6, 'rgba(245,160,190,.2)'], [1, 'rgba(0,0,0,0)']]);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    this.glow.position.y = H + 0.3; this.glow.scale.setScalar(0.1);
    this.group.add(this.glow);

    const beamTex = (() => {
      const c = document.createElement('canvas'); c.width = 4; c.height = 128;
      const g = c.getContext('2d'), grd = g.createLinearGradient(0, 128, 0, 0);
      grd.addColorStop(0, 'rgba(255,230,200,.9)'); grd.addColorStop(0.5, 'rgba(248,190,210,.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 4, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.5, 1.8, 40, 1, true),
      new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }));
    this.beam.position.y = H + 0.9; this.beam.scale.y = 0.01;
    this.group.add(this.beam);

    this.reset();
  }

  reset() {
    this.group.visible = false;
    this.group.scale.setScalar(0.001);
    this.lidPivot.rotation.x = 0;
    this.bow.position.y = 0.26; this.bow.rotation.set(-0.35, 0, 0); this.bow.scale.setScalar(1.35);
    this.bow.children.forEach((c) => { c.rotation.y = c.name === 'tail' ? c.rotation.y : 0; });
    this.bands.forEach((b) => { b.scale.set(1, 1, 1); b.visible = true; });
    this.ribbonMat.opacity = 1;
    this.light.intensity = 0; this.glow.material.opacity = 0; this.glow.scale.setScalar(0.1);
    this.beam.material.opacity = 0; this.beam.scale.y = 0.01; this.inner.material.emissiveIntensity = 0;
    this.opened = false;
  }

  appear() {
    this.group.visible = true;
    return gsap.timeline()
      .to(this.group.scale, { x: 1, y: 1, z: 1, duration: 2, ease: 'elastic.out(1, 0.7)' })
      .from(this.group.rotation, { y: -2.5, duration: 2.4, ease: 'power3.out' }, 0);
  }

  open() {
    this.opened = true;
    const tl = gsap.timeline();
    const loops = this.bow.children.filter((c) => c.name === 'loop');
    // O laço se solta
    tl.to(loops.map((l) => l.rotation), { y: (i) => (i ? 1.2 : -1.2), duration: 0.9, ease: 'power2.inOut' }, 0)
      .to(this.bow.position, { y: 1.2, duration: 1.6, ease: 'power2.in' }, 0.5)
      .to(this.bow.rotation, { z: 1.4, x: -1, duration: 1.6, ease: 'power1.in' }, 0.5)
      .to(this.bow.scale, { x: 0.5, y: 0.5, z: 0.5, duration: 1.6 }, 0.5)
    // A fita se desfaz
      .to(this.bands[0].scale, { z: 0.001, duration: 1.3, ease: 'power2.in' }, 0.8)
      .to(this.bands[1].scale, { x: 0.001, duration: 1.3, ease: 'power2.in' }, 0.95)
      .to(this.bands[2].scale, { z: 0.001, duration: 1.1, ease: 'power2.in' }, 0.8)
      .to(this.bands[3].scale, { x: 0.001, duration: 1.1, ease: 'power2.in' }, 0.95)
      .to(this.ribbonMat, { opacity: 0, duration: 0.8 }, 1.6)
    // A tampa abre lentamente
      .to(this.lidPivot.rotation, { x: -1.95, duration: 2.6, ease: 'power2.inOut' }, 2.1)
    // Luz dourada e rosa
      .to(this.inner.material, { emissiveIntensity: 0.5, duration: 1.5 }, 2.5)
      .to(this.light, { intensity: 5, duration: 2, ease: 'power2.out' }, 2.6)
      .to(this.glow.material, { opacity: 1, duration: 1.6 }, 2.7)
      .to(this.glow.scale, { x: 3.2, y: 3.2, z: 3.2, duration: 2.6, ease: 'power2.out' }, 2.7)
      .to(this.beam.material, { opacity: 0.3, duration: 1.6 }, 2.9)
      .to(this.beam.scale, { y: 1, duration: 2.2, ease: 'power3.out' }, 2.9);
    return tl;
  }

  update(time) {
    if (!this.group.visible) return;
    this.group.position.y = -1.55 + Math.sin(time * 1.2) * 0.03;
    if (!this.opened) this.group.rotation.y += 0.004;
    this.glow.material.rotation = time * 0.2;
    this.beam.rotation.y = time * 0.3;
  }
}
