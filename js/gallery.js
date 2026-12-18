/* Fotografias: cada foto chega do fundo, fica em destaque com
   movimento lento e depois se acomoda numa colagem ao redor. */

const loadImage = (src) => new Promise((res) => {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => res(img));
  img.onerror = () => res(null);
  img.src = src;
});

export class Gallery {
  constructor(cfg) {
    this.cfg = cfg;
    this.stage = document.getElementById('gallery-stage');
    this.caption = document.getElementById('gallery-caption');
    this.progress = document.getElementById('gallery-progress');
    this.cache = new Map();
  }

  preload(i) {
    const f = this.cfg.fotos[i];
    if (!f || this.cache.has(i)) return;
    this.cache.set(i, loadImage('assets/fotos/' + f.arquivo));
  }

  reset() {
    this.stage.innerHTML = ''; this.caption.textContent = ''; this.progress.innerHTML = '';
    this.aborted = true;
  }

  slot(i, n) {
    const mobile = innerWidth < 700;
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + (Math.random() - 0.5) * 0.3;
    const rx = innerWidth * (mobile ? 0.3 : 0.36), ry = innerHeight * (mobile ? 0.36 : 0.3);
    return { x: Math.cos(a) * rx, y: Math.sin(a) * ry - innerHeight * 0.04, rot: (Math.random() - 0.5) * 24, scale: mobile ? 0.36 : 0.42 };
  }

  async play(onDone) {
    this.aborted = false;
    const fotos = this.cfg.fotos, n = fotos.length;
    this.progress.innerHTML = fotos.map(() => '<span></span>').join('');
    const dots = [...this.progress.children];
    this.preload(0); this.preload(1);

    for (let i = 0; i < n; i++) {
      const img = await this.cache.get(i);
      this.preload(i + 1); this.preload(i + 2);
      if (this.aborted) return;
      if (!img) continue;
      dots.forEach((d, k) => d.classList.toggle('on', k === i));

      const maxW = Math.min(innerWidth * 0.78, 460), maxH = innerHeight * 0.58;
      const ratio = img.naturalWidth / img.naturalHeight;
      let w = maxW, h = w / ratio;
      if (h > maxH) { h = maxH; w = h * ratio; }

      const card = document.createElement('div');
      card.className = 'polaroid';
      card.style.width = w + 24 + 'px';
      card.innerHTML = `<div class="frame" style="width:${w}px;height:${h}px"></div><div class="shine"></div>`;
      card.firstChild.appendChild(img);
      card.style.zIndex = 100 + i;
      this.stage.appendChild(card);

      const dir = i % 2 ? 1 : -1;
      gsap.set(card, { xPercent: -50, yPercent: -50, x: dir * 60, y: 40, z: -900, rotationY: dir * -35, rotationZ: dir * 8, opacity: 0 });
      gsap.set(img, { scale: 1.18, transformOrigin: i % 3 === 0 ? '30% 40%' : '70% 60%' });

      const t = this.cfg.tempoPorFoto;
      const tl = gsap.timeline();
      tl.to(card, { x: 0, y: 0, z: 0, rotationY: 0, rotationZ: dir * 1.5, opacity: 1, duration: 1.6, ease: 'power3.out' })
        .to(img, { scale: 1, duration: t + 1.6, ease: 'none' }, 0)
        .to(card.querySelector('.shine'), { backgroundPosition: '-60% 0', duration: 1.8, ease: 'power2.inOut' }, 0.8);
      this.caption.textContent = fotos[i].legenda || '';
      gsap.fromTo(this.caption, { opacity: 0, y: 14, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.2, delay: 0.6 });

      await this.wait(t + 1.2, tl);
      if (this.aborted) return;
      gsap.to(this.caption, { opacity: 0, duration: 0.6 });
      const s = this.slot(i, n);
      gsap.to(card, { x: s.x, y: s.y, rotationZ: s.rot, scale: s.scale, duration: 1.4, ease: 'power3.inOut' });
      gsap.to(card, { opacity: 0.92, duration: 1.4 });
      await this.wait(0.7);
    }
    if (this.aborted) return;
    dots.forEach((d) => d.classList.add('on'));
    onDone && onDone();
  }

  /* Espera com opção de avançar tocando na tela */
  wait(sec, tl) {
    return new Promise((res) => {
      const done = () => { call.kill(); this.stage.parentElement.removeEventListener('click', skip); res(); };
      const skip = (e) => { if (e.target.closest('button')) return; tl && tl.progress(1); done(); };
      const call = gsap.delayedCall(sec, done);
      this.stage.parentElement.addEventListener('click', skip);
    });
  }

  dismiss() {
    const cards = [...this.stage.children];
    return gsap.to(cards, {
      y: () => (Math.random() - 0.5) * innerHeight * 1.5, x: () => (Math.random() - 0.5) * innerWidth * 1.5,
      z: -600, rotationZ: () => (Math.random() - 0.5) * 90, opacity: 0, duration: 1.6, ease: 'power3.in', stagger: 0.04
    });
  }
}
