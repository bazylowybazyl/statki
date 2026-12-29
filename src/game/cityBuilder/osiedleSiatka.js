// City builder — OSIEDLA, SIATKA DRÓG: z sieci osiedla (`drogiOsiedli.js`) robi grunt 3D, w tych samych kawałkach i rodzajach powierzchni co ulice
// miasta. Czysty JS, bez three, DOM i Math.random.
//
// CO POWSTAJE. Jezdnia ze ściekiem przy krawężniku i kreskami na osi, krawężniki, chodniki z płyt po obu stronach, naroża po łuku, place manewrowe,
// podjazdy do garaży przez obniżony chodnik, dojścia do drzwi, przejścia dla pieszych, wjazd przez chodnik ulicy z rampą na jezdnię, latarnie,
// ławki i reszta mebli ulicy (`MEBLE`): wiaty, donice, stojaki, szafki, hydranty, sygnalizatory.
//
// WYSOKOŚCI. Osiedle leży na poziomie ulicy miasta: ludzie stąpają wszędzie 15 cm nad gruntem, a auta jadą 2 cm nad nim, więc wyższa jezdnia i chodnik
// zakrywały im nogi i koła. Chodnik wystaje 1–3 cm nad plac albo trawnik obok, dlatego podjazdy i dojścia nie leżą na nim jak luźne płyty. Pod drogą
// i chodnikiem płyta strefy ma wycięcie (`dziury`), bo z daleka takie odstępy migoczą.
//
// JAK. Droga to pas przekrojów wzdłuż osi (`odcinek`), a miejsce, w którym drogi się spotykają, to łata: jezdnia jak wachlarz i naroża chodników
// między sąsiednimi ramionami (`lata`). Pas i łata biorą ten sam ostatni przekrój, więc między nimi nie ma szpar.
import { Bufor } from '../cityPlan/grunt/bufor.js';
import { R, SWIATLA, PRZEKROJE, krawedzJezdni, krawedzPasa, swiatloDrogi } from '../cityPlan/grunt/przekroje.js';
import { Linia, Zajete, h01, naScianie, r2, rzutBudynku, prostokat4 } from './osiedleGeometria.js';
import { CHODNIK_PLACU, WYPELNIENIA_OSIEDLA, WYS_WYPELNIEN, dojsciaBudynkow } from './osiedleGrunt.js';
import { drogiOsiedla, siecOsiedla } from './drogiOsiedli.js';
import { POSTOJ_CIEZAROWKI } from './wjazdyFabryk.js';

const sq = Math.sqrt, F = Object.freeze;
/** Wysokości [m]. Dla porównania: chodnik ulicy 0,15, jej jezdnia 0,02, trawnik osiedla 0,135, plac w handlu i biurach 0,17 (`WYS_WYPELNIEN`), chodnik przy samym domu 0,20 (`NAD_GRUNTEM`). `dol` — dół ścian bocznych. */
export const WYS_OSIEDLA = F({ jezdnia: 0.07, farba: 0.09, obnizony: 0.1, chodnik: 0.18, dojscie: 0.186, doDzialki: 0.183, dol: 0.06, plac: 0.16, naUlicy: 0.172, chodnikUlicy: 0.153, ulica: 0.035 });
const Z = WYS_OSIEDLA;
/** Wymiary [m]: ściek, wierzch krawężnika, promień naroża, rampa obniżenia chodnika, przejście, odstęp latarń, najdłuższy przekrój, ile płyta strefy wchodzi pod chodnik. */
export const DETAL = F({ sciek: 0.28, kraweznik: 0.16, naroze: 4.5, rampa: 0.9, przejscie: 2.4, latarnie: 27, krok: 30, kreska: 0.12, zjazd: 0.75, dziura: 0.5, podChodnik: 0.06, szpara: 0.9 });
const D = DETAL;
const KAWALEK = 1000;

const obr = (d) => [-d[1], d[0]];
const mod2pi = (a) => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };
const mieszaj = (a, b, t) => a + (b - a) * t;

const kreski = (o) => o.klasa === 'glowna' || o.klasa === 'wjazd';
/**
 * Odcinki, które przechodzą jeden w drugi bez skrzyżowania, jako jedna droga: { E: [{ nr, o: { a, b, szer, chodnik, klasa }, L, h, c, … }],
 * miejsce(odc, s) → { e, s } }. Pętla dzieli nieraz drogę kilka metrów od skrzyżowania i nie byłoby gdzie zmieścić narożników.
 */
function drogiCiagle(siec, staly) {
  const przy = new Map(), droga = siec.odcinki.map((o) => o.rodzaj === 'droga' && o.klasa !== 'podjazd'), E = [], gdzie = new Map();
  siec.odcinki.forEach((o, nr) => { if (droga[nr]) for (const v of [o.a, o.b]) { if (!przy.has(v)) przy.set(v, []); przy.get(v).push(nr); } });
  const dalej = (nr, v) => { const l = przy.get(v), p = siec.odcinki[nr]; if (l.length !== 2 || staly(v) || l[0] === l[1]) return -1; const i = l[0] === nr ? l[1] : l[0], q = siec.odcinki[i]; return q.szer === p.szer && q.chodnik === p.chodnik && kreski(q) === kreski(p) ? i : -1; };
  siec.odcinki.forEach((o, nr) => {
    if (!droga[nr] || gdzie.has(nr)) return;
    const ciag = [[nr, false]]; gdzie.set(nr, null);
    for (const przod of [true, false]) for (let i = nr, v = przod ? o.b : o.a; ;) {
      const j = dalej(i, v);
      if (j < 0 || gdzie.has(j)) break;
      gdzie.set(j, null); const q = siec.odcinki[j], odwr = przod ? q.a !== v : q.b !== v;
      if (przod) ciag.push([j, odwr]); else ciag.unshift([j, odwr]);
      i = j; v = q.a === v ? q.b : q.a;
    }
    const pkt = [], wez = ([i, odwr], koniec) => { const q = siec.odcinki[i]; return odwr === koniec ? q.a : q.b; };
    const e = { nr: E.length, o: { a: wez(ciag[0], false), b: wez(ciag[ciag.length - 1], true), szer: o.szer, chodnik: o.chodnik, klasa: o.klasa }, h: o.szer / 2, c: o.chodnik, tnij: [0, 0], ramka: [null, null], szer: [o.chodnik, o.chodnik], nizej: [[], []] };
    let s0 = 0;
    for (const [i, odwr] of ciag) { const q = odwr ? [...siec.odcinki[i].pkt].reverse() : siec.odcinki[i].pkt, dl = new Linia(q).L; pkt.push(...(pkt.length ? q.slice(1) : q)); gdzie.set(i, { e, s0, dl, odwr }); s0 += dl; }
    e.L = new Linia(pkt); E.push(e);
  });
  return { E, miejsce: (odc, s) => { const g = gdzie.get(odc); return g ? { e: g.e, s: g.s0 + (g.odwr ? g.dl - Math.min(g.dl, s) : Math.min(g.dl, s)) } : null; } };
}

/** Rzut mebla [m]: wzdłuż jego frontu i w głąb. */
const RZUT_MEBLA = Object.freeze({ wiata: [5, 1.75], stojak: [2.55, 0.81], szafka: [1.04, 0.44], donica_uliczna: [1.85, 0.8], sygnalizator: [0.56, 0.63], hydrant: [0.42, 0.42], tablica: [1.04, 0.34], latarnia: [0.4, 0.4], lawka: [2.05, 0.65], kosz: [0.62, 0.62], lampa_niska: [0.2, 0.2] });
/** Meble ulicy bez tych, które stoją w biegu schodów (`schodyDomow`): schody wynikają z wysokości domów, a tych rozstaw mebli nie zna. */
export function pozaSchodami(propy, schody) {
  if (!schody.length) return propy;
  const Z = new Zajete(16);
  for (const q of schody) Z.dodaj(q);
  return propy.filter((p) => { const r = RZUT_MEBLA[p.rodzina]; return !r || !Z.trafia(prostokat4(p.x, p.y, p.kat + Math.PI / 2, r[0], r[1]), 0.15); });
}
/**
 * Meble ulicy [m]: wiata (od jakiej długości drogi, wymiary, przód od środka), odstępy szafek, hydrantów, donic między ławkami, przy sklepach i z drzewem,
 * stojak przy co którymś wejściu. Zasady ustawiania są przy modelach (`tn-bo-ulica`), więc tutaj wszystko stoi przodem do jezdni i nie przed drzwiami.
 */
const MEBLE = Object.freeze({ wiata: Object.freeze({ droga: 150, dl: 4.95, gl: 1.7, przod: 0.88 }), szafka: 90, hydrant: 90, donica: Object.freeze({ dom: 46, sklep: 17, drzewo: 34 }), stojak: Object.freeze({ coKtore: 4 }) });

/**
 * Siatka dróg strefy. `siec` — z `drogiOsiedla` (wjazdy z krawędzią stanu) albo `siecOsiedla`, `klasaUlicy(wjazd)` — klasa ulicy przy wjeździe
 * (szerokość jej chodnika), `budynki` — rekordy zabudowy (ławki stoją tylko tam, gdzie za chodnikiem jest wolne miejsce).
 * Zwraca { kawalki, propy, dziury, liczby }: kawałki jak `gruntMiasta`, propy jak `wypelnieniaMiasta`, dziury — wypukłe wielokąty dróg z chodnikami do
 * wycięcia z płyty strefy (`osiedlePlyta.js`).
 */
export function siatkaDrog(siec, { typ = 'mieszkaniowa', klasaUlicy = () => 'ulica', budynki = [], ziarno = 0 } = {}) {
  const B = new Bufor(KAWALEK), propy = [], dziury = [], sw = typ === 'przemyslowa' ? SWIATLA.przemysl : SWIATLA.dojazd, barwa = [sw[0] * sw[3], sw[1] * sw[3], sw[2] * sw[3]];
  const wjazd = new Map(), plac = new Map(siec.place.map((p) => [p.wezel, p]));
  for (const w of siec.wjazdy) if (w.rodzaj === 'droga') wjazd.set(w.wezel, w);
  const { E, miejsce } = drogiCiagle(siec, (v) => plac.has(v) || wjazd.has(v));
  if (!E.length) return { kawalki: [], propy, dziury, liczby: { odcinki: 0 } };

  // ---------------------------------------------------------------------------------------------- ramiona węzłów
  const wezly = new Map(), stopien = new Map();
  for (const e of E) for (const v of [e.o.a, e.o.b]) stopien.set(v, (stopien.get(v) || 0) + 1);
  for (const e of E) for (const k of [0, 1]) {
    const v = k ? e.o.b : e.o.a, P = e.L.P, p = k ? P[P.length - 1] : P[0], q = e.L.punkt(k ? e.L.L - Math.min(4, e.L.L / 2) : Math.min(4, e.L.L / 2)), l = sq((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2) || 1;
    if (!wezly.has(v)) wezly.set(v, []);
    wezly.get(v).push({ e, k, d: [(q[0] - p[0]) / l, (q[1] - p[1]) / l], maks: Math.max(0.3, e.L.L * (e.o.a === e.o.b ? 0.3 : stopien.get(k ? e.o.a : e.o.b) === 1 && !plac.has(k ? e.o.a : e.o.b) ? 0.93 : 0.45)) });
  }
  // `maks` — najdalsze cofnięcie ramienia: połowa odcinka, a przy ślepym końcu i wjeździe prawie cały
  /** Przekrój ramienia `r` w odległości `s` od węzła: { p, n } — punkt osi i kierunek w lewo, patrząc od węzła. */
  const przekroj = (r, s) => { const t = r.k ? r.e.L.L - s : s, p = r.e.L.punkt(t), k = r.e.L.kier(Math.max(1e-3, Math.min(r.e.L.L - 1e-3, t))), z = r.k ? -1 : 1; return { p, n: [-k[1] * z, k[0] * z], d: [k[0] * z, k[1] * z] }; };

  const laty = [];
  for (const [v, ram] of wezly) {
    const N = siec.wezly[v];
    ram.sort((a, b) => Math.atan2(a.d[1], a.d[0]) - Math.atan2(b.d[1], b.d[0]));
    if (ram.length === 1) { const q = plac.get(v); laty.push({ v, N, ram, rodzaj: q ? 'plac' : wjazd.has(v) ? 'wjazd' : 'koniec', q }); continue; }
    if (ram.length === 2) {
      const [a, b] = ram, cos = -(a.d[0] * b.d[0] + a.d[1] * b.d[1]);
      if (cos > 0.8 && Math.abs(a.e.h - b.e.h) < 0.01) {
        // styk dwóch odcinków: wspólny przekrój po dwusiecznej, szerszy chodnik zwęża się przed nim do węższego
        const na = obr(a.d), nb = obr(b.d), m = [na[0] - nb[0], na[1] - nb[1]], l = sq(m[0] * m[0] + m[1] * m[1]) || 1, n = [m[0] / l, m[1] / l], sk = 1 / Math.max(0.5, n[0] * na[0] + n[1] * na[1]), c = Math.min(a.e.c, b.e.c);
        for (const [r, z] of [[a, 1], [b, -1]]) { r.e.ramka[r.k] = [n[0] * sk * z, n[1] * sk * z]; r.e.szer[r.k] = c; }
        continue;
      }
    }
    laty.push({ v, N, ram, rodzaj: 'lata' });
  }

  // ---------------------------------------------------------------------------------------------- cofnięcia i naroża
  /** Największy promień krawężnika, przy którym opaska domu stojącego w narożniku kończy się pod chodnikiem, a nie pod jezdnią. */
  const promien = (ca, cb) => { const a = Math.max(0.1, ca - WYPELNIENIA_OSIEDLA.fartuch), b = Math.max(0.1, cb - WYPELNIENIA_OSIEDLA.fartuch); return Math.min(D.naroze, a + b + sq(2 * a * b)); };
  /** Naroże między ramieniem `a` i następnym w lewo `b`: rodzaj, promień i środek łuku krawężnika; cofa oba ramiona, żeby się zmieściło. */
  function naroze(a, b, ile) {
    const da = a.dd, db = b.dd, na = a.nn, nb = b.nn, ox = b.o[0] - a.o[0], oy = b.o[1] - a.o[1], det = da[0] * -db[1] + db[0] * da[1], alfa = ile === 1 ? 2 * Math.PI : mod2pi(Math.atan2(db[1], db[0]) - Math.atan2(da[1], da[0]));
    // a.o + dₐ·u + nₐ·wa = b.o + d_b·v − n_b·wb
    const rozw = (wa, wb) => { if (Math.abs(det) < 1e-6) return null; const rx = ox - nb[0] * wb - na[0] * wa, ry = oy - nb[1] * wb - na[1] * wa; return [(rx * -db[1] + db[0] * ry) / det, (da[0] * ry - da[1] * rx) / det]; };
    const K = { a, b, alfa, na, nb, da, oa: a.o, rozw, typ: alfa < Math.PI - 0.2 ? 'luk' : alfa > Math.PI + 0.2 ? 'wypukle' : 'proste' };
    if (K.typ !== 'luk') return K;
    for (const r of [promien(a.e.c, b.e.c), 1.8, 0.8, 0.25]) {
      const uv = rozw(a.e.h + r, b.e.h + r);
      if (!uv || uv[0] < 0 || uv[1] < 0 || uv[0] >= a.maks || uv[1] >= b.maks) continue;
      K.r = r; K.C = [a.o[0] + na[0] * (a.e.h + r) + da[0] * uv[0], a.o[1] + na[1] * (a.e.h + r) + da[1] * uv[0]];
      a.s = Math.max(a.s, uv[0] + 0.15); b.s = Math.max(b.s, uv[1] + 0.15);
      // narożnik chodnika też musi leżeć przed końcem ramienia
      const uo = rozw(a.e.h + a.e.c, b.e.h + b.e.c);
      if (uo && uo[0] < a.maks && uo[1] < b.maks) { a.s = Math.max(a.s, uo[0] + 0.15); b.s = Math.max(b.s, uo[1] + 0.15); }
      return K;
    }
    K.typ = 'proste';
    return K;
  }
  for (const J of laty) {
    if (J.rodzaj === 'wjazd' || J.rodzaj === 'koniec') continue;
    const n = J.ram.length;
    J.naroza = [];
    if (J.rodzaj === 'plac') {
      // koło placu: oś drogi wchodzi w nie nieraz z boku, więc każda krawędź ma własne wyokrąglenie (promień `ro`, środek `F` w układzie ramienia)
      const r = J.ram[0], q = J.q, dx = q.x - J.N[0], dy = q.y - J.N[1], na = obr(r.d);
      J.u0 = dx * r.d[0] + dy * r.d[1]; J.t0 = dx * na[0] + dy * na[1];
      for (const ro of [2.6, 1.4, 0.5, 0.05]) {
        J.ro = ro; J.F = [1, -1].map((s) => { const tF = s * (r.e.h + ro); return [J.u0 + sq(Math.max(0, (q.r + ro) ** 2 - (tF - J.t0) ** 2)), tF]; });
        r.s = Math.max(J.F[0][0], J.F[1][0]) + 0.2;
        if (r.s < r.maks * 1.8) break;
      }
      r.s = Math.min(r.s, r.maks * 2);
      r.e.tnij[r.k] = r.s;
      continue;
    }
    // Naroże liczy się z prostych stycznych do ramion w miejscu, w którym kończy się łata (`r.o` — ich wspólny początek długości): droga nieraz
    // skręca tuż za węzłem. Cofnięcie ramienia zmienia styczną, więc liczenie powtarza się trzy razy.
    for (const r of J.ram) { r.s = 0.3; r.dd = r.d; r.nn = obr(r.d); r.o = J.N; }
    for (let raz = 0; raz < 3; raz++) {
      if (raz) for (const r of J.ram) { r.s = Math.min(r.s, r.maks); const X = przekroj(r, r.s); r.dd = X.d; r.nn = X.n; r.o = [X.p[0] - X.d[0] * r.s, X.p[1] - X.d[1] * r.s]; }
      J.naroza = J.ram.map((a, i) => naroze(a, J.ram[(i + 1) % n], n));
    }
    for (const r of J.ram) { r.s = Math.min(r.s, r.maks); r.e.tnij[r.k] = r.s; }
  }

  // ---------------------------------------------------------------------------------------------- obniżenia chodnika
  const dojscia = dojsciaBudynkow(siec), podjazdy = [], postoje = [], sciezki = [], przyPlacu = [], place = new Map(laty.filter((J) => J.rodzaj === 'plac').map((J) => [J.v, J]));
  for (const d of dojscia) {
    const m = siec.budynki[d.id][d.co], g = miejsce(m.odc, m.s);
    if (!g) { if (d.co === 'auto') podjazdy.push({ ulica: true, w: siec.wjazdy.find((w) => w.wezel === siec.odcinki[m.odc].a), A: d.A, B: d.B, szer: d.szerU }); continue; }
    const { e, s } = g, p = e.L.punkt(s), k = e.L.kier(s), bok = (m.x - p[0]) * -k[1] + (m.y - p[1]) * k[0] > 0 ? 0 : 1, pol = d.szerU / 2 + 0.2;
    const J = s < e.tnij[0] ? place.get(e.o.a) : e.L.L - s < e.tnij[1] ? place.get(e.o.b) : null;
    if (J) { przyPlacu.push({ J, e, bok, s, k, x: m.x, y: m.y, szer: d.szer, auto: d.co === 'auto' }); continue; }
    if (d.co === 'auto') { podjazdy.push({ e, bok, s, x: m.x, y: m.y, szer: d.szer, szerU: d.szerU }); e.nizej[bok].push([s - pol, s + pol]); if (m.glab < POSTOJ_CIEZAROWKI.plac) postoje.push({ e, bok, s }); } else sciezki.push({ e, bok, s, x: m.x, y: m.y, szer: d.szer });
  }
  // przejścia: na skrzyżowaniu z drogą główną albo wjazdem, na każdym ramieniu tej klasy
  const zebry = [];
  for (const J of laty) if (J.rodzaj === 'lata' && J.ram.length > 2 && J.ram.some((r) => r.e.o.klasa === 'glowna')) for (const r of J.ram) {
    if (r.e.o.klasa !== 'glowna' && r.e.o.klasa !== 'wjazd') continue;
    const s0 = r.s + 0.9, s1 = s0 + D.przejscie;
    if (s1 + 4 > r.e.L.L - r.e.tnij[1 - r.k]) continue;
    const t = r.k ? [r.e.L.L - s1, r.e.L.L - s0] : [s0, s1];
    zebry.push({ e: r.e, t }); r.e.nizej[0].push(t); r.e.nizej[1].push(t);
  }
  /** Wysokość krawężnika odcinka `e` po stronie `bok` w miejscu `s`. Przy wjeździe i pasach jest niższy, a chodnik wspina się od niego w poprzek do zwykłej wysokości. */
  const wysKraweznika = (e, bok, s) => {
    let z = Z.chodnik;
    for (const [a, b] of e.nizej[bok]) { const poza = Math.max(0, a - s, s - b) / D.rampa; if (poza < 1) z = Math.min(z, mieszaj(Z.obnizony, Z.chodnik, poza)); }
    return z;
  };
  const wysJezdni = (e, s) => { let z = Z.jezdnia; for (const k of [0, 1]) if (wjazd.has(k ? e.o.b : e.o.a)) { const t = (k ? e.L.L - s : s) / 2.6; if (t < 1) z = Math.min(z, mieszaj(Z.naUlicy, Z.jezdnia, Math.max(0, t))); } return z; };

  // ---------------------------------------------------------------------------------------------- odcinki
  /**
   * Taśma wzdłuż przekrojów `X`: `f(q)` stawia wierzchołki przekroju i zwraca ich numery. Sąsiednie przekroje dzielą je, dopóki leżą w tym samym
   * kawałku miasta, więc wierzchołków jest o połowę mniej niż przy osobnych czworokątach. `pusto(a, b)` — tu nic nie rysuj.
   */
  const tasma = (X, rodzaj, noc, p, f, pusto = null) => {
    let kaw = null, pop = null;
    for (let i = 1; i < X.length; i++) {
      const a = X[i - 1], b = X[i];
      B.zacznij('grunt', (a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2).pedzel(rodzaj, noc, p);
      if (B.k !== kaw) { kaw = B.k; pop = f(a); }
      const ten = f(b);
      if (!pusto || !pusto(a, b)) for (let j = 1; j < ten.length; j++) B.q(pop[j - 1], ten[j - 1], ten[j], pop[j]);
      pop = ten;
    }
  };
  /** Czworokąt między dwoma przekrojami: pędzel ustawiony wcześniej; `a`, `b` — [x, y, z, s, t]. */
  const pasek = (a0, a1, b1, b0) => { const i = [a0, a1, b1, b0].map((q) => B.v(q[0], q[1], q[2], 0, 0, 1, q[3], q[4])); B.q(i[0], i[1], i[2], i[3]); };
  const lampy = [];
  for (const e of E) {
    const { L, h, o } = e, sA = e.tnij[0], sB = L.L - e.tnij[1];
    if (sB - sA < 0.02) continue;
    // latarnie równo na odcinku; `f` przesuwa wzór tak, żeby jasna plama wypadła przy latarni
    const ile = Math.max(1, Math.round(L.L / D.latarnie)), aS = L.L / ile, f = -aS / 2, noc = [...barwa, aS], pL = h + 0.5;
    const C = [sA, sB];
    for (let i = 1; i < L.P.length - 1; i++) C.push(L.cum[i]);
    for (const l of e.nizej) for (const [a, b] of l) C.push(a - D.rampa, a, b, b + D.rampa);
    for (const k of [0, 1]) if (wjazd.has(k ? o.b : o.a)) C.push(k ? L.L - 2.6 : 2.6);
    const S = C.filter((s) => s >= sA - 1e-6 && s <= sB + 1e-6).sort((a, b) => a - b).filter((s, i, T) => i === 0 || s - T[i - 1] > 0.02), G = [];
    for (let i = 0; i < S.length; i++) { if (i) { const m = Math.ceil((S[i] - S[i - 1]) / D.krok); for (let q = 1; q < m; q++) G.push(mieszaj(S[i - 1], S[i], q / m)); } G.push(S[i]); }
    const X = G.map((s) => {
      const p = L.punkt(s), a = L.kier(Math.max(1e-3, s - 1e-3)), b = L.kier(Math.min(L.L - 1e-3, s + 1e-3));
      let m = [-(a[1] + b[1]), a[0] + b[0]]; const l = sq(m[0] * m[0] + m[1] * m[1]) || 1; m = [m[0] / l, m[1] / l]; const sk = 1 / Math.max(0.6, -m[0] * a[1] + m[1] * a[0]);
      let n = [m[0] * sk, m[1] * sk];
      if (s <= 1e-3 && e.ramka[0]) n = e.ramka[0]; else if (s >= L.L - 1e-3 && e.ramka[1]) n = [-e.ramka[1][0], -e.ramka[1][1]];
      const c = Math.min(e.c, mieszaj(e.szer[0], e.c, Math.min(1, s / 4)), mieszaj(e.szer[1], e.c, Math.min(1, (L.L - s) / 4)));
      return { s, p, n, c, zj: wysJezdni(e, s), zc: [wysKraweznika(e, 0, s), wysKraweznika(e, 1, s)] };
    });
    const w = (q, t, z) => B.v(q.p[0] + q.n[0] * t, q.p[1] + q.n[1] * t, z, 0, 0, 1, q.s + f, t), hj = h - D.sciek, hk = h + D.kraweznik;
    tasma(X, R.jezdnia, noc, pL, (q) => [w(q, -hj, q.zj), w(q, 0, q.zj), w(q, hj, q.zj)]);
    for (const bok of [0, 1]) {
      const zn = bok ? -1 : 1;
      /** Ściana pionowa `t` metrów od osi, od `z0` do `z1`, zwrócona w bok `kier` (+1 — od osi). */
      const mur = (q, t, z0, z1, kier) => { const x = q.p[0] + q.n[0] * zn * t, y = q.p[1] + q.n[1] * zn * t, nx = q.n[0] * zn * kier, ny = q.n[1] * zn * kier; return [B.v(x, y, z0, nx, ny, 0, q.s + f, z0), B.v(x, y, z1, nx, ny, 0, q.s + f, z1)]; };
      tasma(X, R.beton, noc, pL, (q) => [w(q, zn * hj, q.zj), w(q, zn * h, q.zj)]);
      tasma(X, R.kraweznik, noc, pL, (q) => mur(q, h, q.zj, q.zc[bok], -1), (a, b) => a.zc[bok] - a.zj < 0.004 && b.zc[bok] - b.zj < 0.004);
      tasma(X, R.kraweznik, noc, pL, (q) => [w(q, zn * h, q.zc[bok]), w(q, zn * hk, q.zc[bok])]);
      tasma(X, R.kraweznik, noc, pL, (q) => mur(q, h + q.c, Z.dol, Z.chodnik, 1));
      tasma(X, R.sciezka, noc, pL, (q) => [w(q, zn * hk, q.zc[bok]), w(q, zn * (h + q.c), Z.chodnik)]);
    }
    // pod drogą i chodnikiem nie ma płyty strefy: wycinek po załamaniach osi, a gdzie chodnik zmienia szerokość, po każdym przekroju
    { const rowny = X.every((q) => q.c > e.c - 1e-6), zal = X.filter((q, i) => !rowny || i === 0 || i === X.length - 1 || L.cum.includes(q.s)), r = (q, z) => { const u = z * (h + q.c - D.podChodnik); return [q.p[0] + q.n[0] * u, q.p[1] + q.n[1] * u]; }; for (let i = 1; i < zal.length; i++) dziury.push([r(zal[i - 1], -1), r(zal[i], -1), r(zal[i], 1), r(zal[i - 1], 1)]); }
    // kreski na osi: droga główna i wjazdy, z przerwą przy przejściach i skrzyżowaniach
    if (kreski(o) && sB - sA > 14) {
      const T = [[sA + 0.6, sB - 0.6]];
      for (const q of zebry) if (q.e === e) for (let i = T.length - 1; i >= 0; i--) { const [a, b] = T[i], [c, d] = [q.t[0] - 0.8, q.t[1] + 0.8]; if (d <= a || c >= b) continue; T.splice(i, 1, ...[[a, c], [d, b]].filter(([x, y]) => y - x > 3)); }
      B.pedzel(R.kreska, noc, pL);
      for (const [a, b] of T) wstega(L, a, b, 0, D.kreska / 2, f);
    }
    for (const q of zebry) if (q.e === e) { B.pedzel(R.zebra, noc, pL); wstega(L, q.t[0], q.t[1], 0, h - D.sciek - 0.1, f); }
    for (let i = 0; i < ile; i++) lampy.push({ e, s: aS * (i + 0.5), bok: (i + e.nr) % 2 });
  }
  /** Farba na jezdni: pas od `a` do `b` wzdłuż osi, `pol` metrów na każdą stronę od `t`. */
  function wstega(L, a, b, t, pol, f) {
    const n = Math.max(1, Math.ceil((b - a) / D.krok));
    for (let i = 0; i < n; i++) {
      const s0 = mieszaj(a, b, i / n), s1 = mieszaj(a, b, (i + 1) / n), q = [[s0, t - pol], [s1, t - pol], [s1, t + pol], [s0, t + pol]].map(([s, u]) => [...L.obok(s, u), Z.farba, s + f, u]);
      B.zacznij('grunt', q[0][0], q[0][1]); pasek(q[0], q[1], q[2], q[3]);
    }
  }

  // ---------------------------------------------------------------------------------------------- łaty
  /** Pas między dwiema łamanymi o różnej liczbie punktów (naroże chodnika): trójkąty po równej części długości. */
  const miedzy = (P, Q, z, uklad) => {
    const dl = (T) => { const c = [0]; for (let i = 1; i < T.length; i++) c.push(c[i - 1] + sq((T[i][0] - T[i - 1][0]) ** 2 + (T[i][1] - T[i - 1][1]) ** 2)); const l = c[c.length - 1] || 1; return c.map((v) => v / l); };
    const cp = dl(P), cq = dl(Q), v = (p) => { const [s, t] = uklad(p); return B.v(p[0], p[1], z, 0, 0, 1, s, t); }, ip = P.map(v), iq = Q.map(v);
    let i = 0, j = 0;
    while (i < P.length - 1 || j < Q.length - 1) if (j >= Q.length - 1 || (i < P.length - 1 && cp[i + 1] <= cq[j + 1])) { B.t(ip[i], ip[i + 1], iq[j]); i++; } else { B.t(ip[i], iq[j + 1], iq[j]); j++; }
  };
  const sciankaPo = (P, z0, z1, strona) => { for (let i = 1; i < P.length; i++) B.sciana(P[i - 1][0], P[i - 1][1], P[i][0], P[i][1], z0, z1, z0, z1, strona, 0, 1); };
  /** Naroże: krawężnik `K0`, jego wierzch, chodnik i krawędź zewnętrzna; `g(w)` daje łamaną `w` metrów od krawężnika (ujemne — na jezdni). */
  const obrzeze = (g, uklad, noc) => {
    B.pedzel(R.beton, noc); miedzy(g(-D.sciek), g(0), Z.jezdnia, uklad);
    B.pedzel(R.kraweznik, noc); sciankaPo(g(0), Z.jezdnia, Z.chodnik, 1); miedzy(g(0), g(D.kraweznik), Z.chodnik, uklad); sciankaPo(g(Infinity), Z.dol, Z.chodnik, -1);
    B.pedzel(R.sciezka, noc); miedzy(g(D.kraweznik), g(Infinity), Z.chodnik, uklad);
  };
  for (const J of laty) {
    const { N, ram } = J, noc = [...barwa, -12];
    B.zacznij('grunt', N[0], N[1]);
    if (J.rodzaj === 'plac') {
      const r = ram[0], { q, F: Fz, ro, u0, t0 } = J, na = obr(r.d), X = przekroj(r, r.s), uklad = (p) => [p[0] - q.x, p[1] - q.y], sw = (u, t) => [N[0] + r.d[0] * u + na[0] * t, N[1] + r.d[1] * u + na[1] * t];
      // od lewej krawędzi ramienia dookoła koła do prawej; chodnik zwęża się na wyokrągleniu do szerokości przy placu
      const g = (w) => {
        const wr = w === Infinity ? r.e.c : w, wp = w === Infinity ? CHODNIK_PLACU : w, t = r.e.h + wr, out = [[X.p[0] + X.n[0] * t, X.p[1] + X.n[1] * t]], luki = Fz.map(([uF, tF], i) => {
          // od krawędzi ramienia (kierunek w stronę osi) do środka koła
          const s = i ? -1 : 1, b0 = -s * Math.PI / 2, b1 = Math.atan2(t0 - tF, u0 - uF); let db = b1 - b0; if (s > 0) { while (db > 0) db -= 2 * Math.PI; } else while (db < 0) db += 2 * Math.PI;
          return Array.from({ length: 6 }, (_, k) => { const f = k / 5, R0 = Math.max(0.02, ro - mieszaj(wr, wp, f)), b = b0 + db * f; return sw(uF + R0 * Math.cos(b), tF + R0 * Math.sin(b)); });
        });
        const R0 = q.r + wp, a0 = Math.atan2(Fz[0][1] - t0, Fz[0][0] - u0), a1 = a0 + mod2pi(Math.atan2(Fz[1][1] - t0, Fz[1][0] - u0) - a0), n = 26;
        out.push(...luki[0]);
        for (let i = 1; i < n; i++) { const a = mieszaj(a0, a1, i / n); out.push(sw(u0 + R0 * Math.cos(a), t0 + R0 * Math.sin(a))); }
        out.push(...luki[1].reverse(), [X.p[0] - X.n[0] * t, X.p[1] - X.n[1] * t]);
        return out;
      };
      obrzeze(g, uklad, noc);
      J.kraweznik = g(0); J.zewnatrz = g(Infinity);
      { const R0 = q.r + CHODNIK_PLACU - D.podChodnik, t = r.e.h + 1.4; dziury.push(Array.from({ length: 24 }, (_, i) => [q.x + R0 * Math.cos((Math.PI * i) / 12), q.y + R0 * Math.sin((Math.PI * i) / 12)]), [sw(u0, t0 - t), sw(r.s, -t), sw(r.s, t), sw(u0, t0 + t)]); }
      B.pedzel(R.jezdnia, noc); B.wachlarz(q.x, q.y, Z.jezdnia, g(-D.sciek), true, [0, 0]);
      // kreskowany okrąg: którędy zawracać
      B.pedzel(R.farba, noc);
      for (let i = 0; i < 12; i++) { const a = (Math.PI * i) / 6, p = (R0, u) => { const x = q.x + R0 * Math.cos(a + u), y = q.y + R0 * Math.sin(a + u); return [x, y, Z.farba, x - q.x, y - q.y]; }; pasek(p(2.3, 0), p(2.3, 0.3), p(2.45, 0.3), p(2.45, 0)); }
      continue;
    }
    if (J.rodzaj === 'koniec' && typ === 'przemyslowa') {
      // droga wychodzi na plac manewrowy zakładu: zjazd na jego asfalt, chodniki kończą się czołem
      const r = ram[0], X = przekroj(r, 0), h = r.e.h, c = r.e.c, P = (u, t, z) => [X.p[0] - X.d[0] * u + X.n[0] * t, X.p[1] - X.d[1] * u + X.n[1] * t, z, u, t], dl = 1.6;
      B.pedzel(R.jezdnia, noc);
      for (const [t0, t1] of [[-h, 0], [0, h]]) pasek(P(0, t0, Z.jezdnia), P(dl, t0, Z.plac), P(dl, t1, Z.plac), P(0, t1, Z.jezdnia));
      B.pedzel(R.kraweznik, noc);
      for (const s of [1, -1]) { const A = P(0, s * h, 0), C = P(0, s * (h + c), 0); B.sciana(A[0], A[1], C[0], C[1], Z.dol, Z.chodnik, Z.dol, Z.chodnik, s); }
      continue;
    }
    if (J.rodzaj === 'koniec') {
      // ślepy koniec: krawężnik w poprzek i chodnik dookoła
      const r = ram[0], X = przekroj(r, 0), P = (u, t) => [X.p[0] - X.d[0] * u + X.n[0] * t, X.p[1] - X.d[1] * u + X.n[1] * t], h = r.e.h, uklad = (p) => [p[0] - N[0], p[1] - N[1]];
      const g = (w) => { const c = w === Infinity ? r.e.c : w; return [P(0, h + c), P(c, h + c), P(c, -h - c), P(0, -h - c)]; };
      B.pedzel(R.kraweznik, noc); sciankaPo(g(0), Z.jezdnia, Z.chodnik, 1); miedzy(g(0), g(D.kraweznik), Z.chodnik, uklad); sciankaPo(g(Infinity), Z.dol, Z.chodnik, -1);
      B.pedzel(R.sciezka, noc); miedzy(g(D.kraweznik), g(Infinity), Z.chodnik, uklad);
      { const u = r.e.c - D.podChodnik, t = h + u; dziury.push([P(0, -t), P(u, -t), P(u, t), P(0, t)]); }
      continue;
    }
    if (J.rodzaj === 'wjazd') { przezChodnik(wjazd.get(J.v), N, ram[0].d, ram[0].e.h, true); zejscie(N, ram[0].d, ram[0].e.h, ram[0].e.c, noc); continue; }
    const srodek = [], n = ram.length, kr = ram.map((r) => przekroj(r, r.s));
    J.naroza.forEach((K, i) => {
      const { a, b, na, nb, da: d0, oa, rozw } = K, Xa = kr[i], Xb = kr[(i + 1) % n], uklad = (p) => { const x = p[0] - oa[0], y = p[1] - oa[1]; return [x * d0[0] + y * d0[1], x * na[0] + y * na[1]]; };
      const g = (w) => {
        const wa = w === Infinity ? a.e.c : w, wb = w === Infinity ? b.e.c : w, ta = a.e.h + wa, tb = b.e.h + wb, A = [Xa.p[0] + Xa.n[0] * ta, Xa.p[1] + Xa.n[1] * ta], Bk = [Xb.p[0] - Xb.n[0] * tb, Xb.p[1] - Xb.n[1] * tb], out = [A];
        const rog = w === Infinity && K.typ === 'luk' ? rozw(ta, tb) : null;
        // zewnętrzny brzeg chodnika ma prosty narożnik: zaokrąglony wchodziłby pod róg domu
        if (rog && rog[0] <= a.s && rog[1] <= b.s) out.push([oa[0] + na[0] * ta + d0[0] * rog[0], oa[1] + na[1] * ta + d0[1] * rog[0]]);
        else if (K.typ === 'luk') {
          const a0 = Math.atan2(-na[1], -na[0]), da = -(Math.PI - K.alfa), m = Math.max(3, Math.ceil(Math.abs(da) / 0.22));
          if (K.r - Math.max(wa, wb) > 0.05) for (let j = 0; j <= m; j++) { const t = j / m, R0 = K.r - mieszaj(wa, wb, t), f = a0 + da * t; out.push([K.C[0] + R0 * Math.cos(f), K.C[1] + R0 * Math.sin(f)]); }
          else { const uv = rozw(ta, tb); if (uv) out.push([oa[0] + na[0] * ta + d0[0] * uv[0], oa[1] + na[1] * ta + d0[1] * uv[0]]); }
        } else if (K.typ === 'wypukle') {
          const a0 = Math.atan2(na[1], na[0]), da = K.alfa - Math.PI, m = Math.max(2, Math.ceil(da / 0.25));
          for (let j = 0; j <= m; j++) { const t = j / m, R0 = Math.max(0.02, mieszaj(ta, tb, t)), f = a0 + da * t; out.push([N[0] + R0 * Math.cos(f), N[1] + R0 * Math.sin(f)]); }
        }
        out.push(Bk);
        return out;
      };
      obrzeze(g, uklad, noc);
      srodek.push(...g(-D.sciek));
      // wycinek pod łatą: wachlarz od węzła po brzegu chodnika (między ramionami `a` i `b`). Gdzie narożnik chodnika się nie mieści, zostaje pół metra za krawężnikiem
      { const pod = D.podChodnik, ta = a.e.h + a.e.c, tb = b.e.h + b.e.c, rog = K.typ === 'luk' ? rozw(ta, tb) : null, naroznik = rog && rog[0] <= a.s && rog[1] <= b.s ? rozw(ta - pod, tb - pod) : null; let O = null;
        if (K.typ !== 'luk') O = g(Math.min(a.e.c, b.e.c) - pod);
        else if (naroznik) O = [[Xa.p[0] + Xa.n[0] * (ta - pod), Xa.p[1] + Xa.n[1] * (ta - pod)], [oa[0] + na[0] * (ta - pod) + d0[0] * naroznik[0], oa[1] + na[1] * (ta - pod) + d0[1] * naroznik[0]], [Xb.p[0] - Xb.n[0] * (tb - pod), Xb.p[1] - Xb.n[1] * (tb - pod)]];
        if (O) { const W = [Xa.p, ...O, Xb.p]; for (let j = 1; j < W.length; j++) dziury.push([[...N], W[j - 1], W[j]]); } else {
          const wa = a.e.h + D.dziura, wb = b.e.h + D.dziura, q = rozw(wa, wb), M = g(Math.min(D.dziura, K.r - 0.06));
          dziury.push([[...N], Xa.p, M[0], [N[0] + na[0] * wa, N[1] + na[1] * wa]], [[...N], [N[0] - nb[0] * wb, N[1] - nb[1] * wb], M[M.length - 1], Xb.p]);
          if (q) { const L = M.slice(1, -1), X = [oa[0] + na[0] * wa + d0[0] * q[0], oa[1] + na[1] * wa + d0[1] * q[0]]; for (let j = 1; j < 5; j++) dziury.push([X, L[Math.round(((j - 1) * (L.length - 1)) / 4)], L[Math.round((j * (L.length - 1)) / 4)]]); }
        } }
    });
    B.pedzel(R.jezdnia, noc);
    B.wachlarz(N[0], N[1], Z.jezdnia, srodek, true, [0, 0]);
    // ściek na końcach ramion łaty: między nim a pasem odcinka nie zostaje szpara
  }

  /** Chodniki osiedla schodzą na chodnik ulicy: rampa za granicą strefy (N), po obu stronach jezdni. */
  function zejscie(N, d, h, c, noc) {
    const n = obr(d), dl = 0.95, w = (u, t, z) => [N[0] - d[0] * u + n[0] * t, N[1] - d[1] * u + n[1] * t, z, -u, t];
    for (const s of [1, -1]) {
      const A = w(0, s * h, Z.chodnik), C = w(dl, s * h, Z.chodnikUlicy), E1 = w(0, s * (h + c), Z.chodnik), G = w(dl, s * (h + c), Z.chodnikUlicy);
      B.zacznij('grunt', N[0], N[1]).pedzel(R.sciezka, noc); pasek(A, C, G, E1);
      B.pedzel(R.kraweznik, noc); B.sciana(A[0], A[1], C[0], C[1], 0.14, A[2], 0.14, C[2], s); B.sciana(E1[0], E1[1], G[0], G[1], 0.14, E1[2], 0.14, G[2], -s);
    }
  }

  // ---------------------------------------------------------------------------------------------- przez chodnik ulicy
  /**
   * Przejazd przez chodnik ulicy: od granicy strefy (N) do jej jezdni. `d` — kierunek w głąb osiedla, `h` — połowa jezdni. `droga` — wjazd osiedla
   * (naroża po łuku, pas z płyt w linii chodnika, linia ustąpienia), inaczej podjazd do garażu.
   */
  function przezChodnik(w, N, d, h, droga) {
    const p = PRZEKROJE[klasaUlicy(w)] || PRZEKROJE.ulica, W = krawedzPasa(p) - krawedzJezdni(p), e = [-d[0], -d[1]], n = obr(e), r0 = droga ? Math.min(5, W - 0.4) : 0.6;
    // nocą przejazd świeci jak chodnik ulicy: barwa jej latarń w średniej mocy plam, inaczej widać ciemny prostokąt
    const L = swiatloDrogi(klasaUlicy(w) || 'ulica', 'osiedla'), noc = [L[0] * L[3] * 0.62, L[1] * L[3] * 0.62, L[2] * L[3] * 0.62, -400];
    const pt = (u, t, z) => [N[0] + e[0] * u + n[0] * t, N[1] + e[1] * u + n[1] * t, z, u, t];
    // połowa szerokości w odległości `u` od granicy strefy: przy jezdni ulicy rozchyla się łukiem
    const pol = (u) => { const x = u - (W - r0); return x <= 0 ? h : h + r0 - sq(Math.max(0, r0 * r0 - x * x)); };
    const U = [0]; for (let u = 1.2; u < W - r0 - 0.3; u += 3) U.push(u); if (W - r0 > 0.2) U.push(W - r0); for (let i = 1; i <= 7; i++) U.push(W - r0 + r0 * Math.sin((Math.PI * i) / 14));
    B.zacznij('grunt', N[0], N[1]);
    // płyty chodnika biegną dalej przez wjazd: tu pierwszeństwo ma pieszy
    const p0 = Math.max(0.9, W * 0.5 - 1.5), p1 = Math.min(W - 1, p0 + 3), wP = (u) => droga && W > 4 && u > p0 && u < p1;
    if (droga && W > 4) U.push(p0, p1);
    U.sort((a, b) => a - b);
    for (let i = 1; i < U.length; i++) {
      const a = U[i - 1], b = U[i];
      if (b - a < 0.01) continue;
      const plyty = !droga || wP((a + b) / 2);
      B.pedzel(plyty ? R.sciezka : R.jezdnia, noc);
      const q = plyty ? (u, t) => { const v = pt(u, t, Z.naUlicy); return droga ? [v[0], v[1], v[2], t, u] : [v[0], v[1], v[2], u * 2, t * 2]; } : (u, t) => pt(u, t, Z.naUlicy);
      pasek(q(a, -pol(a)), q(b, -pol(b)), q(b, 0), q(a, 0)); pasek(q(a, 0), q(b, 0), q(b, pol(b)), q(a, pol(a)));
    }
    // rampa przez krawężnik ulicy
    B.pedzel(droga ? R.jezdnia : R.beton, noc);
    { const m = pol(W), k = 4; for (let i = 0; i < k; i++) { const t0 = mieszaj(-m, m, i / k), t1 = mieszaj(-m, m, (i + 1) / k); pasek(pt(W, t0, Z.naUlicy), pt(W + D.zjazd, t0, Z.ulica), pt(W + D.zjazd, t1, Z.ulica), pt(W, t1, Z.naUlicy)); } }
    if (!droga) return;
    B.pedzel(R.farba, noc);
    if (W > 4) for (const u of [p0 - 0.15, p1]) pasek(pt(u, -h, Z.naUlicy + 0.012), pt(u + 0.15, -h, Z.naUlicy + 0.012), pt(u + 0.15, h, Z.naUlicy + 0.012), pt(u, h, Z.naUlicy + 0.012));
    // ustąp pierwszeństwa: kreski przy jezdni ulicy, na pasie wyjazdowym (prawa strona patrząc na ulicę)
    for (let t = -h + 0.35; t < -0.5; t += 0.9) pasek(pt(W - 0.75, t, Z.naUlicy + 0.012), pt(W - 0.4, t, Z.naUlicy + 0.012), pt(W - 0.4, t + 0.5, Z.naUlicy + 0.012), pt(W - 0.75, t + 0.5, Z.naUlicy + 0.012));
  }

  // ---------------------------------------------------------------------------------------------- podjazdy i dojścia
  // Płyty od chodnika do ściany. W handlu i biurach plac dochodzi równo do chodnika i do domów, więc nic na nim nie leży; na trawniku ścieżka wystaje
  // kilka centymetrów, a na asfalcie zakładu jest prawie równa z ziemią.
  const naPlycie = typ === 'handlowa' || typ === 'biurowa' ? 0 : typ === 'przemyslowa' ? Z.plac + 0.008 : Z.dojscie;
  for (const q of podjazdy) {
    if (q.ulica) { const dx = q.A[0] - q.B[0], dy = q.A[1] - q.B[1], l = sq(dx * dx + dy * dy) || 1; if (q.w) przezChodnik(q.w, q.B, [dx / l, dy / l], q.szer / 2, false); continue; }
    if (naPlycie) kostka(q, q.e.h + q.e.c - 0.05, R.sciezka, 2);
    // najazd z jezdni: krótki klin przed krawężnikiem
    const { e, bok, s, szerU } = q, z = bok ? -1 : 1, f = (u, t, zz) => [...e.L.obok(u, z * t), zz, (u - s) * 2, t * 2], a = s - szerU / 2, b = s + szerU / 2;
    B.pedzel(R.beton, [...barwa, -10]); pasek(f(a, e.h - 0.2, Z.jezdnia + 0.004), f(b, e.h - 0.2, Z.jezdnia + 0.004), f(b, e.h, Z.obnizony), f(a, e.h, Z.obnizony));
  }
  if (naPlycie) for (const q of sciezki) kostka(q, q.e.h + q.e.c - 0.05, R.sciezka, 1);
  if (naPlycie === Z.dojscie) for (const b of budynki) doDzialki(b);
  // przy placu do zawracania: prosto od środka koła, od jego krawężnika (auto, z najazdem na chodnik) albo od chodnika (drzwi)
  for (const { J, k, x, y, szer, auto } of przyPlacu) {
    if (!naPlycie && !auto) continue;
    const { q } = J, l = sq((x - q.x) ** 2 + (y - q.y) ** 2) || 1, d = [(x - q.x) / l, (y - q.y) / l], b = obr(d), zn = k[0] * b[0] + k[1] * b[1] < 0 ? -1 : 1, z = Z.dojscie, A = [], C = [], N0 = [];
    for (const s of [-szer / 2, szer / 2]) {
      const ox = q.x + b[0] * s, oy = q.y + b[1] * s, t = doLamanej(auto ? J.kraweznik : J.zewnatrz, ox, oy, d) - (auto ? 0 : 0.05), w = [x + k[0] * zn * s, y + k[1] * zn * s];
      if (!(t > 0) || (w[0] - ox) * d[0] + (w[1] - oy) * d[1] < t + 0.06) break;
      // na równym placu płyty kończą się razem z chodnikiem
      const brzeg = naPlycie ? 0 : doLamanej(J.zewnatrz, ox, oy, d); if (brzeg) { w[0] = ox + d[0] * brzeg; w[1] = oy + d[1] * brzeg; }
      const sk = auto ? 2 : 1; A.push([ox + d[0] * t, oy + d[1] * t, z, t * sk, s * sk]); C.push([w[0], w[1], z, (brzeg || l) * sk, s * sk]); N0.push([ox + d[0] * (t - 0.45), oy + d[1] * (t - 0.45), Z.jezdnia + 0.004, t - 0.45, s]);
    }
    if (A.length < 2) continue;
    B.zacznij('grunt', x, y).pedzel(R.sciezka, [...barwa, -10]);
    plyta(A[0], C[0], C[1], A[1]);
    if (auto) { B.pedzel(R.beton, [...barwa, -10]); pasek(N0[0], A[0], A[1], N0[1]); }
  }
  /** Odległość od punktu (x, y) w kierunku `d` do najdalszego przecięcia z łamaną `P`; 0 — nie trafia. */
  function doLamanej(P, x, y, d) {
    let t = 0;
    for (let i = 1; i < P.length; i++) {
      const cx = P[i - 1][0] - x, cy = P[i - 1][1] - y, ex = P[i][0] - P[i - 1][0], ey = P[i][1] - P[i - 1][1], w = d[0] * ey - d[1] * ex; if (Math.abs(w) < 1e-9) continue;
      const u = (cx * ey - cy * ex) / w, v = (cx * d[1] - cy * d[0]) / w; if (v > -1e-6 && v < 1 + 1e-6 && u > t) t = u;
    }
    return t;
  }
  /** Szpara do `D.szpara` m między chodnikiem a działką domu, przy ścianie z drzwiami i przy ścianie z garażem: płyty zamiast wąskiego paska trawy. */
  function doDzialki(b) {
    const byly = [-1];
    for (const co of ['drzwi', 'auto']) {
      const m = siec.budynki[b.id]?.[co], g0 = m && miejsce(m.odc, m.s); if (!g0) continue;
      let strona = 0, naj = Infinity; for (let i = 0; i < 4; i++) { const p = naScianie(b, i, 0), d = Math.abs((m.x - p[0]) * p[2] + (m.y - p[1]) * p[3]); if (d < naj) { naj = d; strona = i; } }
      if (byly.includes(strona)) continue; byly.push(strona);
      const { e } = g0, n = Math.max(1, Math.ceil((strona < 2 ? b.dl : b.gl) / (b.luk ? 3 : 8))); let pop = null;
      for (let i = 0; i <= n; i++) {
        const p = naScianie(b, strona, (2 * i) / n - 1), g = e.L.rzut(p[0], p[1]), luz = g.d - e.h - e.c; let w = null;
        if (luz > 0.03 && luz < D.szpara && g.s > e.tnij[0] && g.s < e.L.L - e.tnij[1]) { const o = e.L.punkt(g.s), f = (e.h + e.c - 0.05) / g.d; w = { s: g.s, a: [o[0] + (p[0] - o[0]) * f, o[1] + (p[1] - o[1]) * f, Z.doDzialki, g.s, 0], c: [p[0] - p[2] * 0.06, p[1] - p[3] * 0.06, Z.doDzialki, g.s, luz] }; }
        if (w && pop && Math.abs(pop.s - w.s) < 12) { B.zacznij('grunt', w.a[0], w.a[1]).pedzel(R.sciezka, [...barwa, -10]); pasek(pop.a, w.a, w.c, pop.c); }
        pop = w;
      }
    }
  }
  /** Płyta między przekrojami a0–b0 i a1–b1; boki ma tylko nad trawnikiem, bo na równym placu nic z niej nie wystaje. */
  function plyta(a0, a1, b1, b0) {
    pasek(a0, a1, b1, b0);
    if (naPlycie !== Z.dojscie) return;
    const lewo = (a1[0] - a0[0]) * (b0[1] - a0[1]) - (a1[1] - a0[1]) * (b0[0] - a0[0]) > 0 ? 1 : -1;
    B.sciana(a0[0], a0[1], a1[0], a1[1], Z.dol, a0[2], Z.dol, a1[2], -lewo, a0[3], a1[3]); B.sciana(b0[0], b0[1], b1[0], b1[1], Z.dol, b0[2], Z.dol, b1[2], lewo, b0[3], b1[3]);
  }
  /** Płyty od brzegu chodnika (odległość `od` od osi drogi) do ściany budynku. */
  function kostka({ e, bok, s, x, y, szer }, od, rodzaj, skala) {
    const zn = bok ? -1 : 1, k = e.L.kier(s), c = e.L.punkt(s), n = [-k[1] * zn, k[0] * zn], d = (x - c[0]) * n[0] + (y - c[1]) * n[1];
    if (d - od < 0.06) return;
    // ściana bywa lekko skośna do drogi: koniec idzie do punktu na ścianie, a boki zostają równoległe
    const w = (u, t) => { const f = (t - od) / (d - od), px = c[0] + n[0] * t + k[0] * u + (x - c[0] - n[0] * d) * f, py = c[1] + n[1] * t + k[1] * u + (y - c[1] - n[1] * d) * f; return [px, py, naPlycie, t * skala, u * skala]; };
    B.zacznij('grunt', x, y).pedzel(rodzaj, [...barwa, -10]);
    plyta(w(-szer / 2, od), w(-szer / 2, d), w(szer / 2, d), w(szer / 2, od));
  }

  // ---------------------------------------------------------------------------------------------- meble ulicy
  const P = new Zajete(24), zs = Math.floor(h01(ziarno, E.length, Math.round(E[0].L.P[0][0])) * 1e6);
  for (const b of budynki) for (const q of rzutBudynku(b)) P.dodaj(q, b);
  // dojścia do drzwi i meble, które stoją w poprzek chodnika; `wPasie` — meble w pasie przy krawężniku (0) i przy tylnym brzegu chodnika (1)
  const zajete = sciezki.slice(), wPasie = [[], []];
  const wolne = (e, bok, s, pol) => s > e.tnij[0] + pol && s < e.L.L - e.tnij[1] - pol && e.nizej[bok].every(([a, b]) => s < a - D.rampa - pol || s > b + D.rampa + pol) && !zajete.some((q) => q.e === e && q.bok === bok && Math.abs(q.s - s) < q.szer / 2 + pol);
  /** Krawężnik przed małą fabryką: ciężarówka nie mieści się na jej placu i staje na drodze, więc nic tam nie stoi przy samej jezdni. */
  const naPostoju = (e, bok, s) => postoje.some((q) => q.e === e && q.bok === bok && Math.abs(q.s - s) < POSTOJ_CIEZAROWKI.zasieg);
  const naChodniku = (e, bok, s, t) => { const z = bok ? -1 : 1, p = e.L.obok(s, z * (e.h + t)), k = e.L.kier(s); return { x: p[0], y: p[1], doDrogi: Math.atan2(-k[0] * z, k[1] * z) }; };
  const stoi = new Zajete(12);
  /** Stawia mebel, o ile nic tam jeszcze nie stoi i nie wypada na innej drodze (przy ostrym skrzyżowaniu chodniki się schodzą). */
  const prop = (rodzina, wariant, q, kat, z, i) => {
    const [dl, gl] = rodzina === 'donica_uliczna' && wariant === 2 ? [1.6, 1.6] : RZUT_MEBLA[rodzina], r = prostokat4(q.x, q.y, kat + Math.PI / 2, dl, gl); if (stoi.trafia(r, 0.3) || E.some((e) => { const g = e.L.rzut(q.x, q.y); return g.d < e.h + 0.12; })) return false;
    stoi.dodaj(r); propy.push({ rodzina, wariant, x: r2(q.x), y: r2(q.y), z, kat: +kat.toFixed(4), skala: 1, ziarno: +h01(zs, propy.length, i).toFixed(4) }); return true;
  };
  for (const l of lampy) {
    let ok = false;
    for (const bok of [l.bok, 1 - l.bok]) for (const ds of [0, 1.5, -1.5, 3, -3, 5, -5]) { if (ok || !wolne(l.e, bok, l.s + ds, 0.4) || naPostoju(l.e, bok, l.s + ds)) continue; const q = naChodniku(l.e, bok, l.s + ds, D.kraweznik + 0.3); ok = prop('latarnia', typ === 'przemyslowa' ? 2 : 1, q, q.doDrogi, Z.chodnik, 1); if (ok) wPasie[0].push({ e: l.e, bok, s: l.s + ds, pol: 0.3 }); }
  }
  const M = MEBLE, zielono = typ === 'mieszkaniowa', zZaChodnikiem = zielono ? Z.dojscie : WYS_WYPELNIEN.plac.trawnik;
  /** Czy za chodnikiem jest wolny prostokąt `dl` × `gl`, `od` metrów od jego brzegu. */
  const wolneZa = (e, bok, s, dl, gl, od = 0) => { const z = bok ? -1 : 1, k = e.L.kier(s), za = e.L.obok(s, z * (e.h + e.c + od + gl / 2)); return !P.trafia(prostokat4(za[0], za[1], Math.atan2(k[1], k[0]), dl, gl), 0); };
  /** Miejsce w pasie `pas` na długość 2 · `pol`, metr od innych mebli tego pasa. */
  const wPas = (pas, e, bok, s, pol) => { if (!wolne(e, bok, s, pol) || (!pas && naPostoju(e, bok, s)) || wPasie[pas].some((q) => q.e === e && q.bok === bok && Math.abs(q.s - s) < q.pol + pol + 1)) return false; wPasie[pas].push({ e, bok, s, pol }); return true; };
  // wiata przystanku: jedna na długą drogę główną, za chodnikiem, tyłem do zieleni albo placu
  let wiaty = 0;
  for (const e of E) if (e.o.klasa === 'glowna' && e.L.L > M.wiata.droga && typ !== 'przemyslowa') {
    let ok = false;
    for (let i = 0; i < 26 && !ok; i++) { const s = e.L.L * (0.35 + 0.3 * h01(zs, 51, E.indexOf(e))) + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 3; for (const bok of h01(zs, 52, i) < 0.5 ? [0, 1] : [1, 0]) {
      if (ok || !wolne(e, bok, s, M.wiata.dl / 2 + 0.6) || !wolneZa(e, bok, s, M.wiata.dl + 0.8, M.wiata.gl + 0.6)) continue;
      const q = naChodniku(e, bok, s, e.c + 0.05 + M.wiata.przod); if (!prop('wiata', 1, q, q.doDrogi, zZaChodnikiem, 11)) continue; zajete.push({ e, bok, s, szer: M.wiata.dl + 1 }); ok = true; wiaty++;
      if (zielono) { const zn = bok ? -1 : 1, f = (u, t) => { const w = e.L.obok(s + u, zn * (e.h + e.c + t)); return [w[0], w[1], Z.dojscie, u, t]; }, d = M.wiata.dl / 2 + 0.25, g = M.wiata.gl + 0.25; B.zacznij('grunt', q.x, q.y).pedzel(R.sciezka, [...barwa, -10]); plyta(f(-d, -0.05), f(-d, g), f(d, g), f(d, -0.05)); const [a, b] = [f(-d, g), f(d, g)]; B.sciana(a[0], a[1], b[0], b[1], Z.dol, a[2], Z.dol, b[2], zn, -d, d); }
    } }
  }
  // ławka z koszem tam, gdzie za chodnikiem jest zieleń, tyłem do niej
  let lawki = 0;
  if (typ !== 'przemyslowa') for (const e of E) for (const bok of [0, 1]) for (let s = e.tnij[0] + 5; s < e.L.L - e.tnij[1] - 5; s += 4) {
    if (!wolne(e, bok, s, 1.6)) continue;
    const z = bok ? -1 : 1, k = e.L.kier(s), za = e.L.obok(s, z * (e.h + e.c + 4.5));
    if (P.trafia(prostokat4(za[0], za[1], Math.atan2(k[1], k[0]), 9, 8), 0)) continue;
    const q = naChodniku(e, bok, s, e.c - 0.5), m = naChodniku(e, bok, s + 1.7, e.c - 0.45);
    if (!prop('lawka', 0, q, q.doDrogi, Z.chodnik, 2)) continue;
    prop(lawki % 2 ? 'lampa_niska' : 'kosz', 0, m, m.doDrogi, Z.chodnik, lawki % 2 ? 4 : 3);
    wPasie[1].push({ e, bok, s: s + 0.8, pol: 2.2 });
    lawki++; s += 14;
  }
  // sygnalizator na wlocie do ulicy: po prawej stronie wyjeżdżających, przodem do nich
  if (typ !== 'przemyslowa') for (const [nr, J] of laty.entries()) if (J.rodzaj === 'wjazd') {
    const { e, k } = J.ram[0], bok = k ? 1 : 0, ds = 3.4, s = k ? e.L.L - ds : ds; if (e.L.L < 14 || !wPas(0, e, bok, s, 0.35)) continue;
    const g = e.L.kier(s), zn = k ? -1 : 1, h = h01(zs, 61, nr); prop('sygnalizator', h < 0.45 ? 1 : h < 0.85 ? 2 : 3, naChodniku(e, bok, s, D.kraweznik + 0.5), Math.atan2(g[1] * zn, g[0] * zn), Z.chodnik, 12);
  }
  // stojaki na rowery przy drzwiach, szafki tyłem do zieleni, hydranty, donice: każde co swoje `co` metrów drogi, na zmianę po obu stronach
  if (typ !== 'przemyslowa') for (const [i, d] of sciezki.entries()) if (i % M.stojak.coKtore === 1) for (const ds of [2.7, -2.7]) if (wPas(1, d.e, d.bok, d.s + ds, 1.3)) { const q = naChodniku(d.e, d.bok, d.s + ds, d.e.c - 0.47); if (prop('stojak', 1, q, q.doDrogi, Z.chodnik, 13)) break; }
  for (const [i, e] of E.entries()) for (const [rodzina, wariant, co, pol, pas, t, tylko] of [['szafka', 1, M.szafka, 0.55, 1, e.c - 0.28, 1], ['hydrant', 1, M.hydrant, 0.25, 0, D.kraweznik + 0.6, 0], ['donica_uliczna', 1, zielono ? M.donica.dom : M.donica.sklep, 0.95, zielono ? 1 : 0, zielono ? e.c - 0.5 : D.kraweznik + 0.55, 2]]) {
    if (typ === 'przemyslowa' && tylko === 2) continue;
    const od = 6 + co * 0.5 * h01(zs, 71 + pol * 10, i); let bok = h01(zs, 72, i) < 0.5 ? 0 : 1;
    for (let s = od; s < e.L.L - 5; s += co) for (let r = 0; r < 14; r++) {
      const u = s + (r >> 1) * 1.3, b = r & 1 ? 1 - bok : bok;
      if (tylko === 1 && !wolneZa(e, b, u, 1.6, 1.4) || (zielono && tylko === 2 && !wolneZa(e, b, u, 3, 2.5)) || !wPas(pas, e, b, u, pol)) continue;
      const q = naChodniku(e, b, u, t); if (!prop(rodzina, wariant, q, q.doDrogi, Z.chodnik, 14)) continue; bok = 1 - b; break;
    }
  }
  // donica z drzewem na placu za chodnikiem handlu i biur (drzewo dosadza `gruntStrefy`, który zna gatunki), totem z mapą przy pierwszym wjeździe
  if (!zielono && typ !== 'przemyslowa') {
    for (const [i, e] of E.entries()) for (let s = 8 + 10 * h01(zs, 81, i), b = i & 1; s < e.L.L - 6; s += 2) { if (!wolne(e, b, s, 1.1) || !wolneZa(e, b, s, 2.6, 2.6, 0.2)) continue; const q = naChodniku(e, b, s, e.c + 1.3); if (!prop('donica_uliczna', 2, q, q.doDrogi, zZaChodnikiem, 15)) continue; s += M.donica.drzewo; b = 1 - b; }
    const J = laty.find((q) => q.rodzaj === 'wjazd'); if (J) { const { e, k } = J.ram[0]; for (let ds = 7; ds < Math.min(26, e.L.L - 4); ds += 1.5) { const s = k ? e.L.L - ds : ds, bok = k ? 0 : 1; if (!wPas(1, e, bok, s, 0.4)) continue; const q = naChodniku(e, bok, s, e.c - 0.55); if (prop('tablica', 1, q, q.doDrogi + Math.PI / 2, Z.chodnik, 16)) break; } }
  }
  const kawalki = B.wynik();
  return { kawalki, propy, dziury, liczby: { odcinki: E.length, laty: laty.length, trojkaty: B.trojkaty, latarnie: propy.filter((q) => q.rodzina === 'latarnia').length, lawki, wiaty } };
}

const zawczasu = new WeakMap();
/**
 * Siatka dróg strefy (`siatkaDrog`) dla miasta `stan`. Strona liczy ją w osobnej klatce (`naZapas`), a grunt strefy zabiera gotową — raz, bo kawałki
 * niosą dalej stan świateł (`grunt.swiatlaStrefy`).
 */
export function siatkaStrefy(stan, strefa, budynki, ziarno = 0, naZapas = false) {
  const S = siecOsiedla(strefa, budynki), gotowa = zawczasu.get(S);
  if (gotowa) { if (!naZapas) zawczasu.delete(S); return gotowa; }
  const w = siatkaDrog(drogiOsiedla(stan, strefa, budynki), { typ: strefa.typ, klasaUlicy: (q) => stan.krawedzie[q.e]?.klasa, budynki, ziarno });
  if (naZapas) zawczasu.set(S, w);
  return w;
}
