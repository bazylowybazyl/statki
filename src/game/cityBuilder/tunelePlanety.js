// City builder — TUNELE POD PRAWDZIWYM GRUNTEM (czysty JS: przeglądarka, Node; bez three i DOM).
//
// Droga tunelu trzyma własną wysokość, a grunt nad nią jest taki, jaki jest. Z różnicy wychodzi wszystko: gdzie jezdnia leży
// w otwartym wykopie, gdzie zaczyna się tunel, jak wysokie są mury i gdzie stoi portal. Ten sam rachunek obsługuje zjazd pod
// miasto i przejazd przez wzgórze, bo portal staje tam, gdzie nad jezdnią mieści się skrajnia ze stropem.
//
// Wejście: os — { p: [[x, y, z]], pol, we } w metrach miasta, `z` bezwzględne (nad płaszczyzną lądowiska), `pol` — pół pasa
// drogi, `we` — krawędź jezdni od osi. `teren` — { punkt(x, y) → { z, woda } } jak `TerenPlanety` (albo grunt po robotach).
//
// Obraz: `dema/budowa-miasta/tuneleTerenu.tsl.js` (dziura w gruncie planety z `KratkaOtworow`, wnętrze tunelu).
import { Bufor } from '../cityPlan/grunt/bufor.js';
import { PRZEKROJE, R as RODZ, SWIATLA, WYS, krawedzJezdni } from '../cityPlan/grunt/przekroje.js';
import { polSzerokosci } from './katalogBudowy.js';

export const TUNEL = Object.freeze({
  /** Wysokość wlotu i grubość stropu z ziemią [m]. Razem mniej niż poziom −1 (6 m), inaczej na równym byłby sam wykop. */
  skrajnia: 4.4, strop: 1,
  /** Krótszy strop nie ma sensu: wykop zostaje otwarty [m]. */
  najkrotszy: 16,
  /** Zagłębienie terenu między dwoma tunelami: do tylu metrów długości i od tylu gruntu nad jezdnią zostaje zasypane [m]. */
  przysyp: Object.freeze({ dlugosc: 70, najmniej: 2 }),
  /** Najwyższy mur otwartego wykopu [m]. */
  mur: 15,
  /** Najmniej ziemi między stropem a gruntem, nad którym stoi woda [m]. */
  podWoda: 7,
  /** Otwarty wykop nie podchodzi do wody bliżej niż tyle [m]. */
  odWody: 24,
  /** Różnica, od której droga ma już mur zamiast skarpy [m]. */
  odKiedyMur: 0.3,
  krok: 3, grubosc: 0.6, attyka: 0.9,
  /** Na tylu metrach od węzła jezdnia tunelu przechodzi z wysokości drogi w gruncie na własną prostą. */
  styk: 14
});
const PRZESWIT = TUNEL.skrajnia + TUNEL.strop;

const m0 = v => Math.round(v);

/**
 * Punkty osi co najwyżej `krok` m, z zachowanymi załamaniami: [{ s, x, y, z, ux, uy }]. `kier` — kierunki dróg w gruncie na
 * początku i końcu ([ux, uy] zgodnie z biegiem osi albo null).
 */
function probkiOsi(p, krok, kier, pol) {
  const out = [];
  let s = 0;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay, az] = p[i - 1], [bx, by, bz] = p[i], dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy);
    if (L < 1e-6) continue;
    const n = Math.max(1, Math.ceil(L / krok));
    for (let k = out.length ? 1 : 0; k <= n; k++) {
      const t = k / n;
      out.push({ s: s + L * t, x: ax + dx * t, y: ay + dy * t, z: az + (bz - az) * t, ux: dx / L, uy: dy / L });
    }
    s += L;
  }
  // Na załamaniu kierunek jest dwusieczną, a przekrój odpowiednio szerszy, żeby mury się spotkały.
  for (let i = 1; i < out.length - 1; i++) {
    const a = out[i], b = out[i + 1], x = a.ux + b.ux, y = a.uy + b.uy, d = Math.sqrt(x * x + y * y);
    if (Math.abs(a.ux - b.ux) + Math.abs(a.uy - b.uy) < 1e-9 || d < 1e-6) continue;
    a.szerzej = Math.min(1.6, 2 / d); a.ux = x / d; a.uy = y / d;
  }
  if (kier && out.length > 1) for (const [w, k] of [[out[0], kier[0]], [out[out.length - 1], kier[1]]]) if (k) skosDrogi(out, w, k, pol);
  return out;
}

/**
 * Droga w gruncie kończy się w węźle prostopadle do SWOJEJ osi. Gdy tunel odchodzi od niej pod kątem, jego pierwszy przekrój musi
 * leżeć na tym samym cięciu, inaczej na zewnątrz zakrętu zostaje klin bez nawierzchni. Skręcenie zanika na tylu metrach, żeby
 * kolejne przekroje się nie minęły (`pol` · zmiana kąta na metr < 1).
 */
function skosDrogi(out, w, [kx, ky], pol) {
  const kat = Math.atan2(w.ux * ky - w.uy * kx, w.ux * kx + w.uy * ky), L = Math.max(TUNEL.krok, 1.8 * pol * Math.abs(kat)), s0 = w.s;
  if (Math.abs(kat) < 1e-4 || Math.abs(kat) > 1.4) return;
  for (const q of out) {
    const d = Math.abs(q.s - s0) / L;
    if (d >= 1) continue;
    const f = kat * (1 - d * d * (3 - 2 * d)), c = Math.cos(f), n = Math.sin(f), { ux, uy } = q;
    q.ux = ux * c - uy * n; q.uy = ux * n + uy * c;
  }
}

const miedzy = (a, b, t) => {
  const m = (u, v) => u + (v - u) * t, ux = m(a.ux, b.ux), uy = m(a.uy, b.uy), d = Math.sqrt(ux * ux + uy * uy) || 1;
  return { s: m(a.s, b.s), x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), ux: ux / d, uy: uy / d };
};
/** Punkt w odległości `t` na lewo od osi próbki. */
const wBok = (q, t) => [q.x - q.uy * t * (q.szerzej ?? 1), q.y + q.ux * t * (q.szerzej ?? 1)];

/**
 * Przekrój drogi przez grunt: { probki, odcinki: [{ rodzaj: 'grunt' | 'wykop' | 'tunel', od, do }], portale }.
 * `od` / `do` to indeksy próbek. Każda próbka ma `min` i `max` — grunt nad całą szerokością drogi [m]. Portal stoi na próbce
 * dodanej dokładnie tam, gdzie nad jezdnią jest `skrajnia + strop`, a jego `ux, uy` patrzy w głąb tunelu.
 */
export function przekrojTunelu({ p, pol, we = pol * 0.6, pas = [0.25, 3.5, 1], kier = null }, teren) {
  const poprzek = [-1, -0.5, 0, 0.5, 1].map(u => u * (pol + TUNEL.grubosc));
  const zmierz = q => {
    q.min = Infinity; q.max = -Infinity;
    for (const t of poprzek) {
      const [x, y] = wBok(q, t), { z } = teren.punkt(x, y);
      if (z < q.min) q.min = z;
      if (z > q.max) q.max = z;
    }
    q.nad = q.min - q.z;
    return q;
  };
  const surowe = probkiOsi(p, TUNEL.krok, kier, pol).map(zmierz), probki = [];
  if (surowe.length < 2) return { probki: surowe, odcinki: [], portale: [], przysyp: [], pol, we, pas, dlugosc: 0 };
  // Granica tunelu wypada między próbkami, więc dostaje własną.
  for (let i = 0; i < surowe.length; i++) {
    const a = surowe[i - 1], b = surowe[i];
    if (a && a.nad >= PRZESWIT !== b.nad >= PRZESWIT) {
      let lo = 0, hi = 1;
      const wTunelu = a.nad >= PRZESWIT;
      for (let k = 0; k < 9; k++) { const t = (lo + hi) / 2; if (zmierz(miedzy(a, b, t)).nad >= PRZESWIT === wTunelu) lo = t; else hi = t; }
      const q = zmierz(miedzy(a, b, wTunelu ? lo : hi));
      q.granica = true;
      if (q.s - a.s > 0.05 && b.s - q.s > 0.05) probki.push(q); else (q.s - a.s <= 0.05 ? a : b).granica = true;
    }
    probki.push(b);
  }
  const rodzaj = i => {
    const nad = Math.min(probki[i].nad, probki[i + 1].nad), max = Math.max(probki[i].max - probki[i].z, probki[i + 1].max - probki[i + 1].z);
    return nad >= PRZESWIT - 0.03 ? 'tunel' : max > TUNEL.odKiedyMur ? 'wykop' : 'grunt';
  };
  let odcinki = [];
  for (let i = 0; i < probki.length - 1; i++) {
    const r = rodzaj(i), o = odcinki[odcinki.length - 1];
    if (o && o.rodzaj === r) o.do = i + 1; else odcinki.push({ rodzaj: r, od: i, do: i + 1 });
  }
  const dl = o => probki[o.do].s - probki[o.od].s;
  // Za krótki strop na środku drogi: zostaje wykop. Na końcu drogi tunel ciągnie się dalej pod ziemią, więc zostaje.
  for (const o of odcinki) if (o.rodzaj === 'tunel' && dl(o) < TUNEL.najkrotszy && o.od > 0 && o.do < probki.length - 1) o.rodzaj = 'wykop';
  // Płytki tunel pod falistym gruntem: zamiast dziury na środku ziemia przykrywa strop (`brylyTunelu`).
  const przysypane = [];
  odcinki.forEach((o, i) => {
    if (o.rodzaj !== 'wykop' || odcinki[i - 1]?.rodzaj !== 'tunel' || odcinki[i + 1]?.rodzaj !== 'tunel' || dl(o) > TUNEL.przysyp.dlugosc) return;
    for (let k = o.od; k <= o.do; k++) if (probki[k].nad < TUNEL.przysyp.najmniej) return;
    przysypane.push(o);
  });
  for (const o of przysypane) o.rodzaj = 'tunel';
  const przysyp = przysypane.map(o => [o.od, o.do]);
  odcinki = odcinki.reduce((l, o) => { const z = l[l.length - 1]; if (z && z.rodzaj === o.rodzaj) z.do = o.do; else l.push({ ...o }); return l; }, []);
  const portale = [];
  for (const o of odcinki) {
    if (o.rodzaj !== 'tunel') continue;
    if (o.od > 0) portale.push({ i: o.od, wGlab: 1 });
    if (o.do < probki.length - 1) portale.push({ i: o.do, wGlab: -1 });
  }
  return { probki, odcinki, portale, przysyp, pol, we, pas, dlugosc: probki[probki.length - 1].s };
}

/**
 * PRZEJAZD PRZEZ WZGÓRZE, odpowiednik `mostyNadWoda`: droga od końca do końca idzie równo, a wzgórze zostaje nad nią.
 * `pts` — łamana, `teren` — { punkt, baza(x, y) } (`baza` to wysokość miasta, od której liczą się wysokości węzłów),
 * `nachylenie` — najwięcej dla klasy. Zwraca { pts, zs } z wysokościami nad miastem (ujemne — pod gruntem) i { przekroj }
 * albo { blad }. null — wzgórza nie ma i tunel nie jest potrzebny.
 */
export function tunelPrzezWzgorze(teren, pts, { pol, we, pas, nachylenie = 0.08 }) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.sqrt((pts[i][0] - pts[i - 1][0]) ** 2 + (pts[i][1] - pts[i - 1][1]) ** 2));
  const L = cum[cum.length - 1], A = pts[0], B = pts[pts.length - 1];
  if (!(L > TUNEL.najkrotszy)) return null;
  const zA = teren.baza(A[0], A[1]), zB = teren.baza(B[0], B[1]), z = s => zA + (zB - zA) * s / L;
  const przekroj = przekrojTunelu({ p: pts.map((q, i) => [q[0], q[1], z(cum[i])]), pol, we, pas }, teren);
  if (!przekroj.odcinki.some(o => o.rodzaj === 'tunel')) return null;
  if (Math.abs(zB - zA) / L > nachylenie + 0.002) return { blad: `za stromo: końce tunelu dzieli ${m0(Math.abs(zB - zA))} m wysokości, najwięcej ${Math.round(nachylenie * 100)}%` };
  const [przeszkoda] = problemyTunelu(przekroj, teren);
  if (przeszkoda) return { blad: przeszkoda.opis, x: przeszkoda.x, y: przeszkoda.y };
  // Tunel musi wyjść na powierzchnię po obu stronach. Koniec schowany w zboczu nie miałby portalu.
  const { odcinki } = przekroj;
  if (odcinki[0].rodzaj === 'tunel' || odcinki[odcinki.length - 1].rodzaj === 'tunel') return { blad: 'koniec tunelu jest pod ziemią: wyprowadź drogę przed zbocze' };
  const wP = [], wZ = [], r2 = v => Math.round(v * 100) / 100;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.round((cum[i] - cum[i - 1]) / 24));
    for (let k = i > 1 ? 1 : 0; k <= n; k++) {
      const t = k / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, koniec = (i === 1 && !k) || (i === pts.length - 1 && k === n);
      wP.push([r2(x), r2(y)]); wZ.push(koniec ? 0 : r2(z(cum[i - 1] + (cum[i] - cum[i - 1]) * t) - teren.baza(x, y)));
    }
  }
  return { pts: wP, zs: wZ, przekroj };
}

/** Szerokości drogi klasy dla tunelu: { pol, we, pas: [początek pierwszego pasa od osi, szerokość, liczba] }. */
export function wymiaryTunelu(klasa) {
  const q = PRZEKROJE[klasa] ?? PRZEKROJE.ulica;
  return { pol: polSzerokosci(klasa), we: krawedzJezdni(q), pas: [q.m + q.mi, q.w, q.n] };
}

/** Czy krawędź schodzi pod grunt, czyli rysuje ją tunel, a nie most ani zwykła droga. */
export const krawedzTunelu = (wezly, k) => Math.min(wezly[k.a].z || 0, wezly[k.b].z || 0) < -0.01;

/** Stan bez krawędzi tuneli, dla obrazu mostów. Tam, gdzie most albo droga przechodzi w tunel, zostaje płaskie ucięcie. */
export function bezTuneli(stan) {
  const W = stan.wezly, styk = new Set(), krawedzie = stan.krawedzie.filter(k => {
    if (!krawedzTunelu(W, k)) return true;
    styk.add(k.a); styk.add(k.b);
    return false;
  });
  if (!styk.size) return stan;
  return { ...stan, krawedzie, wezly: W.map((w, i) => styk.has(i) && !w.brama ? { ...w, typ: 'brama', brama: 'poziom' } : w) };
}

/**
 * Tunele stanu miasta: łańcuchy krawędzi pod gruntem tej samej klasy, [{ klucz, klasa, p: [[x, y, z]], kier, pol, we }]. Skrzyżowanie
 * kończy łańcuch. `kier` — kierunek drogi albo mostu, do którego tunel dochodzi na początku i na końcu (null — żadnego). Klucz zmienia się z każdym punktem i wysokością, więc nadaje się na klucz obrazu.
 */
export function tuneleStanu(stan, teren) {
  const W = stan.wezly, K = stan.krawedzie, przy = new Map(), byly = new Set(), out = [];
  K.forEach((k, i) => { if (krawedzTunelu(W, k)) for (const n of [k.a, k.b]) { if (!przy.has(n)) przy.set(n, []); przy.get(n).push(i); } });
  // Jedyne ramię węzła, które nie jest tunelem. Przy kilku drogach polecenie samo zostawia w gruncie prosty kikut.
  const ramie = new Map();
  K.forEach((k, i) => { if (!krawedzTunelu(W, k)) for (const n of [k.a, k.b]) if (przy.has(n)) ramie.set(n, ramie.has(n) ? -1 : i); });
  const kierunek = (n, zwrot) => {
    const i = przy.get(n).length === 1 ? ramie.get(n) ?? -1 : -1;
    if (i < 0) return null;
    const A = W[n], B = W[K[i].a === n ? K[i].b : K[i].a], dx = (A.x - B.x) * zwrot, dy = (A.y - B.y) * zwrot, L = Math.sqrt(dx * dx + dy * dy);
    return L > 1e-6 ? [dx / L, dy / L] : null;
  };
  const dalej = (n, e) => { const l = przy.get(n); if (l.length !== 2) return -1; const q = l[0] === e ? l[1] : l[0]; return K[q].klasa === K[e].klasa ? q : -1; };
  for (const lista of przy.values()) for (const pierwsza of lista) {
    if (byly.has(pierwsza)) continue;
    let e = pierwsza, n = K[e].a;
    for (let q = dalej(n, e); q >= 0 && q !== pierwsza; q = dalej(n, e)) { n = K[q].a === n ? K[q].b : K[q].a; e = q; }
    const { klasa } = K[e], ids = [n];
    while (e >= 0 && !byly.has(e)) { byly.add(e); n = K[e].a === n ? K[e].b : K[e].a; ids.push(n); e = dalej(n, e); }
    // Ten sam tunel ma ten sam zapis bez względu na kolejność krawędzi w stanie.
    const a = W[ids[0]], b = W[ids[ids.length - 1]];
    if (a.x > b.x || (a.x === b.x && a.y > b.y)) ids.reverse();
    const p = ids.map(i => [W[i].x, W[i].y, teren.baza(W[i].x, W[i].y) + (W[i].z || 0)]);
    const kier = [kierunek(ids[0], 1), kierunek(ids[ids.length - 1], -1)];
    out.push({ klucz: klasa + p.map(q => q.map(v => v.toFixed(1)).join(',')).join('|') + '|' + kier.map(k => (k ? k.map(v => v.toFixed(3)).join(',') : '')).join('|'), klasa, p, kier, ...wymiaryTunelu(klasa) });
  }
  return out;
}

/**
 * Podpis gruntu, na którym powstał obraz tunelu. Kształt tunelu może zostać ten sam, a droga albo budowla obok wyrównać ziemię:
 * bez nowego obrazu jezdnia i mury zostałyby na dawnej wysokości. `teren` jak w `obrazTunelu`.
 */
export function podpisGruntu({ p, pol, kier }, teren) {
  const probki = probkiOsi(p, 4 * TUNEL.krok, kier, pol), poprzek = [-pol - TUNEL.grubosc, -pol, 0, pol, pol + TUNEL.grubosc], out = [];
  probki.forEach((q, i) => {
    const koniec = !i || i === probki.length - 1;
    for (const t of poprzek) {
      const [x, y] = wBok(q, t);
      out.push(Math.round(teren.punkt(x, y).z * 100));
      if (koniec && teren.jezdnia) out.push(Math.round(teren.jezdnia(x, y) * 200));
    }
  });
  return out.join(',');
}

/** Dlaczego tunelu nie wolno zbudować: [{ x, y, opis }], pusta lista — wolno. Po jednym opisie na rodzaj przeszkody. */
export function problemyTunelu(przekroj, teren) {
  const { probki, odcinki, pol } = przekroj, out = [], byly = new Set();
  const dodaj = (powod, q, opis) => { if (!byly.has(powod)) { byly.add(powod); out.push({ x: q.x, y: q.y, opis }); } };
  for (const o of odcinki) for (let i = o.od; i <= o.do; i++) {
    const q = probki[i];
    for (const t of [-pol, 0, pol]) {
      const [x, y] = wBok(q, t), { z, woda } = teren.punkt(x, y);
      // Głębokości dna tu nie znamy, więc zapas liczy się od lustra.
      if (o.rodzaj === 'tunel') { if (woda < 0 && z - q.z - TUNEL.skrajnia < TUNEL.podWoda) dodaj('dno', q, `za płytko pod wodą: zejdź jeszcze ${m0(Math.max(1, TUNEL.podWoda + TUNEL.skrajnia - (z - q.z)))} m niżej`); }
      else if (woda < TUNEL.odWody && z - q.z > TUNEL.odKiedyMur) dodaj('woda', q, 'wjazd do tunelu jest za blisko wody');
    }
    if (o.rodzaj === 'wykop' && q.max - q.z > TUNEL.mur) dodaj('mur', q, `wykop ma ${m0(q.max - q.z)} m głębokości, najwięcej ${TUNEL.mur} m: zacznij tunel bliżej zbocza`);
  }
  return out;
}

/**
 * Bryły gruntu pod tą częścią drogi tunelu, która jeszcze leży na ziemi, w kształcie `brylyZabudowy`: grunt wyrównuje się do
 * jezdni, a rośliny znikają. Wykop i tunel ich nie mają, bo tam grunt zostaje naturalny. Wyjątkiem jest przysypane zagłębienie. `os` — początek i wektor osi, z których
 * kratka wysokości liczy wagę na styku ze zwykłą drogą.
 */
export function brylyTunelu({ klucz, pol }, { probki, odcinki, przysyp = [] }) {
  const out = [];
  const bryla = (A, b, nad) => {
    const dx = b.x - A.x, dy = b.y - A.y, l2 = dx * dx + dy * dy || 1e-9, rzut = (x, y) => Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / l2));
    out.push({ klucz: `t${klucz}|${out.length}`, most: false, os: [A.x, A.y, dx, dy], x0: Math.min(A.x, b.x) - pol, y0: Math.min(A.y, b.y) - pol, x1: Math.max(A.x, b.x) + pol, y1: Math.max(A.y, b.y) + pol,
      odl(x, y) { const t = rzut(x, y); return Math.sqrt((A.x + dx * t - x) ** 2 + (A.y + dy * t - y) ** 2) - pol; },
      wys: (x, y) => A.z + (b.z - A.z) * rzut(x, y) + nad });
  };
  for (const [od, dokad] of przysyp) for (let i = Math.max(0, od - 2), k = i + 1, koniec = Math.min(probki.length - 1, dokad + 2); k <= koniec; k++) {
    if (!probki[k].szerzej && k < koniec) continue;
    bryla(probki[i], probki[k], PRZESWIT + 0.4);
    i = k;
  }
  for (const o of odcinki) {
    if (o.rodzaj !== 'grunt') continue;
    let a = probki[o.od];
    for (let i = o.od + 1; i <= o.do; i++) {
      const b = probki[i], A = a;
      if (!b.szerzej && i < o.do) continue;
      bryla(A, b, 0);
      a = b;
    }
  }
  return out;
}

/**
 * Otwory w gruncie nad wykopami: prostokąty osi { ax, ay, bx, by, r } i koła na załamaniach (a = b). Kończą się na licu portalu.
 * `rodzaj` 'tunel' daje te same kształty dla części pod ziemią. Dojazd bez murów (grunt najwyżej `odKiedyMur` nad jezdnią) też ma
 * otwór, ale węższy od nawierzchni: bez niego trawa wystaje przez jezdnię, a szerszy odsłoniłby pustkę obok chodnika.
 */
export function otworyTunelu({ probki, odcinki, pol }, rodzaj = 'wykop') {
  // Szew w węźle ma pod sobą ziemię: przez włosową szparę między siatkami drogi i tunelu byłoby widać pustkę.
  const odWezla = i => { const q = probki[i], k = i === 0 ? 0.6 : i === probki.length - 1 ? -0.6 : 0; return { x: q.x + q.ux * k, y: q.y + q.uy * k, szerzej: q.szerzej }; };
  const out = [];
  for (const o of odcinki) {
    const dojazd = o.rodzaj === 'grunt' && rodzaj === 'wykop', r = dojazd ? pol - 0.4 : pol + TUNEL.grubosc / 2;
    if (o.rodzaj !== rodzaj && !dojazd) continue;
    let a = odWezla(o.od);
    for (let i = o.od + 1; i <= o.do; i++) {
      const b = odWezla(i), zalamanie = b.szerzej && i < o.do;
      if (!zalamanie && i < o.do) continue;
      out.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, r });
      if (zalamanie) out.push({ ax: b.x, ay: b.y, bx: b.x, by: b.y, r });
      a = b;
    }
  }
  return out;
}

/** Odległość od otworów [m], ujemna w środku. */
export function odlOtworow(otwory, x, y) {
  let d = Infinity;
  for (const { ax, ay, bx, by, r } of otwory) {
    const dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy);
    let q;
    if (L < 1e-6) q = Math.sqrt((x - ax) ** 2 + (y - ay) ** 2) - r;
    else {
      const u = Math.abs(((x - ax) * dx + (y - ay) * dy) / L - L / 2) - L / 2, v = Math.abs((x - ax) * -dy + (y - ay) * dx) / L - r;
      q = Math.sqrt(Math.max(u, 0) ** 2 + Math.max(v, 0) ** 2) + Math.min(0, Math.max(u, v));
    }
    if (q < d) d = q;
  }
  return d;
}

/**
 * Otwory dla karty: rzadka kratka. `indeks` (n × n oczek po `bok` m) mówi, który kafelek atlasu opisuje oczko (0 — żaden),
 * a kafelek ma odległość od otworu co `krok` m z brzegiem na odczyt dwuliniowy.
 * `pod` ma w tych samych miejscach odległość od tunelu pod ziemią. Gęsta kratka na całe miasto miałaby 38 mln pól.
 */
export class KratkaOtworow {
  constructor({ n = 192, bok = 64, krok = 2, rzad = 15 } = {}) {
    Object.assign(this, { n, bok, krok, rzad, kafel: bok / krok + 2, x0: -n * bok / 2, daleko: 60, brakuje: 0 });
    this.szer = this.rzad * this.kafel;
    this.indeks = new Uint8Array(n * n);
    this.atlas = new Float32Array(this.szer * this.szer).fill(this.daleko);
    this.pod = new Float32Array(this.szer * this.szer).fill(this.daleko);
    this.ile = 0;
  }
  /** Liczy kafelki od nowa. Wykopów jest kilka, więc to ułamek milisekundy na kafelek. */
  ustaw(otwory, tunele = []) {
    const { n, bok, krok, rzad, kafel, x0, szer, indeks, atlas, pod, daleko } = this, ZAPAS = 14;
    indeks.fill(0);
    this.ile = this.brakuje = 0;
    const oczka = new Map(), otwarte = new Set(otwory);
    for (const o of [...otwory, ...tunele]) {
      const od = v => Math.max(0, Math.floor((v - o.r - ZAPAS - x0) / bok)), dokad = v => Math.min(n - 1, Math.floor((v + o.r + ZAPAS - x0) / bok));
      for (let j = od(Math.min(o.ay, o.by)); j <= dokad(Math.max(o.ay, o.by)); j++) for (let i = od(Math.min(o.ax, o.bx)); i <= dokad(Math.max(o.ax, o.bx)); i++) {
        const k = j * n + i;
        if (!oczka.has(k)) oczka.set(k, []);
        oczka.get(k).push(o);
      }
    }
    for (const [k, lista] of oczka) {
      const i = k % n, j = (k - i) / n, X = x0 + i * bok, Y = x0 + j * bok;
      // Oczko, którego otwór tylko dotyka ramką, nie zajmuje kafelka.
      if (odlOtworow(lista, X + bok / 2, Y + bok / 2) > bok * 0.7072 + ZAPAS) continue;
      if (this.ile >= rzad * rzad) { this.brakuje++; continue; }
      const nr = this.ile++, kx = (nr % rzad) * kafel, ky = Math.floor(nr / rzad) * kafel;
      indeks[k] = nr + 1;
      const dziury = lista.filter(o => otwarte.has(o)), wGlebi = lista.filter(o => !otwarte.has(o));
      for (let b = 0; b < kafel; b++) for (let a = 0; a < kafel; a++) {
        const q = (ky + b) * szer + kx + a, x = X + (a - 0.5) * krok, y = Y + (b - 0.5) * krok;
        atlas[q] = Math.min(daleko, odlOtworow(dziury, x, y)); pod[q] = Math.min(daleko, odlOtworow(wGlebi, x, y));
      }
    }
    return this;
  }
  /** Odczyt jak na karcie. */
  w(x, y) {
    const { n, bok, krok, rzad, kafel, x0, szer, indeks, atlas, daleko } = this, u = (x - x0) / bok, v = (y - x0) / bok, i = Math.floor(u), j = Math.floor(v);
    const nr = i < 0 || j < 0 || i >= n || j >= n ? 0 : indeks[j * n + i];
    if (!nr) return daleko;
    const a = (u - i) * bok / krok + 0.5, b = (v - j) * bok / krok + 0.5, p = Math.floor(a), q = Math.floor(b), f = a - p, g = b - q;
    const w = (c, d) => atlas[(Math.floor((nr - 1) / rzad) * kafel + q + d) * szer + ((nr - 1) % rzad) * kafel + p + c];
    return (w(0, 0) * (1 - f) + w(1, 0) * f) * (1 - g) + (w(0, 1) * (1 - f) + w(1, 1) * f) * g;
  }
}

/** Powierzchnie wnętrza (`tun.z`): materiał `wnetrzeTunelu` rozpoznaje je po numerze. */
export const WNETRZE = Object.freeze({ jezdnia: 0, sciana: 1, strop: 2 });

/**
 * Siatki tunelu: `mury` — kawałki w układzie gruntu miasta (mury wykopu i portale w warstwie „estakady”, nawierzchnia przed
 * portalem w warstwie „grunt”), `wnetrze` — jedna
 * siatka { pozycje, normalne, tun: (s, t, rodzaj, odległość od najbliższego portalu), szer: (pol, we, początek pasa, szerokość pasa), indeksy }.
 * `teren.jezdnia(x, y)`, jeśli jest, podaje wysokość drogi w gruncie: na styku z nią znika próg paru centymetrów.
 * Mury sięgają prawdziwego gruntu, a ich tył schodzi pod niego, żeby na stoku nie było szpary.
 */
export function obrazTunelu(przekroj, teren, { K = 1000 } = {}) {
  const { probki, odcinki, portale, pol, we, pas: ruch } = przekroj, B = new Bufor(K), { grubosc: g, attyka, skrajnia } = TUNEL;
  const H = ([x, y]) => teren.punkt(x, y).z;
  // Nawierzchnia do lica portalu: jezdnia, krawężniki, chodniki i linie. Dalej prowadzi ją wnętrze tunelu.
  const latarnie = [...SWIATLA.ulica.slice(0, 3).map(v => v * SWIATLA.ulica[3]), 30];
  const kreska = 0.06, srodek = ruch[0] > 1 ? ruch[0] - 0.5 : 0, koniec = probki[probki.length - 1];
  const styka = q => !!teren.jezdnia && Math.abs(teren.jezdnia(q.x, q.y) - q.z) < 0.4;
  const styki = [probki[0], koniec].filter(styka);
  /**
   * Wysokość jezdni w odległości `t` od osi próbki. Różnica do drogi jest mierzona w samym węźle i zanika wzdłuż tunelu. Za węzłem
   * drogi w gruncie już nie ma, więc jej wysokość prowadziłaby jezdnię za terenem i odsłoniła otwór.
   */
  const jezdnia = (q, t) => {
    let z = q.z;
    for (const w of styki) {
      const d = Math.abs(q.s - w.s) / TUNEL.styk;
      if (d < 1) z += (teren.jezdnia(...wBok(w, t)) - w.z) * (1 - d * d * (3 - 2 * d));
    }
    return z;
  };
  for (const o of odcinki) {
    if (o.rodzaj === 'tunel') continue;
    for (let i = o.od; i < o.do; i++) {
      const a = probki[i], b = probki[i + 1];
      const pas = (t0, t1, h, rodzaj) => {
        B.pedzel(rodzaj, latarnie, we + 1);
        const n = [[a, t0], [b, t0], [b, t1], [a, t1]].map(([q, t]) => { const [x, y] = wBok(q, t); return B.v(x, y, jezdnia(q, t) + h, 0, 0, 1, q.s, t); });
        B.q(...n);
      };
      B.zacznij('grunt', a.x, a.y);
      pas(-we, we, WYS.jezdnia, RODZ.jezdnia);
      // Szersze klasy mają pas środkowy. W wykopie jest betonowy, bo pod ziemią nic na nim nie urośnie.
      if (srodek) pas(-srodek, srodek, WYS.chodnik, RODZ.beton);
      else { pas(-0.12 - kreska, -0.12 + kreska, WYS.farba, RODZ.farba); pas(0.12 - kreska, 0.12 + kreska, WYS.farba, RODZ.farba); }
      for (const k of [-1, 1]) {
        if (srodek) { B.pedzel(RODZ.kraweznik); B.sciana(...wBok(a, k * srodek), ...wBok(b, k * srodek), a.z, a.z + WYS.chodnik, b.z, b.z + WYS.chodnik, k, a.s, b.s); }
        for (let n = 1; n < ruch[2]; n++) { const t = k * (ruch[0] + ruch[1] * n); pas(t - kreska, t + kreska, WYS.farba, RODZ.kreska); }
        const skraj = we + 0.3, kr = [a, b].map(q => { const [x, y] = wBok(q, k * we); return [x, y, jezdnia(q, k * we)]; });
        pas(Math.min(k * skraj, k * pol), Math.max(k * skraj, k * pol), WYS.chodnik, RODZ.chodnik);
        pas(Math.min(k * we, k * skraj), Math.max(k * we, k * skraj), WYS.chodnik, RODZ.kraweznik);
        B.pedzel(RODZ.kraweznik);
        B.sciana(kr[0][0], kr[0][1], kr[1][0], kr[1][1], kr[0][2], kr[0][2] + WYS.chodnik, kr[1][2], kr[1][2] + WYS.chodnik, -k, a.s, b.s);
      }
    }
  }
  // Zakładka pod końcem drogi: siatki drogi i tunelu mają inne wierzchołki na wspólnym cięciu i na szwie prześwitywała włosowa linia.
  for (const w of styki) {
    const k = w === koniec ? 0.4 : -0.4, dalej = { ...w, x: w.x + w.ux * k, y: w.y + w.uy * k }, [a, b] = k < 0 ? [dalej, w] : [w, dalej];
    B.zacznij('grunt', w.x, w.y);
    for (const [t0, t1, h, rodzaj] of [[-we, we, WYS.jezdnia, RODZ.jezdnia], [-pol, -we, WYS.chodnik, RODZ.chodnik], [we, pol, WYS.chodnik, RODZ.chodnik]]) {
      B.pedzel(rodzaj, latarnie, we + 1);
      B.q(...[[a, t0], [b, t0], [b, t1], [a, t1]].map(([q, t]) => B.v(...wBok(q, t), jezdnia(w, t) + h - 0.015, 0, 0, 1, w.s, t)));
    }
  }
  for (const o of odcinki) {
    if (o.rodzaj !== 'wykop') continue;
    for (const strona of [-1, 1]) for (let i = o.od; i < o.do; i++) {
      const a = probki[i], b = probki[i + 1], a0 = wBok(a, strona * pol), b0 = wBok(b, strona * pol), a1 = wBok(a, strona * (pol + g)), b1 = wBok(b, strona * (pol + g));
      const ga = Math.max(H(a1), H(a0)), gb = Math.max(H(b1), H(b0)), ha = Math.max(a.z, ga) + attyka, hb = Math.max(b.z, gb) + attyka;
      B.zacznij('estakady', a.x, a.y).pedzel(RODZ.beton);
      B.sciana(...a0, ...b0, a.z - 0.4, ha, b.z - 0.4, hb, -strona, a.s, b.s);
      B.sciana(...a1, ...b1, Math.min(ga, a.z) - 2, ha, Math.min(gb, b.z) - 2, hb, strona, a.s, b.s);
      const n = [[a0, ha], [b0, hb], [b1, hb], [a1, ha]].map(([q, z]) => B.v(q[0], q[1], z, 0, 0, 1));
      B.q(...n);
      // Żebra muru co 12 m: bez nich długi mur jest gładką płaszczyzną bez skali.
      if (Math.floor(b.s / 12) > Math.floor(a.s / 12) && hb - attyka - b.z > 1.2) { const [x, y] = wBok(b, strona * (pol - 0.12)); B.pudlo(x, y, b.z - 0.4, hb - 0.25, b.ux, b.uy, 0.4, 0.2); }
    }
  }
  for (const { i, wGlab } of portale) {
    const q = probki[i], n = 8, szer = pol + g, dol = q.z + skrajnia, ux = q.ux * wGlab, uy = q.uy * wGlab;
    const slup = k => { const t = -szer + 2 * szer * k / n, [x, y] = wBok(q, t); return { x, y, h: Math.max(H([x, y]), H([x + ux * 1.4, y + uy * 1.4]), dol + 0.8) + attyka }; };
    const przed = 0.35, za = 0.9;
    for (let k = 0; k < n; k++) {
      const a = slup(k), b = slup(k + 1), P = (s, d) => [s.x + ux * d, s.y + uy * d];
      B.zacznij('estakady', q.x, q.y).pedzel(RODZ.beton);
      // Lico patrzy na wykop, tył na zbocze, spód jest nadprożem.
      const lico = wGlab > 0 ? 1 : -1;
      B.sciana(...P(a, -przed), ...P(b, -przed), dol, a.h, dol, b.h, lico, k, k + 1);
      B.sciana(...P(a, za), ...P(b, za), dol, a.h, dol, b.h, -lico, k, k + 1);
      B.q(B.v(...P(a, -przed), a.h, 0, 0, 1), B.v(...P(b, -przed), b.h, 0, 0, 1), B.v(...P(b, za), b.h, 0, 0, 1), B.v(...P(a, za), a.h, 0, 0, 1));
      B.q(B.v(...P(a, -przed), dol, 0, 0, -1), B.v(...P(b, -przed), dol, 0, 0, -1), B.v(...P(b, za), dol, 0, 0, -1), B.v(...P(a, za), dol, 0, 0, -1));
    }
    // Pilastry przy wlocie i pas światła nad nim: z daleka widać, gdzie jest wjazd, także nocą.
    for (const s of [-1, 1]) { const [x, y] = wBok(q, s * (pol + g * 0.5)); B.pudlo(x - ux * przed, y - uy * przed, q.z - 0.4, dol + 1.3, ux, uy, 0.5, 0.75); }
    B.pedzel(RODZ.swiatlo, [0.72, 0.88, 1, 2.6]);
    const l = wBok(q, -pol * 0.92), r = wBok(q, pol * 0.92), d = przed + 0.06;
    B.sciana(l[0] - ux * d, l[1] - uy * d, r[0] - ux * d, r[1] - uy * d, dol + 0.35, dol + 0.7, dol + 0.35, dol + 0.7, wGlab > 0 ? 1 : -1, 0, 2 * pol);
  }

  const w = { pozycje: [], normalne: [], tun: [], szer: [], indeksy: [] };
  const sPortali = portale.map(q => probki[q.i].s);
  const punkt = (q, t, z, n, rodzaj) => {
    const [x, y] = wBok(q, t);
    w.pozycje.push(x, y, q.z + z); w.normalne.push(...n);
    w.tun.push(q.s, rodzaj === WNETRZE.sciana ? z : t, rodzaj, sPortali.reduce((m, s) => Math.min(m, Math.abs(s - q.s)), 1e4));
    w.szer.push(pol, we, ruch[0], ruch[1]);
    return w.pozycje.length / 3 - 1;
  };
  for (const o of odcinki) {
    if (o.rodzaj !== 'tunel') continue;
    for (let i = o.od; i < o.do; i++) {
      const a = probki[i], b = probki[i + 1], q = (A, B2, C, D) => w.indeksy.push(A, B2, C, A, C, D);
      const pas = (t0, z0, t1, z1, na, nb, r) => q(punkt(a, t0, z0, na, r), punkt(b, t0, z0, nb, r), punkt(b, t1, z1, nb, r), punkt(a, t1, z1, na, r));
      const gora = [0, 0, 1], dol = [0, 0, -1];
      pas(-pol, 0.03, pol, 0.03, gora, gora, WNETRZE.jezdnia);
      pas(pol, skrajnia, -pol, skrajnia, dol, dol, WNETRZE.strop);
      pas(pol, 0, pol, skrajnia, [a.uy, -a.ux, 0], [b.uy, -b.ux, 0], WNETRZE.sciana);
      pas(-pol, skrajnia, -pol, 0, [-a.uy, a.ux, 0], [-b.uy, b.ux, 0], WNETRZE.sciana);
    }
  }
  const wierzcholki = w.pozycje.length / 3;
  return {
    mury: B.wynik(),
    wnetrze: wierzcholki ? { pozycje: Float32Array.from(w.pozycje), normalne: Float32Array.from(w.normalne), tun: Float32Array.from(w.tun), szer: Float32Array.from(w.szer),
      indeksy: wierzcholki > 65535 ? Uint32Array.from(w.indeksy) : Uint16Array.from(w.indeksy) } : null
  };
}
