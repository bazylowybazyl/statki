// City builder — AGENCI, BUDOWA: ciężarówka wozi kontener z wyposażeniem pod drukowany dom. Próba na jednym domu, zatwierdzona przez użytkownika 2026-12-28. Kolejność budowy prowadzi sesja druku,
// a stąd bierze miejsce, czas i ruch. Czysty JS, bez three, DOM i Math.random.
//
// UKŁAD (uzgodniony z sesją druku): Dźwigowy stoi rozstawiony na chodniku przed domem. Wóz wjeżdża pod niego i oddaje kontener, który staje dokładnie tam, gdzie był na wozie. Sam odjeżdża kawałek
// chodnikiem do przodu i czeka. Po pusty podjeżdża TYŁEM: mech unosi kontener o 1,25 m, więc rama się pod nim zmieści, a szoferka nie. Potem wraca na ulicę. Pasy ruchu zostają wolne, zwęża się tylko
// skrajny: stoi na nim noga mecha i leży ściana otwartego kontenera. Tor wozu omija latarnie, które stoją tuż przy krawężniku.
//
//   const B = zamowKontener(M, { id, x, y, obrot, dl, gl });   // null — dom nie stoi przy ulicy z szerokim chodnikiem albo nie ma tam miejsca
//   B.woz.etap: 'zamowiony' → 'jedzie' → 'oddaje' → 'odjezdza' → 'czeka' → 'cofa' → 'zabiera' → 'wraca' → 'koniec'
//   B.woz.zaIle — sekundy do zatrzymania pod mechem, stoiOd i zabieraOd — sekundy gry, w których stanął pierwszy i drugi raz
//   zajmijSkraj(B, metry); zamknijChodnik(B, true);            // zanim przyjdzie mech: auta odsuwają się od krawężnika, a piesi czekają na brzegu
//   zamknijPas(M, klucz, miejsce) i otworzPas(M, klucz)        // cały skrajny pas zamknięty dla aut, działa też bez zamówienia wozu, samym `miejsceBudowy`
//   ustawMecha(B, metry)                                       // mech czeka gdzie indziej, niż podpowiada `B.miejsce.mech` (minus: za kontenerem)
//   wstrzymajWoz(B, true)                                      // mecha jeszcze nie ma: wóz czeka na ulicy przed zjazdem na chodnik
//   pustyGotowy(B)                                             // pusty kontener zaraz będzie w górze, wóz może cofać (inaczej rusza po `czeka` s). Rama dochodzi do niego po `CZASY_WOZU.podKontenerem` s
//
// `miejsceBudowy`, `pozaDojazdu` i `pozaNaOsi` nie potrzebują ruchu: to czyste funkcje sieci pasów i czasu, do prób z pauzą, przyspieszeniem i cofaniem.
import { AGENCI, NR_POJAZDU, NR_ROBOTA, POJAZDY } from './agenciLiczby.js';
import { PRZEKROJE, krawedzJezdni, osPasa } from '../cityPlan/grunt/przekroje.js';
import { dojscie, naElemencie } from './agenciSiec.js';
import { bokToru, czasUlicami, zostaloAuta, STAN } from './agenciJazda.js';
import { PLAC } from './agenciRoboty.js';
import { przejscie, droga } from './agenciPlac.js';
import { latarnieUlic } from './latarnieUlic.js';

const C = AGENCI.budowa, WOZ = POJAZDY[NR_POJAZDU.ciezarowka], H = WOZ.dl / 2, ogr = (v, a, b) => Math.max(a, Math.min(b, v));
/** Hamowanie przed postojem [m/s²], to samo co w `agenciJazda.js`, i prędkość, z jaką czysta funkcja jedzie ulicą [m/s]. */
const HAM = 1.7, ULICA = 11;

// ------------------------------------------------------------------------------------------------ miejsce

const _n = [0, 0, 0, 0, 0];
/** Punkt pasa `e` w drodze `s`, odsunięty o `bok` m w prawo: { x, y, kurs }. */
function naPasie(S, e, s, bok) { naElemencie(S, e, ogr(s, 0, S.L[e]), _n); return { x: _n[0] + _n[4] * bok, y: _n[1] - _n[3] * bok, kurs: Math.atan2(_n[4], _n[3]) }; }
/** Rzut punktu na pas `e`: { s — droga, bok — metry w prawo od osi, d — kwadrat odległości }. */
function rzut(S, e, x, y) {
  const { pkt, kum, p0 } = S, naj = { s: 0, bok: 0, d: Infinity };
  for (let i = p0[e]; i < p0[e + 1] - 1; i++) {
    const ax = pkt[i * 3], ay = pkt[i * 3 + 1], ux = pkt[i * 3 + 3] - ax, uy = pkt[i * 3 + 4] - ay, l2 = ux * ux + uy * uy || 1e-9, t = ogr(((x - ax) * ux + (y - ay) * uy) / l2, 0, 1), dx = x - ax - ux * t, dy = y - ay - uy * t, d = dx * dx + dy * dy;
    if (d < naj.d) { naj.d = d; naj.s = kum[i] + (kum[i + 1] - kum[i]) * t; naj.bok = (dx * uy - dy * ux) / Math.sqrt(l2); }
  }
  return naj;
}
/** Ulica przed frontem domu `b` (front patrzy w −y modelu): dojście jak w `dojscieBudynku` albo null, gdy przed nim nie ma ulicy z chodnikiem na wóz i mecha. */
function ulicaPrzed(S, b, fx, fy, nx, ny) {
  const { wezly: W, krawedzie: K } = S.stan; let naj = 40, out = null;
  for (let e = 0; e < K.length; e++) {
    const k = K[e], p = k && PRZEKROJE[k.klasa]; if (!p || S.odcKraw[e] < 0 || k.pierscien || !(p.chodnik >= C.chodnik)) continue;
    const A = W[k.a], B = W[k.b], ux = B.x - A.x, uy = B.y - A.y, l2 = ux * ux + uy * uy || 1e-9, t = ((fx - A.x) * ux + (fy - A.y) * uy) / l2; if (t < 0 || t > 1) continue;
    const dx = A.x + ux * t - fx, dy = A.y + uy * t - fy, d = dx * nx + dy * ny; if (d < 1 || d >= naj || Math.abs(dx * ny - dy * nx) > 0.35 * d) continue;
    naj = d; out = dojscie(S, e, t, ux * (b.y - A.y) - uy * (b.x - A.x) >= 0);
  }
  return out && out.prawy >= 0 ? out : null;
}
/** Chodnik zajęty przez mecha, który stoi nad kontenerem w drodze `s` i czeka `mech` m dalej wzdłuż jazdy (minus: za kontenerem); `srodek` — środek chodnika od osi pasa. */
const strefaMecha = (S, e, s, srodek, szer, mech) => ({ ...naPasie(S, e, s + mech / 2, srodek), dl: C.dzwig[0] + Math.abs(mech) + 1, szer });
/** Ile z latarń `w` ([droga, metry od krawężnika]) stoi mechowi na drodze od `s` do `doo`; `os` — jego oś od krawężnika. */
const slupyMecha = (w, s, doo, os) => w.filter(([u, v]) => u > s - C.dzwig[0] / 2 - 0.3 && u < doo + C.dzwig[0] / 2 + 0.3 && Math.abs(v - os) < C.dzwig[1] / 2 + 0.2).length;
/** W ile z nich uderzy wóz na torze `T`; `kr` — krawężnik od osi pasa. */
function slupyNaTorze(w, T, kr) {
  let n = 0;
  for (const [u, v] of w) {
    if (u < T.s1 - 2 || u > T.s4 + 2) continue;
    for (let p = Math.max(T.s1, u - 1); p < u + WOZ.dl + 1; p += 0.5) {
      const a = p - H + WOZ.osie[0], b = p - H + WOZ.osie[1], va = bokToru(T, a), vb = bokToru(T, b), r = Math.sqrt((a - b) ** 2 + (va - vb) ** 2), cx = (a - b) / r, cy = (va - vb) / r, dx = u - b, dy = v + kr - vb, wz = dx * cx + dy * cy + WOZ.osie[1], bk = dy * cx - dx * cy;
      if (Math.abs(wz) < H + 0.15 && Math.abs(bk) < WOZ.szer / 2 + 0.15) { n++; break; }
    }
  }
  return n;
}
/**
 * Stanowisko przed domem `b` = { id, x, y, obrot, dl, gl } na sieci pasów `S`; `slupy` — [[x, y], …] latarnie i inne przeszkody przy krawężniku, `bramy` — [[x, y], …] wjazdy osiedli na chodniku,
 * `stare` — poprzednie stanowisko, które ma zostać na swoim miejscu (po zmianie dróg). Null — nie ma ulicy albo miejsca. Zwraca:
 * { woz, kontener, dzwig — { x, y, kurs } środków; kontener na ziemi, na wozie i mech mają ten sam środek, chodnik — metry od krawężnika do ściany, odKraweznika — od krawężnika do osi stanowiska,
 * naJezdni — tyle metrów jezdni zajmuje noga mecha, mech — tyle metrów od kontenera czeka mech wzdłuż jazdy (minus: za nim), po stronie, gdzie nie ma latarń,
 * strefa — { x, y, kurs, dl, szer } chodnika, na którym mech stoi i chodzi, skos — o ile radianów skręca ulica od kontenera do
 * miejsca, w którym wóz czeka, slupow — ile latarń zawadza wozowi albo mechowi na miejscu, slupowDalej — ile stoi tam, dokąd mech odchodzi, bram — ile wjazdów osiedli zastawią (najlepiej same zera),
 * dokad — cel jazdy, e i tor — pas i zjazd na chodnik (`bokToru`), dojazd i odjazd — próbki dla `pozaDojazdu` }.
 */
export function miejsceBudowy(S, b, slupy = [], { bramy = [], stare = null } = {}) {
  const a = b.obrot || 0, nx = Math.sin(a), ny = -Math.cos(a), fx = b.x + (nx * b.gl) / 2, fy = b.y + (ny * b.gl) / 2, doj = ulicaPrzed(S, b, fx, fy, nx, ny);
  if (!doj) return null;
  const L = S.luki[doj.prawy], k = L.n - 1, e = L.pas0 + k, p = PRZEKROJE[L.klasa], kr = krawedzJezdni(p) - osPasa(p, k), F = rzut(S, e, fx, fy), chodnik = F.bok - kr, [dlM, szM] = C.dzwig;
  if (!(chodnik >= C.chodnik - 0.3)) return null;
  // mech mieści się między ścianą a krawężnikiem; na wąskim chodniku jedna noga stoi na jezdni, na szerokim nie odchodzi daleko od ulicy
  const os = ogr(chodnik - szM / 2 - C.odSciany, C.odKraweznika[0], C.odKraweznika[1]), lat = kr + os, naUlicy = (l) => l.map(([x, y]) => ((x - fx) ** 2 + (y - fy) ** 2 < 10000 ? rzut(S, e, x, y) : null)).filter((q) => q && q.d < 400).map((q) => [q.s, q.bok - kr]), w = naUlicy(slupy), wj = naUlicy(bramy).filter(([, v]) => v > 0 && v < chodnik + 3);
  const s0 = stare ? rzut(S, e, stare.kontener.x, stare.kontener.y).s : F.s; let naj = null;
  for (const skrot of [1, 0.8]) for (let q = 0; q <= (stare ? 0 : C.szukaj * 2); q++) {
    // najchętniej naprzeciw drzwi, potem coraz dalej w obie strony; łagodny zjazd lepszy od krótkiego, a przed zjazdem wóz musi zdążyć zmienić pas
    const s = s0 + (q % 2 ? 1 : -1) * Math.ceil(q / 2), przod = s - C.naWozie[0] + H, z = C.zjazd * Math.sqrt(lat) * skrot, s2 = s - dlM / 2 - C.przedMechem, s3 = przod + C.zaMechem, T = { s1: s2 - z, s2, s3, s4: s3 + z, lat };
    if (T.s1 < C.odSkrzyzowania || T.s4 > S.L[e] - S.stopOd[e] - 1) continue;
    const tu = slupyMecha(w, s, s, os), n = tu + slupyNaTorze(w, T, kr), wPrzod = slupyMecha(w, s, s + C.mechCzeka, os), wTyl = slupyMecha(w, s - C.mechCzeka, s, os), mech = wPrzod <= wTyl ? C.mechCzeka : -C.mechCzeka, dalej = Math.min(wPrzod, wTyl) - tu;
    const czekaOd = przod + C.odjazd - WOZ.dl, br = wj.filter(([u]) => (u > s + Math.min(0, mech) - dlM / 2 - 5 && u < s + Math.max(0, mech) + dlM / 2 + 5) || (u > czekaOd - 5 && u < czekaOd + WOZ.dl + 5)).length;
    const kara = n * 1000 + dalej * 200 + br * 100 + q + (skrot < 1 ? 40 : 0) + Math.max(0, 30 - T.s1); if (!naj || kara < naj.kara) naj = { kara, n, dalej, br, mech, s, przod, T };
  }
  if (!naj) return null;
  const { s, przod, T } = naj, poza = (u) => naPasie(S, e, u, lat), kontener = poza(s), koniec = poza(przod + C.odjazd);
  return {
    woz: poza(przod - H), kontener, dzwig: kontener, chodnik, odKraweznika: os, naJezdni: Math.max(0, szM / 2 - os), slupow: naj.n, slupowDalej: naj.dalej, bram: naj.br, klasa: L.klasa, skos: Math.abs(Math.atan2(Math.sin(koniec.kurs - kontener.kurs), Math.cos(koniec.kurs - kontener.kurs))),
    mech: naj.mech, srodek: kr + chodnik / 2, strefa: strefaMecha(S, e, s, kr + chodnik / 2, chodnik, naj.mech), dokad: { ...doj, drugi: -1, s: doj.s + (L.wstecz ? -1 : 1) * (przod - F.s), osiedle: true, naDrugiej: 0, miejsce: { przod, lat } },
    e, S, sMecha: s, tor: T, dojazd: probki(S, e, T, przod, true), odjazd: probki(S, e, T, przod, false)
  };
}

// ------------------------------------------------------------------------------------------------ czysta funkcja czasu

/** Poza wozu z przodem w drodze `s` na torze `T` pasa `e`: [x, y, kurs, skręt kół]. Obie osie jadą po torze, tak jak u innych aut. */
function pozaWozu(S, e, T, s) {
  const a = s - H + WOZ.osie[0], b = s - H + WOZ.osie[1], A = naPasie(S, e, a, bokToru(T, a)), B = naPasie(S, e, b, bokToru(T, b)), dx = A.x - B.x, dy = A.y - B.y, f = -WOZ.osie[1] / (WOZ.osie[0] - WOZ.osie[1]), kurs = Math.atan2(dy, dx);
  const tor = A.kurs - Math.atan((bokToru(T, a + 0.1) - bokToru(T, a - 0.1)) / 0.2);
  return [B.x + dx * f, B.y + dy * f, kurs, ogr(Math.atan2(Math.sin(tor - kurs), Math.cos(tor - kurs)), -0.6, 0.6)];
}
/** Dojazd z ostatnich `C.dojazd` m pasa `e` do postoju z przodem w `przod` albo odjazd stamtąd: { dt, p: [[x, y, kurs, droga, prędkość, skręt kół], …] co `dt` s, czas }. */
function probki(S, e, T, przod, dojezdza) {
  const dt = 0.1, p = [], doo = Math.min(S.L[e], przod + C.dojazd); let s = dojezdza ? Math.max(WOZ.dl + 0.5, przod - C.dojazd) : przod, v = dojezdza ? ULICA : 0;
  for (let i = 0; i < 900; i++) {
    const [x, y, kurs, skret] = pozaWozu(S, e, T, s), koniec = dojezdza ? s >= przod - 0.005 : s >= doo - 0.1;
    p.push([x, y, kurs, s, koniec && dojezdza ? 0 : v, skret]); if (koniec) break;
    // na chodniku wolno: do zjazdu hamuje zawczasu, a po postoju rozpędza się dopiero, gdy cały wóz jest z powrotem na pasie
    const nv = dojezdza ? Math.min(ULICA, Math.sqrt(C.v * C.v + 2 * HAM * Math.max(0, T.s1 - s)), Math.sqrt(0.01 + 2 * HAM * Math.max(0, przod - s))) : Math.min(s - WOZ.dl < T.s4 ? C.v : ULICA, v + WOZ.a * dt);
    s = Math.min(dojezdza ? przod : doo, s + (v + nv) * 0.5 * dt); v = nv;
  }
  return { dt, p, czas: (p.length - 1) * dt };
}
/**
 * Poza wozu na stanowisku `m` w chwili `t`: 0 to chwila zatrzymania, ujemne to dojazd, a po `odjazd` s wóz rusza dalej. Wpisuje do `o` [x, y, kurs, droga, prędkość, skręt kół]. Fałsz: jeszcze go nie ma
 * albo już pojechał dalej niż `C.dojazd` m. Odjazd do przodu na chodniku i cofanie to `pozaNaOsi`.
 */
export function pozaDojazdu(m, t, o, odjazd = C.rozladunek) {
  const T = t < 0 ? m.dojazd : m.odjazd, x = (t < 0 ? t + T.czas : Math.max(0, t - odjazd)) / T.dt, i = Math.floor(x), P = T.p;
  if (x < 0 || i >= P.length - 1) { if (x < 0 || x > P.length - 1 + 1e-6) return false; for (let q = 0; q < 6; q++) o[q] = P[P.length - 1][q]; return true; }
  const A = P[i], B = P[i + 1], f = x - i;
  for (let q = 0; q < 6; q++) o[q] = A[q] + (q === 2 ? Math.atan2(Math.sin(B[2] - A[2]), Math.cos(B[2] - A[2])) : B[q] - A[q]) * f;
  return true;
}

/** Poza wozu na osi stanowiska `m`, `u` metrów przed postojem pod mechem (od 0 do `C.odjazd`): wpisuje do `o` [x, y, kurs]. Tam odjeżdża z chodnika na czas rozpakowania i stamtąd cofa. */
export function pozaNaOsi(m, u, o) { const [x, y, kurs] = pozaWozu(m.S, m.e, { ...m.tor, s3: 1e9, s4: 2e9 }, m.dokad.miejsce.przod + u); o[0] = x; o[1] = y; o[2] = kurs; return o; }

// ------------------------------------------------------------------------------------------------ prawdziwy wóz

/** Latarnie ulic, te same co na stronie, i wjazdy osiedli przez chodnik: { slupy, bramy }. Liczą się raz na sieć dróg i dopiero przy pierwszej budowie. */
function przeszkody(M) {
  if (M.przeszkodyS === M.S) return M.przeszkody;
  const { stan } = M.miasto, ujscia = M.siecOsiedla ? (stan.strefy || []).flatMap((s) => M.siecOsiedla(s.klucz)?.wjazdy ?? []) : [], bramy = [];
  for (const { e, t, lewa, rodzaj } of ujscia) {
    const k = stan.krawedzie[e]; if (!k || rodzaj !== 'droga') continue;
    const A = stan.wezly[k.a], B = stan.wezly[k.b], dx = B.x - A.x, dy = B.y - A.y, l = (krawedzJezdni(PRZEKROJE[k.klasa] ?? PRZEKROJE.ulica) + 2) / (Math.sqrt(dx * dx + dy * dy) || 1) * (lewa ? 1 : -1); bramy.push([A.x + dx * t - dy * l, A.y + dy * t + dx * l]);
  }
  M.przeszkodyS = M.S;
  return (M.przeszkody = { slupy: latarnieUlic(stan, { ujscia }).map((p) => [p.x, p.y]), bramy });
}
const szukajMiejsca = (M, dom, slupy, stare) => { const p = przeszkody(M); return miejsceBudowy(M.S, dom, [...p.slupy, ...slupy], { bramy: p.bramy, stare }); };
const zMechem = (m, mech) => ({ ...m, mech, strefa: strefaMecha(m.S, m.e, m.sMecha, m.srodek, m.chodnik, mech) });
/** Nowa podróż wozu `K`: z cytadeli na plac, który dostaje numer jak inne place budowy, bo gospodarka nie zna jeszcze tego domu. */
function wyslij(M, K) {
  K.proba++; K.etap = 'zamowiony'; K.ruszyl = false;
  K.podroz = { kiedy: M.sekunda, osob: 1, poCo: 'budowa', grupa: 'ludzie', pieszo: false, skad: 0, dokad: K.B.plac, dom: 0, nr: K.proba, wraca: 0, typ: NR_POJAZDU.ciezarowka, wyglad: NR_ROBOTA.kontenerowiec, ladunek: 1, budowa: K };
  M.czekaja.push({ d: K.podroz, kiedy: M.sekunda });
}
/**
 * Zamawia kontener dla domu `dom` = { id, x, y, obrot, dl, gl, klucz? }: opis na początku pliku. `rozladunek` i `zaladunek` — tyle sekund stoi pod mechem, `chwyta` — [po ilu sekundach postoju
 * mech bierze kontener, po ilu kładzie pusty], `czeka` — postój między nimi, `slupy` — [[x, y], …] przeszkody na chodniku, których nie ma wśród latarń ulic. `zBliska` — wóz nie jedzie z cytadeli, tylko wjeżdża na ulicę `C.dojazd` m przed domem, gdy jest tam miejsce: do prób, które
 * nie mogą czekać.
 */
export function zamowKontener(M, dom, { rozladunek = C.rozladunek, zaladunek = C.zaladunek, chwyta = C.chwyta, czeka = C.czeka, slupy = [], zBliska = false } = {}) {
  if (!M.A) return null;
  const jest = M.budowy.find((q) => q.dom.id === dom.id); if (jest) return jest;
  const miejsce = szukajMiejsca(M, dom, slupy, null); if (!miejsce) return null;
  const { P } = M, nr = P.placeId.get(dom.id) ?? PLAC + P.placow++;
  P.placeId.set(dom.id, nr); P.place.set(nr, { nr, id: dom.id, typ: 'plac', kl: 'plac', klucz: dom.klucz ?? null, x: dom.x, y: dom.y, r: Math.min(dom.dl, dom.gl) / 2, siec: null, doj: null, od: M.sekunda });
  const B = { dom, plac: nr, miejsce, slupy, rozladunek, zaladunek, chwyta, czeka, mech: miejsce.mech, woz: null, zamkniety: false, skraj: 0, pustyGotowy: false, brakMiejsca: false, udana: true, koniec: false };
  // `czeka` wozu czyta jazda: ma stać na pasie przed zjazdem na chodnik
  B.woz = { B, etap: 'zamowiony', zaIle: Infinity, stoiOd: null, zabieraOd: null, poza: null, v: 0, od: 0, czeka: false, zBliska, odprawiony: false, proba: 0, ruszyl: false, podroz: null };
  M.budowy.push(B); wyslij(M, B.woz); policz(M, B.woz);
  return B;
}
/** Mech czeka `metry` m od kontenera wzdłuż jazdy (minus: za nim). Zamknięty chodnik i zajęty skraj jezdni sięgają tam, gdzie on. */
export function ustawMecha(B, metry) { B.mech = metry; B.miejsce = zMechem(B.miejsce, metry); }
/** Piesi nie wchodzą na chodnik, na którym mech stoi i chodzi (`miejsce.strefa`), dopóki jest zamknięty. Kto jest w środku, wychodzi, a to trwa do 18 s. */
export function zamknijChodnik(B, tak) { B.zamkniety = tak; }
/** Tyle metrów jezdni od krawężnika jest zajęte przy stanowisku: auta odsuwają się i zwalniają. Podaj kilka sekund, zanim coś tam stanie; 0 — skraj jest wolny. */
export function zajmijSkraj(B, metry) { B.skraj = metry; }
/** Wóz nie zjeżdża na chodnik, tylko czeka przed nim na ulicy: mech nie stoi jeszcze na swoim miejscu. */
export function wstrzymajWoz(B, tak) { B.woz.czeka = tak; }
/** Pusty kontener jest w górze albo będzie za najwyżej `CZASY_WOZU.podKontenerem` s: wóz cofa pod niego, gdy tylko stoi z przodu. */
export function pustyGotowy(B) { B.pustyGotowy = true; }
/** Skąd rusza wóz `K`, który ma być zaraz: { e, s, lat } na pasie swojego stanowiska. */
export const startZBliska = (K) => ({ e: K.B.miejsce.e, s: Math.max(WOZ.dl + 2, K.B.miejsce.dokad.miejsce.przod - C.dojazd), lat: 0 });
/** Czy podróż `d` jedzie z kontenerem na stanowisko (z powrotem to zwykła ciężarówka). */
export const naStanowiskoBudowy = (d) => !!d.budowa && !d.zPowrotem;
/** Czy na wozie `K` leży teraz kontener: mech bierze go i kładzie z powrotem w trakcie postoju (`chwyta`). */
export const maKontener = (M, K) => K.stoiOd === null || M.czas < K.stoiOd + K.B.chwyta[0] || (K.zabieraOd !== null && M.czas >= K.zabieraOd + K.B.chwyta[1]);

/** Ile sekund zajmie ostatnie `d` m przed postojem przy prędkości ulicy `v`: hamowanie do zjazdu, wolna jazda chodnikiem `z` m i zatrzymanie. */
function koncowka(d, v, z) { const wolno = Math.min(d, z), pred = Math.min(v, C.v), D = Math.max(0, (v * v - pred * pred) / (2 * HAM)), h = Math.min(d - wolno, D), ham = (pred * pred) / (2 * HAM); return wolno > ham ? (wolno - ham) / pred + pred / HAM + (h ? (Math.sqrt(pred * pred + 2 * HAM * h) - pred) / HAM : 0) + Math.max(0, d - wolno - D) / v : Math.sqrt((2 * wolno) / HAM); }
/** Za ile sekund wóz `K` stanie pod mechem: z prawdziwego miejsca na ulicy, a przed wyjazdem z obecnych czasów ulic. */
function policz(M, K) {
  const { A, S } = M, { dokad, tor } = K.B.miejsce, { przod } = dokad.miejsce, z = przod - tor.s1, zapas = koncowka(z + 40, ULICA, z) - (z + 40) / ULICA;
  for (let i = 0; i < A.maks; i++) {
    if (A.stan[i] === STAN.wolne || A.dane[i] !== K.podroz) continue;
    if (K.czeka) A.stoi[i] = 0;                                                  // czeka, bo mu kazano: to nie zator, więc nie szuka objazdu ani garażu
    K.etap = 'jedzie'; const e = A.el[i], v = Math.max(5.5, S.v[e] * A.chce[i]);
    K.zaIle = A.park[i] && e < S.nP && A.nast[i] < 0 && S.lukPasa[e] === dokad.prawy ? koncowka(Math.max(0, przod - A.s[i]), v, z) : zostaloAuta(A, i) + zapas;
    return;
  }
  K.zaIle = K.zBliska ? koncowka(przod - startZBliska(K).s, ULICA, z) + 1 : czasUlicami(A, 'port', dokad) + zapas + 3;
}
/** Raz na sekundę: czas dojazdu, nowa próba, gdy wóz utknął, i koniec zamówienia. */
export function pilnujBudow(M) {
  const l = M.budowy;
  for (let i = l.length - 1; i >= 0; i--) {
    const B = l[i], K = B.woz, d = K.podroz, q = M.P.place.get(B.plac); if (q) q.od = M.sekunda;       // plac budowy zostaje znany, dopóki wóz ma do niego interes
    if (d.wDrodze) K.ruszyl = true;
    if (K.etap === 'wraca') { if (!d.wDrodze) K.etap = 'koniec'; } else if (K.etap === 'zamowiony' || K.etap === 'jedzie') {
      if (B.brakMiejsca) B.udana = d.wDrodze === true; else if (d.wDrodze || !K.ruszyl) policz(M, K); else if (K.proba < C.proby) wyslij(M, K); else B.udana = false;
    }
    if (!B.udana || K.etap === 'koniec') { B.koniec = true; B.zamkniety = false; B.skraj = 0; l.splice(i, 1); }
  }
  zajeteSkraje(M);
}
/**
 * ZAMKNIĘTY PAS przy stanowisku `m` (z `miejsceBudowy`): auta zjeżdżają ze skrajnego pasa na sąsiedni zawczasu, a wracają za maszynami. `klucz` — np. id domu, `mech` — jak w `ustawMecha`.
 * Zwraca { od, doo }: [x, y, kurs] początku i końca zamkniętego odcinka na linii między pasami, do słupków. Null — ulica ma jeden pas w tę stronę albo `m` jest sprzed zmiany dróg. Po zmianie dróg
 * zamknięcie przepada razem ze starą siecią, więc wołaj z nowym miejscem.
 */
export function zamknijPas(M, klucz, m, mech = m.mech) {
  const { S } = M, L = m.S === S ? S.luki[S.lukPasa[m.e]] : null; if (!L || L.n < 2) return null;
  const pol = C.dzwig[0] / 2 + C.zamkniecie[2], od = m.sMecha + Math.min(0, mech) - pol, doo = m.sMecha + Math.max(0, mech) + pol, punkt = (s) => { const q = naPasie(S, m.e, s, -PRZEKROJE[L.klasa].w / 2); return [q.x, q.y, q.kurs]; };
  M.zamkniete.set(klucz, { a: S.lukPasa[m.e], od, doo, ile: 0, pas: true, S }); zajeteSkraje(M);
  return { od: punkt(od), doo: punkt(doo) };
}
/** Pas przy stanowisku `klucz` jest znowu otwarty. */
export function otworzPas(M, klucz) { if (M.zamkniete.delete(klucz)) zajeteSkraje(M); }
/** Lista zajętych skrajów jezdni i zamkniętych pasów dla jazdy: od nogi mecha nad kontenerem do nogi mecha tam, gdzie czeka. */
function zajeteSkraje(M) {
  const pol = C.dzwig[0] / 2; M.A.skraje = [...M.zamkniete.values()].filter((q) => q.S === M.S); for (const q of M.budowy.filter((B) => B.skraj > 0 && B.miejsce.S === M.S).map((B) => ({ a: M.S.lukPasa[B.miejsce.e], od: B.miejsce.sMecha + Math.min(0, B.mech) - pol, doo: B.miejsce.sMecha + Math.max(0, B.mech) + pol, ile: B.skraj }))) M.A.skraje.push(q);
}
/** Krok zamówień: zapowiedzi maleją z zegarem, a wóz z bliska wjeżdża od razu z prędkością ulicy, a nie z miejsca. */
export function krokBudow(M, dt) {
  for (const { woz: K } of M.budowy) {
    K.zaIle = Math.max(0, K.zaIle - dt);
    if (K.zBliska && K.etap === 'zamowiony') { const i = M.A.dane.indexOf(K.podroz); if (i >= 0 && M.A.stan[i] === STAN.jazda) { M.A.v[i] = Math.min(ULICA, M.S.v[M.A.el[i]]); K.etap = 'jedzie'; } }
  }
}
/** Sieć dróg się zmieniła: stanowiska zostają w tym samym miejscu, ale liczą się na nowych pasach. Gdzie nie ma już ulicy, tam zamówienie przepada (`brakMiejsca`). */
export function noweMiejsca(M) { for (const B of M.budowy) { const m = szukajMiejsca(M, B.dom, B.slupy, B.miejsce); if (m) B.miejsce = zMechem(m, B.mech); B.brakMiejsca = !m; } zajeteSkraje(M); }

const TAM = przejscie(C.odjazd, C.przod[0], C.przod[1]), NAZAD = przejscie(C.odjazd, C.tyl[0], C.tyl[1]), _u = [0, 0, 0];
/** Ile sekund trwa jazda na miejscu, zawsze tak samo: `doPrzodu` — spod mecha tam, gdzie wóz czeka, `cofa` — z powrotem, `podKontenerem` — tyle od początku cofania rama dochodzi do kontenera. */
export const CZASY_WOZU = (() => { const luz = C.odjazd - H - C.naWozie[0] - C.kontener[0] / 2; let t = 0; while (t < NAZAD.tr && droga(NAZAD, C.odjazd, t, C.tyl[1]) < luz) t += 0.01; return Object.freeze({ doPrzodu: TAM.tr, cofa: NAZAD.tr, podKontenerem: t }); })();
/**
 * Wóz `p` z `M.postoje` jest na chodniku: dojeżdża ostatnie centymetry, oddaje kontener, odjeżdża do przodu, czeka i cofa pod uniesiony pusty. Prawda, dopóki nie może wracać na ulicę. Mech trafia w kontener,
 * bo pod nim wóz stoi zawsze dokładnie w `miejsce.woz`.
 */
export function naStanowisku(M, p, dt) {
  const K = p.dane.budowa, { B } = K, m = B.miejsce, t = M.czas; K.v = 0;
  if (K.etap === 'czeka' || K.etap === 'cofa') K.zaIle = NAZAD.tr + (K.etap === 'cofa' ? K.od - t : B.pustyGotowy ? 0 : Math.max(0, K.od + B.czeka - t));
  if (K.etap === 'wraca') return false;
  if (K.etap === 'jedzie') {
    const W = m.woz, d = p.dociaga ??= { x: p.x, y: p.y, kurs: p.kurs, droga: p.droga, t: 0, l: (W.x - p.x) * Math.cos(W.kurs) + (W.y - p.y) * Math.sin(W.kurs) }; d.t += dt;
    const czas = Math.max(0.6, 3 * Math.abs(d.l)), u = Math.min(1, d.t / czas), f = u * u * (3 - 2 * u), dk = Math.atan2(Math.sin(W.kurs - d.kurs), Math.cos(W.kurs - d.kurs));
    p.x = d.x + (W.x - d.x) * f; p.y = d.y + (W.y - d.y) * f; p.kurs = d.kurs + dk * f; p.droga = d.droga + d.l * f; K.zaIle = Math.max(0, czas - d.t);
    if (u < 1) return true;
    if (p.ulica) { p.ulica.s = m.dokad.miejsce.przod; p.ulica.lat = m.tor.lat; }
    p.naOsi = 0; K.etap = 'oddaje'; K.stoiOd = t; K.poza = { x: p.x, y: p.y, z: p.z, kurs: p.kurs };
    return true;
  }
  const jedz = (P, a, od, zn) => { const u = od + zn * (t - K.od >= P.tr ? C.odjazd : droga(P, C.odjazd, t - K.od, a)); pozaNaOsi(m, u, _u); p.x = _u[0]; p.y = _u[1]; p.kurs = _u[2]; p.droga += u - p.naOsi; K.v = (u - p.naOsi) / dt; p.naOsi = u; return t - K.od >= P.tr; }, dalej = (etap) => { K.etap = etap; K.od = t; };
  if (K.etap === 'oddaje') { if (t >= K.stoiOd + B.rozladunek) dalej('odjezdza'); } else if (K.etap === 'odjezdza') { if (jedz(TAM, C.przod[1], 0, 1)) dalej('czeka'); } else if (K.etap === 'czeka') { if (B.pustyGotowy || t >= K.od + B.czeka) dalej('cofa'); } else if (K.etap === 'cofa') { if (jedz(NAZAD, C.tyl[1], C.odjazd, -1)) { dalej('zabiera'); K.zabieraOd = t; } } else if (K.etap === 'zabiera' && t >= K.zabieraOd + B.zaladunek) K.odprawiony = true;
  return !K.odprawiony;
}
/** Wóz odjeżdża z chodnika podróżą `d`. */
export function odjezdzaZBudowy(K, d) { K.etap = 'wraca'; K.podroz = d; }
/** Co widać na karcie wozu, który jest na chodniku. */
export const coRobiNaBudowie = (K) => ({ oddaje: 'Oddaje kontener dźwigowemu', odjezdza: 'Robi miejsce dźwigowemu', czeka: 'Czeka na pusty kontener', cofa: 'Cofa po pusty kontener', zabiera: 'Zabiera pusty kontener' })[K.etap] ?? 'Odjeżdża z budowy';
