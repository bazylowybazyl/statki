// Plan miasta — KSZTAŁTY stref (metry, x = wschód, y = północ). Kształt to drzewo DANYCH (da się zapisać JSON-em):
// prymitywy (prostokąt, koło, elipsa, wielokąt, wycinek pierścienia, pas) i działania (suma, część wspólna, różnica,
// odsunięcie). Funkcja odległości ze znakiem (ujemna w środku) odpowiada „w kształcie / poza” i mówi, jak daleko
// do krawędzi; z niej powstaje obrys (pierścienie wielokątów z dokładnymi narożami), pole, obwód, trójkąty płyty
// gruntu i test „prostokąt w kształcie” dla zabudowy. Czysty JS (przeglądarka i Node): bez three, DOM
// i Math.random — wynik zależy tylko od kształtu i opcji.
//
// Kształt traktuj jak wartość niezmienną: skompilowane drzewo i obrysy są w pamięci podręcznej (`WeakMap` po
// obiekcie kształtu). Konstruktory zwracają obiekty zamrożone; kształt z `JSON.parse` działa tak samo.
//
// OBRYS (`naWielokaty`) — metoda:
//  1. Kratka węzłów nad ramką kształtu (bok komórki h z najmniejszego wymiaru prymitywów, najwyżej 8 m, z limitem
//     liczby komórek). Komórki daleko od krawędzi odpadają drzewem czwórkowym: funkcja odległości jest
//     1-lipschitzowska (|odl| ≤ prawdziwa odległość od krawędzi), więc |odl(środek)| > pół przekątnej = w obszarze
//     nie ma krawędzi. Liczymy tylko pas komórek przy krawędzi.
//  2. Przecięcia krawędzi kratki z krawędzią kształtu: zmiana znaku → metoda Illinois (punkt LEŻY na krawędzi,
//     |odl| < 1e-9 m). Ten sam znak, ale |odl(a)| + |odl(b)| < bok → możliwe dwa przecięcia (wąskie pasmo
//     przechodzi między węzłami) → szukanie połowieniem do boku / 128.
//  3. Marsz kwadratów z dowolną parzystą liczbą przecięć na obwodzie komórki (parowanie łukami obwodu;
//     niejednoznaczność rozstrzyga znak odległości w punkcie między łukami „w środku”). Krawędź idzie
//     z wnętrzem po LEWEJ — pierścienie zewnętrzne wychodzą przeciwnie do zegara, otwory zgodnie.
//  4. Ostre naroża: każdy punkt zna „ściankę” (prymityw + bok / łuk / wierzchołek), która dała mu odległość.
//     Między punktami z różnych ścianek liczymy naroże metodą Newtona na układzie dwóch równań ścianek (starty:
//     przecięcie stycznych jak w dual contouring, środek cięciwy, końce) — dokładne dla prostych i łuków. Naroże
//     musi leżeć na krawędzi kształtu i obu prymitywów (nie na przedłużeniu ścianki), a obie nowe cięciwy — iść po
//     swoich ściankach. Styk styczny (np. bok pasu z zaokrąglonym końcem) nie jest narożem.
//  5. Zagęszczanie: cięciwa odchylona od krawędzi o więcej niż tol / 16 (albo bez naroża między różnymi ściankami)
//     → punkt krawędzi nad jej środkiem (szukanie wzdłuż normalnej; przy fałszywym narożu — od niego, bo tam leży
//     brakujący kawałek, np. płaski czubek klina), rekurencyjnie. Wstawiane punkty zostają w komórce, w której marsz
//     utworzył odcinek (topologia z kratki), a podział idzie głębiej tylko, gdy odchyłka maleje.
//  6. Upraszczanie (zachłannie najdalsza cięciwa w tol − 3 · tol / 16) z narożami jako punktami stałymi: prosta =
//     2 punkty, łuk tylko tyle punktów, ile wymaga tolerancja; cięciwy, które przecięłyby inny kawałek obrysu,
//     dostają z powrotem punkt (pierścienie zawsze bez przecięć).
//  7. Kontrola (7 próbek odległości na cięciwę, przecięcia odcinków): gdy obrys nie trzyma tolerancji, liczymy
//     z bokiem h/2, h/4, a na końcu h/4 w trybie bezpiecznym (komórki z kilkoma kawałkami krawędzi bez
//     zagęszczania); zostaje najlepsza próba.
// Ograniczenia: szczegół mniejszy niż komórka kratki (wyspa, czubek klina, pasmo węższe niż bok / 128 przecinające
// krawędź komórki), w którym spotykają się 3+ kawałki krawędzi, bywa przybliżony: cięciwa może tam odstawać od
// krawędzi bardziej niż tol (na 200 losowych blokach 750 × 540 m z 4–22 korytarzami: 193 w tol, reszta zwykle
// do 1,07 · tol, najgorzej ~1,5 · tol przy tol 0,25 i ~3 · tol przy tol 0,05 — w resztkach ułamka metra).
// Topologia jest zawsze poprawna (pierścienie bez przecięć). Odsunięcie złożonego kształtu jest dokładne tylko
// tam, gdzie odległość składników jest dokładna (prymitywy, część wspólna / różnica w środku, suma na zewnątrz).

const DWA_PI = Math.PI * 2;
const MNOZNIK_LISCIA = 4194304; // klucz ścianki = liść · 2^22 + ścianka

// ---------------------------------------------------------------------------------------------------------------
// Konstruktory (dane JSON, zamrożone)

const zamrozPunkty = (p) => Object.freeze(p.map((q) => Object.freeze([q[0], q[1]])));

/** Prostokąt: środek (x, y), obrót osi długiego boku [rad], wymiary dl × gl [m]. */
export const prostokat = (x, y, obrot, dl, gl) => Object.freeze({ t: 'prostokat', x, y, obrot, dl, gl });
/** Koło: środek, promień. */
export const kolo = (x, y, r) => Object.freeze({ t: 'kolo', x, y, r });
/** Elipsa: środek, obrót półosi a [rad], półosie a i b. */
export const elipsa = (x, y, obrot, a, b) => Object.freeze({ t: 'elipsa', x, y, obrot, a, b });
/** Wielokąt prosty (bez samoprzecięć), wklęsły dozwolony, dowolny kierunek obiegu. */
export const wielokat = (p) => Object.freeze({ t: 'wielokat', p: zamrozPunkty(p) });
/** Wycinek pierścienia: środek, promienie r0 < r1, od kat0 do kat1 przeciwnie do zegara [rad]. */
export const wycinekPierscienia = (x, y, r0, r1, kat0, kat1) =>
  Object.freeze({ t: 'wycinekPierscienia', x, y, r0, r1, kat0, kat1 });
/** Pas: łamana z połową szerokości `pol`, końce zaokrąglone (korytarz drogi, rzeki). */
export const pas = (p, pol) => Object.freeze({ t: 'pas', p: zamrozPunkty(p), pol });
/** Suma kształtów. */
export const suma = (...k) => Object.freeze({ t: 'suma', a: Object.freeze(k) });
/** Część wspólna kształtów. */
export const czesc = (...k) => Object.freeze({ t: 'czesc', a: Object.freeze(k) });
/** Różnica: a minus suma b. */
export const roznica = (a, ...b) => Object.freeze({ t: 'roznica', a, b: Object.freeze(b) });
/** Odsunięcie krawędzi: d > 0 do środka (kurczy), d < 0 na zewnątrz. */
export const odsuniecie = (k, d) => Object.freeze({ t: 'odsuniecie', k, d });

// ---------------------------------------------------------------------------------------------------------------
// Kompilacja drzewa: węzły z liczbami gotowymi do liczenia, ramki, liście ponumerowane (ścianki naroży)

const T_PROSTOKAT = 1, T_KOLO = 2, T_ELIPSA = 3, T_WIELOKAT = 4, T_WYCINEK = 5, T_PAS = 6;
const T_SUMA = 7, T_CZESC = 8, T_ROZNICA = 9, T_ODSUNIECIE = 10;

const _skompilowane = new WeakMap();

function liczba(v, co) {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new TypeError(`ksztalty: ${co} musi być liczbą skończoną (jest ${v})`);
  return v;
}
function nieujemna(v, co) {
  liczba(v, co);
  if (v < 0) throw new RangeError(`ksztalty: ${co} nie może być ujemne (jest ${v})`);
  return v;
}
function tablicaPunktow(p, co) {
  if (!Array.isArray(p)) throw new TypeError(`ksztalty: ${co} musi być tablicą punktów [[x, y], …]`);
  const xs = [], ys = [];
  for (const q of p) {
    const x = liczba(q[0], co), y = liczba(q[1], co);
    const n = xs.length;
    if (n > 0 && xs[n - 1] === x && ys[n - 1] === y) continue; // powtórzony punkt
    xs.push(x); ys.push(y);
  }
  return { xs, ys };
}

const PUSTA = () => new Float64Array([Infinity, Infinity, -Infinity, -Infinity]);
const poleRamki = (r) => (r[2] > r[0] && r[3] > r[1] ? (r[2] - r[0]) * (r[3] - r[1]) : 0);
function rozszerz(r, d) {
  return d > 0 ? new Float64Array([r[0] - d, r[1] - d, r[2] + d, r[3] + d]) : r;
}

/** Kompiluje (raz na obiekt kształtu) do drzewa węzłów. */
function kompiluj(k) {
  if (k === null || typeof k !== 'object') throw new TypeError('ksztalty: kształt musi być obiektem');
  let kc = _skompilowane.get(k);
  if (!kc) {
    const liscie = [];
    const korzen = wezel(k, liscie, 1, 0);
    let skala = Infinity;
    for (const l of liscie) skala = Math.min(skala, l.skala);
    kc = { korzen, liscie, skala: Number.isFinite(skala) ? Math.max(skala, 1e-3) : 1, obrysy: new Map(), indeksy: new Map() };
    _skompilowane.set(k, kc);
  }
  return kc;
}

/**
 * Węzeł drzewa. `zn`, `ods` — przekształcenie wartości liścia w drodze do korzenia (v ↦ zn · v + ods): różnica
 * odwraca znak odejmowanych, odsunięcie dodaje d. Dzięki temu ścianka (liść + numer) wystarcza do policzenia
 * naroża bez przechodzenia drzewa. `ramka` — ramka zachowawcza (kształt w niej); `oslona` — ramka, której
 * odległość ze znakiem ogranicza odległość węzła z dołu (do przycinania sumy).
 */
function wezel(k, liscie, zn, ods) {
  if (k === null || typeof k !== 'object') throw new TypeError('ksztalty: składnik kształtu musi być obiektem');
  switch (k.t) {
    case 'prostokat': {
      const x = liczba(k.x, 'prostokat.x'), y = liczba(k.y, 'prostokat.y'), ob = liczba(k.obrot ?? 0, 'prostokat.obrot');
      const hx = nieujemna(k.dl, 'prostokat.dl') / 2, hy = nieujemna(k.gl, 'prostokat.gl') / 2;
      const c = Math.cos(ob), s = Math.sin(ob);
      const ex = Math.abs(c) * hx + Math.abs(s) * hy, ey = Math.abs(s) * hx + Math.abs(c) * hy;
      return lisc(liscie, zn, ods, { typ: T_PROSTOKAT, x, y, c, s, hx, hy, skala: Math.min(hx, hy) },
        [x - ex, y - ey, x + ex, y + ey]);
    }
    case 'kolo': {
      const x = liczba(k.x, 'kolo.x'), y = liczba(k.y, 'kolo.y'), r = nieujemna(k.r, 'kolo.r');
      return lisc(liscie, zn, ods, { typ: T_KOLO, x, y, r, skala: r }, [x - r, y - r, x + r, y + r]);
    }
    case 'elipsa': {
      const x = liczba(k.x, 'elipsa.x'), y = liczba(k.y, 'elipsa.y');
      let ob = liczba(k.obrot ?? 0, 'elipsa.obrot');
      const a = nieujemna(k.a, 'elipsa.a'), b = nieujemna(k.b, 'elipsa.b');
      // wewnętrznie e0 ≥ e1: dłuższa półoś wzdłuż osi u
      let e0 = a, e1 = b;
      if (b > a) { e0 = b; e1 = a; ob += Math.PI / 2; }
      const c = Math.cos(ob), s = Math.sin(ob);
      const ex = Math.sqrt(e0 * e0 * c * c + e1 * e1 * s * s), ey = Math.sqrt(e0 * e0 * s * s + e1 * e1 * c * c);
      return lisc(liscie, zn, ods, { typ: T_ELIPSA, x, y, c, s, e0, e1, skala: e1 }, [x - ex, y - ey, x + ex, y + ey]);
    }
    case 'wielokat': {
      const { xs, ys } = tablicaPunktow(k.p, 'wielokat.p');
      let n = xs.length;
      if (n > 1 && xs[0] === xs[n - 1] && ys[0] === ys[n - 1]) { xs.pop(); ys.pop(); n--; }
      if (n < 3) throw new RangeError('ksztalty: wielokąt potrzebuje co najmniej 3 różnych punktów');
      let pole2 = 0;
      for (let i = 0, j = n - 1; i < n; j = i++) pole2 += xs[j] * ys[i] - xs[i] * ys[j];
      const ccw = pole2 > 0;
      // normalne zewnętrzne krawędzi i → i+1
      const nx = new Float64Array(n), ny = new Float64Array(n), nc = new Float64Array(n);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, dx = xs[j] - xs[i], dy = ys[j] - ys[i], L = Math.sqrt(dx * dx + dy * dy) || 1;
        nx[i] = (ccw ? dy : -dy) / L; ny[i] = (ccw ? -dx : dx) / L; nc[i] = nx[i] * xs[i] + ny[i] * ys[i];
        x0 = Math.min(x0, xs[i]); y0 = Math.min(y0, ys[i]); x1 = Math.max(x1, xs[i]); y1 = Math.max(y1, ys[i]);
      }
      return lisc(liscie, zn, ods, {
        typ: T_WIELOKAT, n, xs: Float64Array.from(xs), ys: Float64Array.from(ys), nx, ny, nc,
        skala: Math.min(x1 - x0, y1 - y0) / 4
      }, [x0, y0, x1, y1]);
    }
    case 'wycinekPierscienia': {
      const x = liczba(k.x, 'wycinek.x'), y = liczba(k.y, 'wycinek.y');
      const r0 = nieujemna(k.r0, 'wycinek.r0'), r1 = nieujemna(k.r1, 'wycinek.r1');
      if (!(r1 > r0)) throw new RangeError('ksztalty: wycinek pierścienia potrzebuje r1 > r0');
      const k0 = liczba(k.kat0, 'wycinek.kat0'), k1 = liczba(k.kat1, 'wycinek.kat1');
      const pelny = k1 - k0 >= DWA_PI - 1e-12;
      const kat0 = pelny ? 0 : k0 - DWA_PI * Math.floor(k0 / DWA_PI);
      const roz = k1 - k0;
      const rozpietosc = pelny ? DWA_PI : roz - DWA_PI * Math.floor(roz / DWA_PI);
      const kat1 = kat0 + rozpietosc;
      const c0 = Math.cos(kat0), s0 = Math.sin(kat0), c1 = Math.cos(kat1), s1 = Math.sin(kat1);
      // ramka: końce łuków i skrajne punkty łuku zewnętrznego w zakresie kątów
      let rx0 = Infinity, ry0 = Infinity, rx1 = -Infinity, ry1 = -Infinity;
      const dodaj = (px, py) => { rx0 = Math.min(rx0, px); ry0 = Math.min(ry0, py); rx1 = Math.max(rx1, px); ry1 = Math.max(ry1, py); };
      if (pelny) dodaj(x - r1, y - r1), dodaj(x + r1, y + r1);
      else {
        dodaj(x + r0 * c0, y + r0 * s0); dodaj(x + r0 * c1, y + r0 * s1);
        dodaj(x + r1 * c0, y + r1 * s0); dodaj(x + r1 * c1, y + r1 * s1);
        for (let q = 0; q < 4; q++) {
          const kat = q * Math.PI / 2;
          let rel = kat - kat0; rel -= DWA_PI * Math.floor(rel / DWA_PI);
          if (rel <= rozpietosc) dodaj(x + r1 * Math.cos(kat), y + r1 * Math.sin(kat));
        }
      }
      // wierzchołki: 0 zewn. przy kat0, 1 zewn. przy kat1, 2 wewn. przy kat0, 3 wewn. przy kat1 (r0 = 0: środek)
      const wx = new Float64Array([x + r1 * c0, x + r1 * c1, x + r0 * c0, r0 > 0 ? x + r0 * c1 : x + r0 * c0]);
      const wy = new Float64Array([y + r1 * s0, y + r1 * s1, y + r0 * s0, r0 > 0 ? y + r0 * s1 : y + r0 * s0]);
      return lisc(liscie, zn, ods, {
        typ: T_WYCINEK, x, y, r0, r1, kat0, rozpietosc, pelny, c0, s0, c1, s1, wx, wy,
        skala: Math.min(r1 - r0, pelny ? Infinity : r1 * rozpietosc) / 2
      }, [rx0, ry0, rx1, ry1]);
    }
    case 'pas': {
      const { xs, ys } = tablicaPunktow(k.p, 'pas.p');
      const pol = nieujemna(k.pol, 'pas.pol');
      const n = xs.length;
      if (n < 1) throw new RangeError('ksztalty: pas potrzebuje co najmniej jednego punktu');
      const m = Math.max(0, n - 1);
      const dx = new Float64Array(m), dy = new Float64Array(m), L2 = new Float64Array(m), ux = new Float64Array(m), uy = new Float64Array(m);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < n; i++) { x0 = Math.min(x0, xs[i]); y0 = Math.min(y0, ys[i]); x1 = Math.max(x1, xs[i]); y1 = Math.max(y1, ys[i]); }
      for (let i = 0; i < m; i++) {
        dx[i] = xs[i + 1] - xs[i]; dy[i] = ys[i + 1] - ys[i]; L2[i] = dx[i] * dx[i] + dy[i] * dy[i];
        const L = Math.sqrt(L2[i]) || 1; ux[i] = dx[i] / L; uy[i] = dy[i] / L;
      }
      return lisc(liscie, zn, ods, {
        typ: T_PAS, n, xs: Float64Array.from(xs), ys: Float64Array.from(ys), dx, dy, L2, ux, uy, pol, skala: pol
      }, [x0 - pol, y0 - pol, x1 + pol, y1 + pol]);
    }
    case 'suma': {
      if (!Array.isArray(k.a)) throw new TypeError('ksztalty: suma.a musi być tablicą kształtów');
      return sumaWezel(k.a.map((d) => wezel(d, liscie, zn, ods)));
    }
    case 'czesc': {
      if (!Array.isArray(k.a) || k.a.length === 0) throw new TypeError('ksztalty: czesc.a musi być niepustą tablicą kształtów');
      const dzieci = k.a.map((d) => wezel(d, liscie, zn, ods));
      const ramka = new Float64Array([-Infinity, -Infinity, Infinity, Infinity]);
      let oslona = null, poleOs = Infinity;
      for (const d of dzieci) {
        ramka[0] = Math.max(ramka[0], d.ramka[0]); ramka[1] = Math.max(ramka[1], d.ramka[1]);
        ramka[2] = Math.min(ramka[2], d.ramka[2]); ramka[3] = Math.min(ramka[3], d.ramka[3]);
        const p = poleRamki(d.oslona);
        if (oslona === null || p < poleOs) { oslona = d.oslona; poleOs = p; }
      }
      return { typ: T_CZESC, dzieci, ramka: ramka[0] > ramka[2] || ramka[1] > ramka[3] ? PUSTA() : ramka, oslona };
    }
    case 'roznica': {
      const a = wezel(k.a, liscie, zn, ods);
      const bl = k.b === undefined ? [] : Array.isArray(k.b) ? k.b : [k.b];
      const b = sumaWezel(bl.map((d) => wezel(d, liscie, -zn, ods)));
      return { typ: T_ROZNICA, a, b, ramka: a.ramka, oslona: a.oslona };
    }
    case 'odsuniecie': {
      const d = liczba(k.d, 'odsuniecie.d');
      const dz = wezel(k.k, liscie, zn, ods + zn * d);
      const e = Math.max(0, -d);
      return { typ: T_ODSUNIECIE, k: dz, d, ramka: rozszerz(dz.ramka, e), oslona: rozszerz(dz.oslona, e) };
    }
    default:
      throw new TypeError(`ksztalty: nieznany rodzaj kształtu "${k.t}"`);
  }
}

function lisc(liscie, zn, ods, w, ramka) {
  w.lisc = liscie.length;
  w.zn = zn; w.ods = ods;
  w.ramka = w.oslona = Float64Array.from(ramka);
  liscie.push(w);
  return w;
}

function sumaWezel(dzieci) {
  const ramka = PUSTA();
  for (const d of dzieci) {
    ramka[0] = Math.min(ramka[0], d.ramka[0]); ramka[1] = Math.min(ramka[1], d.ramka[1]);
    ramka[2] = Math.max(ramka[2], d.ramka[2]); ramka[3] = Math.max(ramka[3], d.ramka[3]);
  }
  // ramka sumy zawiera osłony dzieci (osłona dziecka ⊂ jego ramka rozszerzona tak samo) — wspólna osłona = ramka
  const oslona = PUSTA();
  for (const d of dzieci) {
    oslona[0] = Math.min(oslona[0], d.oslona[0]); oslona[1] = Math.min(oslona[1], d.oslona[1]);
    oslona[2] = Math.max(oslona[2], d.oslona[2]); oslona[3] = Math.max(oslona[3], d.oslona[3]);
  }
  return { typ: T_SUMA, dzieci, ramka, oslona };
}

/** Odległość ze znakiem od ramki (dokładna dla prostokąta osiowego); ogranicza z dołu odległość węzła. */
function odlRamki(o, x, y) {
  const dx = Math.max(o[0] - x, x - o[2]), dy = Math.max(o[1] - y, y - o[3]);
  if (dx > 0 && dy > 0) return Math.sqrt(dx * dx + dy * dy);
  return dx > dy ? dx : dy;
}

// ---------------------------------------------------------------------------------------------------------------
// Odległość ze znakiem. `ev(w, x, y, B)` zwraca wartość dokładną, gdy jest < B; inaczej dowolną liczbę ≥ B
// (wołający jej nie potrzebuje — tak suma pomija składniki, które nie mogą wygrać). Ścianka, która dała wynik:
// `_lf` (liść), `_fc` (numer ścianki w liściu).

let _lf = -1, _fc = 0;

function ev(w, x, y, B) {
  switch (w.typ) {
    case T_SUMA: return evSuma(w, x, y, B);
    case T_CZESC: {
      let m = -Infinity, lf = -1, fc = 0;
      for (const d of w.dzieci) {
        const v = ev(d, x, y, B);
        if (v >= B) return v;
        if (v > m) { m = v; lf = _lf; fc = _fc; }
      }
      _lf = lf; _fc = fc;
      return m;
    }
    case T_ROZNICA: {
      const va = ev(w.a, x, y, B);
      if (va >= B) return va;
      const lf = _lf, fc = _fc;
      const u = evSuma(w.b, x, y, -va);
      if (u < -va) return -u; // wygrywa odejmowany składnik (znak odwrócony w `zn` liścia)
      _lf = lf; _fc = fc;
      return va;
    }
    case T_ODSUNIECIE: return ev(w.k, x, y, B - w.d) + w.d;
    default: return evLisc(w, x, y);
  }
}

function evSuma(w, x, y, B) {
  let best = B, lf = -1, fc = 0;
  const dz = w.dzieci;
  for (let i = 0; i < dz.length; i++) {
    const d = dz[i];
    if (odlRamki(d.oslona, x, y) >= best) continue;
    const v = ev(d, x, y, best);
    if (v < best) { best = v; lf = _lf; fc = _fc; }
  }
  if (lf < 0) return B;
  _lf = lf; _fc = fc;
  return best;
}

function evLisc(w, x, y) {
  _lf = w.lisc;
  switch (w.typ) {
    case T_PROSTOKAT: {
      const px = x - w.x, py = y - w.y;
      const u = px * w.c + py * w.s, v = -px * w.s + py * w.c;
      const qx = Math.abs(u) - w.hx, qy = Math.abs(v) - w.hy;
      if (qx > 0 && qy > 0) {
        _fc = u >= 0 ? (v >= 0 ? 4 : 7) : (v >= 0 ? 5 : 6);
        return Math.sqrt(qx * qx + qy * qy);
      }
      if (qx >= qy) { _fc = u >= 0 ? 0 : 2; return qx; }
      _fc = v >= 0 ? 1 : 3;
      return qy;
    }
    case T_KOLO: {
      _fc = 0;
      const px = x - w.x, py = y - w.y;
      return Math.sqrt(px * px + py * py) - w.r;
    }
    case T_ELIPSA: {
      _fc = 0;
      const px = x - w.x, py = y - w.y;
      return odlElipsy(w.e0, w.e1, Math.abs(px * w.c + py * w.s), Math.abs(-px * w.s + py * w.c));
    }
    case T_WIELOKAT: return evWielokat(w, x, y);
    case T_WYCINEK: return evWycinek(w, x, y);
    case T_PAS: return evPas(w, x, y);
  }
  throw new Error('ksztalty: nieznany węzeł');
}

/**
 * Dokładna odległość ze znakiem punktu (y0, y1) ≥ 0 od elipsy o półosiach e0 ≥ e1 (układ własny, ćwiartka
 * pierwsza). Metoda D. Eberly'ego („Distance from a Point to an Ellipse…”): punkt najbliższy x = (r0·y0 / (s + r0),
 * y1 / (s + 1)), r0 = (e0 / e1)², gdzie s — jedyny pierwiastek malejącej, wypukłej funkcji G(s) w przedziale
 * [z1 − 1, s1]. Pierwiastek: Newton z bisekcją jako zabezpieczeniem (zbieżność kwadratowa, precyzja podwójna).
 */
export function odlElipsy(e0, e1, y0, y1) {
  if (e1 <= e0 * 1e-12) {
    // elipsa spłaszczona do odcinka [−e0, e0] na osi u
    const dx = Math.max(0, y0 - e0);
    return Math.sqrt(dx * dx + y1 * y1);
  }
  if (e0 - e1 <= e0 * 1e-15) return Math.sqrt(y0 * y0 + y1 * y1) - e0; // koło
  if (y1 > 0) {
    if (y0 > 0) {
      const z0 = y0 / e0, z1 = y1 / e1, g = z0 * z0 + z1 * z1 - 1;
      if (g === 0) return 0;
      const r0 = (e0 / e1) * (e0 / e1);
      const t = pierwiastekElipsy(r0, z0, z1, g);
      const x0 = r0 * y0 / (t + r0 - 1), x1 = y1 / t;
      const d = Math.sqrt((x0 - y0) * (x0 - y0) + (x1 - y1) * (x1 - y1));
      return g < 0 ? -d : d;
    }
    return y1 - e1; // na małej osi: najbliżej wierzchołek (0, e1)
  }
  const licznik = e0 * y0, mianownik = e0 * e0 - e1 * e1;
  if (licznik < mianownik) {
    const xd = licznik / mianownik, x0 = e0 * xd, x1 = e1 * Math.sqrt(Math.max(0, 1 - xd * xd));
    return -Math.sqrt((x0 - y0) * (x0 - y0) + x1 * x1); // w środku, blisko środka elipsy na dużej osi
  }
  return y0 - e0;
}

// Pierwiastek w zmiennej t = s + 1 > 0 (przy punkcie tuż obok dużej osi t ~ 1e-11 — w s ≈ −1 ginęłyby cyfry).
function pierwiastekElipsy(r0, z0, z1, g) {
  const n0 = r0 * z0, q = r0 - 1;
  let lo = z1, hi = g < 0 ? 1 : Math.sqrt(n0 * n0 + z1 * z1); // G(lo) ≥ 0 ≥ G(hi)
  let t = 0.5 * (lo + hi), krokStary = hi - lo, krok = krokStary;
  for (let it = 0; it < 300; it++) {
    const a = n0 / (t + q), b = z1 / t;
    const G = a * a + b * b - 1;
    if (G === 0) return t;
    if (G > 0) lo = t; else hi = t;
    const dG = -2 * (a * a / (t + q) + b * b / t);
    let tn = t - G / dG;
    // bisekcja, gdy Newton wychodzi z przedziału albo za wolno zbiega (przy z1 → 0 pochodna przy lo jest ogromna)
    if (!(tn > lo && tn < hi) || Math.abs(2 * G) > Math.abs(krokStary * dG)) {
      krokStary = krok; krok = 0.5 * (hi - lo); tn = lo + krok;
    } else { krokStary = krok; krok = tn - t; }
    if (hi - lo <= 4e-16 * hi) return tn;
    if (tn === t) {
      if (Math.abs(G) < 1e-12) return t;
      tn = 0.5 * (lo + hi);
    }
    t = tn;
  }
  return t;
}

// Ścianki wielokąta: krawędź i → 3i, wierzchołek v na zewnątrz (naroże wypukłe) → 3v + 1, w środku → 3v + 2.
function evWielokat(w, x, y) {
  const { n, xs, ys } = w;
  let wsrodku = false;
  let best = Infinity, bi = 0, bt = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = ys[i], yj = ys[j];
    if ((yi > y) !== (yj > y) && x < (xs[j] - xs[i]) * (y - yi) / (yj - yi) + xs[i]) wsrodku = !wsrodku;
  }
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ax = xs[i], ay = ys[i], dx = xs[j] - ax, dy = ys[j] - ay;
    const L2 = dx * dx + dy * dy;
    let t = L2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax + dx * t - x, ey = ay + dy * t - y, d2 = ex * ex + ey * ey;
    if (d2 < best) { best = d2; bi = i; bt = t; }
  }
  if (bt > 0 && bt < 1) _fc = 3 * bi;
  else _fc = 3 * (bt <= 0 ? bi : (bi + 1) % n) + (wsrodku ? 2 : 1);
  const d = Math.sqrt(best);
  return wsrodku ? -d : d;
}

// Ścianki wycinka: 0 łuk zewnętrzny, 1 łuk wewnętrzny, 2 promień przy kat0, 3 promień przy kat1,
// 4 + 2·v (+1 w środku) — wierzchołek v.
function evWycinek(w, x, y) {
  const px = x - w.x, py = y - w.y, r = Math.sqrt(px * px + py * py);
  let wKlinie = true;
  if (!w.pelny) {
    let rel = Math.atan2(py, px) - w.kat0;
    rel -= DWA_PI * Math.floor(rel / DWA_PI);
    wKlinie = rel <= w.rozpietosc;
  }
  const wsrodku = wKlinie && r < w.r1 && r > w.r0;
  let best = Infinity, fc = 0;
  if (wKlinie) {
    best = Math.abs(r - w.r1); fc = 0;
    if (w.r0 > 0) { const d = Math.abs(r - w.r0); if (d < best) { best = d; fc = 1; } }
  }
  if (!w.pelny) {
    for (let q = 0; q < 2; q++) {
      const cx = q === 0 ? w.c0 : w.c1, sy = q === 0 ? w.s0 : w.s1;
      let t = (px * cx + py * sy - w.r0) / (w.r1 - w.r0);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const rr = w.r0 + (w.r1 - w.r0) * t, ex = rr * cx - px, ey = rr * sy - py;
      const d = Math.sqrt(ex * ex + ey * ey);
      if (d < best) {
        best = d;
        if (t > 0 && t < 1) fc = 2 + q;
        else {
          const v = t >= 1 ? q : w.r0 > 0 ? 2 + q : 2;
          fc = 4 + 2 * v + (wsrodku ? 1 : 0);
        }
      }
    }
  }
  _fc = fc;
  return wsrodku ? -best : best;
}

// Ścianki pasu: lewy bok odcinka i → 3i, prawy → 3i + 1, zaokrąglony koniec przy punkcie j → 3j + 2.
function evPas(w, x, y) {
  const { n, xs, ys } = w;
  if (n === 1) {
    _fc = 2;
    const px = x - xs[0], py = y - ys[0];
    return Math.sqrt(px * px + py * py) - w.pol;
  }
  let best = Infinity, bi = 0, bt = 0;
  const dxs = w.dx, dys = w.dy, L2s = w.L2;
  for (let i = 0; i < n - 1; i++) {
    const ax = xs[i], ay = ys[i], dx = dxs[i], dy = dys[i], L2 = L2s[i];
    let t = L2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax + dx * t - x, ey = ay + dy * t - y, d2 = ex * ex + ey * ey;
    if (d2 < best) { best = d2; bi = i; bt = t; }
  }
  if (bt <= 0) _fc = 3 * bi + 2;
  else if (bt >= 1) _fc = 3 * (bi + 1) + 2;
  else _fc = 3 * bi + ((dxs[bi] * (y - ys[bi]) - dys[bi] * (x - xs[bi])) >= 0 ? 0 : 1);
  return Math.sqrt(best) - w.pol;
}

// Funkcja ścianki przedłużona poza swój kawałek krawędzi (prosta dla boku, okrąg dla łuku / wierzchołka, elipsa).
// Bez znaku i przesunięcia z drogi do korzenia (te dokłada `wartoscKlucza`).
function wartoscScianki(w, fc, x, y) {
  switch (w.typ) {
    case T_PROSTOKAT: {
      const px = x - w.x, py = y - w.y;
      const u = px * w.c + py * w.s, v = -px * w.s + py * w.c;
      switch (fc) {
        case 0: return u - w.hx;
        case 1: return v - w.hy;
        case 2: return -u - w.hx;
        case 3: return -v - w.hy;
        default: {
          const cu = fc === 4 || fc === 7 ? w.hx : -w.hx, cv = fc === 4 || fc === 5 ? w.hy : -w.hy;
          return Math.sqrt((u - cu) * (u - cu) + (v - cv) * (v - cv));
        }
      }
    }
    case T_KOLO: case T_ELIPSA: return evLisc(w, x, y);
    case T_WIELOKAT: {
      const r = fc % 3, i = (fc - r) / 3;
      if (r === 0) return w.nx[i] * x + w.ny[i] * y - w.nc[i];
      const d = Math.sqrt((x - w.xs[i]) * (x - w.xs[i]) + (y - w.ys[i]) * (y - w.ys[i]));
      return r === 1 ? d : -d;
    }
    case T_WYCINEK: {
      const px = x - w.x, py = y - w.y;
      if (fc === 0) return Math.sqrt(px * px + py * py) - w.r1;
      if (fc === 1) return w.r0 - Math.sqrt(px * px + py * py);
      if (fc === 2) return px * w.s0 - py * w.c0;
      if (fc === 3) return -px * w.s1 + py * w.c1;
      const v = (fc - 4) >> 1, d = Math.sqrt((x - w.wx[v]) * (x - w.wx[v]) + (y - w.wy[v]) * (y - w.wy[v]));
      return (fc - 4) & 1 ? -d : d;
    }
    case T_PAS: {
      const r = fc % 3, i = (fc - r) / 3;
      if (r === 2) return Math.sqrt((x - w.xs[i]) * (x - w.xs[i]) + (y - w.ys[i]) * (y - w.ys[i])) - w.pol;
      const lewy = (x - w.xs[i]) * -w.uy[i] + (y - w.ys[i]) * w.ux[i];
      return (r === 0 ? lewy : -lewy) - w.pol;
    }
  }
  return NaN;
}

/** Czy ścianka jest prosta (bok, krawędź, promień wycinka, bok pasu). */
function sciankaProsta(w, fc) {
  switch (w.typ) {
    case T_PROSTOKAT: return fc < 4;
    case T_WIELOKAT: return fc % 3 === 0;
    case T_WYCINEK: return fc === 2 || fc === 3;
    case T_PAS: return fc % 3 !== 2;
  }
  return false;
}

const kluczSc = () => _lf * MNOZNIK_LISCIA + _fc;
function wartoscKlucza(kc, klucz, x, y) {
  const lf = Math.floor(klucz / MNOZNIK_LISCIA), w = kc.liscie[lf];
  return w.zn * wartoscScianki(w, klucz - lf * MNOZNIK_LISCIA, x, y) + w.ods;
}
function kluczProsty(kc, klucz) {
  const lf = Math.floor(klucz / MNOZNIK_LISCIA);
  return sciankaProsta(kc.liscie[lf], klucz - lf * MNOZNIK_LISCIA);
}

// ---------------------------------------------------------------------------------------------------------------
// API: odległość, przynależność, ramka

/** Odległość ze znakiem punktu od krawędzi kształtu [m] (ujemna w środku). */
export function odlKsztaltu(k, x, y) {
  return ev(kompiluj(k).korzen, x, y, Infinity);
}

/** Czy punkt leży w kształcie (odległość < 0). */
export function wKsztalcie(k, x, y) {
  return ev(kompiluj(k).korzen, x, y, 0) < 0;
}

/** Ramka zachowawcza { x0, y0, x1, y1 } (kształt pusty: x0 > x1). */
export function ramkaKsztaltu(k) {
  const r = kompiluj(k).korzen.ramka;
  return { x0: r[0], y0: r[1], x1: r[2], y1: r[3] };
}

// ---------------------------------------------------------------------------------------------------------------
// Obrys: kratka, przecięcia, marsz kwadratów, naroża, zagęszczanie, upraszczanie

const KROK_MAKS = 8;         // najdłuższy bok komórki kratki [m]
const MAKS_KOMOREK = 400000; // domyślny limit komórek kratki (ramka / bok²)
const BLOK = 8;              // blok drzewa czwórkowego [komórki]
const GLEB_PARY = 7;         // szukanie dwóch przecięć na krawędzi komórki: do boku / 128
const MAKS_GLEB = 26;        // rekurencja zagęszczania (połowienie odcinka)
const MIN_ODC = 1e-6;        // krótszych odcinków nie dzielimy [m]
const SIN_GLADKI = 0.0087;   // ~0,5°: styk dwóch ścianek bez załamania (nie naroże)
const ZBIEZNOSC = 1e-10;     // |wartość ścianki| w narożu [m]

/**
 * Zero odległości na odcinku A–B (znaki va, vb różne) metodą Illinois. Zwraca t ∈ [0, 1]; ścianka z ostatniego
 * liczenia (`_lf`, `_fc`) dotyczy zwróconego punktu.
 */
function zeroNaOdcinku(korzen, ax, ay, va, bx, by, vb) {
  const dx = bx - ax, dy = by - ay, wew0 = va < 0;
  let t0 = 0, t1 = 1, f0 = va, f1 = vb, strona = 0, t = 0.5;
  for (let it = 0; it < 100; it++) {
    t = (t0 * f1 - t1 * f0) / (f1 - f0);
    if (!(t > t0 && t < t1)) t = 0.5 * (t0 + t1);
    const f = ev(korzen, ax + dx * t, ay + dy * t, Infinity);
    if (Math.abs(f) < 1e-10 || t1 - t0 < 1e-15) break;
    if ((f < 0) === wew0) { t0 = t; f0 = f; if (strona === -1) f1 *= 0.5; strona = -1; }
    else { t1 = t; f1 = f; if (strona === 1) f0 *= 0.5; strona = 1; }
  }
  return t;
}

/**
 * Krawędź na prostej M + s·u najbliżej M (v0 = odl(M)): kroki o |odl| (lipschitz — nie przeskakują krawędzi), nie
 * krótsze niż limit / 64 (w wąskim klinie |odl| maleje geometrycznie), z próbą 2·|odl| dla szybkiego objęcia zera.
 * Zwraca s ze znakiem albo NaN (brak krawędzi w zasięgu `limit`). Kierunek: domyślnie z wnętrza na zewnątrz (+u),
 * spoza do środka (−u); `kier` = ±1 wymusza stronę.
 */
function szukajWzdluz(korzen, mx, my, ux, uy, v0, limit, kier = v0 < 0 ? 1 : -1) {
  if (v0 === 0) { ev(korzen, mx, my, Infinity); return 0; }
  const wew0 = v0 < 0;
  const kx = ux * kier, ky = uy * kier, dMin = limit / 64;
  let s = 0, v = v0;
  for (let it = 0; it < 400; it++) {
    const a = Math.abs(v);
    if (a < 1e-12) { ev(korzen, mx + kx * s, my + ky * s, Infinity); return kier * s; }
    const s2 = s + (a >= dMin ? 2 * a : dMin), x2 = mx + kx * s2, y2 = my + ky * s2;
    const v2 = ev(korzen, x2, y2, Infinity);
    if ((v2 < 0) !== wew0 || v2 === 0) {
      const t = zeroNaOdcinku(korzen, mx + kx * s, my + ky * s, v, x2, y2, v2);
      return kier * (s + (s2 - s) * t);
    }
    if (a >= dMin) { s += a; v = ev(korzen, mx + kx * s, my + ky * s, Infinity); } else { s = s2; v = v2; }
    if (s > limit) return NaN;
  }
  return NaN;
}

/**
 * Kratka węzłów i marsz kwadratów. Zwraca przecięcia (px, py, klucz ścianki) i pierścienie jako listy ich
 * numerów (wnętrze po lewej).
 */
function kratka(kc, h) {
  const korzen = kc.korzen, R = korzen.ramka;
  // przesunięcie o niewymierne ułamki boku — węzły nie trafiają w „okrągłe” współrzędne krawędzi
  const ox = R[0] - h * 1.3183098861837907, oy = R[1] - h * 1.2718281828459045;
  const nx = Math.max(1, Math.ceil((R[2] - ox) / h + 1.3)), ny = Math.max(1, Math.ceil((R[3] - oy) / h + 1.3));
  const NW = nx + 1;
  const wart = new Float64Array(NW * (ny + 1)).fill(NaN);
  const W = (i, j) => {
    const id = j * NW + i;
    let v = wart[id];
    if (v !== v) { v = ev(korzen, ox + i * h, oy + j * h, Infinity); wart[id] = v; }
    return v;
  };

  // 1. drzewo czwórkowe: obszar bez krawędzi odpada (|odl(środek)| > pół przekątnej)
  const aktywne = [];
  const przesiej = (i0, j0, s) => {
    if (i0 >= nx || j0 >= ny) return;
    const i1 = Math.min(nx, i0 + s), j1 = Math.min(ny, j0 + s);
    const pw = (i1 - i0) * h * 0.5, ph = (j1 - j0) * h * 0.5, r = Math.sqrt(pw * pw + ph * ph) * (1 + 1e-9) + 1e-9;
    const v = ev(korzen, ox + (i0 + i1) * 0.5 * h, oy + (j0 + j1) * 0.5 * h, r);
    if (v >= r || v < -r) return;
    if (s <= 2) {
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) aktywne.push(j * nx + i);
      return;
    }
    const p = s >> 1;
    przesiej(i0, j0, p); przesiej(i0 + p, j0, p); przesiej(i0, j0 + p, p); przesiej(i0 + p, j0 + p, p);
  };
  for (let j0 = 0; j0 < ny; j0 += BLOK) for (let i0 = 0; i0 < nx; i0 += BLOK) przesiej(i0, j0, BLOK);

  // 2. przecięcia na krawędziach komórek (najwyżej dwa; −2 = nie liczone, −1 = brak)
  const px = [], py = [], pk = [];
  const nowy = (x, y) => { px.push(x); py.push(y); pk.push(kluczSc()); return px.length - 1; };
  let _k0 = -1, _k1 = -1;
  const szukajPary = (ax, ay, va, bx, by, vb, L, gl) => {
    const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, vm = ev(korzen, mx, my, Infinity);
    if ((vm < 0) !== (va < 0)) {
      const t0 = zeroNaOdcinku(korzen, ax, ay, va, mx, my, vm);
      _k0 = nowy(ax + (mx - ax) * t0, ay + (my - ay) * t0);
      const t1 = zeroNaOdcinku(korzen, mx, my, vm, bx, by, vb);
      _k1 = nowy(mx + (bx - mx) * t1, my + (by - my) * t1);
      return true;
    }
    if (gl + 1 >= GLEB_PARY) return false;
    const L2 = L * 0.5;
    if (Math.abs(va) + Math.abs(vm) < L2 && szukajPary(ax, ay, va, mx, my, vm, L2, gl + 1)) return true;
    return Math.abs(vm) + Math.abs(vb) < L2 && szukajPary(mx, my, vm, bx, by, vb, L2, gl + 1);
  };
  const przeciecia = (ax, ay, va, bx, by, vb) => {
    _k0 = -1; _k1 = -1;
    if ((va < 0) !== (vb < 0)) {
      const t = zeroNaOdcinku(korzen, ax, ay, va, bx, by, vb);
      _k0 = nowy(ax + (bx - ax) * t, ay + (by - ay) * t);
    } else if (Math.abs(va) + Math.abs(vb) < h) szukajPary(ax, ay, va, bx, by, vb, h, 0);
  };
  const hA = new Int32Array(nx * (ny + 1)).fill(-2), hB = new Int32Array(nx * (ny + 1));
  const vA = new Int32Array(NW * ny).fill(-2), vB = new Int32Array(NW * ny);
  const krawH = (i, j) => {
    const id = j * nx + i;
    if (hA[id] === -2) {
      const va = W(i, j), vb = W(i + 1, j);
      przeciecia(ox + i * h, oy + j * h, va, ox + (i + 1) * h, oy + j * h, vb);
      hA[id] = _k0; hB[id] = _k1;
    }
    return id;
  };
  const krawV = (i, j) => {
    const id = j * NW + i;
    if (vA[id] === -2) {
      const va = W(i, j), vb = W(i, j + 1);
      przeciecia(ox + i * h, oy + j * h, va, ox + i * h, oy + (j + 1) * h, vb);
      vA[id] = _k0; vB[id] = _k1;
    }
    return id;
  };

  // 3. marsz kwadratów: przecięcia na obwodzie komórki przeciwnie do zegara, łuki obwodu na przemian
  //    „w środku” / „poza”; odcinek krawędzi idzie z wyjścia (w środku → poza) do wejścia — wnętrze po lewej
  const nast = [], komorka = [], zlozona = []; // komórka odcinka v → nast[v]; czy ma > 2 przecięcia na obwodzie
  const obw = new Int32Array(16);
  for (let a = 0; a < aktywne.length; a++) {
    const c = aktywne[a], i = c % nx, j = (c - i) / nx;
    const wew = W(i, j) < 0;
    const hb = krawH(i, j), vr = krawV(i + 1, j), ht = krawH(i, j + 1), vl = krawV(i, j);
    let m = 0;
    if (hA[hb] >= 0) { obw[m++] = hA[hb]; if (hB[hb] >= 0) obw[m++] = hB[hb]; }
    if (vA[vr] >= 0) { obw[m++] = vA[vr]; if (vB[vr] >= 0) obw[m++] = vB[vr]; }
    if (hA[ht] >= 0) { if (hB[ht] >= 0) obw[m++] = hB[ht]; obw[m++] = hA[ht]; }
    if (vA[vl] >= 0) { if (vB[vl] >= 0) obw[m++] = vB[vl]; obw[m++] = vA[vl]; }
    if (m === 0 || (m & 1)) continue;
    // przecięcie q to wyjście, gdy łuk przed nim jest w środku
    const wyjscie = (q) => ((q & 1) === 0) === wew;
    let laczone = true;
    if (m > 2) {
      // kilka łuków „w środku”: łączą się przez komórkę, gdy punkt między ich środkami jest w kształcie
      let sx = 0, sy = 0, ile = 0;
      for (let q = 0; q < m; q++) {
        if (!wyjscie(q)) continue;
        const e = obw[(q - 1 + m) % m], x = obw[q];
        sx += (px[e] + px[x]) * 0.5; sy += (py[e] + py[x]) * 0.5; ile++;
      }
      laczone = ev(korzen, sx / ile, sy / ile, 0) < 0;
    }
    for (let q = 0; q < m; q++) {
      if (!wyjscie(q)) continue;
      nast[obw[q]] = laczone ? obw[(q + 1) % m] : obw[(q - 1 + m) % m];
      komorka[obw[q]] = c;
      zlozona[obw[q]] = m > 2;
    }
  }

  // 4. pierścienie
  const nV = px.length, odw = new Uint8Array(nV), pierscienie = [];
  for (let s = 0; s < nV; s++) {
    if (odw[s]) continue;
    const r = [];
    let v = s;
    while (v !== undefined && v >= 0 && !odw[v]) { odw[v] = 1; r.push(v); v = nast[v]; }
    if (r.length >= 3) pierscienie.push(r);
  }
  return { px, py, pk, pierscienie, h, komorka, zlozona, ox, oy, nx };
}

/** Gradient (różnice centralne) funkcji ścianki o kluczu `klucz` w punkcie (x, y). */
const _grad = [0, 0];
function gradKlucza(kc, klucz, x, y) {
  const e = 1e-4;
  _grad[0] = (wartoscKlucza(kc, klucz, x + e, y) - wartoscKlucza(kc, klucz, x - e, y)) / (2 * e);
  _grad[1] = (wartoscKlucza(kc, klucz, x, y + e) - wartoscKlucza(kc, klucz, x, y - e)) / (2 * e);
  return _grad;
}

const GLADKIE = { gladkie: true };
let _kand = false, _kandX = 0, _kandY = 0; // fałszywe naroże (przecięcie przedłużeń ścianek) — wskazówka dla podziału

/**
 * Naroże między P (ścianka A) i Q (ścianka B): Newton na układzie gA = 0, gB = 0 (start: przecięcie stycznych).
 * Zwraca { x, y } (ostre naroże na krawędzi kształtu), GLADKIE (styk styczny) albo null (nie znaleziono —
 * wołający dzieli odcinek).
 */
function naroze(kc, P, Q, L, h) {
  const A = P.kn, B = Q.kp;
  _kand = false;
  let g = gradKlucza(kc, A, P.x, P.y);
  let l = Math.sqrt(g[0] * g[0] + g[1] * g[1]) || 1;
  const ax = g[0] / l, ay = g[1] / l;
  g = gradKlucza(kc, B, Q.x, Q.y);
  l = Math.sqrt(g[0] * g[0] + g[1] * g[1]) || 1;
  const bx = g[0] / l, by = g[1] / l;
  const mx = (P.x + Q.x) * 0.5, my = (P.y + Q.y) * 0.5;
  const cr = ax * by - ay * bx;
  // starty Newtona: przecięcie stycznych, środek cięciwy, P, Q (prosta przecina okrąg / elipsę dwa razy — dalsze
  // przecięcie odpada w sprawdzeniu, bliższe daje inny start); pierwszy wynik zostawia wskazówkę
  const starty = [];
  if (Math.abs(cr) > 1e-9) {
    const a1 = ax * P.x + ay * P.y, b1 = bx * Q.x + by * Q.y;
    const tx = (a1 * by - b1 * ay) / cr, ty = (ax * b1 - bx * a1) / cr;
    if ((tx - mx) * (tx - mx) + (ty - my) * (ty - my) <= 4 * L * L) starty.push(tx, ty);
  }
  starty.push(mx, my, P.x, P.y, Q.x, Q.y);
  let pierwszy = null, kand = false, kandX = 0, kandY = 0;
  for (let q = 0; q < starty.length; q += 2) {
    const r = narozeZ(kc, P, Q, L, h, A, B, cr, mx, my, starty[q], starty[q + 1]);
    if (q === 0) { pierwszy = r; kand = _kand; kandX = _kandX; kandY = _kandY; }
    if (r !== null) { _kand = false; return q === 0 || r !== GLADKIE ? r : pierwszy; }
  }
  _kand = kand; _kandX = kandX; _kandY = kandY;
  return pierwszy;
}

function narozeZ(kc, P, Q, L, h, A, B, cr, mx, my, cx, cy) {
  _kand = false;
  let g, l;
  let zbiegl = false, najX = cx, najY = cy, najG = Infinity;
  for (let it = 0; it < 50; it++) {
    const ga = wartoscKlucza(kc, A, cx, cy), gb = wartoscKlucza(kc, B, cx, cy);
    if (Math.abs(ga) < ZBIEZNOSC && Math.abs(gb) < ZBIEZNOSC) { zbiegl = true; break; }
    if (Math.abs(ga) + Math.abs(gb) < najG) { najG = Math.abs(ga) + Math.abs(gb); najX = cx; najY = cy; }
    g = gradKlucza(kc, A, cx, cy);
    const gax = g[0], gay = g[1];
    g = gradKlucza(kc, B, cx, cy);
    const gbx = g[0], gby = g[1];
    const det = gax * gby - gay * gbx;
    if (!(Math.abs(det) > 1e-14)) break;
    let dx = (-ga * gby + gb * gay) / det, dy = (-gax * gb + gbx * ga) / det;
    const st = Math.sqrt(dx * dx + dy * dy);
    if (st > L) { dx *= L / st; dy *= L / st; }
    cx += dx; cy += dy;
  }
  // załamanie w punkcie styku: kąt między normalnymi ścianek
  g = gradKlucza(kc, A, cx, cy);
  l = Math.sqrt(g[0] * g[0] + g[1] * g[1]) || 1;
  const nax = g[0] / l, nay = g[1] / l;
  g = gradKlucza(kc, B, cx, cy);
  l = Math.sqrt(g[0] * g[0] + g[1] * g[1]) || 1;
  const nbx = g[0] / l, nby = g[1] / l;
  const gladkie = Math.abs(nax * nby - nay * nbx) < SIN_GLADKI && nax * nbx + nay * nby > 0;
  if (!zbiegl) {
    if (gladkie && cr * cr < 0.01) return GLADKIE;
    // ścianki się nie przecinają (np. prosta mija okrąg o centymetry): czubek tworzy trzecia ścianka — punkt
    // największego zbliżenia jest wskazówką, gdzie jej szukać
    _kand = true; _kandX = najX; _kandY = najY;
    return null;
  }
  // naroże blisko cięciwy (wąski klin sięga daleko: do 4 · max(L, bok komórki)) i na krawędzi kształtu
  const zasieg = 4 * Math.max(L, h);
  if ((cx - mx) * (cx - mx) + (cy - my) * (cy - my) > zasieg * zasieg) return null;
  const korzen = kc.korzen;
  // od tego miejsca odrzucone naroże jest fałszywe (przecięcie przedłużeń ścianek; prawdziwy czubek tworzy inna
  // ścianka) — zostaje jako wskazówka, gdzie szukać brakującego kawałka krawędzi
  _kandX = cx; _kandY = cy;
  if (Math.abs(ev(korzen, cx, cy, Infinity)) > 1e-7) { _kand = true; return null; }
  if (gladkie) return GLADKIE;
  // naroże leży na prawdziwej krawędzi obu prymitywów, nie na przedłużeniu ścianki (prosta za narożnikiem
  // prostokąta, okrąg w przerwie kątowej wycinka, bok pasu za jego końcem)
  if (!naKrawedziLiscia(kc, A, cx, cy) || !naKrawedziLiscia(kc, B, cx, cy)) { _kand = true; return null; }
  // nowe cięciwy P–C i C–Q idą po swoich ściankach: w ich środkach wartość kształtu = wartość ścianki (przecięcie
  // przedłużeń ścianek, które leży na krawędzi, ale łączy się z P albo Q przez obszar poza nią, odpada)
  if (!sciankaRzadzi(kc, A, (cx + P.x) * 0.5, (cy + P.y) * 0.5)) { _kand = true; return null; }
  if (!sciankaRzadzi(kc, B, (cx + Q.x) * 0.5, (cy + Q.y) * 0.5)) { _kand = true; return null; }
  return { x: cx, y: cy };
}

/** Czy punkt leży na krawędzi prymitywu ścianki `klucz` (z przesunięciem odsunięć). */
function naKrawedziLiscia(kc, klucz, x, y) {
  const w = kc.liscie[Math.floor(klucz / MNOZNIK_LISCIA)];
  return Math.abs(w.zn * evLisc(w, x, y) + w.ods) <= 1e-7 * (1 + Math.abs(w.ods));
}

/** Czy w punkcie wartość całego kształtu daje ścianka `klucz`. */
function sciankaRzadzi(kc, klucz, x, y) {
  const v = ev(kc.korzen, x, y, Infinity), f = wartoscKlucza(kc, klucz, x, y);
  return Math.abs(v - f) <= 1e-7 * (1 + Math.abs(f));
}

/**
 * Zagęszczenie pierścienia przecięć: naroża między ściankami, punkty rzutowane na krawędź tam, gdzie cięciwa
 * odstaje o więcej niż `eps`. Wynik: tablice X, Y, KN (ścianka odcinka za punktem), ROG (naroże — punkt stały).
 */
function zageszcz(kc, siatka, ring, eps, bezpieczny) {
  const h = siatka.h;
  const korzen = kc.korzen;
  // Granice komórki bieżącego odcinka marszu (z marginesem pół boku): krawędź między P i Q leży w komórce (inaczej
  // przecinałaby jej boki w innych punktach), więc wstawiany punkt też — chroni topologię z kratki przed skokiem na
  // inny kawałek krawędzi. Margines: czubek klina może wystawać przez bok komórki węższy, niż wykrywa szukanie par.
  let kx0 = 0, ky0 = 0, kx1 = 0, ky1 = 0, wolno = true;
  const wKomorce = (x, y) => x >= kx0 && x <= kx1 && y >= ky0 && y <= ky1;
  const X = [], Y = [], KN = [], ROG = [];
  const emit = (P) => {
    const n = X.length;
    if (n > 0 && Math.abs(X[n - 1] - P.x) < MIN_ODC && Math.abs(Y[n - 1] - P.y) < MIN_ODC) {
      KN[n - 1] = P.kn; ROG[n - 1] |= P.rog; P.i = n - 1;
      return;
    }
    X.push(P.x); Y.push(P.y); KN.push(P.kn); ROG.push(P.rog); P.i = n;
  };
  const oznaczRog = (P) => { if (P.i >= 0) ROG[P.i] = 1; else P.rog = 1; };
  const rzut = (P, Q, L, v0) => {
    const mx = (P.x + Q.x) * 0.5, my = (P.y + Q.y) * 0.5;
    const ux = (Q.y - P.y) / L, uy = -(Q.x - P.x) / L; // normalna na zewnątrz (wnętrze po lewej)
    // krawędź może odstawać od cięciwy o całą komórkę (koniec pasma węższego niż komórka); wąskie wcięcie między P
    // i Q bywa po „złej” stronie cięciwy (środek cięciwy obok niego) — wtedy szukanie w drugą stronę
    const lim = 1.5 * h;
    let s = szukajWzdluz(korzen, mx, my, ux, uy, v0, lim);
    if (s !== s || !wKomorce(mx + ux * s, my + uy * s)) {
      s = szukajWzdluz(korzen, mx, my, ux, uy, v0, lim, v0 < 0 ? -1 : 1);
      if (s !== s || !wKomorce(mx + ux * s, my + uy * s)) return null;
    }
    const k = kluczSc();
    return { x: mx + ux * s, y: my + uy * s, kp: k, kn: k, i: -1, rog: 0, odch: Math.abs(s) };
  };
  const rzutOd = (P, Q, L, ax, ay) => {
    const mx = (P.x + Q.x) * 0.5, my = (P.y + Q.y) * 0.5, dx = mx - ax, dy = my - ay, d = Math.sqrt(dx * dx + dy * dy);
    if (d < MIN_ODC) return null;
    const s = szukajWzdluz(korzen, ax, ay, dx / d, dy / d, ev(korzen, ax, ay, Infinity), d, 1);
    if (s !== s) return null;
    const x = ax + (dx / d) * s, y = ay + (dy / d) * s;
    if (!wKomorce(x, y)) return null;
    // punkt rzutuje się między P i Q (inaczej podział zawinąłby łamaną)
    const t = ((x - P.x) * (Q.x - P.x) + (y - P.y) * (Q.y - P.y)) / (L * L);
    if (!(t > 0.01 && t < 0.99)) return null;
    const k = kluczSc();
    const odch = Math.abs((x - P.x) * (Q.y - P.y) - (y - P.y) * (Q.x - P.x)) / L;
    if (odch < 1e-9) return null;
    return { x, y, kp: k, kn: k, i: -1, rog: 0, odch };
  };
  // Podział rzutem idzie głębiej tylko, gdy odchyłka maleje (łuk: 4× na poziom, naroże: 2×). Gdy stoi w miejscu,
  // krawędź między P i Q ma szczegół, którego kratka nie rozróżnia (np. ramię węższe niż bok / 32 przecina
  // komórkę) — punkty skakałyby z boku na bok ramienia; zostaje cięciwa.
  const zbiega = (M, dRodz) => M !== null && M.odch < 0.75 * dRodz;
  const odcinek = (P, Q, gl, dRodz = Infinity) => {
    const dx = Q.x - P.x, dy = Q.y - P.y, L = Math.sqrt(dx * dx + dy * dy);
    if (L < MIN_ODC || gl >= MAKS_GLEB || !wolno) return;
    if (P.kn !== Q.kp) {
      let c = naroze(kc, P, Q, L, h);
      if (c !== null && c !== GLADKIE && !wKomorce(c.x, c.y)) c = null;
      if (c !== null && c !== GLADKIE) {
        const dP = Math.abs(c.x - P.x) + Math.abs(c.y - P.y), dQ = Math.abs(c.x - Q.x) + Math.abs(c.y - Q.y);
        if (dP < 1e-7) oznaczRog(P);
        else if (dQ < 1e-7) oznaczRog(Q);
        else {
          const C = { x: c.x, y: c.y, kp: P.kn, kn: Q.kp, i: -1, rog: 1 };
          const dC = Math.abs((C.x - P.x) * dy - (C.y - P.y) * dx) / L;
          odcinek(P, C, gl + 1, dC); emit(C); odcinek(C, Q, gl + 1, dC);
          return;
        }
      } else if (c === null) {
        // fałszywe naroże leży przy brakującym kawałku krawędzi (np. zaokrąglony koniec pasu w czubku klina):
        // krawędź szukana od niego w stronę środka cięciwy trafia w ten kawałek
        if (_kand && wKomorce(_kandX, _kandY)) {
          const M = rzutOd(P, Q, L, _kandX, _kandY);
          if (zbiega(M, dRodz)) { odcinek(P, M, gl + 1, M.odch); emit(M); odcinek(M, Q, gl + 1, M.odch); return; }
        }
        const M = rzut(P, Q, L, ev(korzen, (P.x + Q.x) * 0.5, (P.y + Q.y) * 0.5, Infinity));
        if (zbiega(M, dRodz)) { odcinek(P, M, gl + 1, M.odch); emit(M); odcinek(M, Q, gl + 1, M.odch); return; }
      }
    }
    const v = ev(korzen, (P.x + Q.x) * 0.5, (P.y + Q.y) * 0.5, Infinity);
    if (Math.abs(v) > eps) {
      const M = rzut(P, Q, L, v);
      if (zbiega(M, dRodz)) { odcinek(P, M, gl + 1, M.odch); emit(M); odcinek(M, Q, gl + 1, M.odch); }
    }
  };
  const pts = ring.map((v) => ({ x: siatka.px[v], y: siatka.py[v], kp: siatka.pk[v], kn: siatka.pk[v], i: -1, rog: 0 }));
  const n = pts.length;
  for (let q = 0; q < n; q++) {
    const P = pts[q];
    if (P.i < 0) emit(P);
    const c = siatka.komorka[ring[q]];
    if (c === undefined) continue;
    // komórka z kilkoma kawałkami krawędzi: punkt mógłby trafić na sąsiedni kawałek — granice ścisłe; w trybie
    // bezpiecznym taka komórka zostaje bez zagęszczania (same przecięcia z kratki)
    const zl = siatka.zlozona[ring[q]];
    wolno = !(bezpieczny && zl);
    const zapas = zl || bezpieczny ? 1e-7 * h + 1e-9 : 0.5 * h;
    const i = c % siatka.nx, j = (c - i) / siatka.nx;
    kx0 = siatka.ox + i * h - zapas; kx1 = siatka.ox + (i + 1) * h + zapas;
    ky0 = siatka.oy + j * h - zapas; ky1 = siatka.oy + (j + 1) * h + zapas;
    odcinek(P, pts[(q + 1) % n], 0);
  }
  // domknięcie: ostatni punkt w miejscu pierwszego
  let m = X.length;
  if (m > 1 && Math.abs(X[m - 1] - X[0]) < MIN_ODC && Math.abs(Y[m - 1] - Y[0]) < MIN_ODC) {
    ROG[0] |= ROG[m - 1]; X.pop(); Y.pop(); KN.pop(); ROG.pop(); m--;
  }
  return { X, Y, KN, ROG, n: m };
}

function odlOdOdcinka(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  let t = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = ax + dx * t - px, ey = ay + dy * t - py;
  return Math.sqrt(ex * ex + ey * ey);
}

/**
 * Upraszczanie pierścienia: od naroża (punkt stały) zachłannie najdalsza cięciwa, od której punkty pośrednie
 * odstają najwyżej o `tol` — na łuku daje cięciwy bliskie najdłuższym możliwym (Douglas–Peucker dzieli łuk na
 * pół i zostawia do 2× więcej punktów). Zwraca maskę zachowanych punktów.
 */
function uprosc(X, Y, ROG, n, tol) {
  const keep = new Uint8Array(n);
  const stale = [];
  for (let i = 0; i < n; i++) if (ROG[i]) stale.push(i);
  const mozna = (i, j) => {
    const ax = X[i % n], ay = Y[i % n], bx = X[j % n], by = Y[j % n];
    for (let q = i + 1; q < j; q++) if (odlOdOdcinka(X[q % n], Y[q % n], ax, ay, bx, by) > tol) return false;
    return true;
  };
  const lancuch = (a, b) => {
    keep[a % n] = 1;
    let i = a;
    while (i < b) {
      let j = i + 1;
      while (j < b && mozna(i, j + 1)) j++;
      keep[j % n] = 1;
      i = j;
    }
  };
  if (stale.length === 0) {
    lancuch(0, n);
    // start w punkcie 0 był dowolny — zbędny, gdy cięciwa jego sąsiadów mieści się w tolerancji
    let pr = n - 1; while (pr > 0 && !keep[pr]) pr--;
    let nx = 1; while (nx < n && !keep[nx]) nx++;
    if (pr > nx && liczZachowane(keep) > 3 && mozna(pr, nx + n)) keep[0] = 0;
  } else {
    for (let q = 0; q < stale.length; q++) lancuch(stale[q], q + 1 < stale.length ? stale[q + 1] : stale[0] + n);
  }
  return keep;
}
function liczZachowane(keep) { let c = 0; for (let i = 0; i < keep.length; i++) c += keep[i]; return c; }

/**
 * Uproszczone pierścienie nie mogą się przecinać: cięciwa przy ostrym klinie albo wąskiej szczelinie (węższej niż
 * tol) przechodzi czasem przez sąsiedni kawałek krawędzi. Przecięte cięciwy dostają z powrotem najdalszy punkt gęsty
 * (krok Douglasa–Peuckera), aż przecięć nie ma. Przecięcia szukane w kratce kubełków.
 */
function rozplacz(gesty) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, ileG = 0;
  for (const g of gesty) {
    ileG += g.n;
    for (let i = 0; i < g.n; i++) { x0 = Math.min(x0, g.X[i]); y0 = Math.min(y0, g.Y[i]); x1 = Math.max(x1, g.X[i]); y1 = Math.max(y1, g.Y[i]); }
  }
  if (ileG === 0) return;
  const b = Math.max(1e-3, Math.sqrt(Math.max((x1 - x0) * (y1 - y0), 1e-6) / ileG) * 4);
  const nx = Math.max(1, Math.ceil((x1 - x0) / b) + 1), ny = Math.max(1, Math.ceil((y1 - y0) / b) + 1);
  const kub = (v, v0, nn) => Math.min(nn - 1, Math.max(0, Math.floor((v - v0) / b)));
  const krz = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  for (let it = 0; it < 30; it++) {
    // odcinki: [pierścień, początek, koniec] w indeksach gęstych
    const odc = [];
    for (let r = 0; r < gesty.length; r++) {
      const { keep, n } = gesty[r];
      let pierwszy = -1, pop = -1;
      for (let i = 0; i < n; i++) {
        if (!keep[i]) continue;
        if (pierwszy < 0) pierwszy = i; else odc.push(r, pop, i);
        pop = i;
      }
      if (pierwszy >= 0 && pop !== pierwszy) odc.push(r, pop, pierwszy + n);
    }
    const m = odc.length / 3;
    const kubly = new Map();
    for (let e = 0; e < m; e++) {
      const g = gesty[odc[3 * e]], a = odc[3 * e + 1] % g.n, c = odc[3 * e + 2] % g.n;
      const i0 = kub(Math.min(g.X[a], g.X[c]), x0, nx), i1 = kub(Math.max(g.X[a], g.X[c]), x0, nx);
      const j0 = kub(Math.min(g.Y[a], g.Y[c]), y0, ny), j1 = kub(Math.max(g.Y[a], g.Y[c]), y0, ny);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * nx + i;
        let l = kubly.get(k);
        if (!l) { l = []; kubly.set(k, l); }
        l.push(e);
      }
    }
    const zle = new Uint8Array(m);
    let ile = 0;
    for (const l of kubly.values()) {
      for (let p = 0; p < l.length; p++) {
        const e = l[p], ge = gesty[odc[3 * e]], ea = odc[3 * e + 1] % ge.n, eb = odc[3 * e + 2] % ge.n;
        for (let q = p + 1; q < l.length; q++) {
          const f = l[q];
          if (zle[e] && zle[f]) continue;
          const gf = gesty[odc[3 * f]], fa = odc[3 * f + 1] % gf.n, fb = odc[3 * f + 2] % gf.n;
          if (ge === gf && (ea === fa || ea === fb || eb === fa || eb === fb)) continue; // sąsiednie
          const ax = ge.X[ea], ay = ge.Y[ea], bx = ge.X[eb], by = ge.Y[eb];
          const cx = gf.X[fa], cy = gf.Y[fa], dx = gf.X[fb], dy = gf.Y[fb];
          const d1 = krz(ax, ay, bx, by, cx, cy), d2 = krz(ax, ay, bx, by, dx, dy);
          const d3 = krz(cx, cy, dx, dy, ax, ay), d4 = krz(cx, cy, dx, dy, bx, by);
          if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
            if (!zle[e]) { zle[e] = 1; ile++; }
            if (!zle[f]) { zle[f] = 1; ile++; }
          }
        }
      }
    }
    if (ile === 0) return;
    let dodane = 0;
    for (let e = 0; e < m; e++) {
      if (!zle[e]) continue;
      const g = gesty[odc[3 * e]], a = odc[3 * e + 1], c = odc[3 * e + 2], n = g.n;
      let dmax = -1, kmax = -1;
      for (let q = a + 1; q < c; q++) {
        const d = odlOdOdcinka(g.X[q % n], g.Y[q % n], g.X[a % n], g.Y[a % n], g.X[c % n], g.Y[c % n]);
        if (d > dmax) { dmax = d; kmax = q % n; }
      }
      if (kmax >= 0) { g.keep[kmax] = 1; dodane++; }
    }
    if (dodane === 0) return;
  }
}

/**
 * Sprzątanie zachowanych punktów: punkt bliżej niż 1 mm od poprzedniego (zostaje naroże) i punkt leżący na cięciwie
 * sąsiadów (< 1e-6 m) odpadają — bez nich trójkąty płyty nie wychodzą zdegenerowane. Zwraca indeksy punktów.
 */
function sprzataj(X, Y, ROG, keep, n) {
  let idx = [];
  for (let i = 0; i < n; i++) if (keep[i]) idx.push(i);
  for (let zmiana = true; zmiana && idx.length >= 3;) {
    zmiana = false;
    const m = idx.length;
    const usun = new Uint8Array(m);
    for (let q = 0; q < m; q++) {
      const p = idx[(q - 1 + m) % m], c = idx[q], nx = idx[(q + 1) % m];
      if (usun[(q - 1 + m) % m]) continue;
      const blisko = (X[c] - X[p]) * (X[c] - X[p]) + (Y[c] - Y[p]) * (Y[c] - Y[p]) < 1e-6;
      if ((blisko && !(ROG[c] && !ROG[p])) || odlOdOdcinka(X[c], Y[c], X[p], Y[p], X[nx], Y[nx]) < 1e-6) {
        usun[q] = 1; zmiana = true;
      } else if (blisko) { usun[(q - 1 + m) % m] = 1; zmiana = true; }
    }
    if (zmiana) idx = idx.filter((_, q) => !usun[q]);
  }
  return idx;
}

/**
 * Obrys (wewnętrzny, z danymi do pola, trójkątów i odcinków krawędzi): [{ p: [[x, y]…], zewn, pole, X, Y, KN,
 * idx }]. Pamięć podręczna na skompilowanym kształcie, po opcjach.
 */
function obrys(kc, opcje) {
  const tol = opcje.tol ?? 0.25;
  if (!(tol > 0)) throw new RangeError('ksztalty: tol musi być > 0');
  const krok = opcje.krok ?? 0, maks = opcje.maksKomorek ?? MAKS_KOMOREK;
  const klucz = `${tol}|${krok}|${maks}`;
  let wynik = kc.obrysy.get(klucz);
  if (wynik) return wynik;
  wynik = [];
  const R = kc.korzen.ramka;
  if (Number.isFinite(R[0] + R[1] + R[2] + R[3]) && R[2] >= R[0] && R[3] >= R[1]) {
    const W = R[2] - R[0], H = R[3] - R[1];
    let h = krok > 0 ? krok : Math.min(kc.skala, KROK_MAKS);
    for (let it = 0; it < 3; it++) h = Math.max(h, Math.sqrt((W + 3 * h) * (H + 3 * h) / maks));
    // Kontrola: cięciwy w tolerancji (7 próbek na cięciwę; |odl| ogranicza odległość od krawędzi z dołu) i pierścienie
    // bez przecięć. Gdy nie — krawędź ma w jakiejś komórce więcej szczegółów, niż kratka rozróżnia: liczymy z komórką
    // o połowę mniejszą (h/2, h/4), a na końcu jeszcze raz h/4 w trybie bezpiecznym (zawsze poprawna topologia,
    // w komórkach z kilkoma kawałkami krawędzi bez zagęszczania). Zostaje najlepsza próba (bez przecięć, najmniejsza
    // odchyłka).
    let najlepszy = null, najOcena = Infinity, bezpieczny = false;
    for (let proba = 0; proba < 4; proba++) {
      const w = pierscienieKratki(kc, h, tol, bezpieczny);
      const ocena = maPrzeciecia(w) ? Infinity : odchylkaObrysu(kc.korzen, w);
      if (ocena < najOcena || najlepszy === null) { najlepszy = w; najOcena = ocena; }
      if (ocena <= tol * 1.02 + 1e-9 || bezpieczny) break;
      const h2 = h / 2;
      if (proba >= 2 || (W + 3 * h2) * (H + 3 * h2) / (h2 * h2) > maks) bezpieczny = true;
      else h = h2;
    }
    wynik = najlepszy;
  }
  kc.obrysy.set(klucz, wynik);
  return wynik;
}

/** Czy odcinki pierścieni przecinają się (właściwie, bez styku w końcach) — kratka kubełków. */
function maPrzeciecia(wynik) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, m = 0;
  for (const r of wynik) for (const q of r.p) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); m++; }
  if (m === 0) return false;
  const b = Math.max(1e-3, Math.sqrt(Math.max((x1 - x0) * (y1 - y0), 1e-6) / m) * 2);
  const nx = Math.max(1, Math.ceil((x1 - x0) / b) + 1), ny = Math.max(1, Math.ceil((y1 - y0) / b) + 1);
  const kub = (v, v0, nn) => Math.min(nn - 1, Math.max(0, Math.floor((v - v0) / b)));
  const kubly = new Map(), odc = [];
  for (const r of wynik) {
    const p = r.p, n = p.length;
    for (let i = 0; i < n; i++) {
      const a = p[i], c = p[i + 1 < n ? i + 1 : 0], e = odc.length;
      odc.push([a, c]);
      for (let j = kub(Math.min(a[1], c[1]), y0, ny); j <= kub(Math.max(a[1], c[1]), y0, ny); j++) {
        for (let k = kub(Math.min(a[0], c[0]), x0, nx); k <= kub(Math.max(a[0], c[0]), x0, nx); k++) {
          const klucz = j * nx + k;
          let l = kubly.get(klucz);
          if (!l) { l = []; kubly.set(klucz, l); }
          l.push(e);
        }
      }
    }
  }
  const krz = (a, b2, c) => (b2[0] - a[0]) * (c[1] - a[1]) - (b2[1] - a[1]) * (c[0] - a[0]);
  for (const l of kubly.values()) {
    for (let p = 0; p < l.length; p++) {
      const [a, b2] = odc[l[p]];
      for (let q = p + 1; q < l.length; q++) {
        const [c, d] = odc[l[q]];
        const d1 = krz(a, b2, c), d2 = krz(a, b2, d), d3 = krz(c, d, a), d4 = krz(c, d, b2);
        if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
      }
    }
  }
  return false;
}

/** Największe |odl| w 7 próbkach na cięciwę (ogranicza z dołu odchylenie cięciw od krawędzi). */
function odchylkaObrysu(korzen, wynik) {
  let m = 0;
  for (const r of wynik) {
    const p = r.p, n = p.length;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[i + 1 < n ? i + 1 : 0];
      for (let q = 1; q <= 7; q++) {
        const t = q * 0.125;
        m = Math.max(m, Math.abs(ev(korzen, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Infinity)));
      }
    }
  }
  return m;
}

function pierscienieKratki(kc, h, tol, bezpieczny) {
  const wynik = [];
  const siatka = kratka(kc, h);
  const eps = tol / 16;
  const gesty = [];
  for (const ring of siatka.pierscienie) {
    const g = zageszcz(kc, siatka, ring, eps, bezpieczny);
    if (g.n < 3) continue;
    g.keep = uprosc(g.X, g.Y, g.ROG, g.n, tol - 3 * eps);
    gesty.push(g);
  }
  rozplacz(gesty);
  {
    for (const g of gesty) {
      const keep = g.keep;
      const idx = sprzataj(g.X, g.Y, g.ROG, keep, g.n);
      if (idx.length < 3) continue;
      const p = idx.map((i) => [g.X[i], g.Y[i]]);
      let pole2 = 0;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) pole2 += p[j][0] * p[i][1] - p[i][0] * p[j][1];
      if (Math.abs(pole2) < 1e-9) continue;
      wynik.push({ p, zewn: pole2 > 0, pole: pole2 / 2, X: g.X, Y: g.Y, KN: g.KN, ROG: g.ROG, idx });
    }
  }
  return wynik;
}

/**
 * Pierścienie obrysu: [{ p: [[x, y], …], zewn }] — zewnętrzne przeciwnie do zegara, otwory zgodnie. Punkty leżą na
 * krawędzi (|odl| < 1e-9 m), cięciwa odstaje od krawędzi najwyżej o `tol`, ostre naroża dokładne, prosta = 2 punkty.
 * Opcje: `tol` [m] (0,25), `krok` — bok komórki kratki [m] (domyślnie z najmniejszego prymitywu, ≤ 8 m),
 * `maksKomorek` (400 000).
 */
export function naWielokaty(k, opcje = {}) {
  return obrys(kompiluj(k), opcje).map((r) => ({ p: r.p.map((q) => [q[0], q[1]]), zewn: r.zewn }));
}

// ---------------------------------------------------------------------------------------------------------------
// Pole i obwód: z pierścieni obrysu + poprawka między cięciwą a krawędzią. Kwadratura Archimedesa: punkt krawędzi
// nad środkiem cięciwy dokłada trójkąt, cięciwa dzieli się na dwie, aż krawędź nad nią jest parabolą (strzałka
// ≤ tol / 16, strzałki połówek = 1/4 strzałki ±2%) — wtedy odcinki paraboli (4/3 trójkątów, długość L + 8/3 · s² / L).
// Styk prostej z łukiem w jednej cięciwie (profil odchylenia nie paraboliczny) dzieli się dalej.

let _dPole = 0, _dObw = 0, _kx = 0, _ky = 0;
/**
 * Strzałka cięciwy A–B: odległość krawędzi od środka cięciwy wzdłuż normalnej (punkt krawędzi w _kx, _ky). Szuka
 * tylko do `zasieg` (2 · tol — obrys gwarantuje odchyłkę ≤ tol; dalej leży inny kawałek krawędzi, np. za kanałem).
 */
function strzalka(korzen, ax, ay, bx, by, zasieg) {
  const dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy);
  const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
  _kx = mx; _ky = my;
  if (L < 1e-9) return 0;
  const v = ev(korzen, mx, my, Infinity);
  if (Math.abs(v) < 1e-12) return 0;
  const s = szukajWzdluz(korzen, mx, my, dy / L, -dx / L, v, Math.min(L, zasieg));
  if (s !== s) return 0;
  _kx = mx + (dy / L) * s; _ky = my - (dx / L) * s;
  return s;
}
const trojkat = (ax, ay, px, py, bx, by) => (ax * py - px * ay + px * by - bx * py - (ax * by - bx * ay)) * 0.5;
const dlug = (ax, ay, bx, by) => Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));

function korektaLuku(korzen, ax, ay, bx, by, px, py, s, sTol, zasieg, gl) {
  const s1 = strzalka(korzen, ax, ay, px, py, zasieg), p1x = _kx, p1y = _ky;
  const s2 = strzalka(korzen, px, py, bx, by, zasieg), p2x = _kx, p2y = _ky;
  const L1 = dlug(ax, ay, px, py), L2 = dlug(px, py, bx, by);
  _dPole += trojkat(ax, ay, px, py, bx, by);
  _dObw += L1 + L2 - dlug(ax, ay, bx, by);
  const as = Math.abs(s), zgodnosc = 0.02 * as + 1e-12;
  if (gl >= 30 || (as <= sTol && Math.abs(s1 - s / 4) <= zgodnosc && Math.abs(s2 - s / 4) <= zgodnosc)) {
    _dPole += (4 / 3) * (trojkat(ax, ay, p1x, p1y, px, py) + trojkat(px, py, p2x, p2y, bx, by));
    if (L1 > 1e-12) _dObw += (8 / 3) * s1 * s1 / L1;
    if (L2 > 1e-12) _dObw += (8 / 3) * s2 * s2 / L2;
    return;
  }
  if (Math.abs(s1) >= 1e-12) korektaLuku(korzen, ax, ay, px, py, p1x, p1y, s1, sTol, zasieg, gl + 1);
  if (Math.abs(s2) >= 1e-12) korektaLuku(korzen, px, py, bx, by, p2x, p2y, s2, sTol, zasieg, gl + 1);
}

function miary(kc, opcje) {
  const o = obrys(kc, opcje);
  if (o.miary) return o.miary;
  const tol = opcje.tol ?? 0.25, sTol = tol / 16, zasieg = 2 * tol, korzen = kc.korzen;
  let pole = 0, obwod = 0;
  _dPole = 0; _dObw = 0;
  for (const r of o) {
    const p = r.p, n = p.length;
    for (let i = 0; i < n; i++) {
      const ax = p[i][0], ay = p[i][1], b = p[i + 1 < n ? i + 1 : 0], bx = b[0], by = b[1];
      pole += (ax * by - bx * ay) * 0.5;
      obwod += dlug(ax, ay, bx, by);
      const s = strzalka(korzen, ax, ay, bx, by, zasieg);
      if (Math.abs(s) >= 1e-12) korektaLuku(korzen, ax, ay, bx, by, _kx, _ky, s, sTol, zasieg, 0);
    }
  }
  o.miary = { pole: pole + _dPole, obwod: obwod + _dObw };
  return o.miary;
}

/** Pole kształtu [m²] (opcje jak w `naWielokaty`). */
export function poleKsztaltu(k, opcje = {}) {
  return miary(kompiluj(k), opcje).pole;
}

/** Obwód kształtu [m] — suma długości wszystkich krawędzi (z otworami). */
export function obwodKsztaltu(k, opcje = {}) {
  return miary(kompiluj(k), opcje).obwod;
}

// ---------------------------------------------------------------------------------------------------------------
// Trójkąty: obcinanie uszu z mostkami do otworów (D. Eberly, „Triangulation by Ear Clipping”)

function punktWPierscieniu(p, x, y) {
  let w = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const yi = p[i][1], yj = p[j][1];
    if ((yi > y) !== (yj > y) && x < (p[j][0] - p[i][0]) * (y - yi) / (yj - yi) + p[i][0]) w = !w;
  }
  return w;
}

/**
 * Pokrycie kształtu trójkątami (płyta gruntu): { pozycje: Float64Array [x, y, …], indeksy: Uint32Array }. Wierzchołki
 * = punkty pierścieni `naWielokaty` (te same opcje), trójkąty przeciwnie do zegara, bez zdegenerowanych; suma pól
 * = pole wielokątów obrysu.
 */
export function naTrojkaty(k, opcje = {}) { return trojkatyPierscieni(obrys(kompiluj(k), opcje).map((r) => r.p)); }

/** Trójkąty gotowych pierścieni [[x, y], …]: zewnętrzne przeciwnie do zegara, otwory zgodnie z nim. Wynik jak `naTrojkaty`, wierzchołki w kolejności wejścia. */
export function trojkatyPierscieni(pierscienie) {
  const xs = [], ys = [], pier = [];
  for (const p of pierscienie) {
    const idx = []; let pole = 0;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) { pole += (p[j][0] * p[i][1] - p[i][0] * p[j][1]) / 2; idx.push(xs.length); xs.push(p[i][0]); ys.push(p[i][1]); }
    pier.push({ idx, zewn: pole > 0, pole: Math.abs(pole), p });
  }
  const grupy = pier.filter((r) => r.zewn).map((r) => ({ r, otwory: [] }));
  for (const h of pier) {
    if (h.zewn) continue;
    let best = null;
    for (const g of grupy) {
      if ((!best || g.r.pole < best.r.pole) && punktWPierscieniu(g.r.p, h.p[0][0], h.p[0][1])) best = g;
    }
    if (best) best.otwory.push(h.idx);
  }
  const tri = [];
  for (const g of grupy) uszy(xs, ys, g.r.idx, g.otwory, tri);
  const pozycje = new Float64Array(xs.length * 2);
  for (let i = 0; i < xs.length; i++) { pozycje[2 * i] = xs[i]; pozycje[2 * i + 1] = ys[i]; }
  return { pozycje, indeksy: Uint32Array.from(tri) };
}

function uszy(xs, ys, zewn, otwory, out) {
  const V = [], P = [], N = [];
  const lista = (idx) => {
    const s = V.length, m = idx.length;
    for (let i = 0; i < m; i++) { V.push(idx[i]); P.push(s + (i - 1 + m) % m); N.push(s + (i + 1) % m); }
    return s;
  };
  const X = (w) => xs[V[w]], Y = (w) => ys[V[w]];
  const krzyz = (a, b, c) => (X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a));
  let start = lista(zewn);

  // otwory od najdalej wysuniętego w prawo; mostek z ich skrajnego punktu M promieniem w stronę +x
  const kolejka = otwory.map((h) => {
    const s = lista(h);
    let w = s;
    for (let i = 1; i < h.length; i++) {
      const x = xs[h[i]], y = ys[h[i]];
      if (x > X(w) || (x === X(w) && y < Y(w))) w = s + i;
    }
    return w;
  });
  kolejka.sort((a, b) => X(b) - X(a) || Y(a) - Y(b) || a - b);
  for (const m of kolejka) {
    const most = mostek(m);
    if (most < 0) continue;
    const m2 = V.length; V.push(V[m]); P.push(-1); N.push(-1);
    const b2 = V.length; V.push(V[most]); P.push(-1); N.push(-1);
    const mPrev = P[m], bNext = N[most];
    N[most] = m; P[m] = most;
    N[mPrev] = m2; P[m2] = mPrev;
    N[m2] = b2; P[b2] = m2;
    N[b2] = bNext; P[bNext] = b2;
  }

  function lokalnieWewnatrz(w, mx, my) {
    const a = P[w], b = N[w];
    const ca = (X(w) - X(a)) * (my - Y(a)) - (Y(w) - Y(a)) * (mx - X(a));
    const cb = (X(b) - X(w)) * (my - Y(w)) - (Y(b) - Y(w)) * (mx - X(w));
    return krzyz(a, w, b) >= 0 ? ca > 0 && cb > 0 : ca > 0 || cb > 0;
  }
  function mostek(m) {
    const hx = X(m), hy = Y(m);
    let ix = Infinity, cel = -1, wWierzcholku = false;
    let p = start;
    do {
      const q = N[p], py = Y(p), qy = Y(q);
      if (py <= hy && qy >= hy && qy > py) { // krawędź w górę — wnętrze po jej lewej, od strony M
        const x = X(p) + (hy - py) * (X(q) - X(p)) / (qy - py);
        if (x >= hx && x < ix) {
          ix = x;
          if (hy === py) { cel = p; wWierzcholku = true; } else if (hy === qy) { cel = q; wWierzcholku = true; } else {
            cel = X(p) > X(q) ? p : q; wWierzcholku = false;
          }
        }
      }
      p = q;
    } while (p !== start);
    if (cel < 0) return -1;
    if (!wWierzcholku) {
      // wierzchołki w trójkącie M, I, P zasłaniają P — bierzemy ten o najmniejszym kącie do promienia
      const ax = hx, ay = hy, bx = ix, by = hy, cx = X(cel), cy = Y(cel);
      let najKat = Infinity, najOdl = Infinity, wybor = cel;
      p = start;
      do {
        const x = X(p), y = Y(p);
        if (!(x === cx && y === cy) && x >= hx) {
          const d1 = (bx - ax) * (y - ay) - (by - ay) * (x - ax), d2 = (cx - bx) * (y - by) - (cy - by) * (x - bx);
          const d3 = (ax - cx) * (y - cy) - (ay - cy) * (x - cx);
          if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) {
            const kat = Math.atan2(Math.abs(y - hy), x - hx), odl = (x - hx) * (x - hx) + (y - hy) * (y - hy);
            if (kat < najKat || (kat === najKat && odl < najOdl)) { najKat = kat; najOdl = odl; wybor = p; }
          }
        }
        p = N[p];
      } while (p !== start);
      cel = wybor;
    }
    // ten sam punkt bywa w liście dwa razy (wcześniejsze mostki) — bierzemy wystąpienie, w którego kącie leży M
    const cx = X(cel), cy = Y(cel);
    p = start;
    do {
      if (X(p) === cx && Y(p) === cy && lokalnieWewnatrz(p, hx, hy)) return p;
      p = N[p];
    } while (p !== start);
    return cel;
  }

  // obcinanie uszu
  let n = 0;
  { let p = start; do { n++; p = N[p]; } while (p !== start); }
  const dodaj = (a, b, c) => { if (krzyz(a, b, c) > 1e-12) out.push(V[a], V[b], V[c]); };
  const dl = (a, b) => Math.sqrt((X(b) - X(a)) * (X(b) - X(a)) + (Y(b) - Y(a)) * (Y(b) - Y(a)));
  const plaski = (a, b, c) => Math.abs(krzyz(a, b, c)) <= 1e-9 * dl(a, b) * dl(b, c); // kąt < 1e-9 rad
  const ucho = (a, b, c) => {
    if (krzyz(a, b, c) <= 0 || plaski(a, b, c)) return false;
    const ax = X(a), ay = Y(a), bx = X(b), by = Y(b), cx = X(c), cy = Y(c);
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
    for (let p = N[c]; p !== a; p = N[p]) {
      const x = X(p), y = Y(p);
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      if ((x === ax && y === ay) || (x === bx && y === by) || (x === cx && y === cy)) continue;
      if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0 && (cx - bx) * (y - by) - (cy - by) * (x - bx) >= 0 &&
          (ax - cx) * (y - cy) - (ay - cy) * (x - cx) >= 0) return false;
    }
    return true;
  };
  const usun = (w) => { N[P[w]] = N[w]; P[N[w]] = P[w]; n--; };
  let ear = start, stoi = 0;
  while (n > 3) {
    const a = P[ear], c = N[ear];
    if (ucho(a, ear, c)) {
      dodaj(a, ear, c); usun(ear); ear = c; stoi = 0;
      continue;
    }
    ear = c;
    if (++stoi < n) continue;
    // obieg bez ucha: najpierw punkt współliniowy (bez trójkąta), potem dowolny wypukły (wymuszone ucho)
    let w = -1, p = ear;
    do {
      if (plaski(P[p], p, N[p])) { w = p; break; }
      p = N[p];
    } while (p !== ear);
    if (w < 0) {
      p = ear;
      do { if (krzyz(P[p], p, N[p]) > 0) { w = p; dodaj(P[p], p, N[p]); break; } p = N[p]; } while (p !== ear);
    }
    if (w < 0) break;
    ear = N[w]; usun(w); stoi = 0;
  }
  if (n === 3) dodaj(P[ear], ear, N[ear]);
}

// ---------------------------------------------------------------------------------------------------------------
// Prostokąt w kształcie (zabudowa): odległość środka + odcinki obrysu (tol 0,05 m) z indeksu kubełkowego

const TOL_TESTU = 0.05;

function indeksKrawedzi(kc) {
  let ix = kc.indeksy.get('krawedzie');
  if (ix) return ix;
  const o = obrys(kc, { tol: TOL_TESTU });
  let m = 0;
  for (const r of o) m += r.p.length;
  const ax = new Float64Array(m), ay = new Float64Array(m), bx = new Float64Array(m), by = new Float64Array(m);
  let e = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of o) {
    const p = r.p;
    for (let i = 0; i < p.length; i++) {
      const q = p[i + 1 < p.length ? i + 1 : 0];
      ax[e] = p[i][0]; ay[e] = p[i][1]; bx[e] = q[0]; by[e] = q[1]; e++;
      x0 = Math.min(x0, p[i][0]); y0 = Math.min(y0, p[i][1]); x1 = Math.max(x1, p[i][0]); y1 = Math.max(y1, p[i][1]);
    }
  }
  if (m === 0) { x0 = y0 = 0; x1 = y1 = 1; }
  const W = x1 - x0, H = y1 - y0;
  const b = Math.max(2, Math.sqrt(Math.max(W * H, 1) / Math.max(1, m)) * 2);
  const nx = Math.max(1, Math.ceil(W / b) + 1), ny = Math.max(1, Math.ceil(H / b) + 1);
  const kub = (v, v0, nn) => Math.min(nn - 1, Math.max(0, Math.floor((v - v0) / b)));
  const licz = new Int32Array(nx * ny + 1);
  const zakres = (q, f) => {
    const i0 = kub(Math.min(ax[q], bx[q]), x0, nx), i1 = kub(Math.max(ax[q], bx[q]), x0, nx);
    const j0 = kub(Math.min(ay[q], by[q]), y0, ny), j1 = kub(Math.max(ay[q], by[q]), y0, ny);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nx + i);
  };
  for (let q = 0; q < m; q++) zakres(q, (c) => { licz[c + 1]++; });
  for (let c = 0; c < nx * ny; c++) licz[c + 1] += licz[c];
  const lista = new Int32Array(licz[nx * ny]), wsk = licz.slice(0, nx * ny);
  for (let q = 0; q < m; q++) zakres(q, (c) => { lista[wsk[c]++] = q; });
  ix = { ax, ay, bx, by, m, x0, y0, b, nx, ny, start: licz, lista, znak: new Int32Array(m), zapytanie: 0 };
  kc.indeksy.set('krawedzie', ix);
  return ix;
}

/** Odległość odcinka (u0, v0)–(u1, v1) od prostokąta [−hx, hx] × [−hy, hy] (0, gdy się przecinają). */
function odlOdcinkaOdProstokata(u0, v0, u1, v1, hx, hy) {
  // Liang–Barsky: czy odcinek wchodzi do prostokąta
  const du = u1 - u0, dv = v1 - v0;
  _t0 = 0; _t1 = 1;
  if (przytnij(-du, u0 + hx) && przytnij(du, hx - u0) && przytnij(-dv, v0 + hy) && przytnij(dv, hy - v0)) return 0;
  let ex = Math.max(0, Math.abs(u0) - hx), ey = Math.max(0, Math.abs(v0) - hy);
  let d = Math.sqrt(ex * ex + ey * ey);
  ex = Math.max(0, Math.abs(u1) - hx); ey = Math.max(0, Math.abs(v1) - hy);
  d = Math.min(d, Math.sqrt(ex * ex + ey * ey));
  return Math.min(d, odlOdOdcinka(hx, hy, u0, v0, u1, v1), odlOdOdcinka(-hx, hy, u0, v0, u1, v1),
    odlOdOdcinka(-hx, -hy, u0, v0, u1, v1), odlOdOdcinka(hx, -hy, u0, v0, u1, v1));
}
let _t0 = 0, _t1 = 1;
function przytnij(p, q) {
  if (p === 0) return q >= 0;
  const r = q / p;
  if (p < 0) { if (r > _t1) return false; if (r > _t0) _t0 = r; }
  else { if (r < _t0) return false; if (r < _t1) _t1 = r; }
  return true;
}

/**
 * Czy prostokąt (środek x, y, obrót osi długiego boku, wymiary dl × gl) leży cały w kształcie z zapasem `zapas` od
 * krawędzi (żaden otwór ani wcięcie nie wchodzi bliżej niż `zapas`). Głęboko w środku — sama odległość środka (koło
 * opisane mieści się w kształcie); przy krawędzi — dokładna odległość czterech narożników i odległość prostokąta od
 * odcinków obrysu z tol 0,05 m (indeks kubełkowy, pamięć podręczna na kształcie), zachowawczo o 0,05 m.
 */
export function prostokatWKsztalcie(k, x, y, obrot, dl, gl, zapas = 0) {
  const kc = kompiluj(k);
  const hx = Math.abs(dl) / 2, hy = Math.abs(gl) / 2, z = Math.max(0, zapas);
  const v = ev(kc.korzen, x, y, 0);
  if (v >= 0) return false;
  if (-v >= Math.sqrt(hx * hx + hy * hy) + z) return true; // koło opisane z zapasem mieści się w kształcie
  const c = Math.cos(obrot), s = Math.sin(obrot);
  for (let q = 0; q < 4; q++) {
    const u = q & 1 ? hx : -hx, w = q & 2 ? hy : -hy;
    if (ev(kc.korzen, x + u * c - w * s, y + u * s + w * c, -z) >= -z) return false;
  }
  const ix = indeksKrawedzi(kc);
  const ze = z + TOL_TESTU;
  const ex = Math.abs(c) * hx + Math.abs(s) * hy + ze, ey = Math.abs(s) * hx + Math.abs(c) * hy + ze;
  const kub = (w, w0, nn) => Math.min(nn - 1, Math.max(0, Math.floor((w - w0) / ix.b)));
  const i0 = kub(x - ex, ix.x0, ix.nx), i1 = kub(x + ex, ix.x0, ix.nx);
  const j0 = kub(y - ey, ix.y0, ix.ny), j1 = kub(y + ey, ix.y0, ix.ny);
  let nr = ++ix.zapytanie;
  if (nr > 2e9) { ix.znak.fill(0); nr = ix.zapytanie = 1; }
  const { ax, ay, bx, by, start, lista, znak } = ix;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const kc2 = j * ix.nx + i;
      for (let q = start[kc2]; q < start[kc2 + 1]; q++) {
        const e = lista[q];
        if (znak[e] === nr) continue;
        znak[e] = nr;
        if (Math.max(ax[e], bx[e]) < x - ex || Math.min(ax[e], bx[e]) > x + ex ||
            Math.max(ay[e], by[e]) < y - ey || Math.min(ay[e], by[e]) > y + ey) continue;
        const pax = ax[e] - x, pay = ay[e] - y, pbx = bx[e] - x, pby = by[e] - y;
        if (odlOdcinkaOdProstokata(pax * c + pay * s, -pax * s + pay * c, pbx * c + pby * s, -pbx * s + pby * c, hx, hy) < ze) {
          return false;
        }
      }
    }
  }
  return true;
}

// ---------------------------------------------------------------------------------------------------------------
// Odcinki krawędzi (pod pierzeję): pierścienie obrysu pocięte na proste i łuki

/**
 * [{ zewn, odcinki: [{ rodzaj: 'prosta' | 'luk', p: [[x, y], …] }] }] — kolejne odcinki dzielą końce; prosta = 2
 * punkty, łuk = gładki kawałek krzywej między narożami (może przejść z łuku na łuk stycznie). Opcje jak
 * w `naWielokaty`.
 */
export function odcinkiKrawedzi(k, opcje = {}) {
  const kc = kompiluj(k);
  return obrys(kc, opcje).map((r) => {
    const { idx, X, Y, KN, ROG } = r;
    const m = idx.length, n = X.length;
    const prosty = new Uint8Array(m);
    for (let q = 0; q < m; q++) {
      const a = idx[q], b = q + 1 < m ? idx[q + 1] : idx[0] + n;
      let ok = true;
      for (let i = a; i < b && ok; i++) ok = kluczProsty(kc, KN[i % n]);
      prosty[q] = ok ? 1 : 0;
    }
    const pkt = (q) => [X[idx[q % m]], Y[idx[q % m]]];
    const przerwa = (q) => ROG[idx[q]] === 1 || prosty[(q - 1 + m) % m] === 1 || prosty[q] === 1;
    let s0 = -1;
    for (let q = 0; q < m && s0 < 0; q++) if (przerwa(q)) s0 = q;
    if (s0 < 0) {
      const p = [];
      for (let q = 0; q <= m; q++) p.push(pkt(q));
      return { zewn: r.zewn, odcinki: [{ rodzaj: 'luk', p }] };
    }
    const odcinki = [];
    let biez = null;
    for (let t = 0; t < m; t++) {
      const q = (s0 + t) % m;
      if (!biez || przerwa(q)) { biez = { rodzaj: prosty[q] ? 'prosta' : 'luk', p: [pkt(q)] }; odcinki.push(biez); }
      biez.p.push(pkt(q + 1));
    }
    return { zewn: r.zewn, odcinki };
  });
}

/** Nazwa z kontraktu (`odcinekKrawedzi`) — to samo co `odcinkiKrawedzi`. */
export const odcinekKrawedzi = odcinkiKrawedzi;
