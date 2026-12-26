// ============================================================
// NOWA GRA — DANE MAPY UKŁADU (moduł czysty: bez three, DOM i okna): ciała, cele podróży, droga okrętu i okręty świata.
//
// JEDNOSTKA MAPY: kilometr od Słońca, osie sceny (x wschód, y północ, z nad płaszczyzną gry), liczby w double. Miejsca i wielkości są
// prawdziwe: ciała z `uklad.planets`, cele i odległości z napędu (`naped.celeSwiata()`, metry fizyki), więc mapa mówi to samo co pas walki.
// Stałe kadrów są dobrane do układu dużych planet. W dawnym (F2) ciała są małe, a orbity krótkie: mnoży je `skala.ciala` albo `skala.orbity`.
// ============================================================
import { promienPlanety } from '../cialaNiebieskie.js';
import { NAZWY_CIAL, pasFizyki, tekstOdleglosci } from '../naped/kule.js';
import { maPierscienie } from '../../data/pierscienie.js';
import { bezGruntu, osieGlobu } from '../../game/planeta21/uklad.js';
import { pierscienieSwiata } from '../../game/pierscienie/uklad.js';

/** Promień Ziemi i orbita Neptuna w układzie dużych planet [km]. */
const R_WZORU = 6371, ORBITA_WZORU = 3042251;
const OPISY = Object.freeze({
  mercury: 'Bez powietrza, kratery', venus: 'Gęste chmury, lawa', earth: 'Ruiny i przemysł', luna: 'Bez powietrza', mars: 'Rozrzedzone powietrze, jeziora',
  jupiter: 'Lot w głąb chmur', saturn: 'Pierścienie z bryłami lodu', uranus: 'Leży na boku', neptune: 'Burze i ciemne plamy', planeta21: 'Lasy, rzeki, ocean',
  start: 'Dok, naprawa, uzbrojenie, paliwo', pas: 'Skały, wydobycie, wraki', 'pierscienie:saturn': 'Lot nad bryłami lodu'
});
const dl = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

// Glob planety z lotem stoi w osiach lądowania, tak jak ustawia go `globusLadowania`: kolumny to osie x, y, z siatki kuli w scenie.
const OSIE = (() => { const o = osieGlobu0(); return [-o[6], -o[7], -o[8], o[3], o[4], o[5], o[0], o[1], o[2]]; })();
function osieGlobu0() { const m = new Float64Array(9); osieGlobu(0, 0, m); return m; }

/**
 * Układ gry → mapa: { ciala, poId, poKolei (od Słońca), slonce (promień), pas { od, dokad }, zasieg (najdalsza orbita), skala, naMape(x, y, z, out)
 * z metrów fizyki, zGry(x, y, z, out) z układu gry }. Ciało: miejsce `p`, promień `R`, odległość od Słońca `r`, kierunek ku Słońcu, `matka` (planeta,
 * którą okrąża Luna), `osie` kuli (null — bierze je z siatki gry), pierścienie [promienie ciała], `ring` Terra Novy [km], `gryz`, księżyce od największego.
 */
export function zbudujMape(uklad, u) {
  const S = uklad.SUN, zGry = (x, y, z, out) => { out[0] = (x - S.x) / 1000; out[1] = (S.y - y) / 1000; out[2] = (z || 0) / 1000; return out; };
  const miejsce = (q) => zGry(q.x, q.y, q.z, [0, 0, 0]), ids = new Set(uklad.planets.map((p) => p.id));
  const ciala = uklad.planets.map((p) => {
    const lot = p.ladowanie, R = promienPlanety(p), q = miejsce(p), r = dl(q[0], q[1], 0) || 1;
    const P = p.pierscienie ?? (maPierscienie(p.id) ? pierscienieSwiata(p.id, p.x, p.y, R, S.x, S.y) : null);
    return { id: p.id, nazwa: NAZWY_CIAL[p.id] || p.label || p.id, R: R / 1000, p: q, r, slonce: [-q[0] / r, -q[1] / r, 0], matka: p.type === 'moon' ? 'earth' : '', laduje: !!lot && !bezGruntu(p),
      osie: lot ? lot.bazaMapy ?? OSIE : null, pierscienie: P ? { n: P.n, od: P.od / R, dokad: P.dokad / R, zGry: !!p.pierscienie } : null, ring: p.ringTN ? p.ringTN.plan.orbita.r / 1000 : 0, gryz: lot?.gryz || 0, mapy: lot?.mapy || '', pelnaPokrywa: lot?.mapy === 'venusReguly' && lot.wyglad !== 'przerwy',
      ksiezyce: (p.ksiezyce ?? []).filter((k) => !ids.has(k.id)).map((k) => ({ id: k.id, nazwa: k.label, R: k.R / 1000, p: miejsce(k) })).sort((a, b) => b.R - a.R) };
  });
  const k21 = uklad.planeta21;
  if (k21) { const q = miejsce(k21), r = dl(q[0], q[1], 0) || 1; ciala.push({ id: k21.id, nazwa: k21.nazwa, R: k21.R / 1000, p: q, r, slonce: [-q[0] / r, -q[1] / r, 0], matka: '', laduje: true, osie: OSIE, pierscienie: null, ring: 0, gryz: 0, mapy: '', ksiezyce: [] }); }
  const poId = Object.fromEntries(ciala.map((c) => [c.id, c])), pas = pasFizyki(uklad, u), zasieg = Math.max(...ciala.filter((c) => !c.matka).map((c) => c.r));
  return { ciala, poId, poKolei: ciala.slice().sort((a, b) => a.r - b.r), slonce: S.r / 1000, pas: { od: pas.r0 / 1000, dokad: pas.r1 / 1000 }, zasieg, skala: { ciala: (poId.earth?.R || R_WZORU) / R_WZORU, orbity: zasieg / ORBITA_WZORU }, zGry,
    naMape(x, y, z, out) { out[0] = (u.X + x - S.x) / 1000; out[1] = (u.Y + y + S.y) / 1000; out[2] = z / 1000; return out; } };
}

/** Ciało, przy którym jest punkt mapy (bliżej niż trzy promienie od środka), albo null w pustce. */
export function przyCiele(M, p) {
  let n = null, d = 3;
  for (const c of M.ciala) { const e = dl(p[0] - c.p[0], p[1] - c.p[1], p[2] - c.p[2]) / c.R; if (e < d) { d = e; n = c; } }
  return n;
}

/** Tekst gry z polskim przecinkiem w liczbach. */
export const zPrzecinkiem = (t) => t.replace(/(\d)\.(\d)/g, '$1,$2');
/** Odległość [m] tekstem gry. */
export const odlegloscTekst = (m, id) => (m < 1 ? 'na miejscu' : zPrzecinkiem(tekstOdleglosci(m, id)));
/** „Tytan, Rhea, Japet, Dione, Tethys i 2 inne”. */
export const ksiezyceTekst = (L) => L.slice(0, 5).map((k) => k.nazwa).join(', ') + (L.length > 5 ? ` i ${L.length - 5} ${L.length === 6 ? 'inny' : 'inne'}` : '');

/**
 * Cele podróży na mapie (obiekty trwałe): { id, nazwa, opis, p, R [km], m — odległość [m], tekst, dom — ciało, przy którym leży punkt }.
 * Napęd liczy je najwyżej 10 razy na sekundę, tyle samo razy woła się `odswiez`.
 */
export class CeleMapy {
  constructor(M) { this.M = M; this.lista = []; this.poId = {}; }
  /** `swiat` — `naped.celeSwiata()`, `ja` — okręt [km], `podroz` — migawka podróży albo null. */
  odswiez(swiat, ja, podroz) {
    const { M, lista } = this;
    for (let i = 0; i < swiat.length; i++) {
      const q = swiat[i]; let c = lista[i];
      if (!c || c.id !== q.id) { c = lista[i] = { id: q.id, nazwa: q.nazwa, opis: '', p: [0, 0, 0], R: q.R / 1000, m: NaN, tekst: '', dom: null }; this.poId[q.id] = c; }
      // pas to najbliższe gęste pole od okrętu, więc w locie do pasa trzyma się miejsca wybranego na starcie
      const s = q.id === 'pas' && podroz?.cel?.id === 'pas' ? podroz.cel : q; M.naMape(s.x, s.y, s.z || 0, c.p);
      const doPunktu = 1000 * dl(c.p[0] - ja[0], c.p[1] - ja[1], c.p[2] - ja[2]), m = q.rodzaj === 'pas' && q.odleglosc < 1 ? doPunktu : q.odleglosc;
      if (!Object.is(m, c.m)) { c.m = m; c.tekst = odlegloscTekst(m, c.id); }
      if (c.opis) continue;
      const b = M.poId[c.id]; c.dom = b ? null : przyCiele(M, c.p); c.opis = (c.id === 'start' && !M.poId.earth?.ring ? 'Miejsce startu' : OPISY[c.id] || ' ') + (b?.laduje ? ', można wylądować' : '');
    }
    lista.length = swiat.length;
    return lista;
  }
  /** Okręt już jest przy celu: nie ma dokąd lecieć. Podróż kończy się ok. 8 km nad powietrzem małego ciała. */
  naMiejscu(c) { return c.m < 1000 * Math.max(10, 60 * this.M.skala.ciala, 0.35 * c.R); }
  /** Id celu o `o` miejsc dalej na liście (N i B). */
  obok(id, o) { const n = this.lista.length, i = this.lista.findIndex((c) => c.id === id); return this.lista[(i + o + n) % n]?.id ?? null; }
}

/** Droga podróży: `out.zostalo` [m] wzdłuż trasy i `out.u` — część, która jest już za okrętem (0…1). (x, y, z) — okręt w fizyce. */
export function postepPodrozy(P, x, y, z, out) {
  const T = P.trasa || []; let d = 0;
  for (let i = Math.max(0, P.i | 0); i < T.length; i++) { const q = T[i], c = q.z || 0; d += dl(q.x - x, q.y - y, c - z); x = q.x; y = q.y; z = c; }
  out.zostalo = d; out.u = P.dystans > 0 ? Math.max(0, Math.min(1, 1 - d / P.dystans)) : 0;
  return out;
}

/** Punkty, przez które okręt przeleciał w tej podróży [km mapy], od TRAVEL TO. Woła się co klatkę, także przy zamkniętej mapie. */
export class SladPodrozy {
  constructor() { this.punkty = []; this.trwa = false; this._t = 0; this._i = 0; this._n = 0; }
  krok(P, ja) {
    if (!P) { this.trwa = false; return; }
    if (!this.trwa || P.t < this._t) this.punkty = [ja.slice()];
    else if (P.i !== this._i || P.n !== this._n) { const o = this.punkty[this.punkty.length - 1]; if (dl(ja[0] - o[0], ja[1] - o[1], ja[2] - o[2]) > 1) this.punkty.push(ja.slice()); }
    this.trwa = true; this._t = P.t; this._i = P.i; this._n = P.n;
  }
}

const STRONY = Object.freeze({ wrog: 'wrog', sojusznik: 'swoj', neutralny: 'neutralny' }), NAZWY_GRUP = Object.freeze({ wrog: 'Wrogie okręty', swoj: 'Swoje okręty', neutralny: 'Neutralne okręty' });
export const nazwaGrupy = (strona, ile) => `${NAZWY_GRUP[strona]}, ${ile}`;
/** Okręty świata w grupach jednej strony (bliżej niż `promien` km od pierwszego): [{ strona, ile, nazwa, p }], obiekty trwałe w `out`; → liczba grup. */
export function grupyOkretow(M, okrety, promien, out) {
  const p = _p; let n = 0;
  for (const e of okrety) {
    const strona = STRONY[e.strona]; if (!strona || e.dead || e.isWreck) continue;
    M.zGry(e.x, e.y, e.z, p); let g = null;
    for (let i = 0; i < n && !g; i++) if (out[i].strona === strona && dl(out[i].p[0] - p[0], out[i].p[1] - p[1], out[i].p[2] - p[2]) < promien) g = out[i];
    if (g) { g.ile++; g.nazwa = nazwaGrupy(strona, g.ile); continue; }
    g = out[n] ??= { strona, ile: 0, nazwa: '', p: [0, 0, 0] }; n++; g.strona = strona; g.ile = 1; g.nazwa = e.nazwa; g.p[0] = p[0]; g.p[1] = p[1]; g.p[2] = p[2];
  }
  return n;
}
const _p = [0, 0, 0];
