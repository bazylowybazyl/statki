// City builder — AGENCI, ROBOTY: cztery rodzaje chodzących (decyzja użytkownika 2026-12-28: „roboty wszystkie, zeby byly rozne rodzaje”). O rodzaju
// decyduje praca, a nie los. Do tego ciężarówki, które wożą towar robotów i materiał na budowy. Czysty JS, bez three, DOM i Math.random.
//
//  CHODNIKIEM idą: Pierścień do naprawy z bazy i budowli miejskich (pracuje przy ścianie, gdzie go widać), Kapsuła od chorych, uczniów i zieleni
//  do domów w okolicy, a z hotelu po sprawunki gości, Nosiciel z zakupami ze sklepu pod drzwi domu, Smukły między biurami, sklepami, hotelami i kasynami.
//  CIĘŻKIE to mechy zamiast wózków na kołach (użytkownik 2026-12-28: „zaSTAPIC JE CIĘZKIMI MECHAMI”). Pracują na miejscu i nie wożą nic przez miasto, dlatego towar, surowiec
//  i materiał wiozą zwykłe ciężarówki. Projekt: `docs/PLAN-agenci-miasta.md`, rozdział 2, a pierwszy z nich, Dźwigowy na placu, jest w `agenciPlac.js`.
//
// ILE ICH JEST: chodzących tyle, ile sprawnych robotów mają bazy (`naSto`). To pomocnicy: w gospodarce roboty zajmują etaty tylko w fabrykach i magazynach, a od liczby
// tych postawionych tam zależy, ile kursów robią ciężarówki (`trasyRobotow`). Na budowy jeżdżą zawsze, z bazy albo z cytadeli.
import { AGENCI, NR_POJAZDU, ROBOTY, NR_ROBOTA, los01 } from './agenciLiczby.js';
import { BUDOWLE } from './budowleBudowy.js';
import { czasPrzejazdu } from './gospodarkaDojazdy.js';
import { trasyRobotow, obsada } from './gospodarkaGrupy.js';

const C = AGENCI.roboty, D = AGENCI.doba;

/** Od tego numeru zaczynają się place budowy: miejsca, których gospodarka jeszcze nie zna (`P.place`: numer → { nr, id, typ, x, y, r }). */
export const PLAC = 1 << 20;

/** Czym jest budynek dla robotów: typ strefy albo rodzaj budowli. */
export function miejscePracy(b) {
  if (b.typ !== 'usluga') return b.typ;
  const k = b.kl;
  if (k === 'szpital' || k === 'przychodnia') return 'chorzy';
  if (k === 'szkola' || k === 'uczelnia') return 'nauka';
  if (k === 'magazyn') return 'magazyn';
  if (k.startsWith('park-')) return 'zielen';
  if (k.startsWith('hotel-')) return 'hotel';
  if (k.startsWith('kasyno-')) return 'kasyno';
  const rola = BUDOWLE[k]?.rola;
  return k === 'baza-robotow' || rola === 'media' || rola === 'uslugi' ? 'miejskie' : 'inne';
}

/** Chodzące: rodzaj, skąd wychodzi, dokąd i co tam robi (`przyDrzwiach` — zostaje na widoku tyle sekund i wraca, inaczej wchodzi do środka; `daleko` — własny zasięg [m]). */
const CHODZACE = [
  { nr: NR_ROBOTA.pierscien, z: ['miejskie'], do: ['miejskie', 'chorzy', 'nauka', 'hotel', 'magazyn', 'mieszkaniowa', 'handlowa', 'biurowa', 'przemyslowa'], pora: 'noc', przyDrzwiach: C.naprawa },
  { nr: NR_ROBOTA.kapsula, z: ['chorzy', 'nauka', 'zielen'], do: ['mieszkaniowa'], pora: 'dzien', daleko: C.doDomuDo },
  { nr: NR_ROBOTA.kapsula, z: ['hotel'], do: ['handlowa', 'kasyno', 'zielen'], pora: 'dzien' },
  { nr: NR_ROBOTA.nosiciel, z: ['handlowa'], do: ['mieszkaniowa'], pora: 'dzien', przyDrzwiach: C.oddaje, niesie: true, daleko: C.doDomuDo },
  { nr: NR_ROBOTA.smukly, z: ['biurowa', 'handlowa', 'hotel', 'kasyno'], do: ['biurowa', 'handlowa', 'hotel', 'kasyno'], pora: 'dzien', niesie: true }
];

/** Waga pory `t` doby z łamanej [[pora, waga], …], przeliczona tak, żeby średnia doby wyszła 1. */
export const krzywaDoby = (K) => {
  const srednia = K.reduce((s, [b, wb], i) => (i ? s + ((b - K[i - 1][0]) * (wb + K[i - 1][1])) / 2 : 0), 0);
  return (t) => { let i = 1; while (i < K.length - 1 && K[i][0] < t) i++; const [a, wa] = K[i - 1], [b, wb] = K[i]; return (wa + ((wb - wa) * (t - a)) / (b - a)) / srednia; };
};
const PORY = { noc: krzywaDoby(C.noc), dzien: krzywaDoby(C.dzien) };
/** Ile wyjazdów w tej sekundzie, gdy na sekundę przypada `ile` (los z budynków i sekundy). */
export const naRaz = (ile, a, b, s, k) => Math.floor(ile + los01(a * 4099 + b, s, k));

/** Listy miejsc: skąd i dokąd chodzi każdy rodzaj, trasy towaru, magazyny, fabryki i budowy. Odświeżane co 20 s. */
function miejsca(P, G, s, miasto) {
  const R = P.robota = { od: s, z: CHODZACE.map(() => []), do: CHODZACE.map(() => []), trasy: trasyRobotow(G), magazyny: [], fabryki: [], bazy: [], budowy: budowy(miasto) };
  for (let i = 1; i < G.B.length; i++) {
    const b = G.B[i];
    if (!b || b.plac || !G.kot[i]) continue;
    const m = miejscePracy(b), czynne = obsada(b) > 0;
    if (m === 'magazyn' && czynne) R.magazyny.push(i); else if (m === 'przemyslowa') R.fabryki.push(i); else if (b.kl === 'baza-robotow' && b.roboty > 0) R.bazy.push(i);
    CHODZACE.forEach((K, q) => { if (czynne && K.z.includes(m)) R.z[q].push(i); if (K.do.includes(m) && (m !== 'mieszkaniowa' || b.mieszka > 0)) R.do[q].push(i); });
  }
  return R;
}
/** Budynki w druku i czekające na druk, z rekordu wzrostu miasta: najpierw te, które drukują się teraz, bo zanim robot dojedzie, będą miały ściany. */
function budowy(miasto) {
  const W = miasto?.stan.wzrost, druk = [], czeka = [];
  if (W?.strefy) for (const k in W.strefy) for (const q of W.strefy[k].e) if (q.st === 1) druk.push({ q, k }); else if (q.st === 0) czeka.push({ q, k });
  return druk.length ? druk : czeka;
}
/** Numer placu budowy dla wpisu wzrostu `q` strefy `k`. */
function plac(P, { q, k }, s) {
  let nr = P.placeId.get(q.b.id);
  if (nr === undefined) { nr = PLAC + P.placow++; P.placeId.set(q.b.id, nr); P.place.set(nr, { nr, id: q.b.id, typ: 'plac', kl: 'plac', klucz: k, x: q.g[0], y: q.g[1], r: Math.min(q.g[3], q.g[4]) / 2, siec: null, doj: null }); }
  P.place.get(nr).od = s;
  return nr;
}
/** Cel spaceru z budynku `i` dla rodzaju `q`: ktoś z okolicy, bliższy częściej, do kogo naprawdę da się dojść; −1 — nikogo w zasięgu. Za dalecy wypadają z listy na dobre. */
function cel(P, G, R, q, i, s, k) {
  const kl = i * 8 + q, A = G.B[i], doo = CHODZACE[q].daleko || C.pieszoDo, zasieg = doo * 0.8, odl2 = (j) => (G.B[j].x - A.x) ** 2 + (G.B[j].y - A.y) ** 2;
  let l = P.okolica.get(kl);
  if (!l || l.od < R.od) {
    const za = l && l.wersja === G.siec ? l.za : new Set();
    // lista miejsc odświeża się co 20 s, a droga mogła zniknąć przed chwilą: odcięty budynek nie ma kotwicy
    l = R.do[q].filter((j) => j !== i && !za.has(j) && G.kot[j]?.c === G.kot[i].c && odl2(j) < zasieg * zasieg).sort((a, b) => odl2(a) - odl2(b));
    l.od = R.od; l.za = za; l.wersja = G.siec; P.okolica.set(kl, l);
  }
  for (let proba = 0; proba < 4 && l.length; proba++) {
    const n = Math.floor(los01(i, s, 181 + k * 4 + proba) ** 1.5 * l.length), j = l[n];
    if (!P.dojdzie) return j;
    const tam = P.dojdzie(i, j, doo), nazad = tam && P.dojdzie(j, i, doo);
    if (nazad) return j;
    if (tam === false || nazad === false) { l.za.add(j); l.splice(n, 1); }
  }
  return -1;
}
/** Najbliższe (czasem przejazdu) z listy miejsc albo −1; `inne` — tego numeru nie bierze. */
function najblizsze(G, i, lista, los, inne = -1) {
  let naj = -1, nt = Infinity;
  for (const j of lista) { if (j === i || j === inne || !G.B[j] || !G.kot[j]) continue; const t = czasPrzejazdu(G.siec, G.kot[i], G.kot[j]) * (0.6 + 0.8 * los01(i, j, los)); if (t < nt) { nt = t; naj = j; } }
  return naj;
}

/** Najbliższy budynkowi `i` magazyn z robotami, który może wysłać towar; −1 — nie ma. */
export const magazynRobotow = (P, G, i) => (P.robota ? najblizsze(G, i, P.robota.magazyny.filter((m) => G.B[m]?.roboty > 0), 89) : -1);

/** Wyjścia robotów i kursy ciężarówek z ich towarem w sekundzie `s` (pora doby `t` 0…1). Dopisuje podróże do `out`. */
export function roboty(P, G, s, t, out, miasto = null) {
  let R = P.robota;
  if (!R || s - R.od >= 20 || s < R.od) R = miejsca(P, G, s, miasto);
  const wspolne = { kiedy: s, osob: 1, poCo: 'robot', grupa: 'roboty' };
  const ciezarowka = (skad, dokad, nr, poCo) => out.push({ kiedy: s, osob: 1, poCo, grupa: 'ludzie', pieszo: false, skad, dokad, nr, dom: skad, wraca: C.rozladunek, typ: NR_POJAZDU.ciezarowka });
  // na budowę: materiał z bazy, a dopóki jej nie ma, z cytadeli
  if (R.budowy.length && s % C.budowa.co === 0) {
    const b = R.budowy[Math.floor(los01(s, 3, 191) * R.budowy.length)], skad = R.bazy.length ? R.bazy[Math.floor(los01(s, 5, 191) * R.bazy.length)] : 0, juz = G.mapa.get(b.q.b.id);
    if (G.kot[skad]) ciezarowka(skad, juz !== undefined ? juz : plac(P, b, s), s & 63, 'budowa');
  }
  const S = G.grupy.sprawne;
  if (!(S > 0)) return;
  CHODZACE.forEach((K, q) => {
    const z = R.z[q];
    if (!z.length) return;
    const ile = Math.min((S * C.naSto[ROBOTY[K.nr].id]) / 100, z.length * C.naMiejsce) * PORY[K.pora](t);
    for (let k = naRaz(ile / D, q, 7, s, 183); k > 0; k--) {
      const i = z[Math.floor(los01(q * 64 + k, s, 185) * z.length)];
      if (!G.B[i] || !G.kot[i]) continue;
      const j = cel(P, G, R, q, i, s, k), W = K.przyDrzwiach, praca = miejscePracy(G.B[i]);
      if (j < 0) continue;
      out.push({ ...wspolne, skad: i, dokad: j, pieszo: true, rodzaj: K.nr, typ: K.nr, praca, niesie: K.niesie || praca === 'zielen' ? 1 : 0, wraca: W ? 0 : C.postoj, przyDrzwiach: W ? Math.round(W[0] + (W[1] - W[0]) * los01(i, s, 187)) : 0, nr: Math.floor(los01(i, s, 189 + k) * 64) });
    }
  });
  // fabryki i magazyny: surowiec z bazy, wyroby do magazynu, części do fabryki. Jedna ciężarówka na ulicy stoi za tyloma, ile osób siedzi w aucie
  const w = PORY.noc(t), razem = P.wAucie || 1;
  for (const r of R.trasy) {
    const a = G.mapa.get(r.baza), b = G.mapa.get(r.zaklad);
    if (a === undefined || b === undefined || !G.B[a] || !G.B[b] || !G.kot[a] || !G.kot[b]) continue;
    const magazyn = r.rodzaj === 'ciezkie';
    for (let k = naRaz((r.ile * C.cykli * w) / D / razem, a, b, s, 81); k > 0; k--) {
      const nr = Math.floor(los01(a * 4099 + b, s, 83 + k) * 64), surowiec = !magazyn && los01(b, s, 85 + k) < C.surowiec;
      // z magazynu części do fabryki, z fabryki wyroby do magazynu, a bez magazynu do drugiej fabryki
      let dokad = surowiec ? b : najblizsze(G, b, magazyn ? R.fabryki : R.magazyny, 87); if (dokad < 0) dokad = najblizsze(G, b, R.fabryki, 88 + (s & 7));
      const skad = surowiec ? a : b;
      if (dokad >= 0 && skad !== dokad) ciezarowka(skad, dokad, nr, 'dostawa');
    }
  }
}

// ------------------------------------------------------------------------------------------------ karta

/** Opis pracy: [po co idzie, w drodze tam, na miejscu, w drodze z powrotem]. Klucz: rodzaj i miejsce pracy, a gdy go nie ma — sam rodzaj. */
const OPISY = {
  pierscien: ['do naprawy', 'Idzie naprawić usterkę', 'Naprawia usterkę', 'Wraca z naprawy'],
  'kapsula/chorzy': ['do pacjenta', 'Idzie do pacjenta w domu', '', 'Wraca od pacjenta'],
  'kapsula/nauka': ['z uczniem', 'Odprowadza ucznia do domu', '', 'Wraca do szkoły'],
  'kapsula/zielen': ['z kwiatami', 'Niesie kwiaty pod domy', '', 'Wraca do parku'],
  kapsula: ['dla gości hotelu', 'Załatwia sprawunki gości hotelu', '', 'Wraca do hotelu'],
  nosiciel: ['z zakupami', 'Niesie zakupy do domu', 'Oddaje zakupy', 'Wraca po następną paczkę'],
  'smukly/biurowa': ['z dokumentami', 'Niesie dokumenty', '', 'Wraca do biura'],
  'smukly/handlowa': ['ze zleceniem', 'Niesie zamówienie ze sklepu', '', 'Wraca do sklepu'],
  'smukly/hotel': ['po gości', 'Idzie po gości hotelu', '', 'Wraca do hotelu'],
  smukly: ['z zaproszeniami', 'Roznosi zaproszenia do kasyna', '', 'Wraca do kasyna'],
  ladowacz: ['z paletami', 'Niesie paletę', 'Przenosi palety', 'Wraca po następną paletę'],
  przemyslowy: ['z kadziami', 'Niesie kadź', 'Przenosi kadzie', 'Wraca po następną kadź'],
  dzwigowy: ['z kontenerami', 'Niesie kontener', 'Przestawia kontener', 'Wraca po następny kontener']
};
/** Etap pracy robota: 0 — w drodze tam, 1 — na miejscu, 2 — z powrotem. */
export const ETAP = Object.freeze({ tam: 0, naMiejscu: 1, zPowrotem: 2 });
/** Karta robota `d` na etapie `etap`: { kto, rodzaj, poCo, robi }. Numer to baza albo zakład i jego własny, zawsze ten sam. */
export function opisRobota(d, etap) {
  const Rb = ROBOTY[d.rodzaj], O = OPISY[`${Rb.id}/${d.praca}`] || OPISY[Rb.id], dom = (d.zPowrotem ? d.dokad : d.skad) % 100;
  return { kto: `${Rb.jak === 'mech' ? 'Mech' : 'Robot'} ${Rb.nazwa} ${dom}-${(d.nr * 13) % 900 + 100}`, rodzaj: Rb.nazwa, poCo: etap === ETAP.zPowrotem ? 'z powrotem' : O[0], robi: O[1 + etap] || O[1] };
}
