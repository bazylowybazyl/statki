// NOWA GRA — MODUŁ DOKU OKRĘTU (reguła `dok-okretu`). KLEJ STRONY: stanowiska z planu portu R01 → rdzeń (rozkaz `dok`, `src/okrety-szkielet/dok/`) →
// obraz `src/3d/dok/` → panel, kamera i zapis wyposażenia. Stan pracy to zawsze migawka `fiz.dokStan`, nic nie liczy się tu drugi raz. Na liście
// `MODULY_GRY` stoi po stoczni, bo bierze z niej port i światło, a przed rozmyciem ruchu.
import { DT } from '../../okrety-szkielet/stale.js';
import { LOT_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { RODZAJ_ZD, ZD_DOKU } from '../../okrety-szkielet/dok/naprawa.js';
import { daneDoku, stanowiskaR01 } from '../../okrety-szkielet/dok/stanowiska.js';
import { czasWymiany, doZamiany, grupyBroni, mocBroni, nosnik, spisUzbrojenia, zmianaMocy } from '../../okrety-szkielet/dok/uzbrojenie.js';
import { modulStoczni } from '../stocznia/modul.js';
import { rzutNaEkran } from '../kamera.js';
import { CZESCI_DOKU, opisDoku } from './opisDoku.js';
import { utworzPanelDoku } from './panelDoku.js';
import { utworzDzwiekDoku } from './dzwiekDoku.js';
import { jasnoscKadluba, przygaszenie } from './jasnosc.js';
import { PRZELACZNIK_DOKU, PRZELACZNIK_PALIWA, PRZELACZNIK_PROBY_DOKU, czytajWyposazenie, kadrDoku, krokKadruDoku, startProby, utworzKadrDoku, zapiszWyposazenie } from './stanDoku.js';

const PUSTO = Object.freeze([]), OPIS_MS = 100, PALIWO_MS = 8000, KLIK = 26;
/** Nazwa z tabeli broni bez dopisku technicznego. */
const nazwaBroni = (id) => (bronOkretu(id)?.nazwa ?? id).replace(/\s*\(Special\)$/, '');
const komunikaty = Object.freeze({ osiada: 'DOK: UCHWYTY ZAMYKAJĄ SIĘ', odpina: 'DOK: ODLOT' });

export const modulDoku = {
  nazwa: 'dok', ctx: null, obraz: null, panel: null,

  async start(ctx) {
    this.ctx = ctx; this.obraz = this.panel = null; this.zd = []; this.faza = null; this.opisT = this.paliwoT = -1e9; this.stan = null; this.zoom = null;
    this.q = { otwarta: 'naprawa', grupa: null, bron: null, gniazdo: null, okret: ctx.fiz.gracz?.d.nazwa ?? '' };
    const R = ctx.przelaczniki, uklad = modulStoczni.uklad, port = uklad?.punkty?.porty?.find((p) => p.id === 'R01'), grupa = modulStoczni.obraz?.grupa;
    if (!R || !port || !grupa || R.dodaj(PRZELACZNIK_DOKU) !== 'wlaczony') return;
    this.port = port; this.miejsca = stanowiskaR01(port); this.magazyn = null; try { this.magazyn = window.localStorage; } catch { this.magazyn = null; }
    // wyposażenie z poprzedniej gry, w rdzeniu i w lustrze tak samo
    const klucz = this.klucz = ctx.fiz.gracz?.d.klucz, W = czytajWyposazenie(this.magazyn, klucz), proba = R.dodaj(PRZELACZNIK_PROBY_DOKU) === 'uszkodzony';
    this.paliwo = W.paliwo ?? 1;
    if (Object.keys(W.bron).length) { ctx.F.zdalna.rozkaz('wyposazenie', W.bron); ctx.fiz.ustawWyposazenie(W.bron); }
    const zasada = (v) => this.rozkaz('paliwo', { zuzycie: v }); this.rozkaz('paliwo', { ile: proba ? .35 : this.paliwo, zuzycie: R.dodaj({ ...PRZELACZNIK_PALIWA, przyZmianie: zasada }) });
    await this.rozkaz('miejsca', daneDoku(port, ctx.u));
    // kamera: ten sam rig co w ringu, prowadzi go `kadrRingu.js`
    this.kadr = uklad.kadrDoku = utworzKadrDoku(); if (ctx.kam.ring) ctx.kam.ring.obsluga = this.kadr;

    const [{ DokObraz }, { SWIATLO_KADLUBA: S }] = await Promise.all([import('../../3d/dok/dok3D.js'), import('../../3d/okretySzkielet/swiatloKadluba.js')]);
    try { this.obraz = await new DokObraz({ port, okrety: ctx.okr3d, model: modulStoczni.dok?.model ?? null, slonce: modulStoczni.obraz.U.slonce.value }).wczytaj(); } catch (e) { ctx.zglos?.('dok okrętu: ' + (e?.stack || e)); this.obraz = null; }
    this.przygas = przygaszenie(ctx.fiz.gracz ? jasnoscKadluba(ctx.fiz.gracz.d) : .1); if (this.obraz) this.obraz.mocLukow = this.przygas;
    this.kadlub = { U: S, od: S.swiatlaOd.value, prog: S.swiatlaProg.value, wl: false };
    const I = ctx.okr3d.iskry.pula; this.iskra = (X, Y, Z, vx, vy, vz, zycie, rozm, temp) => { const P = ctx.okr3d.poczIskier; I.dodaj(X - ctx.u.X - P[0], Y - ctx.u.Y - P[1], Z - P[2], vx, vy, vz, ctx.fiz.czas, zycie, (this.nrIskry = (this.nrIskry * 16807 + 1) % 65521) / 65521, rozm, temp); }; this.nrIskry = 1;
    if (typeof document !== 'undefined') { this.panel = utworzPanelDoku(document, (a, w) => this.akcjaPanelu(a, w)); this.znaczniki = utworzZnaczniki(document); }
    this.dzwiek = typeof window !== 'undefined' ? utworzDzwiekDoku(ctx, window) : null;
    this.proba = proba;
    if (proba) this.naProbe(ctx);
  },
  /** Szybka próba: okręt przed bramą. Szkody dostaje dopiero po odsłonięciu gry, bo start odświeża okręty. */
  async naProbe(ctx) { const p = startProby(this.miejsca[0]); this.kameraNa(ctx, p.x, p.y); await ctx.F.ustawGracza(p.x - ctx.u.X, p.y - ctx.u.Y, p.z, p.kurs); const o = ctx.okr3d.obrazGracza(); if (o) { o.zapisz(); o.zapisz(); } },
  /** Okręt przeskakuje w punkt sceny: kamera ringu czeka na niego tam, a nie w dawnym miejscu startu, inaczej nie prowadzi, dopóki gracz nie wciśnie Alt. */
  kameraNa(ctx, x, y) { const r = ctx.kam?.ring; if (r) { r.podglad = false; r.start = { x, y }; } },
  rozkaz(nazwa, dane) { return this.ctx.F.zdalna.rozkaz('dok', nazwa, dane); },
  /** Odmowę rdzenia pokazuje napis przy celowniku. */
  polecenie(nazwa, dane) { return this.rozkaz(nazwa, dane).then((w) => { if (w && !w.ok) this.ctx.komunikatWalki?.(`DOK: ${String(w.powod).toUpperCase()}`, 'poza'); return w; }); },

  akcja(id) {
    const st = this.ctx?.fiz.dokStan; if (!this.port || !st || !(st.blisko || st.faza)) return false;
    if (id === 'dok.dok') { this.akcjaPanelu('dok.dok'); return true; }
    if (id === 'dok.czesc' && st.faza === 'stoi') { this.q.otwarta = CZESCI_DOKU[(CZESCI_DOKU.indexOf(this.q.otwarta) + 1) % CZESCI_DOKU.length]; this.opisT = -1e9; return true; }
    return false;
  },
  akcjaPanelu(a, w) {
    const q = this.q; this.opisT = -1e9;
    if (a === 'czesc') q.otwarta = q.otwarta === w ? null : w;
    else if (a === 'grupa') { q.grupa = this.grupy().find((g) => String(g.id) === String(w))?.id ?? null; q.bron = q.gniazdo = null; }
    else if (a === 'bron') q.bron = w;
    else if (a === 'bron.cala') q.gniazdo = null;
    else if (a === 'bron.zamien') { const g = this.grupa(), id = q.bron; if (g && id) return this.polecenie('bron', { gniazda: q.gniazdo ? [q.gniazdo.i] : g.gniazda, bron: id }).then((r) => { if (r?.ok) q.gniazdo = null; return r; }); }
    else return this.polecenie(...({ 'dok.dok': ['dok'], 'naprawa.wszystko': ['napraw', 'wszystko'], 'naprawa.uklady': ['napraw', 'uklady'], 'naprawa.stop': ['stopNaprawy'], 'bron.stop': ['stopBroni'], 'paliwo.pelne': ['tankuj'], 'paliwo.stop': ['stopPaliwa'] }[a] ?? [a]));
    return null;
  },

  // ------------------------------------------------------------------------------------------- treść panelu
  /** Grupy broni z lustra; liczą się od nowa tylko po zmianie broni albo stanu wież. */
  grupy() {
    const g = this.ctx.fiz.gracz, W = g?.walka; if (g !== this._okretGrup) { this._okretGrup = g; this._kluczGrup = null; if (this.q.gniazdo) this.q.gniazdo = null; }
    // licznik zmian stanu w lustrze nie rośnie, więc o zniszczonych gniazdach mówią same gniazda
    let zywe = 0; if (W) for (let i = 0; i < W.def.length; i++) zywe = (zywe * 33 + (g.stan.stan[W.def[i].o] === 0 ? 1 : 2)) >>> 0;
    const k = `${W?.wersjaBroni ?? 0}/${zywe}`;
    if (k !== this._kluczGrup) { this._kluczGrup = k; const lot = (B) => this.ctx.fiz.walka.lot(B); this._grupy = g ? grupyBroni(g, lot) : []; this._moc = g ? mocBroni(g) : 0; }
    return this._grupy;
  },
  grupa() { const G = this.grupy(); return G.find((g) => g.id === this.q.grupa) ?? G[0] ?? null; },
  dane() {
    const st = this.ctx.fiz.dokStan; if (!st) return null;
    const G = this.grupy(), W = st.wymiana, g = this.ctx.fiz.gracz, k = this.q; if (k.grupa === null && G.length) k.grupa = G[0].id;
    const pierwsze = W?.gniazda?.[0];
    const wybrane = doZamiany(g, k.gniazdo ? [k.gniazdo.i] : this.grupa()?.gniazda, k.bron);
    return { ...st, uzbrojenie: { moc: this._moc, grupy: G, ile: wybrane.length, dMoc: zmianaMocy(g, wybrane, k.bron), czas: wybrane.length ? czasWymiany(g, wybrane) : 0, trwa: W ? { zostalo: W.zostalo, ile: W.ile, czas: W.czas, postep: W.postep, bron: nazwaBroni(W.bron), etap: pierwsze?.[1] ?? -1, nosnik: pierwsze ? nosnik(wiezeModelu(g.d)[pierwsze[0]]) : null, przyplywa: W.barka.jest < 1 && !W.odplywa, odplywa: W.odplywa, trzyma: W.gniazda.some((q) => q[1] > 0) } : null } };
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
      const k = ctx.kam, dl = ctx.fiz.gracz.d.obrys.x1 - ctx.fiz.gracz.d.obrys.x0;
      // Kadr na miarę okrętu, tylko gdy gracz sam niczego nie ustawia; po odlocie wraca jego dawne oddalenie.
      if (f === 'osiada' && k.tryb === 'zablokowana') { this.zoom = { bylo: k.zoomCel, dok: k.viewH / (kadrDoku(dl) / .71) }; k.zoomCel = this.zoom.dok; }
      if (!f && this.zoom) { if (k.zoomCel === this.zoom.dok) k.zoomCel = this.zoom.bylo; this.zoom = null; }
      if (f === 'odpina' || !f) this.zapisz();
    }
    // po naprawie szkielet chowa się z powrotem pod poszyciem, a ludzie wracają na pokłady
    const praca = !!st?.naprawa?.trwa; if (this.naprawial && !praca) { const o = ctx.okr3d.obrazGracza(); if (o) for (const B of o.bryly.values()) B.resetWidocznosci(); ctx.fiz.gracz.brylyBrudne = true; }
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
    krokKadruDoku(this.kadr, st, this.miejsca[Math.max(0, D)].kat, g ? g.d.obrys.x1 - g.d.obrys.x0 : 1700, t.dtK);
    if (modulStoczni.dok) { const M = modulStoczni.dok, cel = st?.faza === 'osiada' || st?.faza === 'stoi' ? Math.max(.7, 1.75 * this.przygas) : 1; M.mnoznik = (M.mnoznik ?? 1) + (cel - (M.mnoznik ?? 1)) * (1 - Math.exp(-t.dtK * 1.1)); }
    const O = this.obraz; if (!O) return;
    const cofnij = (1 - t.alpha) * DT, czas = ctx.fiz.czas - cofnij, S = g?.stan;
    this._poza ??= (o, p) => { const s = ctx.fiz.gracz.stan, L = s.lot, b = o * LOT_FLOAT, K = s.kotwica, dt = this._czas - s.tBazy - L[b + 3]; O.wPorcie(ctx.u.X + L[b] + K[0] + L[b + 4] * dt, ctx.u.Y + L[b + 1] + K[1] + L[b + 5] * dt, L[b + 2] + K[2] + L[b + 6] * dt, p); };
    this._czas = czas;
    O.klatka({ dt: t.dtGry, czas, oko: t.cam.position, st, D: Math.max(0, D), okret: g, cofnij, poza: this._poza, rozmiar: (o) => S.M.rozmiar[o], zd: this.zd.length ? this.zd : null, iskry: this.iskra });
    this.zd.length = 0;
    this.wieze(ctx, O);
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
    this.pokazGniazda(ctx, st);
  },

  // ------------------------------------------------------------------------------------------- gniazda na okręcie
  /** Gniazda wybranej grupy na ekranie: [{ i, x, y, zywe }], puste poza częścią „uzbrojenie”. */
  gniazda(ctx, st) {
    if (!st || st.faza !== 'stoi' || this.q.otwarta !== 'uzbrojenie' || st.wymiana) return PUSTO; const g = this.grupa(); if (!g) return PUSTO;
    const ok = ctx.fiz.gracz, F = wiezeModelu(ok.d), r = ctx.okr3d.obrazGracza()?.rama; if (!r) return PUSTO;
    return g.gniazda.map((i) => { const p = F[i].p, R = r.R, q = [0, 1, 2].map((k) => r.pos[k] + R[k * 3] * p[0] + R[k * 3 + 1] * p[1] + R[k * 3 + 2] * p[2]), e = rzutNaEkran(ctx.kam.cam, ctx.u.X + q[0], ctx.u.Y + q[1], q[2]); return { i, x: e.x, y: e.y, przed: e.przed, dolne: F[i].gora < 0, zywe: ok.stan.stan[F[i].o] === 0 }; }).filter((e) => e.przed);
  },
  pokazGniazda(ctx, st) { this.znaczniki?.ustaw(this.gniazda(ctx, st), this.q.gniazdo?.i ?? -1, !!this.q.bron); },
  wskaznik(typ, e, ctx) {
    if (typ !== 'down' || e.button !== 0 || !this.panel) return false;
    const st = ctx.fiz.dokStan; if (st?.faza !== 'stoi') return false;
    let naj = null, od = KLIK * KLIK; for (const g of this.gniazda(ctx, st)) { const d = (g.x - e.clientX) ** 2 + (g.y - e.clientY) ** 2; if (d < od) { od = d; naj = g; } }
    if (naj) { this.q.gniazdo = this.q.gniazdo?.i === naj.i ? null : { i: naj.i }; this.opisT = -1e9; }
    return true;      // w doku nie strzela się i nie wskazuje celów
  },

  zapisz() {
    const g = this.ctx.fiz.gracz, P = g?.paliwo; if (!g) return;
    if (P?.maks > 0) this.paliwo = P.ile / P.maks;
    zapiszWyposazenie(this.magazyn, g.d.klucz, { bron: spisUzbrojenia(g), paliwo: this.paliwo });
  },

  liniaHud(ctx) { const st = ctx.fiz.dokStan; return st?.faza ? `DOK ${st.id}: ${st.faza}` : ''; },
  hak(ctx) {
    const m = this;
    return { stan: () => ctx.fiz.dokStan, dane: () => m.dane(), opis: () => opisDoku(m.dane(), m.q), wybor: m.q, akcja: (a, w) => m.akcjaPanelu(a, w), rozkaz: (n, d) => m.rozkaz(n, d), miejsca: () => m.miejsca,
      obraz: () => m.obraz && { ...m.obraz.stat, gotowy: m.obraz.gotowy }, wnetrze: () => m.obraz, zapis: () => czytajWyposazenie(m.magazyn, m.klucz), gniazda: () => m.gniazda(ctx, ctx.fiz.dokStan), dzwiek: () => m.dzwiek?.stat,
      /** Okręt prosto przed dok `n` (0 — D01), `d` metrów od początku posadzki. */
      ustaw: (n = 0, d = 12500, b = 0) => { const q = m.miejsca[n], c = Math.cos(q.kat), s = Math.sin(q.kat); m.kameraNa(ctx, q.x + c * d + s * b, q.y + s * d - c * b); return ctx.F.ustawGracza(q.x + c * d + s * b - ctx.u.X, q.y + s * d - c * b - ctx.u.Y, 0, q.kat + Math.PI); } };
  }
};

/** Pierścienie na gniazdach wybranej grupy broni. */
function utworzZnaczniki(doc) {
  const el = doc.createElement('div'); el.id = 'dok-gniazda'; el.hidden = true;
  el.innerHTML = '<style>#dok-gniazda{position:fixed;inset:0;pointer-events:none;z-index:12;overflow:hidden}body.bez-hud #dok-gniazda{display:none}#dok-gniazda i{position:absolute;left:-13px;top:-13px;width:22px;height:22px;border:2px solid #cfe2efcc;border-radius:50%;box-shadow:0 0 0 1px #07111d99,inset 0 0 0 1px #07111d66}#dok-gniazda .dolne{border-style:dashed}#dok-gniazda .zniszczone{border-color:#ff7a5c}#dok-gniazda .wybrane{border-color:#e8c98a;background:#e8c98a40;width:28px;height:28px;left:-16px;top:-16px}#dok-gniazda .czeka{opacity:.35}</style>';
  doc.body.appendChild(el); const P = [];
  return { ustaw(G, wybrane) {
    if (!G.length && el.hidden) return; el.hidden = !G.length;
    for (let i = 0; i < Math.max(G.length, P.length); i++) {
      const g = G[i]; let e = P[i]; if (!e) { e = P[i] = doc.createElement('i'); el.appendChild(e); }
      e.hidden = !g; if (!g) { e.style.display = 'none'; continue; }
      e.style.display = ''; e.style.transform = `translate(${g.x.toFixed(1)}px,${g.y.toFixed(1)}px)`; const k = `${g.dolne ? 'dolne ' : ''}${g.zywe ? '' : 'zniszczone '}${g.i === wybrane ? 'wybrane' : wybrane >= 0 ? 'czeka' : ''}`; if (e.className !== k) e.className = k;
    }
  } };
}
