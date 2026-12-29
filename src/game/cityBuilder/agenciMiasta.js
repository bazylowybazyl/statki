// City builder — AGENCI MIASTA: spina podróże (`agenciPodroze.js`), jazdę (`agenciJazda.js`) i gospodarkę. Projekt i etapy:
// `docs/PLAN-agenci-miasta.md`. Czysty JS (przeglądarka, worker, Node), bez three, DOM i Math.random: to samo miasto i ten sam czas
// dają ten sam ruch.
//
//   const M = utworzAgentow({ czas: G.czas, siecOsiedla, wysokosc, dach });
//   krokAgentow(M, dt, G, miasto);        // po `krokGospodarki`; dt — sekundy czasu gry; sam wypełnia M.bufor (`agenciBufor.js`)
//   opisAgenta(M, G, numer);              // klik (`agenciOpis.js`): kto, skąd, dokąd, po co, ile zostało, spóźnienie, trasa
//
// ZEGAR: `M.czas` to czas gospodarki (`G.czas`), a pora doby idzie z zegara miasta (`G.godzina`), tego samego, który przesuwa Słońce.
//
// PODRÓŻ AUTEM ma trzy części: z garażu drogą osiedla do ulicy (`M.wew`, miejsce na torze), ulicami (`M.A`, pełna jazda na pasach) i od wjazdu
// pod dom. Budynek bez drogi wewnętrznej wyjeżdża prosto na ulicę. Numer i miejsce w buforze są te same przez całą podróż. Piesi i roboty
// z chodnika (`M.piesi`) oraz latający (`M.loty`) mają całą drogę policzoną przy starcie, a mech (`M.prace`, `M.wahadla`) chodzi po swoim placu, dopóki budowla stoi.
//
// CO WRACA DO GOSPODARKI: tylko czas przejazdu. Gospodarka liczy zwykły ruch sama (średnie prędkości klas), więc łącze dostaje dłuższy
// czas `T` dopiero wtedy, gdy auta jadą nim wolniej, i najwyżej `AGENCI.czasy.maks` razy. Z tego gospodarka sama liczy dojazdy,
// zadowolenie, zasięg sklepów i usług. Przez korek nikt nie traci pracy.
import { noweCzasy } from './gospodarkaBudowy.js';                             // pierwszy: gospodarka i rozrywka czytają się nawzajem
import { AGENCI, POJAZDY, NR_POJAZDU, ROBOTY, NR_ROBOTA, ZAPAS_ROBOTA, KLASA, GRUPA, MODEL_LUDZI, ILE_LUDZI, los01 } from './agenciLiczby.js';
import { utworzSiecPasow, dojscie } from './agenciSiec.js';
import { BUDOWLE } from './budowleBudowy.js';
import { polSzerokosci } from './katalogBudowy.js';
import { rodzajKrawedzi } from './poziomyDrog.js';
import { jedzNaKolach } from './agenciKola.js';
import { utworzJazde, krokJazdy, zlecWyjazd, mozeWyjechac, przejmijAuto, koncowki, koncowkiLacznikow, czasUlicami, punktBramy, wybierzStrone, STAN, pozaAuta, celAuta, naTorzeBudowy, pasBramy, pasWyjazdu, swiatlaAuta, ukryte, trasaAuta, przepiszPostoj, skieruj } from './agenciJazda.js';
import { utworzPlan, policzPlan, noweWyjazdy, koniecPodrozy, nrCelu, sekundaDoby } from './agenciPodroze.js';
import { utworzPieszych, chodnikami, trasaZ, wObieStrony, kursPracy, wCytadeli, krokPieszych, pozaPieszego, kursPasow, tempo, utworzTlok, doTloku, rozsun, utworzObok, wyczyscObok, dopiszObok, przepuscAuta, ktosIdzie } from './agenciPiesi.js';
import { utworzOsiedle, wjazdyBudynku, podBrama, wjazdyZMiejsca, miejsceNaSieci, zastawia, torAuta, torPostoju, torOdjazdu, musiObrocic, dojsciePieszego, dojscieWewnatrz, pozaNaTorze, celNaTorze, predkoscToru } from './agenciOsiedla.js';
import { trasaLotu, trasaWprost, pozaLotu, zwolnijLot } from './agenciLot.js';
import { dojechala } from './agenciSluzby.js';
import { PLAC } from './agenciRoboty.js';
import { ETAP_WOZU, postaw, krokPostojow, wypelnijPostoje, omin } from './agenciPostoj.js';
import { pilnujBudow, krokBudow, naStanowiskoBudowy, startZBliska, noweMiejsca, odjezdzaZBudowy, maKontener } from './agenciBudowa.js';
import { wozOdjechal } from './pozaryMiasta.js';
import { trasyPlacu, utworzWahadlo, stanWahadla, pozaWahadla, miejscaPracy, utworzPrace, krokPracy, ladunekNaZiemi } from './agenciPlac.js';
import { kotwica } from './gospodarkaDojazdy.js';
import { POLA, utworzBufor, zajmij, zwolnij, nowyStan, wpisz, schowaj, GDZIE_JEST, CZYNNOSC, SW } from './agenciBufor.js';

/** Co ile sekund przejazdy do pracy liczą się od nowa z ludzi gospodarki. */
const CO_PLAN = 10;
/** Co ile sekund odświeżają się place mechów i po jakim czasie zapomina się plac budowy, na który nikt nie jedzie. */
const CO_PLAC = 5, PLAC_STARY = 1200;
/** Mechy przyjęte przez użytkownika (2026-12-28). Dźwigowy i Budowlany dostają nowe kadłuby. */
const MECHY = Object.freeze(['ladowacz', 'przemyslowy']);

/**
 * Nowy ruch. `czas` — czas gospodarki w tej chwili (`G.czas`; bez niego weźmie się z pierwszego kroku). `siecOsiedla(klucz)` — sieć dróg wewnętrznych
 * strefy (`drogiOsiedla` z `drogiOsiedli.js`; dla tych samych budynków ten sam obiekt) albo null. `wysokosc(x, y)` — teren pod miastem [m],
 * `dach(b)` — bezwzględna wysokość lądowiska na budynku `b` z gospodarki; bez nich miasto leży płasko. `ladowiska(b, plyty)` — [[x, y, z], …] płyt stacji aut latających,
 * gdy strona stawia ją inaczej niż model (domyślnie `AGENCI.przejazdy.taksowka.plyty` obrócone jak budowla, od wysokości terenu). `przejazdy` — inna tabela rodzajów,
 * a `przesiadka(G, i)` — null albo { rodzaj, a, b } dla człowieka `i` zamiast wyboru gospodarki (testy i próby nowych rodzajów).
 * `mechy` — które mechy pracują: nazwy z `ROBOTY`, true — wszystkie (próby), false — żaden. `podloga(b)` — wysokość podłogi budynku `b` ze stanu miasta (`podlogaBudynku.js`),
 * bez niej plac leży na terenie. `bufor` — false w obliczeniach bez obrazu.
 */
export function utworzAgentow({ czas = null, siecOsiedla = null, wysokosc = null, dach = null, ladowiska = null, przejazdy, przesiadka = null, mechy = MECHY, podloga = null, bufor = true } = {}) {
  return { mechy: new Set(mechy === true ? Object.values(ROBOTY).filter((r) => r.jak === 'mech').map((r) => r.id) : mechy || []), podloga, prace: new Map(), budowy: [], zamkniete: new Map(), podBramami: new Map(), naChodniku: [], ladowiska, bufor: bufor ? utworzBufor() : null, nr: 0, loty: [], wysokosc, dach, siecOsiedla, osiedla: new Map(), wew: [], wolneW: [], bramy: new Map(), czas, reszta: 0, sekunda: 0, polnoc: 0, S: null, A: null, P: utworzPlan({ przejazdy, przesiadka }), siecG: null, T0: null, dojscia: [], kot: [], planOd: -1e9, czasyOd: 0, piesi: [], Z: null, nowe: [], wezly: null, krawedzie: null, wynik: { zmianaCzasow: 0, najwolniej: 1 }, spacery: new Map(), boki: new Map(), jada: new Map(), miasto: null, G: null, obok: utworzObok(), tlok: utworzTlok(), plyty: new Map(), wahadla: new Map(), postoje: [], gasza: [], wersjaDrog: 0, noweSpacery: 0, czekaja: [] };
}

/** Krok ruchu o `dt` s czasu gry po kroku gospodarki `G`. */
export function krokAgentow(M, dt, G, miasto) {
  if (!G.siec) return;
  if (M.S === null) { wozyDuchy(G); M.czas ??= G.czas; M.sekunda = Math.floor(M.czas); M.polnoc = M.sekunda - sekundaDoby(G, M.sekunda); }
  M.miasto = miasto; M.G = G;
  if (M.siecG !== G.siec) nowaSiec(M, G, miasto);
  G.agenciCzynni = true;                                                       // rozrywka nie liczy już drugi raz tłoku na drogach
  M.reszta += dt;
  const k = AGENCI.krok;
  while (M.reszta >= k - 1e-9) {
    M.reszta -= k; M.czas += k;
    const s = Math.floor(M.czas + 1e-6);
    if (s !== M.sekunda) { M.sekunda = s; sekunda(M, G, s); }
    krokJazdy(M.A);
    if (M.A.nrKroku % 2 === 0 && M.piesi.length) przyBramach(M, 2 * k);
    krokPieszych(M.A, M.piesi, M.czas, k);
    if (M.A.skonczone.length) odbierz(M, G);
    krokOsiedli(M, k, G);
    if (M.budowy.length) krokBudow(M, k);
    if (M.postoje.length) krokPostojow(M, G, k, (p) => powrotZPostoju(M, G, p), (p) => odjazd(M, G, p));
    if (M.bufor) wypelnij(M);                                                  // każdy krok: omijanie i tłok narastają w czasie, więc nie mogą zależeć od długości klatki
  }
}

/** Nowy ruch na mieście, w którym już się pali: wozy z poprzedniego nie istnieją, więc ogień prosi o nie od nowa. */
function wozyDuchy(G) { for (const p of G.pozary?.lista || []) for (const w of [...p.droga, ...p.stoja]) if (w.agent) wozOdjechal(G, p.nr, w.stacja); }
/** Budynek o numerze `nr`, a od `PLAC` plac budowy, którego gospodarka jeszcze nie zna; null — już go nie ma. */
const budynek = (M, G, nr) => (nr >= PLAC ? M.P.place.get(nr) : G.B[nr]) || null;

/** Auto ze zlecenia `z` stoi przed chodnikiem: patrzy, czy ktoś nie idzie przez bramę, a po kilku sekundach czekania następni piesi stają. */
function wyjezdza(M, z) {
  const { A, obok } = M, o = z.pas || (z.pas = pasWyjazdu(A, z, POJAZDY[z.typ].dl)), ktos = ktosIdzie(obok, o);
  if (!ktos) { z.pieszy = 0; z.pieszyOd = 0; return; }
  z.pieszy = A.czas + 0.3; z.pieszyOd = z.pieszyOd || A.czas;
  if (A.czas - z.pieszyOd > 4) dopiszObok(obok, o[0], o[1], o[2], 0, o[3], o[4], true);
}
/** Piesi stają przed bramą, w którą auto zaraz skręci, a auto nie wyjeżdża z bramy, przez którą ktoś idzie. */
function przyBramach(M, dt) {
  const { A, obok } = M;
  wyczyscObok(obok, M.piesi, M.czas);
  for (let i = 0; i < A.maks; i++) {
    if (A.stan[i] === STAN.wolne) continue;
    if (pasBramy(A, i, _o)) dopiszObok(obok, _o[0], _o[1], _o[2], 0, _o[3], _o[4], true);
    if (A.stan[i] !== STAN.jazda) { const P = POJAZDY[A.typ[i]]; pozaAuta(A, i, _o); dopiszObok(obok, _o[0], _o[1], _o[3], A.v[i], P.dl, P.szer); }
  }
  for (const z of A.czekaja) if (z.skad !== 'port' && !z.skad.ulica) wyjezdza(M, z);
  for (const c of M.wew) if (c && c.doUlicy && !c.zlecone && c.T.L - c.s < 8) wyjezdza(M, c.z);
  for (const c of M.wew) if (c && !c.dane.naMiejscu) { const P = POJAZDY[c.typ]; pozaNaTorze(c.T, c.s, P.dl, P.osie, _o); dopiszObok(obok, _o[0], _o[1], _o[3], c.v, P.dl, P.szer); }
  // dźwigowy pracuje na chodniku: kto jest w strefie, wychodzi, a następni czekają na jej brzegu
  for (const { zamkniety, miejsce: { strefa: Z } } of M.budowy) if (zamkniety) dopiszObok(obok, Z.x, Z.y, Z.kurs, 0, Z.dl, Z.szer, true, true);
  przepuscAuta(obok, M.piesi, M.czas, dt);
}
/** Raz na sekundę: piesi na miejscu, plan, nowe wyjazdy, czasy dla gospodarki. */
function sekunda(M, G, s) {
  const { P } = M;
  M.polnoc = s - sekundaDoby(G, s);
  for (const l of [M.piesi, M.loty]) for (let q = l.length - 1; q >= 0; q--) if (l[q].koniec <= s) { koniec(M, l[q].dane, s, G); l[q] = l[l.length - 1]; l.pop(); }
  // pierwszy plan miasta poznaje od razu dużo spacerów, potem po kilka na sekundę
  M.noweSpacery = M.spacery.size ? 8 : 400;
  P.miesci = (nr, typ) => miesciSie(M, G, nr, typ);
  P.dojdzie = (a, b, ile) => dojdzie(M, G, a, b, ile);
  P.wozy = { prognoza: (a, b) => prognozaWozu(M, G, dojscieBudynku(M, G, a), b), wracajacy: (sluzba, cel) => wracajacyWoz(M, G, sluzba, cel), skieruj: (w, pola) => skierujWoz(M, w, pola) };
  if (s - M.planOd >= CO_PLAN) { M.planOd = s; policzPlan(P, G, s); }
  M.nowe.length = 0;
  noweWyjazdy(P, G, s, M.nowe, M.miasto);
  if (s % CO_PLAC === 0) plac(M, G, s);
  if (M.budowy.length) pilnujBudow(M);
  let k = 0;
  for (const c of M.czekaja) if (c.kiedy > s) M.czekaja[k++] = c; else M.nowe.push(c.d);
  M.czekaja.length = k;
  for (const d of M.nowe) wyslij(M, G, d, s);
  if (s - M.czasyOd >= AGENCI.czasy.co) { M.czasyOd = s; oddajCzasy(M, G); }
}

/** Mechy na placach: przybywają z nową budowlą, a znikają z nią albo gdy stanie bez prądu i załogi. Przy okazji wypadają stare place budowy. */
function plac(M, G, s) {
  const byly = new Set(M.wahadla.keys());
  praceMechow(M, G);
  for (let i = 0; M.mechy.has('dzwigowy') && i < G.B.length; i++) {
    const b = G.B[i];
    if (!b || b.plac || (i && !(b.typ === 'usluga' && AGENCI.plac.trasy[b.kl]))) continue;
    trasyPlacu(b, i, M.S.stan).forEach(({ kl, P }, nr) => {
      const id = `${b.id}/${kl}`;
      if (byly.delete(id)) return;
      const Q = naBudowli(M, b, P, AGENCI.plac.nad[i ? b.kl : 'cytadela']), dane = { skad: i, dokad: i, osob: 1, poCo: 'robot', grupa: 'roboty', rodzaj: NR_ROBOTA.dzwigowy, typ: NR_ROBOTA.dzwigowy, nr };
      rusza(M, dane, KLASA.robot, NR_ROBOTA.dzwigowy);
      M.wahadla.set(id, { dane, W: utworzWahadlo(Q, Q[0][2], i * 64 + nr) });
    });
  }
  for (const id of byly) { const { slot } = M.wahadla.get(id).dane; if (slot >= 0) zwolnij(M.bufor, slot); M.wahadla.delete(id); }
  for (const [nr, q] of M.P.place) if (s - q.od > PLAC_STARY) { M.P.place.delete(nr); M.P.placeId.delete(q.id); }
}
/**
 * Mechy na placach fabryk i magazynu: tyle, ile robotów gospodarka postawiła w budynku. Mech zostaje, dopóki stoi budynek; gdy zakład nie pracuje (bez prądu, robotów albo w pożarze),
 * kończy turę i czeka. Ładunki są agentami z numerem i ziarnem swojego mecha: od ziarna zależy odcień, więc przy zamianie z niesionego na leżący nic się nie zmienia.
 */
function praceMechow(M, G) {
  const byly = new Set(M.prace.keys()), { stan } = M.miasto, B = M.bufor;
  if (M.mechy.size) for (const lista of [stan.budynki, stan.budowle]) for (const w of lista || BRAK) {
    const miejsca = miejscaPracy(w);
    if (!miejsca.length) continue;
    const i = G.mapa.get(w.id), b = G.B[i];
    if (!b || b.plac) continue;
    const podloga = M.podloga ? M.podloga(w) : M.wysokosc ? M.wysokosc(w.x, w.y) : 0, czynny = b.prad && !b.zamkniety;
    miejsca.forEach((p, k) => {
      if (!M.mechy.has(p.rodzaj)) return;
      const id = [w.id, k, w.wariant, w.x, w.y, w.obrot].join('/'), jest = M.prace.get(id), pracuje = czynny && k < b.roboty;
      if (jest) { byly.delete(id); jest.z = podloga + p.nad; jest.stoi = !pracuje; return; }              // teren pod placem mógł się zmienić
      if (!pracuje) return;
      const nr = NR_ROBOTA[p.rodzaj], rzecz = AGENCI.pracaMecha[p.rodzaj].ladunek, dane = { skad: i, dokad: i, osob: 1, poCo: 'robot', grupa: 'roboty', rodzaj: nr, typ: nr, nr: k }, W = utworzPrace(p, w, i * 64 + 32 + k);
      W.obieg0 = Math.floor((M.czas + W.faza) / W.okres);                                   // droga liczy się od dziś, inaczej po wielu dobach brakłoby jej cyfr
      B?.wolne.sort((x, y) => y - x);                                                       // mech dostaje niższe miejsce niż jego ładunki, więc strona, szukając numeru, trafia na niego
      rusza(M, dane, KLASA.robot, nr);
      M.prace.set(id, { dane, W, z: podloga + p.nad, stoi: false, ladunki: W.ladunki.map(() => (B ? zajmij(B, { klasa: KLASA.robot, grupa: GRUPA.roboty, cel: nrCelu(dane), model: rzecz, rodzaj: rzecz, ziarno: B.ziarno[dane.slot], numer: dane.numer }) : -1)) });
    });
  }
  for (const id of byly) { const { dane, ladunki } = M.prace.get(id); if (B) for (const s of [dane.slot, ...ladunki]) zwolnij(B, s); M.prace.delete(id); }
}
/** Punkty z modelu budowli `b` ([[x, y, wysokość], …] od środka działki i nad jej gruntem) w metrach miasta. `nad` — wspólna wysokość, gdy punkty jej nie mają. */
function naBudowli(M, b, P, nad = 0) {
  const Q = P.map(([x, y, h = nad]) => [x, y, h]);
  if (M.ladowiska) return M.ladowiska(b, Q);
  const w = (M.miasto.stan.budowle || BRAK).find((e) => e.id === b.id), c = Math.cos(w?.obrot || 0), s = Math.sin(w?.obrot || 0), z = M.wysokosc ? M.wysokosc(b.x, b.y) : 0;
  return Q.map(([x, y, h]) => [b.x + x * c - y * s, b.y + x * s + y * c, z + h]);
}

/** Osiedle budynku `nr`: sieć dróg wewnętrznych jego strefy podłączona do ulic; null — budynek stoi prosto przy ulicy. */
function osiedle(M, G, nr) {
  // po przebudowie strefy dom zostaje pod starym id, dlatego strefę bierze się z rekordu, a nie z początku id
  const b = nr ? budynek(M, G, nr) : null, klucz = b && M.siecOsiedla ? b.klucz : null, D = klucz ? M.siecOsiedla(klucz) : null;
  if (!D || !D.budynki[b.id]) return null;
  let o = M.osiedla.get(klucz);
  if (!o || o.D !== D || o.S !== M.S) { o = utworzOsiedle(D, M.S); o.S = M.S; M.osiedla.set(klucz, o); }
  return o;
}
/** Numer bramy osiedla: miejsce wyjazdu na ulicę. */
const nrBramy = (doj) => doj.odc * 4096 + Math.round(doj.s);
/** Którędy auto wyjedzie z budynku `nr` (albo do niego wjedzie): [{ doj — miejsce na ulicy, t — sekundy w osiedlu i w kolejce do wyjazdu, o, q }]. */
function warianty(M, G, nr, d, k, wyjazd) {
  const o = d === 'port' ? null : osiedle(M, G, nr), l = o ? wjazdyBudynku(o, budynek(M, G, nr).id, 'auto') : [];
  if (l.length) return l.map((q) => ({ doj: wyjazd ? q.wyjazd : q.wjazd, t: q.L / AGENCI.osiedle.v + (wyjazd ? (M.bramy.get(nrBramy(q.wyjazd))?.length || 0) * AGENCI.brama.kolejka : 0), o, q }));
  return [d, ...(d === 'port' ? [] : wjazdyZBoku(M, G, nr))].map((w) => { const doj = wjazd(M, G, nr, w, k); return { doj, t: wyjazd || w === 'port' ? 0 : (M.jada.get(doj.odc) || 0) * AGENCI.tlokWjazdu, o: null, q: null }; });
}
const BRAK = Object.freeze([]);
/** Dojścia wielkiej budowli `nr` z ulic po bokach i z tyłu (front daje `dojscieBudynku`). Bez nich cały stadion widzów wjeżdża jednym pasem. */
function wjazdyZBoku(M, G, nr) {
  const b = budynek(M, G, nr), R = b.r >= AGENCI.wielka ? BUDOWLE[b.kl] : null;
  if (!R) return BRAK;
  let l = M.boki.get(b.id);
  if (l) return l;
  const { wezly: W, krawedzie: K } = M.S.stan, q = (M.miasto.stan.budowle || BRAK).find((w) => w.id === b.id), front = dojscieBudynku(M, G, nr), naj = new Map();
  if (q) {
    const co = Math.cos(q.obrot), si = Math.sin(q.obrot);
    K.forEach((k, e) => {
      const o = k ? M.S.odcKraw[e] : -1;
      if (o < 0 || o === front.odc || M.S.odcinki[o].rondo || k.klasa === 'autostrada' || rodzajKrawedzi(W, k) !== 0) return;
      const A = W[k.a], B = W[k.b], dx = B.x - A.x, dy = B.y - A.y, t = Math.max(0, Math.min(1, ((q.x - A.x) * dx + (q.y - A.y) * dy) / (dx * dx + dy * dy || 1))), x = A.x + dx * t - q.x, y = A.y + dy * t - q.y;
      // tylko ulica naprzeciw ściany; róg działki i ulica za sąsiednim domem się nie liczą
      const u = Math.abs(x * co + y * si) - R.dl / 2, v = Math.abs(y * co - x * si) - R.gl / 2, od = Math.max(u, v), m = naj.get(o);
      if (Math.min(u, v) > -10 || od > polSzerokosci(k.klasa) + AGENCI.przyScianie || (m && m.od <= od)) return;
      naj.set(o, { od, e, t, lewa: dx * (q.y - A.y) - dy * (q.x - A.x) >= 0 });
    });
  }
  l = [...naj.values()].map((m) => dojscie(M.S, m.e, m.t, m.lewa)).filter(Boolean);
  M.boki.set(b.id, l);
  return l;
}

/** Podróżny dostaje numer i miejsce w buforze, stałe do końca podróży (także gdy gracz przebuduje drogi). */
function rusza(M, d, klasa, model) {
  if (d.wDrodze) return;
  d.wDrodze = true; d.torW = null; d.numer = ++M.nr; d.start = M.czas;
  // to samo ziarno co dzień: ten sam lakier i twarz tej samej osoby
  const ziarno = Math.floor(los01(d.dom ?? d.skad, (d.praca ?? 7) * 4096 + d.nr, 91) * 4294967295) >>> 0;
  d.slot = M.bufor ? zajmij(M.bufor, { klasa, grupa: GRUPA[d.grupa] ?? (d.gosc ? GRUPA.goscie : GRUPA.ludzie), cel: nrCelu(d), model: d.rodzaj ? ZAPAS_ROBOTA(d.rodzaj) : model < 0 ? MODEL_LUDZI + (ziarno % ILE_LUDZI) : model, ziarno, numer: d.numer, rodzaj: d.rodzaj || d.wyglad || 0, ladunek: d.ladunek || 0 }) : -1;
}
/** Podróż `d` jedzie do wjazdu wariantu `y`: następni liczą ją jako tłok przy tej ulicy. */
function doWjazdu(M, d, y) { if (y.doj === 'port') return; d.wjazd = y.doj.odc; d.wjazdW = M.wersjaDrog; M.jada.set(d.wjazd, (M.jada.get(d.wjazd) || 0) + 1); }
/** Podróż `d` nie jedzie już do swojego wjazdu: następni nie liczą jej jako tłoku. */
function juzWjechal(M, d) { if (d.wjazd >= 0) { if (d.wjazdW === M.wersjaDrog) M.jada.set(d.wjazd, M.jada.get(d.wjazd) - 1); d.wjazd = -1; } }
/** Koniec podróży: miejsce w buforze jest wolne, ludzie są u celu. */
/** Czy wóz typu `typ` zmieści się na placu budynku `nr`. Mała fabryka ma za bramą mniej miejsca (`glab` m), niż mierzy ciężarówka albo autobus. */
function miesciSie(M, G, nr, typ) {
  const { dl } = POJAZDY[typ], b = dl > 8 && nr ? budynek(M, G, nr) : null, a = b?.klucz && M.siecOsiedla ? M.siecOsiedla(b.klucz)?.budynki[b.id]?.auto : null;
  return !(a?.glab < dl);
}
/** Drogi ciężarówki pod bramę małej fabryki `nr`, jak w `warianty`: tam staje przy krawężniku. Pusto — nie ma jak podjechać i odjechać bez zawracania. */
function podBrame(M, G, nr, typ) { const o = osiedle(M, G, nr); return o ? podBrama(o, budynek(M, G, nr).id, POJAZDY[typ].dl).map((q) => ({ doj: q.wjazd, t: q.L / AGENCI.osiedle.v, o, q })) : []; }
/** Dokąd dojedzie podróż `d` do budynku z dojściem `doj`. */
const cele = (M, G, d, doj) => { const l = d.staje ? podBrame(M, G, d.dokad, d.typ) : []; return l.length ? l : warianty(M, G, d.dokad, doj, d.nr, false); };
/**
 * DŁUGI WÓZ (ciężarówka, autobus) nie mieści się za bramą małej fabryki. Ciężarówka staje przed nią przy krawężniku, najwyżej jedna naraz, i wraca, skąd przyjechała. Towar z małej fabryki odbiera wóz
 * z drugiego końca, więc żaden nie pojawia się na ulicy znikąd. Gdy nie ma jak podjechać albo ktoś tam już stoi, jedzie dostawczy, a z ludźmi busik.
 */
function dobierzWoz(M, G, d) {
  if (d.sygnal || d.budowa || d.staje || d.pieszo || d.lot) return;
  const tu = miesciSie(M, G, d.skad, d.typ), tam = miesciSie(M, G, d.dokad, d.typ), nr = tu ? d.dokad : d.skad;
  if (tu && tam) return;
  if (d.typ !== NR_POJAZDU.ciezarowka || !(tu || tam) || d.zPowrotem || d.wDrodze || M.podBramami.has(nr) || !podBrame(M, G, nr, d.typ).length) { d.typ = NR_POJAZDU.dostawczy; return; }
  if (!tu) { d.skad = d.dokad; d.dokad = nr; d.odbiera = true; }
  d.staje = true; d.postoj = d.wraca || AGENCI.roboty.rozladunek; d.wraca = 0; M.podBramami.set(nr, d);
}
function koniec(M, d, s, G = null, udana = true) {
  if (d.staje) M.podBramami.delete(d.dokad);
  if (d.sygnal && d.lot && d.wDrodze && G && !d.naMiejscu) dojechala(G, d, s);    // karetka lotnicza ląduje na dachu, a wozy stają na ulicy (`postawWoz`)
  if (d.wDrodze && d.slot >= 0) zwolnij(M.bufor, d.slot);
  juzWjechal(M, d);
  d.wDrodze = false; d.slot = -1;
  koniecPodrozy(M.P, d, s, udana, M.G);
}

const KONCE = ['skad', 'dokad'];
/** Podróż rusza: lotem, pieszo albo autem z garażu. */
function wyslij(M, G, d, s) {
  // plac budowy, na którym budynek już stanął
  for (const k of KONCE) if (d[k] >= PLAC) { const nr = G.mapa.get(M.P.place.get(d[k])?.id); if (G.B[nr]) d[k] = nr; }
  dobierzWoz(M, G, d);
  const naBudowe = naStanowiskoBudowy(d), a = dojscieBudynku(M, G, d.skad), b = naBudowe ? d.budowa.B.miejsce.dokad : dojscieBudynku(M, G, d.dokad), A = M.A;
  if (!a || !b || (naBudowe && d.budowa.B.brakMiejsca)) { koniec(M, d, s, null, false); return; }
  if (naBudowe && d.budowa.zBliska) { rusza(M, d, KLASA.pojazd, d.typ); zlecWyjazd(A, zlecenie(M, d, { ulica: startZBliska(d.budowa) }, naStanowisko(d)[0])); return; }
  if (d.lot && wyslijLotem(M, G, d, a, b, s)) return;
  if (POJAZDY[d.typ]?.lata) d.typ = NR_POJAZDU.limuzyna;                       // nie ma jak lecieć: jedzie
  if (d.pieszo) { if (wyslijPieszo(M, G, d, s)) return; if (POJAZDY[d.typ]?.chodzi) { koniec(M, d, s, null, false); return; } d.pieszo = false; }
  const od = warianty(M, G, d.skad, a, d.nr, true), doo = naBudowe ? naStanowisko(d) : cele(M, G, d, b);
  let x = od[0], y = doo[0];
  if (od.length * doo.length > 1) { let naj = Infinity; for (const p of od) for (const q of doo) { const t = p.t + q.t + czasUlicami(A, p.doj, q.doj); if (t < naj) { naj = t; x = p; y = q; } } }
  // przed bramą stoi już długa kolejka: lepiej poczekać w budynku niż w aucie
  if (x.q && !d.wDrodze && (M.bramy.get(nrBramy(x.doj))?.length || 0) >= AGENCI.brama.najwiecej) { M.czekaja.push({ d, kiedy: s + AGENCI.brama.czeka + ((d.nr + d.skad) % 5) }); return; }
  rusza(M, d, d.rodzaj ? KLASA.robot : KLASA.pojazd, d.typ);
  const z = zlecenie(M, d, x.doj, y);
  if (!x.q) { zlecWyjazd(A, z); return; }
  // strona wyjazdu zapada teraz, bo od niej zależy koniec toru
  const c = wybierzStrone(A, z, M.bramy.get(nrBramy(x.doj))?.length || 0), dl = POJAZDY[d.typ].dl;
  z.lewy = c ? c.q : 0;
  const T = torAuta(x.o, x.q, true, punktBramy(A, z, dl), dl);
  wOsiedlu(M, { doUlicy: true, nr: z.nr, dane: d, typ: d.typ, dl, T, s: Math.min(dl, T.L - 1), v: 0, droga: 0, z, zlecone: false, brama: nrBramy(x.doj) });
}
/** Dojście dla wozu, który stanie przy krawężniku: woli stronę budynku. */
const doPostoju = (doj) => ({ ...doj, naDrugiej: AGENCI.postoj.naDrugiej });
/** Ile wozów na sygnale stoi albo jedzie już na drogę osiedla przed budynek `nr`: następny musi się za nimi zmieścić, inaczej staje przy krawężniku. */
function wozyWOsiedlu(M, nr) {
  let n = 0;
  for (const p of M.postoje) if (!p.ulica && p.dane.dokad === nr) n++;
  for (const c of M.wew) if (c?.stanie && c.dane.dokad === nr) n++;
  for (const i of M.A.naSygnale) { const d = M.A.dane[i]; if (d.cel && d.dokad === nr) n++; }
  for (const z of M.A.czekaja) if (z.sygnal && z.dane.cel && z.dane.dokad === nr) n++;
  return n;
}
/** Gdzie stanie wóz podróży `d` na sygnale, gdy pojedzie wariantem `y`: { cel — wariant drogą osiedla albo null, park — przy krawężniku, dokad — dojście dla jazdy }. */
function gdzieStanie(M, d, y) {
  const { dl } = POJAZDY[d.typ], wSrodku = !!y.q && y.q.L > dl + AGENCI.postoj.podjazd[1] + 1 + wozyWOsiedlu(M, d.dokad) * (dl + 2.5), park = !wSrodku && y.doj !== 'port';
  return { cel: wSrodku ? y : null, park, dokad: park ? doPostoju(y.doj) : y.doj };
}
/** Jedyny wariant wozu z kontenerem: jego stanowisko przed domem. */
const naStanowisko = (d) => [{ doj: d.budowa.B.miejsce.dokad, t: 0, o: null, q: null }];
/** Zlecenie jazdy podróży `d` z miejsca `skad` do wariantu `y` z `warianty`. Wóz na sygnale staje na miejscu tak, żeby było go widać, a nie w garażu. */
function zlecenie(M, d, skad, y) {
  const { cel, park, dokad } = d.sygnal || d.staje ? gdzieStanie(M, d, y) : { cel: y.q ? y : null, park: naStanowiskoBudowy(d), dokad: y.doj };
  d.cel = cel; doWjazdu(M, d, y);
  return { skad, dokad, typ: d.typ, ziarno: (d.dom ?? d.skad) * 977 + d.dokad * 31 + d.nr, dane: d, sygnal: !!d.sygnal, park, od: 0, proba: 0, nr: d.numer, koniec: false, lewy: -1, pas: null, pieszy: 0, pieszyOd: 0 };
}

// ------------------------------------------------------------------------------------------------ wozy na miejscu

/** Wóz podróży `d` stanął w pozie `q`. */
function postawWoz(M, G, d, typ, droga, q) {
  // staje tak, jak dojechał na kołach, a nie równo na torze
  const B = M.bufor, o = d.slot * POLA;
  if (B && !d.budowa && !B.ukryty[d.slot] && !B.swiezy[d.slot]) q = { ...q, x: B.teraz[o], y: B.teraz[o + 1], kurs: B.teraz[o + 3] };
  juzWjechal(M, d); if (d.sluzba) dojechala(G, d, M.sekunda); postaw(M, d, typ, droga, q, budynek(M, G, d.dokad)); }
const _q = [0, 0, 0, 0, 0, 0];
/**
 * Gdzie na torze `T` drogi osiedla `O` stanie wóz długości `dl`: jak najbliżej budynku, ale nie na wozie, który już stoi albo tam jedzie, i najlepiej nie przed czyimś podjazdem.
 * → { s — droga przodu, x, y, kurs, dl }.
 */
function miejsceNaDrodze(M, O, T, dl, osie) {
  const inni = [...M.postoje.map((p) => ({ x: p.x, y: p.y, kurs: p.kurs, dl: POJAZDY[p.typ].dl })), ...M.wew.filter((c) => c?.stanie).map((c) => c.stanie)];
  const zawadza = (a, b) => { for (const i of [-1, 0, 1]) for (const k of [-1, 0, 1]) { const dx = a.x + Math.cos(a.kurs) * i * (a.dl / 3) - b.x - Math.cos(b.kurs) * k * (b.dl / 3), dy = a.y + Math.sin(a.kurs) * i * (a.dl / 3) - b.y - Math.sin(b.kurs) * k * (b.dl / 3); if (dx * dx + dy * dy < (a.dl / 6 + b.dl / 6 + 1.6) ** 2) return true; } return false; };
  let naj = null, koszt = Infinity;
  for (let s = T.L - 0.3; ; s -= 1) {
    s = Math.max(s, Math.min(dl + 0.6, T.L)); pozaNaTorze(T, s, dl, osie, _q);
    const w = { s, x: _q[0], y: _q[1], kurs: _q[3], dl }, k = T.L - s + (inni.some((q) => zawadza(w, q)) ? 1000 : zastawia(O, w, dl));
    if (k < koszt) { koszt = k; naj = w; }
    if (s <= dl + 0.6 || T.L - s > koszt) return naj;
  }
}
/** Ile sekund minie, zanim wóz z miejsca `skad` (dojście albo { ulica }) zacznie pracę przy budynku `nr`, i którym wariantem: { ile, y }. */
function najszybciej(M, G, skad, nr) {
  const cel = skad && budynek(M, G, nr) ? dojscieBudynku(M, G, nr) : null, [stale, razy] = AGENCI.sygnal.prognoza, naj = { ile: Infinity, y: null };
  if (cel) for (const y of warianty(M, G, nr, cel, 0, false)) { const ile = stale + razy * czasUlicami(M.A, skad, y.doj, true) + (y.q ? y.t : 0); if (ile < naj.ile) { naj.ile = ile; naj.y = y; } }
  return naj;
}
const prognozaWozu = (M, G, skad, nr) => najszybciej(M, G, skad, nr).ile;
/** Wóz służby `sluzba`, który wraca pusty ulicą i najszybciej dojedzie do budynku `nr`: { i — miejsce w jeździe, ile, y } albo null. */
function wracajacyWoz(M, G, sluzba, nr) {
  const { A } = M;
  let naj = null;
  for (let i = 0; i < A.maks; i++) {
    const d = A.dane[i];
    if (A.stan[i] !== STAN.jazda || !d.zPowrotem || d.sluzba !== sluzba || A.el[i] >= A.S.nP || !budynek(M, G, d.dokad)) continue;
    const w = najszybciej(M, G, { ulica: { e: A.el[i], s: A.s[i] } }, nr);
    if (w.ile < Infinity && (!naj || w.ile < naj.ile)) naj = { ...w, i };
  }
  return naj;
}
/** Wóz `w` z `wracajacyWoz` zawraca do nowego wezwania `pola`. Zwraca id jego stacji albo null, gdy właśnie wjeżdża na skrzyżowanie: spróbuje za sekundę. */
function skierujWoz(M, { i, y }, pola) {
  const { A } = M, d = A.dane[i], nowa = { ...d, ...pola }, g = gdzieStanie(M, nowa, y);
  if (!skieruj(A, i, g.dokad, g.park)) return null;
  juzWjechal(M, d);
  Object.assign(d, { pozar: 0 }, pola, { sygnal: true, zPowrotem: false, zawrocil: false, objazd: false, naMiejscu: false, skad: d.dokad, wraca: 30, cel: g.cel, start: M.czas });
  doWjazdu(M, d, y);
  return d.stacja;
}
/** Którędy wóz `p` wróci do swojej stacji i czy musi się najpierw obrócić: { y — wariant celu, o, q — wjazd osiedla, obrot }; null — nie ma dokąd albo którędy. */
function powrotZPostoju(M, G, p) {
  const d = p.dane, dom = budynek(M, G, d.skad), cel = dom && dojscieBudynku(M, G, d.skad);
  if (!cel) return null;
  let naj = null, nt = Infinity;
  const doo = warianty(M, G, d.skad, cel, d.nr, false), sprawdz = (skad, t0, reszta) => { for (const y of doo) { const t = t0 + y.t + czasUlicami(M.A, skad, y.doj); if (t < nt) { nt = t; naj = { y, skad, ...reszta }; } } };
  if (p.ulica) sprawdz({ ulica: p.ulica }, 0, { obrot: false }); else {
    // drogę powrotną liczy z miejsca, w którym stoi, a nie od podjazdu budynku
    const o = budynek(M, G, d.dokad) ? osiedle(M, G, d.dokad) : null, tu = o && miejsceNaSieci(o, p.x, p.y);
    for (const q of tu ? wjazdyZMiejsca(o, tu, true) : []) { const obrot = musiObrocic(o, q, p.kurs); sprawdz(q.wyjazd, q.L / AGENCI.osiedle.v + (obrot ? (d.staje ? 900 : 12) : 0), { o, q, obrot }); }
  }
  return naj;
}
/** Wóz `p` rusza z postoju do stacji. Zwraca zlecenie, dopóki czeka na miejsce na pasie, albo null, gdy już jedzie (albo nie ma jak wrócić i znika). */
function odjazd(M, G, p) {
  const { plan } = p, d = { ...p.dane, sygnal: false, staje: false, skad: p.dane.dokad, dokad: p.dane.skad, kiedy: M.sekunda, wraca: 0, zPowrotem: true, start: M.czas };
  if (d.budowa) odjezdzaZBudowy(d.budowa, d); else if (p.dane.staje) M.podBramami.delete(p.dane.dokad);
  if (!plan) { koniec(M, d, M.sekunda, null, false); return null; }
  const z = zlecenie(M, d, plan.skad, plan.y), dl = POJAZDY[p.typ].dl;
  z.droga = p.droga;
  if (p.ulica) { zlecWyjazd(M.A, z); return z; }
  const brama = nrBramy(z.skad), c = wybierzStrone(M.A, z, M.bramy.get(brama)?.length || 0);
  z.lewy = c ? c.q : 0;
  wOsiedlu(M, { doUlicy: true, zPostoju: true, nr: z.nr, dane: d, typ: p.typ, dl, T: torOdjazdu(plan.o, plan.q, p, punktBramy(M.A, z, dl), dl), s: dl, v: 0, droga: p.droga - dl, z, zlecone: false, brama });
  return null;
}
/**
 * Droga pieszo z budynku `nr` do `cel`: od drzwi ścieżkami do ulicy, chodnikiem i znowu ścieżkami, a w tym samym osiedlu wprost. { P: [[x, y, h, m], …]
 * albo null, L — metry, drzwi — czy kończy się przy ścianie, a nie na chodniku }. Pamiętana dla pary budynków, bo tą samą drogą chodzi codziennie po kilka osób.
 */
function drogaPieszo(M, G, nr, cel) {
  const kl = nr * 65536 + cel, oa = osiedle(M, G, nr), ob = osiedle(M, G, cel), m = M.spacery.get(kl);
  if (m && m.w === M.wersjaDrog && m.oa === oa && m.ob === ob) return m;
  const a = dojscieBudynku(M, G, nr), b = dojscieBudynku(M, G, cel), A = G.B[nr], B = G.B[cel];
  let P = oa && oa === ob ? dojscieWewnatrz(oa, A.id, B.id) : null, L = 0, drzwi = !!P;
  if (!P && a && b) {
    const naj = (o, id, dokad) => { let n = Infinity, w = null; for (const q of o ? wjazdyBudynku(o, id, 'drzwi') : []) { const v = o.D.wezly[o.wjazdy[q.wj].wezel], dx = v[0] - dokad.x, dy = v[1] - dokad.y, l = q.L + Math.sqrt(dx * dx + dy * dy); if (l < n) { n = l; w = q; } } return w; };
    const qa = naj(oa, A.id, B), qb = naj(ob, B.id, A), U = chodnikami(M.Z, qa ? qa.doj : a, qb ? qb.doj : b);
    drzwi = !!qb;
    P = U && [...(qa ? dojsciePieszego(oa, qa, true) : []), ...U, ...(qb ? dojsciePieszego(ob, qb, false) : [])];
  }
  if (P) for (let i = 1; i < P.length; i++) { const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1]; L += Math.sqrt(dx * dx + dy * dy); }
  const w = { w: M.wersjaDrog, oa, ob, P: P && L <= NAJDALEJ ? P : null, L: P ? L : Infinity, drzwi };
  if (M.spacery.size > 20000) M.spacery.clear();
  M.spacery.set(kl, w);
  return w;
}
/** Dłuższej drogi nikt nie przejdzie, więc nie ma po co pamiętać jej punktów [m]. */
const NAJDALEJ = Math.max(AGENCI.pieszoDo, AGENCI.roboty.doDomuDo);
/** Czy droga pieszo z `a` do `b` ma najwyżej `ile` metrów. Nowych par liczy się kilka na sekundę; do tego czasu (null) para jeździ, a po zmianie dróg chodzi jak dotąd. */
function dojdzie(M, G, a, b, ile) {
  const m = M.spacery.get(a * 65536 + b);
  if (!m || m.w !== M.wersjaDrog) { if (M.noweSpacery <= 0) return m ? m.L <= ile : null; M.noweSpacery--; }
  return drogaPieszo(M, G, a, b).L <= ile;
}
/** Pieszy rusza spod drzwi. Robot, który pracuje na widoku (`przyDrzwiach` s), ma jedną trasę tam i z powrotem. False — nie ma którędy albo jest za daleko. */
function wyslijPieszo(M, G, d, s) {
  const { P, L, drzwi } = drogaPieszo(M, G, d.skad, d.dokad), R = ROBOTY[d.rodzaj], los = los01(d.nr, d.skad, 47), start = s + (d.zwloka || 0), v = R ? R.v : tempo(los01(d.skad, d.dokad, d.nr));
  if (!P || (!R && L > AGENCI.pieszoDo)) return false;                          // robotowi drogę zmierzył już ten, kto go wysłał
  let T, praca = null;
  if (d.przyDrzwiach) {
    const Q = drogaPieszo(M, G, d.dokad, d.skad).P;
    if (!Q) return false;
    praca = { ...wObieStrony(P, Q, los, G.B[d.dokad], drzwi), czas: d.przyDrzwiach, zostalo: d.przyDrzwiach }; T = praca.T;
  } else T = trasaZ(P, los);
  rusza(M, d, R ? KLASA.robot : KLASA.pieszy, -1);
  M.piesi.push({ dane: d, T, start, v, i: 0, koniec: start + Math.max(4, T.L / v), praca, luz: 0.4 + 0.7 * los01(d.dokad, d.nr, 53), zn: 0, na: false, czeka: 0, stoi: false, stal: 0, x: 0, y: 0, dx: 0, dy: 0, doPasow: -1, pasy: -1, obokX: 0, obokY: 0, tlokX: 0, tlokY: 0, kursZn: -1, kursP: 0, zwrot: 0 });
  return true;
}
/** Lot z dachu na dach. False — ulice nie łączą tych miejsc, więc nie ma korytarza. */
function wyslijLotem(M, G, d, a, b, s) {
  if (d.kurs) return wyslijZPlyty(M, G, d, a, b, s);
  const teren = M.wysokosc || (() => 0), A = G.B[d.skad], B = G.B[d.dokad], dach = (q) => (M.dach ? M.dach(q) : teren(q.x, q.y) + AGENCI.lot.dach), q = { x: A.x, y: A.y, dach: dach(A) }, w = { x: B.x, y: B.y, dach: dach(B) }, T = d.sygnal ? trasaWprost(q, w, teren) : trasaLotu(M.Z, q, w, bramaLotu(M, a, B), bramaLotu(M, b, A));
  if (!T) return false;
  rusza(M, d, KLASA.pojazd, d.typ);
  M.loty.push({ dane: d, T, od: s, start: s, koniec: s + Math.ceil(T.czas) });
  return true;
}
/** Lądowiska stacji `nr`: { poz: [[x, y, z], …], wolna — od kiedy każda płyta jest pusta }. */
function plytyStacji(M, G, nr, plyty) {
  const b = G.B[nr];
  let q = M.plyty.get(b.id);
  if (q) return q;
  q = { poz: naBudowli(M, b, plyty), wolna: null };
  q.wolna = new Float64Array(q.poz.length);
  M.plyty.set(b.id, q);
  return q;
}
/** Lot między stacjami (`agenciStacje.js`, `jak: 'lot'`): auto stoi na płycie, gdy ludzie wsiadają, i po wylądowaniu, gdy wysiadają. Rezerwuje płyty na obu końcach. */
function wyslijZPlyty(M, G, d, a, b, s) {
  const C = M.P.stacje.rodzaje[d.kurs], P = plytyStacji(M, G, d.skad, C.plyty), Q = plytyStacji(M, G, d.dokad, C.plyty), naj = (w) => { let k = 0; for (let i = 1; i < w.length; i++) if (w[i] < w[k]) k = i; return k; };
  const i = d.plyta >= 0 ? d.plyta : naj(P.wolna), j = naj(Q.wolna), miejsce = (q) => ({ x: q[0], y: q[1], dach: q[2] }), T = trasaLotu(M.Z, miejsce(P.poz[i]), miejsce(Q.poz[j]), bramaLotu(M, a, G.B[d.dokad]), bramaLotu(M, b, G.B[d.skad]));
  if (!T) return false;
  // nowa wyjeżdża na płytę, gdy poprzednia odleci, i czeka na niej, aż zwolni się miejsce u celu; po wylądowaniu może jeszcze zabrać następnych, dlatego płyta jest zajęta także na
  // wsiadanie. Ta, która już stoi, odlatuje na czas, bo na jej miejsce leci następna: gdy u celu jest jeszcze zajęte, leci wolniej
  const wsiada = d.osob ? C.wsiada : 1, stoi = d.plyta >= 0, od = stoi ? s : Math.max(s, P.wolna[i]), start = stoi ? od + wsiada : Math.max(od + wsiada, Q.wolna[j] - T.czas), wolniej = (Q.wolna[j] - start) / T.czas;
  if (wolniej > 1) zwolnijLot(T, wolniej);
  const koniecL = Math.ceil(start + T.czas + C.postoj);
  P.wolna[i] = Math.max(P.wolna[i], start + C.odlot); Q.wolna[j] = koniecL + C.wsiada + C.odlot; d.plytaCelu = j;
  rusza(M, d, KLASA.pojazd, d.typ);
  M.loty.push({ dane: d, T, od, start, koniec: koniecL });
  return true;
}
/** Dojście budynku do korytarza; z cytadeli przez bramę najbliższą celowi. */
function bramaLotu(M, d, cel) {
  if (d !== 'port') return d;
  const S = M.S;
  let naj = Infinity, w = null;
  for (const a of S.port < 0 ? [] : S.skrz[S.port].wyj) { const o = S.odcinki[S.luki[a].odc], q = S.stan.wezly[o.wez[S.luki[a].wstecz ? o.wez.length - 1 : 0]], r = (q.x - cel.x) ** 2 + (q.y - cel.y) ** 2; if (r < naj) { naj = r; w = { odc: S.luki[a].odc, s: S.luki[a].wstecz ? o.L : 0, poLewej: false }; } }
  return w;
}
/** Dopisuje auto na drodze osiedlowej (miejsce w `M.wew` jest stałe do końca jego drogi). */
function wOsiedlu(M, c) {
  if (M.wolneW.length) M.wew[M.wolneW.pop()] = c; else M.wew.push(c);
  if (!c.doUlicy) return;
  const l = M.bramy.get(c.brama);
  if (l) l.push(c); else M.bramy.set(c.brama, [c]);
}
function zOsiedla(M, i) {
  const c = M.wew[i], l = c.doUlicy ? M.bramy.get(c.brama) : null;
  if (l) { l.splice(l.indexOf(c), 1); if (!l.length) M.bramy.delete(c.brama); }
  M.wew[i] = null; M.wolneW.push(i);
}

/** Auta, które skończyły jazdę ulicami: te z osiedla jadą dalej pod dom, reszta jest na miejscu. */
function odbierz(M, G) {
  for (const k of M.A.skonczone) {
    const d = k.dane, y = d?.cel;
    if (!d) continue;
    if (k.postoj) { postawWoz(M, G, d, k.typ, k.droga, k.postoj); continue; }
    if (!y || k.utknal || k.bezDrogi || !budynek(M, G, d.dokad)) { koniec(M, d, M.sekunda, k.utknal || k.bezDrogi ? null : G, !k.utknal && !k.bezDrogi); continue; }
    const dl = POJAZDY[k.typ].dl;
    const T = d.sygnal || d.staje ? torPostoju(y.o, y.q, k.brama, dl) : torAuta(y.o, y.q, false, k.brama, dl);
    wOsiedlu(M, { doUlicy: false, stanie: d.sygnal || d.staje ? miejsceNaDrodze(M, y.o, T, dl, POJAZDY[k.typ].osie) : null, nr: k.nr, dane: d, typ: k.typ, dl, T, s: 0, v: AGENCI.jazda.wjazdOsiedla, droga: k.droga, z: null, zlecone: false, brama: -1 });
    T.luk = k.luk;
  }
  M.A.skonczone.length = 0;
}
/** Krok aut na drogach osiedli: jadą po torze, przed ulicą ustawiają się jedno za drugim i czekają na miejsce na pasie. */
function krokOsiedli(M, dt, G) {
  const C = AGENCI.osiedle, l = M.wew;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (!c) continue;
    if (c.z && c.z.koniec) { zOsiedla(M, i); continue; }                        // od tego kroku prowadzi je jazda ulicami
    let zostalo = c.T.L - c.s;
    if (c.stanie) {
      zostalo = Math.max(0, c.stanie.s - c.s);
      if (zostalo < 0.3 && c.v < 1) { pozaNaTorze(c.T, c.s, c.dl, POJAZDY[c.typ].osie, _q); zOsiedla(M, i); postawWoz(M, G, c.dane, c.typ, c.droga + c.s, { x: _q[0], y: _q[1], kurs: _q[3] }); continue; }
    }
    let luz = zostalo;
    const kol = c.doUlicy ? M.bramy.get(c.brama) : null;
    if (c.z) c.z.za = kol.length - 1;
    if (kol) for (const k of kol) { if (k === c) continue; const r = k.T.L - k.s; if (r < zostalo || (r === zostalo && k.nr < c.nr)) luz = Math.min(luz, zostalo - r - k.dl - C.odstep); }
    // pierwszy w kolejce patrzy na ulicę: gdy jest wolna, wjeżdża bez zatrzymania
    if (c.doUlicy && luz === zostalo && zostalo < 3 && !c.zlecone && mozeWyjechac(M.A, c.z)) luz = 3;
    c.v = Math.min(c.v + C.a * dt, predkoscToru(c.T, c.s), Math.sqrt(2 * C.b * Math.max(0, luz)));
    c.s += c.v * dt;
    if (c.T.L - c.s > 0.25) continue;
    if (!c.doUlicy) { koniec(M, c.dane, M.sekunda); zOsiedla(M, i); } else if (!c.zlecone) { c.zlecone = true; c.z.v = c.v; c.s = c.T.L; c.v = 0; c.z.droga = c.droga + c.s; c.dane.torW = c.T; zlecWyjazd(M.A, c.z); }
  }
}

/** Wjazd do garażu dla auta `k`: szeroki budynek ma ich kilka wzdłuż drogi. */
function wjazd(M, G, nr, d, k) {
  if (d === 'port') return d;
  const w = 2 * budynek(M, G, nr).r, n = Math.max(1, Math.round(w / AGENCI.wjazdCo));
  if (n < 2) return d;
  const o = M.S.odcinki[d.odc];
  return { ...d, s: Math.max(o.r0 + 4, Math.min(o.L - o.r1 - 4, d.s + (((k % n) + 0.5) / n - 0.5) * w)) };
}

/** Dojście budynku `nr` do jezdni z kotwicy gospodarki (ta sama droga, którą płynie prąd); plac budowy ma własną kotwicę. */
export function dojscieBudynku(M, G, nr) {
  if (nr >= PLAC) {
    const q = M.P.place.get(nr);
    if (q && q.siec !== G.siec) { q.siec = G.siec; const k = kotwica(G.siec, q.x, q.y, q.r); q.doj = k && przyUlicy(M, G, k, q); }
    return q ? q.doj : null;
  }
  const k = G.kot[nr];
  if (!k) return null;
  if (k.w >= 0) return 'port';
  if (M.kot[nr] === k) return M.dojscia[nr];
  M.kot[nr] = k;
  return (M.dojscia[nr] = przyUlicy(M, G, k, G.B[nr]));
}
/** Miejsce na ulicy przy kotwicy `k` budynku `b`; null — pod kotwicą nie ma pasa. */
function przyUlicy(M, G, k, b) {
  const S = G.siec, W = M.S.stan.wezly, K = M.S.stan.krawedzie;
  for (const e of M.krawLacza[k.l] || []) {
    const c = S.czas[e] || 1e-9;
    if (k.u < S.t0[e] - 1e-9 || k.u > S.t0[e] + c + 1e-9) continue;
    const u = (k.u - S.t0[e]) / c, t = S.zgodna[e] ? u : 1 - u, A = W[K[e].a], B = W[K[e].b];
    return dojscie(M.S, e, t, (B.x - A.x) * (b.y - A.y) - (B.y - A.y) * (b.x - A.x) >= 0);
  }
  return null;
}

/** Nowe drogi: sieć pasów od nowa, auta przechodzą na nią tam, gdzie stoją. */
function nowaSiec(M, G, miasto) {
  const stare = M.A, S = utworzSiecPasow(miasto.stan, M.wysokosc);
  M.wersjaDrog++;
  M.siecG = G.siec; M.S = S; M.kot = []; M.dojscia = []; M.boki.clear(); M.jada.clear(); M.Z = utworzPieszych(S);
  M.T0 = Float64Array.from(G.siec.lacza, (l) => l.T0 ?? l.T);
  M.krawLacza = G.siec.lacza.map(() => []);
  G.siec.lacze.forEach((l, e) => { if (l >= 0) M.krawLacza[l].push(e); });
  // które odcinki pasów składają się na łącze gospodarki
  M.odcLacza = G.siec.lacza.map(() => []);
  S.odcinki.forEach((o, nr) => { const l = G.siec.lacze[o.kr[0]]; if (l >= 0) M.odcLacza[l].push(nr); });
  M.A = utworzJazde(S, { miejsc: stare ? stare.miejsc : 4096 });
  M.A.czas = stare ? stare.czas : 0;
  for (const p of M.piesi) p.T.zebry = null;                                   // numery pasów były ze starej sieci
  noweMiejsca(M);
  if (stare) przenies(M, G, stare);
}
/** Auta ze starej sieci: każde szuka pasa pod sobą; czyja droga zniknęła, ten kończy podróż na miejscu. */
function przenies(M, G, X) {
  const { S, A } = M, o = [0, 0, 0, 0], kratka = new Map(), B = 60, kl = (x, y) => Math.floor(x / B) * 65536 + Math.floor(y / B);
  for (let e = 0; e < S.nP; e++) for (let i = S.p0[e]; i < S.p0[e + 1] - 1; i++) {
    const x0 = S.pkt[i * 3], y0 = S.pkt[i * 3 + 1], x1 = S.pkt[i * 3 + 3], y1 = S.pkt[i * 3 + 4], n = Math.max(1, Math.ceil(Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) / 30));
    for (let k = 0; k <= n; k++) { const c = kl(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n), l = kratka.get(c); if (!l) kratka.set(c, [i * 2, e]); else if (l[l.length - 2] !== i * 2) l.push(i * 2, e); }
  }
  /** Pas nowej sieci pod punktem (x, y, z) dla kogoś, kto jedzie w kierunku (ux, uy): { e, s } najbliżej, do 9 m, `od` — jak daleko; null — nie ma. */
  const pasPod = (x, y, z, ux, uy) => {
    let e = -1, s = 0, naj = 9;
    for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
      const l = kratka.get(kl(x + gx * B, y + gy * B));
      if (l) for (let w = 0; w < l.length; w += 2) {
        const p = l[w] / 2, x0 = S.pkt[p * 3], y0 = S.pkt[p * 3 + 1], dx = S.pkt[p * 3 + 3] - x0, dy = S.pkt[p * 3 + 4] - y0, L = Math.sqrt(dx * dx + dy * dy) || 1;
        if ((dx * ux + dy * uy) / L < 0.6 || Math.abs(S.pkt[p * 3 + 2] - z) > 3) continue;
        const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (L * L))), od = Math.sqrt((x0 + dx * t - x) ** 2 + (y0 + dy * t - y) ** 2);
        if (od < naj) { naj = od; e = l[w + 1]; s = S.kum[p] + t * (S.kum[p + 1] - S.kum[p]); }
      }
    }
    return e < 0 ? null : { e, s, od: naj };
  };
  /** Czy na dalszej trasie auta `i` ze starej sieci brakuje teraz którejś ulicy. */
  const zerwana = (i) => trasaAuta(X, i).slice(1).some((a) => {
    const Q = X.S, e = Q.luki[a].pas0, j = Math.floor((Q.p0[e] + Q.p0[e + 1] - 1) / 2) * 3, dx = Q.pkt[j + 3] - Q.pkt[j], dy = Q.pkt[j + 4] - Q.pkt[j + 1], L = Math.sqrt(dx * dx + dy * dy) || 1, w = pasPod(Q.pkt[j] + dx / 2, Q.pkt[j + 1] + dy / 2, Q.pkt[j + 2], dx / L, dy / L);
    return !w || w.od > 2;
  });
  const zlec = (d) => { if (budynek(M, G, d.skad) && budynek(M, G, d.dokad)) wyslij(M, G, d, M.sekunda); };
  A.stat = X.stat; A.skonczone = X.skonczone;
  if (M.postoje.length) przepiszPostoje(M, pasPod);
  // kto jeszcze nie wyjechał, rusza od nowa; kto dojeżdża pod dom, kończy swoją drogę
  const doWyjazdu = [];
  M.wew.forEach((c, i) => { if (c && c.doUlicy) { doWyjazdu.push(c.dane); zOsiedla(M, i); } });
  for (const z of X.czekaja) if (!z.skad.osiedle && !z.skad.ulica) doWyjazdu.push(z.dane);
  doWyjazdu.forEach(zlec);
  let laczniki = null;
  for (let i = 0; i < X.maks; i++) {
    if (X.stan[i] === STAN.wolne) continue;
    const d = X.dane[i];
    let e = -1, s = 0;
    // w trakcie skrętu: ten sam łącznik, jeżeli skrzyżowanie zostało
    const c = X.stan[i] === STAN.jazda && X.el[i] >= X.S.nP && budynek(M, G, d.dokad) ? (laczniki || (laczniki = koncowkiLacznikow(S))).get(koncowki(X.S, X.el[i] - X.S.nP)) ?? -1 : -1;
    if (c >= 0) { e = S.nP + c; s = X.s[i]; } else if (X.stan[i] === STAN.jazda && !ukryte(X, i) && budynek(M, G, d.dokad)) {
      pozaAuta(X, i, o);
      const w = pasPod(o[0], o[1], o[2], Math.cos(o[3]), Math.sin(o[3]));
      if (w) { e = w.e; s = w.s; }
    }
    const naBudowe = naStanowiskoBudowy(d), doj = e < 0 ? null : naBudowe ? !d.budowa.B.brakMiejsca && d.budowa.B.miejsce.dokad : dojscieBudynku(M, G, d.dokad), y = doj && (naBudowe ? naStanowisko(d) : cele(M, G, d, doj))[0];
    const przod = c >= 0 ? s : s + X.dl[i] / 2;
    // wóz na sygnale zostaje przy tym, gdzie miał stanąć: na drodze osiedla albo przy krawężniku
    if (y && przejmijAuto(A, X, i, e, przod, X.park[i] && !naBudowe ? doPostoju(y.doj) : y.doj)) {
      d.cel = y.q && !A.park[A.nowe] ? y : null;
      if (d.sygnal && zerwana(i)) d.objazd = true;
      continue;
    }
    if (d.sygnal && e >= 0 && zawroc(M, G, X, i, e, przod)) continue;
    A.stat.zniklo++;
    A.skonczone.push({ dane: d, czas: X.czas - X.start[i], ideal: X.ideal[i], utknal: true });
  }
}

/** Do celu wozu `i` na sygnale nie ma już żadnej drogi: gasi sygnał i wraca do swojej stacji, a pożar dostanie następny wóz, gdy przejazd się znajdzie. */
function zawroc(M, G, X, i, e, s) {
  const d = X.dane[i], cel = budynek(M, G, d.skad) ? dojscieBudynku(M, G, d.skad) : null, y = cel && warianty(M, G, d.skad, cel, d.nr, false)[0];
  if (!y) return false;
  X.syg[i] = X.park[i] = 0;
  if (!przejmijAuto(M.A, X, i, e, s, y.doj)) { X.syg[i] = 1; return false; }
  if (d.pozar) wozOdjechal(G, d.pozar, d.stacja);
  Object.assign(d, { sygnal: false, zPowrotem: true, zawrocil: true, pozar: 0, wraca: 0, skad: d.dokad, dokad: d.skad, cel: y.q ? y : null });
  return true;
}
/** Wozy, które stoją na miejscu, na nowej sieci: przy krawężniku szukają pasa obok siebie, a drogę powrotną liczą od nowa. */
function przepiszPostoje(M, pasPod) {
  for (const p of M.postoje) {
    const c = Math.cos(p.kurs), s = Math.sin(p.kurs), dl = POJAZDY[p.typ].dl, u = p.ulica, w = u && pasPod(p.x - s * u.lat, p.y + c * u.lat, 0, c, s);
    p.ulica = w ? { e: w.e, s: Math.min(M.S.L[w.e] - 1, w.s + dl / 2), lat: u.lat } : null;
    if (p.ulica) przepiszPostoj(M.A, p.dane.numer, dl, p.ulica);
    p.zlecenie = null;
    if (p.plan) { p.plan = null; p.etap = ETAP_WOZU.wsiada; p.t = p.tz; }
  }
}

/** Zmierzone czasy łączy do gospodarki (minuty). Zapisuje tylko wyraźną zmianę, bo gospodarka liczy po niej dojazdy wszystkich ludzi. */
function oddajCzasy(M, G) {
  const { S, A } = M, L = G.siec.lacza;
  let zmiana = false, naj = 1;
  for (let l = 0; l < L.length; l++) {
    if (!M.odcLacza[l].length) continue;
    let t = 0;
    for (const nr of M.odcLacza[l]) { const [a, b] = S.odcinki[nr].luki; t += b < 0 ? A.R.koszt[a] : (A.R.koszt[a] + A.R.koszt[b]) / 2; }
    const T = Math.max(M.T0[l], Math.min(M.T0[l] * AGENCI.czasy.maks, t / 60));
    naj = Math.max(naj, T / M.T0[l]);
    if (Math.abs(T - L[l].T) > 0.04 * L[l].T + 0.02) { L[l].T = T; zmiana = true; }
  }
  M.wynik.najwolniej = naj;
  if (!zmiana) return;
  noweCzasy(G);                                                                // dojazdy, usługi i rozrywka odświeżają się po trochu
  M.wynik.zmianaCzasow++;
}

// ------------------------------------------------------------------------------------------------ bufor do rysowania

const _o = [0, 0, 0, 0, 0, 0, 0], _c = [0, 0, 0, 0, 0, 0], _w = { s: 0, stoi: false, wiezie: false, zostalo: 0 }, _r = { x: 0, y: 0, kurs: 0, droga: 0, co: 0, niesie: -1, od: 0, doo: 0, v: 0, tylem: false, q: 0 };
/**
 * Omijanie stojącego wozu w pozie `_o`: przesunięcie w bok, które pamięta `kto`, zmienia się najwyżej o `ile` m, więc nikt nie przeskakuje, gdy wóz właśnie stanął albo odjechał.
 * `waga` — część przesunięcia: wóz, który sam zaraz stanie za tamtym, już go nie omija.
 */
function obokWozu(M, kto, pieszy, ile, waga = 1) {
  const cos = M.postoje.length || (pieszy && M.naChodniku.length); if (!cos && !kto.obokX && !kto.obokY) return;
  const x = _o[0], y = _o[1];
  if (cos) omin(M, _o, pieszy);
  const bylX = kto.obokX || 0, bylY = kto.obokY || 0, dx = (_o[0] - x) * waga - bylX, dy = (_o[1] - y) * waga - bylY, l = Math.sqrt(dx * dx + dy * dy), f = l > ile ? ile / l : 1;
  kto.obokX = bylX + dx * f; kto.obokY = bylY + dy * f;
  _o[0] = x + kto.obokX; _o[1] = y + kto.obokY;
}
/** Nowy stan bufora: pozy wszystkich agentów w tej chwili. */
function wypelnij(M) {
  const B = M.bufor, A = M.A, t = M.czas, minelo = AGENCI.krok, { wBok, skos } = AGENCI.postoj, { odstep } = AGENCI.tlok;
  nowyStan(B, t); M.naChodniku.length = 0;
  for (let i = 0; i < A.maks; i++) {
    if (!A.stan[i]) continue;
    const q = A.dane[i].slot;
    if (ukryte(A, i)) { schowaj(B, q); continue; }
    // auto jedzie na kołach za punktem na torze; tylko wóz z kontenerem trzyma się swojego toru co do centymetra
    if (naTorzeBudowy(A, i)) pozaAuta(A, i, _o); else { celAuta(A, i, _c); _o[5] = _c[5]; jedzNaKolach(B, q, A.typ[i], _c, A.droga[i], _o); }
    wpisz(B, q, GDZIE_JEST.ulica, _o[0], _o[1], _o[5], _o[3], A.droga[i], _o[4], swiatlaAuta(A, i) | (A.typ[i] === NR_POJAZDU.autobus ? SW.tablica : 0));
    if (A.dane[i].budowa) { B.ladunek[q] = maKontener(M, A.dane[i].budowa) ? 1 : 0; if (A.lat[i] > 0.5) M.naChodniku.push({ x: _o[0], y: _o[1], kurs: _o[3], v: A.v[i] }); }
  }
  for (const c of M.wew) {
    if (!c) continue;
    if (c.doUlicy && !c.zPostoju && c.s < c.dl + 0.9) { schowaj(B, c.dane.slot); continue; }      // jeszcze w garażu, za ścianą
    // omijanie stojącego wozu przesuwa tor, a nie auto
    celNaTorze(c.T, c.s, c.typ, _c); _o[0] = _c[0]; _o[1] = _c[1];
    obokWozu(M, c, false, Math.min(wBok[0], skos * c.v) * minelo, c.stanie ? Math.min(1, Math.max(0, c.stanie.s - c.s) / 8) : 1);
    _c[0] = _o[0]; _c[1] = _o[1]; jedzNaKolach(B, c.dane.slot, c.typ, _c, c.droga + c.s, _o);
    wpisz(B, c.dane.slot, GDZIE_JEST.osiedle, _o[0], _o[1], NaN, _o[3], c.droga + c.s, _o[4], SW.pozycyjne | (c.v < 0.3 ? SW.stop : 0) | (c.dane.sygnal ? SW.sygnal : 0));
  }
  for (const p of M.piesi) {
    const { slot, niesie } = p.dane, W = p.praca;
    if (t < p.start) { schowaj(B, slot); continue; }
    pozaPieszego(p, t, _o);
    if (wCytadeli(p.T, _o[4])) { schowaj(B, slot); continue; }
    let co = p.czeka > 0 || p.stoi ? CZYNNOSC.stoi : niesie && !(W && W.zostalo < W.czas / 2) ? CZYNNOSC.niesie : CZYNNOSC.idzie;
    obokWozu(M, p, true, wBok[1] * minelo);
    // kto czeka na pasy, odwraca się do ulicy, a ruszając, z powrotem w swoją stronę
    const zwrot = co === CZYNNOSC.stoi && p.pasy >= 0 ? kursPasow(p) - _o[3] : 0;
    if (zwrot || p.zwrot) { const ile = AGENCI.pieszoZwrot * minelo; p.zwrot += Math.max(-ile, Math.min(ile, Math.atan2(Math.sin(zwrot), Math.cos(zwrot)) - p.zwrot)); _o[3] += p.zwrot; }
    if (W && W.zostalo > 0 && W.zostalo < W.czas) { _o[3] = kursPracy(W); co = p.dane.rodzaj === NR_ROBOTA.pierscien ? CZYNNOSC.pracuje : CZYNNOSC.stoi; }
    wpisz(B, slot, GDZIE_JEST.chodnik, _o[0], _o[1], _o[2], _o[3], _o[4], co, 0);
    doTloku(M.tlok, p, _o[0], _o[1], _o[3], odstep[p.dane.rodzaj ? 1 : 0], W && W.zostalo > 0 && W.zostalo < W.czas ? 0 : co === CZYNNOSC.stoi ? 0.4 : 1);
  }
  rozsun(M.tlok, B.teraz, POLA, minelo);
  if (M.postoje.length) wypelnijPostoje(M);
  for (const { dane, W } of M.wahadla.values()) {
    stanWahadla(W, t, _w); pozaWahadla(W, _w.s, _o);
    // droga maleje, gdy wraca tyłem, więc krok liczony z drogi sam cofa nogi; kierunkowskaz to kogut
    wpisz(B, dane.slot, GDZIE_JEST.osiedle, _o[0], _o[1], W.z, _o[3], _w.s, _w.stoi ? CZYNNOSC.stoi : _w.wiezie ? CZYNNOSC.niesie : CZYNNOSC.idzie, SW.pozycyjne | SW.kierL);
    B.ladunek[dane.slot] = _w.wiezie ? 1 : 0;
  }
  for (const { dane: { slot }, W, z, stoi, ladunki } of M.prace.values()) {
    krokPracy(W, t, minelo, stoi, _r);
    wpisz(B, slot, GDZIE_JEST.osiedle, _r.x, _r.y, z, _r.kurs, _r.droga, _r.co, SW.pozycyjne | (_r.co === CZYNNOSC.stoi ? 0 : SW.kierL));
    B.ladunek[slot] = _r.niesie >= 0 ? 1 : 0; B.pracaOd[slot] = _r.od; B.pracaDo[slot] = _r.doo;
    for (let i = 0; i < ladunki.length; i++) if (ladunekNaZiemi(W, i, _r.q, _o)) wpisz(B, ladunki[i], GDZIE_JEST.osiedle, _o[0], _o[1], z, _o[3], 0, 0, 0); else schowaj(B, ladunki[i]);
  }
  for (const l of M.loty) { if (t < l.od) { schowaj(B, l.dane.slot); continue; } pozaLotu(l.T, t - l.start, _o); wpisz(B, l.dane.slot, GDZIE_JEST.powietrze, _o[0], _o[1], _o[2], _o[3], _o[4], _o[5], SW.pozycyjne | (l.dane.sygnal ? SW.sygnal : 0)); }
}
