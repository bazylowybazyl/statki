// ============================================================
// KOKPIT Z HOLOGRAMEM (DOM, tylko demo): ten sam kokpit (`KokpitGry`), tylko że łuki KADŁUB / TARCZA można zdjąć z kopuły,
// a obie liczby przenieść pod hologram okrętu (`hologram.js`). Prędkość, wysokość, radar i broń — bez zmian.
// Przełączenie na żywo: `ustawLuki(wl)` i `ustawOdczyty('barki' | 'obok')`; miejsce liczb daje `polozOdczyt`.
// ============================================================
import { KokpitGry } from './kokpitGry.js';

/** Wymiary kopuły z `cockpitUI.js` (stałe tamtego modułu nie są eksportowane). */
const KOPULA = Object.freeze({ box: 340, srodek: 170, naped: 131, radar: 118 });
const NAPED = Object.freeze([{ od: 275, kres: 75, kreski: 6 }, { od: 85, kres: -75, kreski: 8 }]);
/** Promień kopuły bez łuków kadłuba i tarczy (zostaje pierścień napędu z podziałką). */
const PROMIEN = KOPULA.naped + 12;
const PUSTE = Object.freeze({ hull: Object.freeze({ shown: 0, ghost: 0, target: 1, hit: 0 }), shield: Object.freeze({ shown: 0, ghost: 0, target: 1, hit: 0 }) });
const kat = (st) => (st - 90) * Math.PI / 180;

const CSS_HOLOGRAMU = `
  .holo-odczyty { position: absolute; inset: 0; z-index: 21; pointer-events: none; }
  .holo-odczyty .vital-readout { position: absolute; left: 0; top: 0; align-items: center; will-change: transform; }
  .holo-odczyty .vital-readout.obok { flex-direction: row; align-items: baseline; gap: calc(6 * var(--u)); }
  .holo-odczyty .vital-readout.obok b { font-size: var(--fs-l); }
  /* kopuła bez dwóch łuków jest węższa: cięciwa i szyny pasków dochodzą do niej */
  .app.bez-lukow .cluster-base { width: calc(286 * var(--u)); background: linear-gradient(90deg,
    transparent, rgba(255, 255, 255, .16) 2.5%, rgba(255, 255, 255, .16) 9%, rgba(255, 102, 0, .55) 9%, rgba(255, 102, 0, .55) 91%,
    rgba(255, 255, 255, .16) 91%, rgba(255, 255, 255, .16) 97.5%, transparent); }
  .app.bez-lukow .slot-bar.weapons::after { right: calc(-1 * var(--bar-gap) - 27 * var(--u)); }
  .app.bez-lukow .slot-bar.abilities::after { left: calc(-1 * var(--bar-gap) - 27 * var(--u)); }
`;

export class KokpitHologramu extends KokpitGry {
  constructor(haki = {}) {
    super(haki);
    this.luki = true;
    this.stylOdczytow = 'barki';
  }

  init() {
    super.init();
    const st = document.createElement('style');
    st.textContent = CSS_HOLOGRAMU;
    this.shadow.appendChild(st);
    this.odczyty = document.createElement('div');
    this.odczyty.className = 'holo-odczyty';
    this.els.app.appendChild(this.odczyty);
    this._barki = { hp: this.els.roHp.parentElement, tarcza: this.els.roShield.parentElement };
    return this;
  }

  /** Łuki KADŁUB / TARCZA na kopule albo kopuła bez nich. */
  ustawLuki(wl) {
    this.luki = !!wl;
    this.els.app.classList.toggle('bez-lukow', !this.luki);
    this.clusterStatic = null;
    this.clusterForce = true;
  }

  /** Liczby KADŁUB / TARCZA: na barkach kopuły ('barki') albo tam, gdzie położy je `polozOdczyt` ('obok' — podpis obok liczby). */
  ustawOdczyty(styl) {
    const { roHp, roShield } = this.els, B = this._barki;
    for (const [el, bark] of [[roHp, B.hp], [roShield, B.tarcza]]) {
      el.classList.toggle('obok', styl === 'obok');
      el.style.transform = ''; el.style.opacity = ''; el._holoT = el._holoA = '';
      if (styl === 'barki') bark.prepend(el); else this.odczyty.appendChild(el);
    }
    this.stylOdczytow = styl;
  }

  /** Miejsce liczby [px CSS okna]: (x, y) to punkt zaczepienia, `ax` — wyrównanie w poziomie (0 lewo, 0,5 środek, 1 prawo). */
  polozOdczyt(ktory, x, y, ax = 0.5, alfa = 1) {
    const el = ktory === 'hp' ? this.els.roHp : this.els.roShield;
    const t = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${-ax * 100}%, 0)`;
    if (el._holoT !== t) { el._holoT = t; el.style.transform = t; }
    const a = alfa >= 0.995 ? '' : alfa.toFixed(2);
    if (el._holoA !== a) { el._holoA = a; el.style.opacity = a; }
  }

  buildClusterStatic(size) {
    if (this.luki) { super.buildClusterStatic(size); return; }
    const w = this.clusterStatic || (this.clusterStatic = document.createElement('canvas'));
    w.width = size; w.height = size;
    const c = w.getContext('2d'), k = size / KOPULA.box, s = KOPULA.srodek, tau = Math.PI * 2;
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, KOPULA.box, KOPULA.box);
    c.beginPath(); c.arc(s, s, PROMIEN, 0, tau); c.arc(s, s, KOPULA.radar + 1, 0, tau, true);
    c.fillStyle = 'rgba(3, 5, 8, 0.64)'; c.fill();
    c.beginPath(); c.arc(s, s, PROMIEN, 0, tau); c.strokeStyle = 'rgba(255, 255, 255, 0.07)'; c.lineWidth = 1; c.stroke();
    for (const { od, kres, kreski } of NAPED) {
      c.lineCap = 'round'; c.lineWidth = 4.5; c.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      c.beginPath(); c.arc(s, s, KOPULA.naped, kat(Math.min(od, od + kres)), kat(Math.max(od, od + kres))); c.stroke();
      c.lineCap = 'butt'; c.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      for (let i = 0; i <= kreski; i++) {
        const a = kat(od + kres * i / kreski), g = i % 2 === 0, r0 = KOPULA.naped + (g ? 4 : 4.5), r1 = KOPULA.naped + (g ? 8 : 7);
        c.lineWidth = g ? 1.3 : 0.9;
        c.beginPath(); c.moveTo(s + Math.cos(a) * r0, s + Math.sin(a) * r0); c.lineTo(s + Math.cos(a) * r1, s + Math.sin(a) * r1); c.stroke();
      }
    }
  }

  drawCluster(now) {
    if (this.luki) { super.drawCluster(now); return; }
    const v = this.vitals;
    this.vitals = PUSTE;                       // rysunek kopuły bez dwóch łuków; liczby i hologram czytają prawdziwe `vitals`
    super.drawCluster(now);
    this.vitals = v;
  }
}
