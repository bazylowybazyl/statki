// FILMY PROPAGANDY — strona: element <video> i jego tekstura (moduł obrazu nie dotyka DOM). three r183 kopiuje każdą nową klatkę
// do zwykłej tekstury GPU, a telebim rysuje ją do swojego kanału — ten sam plik WebM (VP9) działa w Chrome i w Electronie.
import * as THREE from 'three/webgpu';
import { FILMY } from '../../data/propaganda.js';

export function utworzFilmy(baza = '/') {
  const lista = new Map();
  const wez = (id) => {
    let f = lista.get(id); if (f) return f;
    const v = document.createElement('video'); Object.assign(v, { muted: true, playsInline: true, loop: false, preload: 'auto', crossOrigin: 'anonymous', src: baza + FILMY[id].plik });
    const t = new THREE.VideoTexture(v); Object.assign(t, { name: `film ${id}`, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    f = { v, t, gra: false }; lista.set(id, f); return f;
  };
  return {
    /** Tekstura filmu, gdy pierwsza klatka jest gotowa; wcześniej null. */
    tekstura: (id) => { const f = wez(id); if (f.v.readyState >= 2) f.byl = true; return f.byl ? f.t : null; },   // przy przewijaniu zostaje ostatnia klatka
    /** Spot z filmem jest na wizji: `czas` — sekunda filmu. Przewija tylko przy dużej różnicy. */
    graj(id, czas) {
      const f = wez(id), kon = FILMY[id].czas - .05; if (czas >= kon) { if (f.gra) { f.v.pause(); f.gra = false; } return; }
      if (Math.abs(f.v.currentTime - czas) > .35 && !f.v.seeking) f.v.currentTime = Math.min(czas, kon);
      if (!f.gra) { f.gra = true; f.v.play().catch(() => { f.gra = false; }); }
    },
    stop() { for (const f of lista.values()) if (f.gra) { f.v.pause(); f.gra = false; } },
    /** Czeka na pierwszą klatkę (najwyżej `ms`). */
    async gotowe(id, ms = 8000) { const f = wez(id), t0 = performance.now(); while (f.v.readyState < 2 && performance.now() - t0 < ms) await new Promise((ok) => setTimeout(ok, 40)); return f.v.readyState >= 2; },
    dispose() { for (const f of lista.values()) { f.v.pause(); f.v.removeAttribute('src'); f.v.load(); f.t.dispose(); } lista.clear(); }
  };
}
