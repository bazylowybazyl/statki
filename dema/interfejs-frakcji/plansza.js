// PLANSZA — miejsce, w którym styl rysuje interfejs nad prawdziwym kadrem gry. Styl nie zna okna przeglądarki: dostaje rozmiar, skalę i mysz,
// więc ta sama propozycja działa na całym ekranie i w kolumnie widoku „obok siebie”.
import { KADRY, obraz } from './dane.js';
import { Mapa3D } from './mapa3d.js';
import { RadarPokazu } from './radar.js';

export class Plansza {
  /** `styl` — moduł stylu, `S` — scena, `o.wirtualna` [szer, wys] — stały rozmiar planszy przeskalowany do miejsca. */
  constructor(miejsce, styl, S, o = {}) {
    this.S = S; this.styl = styl; this.o = o; this.mapa = new Mapa3D(); this.radar = new RadarPokazu(S); this.mysz = { x: -1, y: -1, nad: false }; this.jasne = false; this.wersja = -1;
    const el = this.el = document.createElement('section'); el.className = 'plansza'; el.dataset.styl = styl.id; miejsce.append(el);
    el.innerHTML = '<div class="kadr"><img alt=""></div><div class="ui"></div>'; this.kadr = el.querySelector('.kadr'); this.tlo = el.querySelector('img');
    const cien = el.querySelector('.ui').attachShadow({ mode: 'open' }); cien.innerHTML = `<style>:host{position:absolute;inset:0;display:block}*{box-sizing:border-box}button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;text-align:inherit;cursor:pointer}ul{list-style:none;margin:0;padding:0}.korzen{position:absolute;inset:0;overflow:hidden;user-select:none}${styl.css}</style><div class="korzen"></div>`;
    this.korzen = cien.querySelector('.korzen');
    el.addEventListener('pointermove', (e) => { const p = this.punkt(e); this.mysz.x = p.x; this.mysz.y = p.y; this.mysz.nad = true; });
    el.addEventListener('pointerleave', () => { this.mysz.nad = false; });
    this.ustawTlo(false); this.mierz(); this.mapa.krok(0); this.widok = styl.zbuduj({ korzen: this.korzen, S, P: this }); this.widok.odswiez(); this.wersja = S.wersja;
  }
  /** Kadr własnej bitwy albo drugi, o przeciwnej jasności: Terra Nova dostaje czarne niebo, pozostali jasny ring (próba czytelności). */
  ustawTlo(jasne) { this.jasne = jasne; const K = this.K = KADRY[jasne ? (this.S.Z.kadr === 'tn' ? 'zlom' : 'tn') : this.S.Z.kadr] || KADRY.tn; if (K) this.tlo.src = obrazTla(K.plik); }
  mierz() {
    const r = this.el.getBoundingClientRect(), v = this.o.wirtualna;
    if (v) { this.W = v[0]; this.H = v[1]; const s = r.width / v[0]; this.el.style.setProperty('--s', s); this.sk = s; this.el.classList.add('wirtualna'); } else { this.W = r.width; this.H = r.height; this.sk = 1; }
    this.u = Math.min(this.H / 1080, this.W / 1500); const szer = Math.min(this.W, this.H * 16 / 9); this.x0 = (this.W - szer) / 2; this.x1 = this.W - this.x0;
    const st = this.korzen.style; st.setProperty('--u', `${this.u}px`); st.setProperty('--x0', `${this.x0}px`); st.width = `${this.W}px`; st.height = `${this.H}px`;
    const k = this.k = Math.max(this.W / 5120, this.H / 1440); this.kx = (this.W - 5120 * k) / 2; this.ky = (this.H - 1440 * k) / 2;
    Object.assign(this.tlo.style, { width: `${5120 * k}px`, height: `${1440 * k}px`, left: `${this.kx}px`, top: `${this.ky}px` });
  }
  zmianaRozmiaru() { this.mierz(); this.widok.odswiez(); this.widok.klatka(0); }
  /** Czy miejsce na stronie ma inny rozmiar, niż plansza ostatnio zmierzyła (zdarzenie `resize` bywa spóźnione, a w kolumnach go nie ma). */
  get innyRozmiar() { const w = this.el.clientWidth, h = this.el.clientHeight; return this.o.wirtualna ? Math.abs(w - this.W * this.sk) > 1 : Math.abs(w - this.W) > 1 || Math.abs(h - this.H) > 1; }
  /** Piksel kadru gry → piksel planszy. */
  naEkran(x, y) { return { x: this.kx + x * this.k, y: this.ky + y * this.k }; }
  /** Prostokąt kontaktu na planszy: { x0, y0, x1, y1, cx, cy, wKadrze } albo null, gdy na tym tle go nie ma (drugie tło ma własne okręty). */
  pole(o) { if (o.wlasnePole) return o.wlasnePole(); if (this.jasne) { const strona = { wrog: 'piraci', swoj: 'tn', neutralny: 'neutralny' }[o.strona], nr = this.S.kontakty.filter((k) => k.strona === o.strona).indexOf(o), L = (this.K?.okrety || []).filter((k) => k.strona === strona && k.odl < 9000); if (!L[nr]) return null; o = L[nr]; } const a = this.naEkran(o.pole[0], o.pole[1]), b = this.naEkran(o.pole[2], o.pole[3]), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; return { x0: a.x, y0: a.y, x1: b.x, y1: b.y, cx, cy, wKadrze: cx > 8 && cx < this.W - 8 && cy > 8 && cy < this.H - 8 }; }
  punkt(e) { const r = this.el.getBoundingClientRect(); return { x: (e.clientX - r.left) / this.sk, y: (e.clientY - r.top) / this.sk }; }
  /** Kanwa o rozmiarze [px planszy] ostra na każdym ekranie → kontekst w px planszy, wyczyszczony. */
  plotno(c, w, h) { const d = Math.min(3, Math.max(1, (devicePixelRatio || 1) * this.sk)), W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d)); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; c.style.width = `${w}px`; c.style.height = `${h}px`; } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return g; }
  krok(dt) {
    if (this.innyRozmiar) this.zmianaRozmiaru();
    this.mapa.krok(dt); this.radar.krok(dt); this.el.dataset.ekran = this.S.ekran;
    if (this.wersja !== this.S.wersja) { this.wersja = this.S.wersja; this.widok.odswiez(); }
    this.widok.klatka(dt);
  }
}
const obrazTla = (p) => obraz(p.replace('.webp', ''));
export { obraz };
