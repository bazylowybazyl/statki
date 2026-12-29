// NOWA GRA (krok 5 planu `docs/PLAN-nowa-gra-3d.md`) — AI OKRĘTÓW W RDZENIU (moduł czysty: bez three, DOM i okna;
// liczony w workerze fizyki razem z `ScenaSzkieletu`). Reguła `ai-gry`.
//
// Okręt z AI ma rekord `ok.ai` (`{ wl, zam, wej, lot, m }`): MÓZG (`mozg.js`) co takt decyzji (10 Hz, `ticksAt120`, faza
// z id okrętu — mózgi rozłożone na kroki) pisze zamiar lotu i cel / spust wież; PILOT (`pilot.js`) w KAŻDYM kroku 60 Hz
// naciska stery modelu lotu gracza. Okręt, który przestał działać (`dzialajacy` false — rozbity), nie steruje i nie
// strzela: dryfuje z pędem (bez wygaszania ruchu poligonu). W oknie styku (taran) działa tłumik bezwładności
// (`stabilizuj(…, mocne)`) zamiast pilota — jak u kukły.
// ROZKAZY (worker: `ai(nazwa, …)`, bez wyniku — `FizykaZdalna.wKrokach`): `wlacz(id, wl)`, `wszystkie(wl)` (okręty poza
// graczem), `kukly(wl)` (kukły resetu: teraz i po każdym resecie), `ustawienia({ celnosc, agresja })`, `strona(id, s)`.
// Okręt w biegu z AI: `dodajOkret(klucz, { …, strona, ai: true })` (`swiat/swiatOkretow.js`).
// MIGAWKA (`zbierzAi` / `zastosujAi`, pole `ai` pakietu kroku): na okręt strona, AI wł., tryb, id celu, odległość do celu,
// wystrzały okrętu od powstania (`ok.strzalyLicz`).
// DETERMINIZM: losowość mózgu z `prng` okrętu (ziarno z id), kolejność okrętów = kolejność id; ten sam przebieg dla tego
// samego ziarna (test `aiGry`).
import { DT, prng } from '../stale.js';
import { shipPowerOn } from '../../game/shipPower.js';
import { engineRunning } from '../../game/engineIgnition.js';
import { ticksAt120 } from '../../game/stepDecay.js';
import { AI_OKRETOW, AI_CELNOSC, AI_AGRESJA, AI_DOMYSLNE } from '../../data/aiOkretow.js';
import { nowyZamiar, krokPilota, wejscieLotu } from './pilot.js';
import { nowyMozg, decyzja, TRYB_AI, burtyModelu } from './mozg.js';
import { nowyRingAi } from './ring.js';
import { poziomOkretu } from '../poziom.js';
import { indeksStrony, stronaZIndeksu, poprawnaStrona, stronaModelu } from './strony.js';
import { ustawEskorte } from '../wezwania/eskorta.js';
import { sledzGracza } from '../wezwania/kolumna.js';

export { TRYB_AI };

/** Okręt bojowy strony wroga (piraci z działami albo baterią) — zasięg F1 i przełącznika kukieł. */
export function bojowyWrog(ok) { return ok.strona === 'piraci' && burtyModelu(ok.d).dzialGlownych > 0; }
export const POLA_AI = 7;    // migawka na okręt: strona, wł., tryb, id celu, odległość, wystrzały od powstania, praca napędu (`kodNapedu`)
/** Po tylu sekundach zwarcia dwóch kadłubów wezwany okręt znowu steruje. */
const ZWARCIE_ESKORTY = 1.2;

/** Rekord AI okrętu (włączony). */
export function nowyRekordAi(ok) {
  return { wl: true, zam: nowyZamiar(), wej: wejscieLotu(), lot: null, ring: nowyRingAi(), m: nowyMozg(prng(0xa11ce + (ok.id | 0) * 104729)), eskorta: null, wSzyku: false, wezwany: false, bok: 1, kolumna: null, zwarcie: 0, poziom: NaN };
}

export class AiSceny {
  /** K — stałe sceny: { STABILIZATOR, granicaZ, poziomuj } (bez importu `scena.js` — cykl modułów). */
  constructor(sc, K) {
    this.sc = sc; this.K = K;
    this.ust = { ...AI_DOMYSLNE };
    this.kuklyAi = false;          // kukły resetu z AI (przełącznik „Kukły przy starcie”)
    this.takt = ticksAt120(AI_OKRETOW.taktDecyzji120, DT);
    this.licz = { decyzje: 0, msDecyzji: 0, msPilota: 0, zAi: 0 };
  }

  /** Strona okrętu przy powstaniu: gracz — 'gracz', reszta — jawna albo z modelu. */
  nadajStrone(ok, s = null) {
    ok.strona = ok === this.sc.gracz ? 'gracz' : (poprawnaStrona(s) || stronaModelu(ok.d.klucz));
  }

  /** AI okrętu wł. / wył. (gracz — nigdy). */
  wlacz(ok, wl) {
    if (!ok || ok === this.sc.gracz) return false;
    if (wl) { if (!ok.ai) ok.ai = nowyRekordAi(ok); ok.ai.wl = true; }
    else if (ok.ai) {
      ok.ai.wl = false; ok.ai.zam.aktywny = false; ok.ai.m.tryb = TRYB_AI.WYL;
      const W = ok.walka; if (W) { W.ogien.fill(0); W.cel.tryb = 0; W.tylkoWZasiegu = false; }
    }
    return true;
  }

  /** Po resecie sceny: strony od nowa, znacznik kukieł resetu, kukły z AI wg przełącznika. */
  poResecie() {
    const sc = this.sc;
    for (const ok of sc.okrety) { ok.ai = null; this.nadajStrone(ok); }
    for (const ok of sc.kukly) ok.kuklaResetu = true;
    if (this.kuklyAi) for (const ok of sc.kukly) if (bojowyWrog(ok)) this.wlacz(ok, true);
  }

  rozkaz(nazwa, ...a) {
    const sc = this.sc, poId = (id) => sc.okrety.find((o) => o.id === id) || null;
    switch (nazwa) {
      case 'wlacz': return this.wlacz(poId(a[0]), !!a[1]);
      // F1: okręty BOJOWE strony wroga (frachtowiec i TN bez mózgu bojowego — decyzja sesji prowadzącej 12-14)
      case 'wszystkie': { for (const ok of sc.okrety) if (bojowyWrog(ok)) this.wlacz(ok, !!a[0]); return true; }
      // przełącznik „Kukły przy starcie”: TYLKO kukły resetu (`ok.kuklaResetu`), nie okręty dodane w biegu (F3, F6)
      case 'kukly': {
        this.kuklyAi = !!a[0];
        for (const ok of sc.okrety) if (ok.kuklaResetu && bojowyWrog(ok)) this.wlacz(ok, this.kuklyAi);
        return this.kuklyAi;
      }
      case 'ustawienia': {
        const o = a[0] || {};
        if (AI_CELNOSC[o.celnosc]) this.ust.celnosc = o.celnosc;
        if (AI_AGRESJA[o.agresja]) this.ust.agresja = o.agresja;
        return { ...this.ust };
      }
      case 'strona': { const ok = poId(a[0]); if (!ok || ok === sc.gracz || !poprawnaStrona(a[1])) return false; ok.strona = a[1]; return true; }
      // miejsce w szyku przy graczu { x, y } dla okrętu bez celu albo null — zostań (`wezwania/eskorta.js`)
      case 'eskorta': return ustawEskorte(poId(a[0]), a[1]);
      default: return null;
    }
  }

  /**
   * Krok AI (worker, przed krokiem silnika — w miejscu stabilizatorów kukieł): decyzje okrętów w takcie (faza z id),
   * pilot każdego okrętu z AI. Zwraca zbiór okrętów sterowanych pilotem w tym kroku przez `ok.ai.steruje`.
   */
  krok(krokSwiata) {
    const sc = this.sc, L = sc.okrety, T = this.takt, dtDec = T * DT;
    let tD = 0, tP = 0, n = 0;
    sledzGracza(sc);
    for (let i = 0; i < L.length; i++) {
      const ok = L[i], A = ok.ai;
      if (!A) continue;
      A.steruje = false;
      if (!A.wl || !shipPowerOn(ok) || !engineRunning(ok)) continue;
      n++;
      if ((krokSwiata + ok.id) % T === 0) {
        const a = performance.now();
        decyzja(sc, ok, A, dtDec, this.ust, this.K);
        tD += performance.now() - a; this.licz.decyzje++;
      }
      if (!ok.dzialajacy) continue;
      // taran (styk okręt ↔ okręt, nie trafienie pociskiem): tłumik bezwładności kukły zamiast pilota (opór okrętu)
      // Wezwany okręt po chwili zwarcia steruje dalej: dwa stykające się kadłuby same by się nie rozeszły i zostałyby w tyle na zawsze.
      const zwarcie = sc.trybStabilizatorow === 'mocne' && sc.czas - (ok.ostatniStykOkretu ?? -1e9) < this.K.STABILIZATOR.oknoMocnych;
      A.zwarcie = zwarcie ? A.zwarcie + DT : 0; if (zwarcie && !(A.wezwany && A.zwarcie > ZWARCIE_ESKORTY)) continue;
      const a = performance.now();
      krokPilota(ok, A, DT, this.K, poziomOkretu(sc, ok, A), sc.wnetrznosci);
      A.steruje = true;
      tP += performance.now() - a;
    }
    this.licz.msDecyzji = tD; this.licz.msPilota = tP; this.licz.zAi = n;
  }
}

/** Praca silników głównych dla obrazu (gondole): ciąg w setnych, + 128 dopalacz, + 256 hamulec. */
const kodNapedu = (s) => Math.round(100 * Math.min(1, Math.max(0, s.ciagGlowny * s.ciag))) + (s.dopalacz ? 128 : 0) + (s.hamulec ? 256 : 0);
/** Worker: stan AI okrętów → pakiet kroku (Float64Array, `POLA_AI` na okręt w kolejności `sc.okrety`). */
export function zbierzAi(sc) {
  const L = sc.okrety, out = new Float64Array(L.length * POLA_AI);
  for (let i = 0; i < L.length; i++) {
    const ok = L[i], A = ok.ai, o = i * POLA_AI;
    out[o] = indeksStrony(ok.strona);
    out[o + 1] = A && A.wl ? 1 : 0;
    out[o + 2] = A ? (A.wl ? A.m.tryb : TRYB_AI.WYL) : TRYB_AI.WYL;
    out[o + 3] = A && A.wl ? A.m.celId : -1;
    out[o + 4] = A && A.wl ? A.m.odl : 0;
    out[o + 5] = ok.strzalyLicz;
    out[o + 6] = A && A.wl && A.lot && !ok.zniszczony ? kodNapedu(A.lot) : 0;
  }
  return out;
}

/** Strona: pakiet AI → lustro (`ok.strona`, `ok.aiStan` { wl, tryb, cel, odl } — obiekt trwały). */
export function zastosujAi(sc, k) {
  if (!k) return;
  const L = sc.okrety, n = Math.min(L.length, k.length / POLA_AI);
  for (let i = 0; i < n; i++) {
    const ok = L[i], o = i * POLA_AI;
    ok.strona = stronaZIndeksu(k[o]);
    const s = ok.aiStan || (ok.aiStan = { wl: false, tryb: 0, cel: -1, odl: 0, naped: { gaz: 0, dopalacz: false, hamulec: false } });
    s.wl = k[o + 1] === 1; s.tryb = k[o + 2]; s.cel = k[o + 3]; s.odl = k[o + 4];
    ok.strzalyLicz = k[o + 5];
    const n = k[o + 6];
    s.naped.gaz = (n & 127) / 100; s.naped.dopalacz = (n & 128) !== 0; s.naped.hamulec = (n & 256) !== 0;
  }
}
