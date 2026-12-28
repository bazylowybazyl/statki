// City builder — AGENCI, SŁUŻBY: zgłoszenia, wozy na sygnale i prawdziwy czas dojazdu. Czysty JS, bez three, DOM i Math.random: ta sama chwila daje
// te same zgłoszenia.
//
// STRAŻ jedzie do prawdziwych pożarów (`pozaryMiasta.js`: `wezwania`): jeden wóz do każdego, od najstarszego, a dopiero potem drugi i trzeci do większych. Losowe zgłoszenia
// ma tylko, gdy pożarów w mieście nie ma: przed pierwszym ostrzeżeniem albo gdy gracz je wyłączył. Karetki i policja jeżdżą do losowych zgłoszeń.
// Wóz straży i radiowóz, który wraca pusty, może dostać następne wezwanie prosto z drogi, gdy będzie na miejscu szybciej niż wóz ze stacji. Karetka nie, bo wiezie chorego.
//
// Zgłoszenie dostaje najbliższy wóz (czasem przejazdu z korkiem) ze straży, komisariatu albo szpitala, który ma prąd, wodę i załogę. Gdy wszystkie są
// w terenie, czeka, i to czekanie liczy się do czasu dojazdu. Kto nie ma takiej budowli, ten nie dostanie wozu: karę za to daje gospodarka.
//
// CO WRACA DO GOSPODARKI (`G.sluzby`, tylko do odczytu): { straz | policja | szpital: { wyjazdow, minut — średni czas od zgłoszenia do przyjazdu,
// najdluzej }, ostatnie: [{ sluzba, id, minut, kiedy }] }. Skutki ustala gospodarka.
import { AGENCI, NR_POJAZDU, PO_CO, los01 } from './agenciLiczby.js';
import { GOSPODARKA } from './gospodarkaLiczby.js';
import { czasPrzejazdu } from './gospodarkaDojazdy.js';
import { pozaryCzynne, wezwania, wozWyjechal } from './pozaryMiasta.js';

const RODZAJE = Object.keys(AGENCI.sluzby.rodzaje), PAMIEC = 12, Lt = AGENCI.karetkaLotnicza;

export const utworzSluzby = () => ({ zajete: new Map(), czeka: [], stacje: null, od: -1e9, wyslane: new Map() });
/** Czy straż ma prawdziwe pożary zamiast losowych zgłoszeń. */
const prawdziwePozary = (G) => !!(G.pozary && G.pozaryCzynne && (pozaryCzynne(G) || G.pozary.lista.length));

/** Budowle służb gotowe do wyjazdu: { straz: [numer, …], … } — odświeżane co kilka sekund. */
function stacje(Q, G, s) {
  if (Q.stacje && s - Q.od < 10 && s >= Q.od) return Q.stacje;
  Q.od = s; Q.stacje = Object.fromEntries(RODZAJE.map((r) => [r, []]));
  for (let i = 1; i < G.B.length; i++) { const b = G.B[i], u = b && !b.plac && b.typ === 'usluga' ? GOSPODARKA.budowle[b.kl].usluga : null; if (u && Q.stacje[u] && G.kot[i] && b.prad && b.woda && b.pracuje > 0) Q.stacje[u].push(i); }
  return Q.stacje;
}
/** Najbliższa stacja z wolnym wozem albo −1. */
function najblizsza(Q, G, rodzaj, cel) {
  let naj = Infinity, w = -1;
  for (const i of Q.stacje[rodzaj]) {
    const b = G.B[i];
    if (!b || (Q.zajete.get(b.id) || 0) >= (AGENCI.sluzby.wozow[b.kl] || 1)) continue;
    const t = czasPrzejazdu(G.siec, G.kot[i], G.kot[cel]);
    if (t < naj) { naj = t; w = i; }
  }
  return w;
}
/** Gdzie potrzebna jest pomoc: tam, gdzie są ludzie — w domu albo w pracy, pożar częściej w fabryce. */
function miejsce(G, rodzaj, s, k) {
  const { L, B, kot } = G;
  for (let proba = 0; proba < 6; proba++) {
    const p = Math.floor(los01(s, k, 123 + proba) * L.n), praca = L.praca[p], u = los01(s, k, 131 + proba);
    const i = praca > 0 && u < (rodzaj === 'straz' && B[praca]?.typ === 'przemyslowa' ? 0.9 : 0.45) ? praca : L.dom[p];
    if (i > 0 && B[i] && !B[i].plac && kot[i]) return i;
  }
  return -1;
}
/**
 * Zgłoszenia i wyjazdy w sekundzie `s`: dopisuje podróże na sygnale do `out`. `drogi` — to, co wie tylko ruch (`agenciMiasta.js`): { prognoza(a, b) — sekundy od wyjazdu z `a`
 * do pracy przy `b`, wracajacy(sluzba, cel) — najbliższy wóz w drodze powrotnej { ile, … } albo null, skieruj(woz, pola) — id jego stacji albo null, gdy się nie dało }.
 */
export function sluzby(Q, G, s, out, drogi = null) {
  const St = stacje(Q, G, s), C = AGENCI.sluzby, ogien = prawdziwePozary(G);
  if (ogien) doPozarow(Q, G, s, out, drogi);
  RODZAJE.forEach((rodzaj, k) => {
    const R = C.rodzaje[rodzaj];
    if ((ogien && rodzaj === 'straz') || !St[rodzaj].length || los01(s, k, 121) >= (G.sumy.ludnosc / 1000) * (R.naTysiac / AGENCI.doba)) return;
    const cel = miejsce(G, rodzaj, s, k);
    if (cel > 0) Q.czeka.push({ rodzaj, cel, id: G.B[cel].id, od: s, k });
  });
  let n = 0;
  for (const z of Q.czeka) {
    const R = C.rodzaje[z.rodzaj], b = G.B[z.cel], i = b && b.id === z.id && G.kot[z.cel] ? najblizsza(Q, G, z.rodzaj, z.cel) : -2;
    if (z.rodzaj !== 'szpital' && i !== -2 && zDrogi(G, drogi, z.rodzaj, z.cel, i, { osob: R.osob, zgloszono: z.od, postoj: czasPostoju(R, z), nr: nrWozu(z) })) continue;
    if (i === -1 && s - z.od < C.cierpliwosc) { Q.czeka[n++] = z; continue; }
    if (i < 0) continue;                                                       // budynek zniknął albo nikt już nie przyjedzie
    // karetka lotnicza leci, gdy jest daleko; druga i tak czeka na wóz
    const s1 = G.B[i], dx = s1.x - b.x, dy = s1.y - b.y, lot = z.rodzaj === 'szpital' && s1.kl === 'szpital' && Math.sqrt(dx * dx + dy * dy) > Lt.daleko && (Q.zajete.get(`${s1.id}/lot`) || 0) < Lt.sztuk, id = lot ? `${s1.id}/lot` : s1.id;
    Q.zajete.set(id, (Q.zajete.get(id) || 0) + 1);
    const nr = nrWozu(z), postoj = czasPostoju(R, z);
    out.push({ skad: i, dokad: z.cel, kiedy: s, osob: R.osob, poCo: PO_CO.SLUZBA, grupa: 'sluzby', sygnal: true, sluzba: z.rodzaj, stacja: id, zgloszono: z.od, postoj, wraca: postoj, pieszo: false, lot, dom: i, nr, typ: lot ? NR_POJAZDU.aerotaxi : NR_POJAZDU[R.pojazd] });
  }
  Q.czeka.length = n;
}
const nrWozu = (z) => Math.floor(los01(z.od, z.k, 127) * 900), czasPostoju = (R, z) => Math.round(R.postoj[0] + (R.postoj[1] - R.postoj[0]) * los01(z.od, z.k, 129));
/** Ile sekund zajmie dojazd ze stacji `i`; bez ruchu ulicznego z minut gospodarki, tak samo jak liczy pożar. */
const prognoza = (G, drogi, i, cel) => (drogi ? drogi.prognoza(i, cel) : 15 + 32 * czasPrzejazdu(G.siec, G.kot[i], G.kot[cel]));
/** Wóz, który wraca pusty i będzie na miejscu szybciej niż ze stacji `i` (−1 — żadna nie ma wolnego): { id stacji, ile } albo null. `pola` — nowe wezwanie. */
function zDrogi(G, drogi, sluzba, cel, i, pola) {
  const w = drogi && drogi.wracajacy(sluzba, cel);
  if (!w || (i >= 0 && drogi.prognoza(i, cel) <= w.ile)) return null;
  const id = drogi.skieruj(w, { ...pola, dokad: cel, sluzba });
  return id ? { id, ile: w.ile } : null;
}
/** Wozy straży do pożarów, które na nie czekają: w jednej sekundzie najwyżej jeden do każdego, najpierw tam, dokąd nie jedzie jeszcze nikt, potem do najstarszych. */
function doPozarow(Q, G, s, out, drogi) {
  const l = wezwania(G), R = AGENCI.sluzby.rodzaje.straz, ile = (z) => Q.wyslane.get(z.nr) || 0;
  if (!l.length) { if (!G.pozary.lista.length) Q.wyslane.clear(); return; }
  l.sort((a, b) => ile(a) - ile(b) || a.od - b.od || a.nr - b.nr);
  for (const z of l) {
    if (!G.kot[z.cel]) continue;
    const i = najblizsza(Q, G, 'straz', z.cel), n = ile(z), nr = (z.nr * 7 + n) % 900, wraca = zDrogi(G, drogi, 'straz', z.cel, i, { osob: R.osob, pozar: z.nr, zgloszono: z.od, postoj: 0, nr });
    if (wraca) { Q.wyslane.set(z.nr, n + 1); wozWyjechal(G, z.nr, wraca.id, wraca.ile); continue; }
    if (i < 0) continue;                                                       // wszystkie wozy w terenie albo nie ma drogi: zapyta znowu za sekundę
    const id = G.B[i].id;
    Q.zajete.set(id, (Q.zajete.get(id) || 0) + 1); Q.wyslane.set(z.nr, n + 1);
    wozWyjechal(G, z.nr, id, prognoza(G, drogi, i, z.cel));
    out.push({ skad: i, dokad: z.cel, kiedy: s, osob: R.osob, poCo: PO_CO.SLUZBA, grupa: 'sluzby', sygnal: true, sluzba: 'straz', pozar: z.nr, stacja: id, zgloszono: z.od, postoj: 0, wraca: 30, pieszo: false, lot: false, dom: i, nr, typ: NR_POJAZDU[R.pojazd] });
  }
}
/** Wóz stanął na miejscu w chwili `s`: czas od zgłoszenia idzie do gospodarki. */
export function dojechala(G, d, s) {
  const W = G.sluzby || (G.sluzby = { ostatnie: [] }), minut = (s - d.zgloszono) / 60, w = W[d.sluzba] || (W[d.sluzba] = { wyjazdow: 0, minut: 0, najdluzej: 0 });
  d.naMiejscu = true;
  w.minut += (minut - w.minut) / Math.min(8, w.wyjazdow + 1); w.wyjazdow++; w.najdluzej = Math.max(w.najdluzej, minut);
  W.ostatnie.push({ sluzba: d.sluzba, id: G.B[d.dokad]?.id ?? null, minut, kiedy: s });
  if (W.ostatnie.length > PAMIEC) W.ostatnie.shift();
}
/** Wóz wrócił do stacji (albo stacja zniknęła). */
export function wolnyWoz(Q, d) { const n = (Q.zajete.get(d.stacja) || 0) - 1; if (n > 0) Q.zajete.set(d.stacja, n); else Q.zajete.delete(d.stacja); }
