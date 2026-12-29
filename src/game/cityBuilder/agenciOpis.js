// City builder — AGENCI, ODCZYT: kto jedzie i liczby ruchu dla paska, nakładki korków i dymku po kliknięciu. Niczego nie zmienia. Czysty JS, bez
// three, DOM i Math.random. Numer agenta strona bierze z bufora (`B.numer`).
import { AGENCI } from './agenciLiczby.js';
import { trasaAuta, trasaZlecenia, zostaloAuta, czasUlicami, STAN } from './agenciJazda.js';
import { nazwisko, GDZIE } from './agenciPodroze.js';
import { naStacjach } from './agenciStacje.js';
import { ETAP, PLAC, opisRobota } from './agenciRoboty.js';
import { stanWahadla, stanPracy, coRobiMech } from './agenciPlac.js';
import { CZYNNOSC } from './agenciBufor.js';
import { ETAP_WOZU, coRobiPostoj } from './agenciPostoj.js';
import { pozaPieszego } from './agenciPiesi.js';
import { pozaLotu } from './agenciLot.js';
import { torAuta } from './agenciOsiedla.js';
import { BUDOWLE } from './budowleBudowy.js';

const NAZWY_POCO = { praca: 'do pracy', dom: 'do domu', zakupy: 'na zakupy', dostawa: 'z dostawą', budowa: 'z materiałem na budowę', park: 'do parku', miasteczko: 'do wesołego miasteczka', kasyno: 'do kasyna', impreza: 'na imprezę', wizyta: 'z wizytą', sluzba: 'na sygnale', patrol: 'na patrol', przesylka: 'z przesyłką' };
const WOZY = { straz: 'Straż pożarna', policja: 'Policja', szpital: 'Karetka' };
/** Co robi wóz w drodze tam i z powrotem. */
const W_DRODZE = { straz: ['Jedzie do zgłoszenia', 'Wraca do remizy'], policja: ['Jedzie na wezwanie', 'Wraca na komisariat'], szpital: ['Jedzie do chorego', 'Wraca do szpitala'] };
const coRobiWoz = (d) => (d.zawrocil ? 'Nie ma przejazdu, wraca do remizy' : d.zPowrotem ? W_DRODZE[d.sluzba][1] : d.objazd ? 'Droga jest zerwana, jedzie objazdem' : d.pozar ? 'Jedzie do pożaru' : W_DRODZE[d.sluzba][0]);
const NAZWY_TYPU = { mieszkaniowa: 'dom', handlowa: 'sklep', biurowa: 'biuro', przemyslowa: 'fabryka', cytadela: 'cytadela', usluga: 'budowla', plac: 'plac budowy' };
export const NAZWY_GRUP = Object.freeze({ ludzie: 'mieszkańcy', roboty: 'roboty', patrycjusze: 'patrycjusze', goscie: 'goście', sluzby: 'służby' });

const miejsce = (M, G, nr) => { const b = nr >= PLAC ? M.P.place.get(nr) : G.B[nr]; return b ? { nr, id: b.id, typ: b.typ, nazwa: b.grupa === 'patrycjusze' ? 'rezydencja' : b.typ === 'usluga' ? BUDOWLE[b.kl]?.nazwa || 'budowla' : NAZWY_TYPU[b.typ] || b.typ, x: b.x, y: b.y } : null; };
/** Wspólna część opisu podróży `d`: kto, z kim, skąd, dokąd i po co. Robot (`etap` pracy) ma jeszcze `rodzaj`, a razem z wozami służb
 * `robi`: co robi w tej chwili, całym zdaniem. */
function podroz(M, G, d, etap = d.zPowrotem ? ETAP.zPowrotem : ETAP.tam) {
  if (d.rodzaj) {
    const wraca = etap === ETAP.zPowrotem && !d.zPowrotem, a = miejsce(M, G, d.skad), b = miejsce(M, G, d.dokad);
    return { numer: d.numer, ...opisRobota(d, etap), razem: [], sygnal: false, naMiejscu: etap === ETAP.naMiejscu, osob: 1, grupa: 'roboty', gosc: null, skad: wraca ? b : a, dokad: wraca ? a : b, przez: null, naKoniec: null, jedzie: Math.round(M.czas - d.start) };
  }
  const kto = (m) => nazwisko(d, m), woz = d.poCo === 'przesylka' ? `Kurier ${d.dom % 100}-${String(d.nr + 100)}` : d.poCo === 'patrol' ? `Patrol policji ${d.dom % 10}-${String(d.nr + 10)}` : d.sluzba ? `${WOZY[d.sluzba]} ${d.dom % 10}-${String(d.nr + 100)}` : null;
  const R = M.P.stacje.rodzaje[d.kurs || d.przejazd];
  if (d.kurs) return { numer: d.numer, kto: `${R.nazwa} ${d.dom % 100}-${String(d.nr + 100)}`, razem: d.pasazerowie.map((p) => nazwisko(p)), sygnal: false, naMiejscu: false, osob: d.osob, grupa: 'ludzie', poCo: d.osob ? NAZWY_POCO[d.poCo] : 'wraca pusta', gosc: null, skad: miejsce(M, G, d.skad), dokad: miejsce(M, G, d.dokad), jedzie: Math.round(M.czas - d.start) };
  return { numer: d.numer, ...(d.sluzba ? { robi: coRobiWoz(d) } : null), kto: woz || kto(0), razem: Array.from({ length: Math.max(0, d.osob - (woz ? 0 : 1)) }, (_, m) => kto(m + (woz ? 0 : 1))), sygnal: !!d.sygnal, naMiejscu: !!d.naMiejscu && !!d.sygnal, osob: d.osob, grupa: d.gosc ? 'goscie' : d.grupa || 'ludzie', poCo: d.odbiera ? (d.zPowrotem ? 'z towarem' : 'po towar') : d.zPowrotem ? 'z powrotem' : d.pozar ? 'do pożaru' : NAZWY_POCO[d.poCo] || d.poCo, gosc: d.gosc || null, skad: miejsce(M, G, d.skad), dokad: miejsce(M, G, d.dokad), przez: d.etap ? R.stacja : null, naKoniec: d.etap === 1 ? miejsce(M, G, d.naKoniec) : null, jedzie: Math.round(M.czas - d.start) };
}
const punkty = (T, od = 0, doo = Infinity) => { const out = []; for (let i = 0; i < T.pkt.length; i += 3) if (T.pkt[i + 2] >= od && T.pkt[i + 2] <= doo) out.push(T.pkt[i], T.pkt[i + 1]); return out; };
const torCelu = (d) => (d.cel ? punkty(torAuta(d.cel.o, d.cel.q, false, null, 0)) : null);

/** Miejsce auta o stałym numerze w tablicach jazdy ulicami albo −1. */
export function znajdzAuto(M, numer) { const A = M.A; if (A) for (let i = 0; i < A.maks; i++) if (A.nr[i] === numer && A.stan[i]) return i; return -1; }

/**
 * Kim jest agent o numerze `numer`: { kto, razem, osob, grupa, poCo, skad, dokad, jedzie, zostalo, spoznienie, stoi, v, jak: 'jedzie' | 'idzie' | 'leci' | 'placem' | 'stoi', u robotów i służb `rodzaj` i `robi`,
 * trasa, trasaOd, trasaDo, przed, po }; null — jest już na miejscu. `trasa` to numery łuków ulic: na pierwszym od `trasaOd` metrów, na ostatnim
 * do `trasaDo`. `przed` i `po` to [x, y, …]: droga w osiedlach, a u pieszych i latających cała reszta drogi (`przed`).
 */
export function opisAgenta(M, G, numer) {
  const A = M.A, i = znajdzAuto(M, numer), puste = { spoznienie: 0, stoi: 0, trasa: [], trasaOd: 0, trasaDo: 0, przed: null, po: null };
  if (i >= 0) {
    const d = A.dane[i], ulicami = zostaloAuta(A, i), T = trasaAuta(A, i), wolny = T.reduce((t, a) => t + A.R.wolny[a], 0);
    return {
      ...podroz(M, G, d), jak: 'jedzie', zostalo: Math.round(ulicami + (d.cel ? d.cel.t : 0)), spoznienie: Math.max(0, Math.round(A.czas - A.start[i] + ulicami - A.ideal[i] - wolny)), stoi: Math.round(A.stoi[i]), v: Math.round(A.v[i] * 3.6),
      trasa: T, trasaOd: A.el[i] < A.S.nP ? A.s[i] : 0, trasaDo: A.cel[i] === A.R.port ? Infinity : A.sCel[i], przed: null, po: torCelu(d)
    };
  }
  const c = M.wew.find((q) => q && q.nr === numer);
  if (c) {
    const d = c.dane, wew = (c.T.L - c.s) / AGENCI.osiedle.v, u = c.doUlicy ? trasaZlecenia(A, c.z) : { trasa: [], od: 0, doo: 0 };
    return { ...puste, ...podroz(M, G, d), jak: 'jedzie', zostalo: Math.round(wew + (c.doUlicy ? czasUlicami(A, c.z.skad, c.z.dokad) + (d.cel ? d.cel.t : 0) : 0)), v: Math.round(c.v * 3.6), trasa: u.trasa, trasaOd: u.od, trasaDo: u.doo, przed: punkty(c.T, c.s), po: c.doUlicy ? torCelu(d) : null };
  }
  const p = M.piesi.find((q) => q.dane.numer === numer), o = [0, 0, 0, 0, 0, 0, 0];
  if (p) {
    pozaPieszego(p, M.czas, o);
    // robot, który wraca tą samą podróżą: najpierw liczy się droga do celu, potem praca, a na końcu powrót
    const W = p.praca, etap = !W ? undefined : W.zostalo === W.czas ? ETAP.tam : W.zostalo > 0 ? ETAP.naMiejscu : ETAP.zPowrotem, koniec = W && etap !== ETAP.zPowrotem ? W.s : p.T.L, metrow = Math.max(0, koniec - o[4]);
    return { ...puste, ...podroz(M, G, p.dane, etap), jak: 'idzie', zostalo: Math.round(etap === ETAP.naMiejscu ? W.zostalo : metrow / p.v), v: etap === ETAP.naMiejscu ? 0 : Math.round(p.v * 3.6), metrow: Math.round(metrow), przed: punkty(p.T, o[4], koniec) };
  }
  for (const p of M.postoje) {
    const stoi = { ...puste, ...podroz(M, G, p.dane), numer, naMiejscu: true, sygnal: !!p.dane.sluzba && p.etap < ETAP_WOZU.zawraca, robi: coRobiPostoj(p), jak: 'stoi', zostalo: 0, v: 0 }, z = p.zaloga.find((q) => q.numer === numer);
    if (p.dane.numer === numer) return stoi;
    if (z) return { ...stoi, kto: `Strażak ${nazwisko(p.dane, z.nr)}`, razem: [], osob: 1, robi: p.etap === ETAP_WOZU.wysiada ? 'Wysiada z wozu' : p.etap === ETAP_WOZU.wsiada ? 'Wraca do wozu' : stoi.robi };
  }
  for (const { dane, W } of M.wahadla.values()) if (dane.numer === numer) {
    const w = stanWahadla(W, M.czas, {});
    return { ...puste, ...podroz(M, G, dane, w.stoi ? ETAP.naMiejscu : w.wiezie ? ETAP.tam : ETAP.zPowrotem), naMiejscu: true, jak: 'placem', zostalo: Math.round(w.zostalo), v: Math.round(w.v * 3.6), przed: punkty(W.T) };
  }
  for (const { dane, W, stoi } of M.prace.values()) if (dane.numer === numer) {
    const w = stanPracy(W, M.czas, {});
    return { ...puste, ...podroz(M, G, dane, ETAP.naMiejscu), naMiejscu: true, jak: 'placem', robi: stoi && w.co === CZYNNOSC.stoi ? 'Stoi, bo zakład nie pracuje' : coRobiMech(W, w), zostalo: stoi && w.co === CZYNNOSC.stoi ? 0 : Math.max(0, Math.round(w.doo - M.czas)), v: Math.round(w.v * 3.6) };
  }
  const l = M.loty.find((q) => q.dane.numer === numer);
  if (!l) return null;
  pozaLotu(l.T, M.czas - l.start, o);
  const reszta = [];
  for (let q = 0; q < l.T.n; q++) if (l.T.s[q] > o[4]) reszta.push(l.T.x[q], l.T.y[q]);
  return { ...puste, ...podroz(M, G, l.dane), jak: 'leci', zostalo: Math.max(0, Math.round(l.koniec - M.czas)), v: Math.round(o[6] * 3.6), metrow: Math.max(0, Math.round(l.T.L - o[4])), przed: reszta };
}

/** Liczby ruchu dla paska i podglądu. */
export function stanRuchu(M) {
  const { A, P } = M, g = [0, 0, 0, 0];
  for (let i = 0; i < P.n; i++) g[P.gdzie[i]] += P.osob[i];
  let osob = 0, stoi = 0, wew = 0, robotow = 0, sluzb = 0;
  const licz = (d) => { if (d.sluzba) sluzb++; if (d.grupa === 'roboty') robotow++; else osob += d.osob || 1; };
  if (A) for (let i = 0; i < A.maks; i++) if (A.stan[i]) { if (A.dane[i]) licz(A.dane[i]); if (A.v[i] < 0.5 && A.stan[i] === STAN.jazda) stoi++; }
  for (const c of M.wew) if (c) { wew++; licz(c.dane); }
  let pieszych = 0;
  robotow += M.wahadla.size + M.prace.size; sluzb += M.postoje.length;
  for (const p of M.piesi) if (p.dane.grupa === 'roboty') robotow++; else pieszych++;
  return { doba: (((M.czas - M.polnoc) / AGENCI.doba) % 1 + 1) % 1, auta: A ? A.n + wew : 0, wOsiedlach: wew, osobWAutach: osob, stoi, czekaja: A ? A.czekaja.length : 0, piesi: pieszych, roboty: robotow, sluzby: sluzb, loty: M.loty.length, naStacjach: naStacjach(P.stacje), zPrzesiadka: P.zPrzesiadka, wDomu: g[GDZIE.dom], wPracy: g[GDZIE.praca], stat: A ? A.stat : null, najwolniej: M.wynik.najwolniej, wAucie: P.wAucie };
}

/** Obciążenie dróg do nakładki: na odcinek [łuk w przód, łuk wstecz] — ile razy wolniej niż bez korka. */
export function obciazenie(M, out) { const { odcinki } = M.S, R = M.A.R; for (let o = 0; o < odcinki.length; o++) for (let k = 0; k < 2; k++) { const a = odcinki[o].luki[k]; out[o * 2 + k] = a < 0 ? 0 : R.koszt[a] / R.wolny[a]; } return odcinki.length; }
