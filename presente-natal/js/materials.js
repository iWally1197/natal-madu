import * as THREE from 'three';

/* Texturas e materiais compartilhados */

export function radialTexture(stops, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => grd.addColorStop(o, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const satin = (color) => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.32, metalness: 0.05, sheen: 1, sheenRoughness: 0.35,
  sheenColor: new THREE.Color('#ffffff'), clearcoat: 0.5, clearcoatRoughness: 0.25, side: THREE.DoubleSide
});

export const paper = (color) => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.72, sheen: 0.6, sheenColor: new THREE.Color('#fff4f6'), side: THREE.DoubleSide
});

export const stemMat = new THREE.MeshStandardMaterial({ color: '#5d8a4e', roughness: 0.55 });
export const leafMat = new THREE.MeshPhysicalMaterial({
  color: '#6f9c5c', roughness: 0.45, sheen: 0.4, sheenColor: new THREE.Color('#d8f0c8'), side: THREE.DoubleSide
});
export const petalMat = new THREE.MeshPhysicalMaterial({
  vertexColors: true, roughness: 0.42, sheen: 1, sheenRoughness: 0.4,
  sheenColor: new THREE.Color('#ffe6ee'), side: THREE.DoubleSide, transmission: 0, thickness: 0.1
});
