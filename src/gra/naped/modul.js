// ============================================================
// NOWA GRA — MODUŁ NAPĘDU (krok 2 planu `docs/PLAN-nowa-gra-3d.md`: lot od planety do planety, warp, hipercruise,
// TRAVEL TO, pas asteroid). Kontrakt haków: `src/gra/moduly.js`; reguła obszaru `.claude/rules/naped-gry.md`.
//
// KLEJ STRONY (logika w rdzeniu — `src/okrety-szkielet/naped/`, liczona w workerze fizyki): wejście → rozkazy
// `naped` (kule i pas przy starcie, cel, lec, warp, hiper, przerwij), migawka kroku (`fiz.napedStan`) → panel celów,
// linia HUD, kamera skoku i obraz skoku (`obrazSkoku.js`). Strona nie liczy napędu.
// Panel celów (DOM, prawy górny róg): lista ciał układu i pas z odległością; N / B — wybór, Enter — TRAVEL TO.
// Hak narzędzi `window.__gra.naped`: stan(), cele(), kule(), wybierz(id), lec(id), warp(), hiper(), przerwij(); wejścia
// dla interfejsu (namierzanie ciał kursorem — krok 4): celeSwiata(), wybrany(), lecDoWybranego() — te same ścieżki co
// N / B / Enter (wybór w panelu, rozkaz `lec`), bez nowej logiki.
// ============================================================
import { kuleFizyki, pasFizyki, polePasa, celePodrozy, odlegloscCelu, tekstOdleglosci } from './kule.js';
import { SCIAGA_NAPEDU } from './akcje.js';
import { ObrazSkoku, KADR_SKOKU } from './obrazSkoku.js';
import { utworzDzwiekNapedu } from './dzwiekNapedu.js';
import { mapyPlanet } from '../../3d/mapyPlanet.js';

const ETAPY = {
  obrot: 'obrót na kurs', ladowanie: 'ładowanie skoku', skok: 'SKOK', rampa: 'wyjście ze skoku', slizg: 'ślizg z pędem',
  hamuj: 'hamowanie', rozruch: 'rozruch hipercruise', dolot: 'dolot', ustaw: 'dziób do bramy'
};

/**
 * OBRÓT OKRĘTU STRZAŁKAMI I A/D (rdzeń `src/okrety-szkielet/obrotKadluba.js` + `momentDysz.js`, rozkaz `obrotKadluba`).
 * Przełącznik TYMCZASOWY — czeka na ocenę użytkownika (wyczucie: jak ciężko / szybko; potem wybrana wartość zostaje
 * stałą, dawny tryb znika z gry). Stabilizacja — domyślnie włączona, klawisz L + stan w kokpicie (decyzja użytkownika
 * 2026-12-21: „klawisz l + kokpit”) — rozkaz `stabilizacja`; powrót do płaszczyzny gry — Home, rozkaz `powrotPlaszczyzny`.
 */
export const PRZELACZNIK_OBROTU = Object.freeze({
  id: 'obrotStrzalek', nazwa: 'Obrót okrętu (strzałki i A/D)', krotko: 'obrót okrętu',
  opis: 'Dysze — obrót z momentu dysz manewrowych i bezwładności okrętu: rozpędza się i hamuje, uszkodzone dysze osłabiają obrót. Dawny — strzałki obracają od razu, A/D z tabeli.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'dysze', etykieta: 'dysze' }), Object.freeze({ wartosc: 'dawny', etykieta: 'dawny' })]),
  domyslna: 'dysze', tryb: 'naZywo'
});


const tekstV = (v) => (v >= 10000 ? `${(v / 1000).toFixed(v >= 1e5 ? 0 : 1)} tys. j/s` : `${Math.round(v)} j/s`);

function stworzPanel(doc) {
  const el = doc.createElement('div');
  el.id = 'naped-panel';
  el.style.cssText = 'position:fixed;right:12px;top:12px;z-index:20;pointer-events:none;min-width:230px;padding:8px 10px;'
    + 'background:#070b10cc;border:1px solid #b0c8d826;border-radius:5px;font:12px ui-monospace,Consolas,monospace;color:#dde4ea;';
  el.innerHTML = '<div style="color:#8b9aa5;margin-bottom:4px">CELE PODRÓŻY</div><div id="naped-lista"></div>'
    + '<div id="naped-stan" style="margin-top:6px;color:#ffb070;white-space:pre-line"></div>'
    + `<div style="margin-top:6px;color:#8b9aa5;font-size:11px">${SCIAGA_NAPEDU}</div>`;
  doc.body.appendChild(el);
  return { el, lista: el.querySelector('#naped-lista'), stan: el.querySelector('#naped-stan'), wiersze: [] };
}

export const modulNapedu = {
  nazwa: 'naped',
  async start(ctx) {
    const { uklad, u, F } = ctx;
    this.ctx = ctx;
    this.kule = kuleFizyki(uklad, u);
    this.pas = pasFizyki(uklad, u);
    this.cele = celePodrozy(uklad, u);
    this.wybor = Math.max(0, this.cele.findIndex((c) => c.id === 'mars'));
    // skala orbit (podgląd `?orbity=N`): prędkości warpa i hipercruise'u × N w rdzeniu — czas podróży jak w N = 1
    await F.zdalna.rozkaz('naped', 'kule', this.kule, { x: this.pas.x, y: this.pas.y, r0: this.pas.r0, r1: this.pas.r1 }, { skala: uklad.skalaOrbit || 1 });
    // obrót kadłuba strzałkami: tryb (przełącznik w grze F2, na żywo — rozkaz przed najbliższym krokiem)
    {
      const P = ctx.przelaczniki;
      const tryb = (v) => F.zdalna.wKrokach('obrotKadluba', { tryb: v });
      tryb(P?.dodaj ? P.dodaj({ ...PRZELACZNIK_OBROTU, przyZmianie: tryb }) : PRZELACZNIK_OBROTU.domyslna);
    }
    if (typeof document !== 'undefined') this.panel = stworzPanel(document);
    this._panelT = -1e9;
    this.obraz = new ObrazSkoku(ctx);
    await this.obraz.start();
    this.dzwiek = utworzDzwiekNapedu(ctx, globalThis);
  },

  /** Stan automatu z migawki ostatniego kroku (lustro) albo null. */
  stan() { return this.ctx?.fiz?.napedStan || null; },

  /** Pozycja gracza w fizyce (ciało główne lustra). */
  _poz() { const b = this.ctx?.fiz?.gracz?.model.bodies[0]; return b ? b.pos : { x: 0, y: 0, z: 0 }; },

  /** Cel dla rdzenia: planeta — { id }; pas — punkt pasa najbliżej okrętu. */
  _celRdzenia(c) {
    if (c.id === 'pas') {
      // najbliższe gęste pole pasa (szczyty pól modelu pasa — `sw.beltWorld.field`, liczone raz przy starcie świata)
      // tylko szczyty z gęstością > 0: skan szczytów sięga marginesu przed wewnętrzną krawędzią pasa (przy `?orbity=N`
      // najbliższy szczyt leżał tam — cel w pustce); lista raz
      const f = this.ctx.sw?.beltWorld?.field;
      if (f && !this._szczyty) this._szczyty = (f.familyPeaks() || f._famPeaks || []).filter((q) => f.densityAt(q.x, q.y) > 0);
      const szczyty = this._szczyty || null;
      const p = this._poz(), q = polePasa(this.pas, szczyty, this.ctx.u, p.x, p.y);
      return { id: 'pas', nazwa: c.nazwa, x: q.x, y: q.y, z: 0 };
    }
    // start: początek fizyki = pierwsza kukła (rząd kukieł na północ, gracz startuje 1,7 tys. j. na południe) — punkt
    // postoju `ODSTEP_STARTU` j. na południe od rzędu (dolot z pędem nie w kukły; trasa i tak omija ich strefy). Przy
    // dużej Ziemi: przed bramą ringu Terra Novy.
    if (c.punkt) return { id: c.id, nazwa: c.nazwa, ...c.punkt };
    return { id: c.id };
  },

  rozkaz(...a) { return this.ctx.F.zdalna.rozkaz('naped', ...a); },
  /** Napis przy celowniku na ~2 s (moduł walki: `ctx.komunikatWalki`; kolor '' albo 'poza'). */
  _komunikat(txt, kolor = '') { this.ctx.komunikatWalki?.(txt, kolor); },
  zasilanie(co, wl, id) { return this.ctx.F.zdalna.rozkaz('zasilanie', co, wl, id); },

  /** Wybór celu po id (jak N / B — panel podświetla wiersz od następnego odświeżenia). → indeks albo −1. */
  wybierzCel(id) {
    const i = this.cele.findIndex((c) => c.id === id);
    if (i >= 0 && i !== this.wybor) { this.wybor = i; this._panelT = -1e9; }
    return i;
  },

  /**
   * Cele podróży z pozycją (układ FIZYKI) i promieniem kuli ciała — lista TRWAŁA (obiekty odświeżane w miejscu):
   * { id, nazwa, rodzaj, x, y, z, R (0 — punkt: start, pas), odleglosc (jak w panelu) }. Pas — punkt, do którego poleci
   * TRAVEL TO (najbliższe gęste pole pasa od okrętu).
   */
  celeSwiata() {
    if (!this._celeSw) this._celeSw = this.cele.map((c) => ({ id: c.id, nazwa: c.nazwa, rodzaj: c.rodzaj, ring: c.ring === true, x: 0, y: 0, z: 0, R: 0, odleglosc: NaN }));
    const p = this._poz();
    for (let i = 0; i < this.cele.length; i++) {
      const c = this.cele[i], o = this._celeSw[i];
      const k = c.rodzaj === 'planeta' ? this.kule.find((q) => q.id === c.id) : null;
      if (k) { o.x = k.x; o.y = k.y; o.z = 0; o.R = k.R; }
      else { const r = this._celRdzenia(c); o.x = r.x; o.y = r.y; o.z = r.z || 0; o.R = 0; }
      o.odleglosc = odlegloscCelu(c, this.kule, this.pas, p.x, p.y, p.z);
    }
    return this._celeSw;
  },

  /** TRAVEL TO do wybranego celu — jak Enter, ale trwającej podróży NIE przerywa (PPM interfejsu). → czy wysłano rozkaz. */
  lecDoWybranego() {
    const st = this.stan();
    if (st && st.podroz) return false;
    this.rozkaz('lec', this._celRdzenia(this.cele[this.wybor]));
    return true;
  },

  akcja(id) {
    if (!id.startsWith('naped.')) return false;
    const n = this.cele.length;
    if (id === 'naped.celNastepny') { this.wybor = (this.wybor + 1) % n; this._panelT = -1e9; }
    else if (id === 'naped.celPoprzedni') { this.wybor = (this.wybor + n - 1) % n; this._panelT = -1e9; }
    else if (id === 'naped.lec') {
      const st = this.stan();
      if (st && st.podroz) this.rozkaz('przerwij', 'przerwane (Enter)');
      else this.rozkaz('lec', this._celRdzenia(this.cele[this.wybor]));
    } else if (id === 'naped.warp') this.rozkaz('warp');
    else if (id === 'naped.hiper') this.rozkaz('hiper');
    else if (id === 'naped.zasilanie') this.zasilanie('okret');
    else if (id === 'naped.silniki') this.zasilanie('silniki');
    else if (id === 'naped.stabilizacja') {
      this.ctx.F.zdalna.rozkaz('stabilizacja').then((wl) => this._komunikat(wl ? 'STABILIZACJA WŁ.' : 'STABILIZACJA WYŁ. — obrót trwa, aż go wyhamujesz', wl ? '' : 'poza'));
    } else if (id === 'naped.plaszczyzna') {
      this.ctx.F.zdalna.rozkaz('powrotPlaszczyzny').then((r) => {
        if (r?.wl) this._komunikat('POWRÓT DO PŁASZCZYZNY GRY');
        else if (r?.powod) this._komunikat(r.powod === 'przerwany' ? 'POWRÓT DO PŁASZCZYZNY PRZERWANY' : `DO PŁASZCZYZNY: ${r.powod.toUpperCase()}`, 'poza');
      });
    }
    return true;
  },

  poKamerze(ctx, t) {
    const st = this.stan();
    this.obraz?.poKamerze(st, t);
    this.dzwiek?.(st, t.cam);
    this._zapowiedzMap(st?.podroz?.cel?.id ?? null);
  },

  /** Pełne mapy planety docelowej wczytują się od TRAVEL TO. Cel „start” to miejsce przy planecie, więc liczy się ona. */
  _zapowiedzMap(id) {
    if (id === this._zapowiedziany) return;
    this._zapowiedziany = id;
    const c = this.cele.find((q) => q.id === id), p = c && this._celRdzenia(c);
    let cialo = id;
    if (p && Number.isFinite(p.x)) cialo = this.kule.find((k) => { const dx = k.x - p.x, dy = k.y - p.y; return dx * dx + dy * dy < 9 * k.R * k.R; })?.id ?? null;
    mapyPlanet.zapowiedz(cialo, id !== null);
  },

  poRenderze(ctx, t) {
    if (!this.panel || t.teraz - this._panelT < 200) return;
    this._panelT = t.teraz;
    const p = this._poz(), st = this.stan();
    const P = this.panel;
    if (P.wiersze.length !== this.cele.length) {
      P.lista.textContent = '';
      P.wiersze = this.cele.map(() => { const d = document.createElement('div'); P.lista.appendChild(d); return d; });
    }
    const celPodrozy = st?.podroz?.cel?.id;
    this.cele.forEach((c, i) => {
      const d = odlegloscCelu(c, this.kule, this.pas, p.x, p.y, p.z);
      const t2 = `${i === this.wybor ? '▸' : ' '} ${c.nazwa.padEnd(14)} ${tekstOdleglosci(d,c.id).padStart(12)}${celPodrozy === c.id ? ' ◂ lot' : ''}`;
      if (P.wiersze[i].textContent !== t2) P.wiersze[i].textContent = t2;
      P.wiersze[i].style.color = i === this.wybor ? '#fff' : '#9fb0bc';
    });
    const s = this.tekstStanu(st);
    if (P.stan.textContent !== s) P.stan.textContent = s;
  },

  /** Stan napędu (panel): tryb, etap podróży, prędkość, komunikat. */
  tekstStanu(st) {
    if (!st) return '';
    const b = this.ctx.fiz?.gracz?.model.bodies[0];
    const v = this.ctx.fiz?.atmosfera?.predkosc ?? (b ? Math.hypot(b.vel.x, b.vel.y) : 0);
    const linie = [];
    const tryb = st.tryb === 'warp' ? 'WARP' : st.tryb === 'hiper' ? 'HIPERCRUISE' : 'BOJOWY';
    linie.push(`napęd: ${tryb} · ${tekstV(v)}`);
    if (st.podroz) {
      const p = st.podroz;
      linie.push(`TRAVEL TO: ${p.cel.nazwa} · ${ETAPY[p.etap] || p.etap} · odcinek ${Math.min(p.i + 1, p.n)}/${p.n} · ${p.t.toFixed(0)} s`);
    } else if (st.ostatniaPodroz) {
      const o = st.ostatniaPodroz;
      linie.push(`ostatnio: ${o.cel} w ${o.czas.toFixed(1)} s (${tekstOdleglosci(o.dystans)})`);
    }
    if (st.komunikat) linie.push(st.komunikat);
    return linie.join('\n');
  },

  liniaHud() {
    const st = this.stan();
    if (!st) return '';
    if (st.tryb === 'warp') return st.warp.state === 'charging' ? 'WARP: ładowanie' : st.warp.state === 'active' ? `WARP ${tekstV(st.warp.speed)}` : 'WARP: wyjście';
    if (st.tryb === 'hiper') return st.hiper.state === 'spool' ? 'HIPERCRUISE: rozruch' : `HIPERCRUISE ${tekstV(st.hiper.speed)}`;
    if (st.podroz) return `TRAVEL TO ${st.podroz.cel.nazwa}: ${ETAPY[st.podroz.etap] || st.podroz.etap}`;
    return '';
  },

  hak() {
    const m = this;
    return {
      stan: () => m.stan(),
      cele: () => {
        const p = m._poz();
        return m.cele.map((c) => ({ ...c, odleglosc: odlegloscCelu(c, m.kule, m.pas, p.x, p.y, p.z) }));
      },
      kule: () => m.kule.map((k) => ({ ...k })),
      pas: () => ({ ...m.pas }),
      wybierz: (id) => m.wybierzCel(id),
      /** Id wybranego celu podróży (panel: wiersz z ▸). */
      wybrany: () => m.cele[m.wybor]?.id || null,
      celeSwiata: () => m.celeSwiata(),
      lecDoWybranego: () => m.lecDoWybranego(),
      lec: (id) => { if (id) m.wybierzCel(id); const c = m.cele.find((q) => q.id === id) || m.cele[m.wybor]; return m.rozkaz('lec', m._celRdzenia(c)); },
      warp: () => m.rozkaz('warp'),
      hiper: () => m.rozkaz('hiper'),
      zasilanie: (wl, id) => m.zasilanie('okret', wl, id),
      silniki: (wl, id) => m.zasilanie('silniki', wl, id),
      przerwij: () => m.rozkaz('przerwij', 'narzędzia'),
      obraz: () => m.obraz?.stats() || null,
      /** Nastawy kadru skoku (A/B narzędzi): { kop: 0 | 1, oddalenie: 0 | 1 }. */
      kadr: (o = {}) => { for (const k of Object.keys(o)) if (k in KADR_SKOKU) KADR_SKOKU[k] = o[k]; return { ...KADR_SKOKU }; },
      /**
       * Drganie obrazu okrętu (dług FLOAT32): n klatek — ruch ramy obrazu gracza między klatkami (CPU, double), największa
       * współrzędna w buforach float32 dysz, odległość gracza od początku pierścienia iskier i od kotwicy płyt w locie,
       * oraz krok float32 przy odległości od początku fizyki (tyle drgałyby bufory bez przesuwanego początku).
       */
      async drganie(n = 60) {
        const c = m.ctx, og = c.okr3d.obrazGracza();
        let maxRuch = 0, maxWsp = 0, prev = null;
        for (let i = 0; i < n; i++) {
          await c.hak.runFrames(1);
          const p = og.rama.pos;
          if (prev) maxRuch = Math.max(maxRuch, Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]));
          prev = [p[0], p[1], p[2]];
          maxWsp = Math.max(maxWsp, c.okr3d.dysze.stat.maxWsp || 0);
        }
        const P = c.okr3d.poczIskier, K = c.fiz.gracz.stan.kotwica, d0 = Math.hypot(prev[0], prev[1], prev[2]);
        const krok = (x) => { const e = Math.floor(Math.log2(Math.max(1e-9, x))); return 2 ** (e - 23); };
        return { klatki: n, ruchRamyMax: +maxRuch.toExponential(2), odPoczatkuFizyki: Math.round(d0), krokF32BezPrzesuwu: +krok(d0).toFixed(4),
          maxWspDysz: +maxWsp.toFixed(1), krokF32Dysz: +krok(Math.max(1, maxWsp)).toExponential(2),
          odPoczatkuIskier: Math.round(Math.hypot(prev[0] - P[0], prev[1] - P[1], prev[2] - P[2])),
          kotwicaPlytOdRamy: c.fiz.gracz.stan.kotwicaUst ? Math.round(Math.hypot(prev[0] - K[0], prev[1] - K[1], prev[2] - K[2])) : null };
      }
    };
  },
  wybierz(id) { const i = this.cele.findIndex((c) => c.id === id); if (i >= 0) this.wybor = i; return i; }
};
