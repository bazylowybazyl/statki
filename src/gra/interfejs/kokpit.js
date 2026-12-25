// ============================================================
// NOWA GRA — KOKPIT (DOM): pas walki na dole ekranu — jedna kanwa (`pas.js`), płótno radaru w wieżyczce i przezroczyste
// klawisze dla myszy. Wygląd wybrał użytkownik 2026-12-25; barwy idą za okrętem gracza (`barwy.js`).
//
// Kokpit niczego nie liczy z gry: stan pasa (`stan`, `stanPasa.js`) wypełnia moduł interfejsu, tu są miejsce na ekranie, mysz,
// komunikaty i wygładzone odczyty kadłuba i tarczy (`vitals` — hologram okrętu).
// KLAWISZE: klik w broń albo system wysyła ten sam klawisz, co klawiatura (`AKCJA_GRY`) — jedna droga akcji. Bomby lecą
// w punkt pod kursorem, więc kliknięte tylko przypominają klawisz.
// ============================================================
import { utworzPlotnoRadaru } from '../../ui/radar3d/plotno.js';
import { AKCJA_GRY } from '../akcje.js';
import { plotno, ustawEkran, utworzEkran } from './rysik.js';
import { Pas, PAS_WYS } from './pas.js';
import { AKCJA_BRONI, SYSTEMY_PASA, dodajKomunikat, utworzStanPasa, wygasKomunikaty } from './stanPasa.js';

/** Kanwa pasa [jednostki]: szerokość i wysokość (z komunikatami nad taśmą). */
const SZER = 2300, WYS = 330;
const BOMBY = new Set(['bomba.atom', 'bomba.plazma', 'bomba.supernova']);
const TONY = Object.freeze({ warn: 'zle', bad: 'zle', ok: 'dobre', info: '' });
const CSS = `#cockpit-ui-host{position:fixed;inset:0;z-index:30;pointer-events:none;overflow:hidden}
#cockpit-ui-host[hidden]{display:none}
#cockpit-ui-host>canvas.pas{position:absolute;pointer-events:none}
body[data-warstwa=wezwania] #cockpit-ui-host button{display:none}
#cockpit-ui-host button{position:absolute;margin:0;padding:0;border:0;background:transparent;pointer-events:auto;cursor:pointer;outline:none}`;

/** Klawisz gry jak z klawiatury (powłoka: `akcjaZbocza`). */
export function klawisz(akcja) {
  const kod = AKCJA_GRY[akcja]?.klawisze[0]; if (!kod) return false;
  for (const typ of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(typ, { code: kod, bubbles: true, cancelable: true }));
  return true;
}

export class Kokpit {
  /** haki: { wybierz(slad) — klik w kontakt radaru, orientacja() — zmiana orientacji radaru }. */
  constructor(haki = {}) {
    this.haki = haki; this.ekran = utworzEkran(); this.stan = utworzStanPasa(); this.pas = new Pas();
    this.radar = null; this.plotnoRadaru = null; this.viewRange = 20000;
    const v = () => ({ shown: 1, ghost: 1, target: 1, hit: 0 });
    /** Wygładzony kadłub i tarcza: pokazane, „duch” ubytku, błysk trafienia [s] — czyta hologram okrętu. */
    this.vitals = { hull: v(), shield: v() };
    this._uklad = ''; this._nazwy = new Array(8).fill(''); this._W = 0; this._H = 0; this._dpr = 0; this.rysMs = 0;
  }

  init() {
    const d = document, st = d.createElement('style'); st.textContent = CSS; d.head.appendChild(st);
    this.host = d.getElementById('cockpit-ui-host');
    if (!this.host) { this.host = d.createElement('div'); this.host.id = 'cockpit-ui-host'; d.body.appendChild(this.host); }
    this.kanwa = d.createElement('canvas'); this.kanwa.className = 'pas'; this.host.appendChild(this.kanwa);
    this.host.addEventListener('mousedown', (e) => e.preventDefault());          // klawiatura zostaje grze: przyciski nie biorą fokusu
    this.host.addEventListener('contextmenu', (e) => e.preventDefault());
    this.host.addEventListener('pointerover', (e) => { this.pas.najechany = e.target.dataset?.klucz || ''; });
    this.host.addEventListener('pointerout', () => { this.pas.najechany = ''; });
    this.host.addEventListener('click', (e) => this._klik(e.target.dataset?.klucz));
    this.rozmiar(innerWidth, innerHeight, devicePixelRatio || 1);
    return this;
  }

  /** Radar w wieżyczce (`RadarKokpitu`). */
  podlaczRadar(widok) {
    this.radar = widok; this.viewRange = widok.range;
    this.plotnoRadaru = utworzPlotnoRadaru(this.host, widok, { wybierz: (slad) => this.haki.wybierz?.(slad), zasieg: (k) => this.cycleRadarRange(k) });
    this._W = 0; this.rozmiar(innerWidth, innerHeight, devicePixelRatio || 1);
    return this.plotnoRadaru;
  }

  rozmiar(W, H, dpr) {
    if (W === this._W && H === this._H && dpr === this._dpr) return;
    this._W = W; this._H = H; this._dpr = dpr; ustawEkran(this.ekran, W, H, dpr);
    this.plotnoRadaru?.rozmiar(W, H, this.ekran.s, this.ekran.dpr); this._uklad = '';
  }

  getRadarRange() { return this.radar ? this.radar.range : this.viewRange; }
  setRadarRange(r) { this.viewRange = this.radar ? this.radar.setRange(r) : r; return this.viewRange; }
  cycleRadarRange(kier) { if (this.radar) { this.viewRange = this.radar.cycleRange(kier); this.radar.odswiez(); } return this.viewRange; }

  /** Komunikat nad taśmą broni: { tone: 'warn' | 'ok' | 'info', duration [s] }. */
  pushAlert(txt, { tone = 'info', duration = 4 } = {}) { dodajKomunikat(this.stan, txt, TONY[tone] ?? '', Math.max(3, duration + 1.5)); }

  _klik(klucz) {
    if (!klucz) return;
    const [rodzaj, id] = klucz.split(':');
    if (rodzaj === 'radar') { this.haki.orientacja?.(); return; }
    const akcja = rodzaj === 'bron' ? AKCJA_BRONI[id - 1] : SYSTEMY_PASA.find((s) => s.id === id)?.akcja;
    if (BOMBY.has(akcja)) { this.pushAlert(`Bomba leci w punkt pod kursorem: wskaż miejsce i naciśnij ${id}`); return; }
    if (akcja) klawisz(akcja);
  }

  /** Klawisze myszy na pasie: po zmianie okrętu (inne miejsca taśmy) i rozmiaru okna. */
  _uloz(g) {
    const E = this.ekran, s = E.s, L = this.host.querySelectorAll('button'); this._uklad = this.stan.uklad;
    this.pas.uloz(g, this.stan.bronie, SYSTEMY_PASA, E.W / 2 / s);
    const pola = [...this.pas.pola(), { klucz: 'radar:orientacja', x: -4, y: -206, w: 160, h: 18, k: 0 }];
    for (let i = pola.length; i < L.length; i++) L[i].remove();
    pola.forEach((q, i) => {
      const b = L[i] || document.createElement('button'); if (!L[i]) { b.type = 'button'; b.tabIndex = -1; this.host.appendChild(b); }
      const d = q.k * q.h, l = Math.min(0, d), sz = q.w + Math.abs(d), p = (a) => `${((a - l) / sz * 100).toFixed(2)}%`;
      b.dataset.klucz = q.klucz; b.title = this._podpowiedz(q.klucz); b.setAttribute('aria-label', b.title);
      Object.assign(b.style, { left: `${E.W / 2 + (q.x + l) * s}px`, top: `${E.H + q.y * s}px`, width: `${sz * s}px`, height: `${q.h * s}px`, clipPath: `polygon(${p(d)} 0,${p(d + q.w)} 0,${p(q.w)} 100%,${p(0)} 100%)` });
    });
  }
  _podpowiedz(klucz) {
    const [rodzaj, id] = klucz.split(':');
    if (rodzaj === 'radar') return 'Radar: jak kamera, dziobem w górę albo północą w górę. Kliknij, żeby zmienić';
    const a = rodzaj === 'bron' ? AKCJA_BRONI[id - 1] : SYSTEMY_PASA.find((s) => s.id === id)?.akcja, b = rodzaj === 'bron' ? this.stan.bronie[id - 1] : null;
    if (b) return `${b.nazwa}${b.krotko && b.krotko !== b.nazwa ? ` (${b.krotko})` : ''}: klawisz ${id}`;
    return `${AKCJA_GRY[a]?.nazwa || ''}: klawisz ${SYSTEMY_PASA.find((s) => s.id === id)?.k || ''}`;
  }

  /** Odczyty kadłuba i tarczy w klatce. */
  krokOdczytow(dt) {
    krok(this.vitals.hull, this.stan.kadlub, dt); krok(this.vitals.shield, this.stan.tarcza, dt);
  }
  /** Pas schowany (mapa, dok): czas płynie dalej, więc po powrocie nie błyska trafienie sprzed minuty. */
  czekaj(dt) { this.stan.czas += dt; this.pas.t += dt; }
  /** Rysunek pasa (rytm kokpitu, ~30 Hz). dt [s] — czas od poprzedniego rysunku. */
  rysuj(dt) {
    const t0 = performance.now(), E = this.ekran, s = E.s, sz = Math.min(E.W, SZER * s), wys = WYS * s, g = plotno(this.kanwa, sz, wys, E.dpr), st = this.stan;
    st.czas += dt; wygasKomunikaty(st);
    let nazwy = false; for (let i = 0; i < 8; i++) { const n = st.bronie[i]?.krotko ?? ''; if (n !== this._nazwy[i]) { this._nazwy[i] = n; nazwy = true; } }     // podpowiedzi po wymianie broni w doku
    if (nazwy || this._uklad !== st.uklad) this._uloz(g);
    const lewo = `${(E.W - sz) / 2}px`, gora = `${E.H - wys}px`; if (this.kanwa.style.left !== lewo) this.kanwa.style.left = lewo; if (this.kanwa.style.top !== gora) this.kanwa.style.top = gora;
    g.translate(sz / 2, wys); g.scale(s, s); g._skala = E.dpr * s;
    this.pas.rysuj(g, st, dt);
    this.rysMs += (performance.now() - t0 - this.rysMs) * 0.1;
  }

  /** Strefy interfejsu [px CSS]: taśma z komunikatami, wieżyczka, prawa część pasa. */
  strefy(lewa, wieza, prawa) {
    const E = this.ekran, s = E.s, x = E.W / 2, y = E.H, w = Math.min(E.W / 2, 960 * s);
    lewa.x0 = Math.max(0, x + Math.min(-960, this.pas.lewa - 6) * s); lewa.x1 = x - 256 * s; lewa.y0 = y - (this.stan.komunikaty.length ? 206 : this.stan.energia >= 0 ? 154 : 128) * s; lewa.y1 = y;
    wieza.x0 = x - 250 * s; wieza.x1 = x + 250 * s; wieza.y0 = y - (PAS_WYS + (this.stan.podroz ? 28 : 0)) * s; wieza.y1 = y;
    prawa.x0 = x + 256 * s; prawa.x1 = x + w; prawa.y0 = y - 200 * s; prawa.y1 = y;
  }
  /** Wysokość pasa nad dolną krawędzią [px CSS]. */
  get wysokosc() { return Math.round((PAS_WYS + 12 + (this.stan.podroz ? 28 : 0)) * this.ekran.s); }
}

/** Odczyt idzie do prawdziwej wartości płynnie; po ubytku zostaje „duch”, który dogania go wolniej. */
function krok(v, cel, dt) {
  if (cel < v.target - 0.0015) v.hit = 0.35;
  v.target = cel; v.shown += (cel - v.shown) * (1 - Math.exp(-dt * 10)); if (Math.abs(cel - v.shown) < 0.0005) v.shown = cel;
  v.ghost = v.ghost > v.shown ? Math.max(v.shown, v.ghost - dt * 0.28) : v.shown; v.hit = Math.max(0, v.hit - dt);
}
