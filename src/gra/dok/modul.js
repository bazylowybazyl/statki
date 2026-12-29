// NOWA GRA — MODUŁ DOKU OKRĘTU (reguła `dok-okretu`). KLEJ STRONY: stanowiska z planu portu R01 → rdzeń (rozkaz `dok`, `src/okrety-szkielet/dok/`) →
// obraz `src/3d/dok/` → panel, kamera i zapis wyposażenia. Stan pracy to zawsze migawka `fiz.dokStan`, nic nie liczy się tu drugi raz. Na liście
// `MODULY_GRY` stoi po stoczni, bo bierze z niej port i światło, a przed rozmyciem ruchu.
import { DT } from '../../okrety-szkielet/stale.js';
import { LOT_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { wiezeModelu, wiezeNaOkrecie } from '../../okrety-szkielet/walka/gniazda.js';
import { RODZAJ_ZD, ZD_DOKU } from '../../okrety-szkielet/dok/naprawa.js';
import { gniazdaStoczni, miesciSie, stanowiskaR01, wFizyce, wymiary } from '../../okrety-szkielet/dok/stanowiska.js';
import { punktOrbity21 } from '../../game/ringStocznia/orbita21.js';
import { STOCZNIA_W } from '../../game/ringSzeroki/stocznia.js';
import { START_DOKU } from '../ringSzeroki/start.js';
import { przelaczTryb } from '../kamera.js';
import { grupyBroni, mocBroni, nosnik, spisUzbrojenia } from '../../okrety-szkielet/dok/uzbrojenie.js';
import { ekran } from '../interfejs/ekran.js';
import { modulStoczni } from '../stocznia/modul.js';
import { nazwaBroni, sklad } from '../uzbrojenie/plan.js';
import { CZESCI_DOKU, opisDoku } from './opisDoku.js';
import { utworzPanelDoku } from './panelDoku.js';
import { utworzDzwiekDoku } from './dzwiekDoku.js';
import { jasnoscKadluba, przygaszenie } from './jasnosc.js';
import { PRZELACZNIK_DOKU, PRZELACZNIK_PALIWA, PRZELACZNIK_PROBY_DOKU, czytajWyposazenie, kadrDoku, kadrOdRazu, krokKadruDoku, startProby, utworzKadrDoku, zapiszWyposazenie } from './stanDoku.js';

const OPIS_MS = 100, PALIWO_MS = 8000;
const komunikaty = Object.freeze({ osiada: 'DOK: UCHWYTY ZAMYKAJĄ SIĘ', odpina: 'DOK: ODLOT' });

export const modulDoku = {
  nazwa: 'dok', ctx: null, obraz: null, panel: null,

  async start(ctx) {
    this.ctx = ctx; this.obraz = this.gniazdo = this.panel = null; ctx.dok = null; this.zd = []; this.faza = null; this.opisT = this.paliwoT = -1e9; this.stan = null; this.zoom = null;
    this.q = { otwarta: 'naprawa', okret: ctx.fiz.gracz?.d.nazwa ?? '' }; this.montaz = null;
    const R = ctx.przelaczniki, uklad = modulStoczni.uklad, port = uklad?.punkty?.porty?.find((p) => p.id === 'R01'), grupa = modulStoczni.obraz?.grupa;
    if (!R || !port || !grupa || R.dodaj(PRZELACZNIK_DOKU) !== 'wlaczony') return;
    // Stanowiska: oba doki R01, a przy ringu z lądem także gniazdo gracza w stoczni wojskowej (`STOCZNIA_W.pirs`).
    const o = uklad.droga?.orbita, S = uklad.srodekRingu; this.port = port; this.miejsca = [...stanowiskaR01(port), ...(o?.ladRingu ? gniazdaStoczni(STOCZNIA_W.pirs, (x, b) => punktOrbity21(S, o, STOCZNIA_W.s + x, b)) : [])]; this.magazyn = null; try { this.magazyn = window.localStorage; } catch { this.magazyn = null; }
    // wyposażenie z poprzedniej gry, w rdzeniu i w lustrze tak samo
    const klucz = this.klucz = ctx.fiz.gracz?.d.klucz, W = czytajWyposazenie(this.magazyn, klucz), proba = R.dodaj(PRZELACZNIK_PROBY_DOKU) === 'uszkodzony';
    this.paliwo = W.paliwo ?? 1;
    if (Object.keys(W.bron).length) { ctx.F.zdalna.rozkaz('wyposazenie', W.bron); ctx.fiz.ustawWyposazenie(W.bron); }
    const zasada = (v) => this.rozkaz('paliwo', { zuzycie: v }); this.rozkaz('paliwo', { ile: proba ? .35 : this.paliwo, zuzycie: R.dodaj({ ...PRZELACZNIK_PALIWA, przyZmianie: zasada }) });
    await this.rozkaz('miejsca', wFizyce(this.miejsca, ctx.u));
    // kamera: ten sam rig co w ringu, prowadzi go `kadrRingu.js`
    this.kadr = uklad.kadrDoku = utworzKadrDoku(); if (ctx.kam.ring) ctx.kam.ring.obsluga = this.kadr;
    // Miejsce startu „dok startowy” (F2): stocznia ringu postawiła już okręt w gnieździe, tu łapią go uchwyty. F9 i zmiana w F2 wracają tędy (`startLotu`).
    ctx.dok = { naStart: () => this.naStart() }; if (this.miejsca.length > 2 && R.ma?.('podejscieC') && R.wartosc('podejscieC') === START_DOKU && !proba) await this.naStart();

    const [{ DokObraz, portGniazda }, { SWIATLO_KADLUBA: Sw }, { UKLAD_GNIAZDA }] = await Promise.all([import('../../3d/dok/dok3D.js'), import('../../3d/okretySzkielet/swiatloKadluba.js'), import('../../3d/dok/ruchDoku.js')]), slonceR = modulStoczni.obraz.U.slonce.value;
    try { this.obraz = await new DokObraz({ port, okrety: ctx.okr3d, model: modulStoczni.dok?.model ?? null, slonce: slonceR }).wczytaj(); } catch (e) { ctx.zglos?.('dok okrętu: ' + (e?.stack || e)); this.obraz = null; }
    if (this.miejsca[2]) try { this.gniazdo = await new DokObraz({ port: portGniazda(this.miejsca[2]), okrety: ctx.okr3d, model: null, slonce: slonceR, uklad: UKLAD_GNIAZDA }).wczytaj(); } catch (e) { ctx.zglos?.('gniazdo stoczni: ' + (e?.stack || e)); this.gniazdo = null; }
    // Surowe barwy GLB są zwalniane po rozgrzewce. Zostaje jeden mnożnik na model.
    const jasnosc = new Map(Object.keys(ctx.fiz.modele).map(k => [k, przygaszenie(jasnoscKadluba(ctx.fiz.dane(k)))]));
    this.przygas = jasnosc.get(klucz) ?? 1; for (const O of [this.obraz, this.gniazdo]) if (O) O.mocLukow = this.przygas;
    this.kadlub = { U: Sw, od: Sw.swiatlaOd.value, prog: Sw.swiatlaProg.value, wl: false };
    const I = ctx.okr3d.iskry.pula; this.iskra = (X, Y, Z, vx, vy, vz, zycie, rozm, temp) => { const P = ctx.okr3d.poczIskier; I.dodaj(X - ctx.u.X - P[0], Y - ctx.u.Y - P[1], Z - P[2], vx, vy, vz, ctx.fiz.czas, zycie, (this.nrIskry = (this.nrIskry * 16807 + 1) % 65521) / 65521, rozm, temp); }; this.nrIskry = 1;
    if (typeof document !== 'undefined') this.panel = utworzPanelDoku(document, (a, w) => this.akcjaPanelu(a, w));
    this.dzwiek = typeof window !== 'undefined' ? utworzDzwiekDoku(ctx, window) : null;
    ctx.wyposazenie = { zapisz: () => this.zapisz(), czytaj: k => czytajWyposazenie(this.magazyn, k) };
    ctx.F.naZmianeOkretow.push(co => {
      if (co !== 'gracz') return;
      const g = ctx.fiz.gracz;
      this.klucz = g.d.klucz;
      this.q.okret = g.d.nazwa;
      this.paliwo = g.paliwo.ile / g.paliwo.maks;
      this.przygas = jasnosc.get(this.klucz) ?? 1;
      for (const O of [this.obraz, this.gniazdo]) if (O) O.mocLukow = this.przygas;
    });
    this.proba = proba;
    if (proba) this.naProbe(ctx);
  },
  /** Szybka próba: okręt przed bramą. Szkody dostaje dopiero po odsłonięciu gry, bo start odświeża okręty. */
  async naProbe(ctx) { const p = startProby(this.miejsca[0]); this.kameraNa(ctx, p.x, p.y); await ctx.F.ustawGracza(p.x - ctx.u.X, p.y - ctx.u.Y, p.z, p.kurs); const o = ctx.okr3d.obrazGracza(); if (o) { o.zapisz(); o.zapisz(); } },
  /** Gra zaczyna się w gnieździe stoczni, w uchwytach. Okręt za duży na gniazdo zostaje tam, gdzie postawił go start (`redaStoczni`). → wynik rozkazu albo null. */
  async naStart() {
    const { ctx } = this, m = this.miejsca[2], ob = ctx.fiz.gracz?.d.obrys; if (!m || !ob || !miesciSie(ob, m)) return null; const k = ctx.kam, w = wymiary(m), dl = ob.x1 - ob.x0;
    przelaczTryb(k, 'zablokowana'); k.powrotT = -1; this.zoom = { bylo: k.zoomCel, dok: k.viewH / (kadrDoku(dl, w) / .71) }; k.zoom = k.zoomCel = this.zoom.dok; this.faza = 'stoi'; this.kameraNa(ctx, m.x + w.postoj * Math.cos(m.kat), m.y + w.postoj * Math.sin(m.kat));
    kadrOdRazu(this.kadr, { faza: 'stoi', strona: -1 }, m.kat, dl, w); const wynik = await this.rozkaz('start', m.id); if (wynik?.ok) { const o = ctx.okr3d.obrazGracza(); if (o) { o.zapisz(); o.zapisz(); } } else { this.faza = null; ctx.komunikatWalki?.(`DOK: ${String(wynik?.powod ?? 'brak odpowiedzi').toUpperCase()}`, 'poza'); } return wynik;
  },
  /** Okręt przeskakuje w punkt sceny: kamera ringu czeka na niego tam, a nie w dawnym miejscu startu, inaczej nie prowadzi, dopóki gracz nie wciśnie Alt. */
  kameraNa(ctx, x, y) { const r = ctx.kam?.ring; if (r) { r.podglad = false; r.start = { x, y }; } },
  rozkaz(nazwa, dane) { return this.ctx.F.zdalna.rozkaz('dok', nazwa, dane); },
  /** Odmowę rdzenia pokazuje napis przy celowniku. */
  polecenie(nazwa, dane) { return this.rozkaz(nazwa, dane).then((w) => { if (w && !w.ok) this.ctx.komunikatWalki?.(`DOK: ${String(w.powod).toUpperCase()}`, 'poza'); return w; }); },

  akcja(id) {
    const st = this.ctx?.fiz.dokStan; if (!this.port || !st || !(st.blisko || st.faza)) return false;
    if (ekran() && id.startsWith('dok.')) return true;      // spod zbrojowni i mapy okręt nie odlatuje
    if (id === 'dok.dok') { this.akcjaPanelu('dok.dok'); return true; }
    if (id === 'dok.czesc' && st.faza === 'stoi') { this.q.otwarta = CZESCI_DOKU[(CZESCI_DOKU.indexOf(this.q.otwarta) + 1) % CZESCI_DOKU.length]; this.opisT = -1e9; return true; }
    return false;
  },
  akcjaPanelu(a, w) {
    const q = this.q; this.opisT = -1e9;
    if (a === 'czesc') q.otwarta = q.otwarta === w ? null : w;
    else if (a === 'zbrojownia') this.ctx.zbrojownia?.otworz();
    else {
      if (a === 'bron.stop') this.ctx.zbrojownia?.kolejka.przerwij();
      return this.polecenie(...({ 'dok.dok': ['dok'], 'naprawa.wszystko': ['napraw', 'wszystko'], 'naprawa.uklady': ['napraw', 'uklady'], 'naprawa.stop': ['stopNaprawy'], 'bron.stop': ['stopBroni'], 'paliwo.pelne': ['tankuj'], 'paliwo.stop': ['stopPaliwa'] }[a] ?? [a]));
    }
    return null;
  },

  // ------------------------------------------------------------------------------------------- treść panelu
  /** Grupy broni z lustra; liczą się od nowa tylko po zmianie broni albo stanu wież. */
  grupy() {
    const g = this.ctx.fiz.gracz, W = g?.walka; if (g !== this._okretGrup) { this._okretGrup = g; this._kluczGrup = null; }
    // licznik zmian stanu w lustrze nie rośnie, więc o zniszczonych gniazdach mówią same gniazda
    let zywe = 0; if (W) for (let i = 0; i < W.def.length; i++) zywe = (zywe * 33 + (g.stan.stan[W.def[i].o] === 0 ? 1 : 2)) >>> 0;
    const k = `${W?.wersjaBroni ?? 0}/${zywe}`;
    if (k !== this._kluczGrup) { this._kluczGrup = k; const lot = (B) => this.ctx.fiz.walka.lot(B); this._grupy = g ? grupyBroni(g, lot) : []; this._moc = g ? Math.round(mocBroni(g)) : 0; }
    return this._grupy;
  },
  dane() {
    const st = this.ctx.fiz.dokStan; if (!st) return null;
    const G = this.grupy(), W = st.wymiana, g = this.ctx.fiz.gracz, Z = this.ctx.zbrojownia?.kolejka, pierwsze = W?.gniazda?.[0];
    // między dwiema wymianami kolejki migawka przez chwilę nie ma żadnej: panel trzyma wtedy stan poprzedniej
    if (W) this.montaz = { zostalo: W.zostalo, ile: W.ile, czas: W.czas, postep: W.postep, bron: nazwaBroni(W.bron), etap: pierwsze?.[1] ?? -1, nosnik: pierwsze ? nosnik(wiezeModelu(g.d)[pierwsze[0]]) : null, przyplywa: W.barka.jest < 1 && !W.odplywa, odplywa: W.odplywa, trzyma: W.gniazda.some((q) => q[1] > 0) }; else if (!Z?.trwa) this.montaz = null;
    return { ...st, uzbrojenie: { bezBroni: !!st.bezBroni, moc: this._moc, reaktor: Math.round(g?.walka?.zasoby?.mocMaks ?? 0), grupy: G.map((q) => ({ nazwa: q.nazwa, zniszczone: q.zniszczone, bron: sklad(q.gniazda.map((i) => wiezeNaOkrecie(g)[i].bron)) })), trwa: this.montaz, kolejka: Z?.opis(W?.postep) ?? null, odmowa: Z?.odmowa ?? '' } };
  },

  // ------------------------------------------------------------------------------------------- klatka
  poKrokuFizyki(ctx) {
    if (!this.port) return;
    if (this.proba && ctx.S.odsloniete) { this.proba = false; this.rozkaz('uszkodz'); }
    const st = ctx.fiz.dokStan;
    if (st === this.stan) return;
    this.stan = st;
    const Z = st?.praca?.zd; if (Z) { for (const v of Z) this.zd.push(v); for (let i = 0; i < Z.length; i += ZD_DOKU) if (Z[i] === RODZAJ_ZD.SIADA || Z[i] === RODZAJ_ZD.START) this.dzwiek?.plyta(Z[i] === RODZAJ_ZD.SIADA ? 'siada' : 'wylot', ctx.fiz.czas); }
    this.brzmienia(st);
    if (st?.wymiana?.zmiany?.some(([, id]) => id !== null)) this.zapisz();
    const f = st?.faza ?? null, bylo = this.faza;
    if (f !== bylo) {
      this.faza = f; if (komunikaty[f]) ctx.komunikatWalki?.(komunikaty[f], '');
      const k = ctx.kam, ob = ctx.fiz.gracz?.d.obrys, dl = ob ? ob.x1 - ob.x0 : 1700, wm = this.miejsca.find((q) => q.id === st?.id)?.w ?? null;
      // Kadr na miarę okrętu, tylko gdy gracz sam niczego nie ustawia; po odlocie wraca jego dawne oddalenie.
      if (f === 'osiada' && k.tryb === 'zablokowana') { this.zoom = { bylo: k.zoomCel, dok: k.viewH / (kadrDoku(dl, wm) / .71) }; k.zoomCel = this.zoom.dok; }
      if (!f && this.zoom) { if (k.zoomCel === this.zoom.dok) k.zoomCel = this.zoom.bylo; this.zoom = null; }
      if (f === 'odpina' || !f) this.zapisz();
    }
    // po naprawie szkielet chowa się z powrotem pod poszyciem, a ludzie wracają na pokłady
    const praca = !!st?.naprawa?.trwa; if (this.naprawial && !praca) { const o = ctx.okr3d.obrazGracza(); if (o) for (const B of o.bryly.values()) B.resetWidocznosci(); if (ctx.fiz.gracz) ctx.fiz.gracz.brylyBrudne = true; }
    this.naprawial = praca;
  },
  /** Pojedyncze dźwięki ze zmian stanu: zaciski, złączki, upust przewodów. */
  brzmienia(st) {
    const D = this.dzwiek, b = this.bylo ??= { uchwyt: 0, wlew: 0 }; if (!D) return; if (st?.blisko || st?.faza) D.przygotuj();
    const u = st?.uchwyt ?? 0, w = st?.paliwo?.podpiete ?? 0;
    if (u > .84 && b.uchwyt <= .84) D.strzal('zacisk'); if (u < .98 && b.uchwyt >= .98) D.strzal('pusc');
    if (w >= 1 && b.wlew < 1) D.strzal('zlacze'); if (w < 1 && b.wlew >= 1) D.strzal('syk');
    b.uchwyt = u; b.wlew = w;
  },
  /** Środek wymiany broni w ramie okrętu: między gniazdem a barką, z zapasem na hak i nadburcie. */
  miejscePracy(st, g) {
    const W = st?.wymiana, K = W?.barka; if (!K || W.odplywa) return null;
    const P = this._praca ??= { x: 0, y: 0, r: 0 }, F = wiezeModelu(g.d), L = W.gniazda; let y = 0, x = K.x; for (const q of L) y += F[q[0]].p[1] / L.length; if (L.length === 1) x = (x + F[L[0][0]].p[0]) / 2;
    P.x = x; P.y = (y + K.y) / 2; P.r = Math.abs(K.y - y) + 96 * K.R.skala + 330; return P;
  },
  poKamerze(ctx, t) {
    if (!this.port) return;
    const st = ctx.fiz.dokStan, g = ctx.fiz.gracz, D = st ? this.miejsca.findIndex((m) => m.id === st.id) : 0;
    if (st?.faza && ctx.kam.ring?.start && !ctx.kam.ring.start.czeka) ctx.kam.ring.start = null;      // dok ma okręt, więc kadr należy do niego
    this.kadr.praca = this.miejscePracy(st, g);
    const M_ = this.miejsca[Math.max(0, D)]; krokKadruDoku(this.kadr, st, M_.kat, g ? g.d.obrys.x1 - g.d.obrys.x0 : 1700, t.dtK, M_.w ?? null);
    if (modulStoczni.dok) { const M = modulStoczni.dok, cel = D < 2 && (st?.faza === 'osiada' || st?.faza === 'stoi') ? Math.max(.7, 1.75 * this.przygas) : 1; M.mnoznik = (M.mnoznik ?? 1) + (cel - (M.mnoznik ?? 1)) * (1 - Math.exp(-t.dtK * 1.1)); }
    const O = D > 1 && this.gniazdo || this.obraz; if (!O) { this.zd.length = 0; return; }
    const cofnij = (1 - t.alpha) * DT, czas = ctx.fiz.czas - cofnij, S = g?.stan;
    this._poza ??= (o, p) => { const s = ctx.fiz.gracz.stan, L = s.lot, b = o * LOT_FLOAT, K = s.kotwica, dt = this._czas - s.tBazy - L[b + 3]; this._aktywny.wPorcie(ctx.u.X + L[b] + K[0] + L[b + 4] * dt, ctx.u.Y + L[b + 1] + K[1] + L[b + 5] * dt, L[b + 2] + K[2] + L[b + 6] * dt, p); };
    this._czas = czas; this._aktywny = O;
    O.klatka({ dt: t.dtGry, czas, oko: t.cam.position, st, D: D > 1 ? D - 2 : Math.max(0, D), okret: g, cofnij, poza: this._poza, rozmiar: (o) => S.M.rozmiar[o], zd: this.zd.length ? this.zd : null, iskry: this.iskra });
    // drugi port stoi: chowa się z daleka i składa sprzęt po odlocie
    const X2 = O === this.obraz ? this.gniazdo : this.obraz; X2?.klatka({ dt: t.dtGry, czas, oko: t.cam.position, st: null, D: 0, okret: g, cofnij, poza: this._poza, rozmiar: () => 0, zd: null, iskry: this.iskra });
    this.zd.length = 0;
    if (O === this.obraz) this.wieze(ctx, O);
    if (this.dzwiek && g) { const p = g.model.bodies[0].pos, q = t.cam.position, s = O.stat, X = this.praca ??= { serwo: 0, paliwo: 0, spaw: 0, drony: 0 }; X.serwo = Math.min(1, O.ruch.jedzie / 3); X.paliwo = st?.paliwo?.trwa && st.paliwo.podpiete >= 1 ? 1 : 0; X.spaw = Math.min(1, s.luki / 2); X.drony = Math.min(1, s.drony / 10); this.dzwiek.klatka(X, Math.hypot(ctx.u.X + p.x - q.x, ctx.u.Y + p.y - q.y, p.z - q.z)); }
    // Kadłub czyta siatkę świateł zwykle tylko w cieniu planety: przy spawaniu próg idzie ponad pełne Słońce, żeby łuki świeciły na poszyciu.
    const K = this.kadlub, wl = !!st?.naprawa?.trwa; if (wl !== K.wl) { K.wl = wl; K.U.swiatlaOd.value = wl ? 4 : K.od; K.U.swiatlaProg.value = wl ? 8 : K.prog; }
  },
  /** Broń w drodze i na barce rysuje partia wież okrętów: osie portu → układ fizyki. */
  wieze(ctx, O) {
    const L = O.ruch.wieze, W = this.wiezeObrazu ??= ctx.hak?.walka?.wiezeObrazu?.() ?? null; if (!W) return;
    if (!L.length) { W.wolne = null; return; }
    const { c, s } = O;
    W.wolne = L.map((w) => { const p = O.wScenie(w.p, [0, 0, 0]), R = w.R; return { rodzina: w.rodzina, skala: w.skala, o: w.o, yaw: w.yaw, pitch: w.pitch, P: [p[0] - ctx.u.X, p[1] - ctx.u.Y, p[2]], M: [c * R[0] - s * R[3], c * R[1] - s * R[4], c * R[2] - s * R[5], s * R[0] + c * R[3], s * R[1] + c * R[4], s * R[2] + c * R[5], R[6], R[7], R[8]] }; });
  },
  poRenderze(ctx, t) {
    if (!this.panel) return;
    const st = ctx.fiz.dokStan;
    if (t.teraz - this.opisT >= OPIS_MS) { this.opisT = t.teraz; this.panel.ustaw(opisDoku(this.dane(), this.q), st?.faza === 'stoi'); document.body.classList.toggle('w-doku', this.panel.widoczny && st?.faza === 'stoi'); }
    if (t.teraz - this.paliwoT > PALIWO_MS) { this.paliwoT = t.teraz; const P = ctx.fiz.gracz?.paliwo; if (P && Math.abs(P.ile / P.maks - this.paliwo) > .004) this.zapisz(); }
  },

  /** W doku nie strzela się i nie wskazuje celów. */
  wskaznik(typ, e, ctx) { return typ === 'down' && e.button === 0 && !!this.panel && ctx.fiz.dokStan?.faza === 'stoi'; },

  zapisz() {
    const g = this.ctx.fiz.gracz, P = g?.paliwo; if (!g) return;
    if (P?.maks > 0) this.paliwo = P.ile / P.maks;
    zapiszWyposazenie(this.magazyn, g.d.klucz, { bron: spisUzbrojenia(g), paliwo: this.paliwo });
  },

  liniaHud(ctx) { const st = ctx.fiz.dokStan; return st?.faza ? `DOK ${st.id}: ${st.faza}` : ''; },
  hak(ctx) {
    const m = this;
    return { stan: () => ctx.fiz.dokStan, dane: () => m.dane(), opis: () => opisDoku(m.dane(), m.q), wybor: m.q, akcja: (a, w) => m.akcjaPanelu(a, w), rozkaz: (n, d) => m.rozkaz(n, d), miejsca: () => m.miejsca,
      obraz: () => m.obraz && { ...m.obraz.stat, gotowy: m.obraz.gotowy }, gniazdo: () => m.gniazdo && { ...m.gniazdo.stat, gotowy: m.gniazdo.gotowy }, naStart: () => m.naStart(), wnetrze: () => m.obraz, zapis: () => czytajWyposazenie(m.magazyn, m.klucz), dzwiek: () => m.dzwiek?.stat,
      /** Okręt prosto przed dok `n` (0 — D01), `d` metrów od początku posadzki. */
      ustaw: (n = 0, d = 12500, b = 0) => { const q = m.miejsca[n], c = Math.cos(q.kat), s = Math.sin(q.kat); m.kameraNa(ctx, q.x + c * d + s * b, q.y + s * d - c * b); return ctx.F.ustawGracza(q.x + c * d + s * b - ctx.u.X, q.y + s * d - c * b - ctx.u.Y, 0, q.kat + Math.PI); } };
  }
};
