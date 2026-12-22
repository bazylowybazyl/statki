// ============================================================
// RADAR 3D KOKPITU — PŁÓTNO W KOPULE (DOM): element nad pustą tarczą 2D, rozmiar 1:1 z pikselami ekranu, mysz.
//
// Tarcza 2D wspólnego kokpitu (`#radarCanvas`) zostaje na swoim miejscu jako obręcz kopuły (jej obwódka) i jest pusta;
// płótno 3D leży dokładnie na widocznej części kopuły: 236 × 130 jednostek projektu, zaokrąglone u góry promieniem kopuły —
// zaokrąglenie obowiązuje też mysz, więc rogi obok kopuły należą do gry (strzał, namiar).
// OSTROŚĆ: płótno ma tyle pikseli, ile zajmuje na ekranie, i stoi na całym pikselu (`wyrownaj` — przesunięcie ułamkowe
// z układu kokpitu rozmywałoby cienkie linie przy skalowaniu warstwy). Wyrównanie tylko po zmianie rozmiaru / skali /
// szyn obok kopuły, nie w klatce.
// MYSZ: klik = wybór kontaktu tą samą drogą co klik w tarczę 2D (`kp.selectRadarTrack` → namiar), kółko = zasięg. Rączka
// znaczy „klik namierzy” (`we.doNamierzenia`), więc nad samą maszyną albo częścią okrętu zostaje krzyżyk.
// ============================================================
import { KADR_KOPULY } from './wejscie.js';

/** Położenie płótna w klastrze kokpitu [jednostki projektu]: środek kopuły (170, 170) − promień 118. */
const LEWO = 52, GORA = 52;
/** Promień wskazywania myszą [jednostki projektu] — jak w tarczy 2D (7 u w skali tarczy × pomniejszenie kopuły). */
const PROMIEN_WSKAZANIA = 6.5;

const CSS = `
  #radar3d { position: absolute; top: calc(${GORA} * var(--u)); left: calc(${LEWO} * var(--u));
    border-radius: calc(${KADR_KOPULY.r} * var(--u)) calc(${KADR_KOPULY.r} * var(--u)) 0 0;
    cursor: crosshair; pointer-events: auto; touch-action: none; }
  #radar3d.nad-kontaktem { cursor: pointer; }
`;

/** kp — `CockpitUI` po `init()`, widok — `RadarKokpitu` (już jako `kp.radar`). */
export function utworzPlotnoRadaru(kp, widok) {
  const styl = document.createElement('style');
  styl.textContent = CSS;
  kp.shadow.appendChild(styl);
  const el = document.createElement('canvas');
  el.id = 'radar3d';
  el.setAttribute('aria-label', 'Radar 3D');
  kp.els.radarCanvas.after(el);
  const ctx = el.getContext('2d');
  if (kp.els.rdOrient) kp.els.rdOrient.title = 'Orientacja radaru: KAMERA — jak na ekranie (prawo ekranu = prawo radaru), H-UP — dziób w głąb, N-UP — północ w głąb';
  let skala = 0, gestosc = 0, wierszy = 0, kolumn = 0, nad = false;

  function wyrownaj() {
    el.style.translate = '0px 0px';
    const r = el.getBoundingClientRect();
    if (!(r.width > 0)) return;
    const d = gestosc || 1;
    el.style.translate = `${Math.round(r.left * d) / d - r.left}px ${Math.round(r.top * d) / d - r.top}px`;
  }

  /** Rozmiar płótna ze skali kokpitu i gęstości ekranu (porównanie liczb — tanie w klatce). */
  function rozmiar() {
    const s = kp.scale || 1, d = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    if (s === skala && d === gestosc && innerHeight === wierszy && innerWidth === kolumn) return;
    skala = s; gestosc = d; wierszy = innerHeight; kolumn = innerWidth;
    const W = Math.max(8, Math.round(KADR_KOPULY.szer * s * d)), H = Math.max(8, Math.round(KADR_KOPULY.wys * s * d));
    if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
    el.style.width = `${W / d}px`;
    el.style.height = `${H / d}px`;
    widok.ustawKadr(W, H, d);
    wyrownaj();
  }

  /** Piksel płótna pod zdarzeniem myszy. */
  const punkt = { x: 0, y: 0 };
  function pod(e) {
    const r = el.getBoundingClientRect();
    punkt.x = (e.clientX - r.left) * el.width / Math.max(1, r.width);
    punkt.y = (e.clientY - r.top) * el.height / Math.max(1, r.height);
    return punkt;
  }
  const promien = () => PROMIEN_WSKAZANIA * widok.we.kadr.u;
  function kursor(slad) {
    const v = !!slad && widok.we.doNamierzenia(slad);
    if (v !== nad) { nad = v; el.classList.toggle('nad-kontaktem', v); }
  }

  el.addEventListener('click', (e) => { const p = pod(e); kp.selectRadarTrack(widok.pick(p.x, p.y, promien())); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); kp.cycleRadarRange(e.deltaY > 0 ? 1 : -1, false); }, { passive: false });
  el.addEventListener('pointermove', (e) => { const p = pod(e); widok.setHover(p.x, p.y); kursor(widok.pick(p.x, p.y, promien())); }, { passive: true });
  el.addEventListener('pointerleave', () => { widok.setHover(null, null); kursor(null); }, { passive: true });

  if (typeof ResizeObserver === 'function') {
    // szyny broni i systemów obok kopuły zmieniają szerokość → kopuła przesuwa się o ułamek piksela
    const ro = new ResizeObserver(wyrownaj);
    for (const q of [kp.els.weaponBar, kp.els.abilityBar, kp.els.hudBottom]) if (q) ro.observe(q);
  }
  rozmiar();
  return { el, ctx, rozmiar };
}
