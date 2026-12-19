import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Bouquet } from './bouquet.js';
import { Gift } from './gift.js';
import { Sparkles, Butterflies } from './effects.js';
import { Gallery } from './gallery.js';
import { Music } from './audio.js';
import { RapunzelScene } from './rapunzel.js';
import { progress } from './progress.js';

const cfg = window.PRESENTE_CONFIG;
const $ = (s) => document.querySelector(s);

/* ---------- Cena 3D ---------- */
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.6 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
const camTarget = new THREE.Vector3(0, 0.15, 0);
const camState = { dist: 6, y: 0.4, orbit: 0 };

scene.add(new THREE.HemisphereLight('#fff3f5', '#e8b9c6', 0.9));
const key = new THREE.DirectionalLight('#fff2e6', 2.4);
key.position.set(2.5, 5, 4);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = key.shadow.camera.bottom = -3;
key.shadow.camera.right = key.shadow.camera.top = 3;
key.shadow.bias = -0.0005; key.shadow.radius = 6;
scene.add(key);
const rim = new THREE.DirectionalLight('#ffc2d4', 1.6); rim.position.set(-4, 2, -3); scene.add(rim);
const fill = new THREE.PointLight('#ffe3c4', 6, 10, 2); fill.position.set(-2, 0, 3); scene.add(fill);

const ground = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.ShadowMaterial({ opacity: 0.12 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -2.02; ground.receiveShadow = true;
scene.add(ground);

const bouquet = new Bouquet(); scene.add(bouquet.group);
const gift = new Gift(); scene.add(gift.group);
const sparkles = new Sparkles(innerWidth < 700 ? 160 : 260); scene.add(sparkles.points);
const butterflies = new Butterflies(3); scene.add(butterflies.group);
bouquet.reset();

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 46 : 38;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

let rendering = true;
const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  if (!rendering || document.hidden) return;
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  const portrait = camera.aspect < 0.8 ? 1.35 : 1;
  const a = camState.orbit + Math.sin(t * 0.12) * 0.12;
  camera.position.set(Math.sin(a) * camState.dist * portrait, camState.y, Math.cos(a) * camState.dist * portrait);
  camera.lookAt(camTarget);
  bouquet.update(t); gift.update(t); butterflies.update(t); sparkles.update(t, dt);
  renderer.render(scene, camera);
}
loop();

/* ---------- Música e controles ---------- */
const music = new Music(cfg.musica);
$('#btn-music').addEventListener('click', async (e) => {
  const on = await music.toggle();
  e.currentTarget.classList.toggle('on', on);
  e.currentTarget.setAttribute('aria-label', on ? 'Desativar música' : 'Ativar música');
});
$('#btn-restart').addEventListener('click', restart);

const show = (el, d = 1.2) => gsap.to(el, { autoAlpha: 1, duration: d, ease: 'power2.out' });
const hide = (el, d = 1) => gsap.to(el, { autoAlpha: 0, duration: d, ease: 'power2.inOut' });

/* ---------- 1. Abertura ---------- */
function playIntro() {
  const stem = $('#it-stem'), len = stem.getTotalLength();
  gsap.set('#intro', { autoAlpha: 1 });
  gsap.set(stem, { strokeDasharray: len, strokeDashoffset: len });
  gsap.set('#it-leaf', { scale: 0, transformOrigin: '100% 100%' });
  gsap.set('#it-head', { scale: 0, transformOrigin: '50% 100%' });
  gsap.set('.it-p.left', { rotation: 16, transformOrigin: '50% 100%' });
  gsap.set('.it-p.right', { rotation: -16, transformOrigin: '50% 100%' });
  gsap.set(['.intro-text', '#btn-start'], { autoAlpha: 0, y: 16 });
  gsap.timeline({ delay: 0.4 })
    .to(stem, { strokeDashoffset: 0, duration: 1.8, ease: 'power2.inOut' })
    .to('#it-leaf', { scale: 1, duration: 1.2, ease: 'back.out(1.6)' }, 1)
    .to('#it-head', { scale: 1, duration: 1.4, ease: 'back.out(1.4)' }, 1.4)
    .to('.it-p.left', { rotation: -10, duration: 2.4, ease: 'power2.inOut' }, 2.2)
    .to('.it-p.right', { rotation: 10, duration: 2.4, ease: 'power2.inOut' }, 2.2)
    .to('.intro-text', { autoAlpha: 1, y: 0, duration: 1.4 }, 2.6)
    .to('#btn-start', { autoAlpha: 1, y: 0, duration: 1.2 }, 3.4)
    .add(() => gsap.to('#intro-tulip', { rotation: 2, yoyo: true, repeat: -1, duration: 3, ease: 'sine.inOut', transformOrigin: '50% 100%' }));
}

/* ---------- 2. Rapunzel: a canção que desbloqueia o presente ---------- */
const gallery = new Gallery(cfg);
const rapunzel = new RapunzelScene({ rigor: cfg.rigorCanto ?? 1, song: cfg.musicaRapunzel });
let musicWasOn = false;
$('#btn-start').addEventListener('click', () => {
  hide('#intro', 1.2);
  if (progress.isUnlocked()) { startBouquet(); return; }
  rapunzel.start({
    // a música de fundo pausa para o microfone ouvir só a Madu
    onAudioStart: () => { musicWasOn = music.on; if (music.on) { music.stop(); $('#btn-music').classList.remove('on'); } },
    onAudioEnd: async () => { if (musicWasOn) $('#btn-music').classList.toggle('on', await music.toggle()); },
    onDone: startBouquet
  });
});

/* ---------- 3. Buquê ---------- */
function startBouquet() {
  if (!progress.isUnlocked()) return; // trava: só depois da cantoria
  gallery.preload(0); gallery.preload(1);
  camState.dist = 10.5; camState.y = 1.8;
  const tl = gsap.timeline({ delay: 0.6 });
  tl.add(bouquet.grow(), 0)
    .to(camState, { dist: 7.6, y: 0.6, duration: 7, ease: 'power2.inOut' }, 0)
    .add(() => { butterflies.group.visible = true; }, 5)
    .to('#bouquet-caption', { opacity: 1, duration: 1.6 }, 7.5)
    .to(camState, { orbit: 0.5, dist: 7, duration: 5, ease: 'sine.inOut' }, 7)
    .to('#bouquet-caption', { opacity: 0, duration: 1.2 }, 12)
    .add(startGallery, 12.8);
}

/* ---------- 4. Fotografias ---------- */
function startGallery() {
  if (!progress.isUnlocked()) return;
  gsap.to(canvas, { opacity: 0.35, duration: 1.6 });
  gsap.to(camState, { orbit: 0, dist: 8.5, duration: 4, ease: 'sine.inOut' });
  show('#gallery', 1);
  gsap.set('#btn-continue', { autoAlpha: 0 });
  gallery.play(() => {
    $('#gallery-caption').textContent = '';
    gsap.fromTo('#btn-continue', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 1.2 });
  });
}
$('#btn-continue').addEventListener('click', () => {
  hide('#btn-continue', 0.5);
  gallery.dismiss();
  gsap.delayedCall(1.4, startGift);
});

/* ---------- 5. Presente ---------- */
function startGift() {
  if (!progress.isUnlocked()) return;
  hide('#gallery', 0.8);
  document.body.classList.add('dark');
  const tl = gsap.timeline();
  tl.to('#veil', { opacity: 1, duration: 2.4, ease: 'power2.inOut' }, 0)
    .to(canvas, { opacity: 1, duration: 1.5 }, 0.6)
    .to(bouquet.group.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 1.2, ease: 'power2.in' }, 0)
    .add(() => { bouquet.group.visible = false; butterflies.group.visible = false; }, 1.2)
    .to(scene, { environmentIntensity: 0.25, duration: 2 }, 0)
    .to(key, { intensity: 1.2, duration: 2 }, 0)
    .add(() => { camState.dist = 5.2; camState.y = 1.4; camTarget.set(0, -0.9, 0); }, 1.3)
    .add(gift.appear(), 1.4)
    .to(camState, { dist: 4.4, y: 0.9, duration: 4, ease: 'sine.inOut' }, 1.4)
    .fromTo('.gift-text', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 1.6 }, 2.6)
    .fromTo('#btn-open', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.2 }, 3.6)
    .set('#gift', { autoAlpha: 1 }, 2.4);
  gsap.set('#gift', { autoAlpha: 1 });
  gsap.set(['.gift-text', '#btn-open', '#reveal'], { autoAlpha: 0 });
}

$('#btn-open').addEventListener('click', () => {
  if (!progress.isUnlocked()) return;
  hide('#btn-open', 0.5); hide('.gift-text', 1);
  gsap.timeline()
    .add(gift.open(), 0)
    .to(camState, { dist: 3.9, y: 1.4, duration: 5, ease: 'sine.inOut' }, 0)
    .to(camTarget, { y: -0.4, duration: 5, ease: 'sine.inOut' }, 0)
    .add(() => petals(42), 3)
    .fromTo('#reveal', { autoAlpha: 0, scale: 0.9, filter: 'blur(12px)' }, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 2.4, ease: 'power2.out' }, 4.2)
    .add(startFinal, 11);
});

function petals(n) {
  const layer = $('#petals-layer');
  for (let i = 0; i < n; i++) {
    const p = document.createElement('div');
    p.className = 'petal';
    layer.appendChild(p);
    const s = 0.6 + Math.random() * 0.9;
    gsap.set(p, { x: Math.random() * innerWidth, y: -40, scale: s, rotation: Math.random() * 360 });
    gsap.to(p, { y: innerHeight + 60, duration: 6 + Math.random() * 5, delay: Math.random() * 4, ease: 'none', onComplete: () => p.remove() });
    gsap.to(p, { x: '+=' + (Math.random() * 200 - 100), rotation: '+=' + (Math.random() * 540 - 270), rotationX: 360, duration: 3 + Math.random() * 2, repeat: 3, yoyo: true, ease: 'sine.inOut', delay: Math.random() * 4 });
  }
}

/* ---------- 6. Mensagem final ---------- */
let starsRAF;
function startFinal() {
  $('#sig-line').textContent = cfg.assinatura;
  $('#sig-name').textContent = cfg.nome;
  gsap.set('#final', { autoAlpha: 0 });
  gsap.set(['.final-card > *', '.corner-tulips'], { autoAlpha: 0, y: 20 });
  gsap.timeline()
    .to('#reveal', { autoAlpha: 0, duration: 1.4 }, 0)
    .to('#final', { autoAlpha: 1, duration: 2.2, ease: 'power2.inOut' }, 0.6)
    .add(() => { rendering = false; startStars(); }, 2.8)
    .to('.corner-tulips', { autoAlpha: 0.95, y: 0, duration: 2.4, stagger: 0.3 }, 2)
    .to('.final-card > *', { autoAlpha: 1, y: 0, duration: 1.8, stagger: 0.7, ease: 'power2.out' }, 2.6)
    .add(() => petals(18), 5);
}

function startStars() {
  const c = $('#stars'), g = c.getContext('2d');
  const dpr = Math.min(devicePixelRatio, 2);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const stars = Array.from({ length: innerWidth < 700 ? 70 : 130 }, () => ({
    x: Math.random() * c.width, y: Math.random() * c.height * 0.8, r: (Math.random() * 1.2 + 0.3) * dpr, p: Math.random() * 6, s: 0.5 + Math.random() * 1.5
  }));
  const draw = (t) => {
    g.clearRect(0, 0, c.width, c.height);
    for (const s of stars) {
      g.globalAlpha = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t / 1000 * s.s + s.p));
      g.fillStyle = s.r > 1.2 * dpr ? '#f6e2b8' : '#fff';
      g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.29); g.fill();
    }
    starsRAF = requestAnimationFrame(draw);
  };
  cancelAnimationFrame(starsRAF); starsRAF = requestAnimationFrame(draw);
}

/* ---------- Reiniciar ---------- */
function restart() {
  gsap.globalTimeline.getChildren(true, true, true).forEach((a) => a.kill());
  rapunzel.abort();
  gallery.reset();
  cancelAnimationFrame(starsRAF);
  $('#petals-layer').innerHTML = '';
  gsap.set(['#gallery', '#gift', '#final', '#intro', '#rapunzel'], { autoAlpha: 0 });
  gsap.set(['#bouquet-caption', '#veil'], { opacity: 0 });
  gsap.set(canvas, { opacity: 1 });
  document.body.classList.remove('dark');
  bouquet.reset(); gift.reset(); butterflies.group.visible = false;
  scene.environmentIntensity = 0.55; key.intensity = 2.4;
  Object.assign(camState, { dist: 9, y: 1.6, orbit: 0 }); camTarget.set(0, 0.15, 0);
  rendering = true;
  playIntro();
}

playIntro();
Object.assign(camState, { dist: 9, y: 1.6 });
