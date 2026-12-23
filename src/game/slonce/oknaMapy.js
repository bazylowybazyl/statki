// MAPA SŁOŃCA — HARMONOGRAM OKIEN (moduł czysty: bez three i DOM). Obraz i kernele: `src/3d/slonce/mapaSlonca.js`.
//
// Mapa to kilka poziomów gęstości. Teksele leżą w płaszczyźnie prostopadłej do promieni: u, v — osie mapy, w — położenie wzdłuż
// promienia ku Słońcu (w = P·L). Numer teksela jest bezwzględny (floor(u / e)), w teksturze leży pod resztą z dzielenia przez
// `BOK`. Miasto stoi, więc policzony teksel jest ważny, dopóki mieści się w oknie poziomu; w locie dochodzą paski.
//
// OKNO pamięta prostokąt teksli naprawdę policzonych. Rośnie tylko o całe paski, a to, co wypada poza okno, oddaje od razu, więc
// pasek pisany w toku nigdy nie nadpisuje teksla, który ktoś jeszcze czyta. Materiał dostaje z niego `zakres` (metry od oka):
//   - zwęża się natychmiast, gdy paska zabraknie, a rozszerza powoli, więc brzeg nie skacze o szerokość paska;
//   - nie przekracza stałego prostokąta wokół środka okna (`polowa`), więc w równym locie w ogóle się nie rusza.
// Okno przesuwa się o cały pasek z zapasem (`DRGANIE`), więc drżenie kamery na granicy paska nie liczy go w kółko.
// EPOKA: osie i kierunek okna stoją od jego założenia. Gdy Słońce obróci się o `katNowejOsi`, poziom zbiera się od nowa w zapasowej
// warstwie i podmienia w całości. Obrót ponad `katResetu` (przełącznik F2, skok na drugą stronę ringu) gasi wszystko od razu.
//
// AGENT: kernel poziomu czyta też rzadsze poziomy (`krokiPromienia`). Zadanie wychodzi dopiero, gdy ich okna pokrywają kawałek
// z zapasem (`pokryte`) — kernel sam nie sprawdza zakresu, a teksel spoza okna to cień z innego miejsca. Dwa skutki:
//   - rzadsze okno nie może odjechać za wzrokiem kamery dalej, niż sięga gęstsze z promieniami: granicę liczy `naj` z rozmiarów okien,
//     więc zmiana nastaw nie zagłodzi gęstszego poziomu;
//   - po zmianie zabudowy poziomy wymieniają się od najrzadszego, a okno policzone z dawnego rzadszego zostaje `stare`: inaczej gęste
//     zapisałyby na stałe półcień zburzonego domu.

const { abs, floor, max, min, round, sqrt } = Math;

export const OKNA = Object.freeze({
  POZIOMY: Object.freeze([.5, 1.5, 4.5, 13.5]),   // teksel [m], od najgęstszego
  BOK: 2048, PAS: 64, MARGINES: 12,               // teksle: bok okna, szerokość paska, zapas celu roboczego wokół kawałka
  // Długość kawałka paska przy 240 klatkach (wolniejsze klatki biorą do czterech naraz). Krótszy ma niższy szczyt, ale połowa jego
  // czasu to koszt stały: na RTX 5080 512 teksli zajmuje ok. .18 ms, 1024 — .23, cały pasek .33–.56. Najdroższy jest poziom 4,5 m.
  KAWALEK: Object.freeze([768, 768, 512, 768]),
  ZAKRES_W: 4096,                                 // [m] położenie wzdłuż promienia jest zapisane modulo tyle
  WARSTW: 5,                                      // poziomy i jedna zapasowa na wymianę epoki
  // Teksele: zapas odczytu przy brzegu okna, droga oka, zanim pasek zdąży powstać, i zapas przy przesuwaniu okna o pasek.
  BRZEG: 4, LUZ: 40, DRGANIE: 12,
  PRZEJSCIE: Object.freeze([.15, .2, .35, .3]),   // szerokość przejścia do rzadszego poziomu, ułamek połowy okna
  // Poziom działa poniżej tej wysokości nad miastem [m] i prędkości oka [m/s]; wraca przy .8 progu.
  WYSOKOSC: Object.freeze([320, 2500, 8000, 24000]), PREDKOSC: Object.freeze([400, 1800, 4000, 30000]), POWROT: .8,
  // Środek okna idzie ku miejscu, na które patrzy kamera, najdalej o ten ułamek połowy okna (i nie dalej niż `naj`).
  PRZESUNIECIE: Object.freeze([0, .35, 1, .6]), MARTWE: .12, CZAS_PRZESUNIECIA: 1.5,
  katNowejOsi: Object.freeze([1e-3, 1.5e-3, 3e-3, 4e-3]), katResetu: .02,   // [rad]
  NAJNIZEJ: .1,                                   // L.z, poniżej którego mapy nie ma
  // Ustępowanie pracy innych (`wolno: false`): zawsze co najmniej jedna klatka, dalej do tylu sekund — krócej, gdy to `pilne`: poziomu
  // jeszcze nie widać (start, skok kamery) albo zużył połowę `LUZ` i zaraz zacząłby się zwężać.
  CZEKAJ: Object.freeze([.012, .1]),
  GLEBIA: 20000,                                  // [m] najdalsza powierzchnia w kawałku, licząc wzdłuż promienia od oka
  CIETA: .09,                                     // [s] zegar efektów gry ucina klatkę do .1 s: droga oka jest wtedy dłuższa niż czas
  BEZ_POSTEPU: 2,                                 // [s] po tylu wymiana, która nie dostała kawałka, oddaje zapasową warstwę innym
  WLACZ: .4, WYLACZ: .2, ROSNIE: .35, GASNIE: .2, ROZSZERZA: .6   // udział okna, przy którym poziom wchodzi i schodzi; czasy [s]
});

/** Promienie do tarczy Słońca: wspólne dla kerneli i harmonogramu. Liczby sprawdzone wobec wzorca promieniowego. */
export const PROMIENIE = Object.freeze({
  ILE: 24, WSTEP: 9, KROK: 1.5, OD: Object.freeze([1.5, 3, 5, 8]), ZASIEG: 900, GRUBOSC: 25,
  // Krok bierze pierwszy poziom, którego teksel to CO NAJMNIEJ tyle przesunięcia promienia w bok: cztery teksele pokrywają wtedy
  // odstęp między promieniami tarczy. Gęstszy poziom dałby szum, a rzadszy zbyt szeroki półcień.
  STOZEK: .3,
  W_CELU: 10,                                     // [teksle] do tylu kernel czyta z celu roboczego
  NAD: Object.freeze([2, 2, 3, 3]),               // ile razy cel roboczy jest gęstszy od mapy
  WLASNA: 2.65, WLASNA_TEKSEL: 4                  // promień ze ściany i dachu omija własną powierzchnię: metry i teksele czytanej mapy
});

/**
 * Kroki promienia dla poziomu `l`: d — odległość [m], p — poziom, z którego krok czyta, tau — odcinek, za który odpowiada, licząc od d.
 * Promień ze ściany albo dachu zaczyna ten odcinek o `nad` dalej. Przy przejściu na rzadszy poziom `nad` skacze (z 6 do 57 m), więc
 * krok przed zmianą jest dłuższy o `dalej`. Bez tego przeszkody 204–230 m od dachu nie widział żaden krok.
 */
export function krokiPromienia(l, alfa, poziomy = OKNA.POZIOMY, K = PROMIENIE) {
  const kroki = [], ostatni = poziomy.length - 1;
  for (let d = K.OD[l]; d < K.ZASIEG; d *= K.KROK) {
    let p = l;
    while (p < ostatni && alfa * d > max(poziomy[p] / K.STOZEK, p === l ? K.W_CELU * poziomy[l] : 0)) p++;
    const nad = K.WLASNA + K.WLASNA_TEKSEL * (p === l ? poziomy[l] / K.NAD[l] : poziomy[p]), przed = kroki[kroki.length - 1];
    if (przed) przed.dalej = max(0, nad - przed.nad);
    kroki.push({ d, p, tau: d * (K.KROK - 1) + K.GRUBOSC, nad, dalej: 0 });
  }
  return kroki;
}

export const mod = (a, b) => a - floor(a / b) * b;

/** Osie mapy dla kierunku do Słońca (jednostkowy, z > 0) → out[0…8]: U, V, L. U leży w poziomie, V = U × L. */
export function ramaSlonca(x, y, z, out) {
  const h = sqrt(x * x + y * y), a = h > 1e-6 ? y / h : 1, b = h > 1e-6 ? -x / h : 0;
  out[0] = a; out[1] = b; out[2] = 0;
  out[3] = b * z; out[4] = -a * z; out[5] = a * y - b * x;
  out[6] = x; out[7] = y; out[8] = z;
  return out;
}

const rzut = (o, i, x, y, z) => o[i] * x + o[i + 1] * y + o[i + 2] * z;

export function oknaMapy({ alfa = 0, poziomy = OKNA.POZIOMY, nastawy = OKNA } = {}) {
  const K = nastawy, N = K.BOK, PAS = K.PAS, ile = poziomy.length;
  const polowaOkna = N / 2 - PAS / 2 - K.DRGANIE - K.BRZEG - K.LUZ;   // teksle
  // Które rzadsze poziomy czyta kernel i jak daleko w bok od kawałka [m].
  const siega = poziomy.map((_, l) => {
    const r = new Float64Array(ile);
    for (const k of krokiPromienia(l, alfa, poziomy)) if (k.p !== l) r[k.p] = max(r[k.p], alfa * k.d + 3 * poziomy[k.p]);
    return r;
  });
  const okna = Array.from({ length: K.WARSTW }, (_, warstwa) => ({
    warstwa, poziom: -1, osie: new Float64Array(9), stare: false,
    u: 0, v: 0, w: 0,               // oko w osiach okna [m]
    su: 0, sv: 0,                   // środek okna wobec oka [m]
    cel: new Float64Array(2).fill(NaN),   // pierwsza kolumna i wiersz okna, do którego prostokąt dąży [teksle]
    u0: 0, u1: 0, v0: 0, v1: 0,     // policzony prostokąt [teksle], pusty: u0 = u1
    pasek: { jest: false, pierwszy: false, os: 0, a: 0, a0: 0, a1: 0, b: 0 }
  }));
  const stan = poziomy.map((e, nr) => ({
    nr, e, polowa: polowaOkna * e, przejscie: K.PRZEJSCIE[nr] * polowaOkna * e,
    okno: null, nowe: null, wlaczony: false, wchodzi: false, moc: 0,
    przesuniecie: new Float64Array(3), jedzie: false,
    naj: 0,                         // najdalsze przesunięcie środka okna od oka [m]
    zakres: new Float64Array(4)     // od, do wzdłuż u i od, do wzdłuż v, względem oka [m]
  }));
  // Okno `s` musi zawsze objąć całe okno gęstszego poziomu `g` razem z tym, dokąd sięgają jego promienie. Oba środki idą w tę samą
  // stronę, więc liczy się różnica przesunięć; każdy może stać o `MARTWE` od swojego miejsca.
  for (const s of stan) {
    s.naj = K.PRZESUNIECIE[s.nr] * s.polowa;
    for (const g of stan) if (siega[g.nr][s.nr] > 0) {
      const zapas = (N / 2 - PAS / 2 - K.DRGANIE) * s.e - (N / 2 + PAS / 2 + K.DRGANIE) * g.e - siega[g.nr][s.nr] - (K.katNowejOsi[s.nr] + K.katNowejOsi[g.nr]) * K.GLEBIA;
      s.naj = max(0, min(s.naj, zapas + (g.naj > 0 ? max(0, g.naj - K.MARTWE * (g.polowa + s.polowa)) : 0)));
    }
  }
  const zadanie = { okno: null, poziom: 0, warstwa: 0, os: 0, a: 0, b: 0, dl: 0 };
  // Liczby zmieniane co klatkę leżą w tablicach: ułamek w zmiennej domknięcia albo w argumencie to nowy obiekt V8 na klatkę.
  const L = new Float64Array(3), oko = new Float64Array(3), widok = new Float64Array(3), osieTeraz = new Float64Array(9);
  const Z = new Float64Array(4), DT = 0, TAKT = 1, PREDKOSC = 2, CZEKA = 3;
  Z[TAKT] = 1 / 240;
  const STOI = new Float64Array(ile), PRZERWA = new Float64Array(ile);   // [s] na poziom: wymiana bez kawałka, odpoczynek po oddaniu warstwy
  let jest = false, nisko = false, dziwna = false, zlecen = 0, zajetych = 0;

  const pusto = (o) => o.u1 <= o.u0;
  const wyczysc = (o) => { o.u0 = o.u1 = o.v0 = o.v1 = 0; o.pasek.jest = false; };
  const oddaj = (o) => { wyczysc(o); o.poziom = -1; o.stare = false; };
  /** Bieżące osie Słońca. Wszystko, co okno policzyło albo zaczęło w dawnych, przepada razem z paskiem w toku. */
  const noweOsie = (o) => { o.osie.set(osieTeraz); o.cel[0] = o.cel[1] = NaN; wyczysc(o); };
  /** Czy kernel poziomu czytałby rzadszy poziom z zabudową sprzed zmiany. */
  const rzadszyStary = (l) => { for (let p = l + 1; p < ile; p++) if (siega[l][p] > 0 && stan[p].okno !== null && stan[p].okno.stare) return true; return false; };
  const pelne = (o) => o.u0 === o.cel[0] && o.v0 === o.cel[1] && o.u1 === o.u0 + N && o.v1 === o.v0 + N;

  /** Jedna wymiana naraz: druga zajęłaby warstwę poziomu, który właśnie się włącza. */
  const trwaWymiana = () => { for (const s of stan) if (s.nowe) return true; return false; };
  function zaloz(poziom) {
    for (const o of okna) if (o.poziom < 0) {
      o.poziom = poziom; o.stare = rzadszyStary(poziom); noweOsie(o);
      return o;
    }
    return null;
  }
  function zgasPoziom(s) {
    if (s.okno) oddaj(s.okno);
    if (s.nowe) oddaj(s.nowe);
    s.okno = s.nowe = null; s.moc = 0; s.wchodzi = false; s.zakres.fill(0); STOI[s.nr] = PRZERWA[s.nr] = 0;
  }
  /** Wszystkie poziomy do zera: materiały wracają do dawnego cienia, okna zbiorą się od nowa. */
  function reset() { for (const s of stan) zgasPoziom(s); }
  /** Zabudowa się zmieniła: każdy poziom zbiera się od nowa w tle, od najrzadszego; do wymiany zostaje dawna treść. */
  function uniewaznij() { for (const s of stan) { if (s.okno) s.okno.stare = true; if (s.nowe) { oddaj(s.nowe); s.nowe = null; } } }

  const kat = (o) => { const a = o.osie[6] - L[0], b = o.osie[7] - L[1], c = o.osie[8] - L[2]; return sqrt(a * a + b * b + c * c); };

  /** Oko w osiach okna, okno docelowe i przycięcie prostokąta do niego. */
  function ustawOkno(o, s) {
    const A = o.osie, e = s.e, q = s.przesuniecie, x = oko[0], y = oko[1], z = oko[2];
    o.u = rzut(A, 0, x, y, z); o.v = rzut(A, 3, x, y, z); o.w = rzut(A, 6, x, y, z);
    o.su = rzut(A, 0, q[0], q[1], q[2]); o.sv = rzut(A, 3, q[0], q[1], q[2]);
    const cu = (o.u + o.su) / e, cv = (o.v + o.sv) / e, zapas = PAS / 2 + K.DRGANIE;
    if (!(abs(cu - N / 2 - o.cel[0]) <= zapas)) o.cel[0] = round(cu / PAS) * PAS - N / 2;
    if (!(abs(cv - N / 2 - o.cel[1]) <= zapas)) o.cel[1] = round(cv / PAS) * PAS - N / 2;
    if (pusto(o)) return;
    const u0 = o.cel[0], v0 = o.cel[1];
    o.u0 = max(o.u0, u0); o.u1 = min(o.u1, u0 + N); o.v0 = max(o.v0, v0); o.v1 = min(o.v1, v0 + N);
    // Prostokąt bez środka okna nic nie daje, a doliczanie od jego brzegu odwlekałoby środek. Moc spada razem z nim: inaczej
    // poziom świeciłby jednym świeżym paskiem.
    if (o.u0 <= cu && cu < o.u1 && o.v0 <= cv && cv < o.v1) return;
    wyczysc(o);
    if (o === s.okno) { s.moc = 0; s.wchodzi = false; }
  }

  /** Następny pasek okna: od środka na zewnątrz, zawsze przy brzegu, który leży najbliżej środka. */
  function wybierzPasek(o, e) {
    const p = o.pasek, u0 = o.cel[0], v0 = o.cel[1], cu = (o.u + o.su) / e, cv = (o.v + o.sv) / e;
    if (pusto(o)) { p.jest = p.pierwszy = true; p.os = 1; p.b = floor(cv / PAS) * PAS; p.a0 = p.a = u0; p.a1 = u0 + N; return true; }
    let naj = Infinity, os = 0, b = 0;
    if (o.v1 < v0 + N && o.v1 - cv < naj) { naj = o.v1 - cv; os = 1; b = o.v1; }
    if (o.v0 > v0 && cv - o.v0 < naj) { naj = cv - o.v0; os = 1; b = o.v0 - PAS; }
    if (o.u1 < u0 + N && o.u1 - cu < naj) { naj = o.u1 - cu; os = 0; b = o.u1; }
    if (o.u0 > u0 && cu - o.u0 < naj) { naj = cu - o.u0; os = 0; b = o.u0 - PAS; }
    if (naj === Infinity) return false;
    p.jest = true; p.pierwszy = false; p.os = os; p.b = b; p.a0 = p.a = os ? o.u0 : o.v0; p.a1 = os ? o.u1 : o.v1;
    return true;
  }
  /** Czy pasek w toku ma jeszcze sens: leży w oknie i dotyka prostokąta. */
  function pasekWazny(o) {
    const p = o.pasek, b0 = o.cel[p.os ? 1 : 0];
    if (p.b < b0 || p.b + PAS > b0 + N) return false;
    if (p.pierwszy) return pusto(o);
    if (pusto(o)) return false;
    return p.os ? p.b === o.v1 || p.b + PAS === o.v0 : p.b === o.u1 || p.b + PAS === o.u0;
  }
  const koniecPaska = (o) => { const p = o.pasek, n = o.cel[p.os ? 0 : 1]; return p.pierwszy ? min(p.a1, n + N) : p.os ? o.u1 : o.v1; };
  const poczatekPaska = (o) => { const p = o.pasek, n = o.cel[p.os ? 0 : 1]; return p.pierwszy ? max(p.a0, n) : p.os ? o.u0 : o.v0; };

  /** Rzadsze poziomy czytane przez kernel mają policzone wszystko wokół kawałka. Kawałek przeliczam na osie każdego z nich: przy zenicie
   *  małemu obrotowi Słońca odpowiada duży obrót osi u i v. */
  function pokryte(l, o, os, a, b, dl) {
    const e = poziomy[l], a0 = a * e - (os ? o.u : o.v), a1 = a0 + dl * e, b0 = b * e - (os ? o.v : o.u), b1 = b0 + PAS * e;
    const u0 = os ? a0 : b0, u1 = os ? a1 : b1, v0 = os ? b0 : a0, v1 = os ? b1 : a1;
    for (let p = l + 1; p < ile; p++) {
      if (!(siega[l][p] > 0)) continue;
      const R = stan[p].okno;
      if (!R || pusto(R)) return false;
      const f = poziomy[p], z = siega[l][p], A = o.osie, G = R.osie;
      const uu = rzut(G, 0, A[0], A[1], A[2]), vu = rzut(G, 0, A[3], A[4], A[5]), wu = abs(rzut(G, 0, A[6], A[7], A[8])) * K.GLEBIA + z;
      if (min(u0 * uu, u1 * uu) + min(v0 * vu, v1 * vu) - wu < R.u0 * f - R.u || max(u0 * uu, u1 * uu) + max(v0 * vu, v1 * vu) + wu > R.u1 * f - R.u) return false;
      const uv = rzut(G, 3, A[0], A[1], A[2]), vv = rzut(G, 3, A[3], A[4], A[5]), wv = abs(rzut(G, 3, A[6], A[7], A[8])) * K.GLEBIA + z;
      if (min(u0 * uv, u1 * uv) + min(v0 * vv, v1 * vv) - wv < R.v0 * f - R.v || max(u0 * uv, u1 * uv) + max(v0 * vv, v1 * vv) + wv > R.v1 * f - R.v) return false;
    }
    return true;
  }

  /** Kawałek paska tego okna albo false. Przyjęty kawałek od razu liczy się jako zrobiony: wołający wykonuje go w tej klatce. */
  function wez(l, o, naraz) {
    if (!o) return false;
    const p = o.pasek, e = poziomy[l];
    // Pierwszy pasek, który jeszcze nie ruszył, wybiera się od nowa: środek okna mógł odjechać, gdy czekał na rzadszy poziom.
    if (p.jest && (!pasekWazny(o) || (p.pierwszy && p.a === p.a0))) p.jest = false;
    if (!p.jest && !wybierzPasek(o, e)) return false;
    // Okno odjechało dalej, niż sięga początek pierwszego paska: tego, co przed przerwą, nie liczę, więc zaczyna się za nią.
    if (p.pierwszy && poczatekPaska(o) > p.a) p.a0 = p.a = poczatekPaska(o);
    const dlugosc = naraz ? N : min(N, K.KAWALEK[l] * max(1, min(4, round(Z[TAKT] * 240)))), od = max(p.a, poczatekPaska(o)), kon = koniecPaska(o), dl = min(dlugosc, kon - od);
    if (dl > 0) {
      if (!pokryte(l, o, p.os, od, p.b, dl)) return false;
      zadanie.okno = o; zadanie.poziom = l; zadanie.warstwa = o.warstwa; zadanie.os = p.os; zadanie.a = od; zadanie.b = p.b; zadanie.dl = dl;
      p.a = od + dl;
      if (o === stan[l].nowe) STOI[l] = 0;
    }
    if (p.a >= kon || dl <= 0) dolacz(o);
    return dl > 0;
  }
  function dolacz(o) {
    const p = o.pasek;
    p.jest = false;
    if (p.pierwszy) {
      const od = poczatekPaska(o), kon = koniecPaska(o);
      if (kon - od < N / 2) return;   // oko odjechało w trakcie: lepiej zacząć od nowego środka
      o.u0 = od; o.u1 = kon; o.v0 = p.b; o.v1 = p.b + PAS;
    }
    else if (p.os) { if (p.b === o.v1) o.v1 += PAS; else o.v0 -= PAS; }
    else if (p.b === o.u1) o.u1 += PAS; else o.u0 -= PAS;
  }

  function zlec(naraz) {
    // Co trzecie zadanie należy do wymiany epoki: przy szybkim locie zwykłe paski zajęłyby każdą klatkę.
    const wymianaPrzed = zlecen % 3 === 2;
    for (let tura = 0; tura < 2; tura++) {
      const wymiana = (tura === 0) === wymianaPrzed;
      for (let l = ile - 1; l >= 0; l--) {
        const s = stan[l];
        if (s.wlaczony && wez(l, wymiana ? s.nowe : s.okno, naraz)) { zlecen++; return true; }
      }
    }
    return false;
  }

  function przesun(s, naraz) {
    const cx = widok[0], cy = widok[1], cz = widok[2], dt = Z[DT], q = s.przesuniecie, dl = sqrt(cx * cx + cy * cy + cz * cz), m = dl > s.naj ? s.naj / dl : 1;
    const x = cx * m - q[0], y = cy * m - q[1], z = cz * m - q[2], d = sqrt(x * x + y * y + z * z), krok = dt * s.polowa / K.CZAS_PRZESUNIECIA;
    if (d > K.MARTWE * s.polowa) s.jedzie = true;
    if (!s.jedzie && !naraz) return;
    const f = naraz || d <= krok ? 1 : krok / d;
    q[0] += x * f; q[1] += y * f; q[2] += z * f;
    if (f === 1) s.jedzie = false;
  }

  /** Zakres i moc, które czyta materiał: po wykonaniu zadania tej klatki. */
  function podajZakres(s, naraz) {
    const o = s.okno, z = s.zakres, dt = Z[DT];
    if (!o || pusto(o)) { s.moc = 0; s.wchodzi = false; z.fill(0); return; }
    const e = s.e, brzeg = K.BRZEG * e, swieze = s.moc === 0 && !s.wchodzi, krok = naraz ? Infinity : dt * s.polowa / K.ROZSZERZA;
    for (let k = 0; k < 2; k++) {
      const a = k ? o.v : o.u, c = k ? o.sv : o.su, r0 = (k ? o.v0 : o.u0) * e - a + brzeg, r1 = (k ? o.v1 : o.u1) * e - a - brzeg;
      const od = max(r0, c - s.polowa), doo = min(r1, c + s.polowa);
      if (swieze) { z[2 * k] = od; z[2 * k + 1] = doo; continue; }
      z[2 * k] = max(od, z[2 * k] - krok); z[2 * k + 1] = min(doo, z[2 * k + 1] + krok);
    }
    const udzial = min(z[1] - z[0], z[3] - z[2]) / (2 * s.polowa);
    s.wchodzi = s.wlaczony && udzial > (s.wchodzi ? K.WYLACZ : K.WLACZ);
    if (naraz) s.moc = s.wchodzi ? 1 : 0;
    else s.moc = s.wchodzi ? min(1, s.moc + dt / K.ROSNIE) : max(0, s.moc - dt / K.GASNIE);
  }

  /** Czy jakiegoś poziomu jeszcze nie widać albo zużył już połowę zapasu drogi. */
  function pilne() {
    for (const s of stan) {
      const o = s.okno;
      if (!s.wlaczony) continue;
      if (!(s.moc > 0) || o === null || pusto(o)) return true;
      const luz = min(min(o.su - s.polowa - (o.u0 * s.e - o.u), o.u1 * s.e - o.u - o.su - s.polowa), min(o.sv - s.polowa - (o.v0 * s.e - o.v), o.v1 * s.e - o.v - o.sv - s.polowa));
      if (luz < (K.BRZEG + K.LUZ / 2) * s.e) return true;
    }
    return false;
  }

  const zdarzenie = { wolno: true, wysokosc: 0, x: 0, y: 0, z: 0, naraz: false };
  /**
   * Raz na klatkę. gdzie { x, y, z } — oko w układzie stałym względem zabudowy [m, double], slonce { x, y, z } — kierunek do Słońca, dt [s].
   * `w` — { wolno: czy klatka ma miejsce na pracę, wysokosc: oka nad miastem, x, y, z: miejsce, na które patrzy kamera, względem
   * oka, naraz: bez wygładzania i podziału na kawałki (zbieranie pod kurtyną) }. Zwraca `zadanie` (ten sam obiekt) albo null.
   */
  function krok(gdzie, slonce, dtKlatki, w = zdarzenie) {
    const lx = slonce.x, ly = slonce.y, lz = slonce.z, dl = sqrt(lx * lx + ly * ly + lz * lz) || 1, naraz = w.naraz === true, dt = Z[DT] = min(.25, max(0, dtKlatki));
    L[0] = lx / dl; L[1] = ly / dl; L[2] = lz / dl;
    if (dt > 0) {
      Z[TAKT] += (dt - Z[TAKT]) * .1;
      const a = gdzie.x - oko[0], b = gdzie.y - oko[1], c = gdzie.z - oko[2], v = sqrt(a * a + b * b + c * c) / dt, bylaDziwna = dziwna;
      // Jedna klatka z nagłą prędkością to przestawienie kamery albo przycięcie gry, dopiero druga z rzędu — lot.
      dziwna = dt >= K.CIETA || v > 2 * Z[PREDKOSC] + 1000;
      if (jest && (!dziwna || bylaDziwna)) Z[PREDKOSC] += (v - Z[PREDKOSC]) * min(1, dt / .2);
    }
    if (naraz) Z[PREDKOSC] = 0;
    oko[0] = gdzie.x; oko[1] = gdzie.y; oko[2] = gdzie.z; widok[0] = w.x; widok[1] = w.y; widok[2] = w.z; jest = true;
    nisko = L[2] < K.NAJNIZEJ * (nisko ? 1.2 : 1);
    if (nisko) { reset(); return null; }
    ramaSlonca(L[0], L[1], L[2], osieTeraz);
    for (const o of okna) if (o.poziom >= 0 && kat(o) > K.katResetu) { reset(); break; }

    for (let l = ile - 1; l >= 0; l--) {
      const s = stan[l], f = s.wlaczony ? 1 : K.POWROT;
      s.wlaczony = w.wysokosc < K.WYSOKOSC[s.nr] * f && (naraz || Z[PREDKOSC] < K.PREDKOSC[s.nr] * f);
      przesun(s, naraz || !s.okno);
      if (s.wlaczony && !s.okno) s.okno = zaloz(s.nr);
      if (!s.wlaczony && s.okno && s.moc === 0) zgasPoziom(s);
      if (s.okno) ustawOkno(s.okno, s);
      PRZERWA[l] = max(0, PRZERWA[l] - dt);
      if (s.nowe && (STOI[l] += dt) > K.BEZ_POSTEPU) { oddaj(s.nowe); s.nowe = null; STOI[l] = 0; PRZERWA[l] = K.BEZ_POSTEPU / 2; }
      if (s.wlaczony && s.okno && !s.nowe && ((s.okno.stare && !rzadszyStary(l)) || kat(s.okno) > K.katNowejOsi[l])) {
        if (pusto(s.okno)) { noweOsie(s.okno); s.okno.stare = rzadszyStary(l); ustawOkno(s.okno, s); }
        else if (PRZERWA[l] === 0 && !trwaWymiana()) { s.nowe = zaloz(l); STOI[l] = 0; }
      }
      if (s.nowe) ustawOkno(s.nowe, s);
    }

    const zajeta = w.wolno === false;
    Z[CZEKA] = zajeta ? Z[CZEKA] + dt : 0; zajetych = zajeta ? zajetych + 1 : 0;
    let jestZadanie = false;
    if (naraz || !zajeta || (zajetych > 1 && Z[CZEKA] > K.CZEKAJ[0] && (Z[CZEKA] > K.CZEKAJ[1] || pilne()))) {
      jestZadanie = zlec(naraz);
      if (jestZadanie) { Z[CZEKA] = 0; zajetych = 0; }
    }
    for (const s of stan) {
      if (s.nowe && pelne(s.nowe)) { oddaj(s.okno); s.okno = s.nowe; s.nowe = null; }
      podajZakres(s, naraz);
    }
    return jestZadanie ? zadanie : null;
  }

  const zapowiedz = { okno: null, poziom: ile - 1, warstwa: 0, os: 0, a: 0, b: 0, dl: N };
  /** Pasek najrzadszego poziomu, który przyjdzie jako następny, gdy oko poleci dalej tak samo: `os` 0 — kolumny, 1 — wiersze. Null, gdy
   *  oko stoi w środku okna albo okno się jeszcze zbiera. Pozwala przygotować listę zabudowy w klatce bez kawałka. */
  function nastepny(os) {
    const s = stan[ile - 1], o = s.okno;
    if (!s.wlaczony || o === null || !pelne(o)) return null;
    const d = (os ? o.v + o.sv : o.u + o.su) / s.e - N / 2 - o.cel[os];
    if (abs(d) < K.DRGANIE) return null;
    zapowiedz.okno = o; zapowiedz.warstwa = o.warstwa; zapowiedz.os = os; zapowiedz.a = o.cel[os ? 0 : 1]; zapowiedz.b = o.cel[os] + (d > 0 ? N : -PAS);
    return zapowiedz;
  }

  return {
    krok, reset, uniewaznij, nastepny, stan, okna, siega,
    /** Czy każdy włączony poziom ma całe okno i żadna wymiana nie trwa. */
    get gotowe() { return !nisko && stan.every((s) => !s.wlaczony || (s.okno !== null && pelne(s.okno) && !s.nowe)); },
    get predkosc() { return Z[PREDKOSC]; },
    /** Słońce za nisko nad poziomem: mapy nie ma (stan z ostatniego kroku). */
    get nisko() { return nisko; }
  };
}
