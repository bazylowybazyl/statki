// UKŁAD CIĄGÓW — które moduły ekranów stoją przy oku i gdzie (moduł czysty). Wejście: orbita ringu, plan rozwinięcia miasta,
// montaż (zniszczone przęsło nie ma ekranu) i dane src/data/propagandaCiagi.js. Wyjście: listy instancji na rodzaj nośnika.
//
// Rekord (8 liczb): x, y, z względem początku sektora oka, kąt; r — współrzędna czytania środka modułu względem początku sektora [m],
// znak — +1 gdy czytanie idzie z rosnącym s (strona kosmosu), −1 od strony miasta, numer treści, ziarno modułu.
import { CIAGI, PORT_R01, PROPORCE_WIEZ, RODZAJE_CIAGU, TRESCI_CIAGOW } from '../../data/propagandaCiagi.js';
import { alejaKorony21, krawedzTarasu21, wPorcie21, PLAN_TN, typWiezy21 } from '../ringStocznia/dzielnice21.js';
import { najblizszaBrama21, lukBramy21, poleBramy21, bramaWPrzerwie21 } from '../ringStocznia/bramy21.js';
import { wPrzerwie21 } from '../tor21/przerwa21.js';

const PI = Math.PI, REKORD = 8, PALACE = ['Helios', 'Forum', 'Selene'], NA_PORCIE = new Set(['port', 'zlacze', 'portal', 'sklepienie']);
export const NUMERY_TRESCI = Object.freeze(Object.fromEntries(Object.keys(TRESCI_CIAGOW).map((k, i) => [k, i])));

/** Czy przęsło `i` należy do ciągu przerywanego `grupa` = [co ile, ile]; numer liczony od R01 w kierunku lotu, wspólny dla całego obwodu. */
export const wGrupie = (o, i, [co, ile]) => (i - o.liczba * Math.floor(i / o.liczba)) % co < ile;

export class UkladCiagow {
  /** `domy` — działki planu miasta (daneDzielnic21), 8 liczb na działkę; bez nich pałace nie dostają ekranów. `kolej` — [[od, do]…] odcinki kanału przed miejscami szybkiej kolei [m]. */
  constructor({ orbita, plan, montaz = null, domy = null, ciagi = CIAGI, kolej = [] }) {
    Object.assign(this, { o: orbita, u: plan, montaz, ciagi, kolej }); this.listy = {}; this.sektor = NaN; this.rewizja = -1;
    this.palace = []; this.wieze = [];
    if (domy) for (let j = 0; j < domy.length; j += 8) { const typ = domy[j + 3], q = { j: j / 8, s: domy[j], t: domy[j + 1], kat: domy[j + 2], typ }; if (typ >= 270 && typ < 273) this.palace.push({ ...q, typ: typ - 270 }); else if (typ >= 256 && typ < 262 && q.t < PLAN_TN.zalom - 300) this.wieze.push(q); }
    for (const n of Object.keys(RODZAJE_CIAGU)) this.listy[n] = { dane: new Float32Array(REKORD * 64), od: new Float32Array(64), n: 0 };
    this._d = {}; this._aleja = { dach: {}, n: 0 };
  }
  _dodaj(rodzaj, s, bok, z, obrot, odl, znak, tresc) {
    const L = this.listy[rodzaj]; if (L.n * REKORD >= L.dane.length) { const d = new Float32Array(L.dane.length * 2), q = new Float32Array(L.od.length * 2); d.set(L.dane); q.set(L.od); L.dane = d; L.od = q; }
    const o = this.o, a = o.kat - s / o.r, r = o.r + bok, k = L.n * REKORD, d = L.dane, od = s - this.s0;
    d[k] = r * Math.cos(a) - this.x0; d[k + 1] = r * Math.sin(a) - this.y0; d[k + 2] = z; d[k + 3] = a - PI / 2 + obrot; d[k + 4] = znak * od; d[k + 5] = znak; d[k + 6] = tresc; d[k + 7] = ((Math.imul(Math.round(s / 90), 0x9e3779b1) >>> 8) & 1023) / 1024;
    L.od[L.n++] = odl;
  }
  /** Czy odcinek ringu przy `s` jest wolny od rzeczy z listy `pomin`. Przedziały jak w przesla21.js (własne okładziny portów i hali). */
  wolne(s, pomin) {
    const o = this.o, l = s - o.obwod * Math.round(s / o.obwod);
    if (wPrzerwie21(o, s, o.krok / 4 - 1)) return false;   // moduł (pół przęsła) przecięty krawędzią miasta znika cały
    if (pomin.includes('porty') && ((l > PORT_R01.od - PORT_R01.styk && l < PORT_R01.do + PORT_R01.styk) || Math.abs(l - o.hala) < 8980)) return false;
    if (pomin.includes('przeladunek') && Math.abs(l - o.przeladunek) < 1430) return false;
    if (pomin.includes('bramy')) { const i = Math.floor(l / o.krok); if (poleBramy21(o, i) !== 0) return false; }
    return true;
  }
  /** Listy dla oka w miejscu `sOka` [m wzdłuż ringu]. Zwraca true, gdy się zmieniły (nowy sektor albo zniszczone przęsło). */
  ustaw(sOka) {
    const o = this.o, sektor = Math.round(sOka / o.krok), rew = this.montaz?.rewizja ?? 0; if (sektor === this.sektor && rew === this.rewizja) return false;
    this.sektor = sektor; this.rewizja = rew; this.s0 = sektor * o.krok; const a0 = o.kat - this.s0 / o.r; this.x0 = o.r * Math.cos(a0); this.y0 = o.r * Math.sin(a0);
    for (const k in this.listy) this.listy[k].n = 0;
    for (const c of this.ciagi) if (c.miejsce === 'nawis') this._nawis(c); else if (c.miejsce === 'palac') this._palace(c); else if (c.miejsce === 'wieza') this._wieze(c); else if (c.miejsce === 'brama') this._bramy(c); else if (NA_PORCIE.has(c.miejsce)) this._port(c); else this._kanal(c);
    return true;
  }
  _kanal(c) {
    // od najbliższych oka: bliższe pierwsze zapisują głębię
    const { o, montaz } = this, znak = c.strona, obrot = znak > 0 ? PI : 0, pol = c.miejsce === 'pylon', nr = NUMERY_TRESCI[c.tresc], nrB = c.przyBramie ? NUMERY_TRESCI[c.przyBramie] : -1, nrP = c.przerwa ? NUMERY_TRESCI[c.przerwa] : nr, nrK = c.przyKolei && this.kolej.length ? NUMERY_TRESCI[c.przyKolei] : -1;
    for (let q = 0; q <= 2 * c.zasieg; q++) {
      const j = q & 1 ? -((q + 1) >> 1) : q >> 1, i = this.sektor + j;
      if (c.grupa && !wGrupie(o, i, c.grupa)) continue;
      for (let b = 0; b < 2; b++) {
        const s = (i + (pol ? .25 + .5 * b : .5 * b)) * o.krok; if (c.od !== null && (s < c.od || s > c.do)) continue; if (!this.wolne(s, c.pomin)) continue;
        // pylon trzyma ekran: numer żebra z montażu przęseł (przesla21.js: podstawa + zebra + strona)
        if (montaz && !this._zebro(s, znak)) continue;
        this._dodaj(c.rodzaj, s, 0, 0, obrot, Math.abs(j), znak, nrK >= 0 ? this._przyKolei(s, nr, nrK, nrP) : nrB < 0 ? nr : this._tresc(s, nr, nrB, nrP));
      }
    }
  }
  _zebro(s, znak) { const { o, montaz } = this, i = Math.floor(s / o.krok), b = s / o.krok - i < .5 ? -1 : 1; return montaz.obecny(montaz.adres(i, 0) + (montaz.pola.zebra ?? 0) + b + 1 + (znak < 0 ? 1 : 0)); }
  /** Naprzeciw bramy (±2,5 przęsła) własna treść, a moduł na granicy zostaje bez liter — hasło nie urywa się w pół słowa. */
  _tresc(s, nr, nrB, nrP) { const { o } = this, brama = najblizszaBrama21(o, s), od = Math.abs(lukBramy21(o, brama) - s) / o.krok; return bramaWPrzerwie21(o, brama) ? nr : od < 2.5 ? nrB : od < 3 ? nrP : nr; }
  /** Głowice przed miejscem szybkiej kolei; moduł na brzegu odcinka zostaje bez liter. */
  _przyKolei(s, nr, nrK, nrP) { const { o } = this, l = s - o.obwod * Math.round(s / o.obwod), pol = o.krok / 4; for (const [od, dok] of this.kolej) if (l > od - 2 * pol && l < dok + 2 * pol) return l > od && l < dok ? nrK : nrP; return nr; }
  _nawis(c) {
    // moduły korony stoją tam, gdzie elementy bulwaru na dachu (alejaKorony21): środek w osi wysokiej dzielnicy, krok 945,54 m na krawędzi
    const { o, u } = this, nr = NUMERY_TRESCI[c.tresc], z0 = Math.round(this.s0 / u.zespol);
    for (let m = z0 - 1; m <= z0 + 1; m++) {
      const sc = m * u.zespol, al = alejaKorony21(u, o, sc, this._aleja); if (!al.n) continue;
      for (let i = -al.n; i < al.n; i++) {
        const s = sc + (i + .5) * al.krok, odl = Math.abs(s - this.s0) / o.krok; if (odl > c.zasieg || wPrzerwie21(o, s, al.krok / 2)) continue;
        const d = krawedzTarasu21(u, s, this._d); this._dodaj(c.rodzaj, s, d.przod, d.dach, 0, odl, -1, nr);
      }
    }
  }
  /** Miejsca elementów bulwaru na krawędzi nawisu blisko `s0` (podgląd i testy): { i, s, przod, dach }. */
  _nawisy(s0) { const { o, u } = this, sc = Math.round(s0 / u.zespol) * u.zespol, al = alejaKorony21(u, o, sc, { dach: {}, n: 0 }), w = []; for (let i = -al.n; i < al.n; i++) { const s = sc + (i + .5) * al.krok, d = krawedzTarasu21(u, s, {}); w.push({ i, s, przod: d.przod, dach: d.dach }); } return w; }
  _palace(c) {
    const { o, u, montaz } = this, k0 = Math.round(this.s0 / u.okres), zas = c.zasieg * o.krok;
    for (let k = k0 - 2; k <= k0 + 2; k++) for (const p of this.palace) {
      const s = k * u.okres + p.s * u.skala; if (Math.abs(s - this.s0) > zas || wPorcie21(o, s, p.t, 905) || (montaz && !montaz.obecny(montaz.dzialka(k, p.j)))) continue;
      this._dodaj(PALACE[p.typ], s, PLAN_TN.brzeg - p.t, PLAN_TN.poziom - 1, 0, Math.abs(s - this.s0) / o.krok, -1, NUMERY_TRESCI[c.tresc[p.typ]]);
    }
  }
  _bramy(c) {
    const { o, montaz } = this, nr = NUMERY_TRESCI[c.tresc], n0 = najblizszaBrama21(o, this.s0);
    for (let n = n0 - 5; n <= n0 + 5; n++) { const s = lukBramy21(o, n), odl = Math.abs(s - this.s0) / o.krok; if (odl > c.zasieg || bramaWPrzerwie21(o, n) || (montaz && !montaz.obecny(montaz.adres(Math.floor(s / o.krok), montaz.pola.zaklad)))) continue; this._dodaj(c.rodzaj, s, 0, 0, 0, odl, 1, nr); }
  }
  /** Port R01: głowice ścian kanału, dwa lica portalu dworca i przęsła sklepienia tunelu. Bliższe oka idą pierwsze. */
  _port(c) {
    const { o } = this, P = PORT_R01, nr = NUMERY_TRESCI[c.tresc], s1 = o.obwod * Math.round(this.s0 / o.obwod), m = this._m ??= []; m.length = 0;
    if (c.miejsce === 'port') { for (let i = P.glowice[0]; i <= P.glowice[1]; i++) if (!c.grupa || i - c.grupa[0] * Math.floor(i / c.grupa[0]) < c.grupa[1]) m.push([i * P.krok, c.strona > 0 ? PI : 0, c.strona]); }
    else if (c.miejsce === 'zlacze') for (const s of P.zlacza) m.push([s, c.strona > 0 ? PI : 0, c.strona]);
    else if (c.miejsce === 'portal') m.push([P.tunel.od, 0, 1], [P.tunel.do, PI, -1]);
    else for (let i = 0; i < P.tunel.ile; i++) for (const znak of [-1, 1]) m.push([P.tunel.pierwsze + i * P.tunel.krok, znak > 0 ? PI : 0, znak]);
    for (const q of m) { q[0] += s1; q[3] = Math.abs(q[0] - this.s0) / o.krok; } m.sort((a, b) => a[3] - b[3]);
    for (const [s, obrot, znak, odl] of m) if (odl <= c.zasieg) this._dodaj(c.rodzaj, s, 0, 0, obrot, odl, znak, nr);
  }
  _wieze(c) {
    // chorągiew na elewacji najbardziej zwróconej ku kanałowi; które wieże ją mają, wynika z numeru działki
    const { o, u, montaz } = this, nr = NUMERY_TRESCI[c.tresc], k0 = Math.round(this.s0 / u.okres), zas = c.zasieg * o.krok;
    for (let k = k0 - 1; k <= k0 + 1; k++) for (const p of this.wieze) {
      const s = k * u.okres + p.s * u.skala; if (Math.abs(s - this.s0) > zas || (Math.imul(p.j + 7 * k, 0x9e3779b1) >>> 0) / 4294967296 > c.udzial || wPorcie21(o, s, p.t, 125) || (montaz && !montaz.obecny(montaz.dzialka(k, p.j)))) continue;
      const M = PROPORCE_WIEZ[typWiezy21(u, k, p.s, p.t, p.typ) - 256]; if (!M) continue; let naj = .35, m = null;
      for (const q of M.m) { const z = Math.cos(q[0] * PI / 180 - p.kat); if (z > naj) { naj = z; m = q; } } if (!m) continue;
      const ob = m[0] * PI / 180 - p.kat, cs = Math.cos(ob), sn = Math.sin(ob);                       // układ elewacji: X wzdłuż ściany, Y od ściany
      this._dodaj(M.D ? 'ProporzecD' : 'Proporzec', s + m[1] * cs - m[3] * sn, PLAN_TN.brzeg - p.t + m[1] * sn + m[3] * cs, PLAN_TN.poziom - 2 + m[2], ob, Math.abs(s - this.s0) / o.krok, 1, nr);
    }
  }
}
export { REKORD };
