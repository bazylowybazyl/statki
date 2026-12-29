// ============================================================
// NOWA GRA — KOKPIT (DOM): pas walki na dole ekranu — kanwa na każdy element (`pas.js`), płótno radaru w wieżyczce i przezroczyste
// klawisze dla myszy. Wygląd wybrał użytkownik 2026-12-25; barwy idą za okrętem gracza (`barwy.js`). Miejsce i rozmiar elementów daje
// układ gracza (`ukladGracza.js`), a bez jego zmian wszystko stoi razem na dole ekranu, jak je zaprojektowano.
//
// Kokpit niczego nie liczy z gry: stan pasa (`stan`, `stanPasa.js`) wypełnia moduł interfejsu, tu są miejsce na ekranie, mysz,
// komunikaty i wygładzone odczyty kadłuba i tarczy (`vitals` — hologram okrętu).
// KLAWISZE: klik w broń albo system wysyła ten sam klawisz, co klawiatura (`AKCJA_GRY`) — jedna droga akcji. Bomby lecą
// w punkt pod kursorem, więc kliknięte tylko przypominają klawisz.
// ============================================================
import { utworzPlotnoRadaru } from '../../ui/radar3d/plotno.js';
import { AKCJA_GRY } from '../akcje.js';
import { plotno, ustawEkran, utworzEkran } from './rysik.js';
import { ELEMENTY_PASA, PAS_WYS, Pas, kanwaElementu } from './pas.js';
import { AKCJA_BRONI, SYSTEMY_PASA, dodajKomunikat, utworzStanPasa, wygasKomunikaty } from './stanPasa.js';
import { UkladGracza } from './ukladGracza.js';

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
  constructor(haki = {}, uklad = new UkladGracza()) {
    this.haki = haki; this.uklad = uklad; this.ekran = utworzEkran(); this.stan = utworzStanPasa(); this.pas = new Pas();
    this.radar = null; this.plotnoRadaru = null; this.viewRange = 20000;
    const v = () => ({ shown: 1, ghost: 1, target: 1, hit: 0 });
    /** Wygładzony kadłub i tarcza: pokazane, „duch” ubytku, błysk trafienia [s] — czyta hologram okrętu. */
    this.vitals = { hull: v(), shield: v() };
    this.kanwy = {}; this._pola = {}; this._tlo = '';
    /** Makieta układu na ekranie: zamiast prawdziwych komunikatów stoją przykładowe. `ciagnie` — gracz właśnie zmienia rozmiar. */
    this.makieta = false; this.ciagnie = false;
    this._uklad = ''; this._nazwy = new Array(8).fill(''); this._W = 0; this._H = 0; this._dpr = 0; this.rysMs = 0;
  }

  init() {
    const d = document, st = d.createElement('style'); st.textContent = CSS; d.head.appendChild(st);
    this.host = d.getElementById('cockpit-ui-host');
    if (!this.host) { this.host = d.createElement('div'); this.host.id = 'cockpit-ui-host'; d.body.appendChild(this.host); }
    for (const id of ELEMENTY_PASA) { const c = this.kanwy[id] = d.createElement('canvas'); c.className = 'pas'; c.dataset.element = id; this.host.appendChild(c); }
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
    this.kanwy.radar.after(this.plotnoRadaru.el);
    this._W = 0; this.rozmiar(innerWidth, innerHeight, devicePixelRatio || 1);
    return this.plotnoRadaru;
  }

  rozmiar(W, H, dpr) {
    if (W === this._W && H === this._H && dpr === this._dpr) return;
    this._W = W; this._H = H; this._dpr = dpr; ustawEkran(this.ekran, W, H, dpr);
    this.uklad.przelicz(this.ekran); this._uklad = '';
  }
  /** Miejsce elementu; przy otwartych wezwaniach radar i komunikaty wracają między karty. */
  miejsce(id) { return this.stan.samaWieza && (id === 'radar' || id === 'komunikaty') ? this.uklad.wezwania : this.uklad.miejsca[id]; }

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

  /** Klawisze myszy na pasie: po zmianie okrętu (inne miejsca taśmy), rozmiaru okna i układu gracza. */
  _uloz(g) {
    const E = this.ekran, L = this.host.querySelectorAll('button'), U = this.uklad;
    this.pas.uloz(g, this.stan.bronie, SYSTEMY_PASA, E.W / 2 / E.s); if (U.lewa !== this.pas.lewa) U.przelicz(E, this.pas.lewa);
    this._uklad = this.stan.uklad; this._wersja = U.wersja; this._sama = this.stan.samaWieza;
    for (const id of ELEMENTY_PASA) this._pola[id] = kanwaElementu(id, id === 'tlo' ? U.wspolne : this.miejsce(id), this.pas.lewa, this._sama);
    const R = this.miejsce('radar'); this.plotnoRadaru?.rozmiar(R.x, R.y, R.s, E.dpr);
    const pola = [...this.pas.pola(), { klucz: 'radar:orientacja', x: -4, y: -206, w: 160, h: 18, k: 0 }], ELEMENT = { bron: 'bron', system: 'systemy', radar: 'radar' };
    for (let i = pola.length; i < L.length; i++) L[i].remove();
    pola.forEach((q, i) => {
      const b = L[i] || document.createElement('button'); if (!L[i]) { b.type = 'button'; b.tabIndex = -1; this.host.appendChild(b); }
      const M = this.miejsce(ELEMENT[q.klucz.split(':')[0]]), { s } = M, d = q.k * q.h, l = Math.min(0, d), sz = q.w + Math.abs(d), p = (a) => `${((a - l) / sz * 100).toFixed(2)}%`;
      b.dataset.klucz = q.klucz; b.title = this._podpowiedz(q.klucz); b.setAttribute('aria-label', b.title);
      Object.assign(b.style, { left: `${M.x + (q.x + l) * s}px`, top: `${M.y + q.y * s}px`, width: `${sz * s}px`, height: `${q.h * s}px`, clipPath: `polygon(${p(d)} 0,${p(d + q.w)} 0,${p(q.w)} 100%,${p(0)} 100%)` });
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
    const t0 = performance.now(), E = this.ekran, st = this.stan, U = this.uklad, sama = st.samaWieza;
    st.czas += dt; wygasKomunikaty(st);
    let nazwy = false; for (let i = 0; i < 8; i++) { const n = st.bronie[i]?.krotko ?? ''; if (n !== this._nazwy[i]) { this._nazwy[i] = n; nazwy = true; } }     // podpowiedzi po wymianie broni w doku
    if (nazwy || this._uklad !== st.uklad || this._wersja !== U.wersja || this._sama !== sama) this._uloz(this.kanwy.systemy.getContext('2d'));
    this.pas.krok(st, dt); this._cienie(sama);
    const L = st.komunikaty; if (this.makieta) st.komunikaty = PRZYKLAD(st.czas);
    for (let i = 1; i < ELEMENTY_PASA.length; i++) {
      // wezwania kładą swoje karty na miejscu taśmy i prawej części pasa: zostaje wieżyczka z radarem i komunikaty nad kartami
      const id = ELEMENTY_PASA[i], g = this._plotno(id, !sama || id === 'radar' || id === 'komunikaty'); if (g) this.pas.rysuj(id, g, st, dt, this.miejsce(id));
    }
    st.komunikaty = L;
    this.rysMs += (performance.now() - t0 - this.rysMs) * 0.1;
  }

  /** Kanwa elementu na jego miejscu, gotowa do rysunku w jednostkach projektu; null — elementu teraz nie ma. */
  _plotno(id, wid) {
    const c = this.kanwy[id], w = wid ? '' : 'none'; if (c.style.display !== w) c.style.display = w; if (!wid) return null;
    const { dpr } = this.ekran, M = id === 'tlo' ? this.uklad.wspolne : this.miejsce(id), P = this._pola[id], { s } = M;
    // brzeg kanwy na całym pikselu ekranu, inaczej pismo się rozmywa
    const x = Math.floor((M.x + P[0] * s) * dpr) / dpr, y = Math.floor((M.y + P[1] * s) * dpr) / dpr, g = plotno(c, M.x + P[2] * s - x, M.y + P[3] * s - y, dpr);
    const lewo = `${x}px`, gora = `${y}px`; if (c.style.left !== lewo) c.style.left = lewo; if (c.style.top !== gora) c.style.top = gora;
    g.translate(M.x - x, M.y - y); g.scale(s, s); g._skala = dpr * s; return g;
  }
  /** Wspólne kliny cienia: nieruchome, więc rysują się tylko po zmianie układu albo okna. */
  _cienie(sama) {
    const U = this.uklad, k = `${sama}|${U.wersja}|${this.ekran.dpr}`; if (k === this._tlo) return; this._tlo = k;
    const lewy = U.razem('bron', 'komunikaty'), prawy = U.razem('lot', 'okret', 'systemy'), g = this._plotno('tlo', !sama && (lewy || prawy)); if (g) this.pas.tlo(g, lewy, prawy);
  }

  /**
   * Strefy interfejsu [px CSS]: taśma z komunikatami, wieżyczka, prawa część pasa; `osobne` — cztery strefy na elementy, które gracz odsunął od
   * reszty (lot, okręt, systemy, komunikaty). `prawa` to wtedy najwyższa część przy dolnej krawędzi: kadr bitwy bierze z niej wysokość pasa.
   */
  strefy(lewa, wieza, prawa, osobne) {
    const U = this.uklad, E = this.ekran, M = U.miejsca, { s, x, y } = U.wspolne, st = this.stan, sama = st.samaWieza, R = this.miejsce('radar'), pod = st.podroz ? 28 : 0, razemL = U.razem('bron', 'komunikaty'), razemP = U.razem('lot', 'okret', 'systemy'), kom = st.komunikaty.length > 0, [lot, okret, systemy, komunikaty] = osobne;
    if (M.bron.wlasne) wpisz(lewa, M.bron); else {
      lewa.x0 = Math.max(0, x + Math.min(razemL ? -960 : 0, this.pas.lewa - 6) * s); lewa.x1 = x - 256 * s; lewa.y0 = y - (kom && razemL ? 206 : st.energia >= 0 ? 154 : 128) * s; lewa.y1 = y;
    }
    wieza.x0 = R.x - 250 * R.s; wieza.x1 = R.x + 250 * R.s; wieza.y0 = R.y - (PAS_WYS + (R.gora ? 0 : pod)) * R.s; wieza.y1 = R.y + (R.gora ? pod * R.s : 0);
    // przy wezwaniach z elementów gracza zostaje tylko wieżyczka z komunikatami, a karty podają swoje strefy same
    const osobno = (o, id, jest) => wpisz(o, jest && !sama ? M[id] : null);
    osobno(komunikaty, 'komunikaty', !razemL && kom); osobno(lot, 'lot', !razemP); osobno(okret, 'okret', !razemP); osobno(systemy, 'systemy', !razemP);
    if (razemP) { prawa.x0 = x + 256 * s; prawa.x1 = x + Math.min(E.W / 2, 960 * s); prawa.y0 = y - 200 * s; prawa.y1 = y; } else wpisz(prawa, this._najwyzszy(NA_DOLE));
  }
  /** Najwyższy element, który stoi przy dolnej krawędzi ekranu, albo null. */
  _najwyzszy(idy) {
    const { miejsca } = this.uklad, H = this.ekran.H; let w = null;
    for (const id of idy) { const M = miejsca[id]; if (M.y1 > H * 0.94 && (!w || M.y0 < w.y0)) w = M; }
    return w;
  }
  /** Wysokość pasa nad dolną krawędzią [px CSS]: tyle miejsca zostawiają znaki przy krawędzi kadru. */
  get wysokosc() {
    const { E } = this.uklad, R = this.miejsce('radar');
    if (!R.wlasne) return Math.round((PAS_WYS + 12 + (this.stan.podroz ? 28 : 0)) * R.s);
    const M = this._najwyzszy(IDY_PASA); return Math.round(Math.min(E.H * 0.4, (M ? E.H - M.y0 : 0) + 12 * E.s));
  }
}
const NA_DOLE = Object.freeze(['bron', 'lot', 'okret', 'systemy']), IDY_PASA = Object.freeze(['radar', ...NA_DOLE]);
const wpisz = (o, r) => { o.x0 = r ? r.x0 : 0; o.y0 = r ? r.y0 : 0; o.x1 = r ? r.x1 : 0; o.y1 = r ? r.y1 : 0; };
/** Komunikaty na makiecie układu. */
const _przyklad = [{ txt: 'Skan: 3 kontakty w promieniu 90 km', ton: '', do: 0 }, { txt: 'Cel poza zasięgiem namiaru', ton: 'zle', do: 0 }, { txt: 'Podróż: Mars', ton: 'dobre', do: 0 }];
const PRZYKLAD = (czas) => { for (const q of _przyklad) q.do = czas + 9; return _przyklad; };

/** Odczyt idzie do prawdziwej wartości płynnie; po ubytku zostaje „duch”, który dogania go wolniej. */
function krok(v, cel, dt) {
  if (cel < v.target - 0.0015) v.hit = 0.35;
  v.target = cel; v.shown += (cel - v.shown) * (1 - Math.exp(-dt * 10)); if (Math.abs(cel - v.shown) < 0.0005) v.shown = cel;
  v.ghost = v.ghost > v.shown ? Math.max(v.shown, v.ghost - dt * 0.28) : v.shown; v.hit = Math.max(0, v.hit - dt);
}
