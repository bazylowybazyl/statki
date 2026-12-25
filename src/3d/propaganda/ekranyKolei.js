// TABLICE SZYBKIEJ KOLEI — obraz: znak stacji PORT, hala, pawilony, tarcze portali i czoła komór. Jeden materiał i jeden obraz tablic, jeden rysunek na odcinek szyn, tylko w pobliżu.
// Miejsca i treść: src/game/propaganda/ukladKolei.js, trzyma je `Ciagi3D` w polu `kolej`, treść podaje klej (src/gra/propaganda/modul.js). Litery rysuje krój propagandy (`kroj.js`) kreskami
// na kanwie, więc znak stacji mówi tym samym pismem co cały ring. Kanwa idzie na kartę najwyżej raz na sekundę i tylko po zmianie treści.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, float, fwidth, max, modelViewMatrix, normalGeometry, normalize, positionGeometry, texture, varyingProperty, vec2, vec4 } from 'three/tsl';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { createCanvas2D } from '../canvas2d.js';
import { FRAKCJE_PROPAGANDY } from '../../data/propaganda.js';
import { STYLE_KROJU, odcinkiZnaku, ulozNapis } from './kroj.js';
import { szybaEkranu } from './materialy.js';

const kreski = new Map(), kreskiZnaku = (z, styl) => { const k = `${styl}|${z}`; let q = kreski.get(k); if (!q) kreski.set(k, q = odcinkiZnaku(z, STYLE_KROJU[styl])); return q; };
/** Napis kreskami: lewy dolny róg wersalika w (x, y), wysokość `h` [px]. Ukośne końce ucina linia wersalika, ogonki i kreski nad literą rysują się poza nią. */
function napis(c, tekst, styl, x, y, h) {
  const S = STYLE_KROJU[styl], u = ulozNapis(tekst, S, .035);
  for (const uciete of [true, false]) {
    c.save(); if (uciete) { c.beginPath(); c.rect(x - h, y - h, u.szer * h + 2 * h, h); c.clip(); }
    c.beginPath();
    for (const z of u.znaki) for (const [ax, ay, bx, by, ea, eb, f] of kreskiZnaku(z.z, styl)) {
      if (!!(f & 1) !== uciete) continue; const dx = bx - ax, dy = by - ay, l = Math.sqrt(dx * dx + dy * dy) || 1, ux = l > 1e-5 ? dx / l : 1, uy = l > 1e-5 ? dy / l : 0, t = S.gr / 2, x0 = ax - ux * ea, y0 = ay - uy * ea, x1 = bx + ux * eb, y1 = by + uy * eb;
      const P = (px, py, i) => { const X = x + (z.x + px) * h, Y = y - py * h; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); };
      P(x0 - uy * t, y0 + ux * t, 0); P(x1 - uy * t, y1 + ux * t, 1); P(x1 + uy * t, y1 - ux * t, 2); P(x0 + uy * t, y0 - ux * t, 3); c.closePath();
    }
    c.fill('nonzero'); c.restore();
  }
  return u.szer * h;
}
const szerokosc = (t, styl) => ulozNapis(t, STYLE_KROJU[styl], .035).szer;

/** Cały obraz tablic na kanwie `c` (2D). `t` — `trescTablic`, `F` — wpis frakcji, `pola` i `obraz` z układu. */
export function rysujTablice(c, t, F, pola, obraz) {
  const { barwy: B, haslo: gruby, podpis: lekki } = F; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = B.glebia; c.fillRect(0, 0, obraz.W, obraz.H);
  const pole = (nazwa, tlo, f) => { const [x, y, w, h] = pola[nazwa]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = tlo; c.fillRect(x, y, w, h); f(x, y, w, h); c.restore(); };
  // wiersz: nazwa od lewej, czas od prawej, oba tą samą wysokością; za długa nazwa zmniejsza cały wiersz
  const wiersz = (x, y, w, h, [lewa, prawa, akcent], marg) => { const a = szerokosc(lewa, gruby), b = prawa ? szerokosc(prawa, gruby) : 0, H = Math.min(h, (w - 2 * marg) / (a + (b ? b + 1.1 : 0))), yy = y + (h + H) / 2; c.fillStyle = akcent ? B.akcent : B.kosc; napis(c, lewa, gruby, x + marg, yy, H); if (prawa) { c.fillStyle = B.akcent; napis(c, prawa, gruby, x + w - marg - b * H, yy, H); } };
  pole('odjazdy', B.noc, (x, y, w, h) => { const m = 90, kr = (h - 2 * 62) / t.odjazdy.length; t.odjazdy.forEach((q, i) => { wiersz(x, y + 62 + i * kr + kr * .2, w, kr * .6, q, m); if (i) { c.fillStyle = B.swiatlo + '66'; c.fillRect(x + m, y + 62 + i * kr - 2, w - 2 * m, 4); } }); });
  pole('cel', B.noc, (x, y, w, h) => wiersz(x, y + h * .24, w, h * .52, [t.cel[0], t.cel[1], false], 46));
  pole('wylot', B.noc, (x, y, w, h) => wiersz(x, y + h * .24, w, h * .52, [t.wylot, '›››', false], 60));
  // tablice dla ludzi: porcelana jak plansze miasta, strzałka na końcu po stronie peronów
  const strzalka = (nazwa, tekst) => pole(nazwa, B.papier, (x, y, w, h) => { const s = szerokosc(tekst, lekki), H = Math.min(h * .46, (w - 80) / s); c.fillStyle = B.tusz; napis(c, tekst, lekki, x + (w - s * H) / 2, y + (h + H) / 2, H); });
  strzalka('perony-lewo', '‹  PERONY'); strzalka('perony-prawo', 'PERONY  ›'); strzalka('zejscie', 'SZYBKA KOLEJ');
}

function materialTablic({ obraz, U, przed }) {
  const m = new THREE.MeshBasicNodeMaterial(); m.name = 'Propaganda / kolej'; const vN = varyingProperty('vec3', 'vKoN'), vM = varyingProperty('vec2', 'vKoM'), vU = varyingProperty('vec2', 'vKoU');
  // z daleka głębia nie rozróżnia metra do ściany: tablica podchodzi ku oku razem z odległością
  m.positionNode = Fn(() => { const p = positionGeometry, d = modelViewMatrix.mul(vec4(p, 1)).z.negate(); vN.assign(normalGeometry); vM.assign(attribute('metry', 'vec2')); vU.assign(attribute('uv', 'vec2')); return p.add(normalGeometry.mul(clamp(d.mul(d).mul(1.6e-8), 0, 40).add(przed))); })();
  m.colorNode = Fn(() => {
    const N = normalize(vN).toVar(), V = normalize(pozycjaWzglOka().negate()).toVar(), mpp = float(0).toVar(); mpp.assign(max(max(fwidth(vM.x), fwidth(vM.y)), .001));
    const c = texture(obraz, vU).rgb.toVar(); return vec4(szybaEkranu({ c, metry: vM, mpp, raster: 1.05, panel: 20, N, V, U }).barwa, 1);
  })();
  Object.assign(m, { toneMapped: false, fog: false, lights: false }); return m;
}

export class EkranyKolei {
  /** `grupy` — `ukladTablic`, `pola`, `obraz`, `tablice` — stałe układu, `srodek` ringu w scenie. */
  constructor({ grupy, pola, obraz, tablice, srodek }) { Object.assign(this, { grupy, pola, rozmiar: obraz, tablice, srodek }); this.siatki = []; this.widac = false; this.klucz = ''; this.tresc = null; this.wyslane = -1e9; this.stan = { obrazy: 0 }; }
  /** Woła `Ciagi3D.wczytaj`. */
  zbuduj({ U, frakcja, core }) {
    this.frakcja = frakcja; const { W, H } = this.rozmiar, kanwa = createCanvas2D(W, H); this.c = kanwa?.getContext?.('2d') ?? null;
    const t = this.obraz = this.c ? new THREE.CanvasTexture(kanwa) : new THREE.DataTexture(new Uint8Array([18, 48, 76, 255]), 1, 1); Object.assign(t, { name: 'propaganda tablice kolei', colorSpace: THREE.SRGBColorSpace, generateMipmaps: !!this.c, minFilter: this.c ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(8, core?.getMaxAnisotropy?.() || 8), needsUpdate: true });
    this.material = materialTablic({ obraz: t, U, przed: this.tablice.przed });
    for (const q of this.grupy) {
      const g = new THREE.BufferGeometry(); g.setIndex(q.idx); for (const [n, a, k] of [['position', q.pos, 3], ['normal', q.nor, 3], ['uv', q.uv, 2], ['metry', q.metry, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.sx, q.sy, q.sz), q.promien); const s = new THREE.Mesh(g, this.material); s.name = `Propaganda:Kolej:${q.odcinek}`; s.visible = false; s.position.set(this.srodek.x + q.x, this.srodek.y + q.y, 0); this.siatki.push(s);
    }
    return this;
  }
  dodajDo(rodzic) { for (const s of this.siatki) { rodzic.add(s); s.updateMatrixWorld(true); } }
  ustawFrakcje(id) { this.frakcja = id; this.klucz = ''; }
  /** `oko` — kamera w scenie, `jest` — pierścień w kadrze i po rozgrzewce. Zwraca, czy którakolwiek tablica się rysuje. */
  klatka(oko, jest) {
    this.widac = false; const z = this.tablice.zasieg;
    for (let i = 0; i < this.siatki.length; i++) { const q = this.grupy[i], s = this.siatki[i], dx = oko.x - s.position.x - q.sx, dy = oko.y - s.position.y - q.sy, dz = oko.z - q.sz; s.visible = jest && dx * dx + dy * dy + dz * dz < (z + q.promien) ** 2; if (s.visible) this.widac = true; }
    return this.widac;
  }
  /** Nowa treść; `t` [s] — zegar obrazu. */
  krok(t, tresc) {
    if (!this.widac || !this.c || !tresc || tresc.klucz === this.klucz || Math.abs(t - this.wyslane) < 1) return false;
    this.klucz = tresc.klucz; this.wyslane = t; rysujTablice(this.c, tresc, FRAKCJE_PROPAGANDY[this.frakcja], this.pola, this.rozmiar); this.obraz.needsUpdate = true; this.stan.obrazy++; return true;
  }
  dispose() { for (const s of this.siatki) { s.removeFromParent(); s.geometry.dispose(); } this.material?.dispose(); this.obraz?.dispose(); }
}
