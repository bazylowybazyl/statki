// OBRAZ LEWEJ STRONY RINGU (reguła `lewa-strona-ringu`): pokład, budowle na nim, parkingi ze statkami, przyloty i odloty, cień Słońca.
//
//   const L = await wczytajLewaStrone({ orbita, lewa, montaz, wierszeKadluba, uklad, slonce, arkusz, technika, modele });
//   grupa.add(...L.siatki); Core3D.addFxStep(L.krok);         // rozgrzewka z `WARIANT_INSTANCJI`; `L.przygotuj(renderer)` pod kurtyną
//   L.pozycja(oko, czas, gotowe, cam)                          // raz na klatkę; `czas` — czas gry, z niego jest cały ruch
//   L.kolej(true)                                              // szyny leżą: otwory w pokładzie, hala, maszty i znak stacji (woła obraz toru)
//
// CO GDZIE STOI, wie tylko `src/game/ringStocznia/lewa21.js`, a kształt brzegu i elementy muru pod nim — `brzeg21.js`. Tu powstaje z tego lista kawałków puli (`pula.js`), więc cała lewa strona to ok. dziesięciu
// rysunków: pokład, bryły przy oku, bryły w pasie progu, dalekie w obie strony, linie światła, szyby, statki w ruchu, łoża i światła statków.
//
// LISTY przy oku (do `blisko` przęseł) powstają od nowa, gdy oko odjedzie o `KROK_OKA` albo kamera obróci się o 3°, dalekie raz na przęsło. Pokład, listy
// i mapa cienia mają wspólny początek na początku przęsła oka, więc liczby na karcie zostają małe.
import * as THREE from 'three/webgpu';
import { brzegOrbity21 } from '../../game/ringStocznia/brzeg21.js';
import { POKLAD_LEWY, STATKI_LEWA } from '../../game/ringStocznia/lewa21.js';
import { RODZAJE_WIEZ, wiezeOrbity21 } from '../../game/ringStocznia/wieze21.js';
import { LINIA_RUCHU, ZAPIS, kluczRuchu, liniaKlucza } from '../../game/ringStocznia/ruchRingu21.js';
import { pozaStatku, rozkladParkingu } from '../../game/ringStocznia/ruchParkingu21.js';
import { oddajKopieCpu } from '../tsl/kopiaCpu.js';
import { utworzSwiatlaRuchu } from '../tor21/swiatlaRuchu.js';
import { zbierzZakres, zbierzZakresy } from '../zakresyWysylki.js';
import { utworzCien, OKNO_CIENIA } from './cien.js';
import { ATRAPA_POZYCJI, PAS, STANOW_W_LICZBIE, buforyPuli, materialBryl, materialLinii, materialSzyb, uniformyLewej } from './material.js';
import { STAN_LOZA, utworzObrecze } from './obrecze.js';
import { wczytajDrzewaLewej } from './drzewa.js';
import { brylyWiezDoCienia, modeleLinii, utworzLinieMuru } from './mur.js';
import { utworzPoklad21 } from './poklad.js';
import { KAWALEK, ListaKawalkow, Miejsca, POLA_MIEJSCA, RODZAJ, zbudujBiblioteke } from './pula.js';
import { wczytajZestawLewej } from './zestaw.js';

/** Odległości [m] przy kadrze 1080 wierszy i kącie 50°: do kiedy pełny model, uproszczony, koniec rysowania. */
export const PROGI_LEWEJ = Object.freeze({ blisko: 2500, srednio: 12000, koniec: 335000, drzewa: 2200, statek: Object.freeze([900, 6000, 25000]), loza: 14000, ruch: 25000 });
const NAZWA = 'RingStocznia:21:lewa:', KROK_OKA = 80, KROK_KATA = Math.cos(3 * Math.PI / 180), ZAPAS = KROK_OKA + 8, ZASIEG = 177, MAX_PRZESEL = 24;
/** Modele, które mają sens dopiero z szynami: bez nich pokład zostaje pusty, a keja nie wskazuje miejsc wezwania. */
const Z_KOLEJA = new Set(['hala', 'hala-czolo', 'znak-stacji', 'maszt', 'pawilon-a', 'pawilon-b']);
/** Budowle przęseł ringu, które rzucają cień na pokład (rysuje je `przesla21.js`). */
const RZUCAJA = ['Pochylnia-LOD', 'Portal-LOD', 'Odprawa-LOD', 'Przelot-LOD'];
/** Doki do tylu przęseł od oka rysuje `przesla21.js`, dalej stoi ich sylwetka z tego zestawu. */
export const DOKI_PRZESEL = 12;
const DOK_Z_DALEKA = 'Pochylnia-DAL', NAD_RINGIEM = 330000, PRZY_RINGU = 30000;
const MAX = Object.freeze({ blisko: 26000, prog: 9000, daleko: 7000, ruch: 1200, linie: 7000, linieDal: 3600, kregi: 1600, szyby: 1600, cien: 14000, miejscaBlisko: 5400, miejscaDaleko: 5600, miejscaRuchu: 64, miejscaCienia: 2400, obrecze: 1900 });

/** Moduły pokładu niższe od niego nie rzucają na niego cienia: cały mur poza niską burtą na krawędzi. */
const NAD_POKLADEM = POKLAD_LEWY.z + 20;
/** Elementy muru z `brzeg.burta` i jego linie światła (`mur.js`). */
const MUR = /^(gzyms|pas-|rama|slup|spod-|linia-)/;
/** Linia światła muru w liczbie `lakier` miejsca: o tyle pikseli jest na ekranie szersza od zwykłych linii (`materialLinii`). */
const LINIA_SZERSZA = .25;
const BARWY_MASZTU = Object.freeze({ wolna: [.08, .80, .76], zajeta: [1, .46, .08], zgaszona: [.02, .025, .025] });
/** Siatka z GLB ringu (metry) jako bryła do rysunku cienia. */
const naCien = (geo) => { const p = geo.attributes.position, n = p.count, pos = new Float32Array(3 * n); for (let i = 0; i < n; i++) { pos[3 * i] = p.getX(i); pos[3 * i + 1] = p.getY(i); pos[3 * i + 2] = p.getZ(i); } return { pos, nor: new Int16Array(4 * n), kol: new Uint16Array(4 * n), idx: geo.index.array, n, trojkaty: geo.index.count / 3 }; };

/**
 * `lewa` — układ (`utworzLewa21`), `uklad` — { srodekRingu, poczatek } w scenie, `slonce` — węzeł vec3 z kierunkiem ku Słońcu, `alfa` — promień kątowy Słońca,
 * `modele` — (nazwa) → geometria przęsła ringu w metrach albo null. `zestaw` — gotowy wynik `wczytajZestawLewej` (testy), null bez wczytywania.
 */
export async function wczytajLewaStrone({ orbita: o, lewa, montaz, wierszeKadluba, uklad, slonce, alfa = .0032, arkusz, technika, modele = () => null, zestaw = undefined }) {
  let Zs = zestaw; if (Zs === undefined) try { Zs = await wczytajZestawLewej(); } catch (e) { console.warn('lewa strona ringu bez modeli: ' + (e?.message ?? e)); Zs = null; }
  const brzeg = brzegOrbity21(o), linie = utworzLinieMuru({ orbita: o, lewa, brzeg }), wieze = wiezeOrbity21(o).wieze, moduly = new Map([...(Zs?.moduly ?? []), ...(brzeg.miasta.length ? modeleLinii() : [])]), statki = Zs?.statki ?? new Map(), K = o.krok, r = o.r, N = o.liczba, srodek = uklad.srodekRingu, poczatek = uklad.poczatek ?? { x: 0, y: 0 }, cx = srodek.x - poczatek.x, cy = srodek.y - poczatek.y;

  // ── Biblioteka: wszystkie siatki w jednej puli ──
  let lista = []; const puste = [0, 0], M = [], nrModulu = new Map(), odmianyM = new Map(), rzuca = [];
  const WARSTWY = ['linie', 'kregi', 'lampa'], kluczM = (id, w, i) => `${id}:${w}${i}`;
  for (const [rodzaj, baza] of moduly) for (const [klucz, m] of [[rodzaj, baza], ...[...(baza.odmiany ?? [])].map(([nr, q]) => [rodzaj + '~' + nr, q])]) {
    m.poziomy.forEach((g, i) => lista.push({ klucz: kluczM(klucz, 'z', i), g })); for (const w of WARSTWY) (m[w] ?? []).forEach((g, i) => { if (g) lista.push({ klucz: kluczM(klucz, w, i), g }); }); if (m.szyby) lista.push({ klucz: klucz + ':szyby', g: m.szyby.siatka });
    { const [id, odm = 0] = klucz.split('~'); if (!odmianyM.has(id)) odmianyM.set(id, []); odmianyM.get(id)[+odm] = M.length; } nrModulu.set(klucz, M.length); M.push({ id: rodzaj, klucz, dl: m.dl, pudlo: m.poziomy[0].pudlo, z: null, szyby: null, szybyDaleko: !!m.szyby?.poziomy.includes(1), drzewa: m.drzewa ?? null, sam: m.poziomy[0] === m.poziomy[2] || m.jeden === true, muru: m.jeden ? LINIA_SZERSZA : 0, rodzaj: m.jeden || !MUR.test(rodzaj) ? RODZAJ.budowla : /^(pas-|rama|slup)/.test(rodzaj) ? RODZAJ.lico : RODZAJ.mur });
  }
  const S = STATKI_LEWA.map((q) => { const s = statki.get(q.id); if (s) s.poziomy.forEach((g, i) => lista.push({ klucz: `statek:${q.id}:${i}`, g })); return { ...q, jest: !!s, z: null, dno: s ? s.poziomy[0].pudlo[2] : 0, r: s ? Math.hypot(s.poziomy[0].pudlo[3] - s.poziomy[0].pudlo[0], s.poziomy[0].pudlo[4] - s.poziomy[0].pudlo[1]) / 2 : 1, pol: s ? [(s.poziomy[0].pudlo[3] - s.poziomy[0].pudlo[0]) / 2, (s.poziomy[0].pudlo[4] - s.poziomy[0].pudlo[1]) / 2] : [1, 1] }; });
  for (const n of RZUCAJA) { const g = modele(n); if (g) lista.push({ klucz: 'cien:' + n, g: naCien(g) }); }
  if (wieze.length) for (const [n, g] of brylyWiezDoCienia(RODZAJE_WIEZ, POKLAD_LEWY.z)) lista.push({ klucz: 'cien:wieza-' + n, g });
  const B = zbudujBiblioteke(lista), zakres = (k) => B.zakres.get(k) ?? puste;
  for (const m of M) { for (const w of ['z', ...WARSTWY]) m[w] = [0, 1, 2].map((i) => zakres(kluczM(m.klucz, w, i))); m.szyby = zakres(m.klucz + ':szyby'); m.zKregami = m.kregi.some((q) => q[1]); } for (const s of S) if (s.jest) s.z = [0, 1, 2].map((i) => zakres(`statek:${s.id}:${i}`)); for (const n of RZUCAJA) rzuca.push(zakres('cien:' + n)); const rzucaWieza = Object.fromEntries(Object.keys(RODZAJE_WIEZ).map((n) => [n, zakres('cien:wieza-' + n)])); lista = null;

  // ── Bufory, materiały, siatki ──
  const ileMiejsc = MAX.miejscaBlisko + MAX.miejscaDaleko + MAX.miejscaRuchu + MAX.miejscaCienia, daneMiejsc = new Float32Array(ileMiejsc * POLA_MIEJSCA), attrMiejsc = new THREE.StorageBufferAttribute(daneMiejsc, 4); let odM = 0;
  const wycinek = (max) => { const m = new Miejsca(daneMiejsc, odM, max); odM += max; return m; }, mBlisko = wycinek(MAX.miejscaBlisko), mDaleko = wycinek(MAX.miejscaDaleko), mRuch = wycinek(MAX.miejscaRuchu), mCien = wycinek(MAX.miejscaCienia);
  const Z = buforyPuli(B, attrMiejsc), U = uniformyLewej(o), KULA = new THREE.Sphere(new THREE.Vector3(), 1e7), lCien = new ListaKawalkow(MAX.cien), pCien = new THREE.InstancedBufferAttribute(lCien.d, 2);
  const cien = utworzCien({ Z, U, alfa, para: pCien, max: MAX.cien }), wspolneM = { Z, U, slonce, cien: cien.naBryle, cienMuru: cien.przyMurze, technika, arkusz };
  const mat = { bryly: materialBryl({ ...wspolneM, nazwa: 'Lewa strona / bryły' }), prog: materialBryl({ ...wspolneM, maska: true, nazwa: 'Lewa strona / bryły, próg' }), linie: materialLinii({ Z, U, nazwa: 'Lewa strona / linie światła' }), kregi: materialLinii({ Z, U, nazwa: 'Lewa strona / okręgi łóż', kregi: true }), szyby: materialSzyb({ Z, U, slonce, nazwa: 'Lewa strona / szyby' }) };
  const poklad = utworzPoklad21({ orbita: o, lewa, brzeg, wierszeKadluba, slonce, arkusz, srodek: { cx, cy }, cien: cien.naPokladzie }), siatki = [poklad.mesh], rysunki = [];
  function rysunek(nazwa, material, max, kolejnosc) {
    const l = new ListaKawalkow(max), g = new THREE.InstancedBufferGeometry(), para = new THREE.InstancedBufferAttribute(l.d, 2); g.setAttribute('position', ATRAPA_POZYCJI); g.setAttribute('para', para); g.setDrawRange(0, 3 * KAWALEK); g.instanceCount = 0; g.boundingSphere = KULA;
    const mesh = new THREE.Mesh(g, material); mesh.name = NAZWA + nazwa; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = kolejnosc; siatki.push(mesh); const q = { mesh, l, para, nowe: false, widac: true }; rysunki.push(q); return q;
  }
  const rBlisko = rysunek('bryły', mat.bryly, MAX.blisko, 0), rRuch = rysunek('statki w ruchu', mat.bryly, MAX.ruch, .05), rPrzod = rysunek('daleko, z lotem', mat.bryly, MAX.daleko, .1), rTyl = rysunek('daleko, pod prąd', mat.bryly, MAX.daleko, .1), rProg = rysunek('próg', mat.prog, MAX.prog, .4), rLinie = rysunek('linie', mat.linie, MAX.linie, .55), rLinieDal = rysunek('linie daleko', mat.linie, MAX.linieDal, .56), rKregi = rysunek('okręgi łóż', mat.kregi, MAX.kregi, .57), rSzyby = rysunek('szyby', mat.szyby, MAX.szyby, 0);
  const drzewa = Zs?.drzewa ? await wczytajDrzewaLewej({ miejsca: Zs.drzewa, slonce, max: 48, najwiecej: Math.max(1, ...M.map((m) => m.drzewa?.[1] ?? 0)) }).catch((e) => { console.warn('lewa strona bez drzew: ' + e.message); return null; }) : null; if (drzewa) siatki.push(drzewa.mesh);
  const obrecze = utworzObrecze({ max: MAX.obrecze, zasieg: PROGI_LEWEJ.loza }), LAMPY = { d: new Float32Array(64 * 8), ile: 0 }, lampki = utworzSwiatlaRuchu(LAMPY); obrecze.mesh.name = NAZWA + 'łoża'; lampki.siatka.name = NAZWA + 'światła statków'; siatki.push(obrecze.mesh, lampki.siatka);

  // ── Stan ──
  const stan = { widoczny: false, sektor: NaN, kolej: false, rysunki: 0, trojkaty: 0, kawalki: 0, brak: 0, statki: 0, wRuchu: 0, przebudowy: 0, modele: M.length, bajty: B.bajty + daneMiejsc.byteLength, odDanych: false };
  const E = { x: NaN, y: NaN, z: 0, x0: 0, y0: 0, s: 0, px: NaN, py: NaN, pz: NaN, lx: 0, ly: 0, lz: 0, fx: 0, fy: 0, fz: 0, q: 1, lq: NaN, sin: 1, cos: 0, wsz: true, J: 9 }; let rewizja = -1, kolej = false, lozaStale = 0, doki = NaN;
  const wStozku = (dx, dy, dz, rr) => { if (E.wsz) return true; const w = dx * E.fx + dy * E.fy + dz * E.fz, k2 = dx * dx + dy * dy + dz * dz - w * w; return w * E.sin - Math.sqrt(Math.max(0, k2)) * E.cos > -rr; };

  const przyParkingu = [], POL_K = K / 2;      // parkingi w zasięgu statków
  // Miejsca modułów wokół oka: tablice liczb (podwójna precyzja, względem środka ringu), odświeżane przy zmianie przęsła.
  const POL_M = 15, MAX_M = 1800, mod = new Float64Array(MAX_M * POL_M), modNr = new Int16Array(MAX_M), modPark = new Int16Array(MAX_M), modM = new Int16Array(MAX_M); let modIle = 0, budowaSektora = 0, zbior = null;
  /** Droga względem początku przęsła oka: układ podaje ją ze znakiem, więc po drugiej stronie ringu różni się o cały obwód. */
  const wzgl = (s) => { const d = s - budowaSektora * K; return d - o.obwod * Math.round(d / o.obwod); };
  const adres = (id, s) => { const k = Math.floor(s / K + 1e-6), b = s / K - k > .5 ? 2 : 0; return montaz.adres(k, MUR.test(id) ? montaz.pola.kil : id.startsWith('keja') ? montaz.pola.zebra + b : id === DOK_Z_DALEKA ? montaz.pola.zaklad : montaz.pola.zasilanie); };
  /** Dok w przęśle `k` rysuje teraz `przesla21.js` (liczy odległość od okrętu, a ten moduł od kamery, więc numer środka przychodzi stamtąd). */
  const dokPrzyOku = (k) => { const d = k - doki; return Math.abs(d - N * Math.round(d / N)) <= DOKI_PRZESEL; };
  /** Numer modelu odmiany albo podstawowego, bez składania napisu na każdy element. */
  const nrOdmiany = (id, odmiana) => { const l = odmianyM.get(id); return l === undefined ? undefined : l[odmiana] ?? l[0]; };
  function stawiaj(id, s, odmiana, zwrot, bok, dl) {
    if (!kolej) { if (Z_KOLEJA.has(id)) return; if (id === 'keja-wezwanie') id = 'keja-gladka'; }
    if (id === 'Pochylnia') { if (dokPrzyOku(Math.floor(s / K + 1e-6))) return; id = DOK_Z_DALEKA; dl = M[nrModulu.get(id)]?.dl ?? dl; } const n = nrOdmiany(id, odmiana); if (n === undefined || (montaz && !montaz.obecny(adres(id, s)))) return;
    zbior(n, s, zwrot, bok, dl);
  }
  /** Skala wzdłuż: długość miejsca mierzy się na osi kanału, a dalej od niej łuk jest dłuższy (Y samego modelu dolicza shader). */
  const skalaM = (m, bok, dl) => dl * (1 + bok / r) / m.dl;
  /** Wiersz tablicy: x, y, kąt, skala, droga [m od R01], bok, promień i środek kuli, cos, sin, skręt względem ringu, wieża od strony Słońca (droga, bok). */
  function doWiersza(T, i, m, s, skala, bok, skret) {
    const a = o.kat - s / r, R = r + bok, x = R * Math.cos(a), y = R * Math.sin(a), kat = a - Math.PI / 2 + skret, p = m.pudlo, sy = (p[1] + p[4]) / 2, C = Math.cos(kat), Sn = Math.sin(kat);
    T[i] = x; T[i + 1] = y; T[i + 2] = kat; T[i + 3] = skala; T[i + 4] = s; T[i + 5] = bok; T[i + 6] = Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]) / 2; T[i + 7] = x - sy * Sn; T[i + 8] = y + sy * C; T[i + 9] = (p[2] + p[5]) / 2; T[i + 10] = C; T[i + 11] = Sn; T[i + 12] = skret; T[i + 13] = m.muru; T[i + 14] = 0;
  }
  /** Moduł przy oku do tablicy, z drogą względem przęsła. */
  function doTablicy(n, s, zwrot, bok, dl) {
    if (modIle >= MAX_M) { stan.brak++; return; } const m = M[n], i = POL_M * modIle; doWiersza(mod, i, m, s, zwrot * skalaM(m, bok, dl), bok, 0); mod[i + 4] = wzgl(s); modPark[modIle] = -1;
    if (m.zKregami) for (let g = 0; g < przyParkingu.length; g++) { const q = przyParkingu[g].p, d = s - q.start, x = d - o.obwod * Math.round(d / o.obwod), nr = Math.floor(x / POL_K); if (nr >= 0 && nr < q.ile) { modPark[modIle] = g; modM[modIle] = nr; } }
    modNr[modIle++] = n;
  }
  // MUR nie zmienia się w biegu, więc jego wiersze (elementy z `brzeg.burta` i linie światła) liczą się raz, a zmiana przęsła tylko je przepisuje z nowym początkiem.
  const mur = { od: 0, wiersze: null, T: null, nr: null, adr: null, slonce: 0 }, naMurze = wieze.filter((w) => w.rodzaj !== 'molo'), CIEN_WIEZY = 4500;
  { const lista = [], kra = brzeg.miasta.length ? [Math.min(...brzeg.miasta.map((m) => m.od)), Math.max(...brzeg.miasta.map((m) => m.do))] : [0, -1], pocz = [0], dodaj = (id, s, bok, kat, dl, odmiana, zwrot) => { const n = nrOdmiany(id, odmiana); if (n !== undefined) lista.push([n, s, bok, kat, dl, zwrot, adres(id, s)]); };
    for (let k = kra[0]; k <= kra[1]; k++) { brzeg.burta(k, dodaj); linie.przeslo(k, dodaj); pocz.push(lista.length); }
    mur.od = kra[0]; mur.wiersze = Int32Array.from(pocz); mur.T = new Float64Array(lista.length * POL_M); mur.nr = Int16Array.from(lista, (q) => q[0]); mur.adr = Int32Array.from(lista, (q) => q[6]); lista.forEach(([n, s, bok, kat, dl, zwrot], i) => doWiersza(mur.T, i * POL_M, M[n], s, zwrot * skalaM(M[n], bok, dl), bok, kat)); }
  /** Wieża, która może rzucić cień na element muru: ostatnia od strony Słońca (`strona` −1: zza rufy) przed jego końcem; ujemny bok to mniejsza wieża, 0 — żadna. */
  function wiezeMuru(strona) {
    mur.slonce = strona; const T = mur.T; for (let e = 0; e < mur.nr.length; e++) { const m = M[mur.nr[e]], i = e * POL_M; if (m.rodzaj === RODZAJ.budowla) continue; let naj = CIEN_WIEZY; T[i + 13] = T[i + 14] = 0; for (const w of naMurze) { const d = strona * (w.s - T[i + 4]) + m.dl / 2; if (d > 0 && d < naj) { naj = d; T[i + 13] = w.s; T[i + 14] = w.rodzaj === 'mur' ? -w.bok : w.bok; } } }
  }
  /** Elementy muru przęsła `k`: [pierwszy, za ostatnim) w `mur`. */
  const POLE = [0, 0]; function muruW(k) { const j = k - N * Math.floor(k / N + .5) - mur.od; if (j < 0 || j >= mur.wiersze.length - 1) { POLE[0] = POLE[1] = 0; return; } POLE[0] = mur.wiersze[j]; POLE[1] = mur.wiersze[j + 1]; }
  const muruObecny = (e) => montaz === null || montaz === undefined || montaz.obecny(mur.adr[e]);
  function murPrzyOku(k) {
    muruW(k); for (let e = POLE[0]; e < POLE[1]; e++) { if (!muruObecny(e)) continue; if (modIle >= MAX_M) { stan.brak++; return; } const a = e * POL_M, i = modIle * POL_M; for (let q = 0; q < POL_M; q++) mod[i + q] = mur.T[a + q]; mod[i + 4] = wzgl(mod[i + 4]); if (mod[i + 14] !== 0) mod[i + 13] = wzgl(mod[i + 13]); modPark[modIle] = -1; modNr[modIle++] = mur.nr[e]; }
  }
  /** To samo w dali: `cel` — lista brył albo null (z orbity zostają same linie). */
  function murWDali(k, cel) {
    muruW(k); const T = mur.T, d = daneMiejsc; for (let e = POLE[0]; e < POLE[1]; e++) {
      const m = M[mur.nr[e]]; if ((cel === null && m.muru === 0) || !muruObecny(e)) continue; const n = mDaleko.wez(); if (n < 0) return; const a = e * POL_M, i = n * POLA_MIEJSCA, s = wzgl(T[a + 4]);
      d[i] = T[a] - E.x0; d[i + 1] = T[a + 1] - E.y0; d[i + 2] = d[i + 10] = 0; d[i + 3] = T[a + 2]; d[i + 4] = 0; d[i + 5] = 1e9; d[i + 6] = T[a + 3]; d[i + 7] = m.rodzaj; d[i + 8] = s; d[i + 9] = T[a + 5]; d[i + 11] = T[a + 12]; d[i + 12] = T[a + 14] !== 0 ? wzgl(T[a + 13]) : T[a + 13]; d[i + 13] = 1; d[i + 14] = numer(s); d[i + 15] = T[a + 14];
      if (cel !== null) cel.model(m.z[2], n); if (m.linie[2][1]) rLinieDal.l.model(m.linie[2], n);
    }
  }
  /** Numer budowli dla wzoru ścian: ćwiartki przęsła, ten sam z bliska i z daleka. */
  const numer = (rel) => { const n = 4 * budowaSektora + Math.floor(rel / K * 4 + .5); return n - 4 * N * Math.floor(n / (4 * N)); };
  /** Progi poziomów klatki [m]: 0, z bliska, średnio, bez końca, szyby. */
  const PG = new Float64Array([0, 0, 0, 1e9, 0]);
  function dodajModul(nrM) {
    const i = nrM, c = M[modNr[i]], j = POL_M * i; if (!wStozku(mod[j + 7] - E.x, mod[j + 8] - E.y, mod[j + 9] - E.z, mod[j + 6] + ZAPAS)) return;
    // najbliższy i najdalszy punkt pudła od oka
    const p = c.pudlo, sk = Math.abs(mod[j + 3]), dx = E.x - mod[j], dy = E.y - mod[j + 1], ck = mod[j + 10], ss = mod[j + 11], lx = dx * ck + dy * ss, ly = dy * ck - dx * ss, pol = Math.max(-p[0], p[3]) * sk; let a2 = 0, b2 = 0;
    for (let k = 0; k < 3; k++) { const v = k === 0 ? lx : k === 1 ? ly : E.z, lo = k === 0 ? -pol : p[k], hi = k === 0 ? pol : p[k + 3], d = v < lo ? lo - v : v > hi ? v - hi : 0, e = Math.max(Math.abs(v - lo), Math.abs(v - hi)); a2 += d * d; b2 += e * e; }
    const P_ = PROGI_LEWEJ, q = E.q, dMin = Math.max(0, Math.sqrt(a2) - ZAPAS), dMax = Math.sqrt(b2) + ZAPAS, bl = P_.blisko * q, da = P_.srednio * q, nr = numer(mod[j + 4]); PG[1] = bl; PG[2] = da;
    const miejsce = (a, b, S = null) => mBlisko.zTablicy(mod, j, E, PG, a, b, c.rodzaj, nr, S);
    // jeden poziom modułu: bryły, linie światła i lampa na tym samym miejscu, okręgi łóż na własnym, bo niosą stany łóż
    const poziom = (i, a, b, szum) => {
      const m = miejsce(a, b); if (m < 0) return; (szum ? rProg : rBlisko).l.model(c.z[i], m); if (c.lampa[i][1]) (szum ? rProg : rBlisko).l.model(c.lampa[i], m); if (c.linie[i][1]) rLinie.l.model(c.linie[i], m);
      if (c.kregi[i][1] && modPark[nrM] >= 0) { stanyLoz(przyParkingu[modPark[nrM]], modM[nrM], c.id); const k = miejsce(a, b, STANY); if (k >= 0) rKregi.l.model(c.kregi[i], k); }
    };
    if (c.sam) { poziom(2, 0, 3, false); return; }
    if (dMin < bl * (1 + PAS)) poziom(0, 0, 1, dMax > bl * (1 - PAS)); if (dMax > bl * (1 - PAS) && dMin < da * (1 + PAS)) poziom(1, 1, 2, dMin < bl * (1 + PAS) || dMax > da * (1 - PAS)); if (dMax > da * (1 - PAS)) poziom(2, 2, 3, dMin < da * (1 + PAS));
    const sz = c.szybyDaleko ? da * 1.04 : bl * 1.08; if (c.szyby[1] && dMin < sz) { PG[4] = sz; const m = miejsce(0, 4); if (m >= 0) rSzyby.l.model(c.szyby, m); }
    if (drzewa && c.drzewa && dMin < P_.drzewa * q) drzewa.dodaj(mod[j] - E.x0, mod[j + 1] - E.y0, mod[j + 2], c.drzewa, P_.drzewa * q);
  }
  /** Stany łóż modułu `nr` parkingu w systemie trójkowym (numery jak w `szeregiLoz`: moduł L, M albo S ma tylko swoje szeregi). */
  const STANY = [0, 0, 0];
  function stanyLoz(q, nr, id) {
    const rzad = id === 'parking-l' ? 1 : id === 'parking-m' ? 2 : 4; let od = nr * q.p.naModul, n = 0; STANY[0] = STANY[1] = STANY[2] = 0;
    for (const w of q.p.szeregi) { if (w.rzad === rzad) for (let i = 0; i < w.n; i++, n++) { const g = Math.floor(n / STANOW_W_LICZBIE); STANY[g] += q.stany[od + i] * 3 ** (n - g * STANOW_W_LICZBIE); } od += w.n; }
  }

  // ── Statki na parkingach: miejsca liczone raz na parking ──
  const parkingi = new Map(), wl = { s: 0, bok: 0, z: 0, kurs: 0, rzad: 0, zajete: 0, ruch: 0, model: 0, lakier: 0 }, POL_S = 12;
  function parking(p) {
    let q = parkingi.get(p.id); if (q) return q; const d = new Float64Array(p.miejsca * POL_S);
    for (let i = 0; i < p.miejsca; i++) { lewa.loze(p.id, i, wl); const a = o.kat - wl.s / r, R = r + wl.bok, j = POL_S * i; d[j] = R * Math.cos(a); d[j + 1] = R * Math.sin(a); d[j + 2] = wl.z; d[j + 3] = a - Math.PI / 2 + wl.kurs; d[j + 4] = wl.s; d[j + 5] = wl.bok; d[j + 6] = wl.kurs; d[j + 7] = wl.zajete ? wl.model : -1; d[j + 8] = wl.lakier; d[j + 9] = wl.ruch ? 3 : i === p.oznaczone ? STAN_LOZA.oznaczone : wl.zajete ? STAN_LOZA.zajete : STAN_LOZA.wolne; const sz = p.szeregi.find((x) => x.rzad === wl.rzad); d[j + 10] = sz.dl / 2; d[j + 11] = sz.szer / 2; }
    parkingi.set(p.id, q = { p, nr: lewa.parkingi.indexOf(p), d, rozklad: rozkladParkingu(lewa, p), stany: Uint8Array.from({ length: p.miejsca }, (_, i) => (d[POL_S * i + 9] === 3 ? 0 : d[POL_S * i + 9])) }); if (wybite.n) oproznij(q); return q;
  }
  // Statki rozbite przez okręty (rdzeń, `ruchRingu21.js`): łoże zostaje puste, dopóki gracz je widzi. `ruch` — statki obrazu z poprawkami z migawki, podaje je klej ruchu.
  let ruch = null; const wybite = { n: 0, suma: 0 }, rozbity = (q, i) => wybite.n > 0 && ruch.brak(kluczRuchu(LINIA_RUCHU.PARKING, q.nr, i));
  function oproznij(q) { for (let i = 0; i < q.p.miejsca; i++) { const z = q.d[POL_S * i + 9]; if (z !== 3) q.stany[i] = z === STAN_LOZA.zajete && rozbity(q, i) ? STAN_LOZA.wolne : z; } }
  function pilnujWybitych() {
    const Z = ruch.zapisy; let n = 0, suma = 0; if (!Z.licz.zapisow && !wybite.n) return;
    if (Z.licz.zapisow) for (let r = 0; r < Z.STAN.length; r++) if (Z.STAN[r] === ZAPIS.WYBITY && liniaKlucza(Z.RK[r]) === LINIA_RUCHU.PARKING) { n++; suma += Z.RK[r]; }
    if (n === wybite.n && suma === wybite.suma) return; wybite.n = n; wybite.suma = suma; E.px = NaN; cien.stan.kierunek = [0, 0, -1]; for (const q of parkingi.values()) oproznij(q);      // listy przy oku i cień od nowa
  }
  const odlegly = (p) => { const s = (p.od + p.do) / 2, d = s - E.s, d2 = d - o.obwod * Math.round(d / o.obwod); return Math.max(0, Math.abs(d2) - (p.do - p.od) / 2); };
  function dodajStatki(q) {
    const d = q.d, P_ = PROGI_LEWEJ, [a0, b0, c0] = P_.statek, k = E.q, ds0 = -o.obwod * Math.round(((q.p.od + q.p.do) / 2 - E.s) / o.obwod) - budowaSektora * K;
    for (let i = 0; i < q.p.miejsca; i++) {
      const j = POL_S * i, x = d[j], y = d[j + 1], z = d[j + 2], dx = x - E.x, dy = y - E.y, dz = z - E.z, odl = Math.sqrt(dx * dx + dy * dy + dz * dz); if (odl > c0 * k || !wStozku(dx, dy, dz, d[j + 10] + ZAPAS)) continue;
      const nrS = d[j + 7], m = nrS >= 0 && !rozbity(q, i) ? S[nrS] : null, rel = d[j + 4] + ds0;
      if (odl < P_.loza + ZAPAS && d[j + 9] !== 3) obrecze.dodaj(x - E.x0, y - E.y0, z + .4, d[j + 3], d[j + 10] - 3, d[j + 11] - 3, q.stany[i], obrys, m?.jest ? m.pol[0] * .92 : 1, m?.jest ? m.pol[1] * .8 : 1, m?.jest ? .62 : 0, 5);
      if (!m?.jest) continue; stan.statki++;
      const w = (co, zk, a, b) => { const n = mBlisko.dodaj(x - E.x0, y - E.y0, z - m.dno, d[j + 3], a, b, 1, RODZAJ.statek, rel, d[j + 5], z - m.dno, d[j + 6], d[j + 8], .55, i); if (n >= 0) co.l.model(zk, n); }, dMin = odl - m.r - ZAPAS, dMax = odl + m.r + ZAPAS, bl = a0 * k, sr = b0 * k, ko = c0 * k;
      if (dMin < bl * (1 + PAS)) w(dMax > bl * (1 - PAS) ? rProg : rBlisko, m.z[0], 0, bl); if (dMax > bl * (1 - PAS) && dMin < sr * (1 + PAS)) w(dMin < bl * (1 + PAS) || dMax > sr * (1 - PAS) ? rProg : rBlisko, m.z[1], bl, sr); if (dMax > sr * (1 - PAS)) w(dMin < sr * (1 + PAS) || dMax > ko * (1 - PAS) ? rProg : rBlisko, m.z[2], sr, ko);
    }
  }
  const PRZY_OKU = [rBlisko, rProg, rLinie, rKregi, rSzyby];
  function wyslij(q) { const n = q.l.ile; q.mesh.geometry.instanceCount = n; zbierzZakres(q.para, 0, 2 * n); stan.brak += q.l.brak; }
  function budujBliskie() {
    for (const q of PRZY_OKU) q.l.wyzeruj(); drzewa?.wyzeruj(); mBlisko.wyzeruj(); obrecze.wyzeruj(); stan.statki = stan.brak = 0;
    for (let i = 0; i < modIle; i++) dodajModul(i); for (let i = 0; i < przyParkingu.length; i++) dodajStatki(przyParkingu[i]); lozaStale = obrecze.ile;
    for (const q of PRZY_OKU) wyslij(q); drzewa?.wyslij(); stan.brak += mBlisko.brak + obrecze.brak + (drzewa?.brak ?? 0); zbierzZakresy(attrMiejsc, mBlisko.od * POLA_MIEJSCA, mBlisko.ile * POLA_MIEJSCA); if (lozaStale) zbierzZakres(obrecze.b, 0, lozaStale * 12); stan.przebudowy++;
  }
  /** Oko tak daleko, że lewa strona to już sam pokład: z budowli zostają linie muru, które z orbity rysują jego kształt. */
  function budujZOrbity() {
    const m0 = linie.miasta[0]; if (!m0) return; const sr = Math.floor((m0.od + m0.do) / 2), a = o.kat - sr * K / r; budowaSektora = sr; E.x0 = Math.round(r * Math.cos(a)); E.y0 = Math.round(r * Math.sin(a)); mDaleko.wyzeruj(); rLinieDal.l.wyzeruj();
    for (const m of linie.miasta) for (let k = m.od; k <= m.do; k++) murWDali(k, null);
    wyslij(rLinieDal); zbierzZakresy(attrMiejsc, mDaleko.od * POLA_MIEJSCA, mDaleko.ile * POLA_MIEJSCA); przestaw(rLinieDal);
  }
  /** Zmiana przęsła: pokład, tablica modułów przy oku i dalekie listy w obie strony. */
  function budujPrzeslo(sektor) {
    przyParkingu.length = 0; for (const p of lewa.parkingi) if (odlegly(p) < PROGI_LEWEJ.ruch * E.q + 2 * K) przyParkingu.push(parking(p));
    budowaSektora = sektor; { const a = o.kat - sektor * K / r, strona = slonce.value.x * Math.sin(a) - slonce.value.y * Math.cos(a) < 0 ? -1 : 1; if (strona !== mur.slonce) wiezeMuru(strona); } modIle = 0; zbior = doTablicy; for (let j = 0; j <= 2 * E.J; j++) { const k = sektor + (j & 1 ? -((j + 1) >> 1) : j >> 1); lewa.moduly(k, stawiaj); murPrzyOku(k); }
    mDaleko.wyzeruj(); let cel = rPrzod; zbior = (n, s, zwrot, bok, dl) => { const m = M[n], a = o.kat - s / r, R = r + bok, nr = mDaleko.dodaj(R * Math.cos(a) - E.x0, R * Math.sin(a) - E.y0, 0, a - Math.PI / 2, 0, 1e9, zwrot * skalaM(m, bok, dl), RODZAJ.budowla, wzgl(s), bok, 0, 0, 0, 1, numer(wzgl(s))); if (nr < 0) return; cel.l.model(m.z[2], nr); if (m.linie[2][1]) rLinieDal.l.model(m.linie[2], nr); };
    rLinieDal.l.wyzeruj(); for (const [q, zn] of [[rPrzod, 1], [rTyl, -1]]) { cel = q; q.l.wyzeruj(); for (let j = E.J + 1; j <= ZASIEG; j++) { lewa.moduly(sektor + zn * j, stawiaj); murWDali(sektor + zn * j, q.l); } wyslij(q); } wyslij(rLinieDal);
    zbierzZakresy(attrMiejsc, mDaleko.od * POLA_MIEJSCA, mDaleko.ile * POLA_MIEJSCA); zbior = doTablicy;
  }

  // ── Bryły w oknie cienia: moduły w średnim poziomie, statki, doki i bramy przęseł ──
  let przeslaOknaCienia = () => {};      // (dodaj(nazwa, s)) — doki i bramy z `przesla21.js`; wieże muru biorą się wprost z układu
  function budujCien() {
    lCien.wyzeruj(); mCien.wyzeruj(); const c0 = cien.praca.srodek, pol = OKNO_CIENIA.szer / 2 + 1900, k0 = Math.floor((c0 - pol) / K), k1 = Math.floor((c0 + pol) / K);
    const wstaw = (z, s, bok, wys, kurs, skala) => { if (!z[1]) return; const n = mCien.dodaj(0, 0, 0, 0, 0, 0, skala, 0, wzgl(s), bok, wys, kurs, 0, 0, 0); if (n >= 0) lCien.model(z, n); };
    zbior = (n, s, zwrot, bok, dl) => { const m = M[n]; wstaw(m.z[1], s, bok, 0, 0, zwrot * skalaM(m, bok, dl)); }; for (let k = k0; k <= k1; k++) { lewa.moduly(k, stawiaj); muruW(k); for (let e = POLE[0]; e < POLE[1]; e++) { const m = M[mur.nr[e]], a = e * POL_M, T = mur.T; if (m.pudlo[5] > NAD_POKLADEM && muruObecny(e)) wstaw(m.z[1], T[a + 4], T[a + 5], 0, T[a + 12], T[a + 3]); } } zbior = doTablicy;
    for (const w of wieze) { const s = c0 + (w.s - c0 - o.obwod * Math.round((w.s - c0) / o.obwod)); if (Math.abs(s - c0) < pol) wstaw(rzucaWieza[w.rodzaj], s, w.bok, 0, 0, 1); }
    przeslaOknaCienia(k0, k1, (nazwa, s) => { const i = RZUCAJA.indexOf(nazwa); if (i >= 0) wstaw(rzuca[i], s, 0, 0, 0, 1); });
    for (const q of przyParkingu) { const d = q.d, ds0 = -o.obwod * Math.round(((q.p.od + q.p.do) / 2 - c0) / o.obwod); for (let i = 0; i < q.p.miejsca; i++) { const j = POL_S * i, m = d[j + 7] >= 0 && !rozbity(q, i) ? S[d[j + 7]] : null, s = d[j + 4] + ds0; if (m?.jest && Math.abs(s - c0) < pol) wstaw(m.z[m.dl > 200 ? 1 : 2], s, d[j + 5], d[j + 2] - m.dno, d[j + 6], 1); } }
    zbierzZakres(pCien, 0, 2 * lCien.ile); zbierzZakresy(attrMiejsc, mCien.od * POLA_MIEJSCA, mCien.ile * POLA_MIEJSCA); cien.ustawListe(lCien.ile);
  }

  // ── Ruch: statki, które przylatują i odlatują ──
  const obrys = [...nrModulu.keys()].some((id) => id.startsWith('parking') && M[nrModulu.get(id)].zKregami) ? 0 : 1;      // linię okręgu ma model łoża, tu zostaje jej poświata i cień statku
  const J = { jest: 0, leci: 0, s: 0, bok: 0, z: 0, kurs: 0, ciag: 0 }, L3 = [0, 0, 1];
  const lampa = (x, y, z, pr, a, b, c, moc) => { if (LAMPY.ile >= 64) return; const i = 8 * LAMPY.ile++, d = LAMPY.d; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = pr; d[i + 4] = a; d[i + 5] = b; d[i + 6] = c; d[i + 7] = moc; };
  function budujRuch(czas) {
    rRuch.l.wyzeruj(); mRuch.wyzeruj(); obrecze.ile = lozaStale; LAMPY.ile = 0; stan.wRuchu = 0; const P_ = PROGI_LEWEJ, z0 = Math.max(.2, L3[2]);
    for (let g = 0; g < przyParkingu.length; g++) {
      const q = przyParkingu[g], R = q.rozklad; if (!R.statki.length) continue; let zmiana = false;
      for (let i = 0; i < R.statki.length; i++) {
        const st = R.statki[i], m = S[st.model]; pozaStatku(R, st, czas, J); if (J.jest && rozbity(q, st.nr)) J.jest = J.leci = 0; const zajete = J.jest && !J.leci ? 1 : 0; if (q.stany[st.nr] !== zajete) { q.stany[st.nr] = zajete; zmiana = true; } const jl = POL_S * st.nr, lx = q.d[jl], ly = q.d[jl + 1];
        const od = Math.sqrt((lx - E.x) ** 2 + (ly - E.y) ** 2 + (E.z + 838) ** 2); if (od < P_.loza) obrecze.dodaj(lx - E.x0, ly - E.y0, q.d[jl + 2] + .4, q.d[jl + 3], q.d[jl + 10] - 3, q.d[jl + 11] - 3, J.jest && !J.leci ? STAN_LOZA.zajete : STAN_LOZA.wolne, obrys, m.pol[0] * .92, m.pol[1] * .8, J.jest && !J.leci && m.jest ? .62 : 0, 5);
        if (!J.jest || !m.jest) continue; const a = o.kat - J.s / r, Rb = r + J.bok, x = Rb * Math.cos(a), y = Rb * Math.sin(a), dx = x - E.x, dy = y - E.y, dz = J.z - E.z, odl = Math.sqrt(dx * dx + dy * dy + dz * dz); if (odl > P_.ruch * E.q || !wStozku(dx, dy, dz, m.r + 200)) continue;
        const kat = a - Math.PI / 2 + J.kurs, rel = J.s - budowaSektora * K - o.obwod * Math.round((J.s - E.s) / o.obwod), n = mRuch.dodaj(x - E.x0, y - E.y0, J.z - m.dno, kat, 0, 1e9, 1, RODZAJ.statek, rel, J.bok, J.z - m.dno, J.kurs, st.lakier, J.leci ? 1 : .55, st.nr); if (n < 0) continue;
        rRuch.l.model(m.z[odl < P_.statek[0] * E.q ? 0 : odl < P_.statek[1] * E.q ? 1 : 2], n); if (!J.leci) continue; stan.wRuchu++;
        const c = Math.cos(kat), s = Math.sin(kat), h = J.z + 838, X = x - E.x0, Y = y - E.y0, Zs2 = J.z + 14, blysk = (czas * .9 + st.faza * 7) % 1 < .09 ? 1 : 0;
        lampa(X - c * m.pol[0], Y - s * m.pol[0], Zs2 - 4, 1.6 + m.pol[1] * .10, .42, .78, 1, .12 + 1.1 * J.ciag); if (blysk) lampa(X, Y, Zs2 + 10, 1.3, 1, .97, .92, 1.5); lampa(X - s * m.pol[1], Y + c * m.pol[1], Zs2, .8, 1, .05, .03, .7); lampa(X + s * m.pol[1], Y - c * m.pol[1], Zs2, .8, .05, 1, .30, .7);
        if (h < 420 && J.bok < 10500 && odl < P_.loza) { const sx = L3[0] / z0 * h, sb = L3[1] / z0 * h, tx = Math.sin(a), ty = -Math.cos(a), nx = Math.cos(a), ny = Math.sin(a); obrecze.dodaj(X - tx * sx - nx * sb, Y - ty * sx - ny * sb, -841.2 + (J.bok < 8500 ? 3.6 : 0), kat, 1, 1, STAN_LOZA.brak, 0, m.pol[0] * .9, m.pol[1] * .7, .55 * Math.exp(-h / 260), 6 + h * .16); }
      }
      if (zmiana) E.px = NaN;      // okrąg łoża zmienia barwę: listy przy oku od nowa w następnej klatce
    }
    const n = rRuch.l.ile; rRuch.mesh.geometry.instanceCount = n; if (n) { zbierzZakres(rRuch.para, 0, 2 * n); zbierzZakresy(attrMiejsc, mRuch.od * POLA_MIEJSCA, mRuch.ile * POLA_MIEJSCA); }
    if (obrecze.ile > lozaStale) zbierzZakres(obrecze.b, 12 * lozaStale, 12 * (obrecze.ile - lozaStale)); obrecze.mesh.geometry.instanceCount = obrecze.ile; obrecze.mesh.visible = obrecze.ile > 0; lampki.klatka(E.x0 + cx, E.y0 + cy);
  }

  const przestaw = (q) => { q.mesh.position.set(E.x0 + cx, E.y0 + cy, 0); q.mesh.updateMatrix(); if (q.mesh.parent) q.mesh.updateMatrixWorld(); };
  /** Rozmiar piksela na metr odległości, dla linii światła. */
  const piksel = (cam) => { U.piksel.value = 2 * Math.tan((cam?.fov || 50) * Math.PI / 360) / Math.min(1600, Math.max(900, cam?.viewH || 1080)); };
  /** `oko` — kamera w scenie, `cam` — { przod: [x, y, z], fov, aspect, viewH }; bez niego bez odsiewu kadrem. `dokiPrzy` — przęsło, wokół którego doki rysuje `przesla21.js`; NaN — żadnych. */
  function pozycja(oko, czas, gotowe, cam = null, dokiPrzy = NaN) {
    E.x = oko.x - srodek.x; E.y = oko.y - srodek.y; E.z = oko.z; const re = Math.sqrt(E.x * E.x + E.y * E.y), kat = Math.atan2(E.y, E.x), luk = (o.kat - kat) * r; E.s = luk - o.obwod * Math.floor(luk / o.obwod + .5);
    const odRingu = Math.sqrt((re - r) ** 2 + E.z * E.z), caly = odRingu > NAD_RINGIEM; stan.widoczny = gotowe && odRingu < PRZY_RINGU; if (!gotowe) { for (const m of siatki) m.visible = false; return; }
    if (ruch !== null) pilnujWybitych();
    // Pokład jest częścią kadłuba ringu, więc widać go zawsze. Z daleka cały pierścień naraz, bez modeli.
    if (caly) {
      if (stan.sektor !== 'cały' || stan.kolej !== kolej) { stan.sektor = 'cały'; stan.kolej = kolej; poklad.ustaw(0, 0, 0, kolej, true); if (poklad.mesh.parent) poklad.mesh.updateMatrixWorld(); budujZOrbity(); }
      piksel(cam); for (const m of siatki) m.visible = m === poklad.mesh; const n = linie.miasta.length ? rLinieDal.l.ile : 0; rLinieDal.mesh.visible = n > 0; stan.rysunki = n ? 2 : 1; stan.trojkaty = poklad.stan.trojkaty + (n ? rLinieDal.l.trojkaty : 0); stan.kawalki = n; return;
    }
    const wiersze = Math.min(1600, Math.max(900, cam?.viewH || 1080)), tg = Math.tan((cam?.fov || 50) * Math.PI / 360), q0 = wiersze / 1080 * Math.tan(Math.PI * 25 / 180) / tg; E.q = Math.exp(Math.round(Math.log(q0) / .04) * .04);      // skoki co 4%: kop pola widzenia na torze nie przebudowuje list co klatkę
    if (cam?.przod) { const [a, b, c] = cam.przod, pol = Math.atan(tg * Math.sqrt(1 + (cam.aspect || 1.78) ** 2)) + .07; E.wsz = pol > 1.5; E.sin = Math.sin(pol); E.cos = Math.cos(pol); E.fx = a; E.fy = b; E.fz = c; } else E.wsz = true;
    const Jn = Math.min(MAX_PRZESEL, Math.ceil((PROGI_LEWEJ.srednio * E.q * (1 + PAS) + ZAPAS) / K) + 1), sektor = Math.floor(E.s / K), rew = montaz?.rewizja ?? 0; let nowe = false;
    if (stan.sektor !== sektor || Jn !== E.J || stan.kolej !== kolej || rew !== rewizja || !Object.is(doki, dokiPrzy)) {
      const a = o.kat - sektor * K / r; stan.sektor = sektor; stan.kolej = kolej; E.J = Jn; rewizja = rew; doki = dokiPrzy; E.x0 = Math.round(r * Math.cos(a)); E.y0 = Math.round(r * Math.sin(a)); poklad.ustaw(sektor, E.x0, E.y0, kolej, false); budujPrzeslo(sektor); nowe = true;
      for (const q of rysunki) przestaw(q); drzewa?.przesun(E.x0 + cx, E.y0 + cy); obrecze.mesh.position.set(E.x0 + cx, E.y0 + cy, 0); obrecze.mesh.updateMatrix(); if (obrecze.mesh.parent) { obrecze.mesh.updateMatrixWorld(); poklad.mesh.updateMatrixWorld(); }
    }
    const ruszyl = !((E.x - E.px) ** 2 + (E.y - E.py) ** 2 + (E.z - E.pz) ** 2 < KROK_OKA * KROK_OKA), obrocil = !E.wsz && !(E.fx * E.lx + E.fy * E.ly + E.fz * E.lz > KROK_KATA);
    if (nowe || ruszyl || obrocil || E.q !== E.lq) { E.px = E.x; E.py = E.y; E.pz = E.z; E.lx = E.fx; E.ly = E.fy; E.lz = E.fz; E.lq = E.q; budujBliskie(); }
    // Słońce w osiach ringu: droga, bok, góra
    const L = slonce.value, sa = Math.sin(kat), ca = Math.cos(kat); L3[0] = L.x * sa - L.y * ca; L3[1] = L.x * ca + L.y * sa; L3[2] = L.z; if (stan.widoczny && cien.pilnuj(E.s, L3, sektor * K)) budujCien();
    budujRuch(czas); krokStrzalek(czas); piksel(cam);
    // dalekie bryły leżą w stożku ok. 45° wokół ringu z lotem i pod prąd: połowa, której kamera nie widzi, się nie rysuje
    const wszedzie = E.wsz || odRingu > 14000, wzdluz = E.fx * sa - E.fy * ca, prog = wszedzie ? 0 : Math.cos(Math.min(Math.PI, Math.acos(E.cos) + .84)); rPrzod.widac = wszedzie || wzdluz > prog; rTyl.widac = wszedzie || -wzdluz > prog;
    poklad.mesh.visible = true; stan.rysunki = 1; stan.trojkaty = poklad.stan.trojkaty; stan.kawalki = 0;
    for (let i = 0; i < rysunki.length; i++) { const q = rysunki[i], n = q.l.ile; q.mesh.visible = n > 0 && q.widac; if (q.mesh.visible) { stan.rysunki++; stan.trojkaty += q.l.trojkaty; stan.kawalki += n; } }
    if (drzewa) { drzewa.oko(E.x - E.x0, E.y - E.y0, E.z); if (drzewa.mesh.visible = drzewa.ile > 0) { stan.rysunki++; stan.trojkaty += 2 * drzewa.sztuk; } }
    if (obrecze.mesh.visible) { stan.rysunki++; stan.trojkaty += 2 * obrecze.ile; } if (lampki.siatka.visible) stan.rysunki++;
  }

  /** Strzałki na kei: po wezwaniu platformy narastają do pełnego światła i gasną, gdy odjedzie. Zegar gry, więc pauza je zatrzymuje. */
  const STRZALKI = { cel: 0, czas: NaN };
  function krokStrzalek(czas) {
    const dt = czas - STRZALKI.czas, v = U.strzalki.value; STRZALKI.czas = czas; v.y = czas * .9 % 1; if (v.x === STRZALKI.cel) return;
    v.x = dt >= 0 && dt < .5 ? v.x + (STRZALKI.cel - v.x) * (1 - Math.exp(-dt * 3.2)) : STRZALKI.cel; if (Math.abs(v.x - STRZALKI.cel) < .004) v.x = STRZALKI.cel;
  }

  const krok = { name: cien.krok.name, warm: (ctx) => cien.przygotuj(ctx.renderer), update(ctx) { if (stan.widoczny) cien.krok.update(ctx); if (!stan.odDanych && ctx?.renderer && oddajKopieCpu(ctx.renderer, [Z.a, Z.b, Z.idx]) === 0) { stan.odDanych = true; oddajSiatki(); } } };
  /** Siatki są na karcie: strona trzyma dalej tylko to, co ktoś czyta (ekrany dla napisów, wymiary i listy zakresów). */
  function oddajSiatki() {
    bufory.a = bufory.idx = B.a = B.b = B.idx = null; if (zestaw !== undefined || !Zs) return;      // zestaw podany z zewnątrz należy do tego, kto go podał
    const oddaj = (g) => { if (g) g.pos = g.nor = g.kol = g.uv = g.idx = null; };
    for (const q of moduly.values()) for (const m of [q, ...(q.odmiany?.values() ?? [])]) { for (const l of [m.poziomy, m.linie, m.kregi, m.lampa]) l?.forEach(oddaj); oddaj(m.szyby?.siatka); }
    for (const s of statki.values()) s.poziomy.forEach(oddaj); Zs.drzewa = null;
  }
  const bufory = { a: B.a, idx: B.idx, miejsca: daneMiejsc };
  return { siatki, pozycja, stan, krok, poklad, cien, uniformy: U, materialy: mat, biblioteka: { zakres: B.zakres, trojkatow: B.trojkatow, wierzcholkow: B.wierzcholkow, bajty: B.bajty }, listy: { rBlisko, rProg, rPrzod, rTyl, rRuch, rLinie, rLinieDal, rKregi, rSzyby, drzewa, obrecze, lCien, mBlisko, mDaleko, mRuch, LAMPY }, bufory, zbudujCien: budujCien, progi: E, uklad: lewa, brzeg, linie, zestaw: Zs,
    /** Szyny leżą na pokładzie: otwierają się wykopy i windy, stają hala, maszty, pawilon i znak. Woła obraz toru, gdy ma swoje modele. */
    kolej(wl) { kolej = !!wl; },
    /** Statki ruchu z poprawkami rdzenia (`tabor.statki`): rozbite znikają z łóż i z nieba nad parkingiem. */
    ruch(statki) { ruch = statki; if (!statki) wybite.n = wybite.suma = 0; },
    /** Lampy masztów wezwania: 'wolna' (turkus, można wezwać), 'zajeta' (bursztyn, platforma w drodze), 'zgaszona' (nie jeździ). Przy 'zajeta' świecą też strzałki na kei. Woła klej toru. */
    maszty(stanLamp) { U.maszt.value.fromArray(BARWY_MASZTU[stanLamp] ?? BARWY_MASZTU.zgaszona); STRZALKI.cel = stanLamp === 'zajeta' ? 1 : 0; },
    /** Powierzchnie na treść: [{ modul, s, siatka, lista }] dla modułu propagandy; `s` — środek modułu na ringu. */
    ekrany() { const w = []; for (const q of lewa.odcinki) for (let k = q.przesla[0]; k <= q.przesla[1]; k++) lewa.moduly(k, (id, s) => { const m = moduly.get(id); if (m?.ekrany) w.push({ modul: id, odcinek: q.id, s, siatka: m.ekrany.siatka, lista: m.ekrany.lista }); }); return w; },
    /** `f(k0, k1, dodaj(nazwa, s))` — doki i bramy przęseł, które mają rzucić cień. */
    ustawPrzeslaCienia(f) { przeslaOknaCienia = f; },
    przygotuj: (renderer) => cien.przygotuj(renderer),
    dispose() { poklad.dispose(); for (const q of rysunki) q.mesh.geometry.dispose(); for (const m of Object.values(mat)) m.dispose(); obrecze.dispose(); lampki.dispose(); drzewa?.dispose(); cien.dispose(); } };
}
