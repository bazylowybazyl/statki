// Obraz kolei w mieście A (src/3d/tor21 z trasą z siecią) bez karty: rozstawienie części zgodne z drogą rdzenia, styki szyn i rur, okna widoczności, windy, goście kolejki, iglica zejścia,
// cienie na pokładzie, budżet, pamięć, WGSL i zero pipeline'ów w biegu. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkty 5, 6, 12 i 16. Warsztat jak w `tor21Obraz.test.mjs`.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { ustawPrzerwe21 } from '../src/game/tor21/przerwa21.js';
import { utworzTraseSieci21 } from '../src/game/tor21/siec21.js';
import { WYRZUT_PORT, szynaPortu } from '../src/game/tor21/tunelA21.js';
import { KLAPA_KOLEJKI, Z_TORU } from '../src/game/tor21/trasa21.js';
import { wczytajZestaw21, zSiecia21 } from '../src/3d/tor21/zestaw21.js';
import { wczytajTor21 } from '../src/3d/tor21/tor21.js';
import { OSWIETLENIE, POLA, TRYB } from '../src/3d/tor21/rozklad21.js';
import { OKRES_DROGI, STREFA } from '../src/game/tor21/miejscaSieci21.js';
import { PROFILE_ZJAZDU, nachylenieZjazdu, zZjazdu } from '../src/game/ringStocznia/lewa21.js';
import { POL_STATKU } from '../src/okrety-szkielet/naped/kolejkaToru.js';
import { wygnijPunkt } from '../src/3d/tor21/luk21.js';
import { WARIANT_INSTANCJI } from '../src/3d/rozgrzewka.js';

globalThis.self ??= globalThis;
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }, SLONCE = { x: 5.9e7, y: 2.4e7 }, PLANETY = { Ziemia: 6371000, 'Planeta 21': 5675000 };
async function kolej(R, zestaw = null) {
  const plan = planOrbity21({ x: 3e6, y: -2e6, R }, { x: SLONCE.x + 3e6, y: SLONCE.y + 2e6 }, HALA), o = plan.orbita, S = plan.srodek; ustawPrzerwe21(o); o.tunelA = true;
  const trasa = utworzTraseSieci21(o), kat = o.kat - .18, e = .857, slonce = uniform(new T.Vector3(Math.cos(kat + 1.1) * Math.cos(e), Math.sin(kat + 1.1) * Math.cos(e), Math.sin(e)));
  const Z = zestaw ?? await wczytajZestaw21({ siec: true }), stany = { kolej: 0 }, lewa = { stan: { sektor: -8 }, kolej: () => { stany.kolej++; } };
  const t = await wczytajTor21({ trasa, uklad: { srodekRingu: S, poczatek: { x: S.x + 9e5, y: S.y - 7e5 } }, slonce, tarcza: { x: SLONCE.x + 3e6, y: SLONCE.y + 2e6 }, zestaw: Z, lewa });
  const punkt = (s, bok, z) => { const a = o.kat - s / o.r, r = o.r + bok; return { x: S.x + r * Math.cos(a), y: S.y + r * Math.sin(a), z }; };
  /** Kamera w (s, bok, z) patrzy na `na`. */
  const kadr = (z, na, czas = 20) => { const A = punkt(...z), B = punkt(...na), d = [B.x - A.x, B.y - A.y, B.z - A.z], n = Math.hypot(...d); t.pojazdy(czas); t.pozycja(A, czas, true, { przod: d.map((v) => v / n), fov: 50, aspect: 16 / 9, wiersze: 1080 }); return A; };
  /** Kadr za platformą w drodze `u` odcinka `q`: oko 3,2 km za nią, pod stropem. */
  const zaPlatforma = (q, u, { czas = 20, v = 2000, jedzie = true } = {}) => { const p = q.poza(u, 0, 0, {}), d = q.zwrot * 3235, w = {}, w2 = {}; q.os(u - 3235, w); q.os(u, w2); t.gracz(q.s0 + u, 1, p, jedzie, v); const strop = Math.min(560, q.strop(u - 3235)); void d; return kadr([q.naRing(u - 3235), q.bok(u - 3235), w.z + strop * Math.cos(w.kat)], [q.naRing(u), q.bok(u), w2.z + 40], czas); };
  return { t, Z, o, S, K: o.krok, trasa, siec: trasa.siec, M: t.rozklad.SIEC.M, SIEC: t.rozklad.SIEC, kadr, zaPlatforma, punkt, stany, slonce };
}
const Q = await kolej(PLANETY.Ziemia), { t, o, K, siec, M, SIEC } = Q, L = t.rozklad.L, STACJE = siec.stacje, POLACZONE = zSiecia21(JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url))));
/** Koniec elementu (−1 albo 1) w metrach od środka ringu, na wysokości `y`, `z` przekroju: to samo, co policzy karta. */
function koniec(R, e, strona, y = 0, z = 0) {
  const b = R.t.rozklad.LUK.bufor, k = e.gieta * 8, m = e.gieta >= 0 ? { x: e.x, y: e.y, z: e.z, kurs: e.kurs, roll: b[k], skret: b[k + 1], ky: b[k + 2], kz: b[k + 3], kat: b[k + 4] } : { x: e.x, y: e.y, z: e.z, kurs: e.kurs, roll: 0, skret: 0, ky: -1 / R.o.r, kz: 0, kat: 0 };
  return wygnijPunkt(m, [strona * e.c.dlugosc / 2 * Math.abs(e.skala) * (e.gieta < 0 && e.osw ? 1 + (y + e.bok) / R.o.r : 1), y, z], [0, 0, 0]);
}
const odleglosc = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const wszystkie = () => [...L.pelne, ...L.pelneP, ...[...L.lustra].map(([id, q]) => [id, q.pelneP])];
/** Rekordy części o nazwie pasującej do wzoru, ze wszystkich poziomów. */
function rekordy(wzor) {
  const w = [], pule = [null, new Map(), new Map()]; for (const e of [...Object.values(M.elementy).flat(), ...M.przesla.flatMap((p) => p.czesci.map((c) => ({ c })))]) for (const p of [1, 2]) if (e.c.pula[p]) pule[p].set(e.c.pula[p][0], e.c.id);
  for (const [id, l] of wszystkie()) if (wzor.test(id)) for (let i = 0; i < l.ile; i++) w.push({ id, poziom: 0, d: l.d.slice(i * POLA, (i + 1) * POLA) });
  for (const [p, l] of [[1, L.sredni], [1, L.sredniP], [2, L.daleki], [2, L.dalekiP]]) for (let i = 0; i < l.ile; i++) { const d = l.d.slice(i * POLA, (i + 1) * POLA), id = pule[p].get(d[8]); if (id && wzor.test(id)) w.push({ id, poziom: p, d }); }
  return w;
}

test('zestaw: kolej w mieście A dokłada swoje części, zastępuje cztery dawne i nic jej nie brakuje; bez niej wczytuje się dokładnie dzisiejszy zestaw', async () => {
  assert.deepEqual(M.braki, []); for (const id of ['brama-srodek', 'wyrzutnia-wregi', 'szyny-zejscie-boczne', 'zejscie-widelki-180', 'zejscie-sierpy-176', 'platforma-aquila', 'platforma-pancernik']) assert.ok(!Q.Z.czesci.has(id), `${id} leży w pamięci niepotrzebnie`);
  for (const id of ['brama-srodek-otwarta', 'szyny-odkryte', 'komora-niska-a', 'winda-gracza-pomost', 'tunel-akwedukt-nawa']) assert.ok(Q.Z.czesci.has(id), id); assert.ok(POLACZONE.czola.brama.czesci.includes('brama-srodek-otwarta'));
  for (let n = 160; n < 192; n++) { const w = POLACZONE.przesla[n]; assert.ok(w[0] === 'szyny-odkryte' && w.includes('szyny-zejscie'), `przęsło ${n}`); if (n > 161) assert.ok(w.includes('szyny-powrot'), `przęsło ${n}: pasy od planety zostają`); }
  const S = JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url))), bez = await wczytajZestaw21(); assert.deepEqual([...bez.czesci.keys()].filter((id) => S.czesci[id]).sort(), Object.keys(S.czesci).sort()); assert.ok(![...bez.czesci.keys()].some((id) => S.lewa.czesci[id] && !S.czesci[id]));
  assert.ok((await wczytajZestaw21({ siec: true, platforma: 'platforma-aquila' })).czesci.has('platforma-aquila'));
});

test('szyny na pokładzie, w zjazdach i na rampie portu stykają się bez uskoku i leżą pod drogą rdzenia, na obu planetach', async () => {
  for (const [planeta, promien] of Object.entries(PLANETY)) {
    const R = promien === PLANETY.Ziemia ? Q : await kolej(promien, null), { M: m, siec: s, SIEC: Si } = R;
    for (const [nr, g] of Si.grupy.entries()) for (const [ktora, lista] of [['gracza', g.szyny], ['kolejki', g.szynyKolejki]]) {
      const w = [...lista].sort((a, b) => a.s - b.s), nazwa = `${planeta}, ${g.q.id}, szyna ${ktora}`; let przerw = 0; assert.ok(w.length > 15, nazwa);
      for (let i = 1; i < w.length; i++) { const d = odleglosc(koniec(R, w[i - 1], 1), koniec(R, w[i], -1)); if (d > 1900) { przerw++; continue; } assert.ok(d < .6, `${nazwa}: uskok ${d.toFixed(2)} m w ${w[i].s | 0}`); }
      assert.equal(przerw, ktora === 'gracza' ? g.q.windy.length - (nr ? 0 : 1) + (nr ? 0 : 0) : 0, `${nazwa}: przerwy tylko na windy`);
      if (ktora === 'gracza') for (const e of w) { const p = s.stacje[nr].poza(e.s, 0, 0, {}), d = Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z); assert.ok(d < 4.2, `${nazwa}: ${d.toFixed(1)} m od drogi platformy w ${e.s | 0}`); }
    }
    for (const g of Si.grupy) { const w = g.rury.filter((e) => /^rura-(a|b|port|arkada)/.test(e.id)).sort((a, b) => a.s - b.s); for (let i = 1; i < w.length; i++) for (const [y, z] of [[0, 0], [900, -300], [-900, 600]]) assert.ok(odleglosc(koniec(R, w[i - 1], 1, y, z), koniec(R, w[i], -1, y, z)) < 3, `${planeta}, ${g.q.id}: rury rozchodzą się w ${w[i].s | 0}`); }
    const r = m.elementy.rampa.filter((e) => e.id === 'szyny-rampa-gieta').sort((a, b) => a.s - b.s); assert.ok(r.length > 55 && r[0].s < 9500); for (let i = 1; i < r.length; i++) assert.ok(odleglosc(koniec(R, r[i - 1], 1), koniec(R, r[i], -1)) < .6, `${planeta}: rampa portu w ${r[i].s | 0}`);
    for (const e of r) assert.ok(Math.abs(e.z - szynaPortu((R.o.kat - Math.atan2(e.y, e.x)) * R.o.r, m.dlRampy)) < .1); assert.ok(Math.abs(koniec(R, r.at(-1), 1)[2] - Z_TORU) < .2 && Math.abs(r.at(-1).s + 236.5 * m.dlRampy / 13835.4 - m.stopa) < .5, 'rampa kończy się na torze głównym');
    if (R !== Q) R.t.dispose();
  }
});

test('tor główny pod miastem ma szynę i ściany w każdym miejscu od rampy portu do Bramy, a komory stoją dokładnie w swoich przęsłach', () => {
  const p = M.przesla; for (let i = 1; i < p.length; i++) assert.ok(Math.abs(p[i].s - K / 2 * p[i].skala - p[i - 1].s - K / 2 * p[i - 1].skala) < .01, `dziura w torze głównym przy ${p[i].s | 0}`); assert.ok(Math.abs(p.at(-1).s + K / 2 - 160 * K) < .01);
  const komory = M.elementy.pod.filter((e) => /^komora-(niska|wysoka)-/.test(e.id)); for (const q of p) { if (q.s < M.stopa) continue; assert.ok(q.czesci.some((c) => c.rodzaj === 'szyny'), `szyna w ${q.s | 0}`); assert.equal(q.czesci.length > 1, !q.komora, `ściany w ${q.s | 0}`); if (q.komora) assert.equal(komory.filter((e) => Math.abs(e.s - q.s) < 1).length, 1, `hala komory w ${q.s | 0}`); }
  assert.equal(komory.length, 7 + 5 * 6); for (const q of p) assert.ok(q.zestaw > 0 && q.zestaw <= 15);
});

const KRES = o.przerwa.od * K;
test('budżet: w rurach, komorach i tunelu do 1,5 mln trójkątów i 42 rysunków, na pokładzie do 1,2 mln i 45, żadna lista się nie przepełnia', () => {
  const naj = { tunel: [0, 0], poklad: [0, 0] }, gdzie = {}; const mierz = (nazwa, opis) => { assert.equal(t.stan.brak, 0, `${opis}: brak miejsca na listach`); const czola = t.siatki.filter((m) => m.visible && /tor:(brama|klif)/.test(m.name)).length; for (const k of [0, 1]) { const v = k ? t.stan.rysunki - czola : t.stan.trojkaty;      // Brama i Klif na horyzoncie są w tym kadrze już dziś
      if (v > naj[nazwa][k]) { naj[nazwa][k] = v; gdzie[nazwa + k] = opis; } } };
  for (const q of STACJE) { for (let u = q.dane.slot0; u < Math.min(q.dl, KRES - 95000); u += 1700) { Q.zaPlatforma(q, u); mierz(SIEC.NAD.pod ? 'tunel' : 'poklad', `${q.id} km ${(u / 1000).toFixed(1)}`); } }
  for (let u = 40000; u < KRES - 95000; u += 9000) { Q.zaPlatforma(siec.glowny, u); mierz('tunel', `tor główny km ${u / 1000 | 0}`); }
  for (let u = siec.powrot.uTunelu + 95000; u < siec.powrot.dl; u += 4000) { Q.zaPlatforma(siec.powrot, u); if (SIEC.NAD.pod) mierz('tunel', `powrót ${u / 1000 | 0}`); }
  if (process.env.WYPISZ) console.log(JSON.stringify([naj, gdzie]));
  assert.ok(naj.tunel[0] < 1.5e6 && naj.tunel[1] <= 42, `tunel ${naj.tunel} (${gdzie.tunel0}; ${gdzie.tunel1})`); assert.ok(naj.poklad[0] < 1.2e6 && naj.poklad[1] <= 45, `pokład ${naj.poklad} (${gdzie.poklad0}; ${gdzie.poklad1})`);
});

/** Pełna kolejka odcinka `q` na miejscach przed czołem, w kolejności z rdzenia od numeru `od`, i statek, który właśnie zjeżdża. */
function pelnaKolejka(q, od) {
  const G = t.rozklad.goscie, MIX = ['liniowiec', 'jacht', 'kurier', 'jacht', 'niszczyciel', 'kurier', 'liniowiec', 'jacht', 'fregata', 'kurier', 'jacht', 'liniowiec', 'kurier'], PR = PROFILE_ZJAZDU.kolejki, g = (rodzaj, s, z = -410, kat = 0) => ({ rodzaj, s, y: 4700, z, kat, v: 0, zwrot: 1, swieci: true, pusta: false });
  G.length = 0; let p = q.front; for (let i = 0; i < q.stale; i++) { const r = MIX[(od + i) % 13], pol = POL_STATKU[r]; G.push(g(r, p - pol)); p -= 2 * pol + 60; } G.push(g(MIX[(od + 12) % 13], q.front + 1200, zZjazdu(PR, 1200), Math.atan(nachylenieZjazdu(PR, 1200))));
}
test('budżet z pełną kolejką: zjazd z każdego odcinka mieści się w 1,2 mln trójkątów, a pełne modele za łukiem portalu wracają przed wjazdem', () => {
  const naj = {}; for (const q of STACJE.slice(0, 5)) for (const od of [1, 2, 3, 8]) { pelnaKolejka(q.dane, od); for (let u = q.dane.slot0; u < q.dane.wykop[1] + 3200; u += 1100) { Q.zaPlatforma(q, u); if (SIEC.NAD.pod) continue; assert.equal(t.stan.brak, 0); const czola = t.siatki.filter((m) => m.visible && /tor:(brama|klif)/.test(m.name)).length; naj[q.id] = Math.max(naj[q.id] ?? 0, t.stan.trojkaty); assert.ok(t.stan.trojkaty < 1.2e6 && t.stan.rysunki - czola <= 45, `${q.id}, kolejka ${od}, km ${(u / 1000).toFixed(1)}: ${t.stan.trojkaty} trójkątów, ${t.stan.rysunki - czola} rysunków`); } }
  t.rozklad.goscie.length = 0; if (process.env.WYPISZ) console.log(JSON.stringify(naj));
  // tuż przed licem rura ma już zwykłe progi, więc wjazd pod łuk niczego nie przełącza; 9 km wcześniej jej dalsza część jest uproszczona
  const q = STACJE[0], ile = (u) => { Q.zaPlatforma(q, u); const r = rekordy(/^rura-(a|b|port)/).filter((w) => w.d[4] + E().s0 - STREFA.gracz > E().s), n = (p) => new Set(r.filter((w) => w.poziom === p).map((w) => Math.round(w.d[4]))).size; return [n(0), n(1)]; }, daleko = ile(q.dane.wykop[1] - 5000), przed = ile(q.dane.wykop[1] + 3200); assert.ok(daleko[0] <= 3 && daleko[1] >= 12 && przed[0] >= 14 && przed[1] === 0, `${daleko} → ${przed}`);
});

test('okna: z pokładu nie rysuje się nic spod niego poza rurą za portalem, z rury i tunelu nie widać odkrytego toru, a przez portal Bramy widać oba', () => {
  t.gracz(null); Q.kadr([-15000, -300, 1800], [-14110, 2900, 0]); assert.equal(rekordy(/^(tunel|komora)/).length, 0); assert.ok(rekordy(/^(wykop|portal|winda|szyny-poklad|szyny-rampa|szyna-kolejki)/).length > 20); assert.equal(Q.stany.kolej, 1, 'pokład wie, że szyny leżą');
  Q.kadr([20000, 4200, -3050], [25000, 4200, -3400]); assert.ok(SIEC.NAD.rura === 0 && E().podMiastemA && E().zamknieteA); assert.ok(rekordy(/^rura/).length > 15); assert.equal(rekordy(/^(wykop|winda|portal)/).length, 0); assert.equal(L.wstega.ile, 0); assert.equal(rekordy(/^(brama|zejscie|grzbiet)/).length, 0);
  Q.kadr([120000, 0, -3050], [125000, 0, -3400]); assert.ok(SIEC.NAD.glowny); const s = rekordy(/^(tunel-tn|komora-(niska|wysoka)-)/).map((q) => q.d[4] + E().s0), dal = 60000; for (let x = 121000; x < 120000 + dal; x += K / 2) assert.ok(s.some((v) => Math.abs(v - x) <= K / 2 + 2), `dziura w ścianach tunelu w km ${x / 1000}`);
  Q.kadr([296000, 0, -3050], [303000, 0, -3300]); assert.ok(!E().zamknieteA && rekordy(/^tunel-tn/).length > 2); assert.ok([...L.pelne].some(([id, l]) => id === 'brama-srodek-otwarta' && l.ile) && [...L.pelne].some(([id, l]) => id.startsWith('zejscie') && l.ile), 'przez portal widać Bramę i zejście'); assert.equal(rekordy(/^wyrzutnia/).length, 0);
  Q.kadr([330000, 0, -3000], [326000, 0, -3200]); assert.ok(SIEC.NAD.portal && rekordy(/^tunel-tn/).length > 5, 'z odkrytego toru widać tunel przez portal'); Q.kadr([600000, 0, -3000], [605000, 0, -3200]); assert.equal(rekordy(/^(tunel-tn|komora|rura)/).length, 0);
  // M1: krótka rura otwiera się na komorę, więc widać ją już z wykopu
  Q.zaPlatforma(STACJE[1], 88000); assert.ok(!SIEC.NAD.pod && rekordy(/^komora-wysoka/).length > 1 && rekordy(/^szyny-tunel-tn/).length > 2, 'komora M1 z wykopu');
  // z komory M1 w tył widać przez krótką rurę portal i wykop, a przez okna rury pod portem — nawę z szyną powrotu
  Q.kadr([93500, 0, -3055], [92500, 3000, -2900]); assert.ok(rekordy(/^(portal|wykop)/).length >= 2, 'portal M1 z komory'); Q.kadr([33000, 4200, -3055], [33500, 3200, -3200]); assert.ok(SIEC.NAD.rura === 0 && rekordy(/^tunel-tn-(przy-rampie|boczne|nawa)/).length > 0 && rekordy(/^szyny-rampa-gieta/).length > 5, 'nawa za oknami'); Q.kadr([10000, 4200, -3055], [10500, 3200, -3200]); assert.equal(rekordy(/^tunel-tn/).length, 0);
  // rampa portu wystaje w kanale, a pod dno zagląda się tylko przez jej otwory
  Q.kadr([15000, 0, 400], [24600, 0, -300]); assert.ok(rekordy(/^(szyny-rampa-gieta|rampa-obudowa)/).length > 40); Q.kadr([22500, 0, 600], [19200, 0, -2700]); assert.ok(rekordy(/^tunel-tn-boczne/).length > 1); Q.kadr([60000, 0, 600], [70000, 0, 0]); assert.equal(rekordy(/^tunel/).length, 0);
});
const E = () => t.rozklad.oko;

test('pylony w komorach: walec na wierzchu dotyka spodu szyny, także tam, gdzie szyna schodzi stromo', () => {
  const P = POLACZONE.siec.podpory, D = M.drogi; let ile = 0;
  for (const e of M.elementy.pod) { const d = P[e.id]; if (!d) continue; const g = D.get(e.grupa), f = e.id === 'podpora-szyny' ? g.os : g.kolejka, a = [0, 0], b = [0, 0]; f(e.s, a); f(e.s + 1, b); const kat = Math.atan(b[1] - a[1]), srodek = e.z + e.skala - d.walek, spod = a[1] - d.spod / Math.cos(kat); ile++;
    // odległość osi walca od pochyłego spodu szyny, mierzona w poprzek: promień walca, wpuszczonego najwyżej na 6 m
    const wPoprzek = (spod - srodek) * Math.cos(kat); assert.ok(wPoprzek > d.walek - 8 && wPoprzek < d.walek + 1, `${e.id} w ${e.s | 0}: ${wPoprzek.toFixed(1)} m przy promieniu ${d.walek}`); }
  assert.ok(ile > 30, `pylonów ${ile}`);
});

test('światło: szyna i okręt w komorach dostają tyle samo co w tunelu, bo środkowa lampa wisi nad torem w każdym zestawie', () => {
  const U = t.uniformy.linie, A = U.a.array, B = U.b.array, C = U.c.array, tlo = U.tlo.array, n = A.length / tlo.length;
  /** Natężenie na wierzchu szyny głównej (bok 350 m, 490 m pod osią) z linii zestawu `z`: ten sam wzór co w `materialToru.js`. */
  const naSzynie = (z) => { let e = tlo[z - 1].x * .88; for (let i = (z - 1) * n; i < z * n; i++) { if (!(B[i].w > 0)) continue; const dy = A[i].x - 350, dz = A[i].y + 490, dl = Math.max(1, Math.hypot(dy, dz)), ku = Math.hypot(A[i].z, A[i].w) > .3 ? Math.max(-(A[i].z * dy + A[i].w * dz) / dl, 0) : .64, g = dl * Math.max(C[i].w, 0); e += B[i].x * B[i].w * ku * (Math.max(dz / dl, 0) + .03) / (Math.max(dl, B[i].w * .55) * 2) / (g * g + 1); } return e; };
  const tunel = naSzynie(M.ZS.tunel); assert.ok(tunel > .25 && tunel < .7, `tunel ${tunel}`); for (const k of ['niska', 'wysoka', 'nawa']) { const e = naSzynie(M.ZS[k]); assert.ok(Math.abs(e / tunel - 1) < .25, `${k}: ${e.toFixed(2)} wobec ${tunel.toFixed(2)} w tunelu`); } assert.ok(naSzynie(M.ZS.rura) > .1);
});

test('windy: klapy i pomost idą za migawką, bezczynne trzymają szynę całą, a zajezdnia żyje z zegara', () => {
  const S0 = STACJE[0].s0, w = M.windy[0], pom = () => rekordy(/^winda-gracza-pomost/).map((q) => q.d[2]), kl = () => rekordy(/^winda-gracza-klapa/).filter((q) => Math.abs(q.d[4] - STREFA.gracz + E().s0 - w.s) < 1).map((q) => Math.hypot(q.d[0] + E().x0, q.d[1] + E().y0) - o.r).sort((a, b) => a - b); let czas = 100; t.gracz(null);
  const klatki = (stan, n = 240) => { t.winda(stan === null ? null : [S0 + w.postoj, 2900, stan]); for (let i = 0; i < n; i++) Q.kadr([-15500, 1500, 2500], [-14100, 2900, -800], czas += 1 / 60); };
  klatki(null); const zamkniete = kl(); assert.equal(zamkniete.length, 4); assert.equal(pom().length, 0, 'zamknięta winda nie ma pomostu na górze'); klatki(.5); assert.ok(pom().length === 1 && pom()[0] < -100 && pom()[0] > -1100); klatki(1); assert.ok(Math.abs(pom()[0]) < 1e-6);
  for (const r of rekordy(/^winda-gracza-klapa/)) assert.ok(r.d[5] === 0 && Math.abs(r.d[2]) <= 26, 'skrzydło leży płasko pod płytą'); const otwarte = kl(); assert.ok(zamkniete.every((v, i) => Math.abs(Math.abs(otwarte[i] - v) - (i === 0 || i === 3 ? 262 : 522)) < 263 && otwarte[i] !== v), 'skrzydła rozjeżdżają się na boki'); t.winda(null);
  // M2 ma dwie windy: dalsza trzyma pomost na górze, więc szyna nie ma przerwy pod przejeżdżającą platformą
  t.gracz(null); for (let i = 0; i < 600; i++) Q.kadr([104000, 800, 1500], [115000, 2900, -500], czas += 1 / 60); assert.equal(pom().length, 1); assert.ok(Math.abs(rekordy(/^winda-gracza-pomost/)[0].d[4] - STREFA.gracz + E().s0 - M.windy.filter((q) => q.q.id === 'M2')[1].s) < 1);
  // zajezdnia: w pełnym cyklu winda i wywozi, i zwozi platformę
  const z = new Set(); for (let i = 0; i < 80; i++) { Q.kadr([10000, 3000, 1500], [12000, 5000, -800], 1000 + i); for (const q of rekordy(/^winda-statkow-pomost/)) z.add(Math.round(q.d[2] / 100)); } assert.ok(z.has(0) && z.has(-11) && z.size >= 3, [...z].join());
});

test('klapa w dnie kanału: zamknięta zakrywa cały otwór i widać ją z kanału i z tunelu, otwarta chowa się w dnie i się nie rysuje', () => {
  const s0 = KLAPA_KOLEJKI.przeslo * K + KLAPA_KOLEJKI.od, s1 = KLAPA_KOLEJKI.przeslo * K + KLAPA_KOLEJKI.do, zKanalu = [[s0 - 3000, 0, -300], [s0 + 600, 0, -2700]], zTunelu = [[s0 - 3000, 0, -3300], [s0 + 600, 0, -2900]], pud = POLACZONE.czesci['klapa-kolejki'].poziomy[0].prostokat; t.gracz(null);
  /** Skrzydła jako odcinki wzdłuż toru [od, do], z ustawienia, które dostaje karta: Y modelu biegnie od szwu w głąb kieszeni. */
  const skrzydla = () => rekordy(/^klapa-kolejki/).filter((r) => r.poziom === 0).map(({ d }) => { const X = d[0] + E().x0, Y = d[1] + E().y0, s = (o.kat - Math.atan2(Y, X)) * o.r, wzdluz = -(Math.sin(d[3]) * Math.sin(o.kat - s / o.r) + Math.cos(d[3]) * Math.cos(o.kat - s / o.r)); assert.ok(Math.abs(Math.abs(wzdluz) - 1) < 1e-6 && Math.hypot(X, Y) - o.r < 1); return [s + wzdluz * pud[1], s + wzdluz * pud[4]].sort((a, b) => a - b).concat(d[2]); }).sort((a, b) => a[0] - b[0]);
  for (const kadr of [zKanalu, zTunelu]) { t.klapaKolejki(0); Q.kadr(...kadr); let w = skrzydla(); assert.equal(w.length, 4); assert.ok(w[0][0] < s0 + 2 && w[3][1] > s1 - 2, `zakrywa ${w[0][0] - s0}…${w[3][1] - s1}`); for (let i = 1; i < 4; i++) assert.ok(Math.abs(w[i][0] - w[i - 1][1]) < 3, 'szpara między skrzydłami');
    t.klapaKolejki(.5); Q.kadr(...kadr); w = skrzydla(); const srodek = (s0 + s1) / 2; assert.ok(w.every((q) => q[0] > srodek + 100 || q[1] < srodek - 100), 'skrzydła rozjeżdżają się na boki'); t.klapaKolejki(1); Q.kadr(...kadr); assert.equal(rekordy(/^klapa-kolejki/).length, 0); }
});

test('goście kolejki: stoją na swojej szynie w świetle pokładu, na zjeździe są pochyleni i za licem portalu biorą światło rury; winda statków podaje im pomost', () => {
  const G = t.rozklad.goscie, g = (s, z, kat = 0, rodzaj = 'jacht') => ({ rodzaj, s, y: 4700, z, kat, v: 500, zwrot: 1, swieci: true, pusta: false }), q = STACJE[0].dane, x = q.wykopKolejki[1] + 900, w = {}, os = M.drogi.get(q).kolejka, p = [0, 0]; os(x, p); const p2 = [0, 0]; os(x + 1, p2);
  G.length = 0; G.push(g(q.front - 282, -410), g(x, p[1], Math.atan(p2[1] - p[1]), 'kurier')); t.gracz(null); Q.kadr([q.front - 1500, 4300, 300], [q.front + 3000, 4700, -1500], 200); const l = [L.pelne.get('platforma-jacht'), L.pelneP.get('platforma-jacht')].find((r) => r.ile), a = l.d.slice(0, POLA), osw = (d) => Math.floor((d[15] + .5) / OSWIETLENIE.krok);
  assert.ok(osw(a) === OSWIETLENIE.poklad && Math.abs(a[4] + E().s0 - STREFA.kolejka - q.front + 282) < .3 && Math.abs(a[2] + 410) < 1e-3); assert.ok(a[13] >= TRYB.wiraz, 'światło i cień biorą miejsce z bufora'); void w;
  const statki = [...L.pelne, ...L.pelneP].filter(([id, r]) => id === 'platforma-kurier' && r.ile); if (statki.length) { const d = statki[0][1].d; assert.equal(osw(d), OSWIETLENIE.portal); assert.ok(d[2] < -900); }
  // światło cewek biegnie po małej szynie, a cień kładzie się na płycie po stronie przeciwnej do Słońca
  assert.ok(Array.from({ length: L.swiatlo.ile }, (_, i) => L.swiatlo.d.slice(i * POLA, i * POLA + POLA)).some((d) => d[14] === 1 && Math.abs(d[5]) < 3000 && d[4] > STREFA.kolejka - 1e5)); const c = Array.from({ length: L.swiatlo.ile }, (_, i) => L.swiatlo.d.slice(i * POLA, i * POLA + POLA)).filter((d) => d[15] === 3); assert.ok(c.length >= 3, `cieni ${c.length}`);
  for (const d of c) { const bok = Math.hypot(d[0] + E().x0, d[1] + E().y0) - o.r, sl = SIEC.slonce; assert.ok(Math.abs(d[2] + 842) < 30); const szyna = bok > 3800 ? 4700 : 2900; assert.ok(Math.sign(bok - szyna) === -Math.sign(sl.bok) || Math.abs(bok - szyna) < 60, `cień na boku ${bok | 0}`); }
  // statek z windy: pomost jedzie razem z nim, a potem zostaje na górze
  G.length = 0; for (let i = 0; i < 240; i++) { G.length = 0; const h = Math.min(0, -1100 + i * 5); G.push(g(q.winda2, -410 + h)); Q.kadr([q.winda2 - 900, 3900, 300], [q.winda2 + 400, 4700, -900], 300 + i / 60); if (i > 40 && i < 200) { const m = rekordy(/^winda-statkow-pomost/).filter((r) => Math.abs(r.d[4] + E().s0 - STREFA.kolejka - q.winda2) < 1); assert.ok(m.some((r) => Math.abs(r.d[2] - h) < 1), `pomost przy ${h}`); } }
  G.length = 0;
});

test('platforma gracza: na pokładzie, w portalu, w komorze i w tunelu świeci na nią to, co jest wokół; palce zostają ruchome, a fala biegnie po jej szynie', () => {
  const q = STACJE[0], lista = [L.pelne.get('platforma-atlas'), L.pelneP.get('platforma-atlas')], rek = () => lista.find((l) => l.ile).d.slice(0, POLA), osw = (d) => Math.floor((d[15] + .5) / OSWIETLENIE.krok), nr = (d) => Math.floor((d[15] % OSWIETLENIE.krok + .5) / 8) % 16, b = () => t.rozklad.LUK.bufor.slice(0, 8);
  Q.zaPlatforma(q, q.dane.slot0); let d = rek(); assert.ok(osw(d) === OSWIETLENIE.poklad && d[14] === 0 && Math.abs(b()[5] - 2900) < .01); assert.ok(Math.abs(t.uniformy.gracz.value.x - (q.dane.slot0 - E().s0 + STREFA.gracz)) < .01);
  Q.zaPlatforma(q, q.dane.wykop[1]); d = rek(); assert.ok(osw(d) === OSWIETLENIE.portal && nr(d) > 0 && Math.abs(d[10] + E().s0 - STREFA.gracz - q.dane.wykop[1]) < .3, 'lico portalu jedzie z rekordem'); assert.ok(Math.abs(b()[4]) > .3, 'pochylenie w buforze');
  const zRury = nr(d); Q.zaPlatforma(q, 50000); d = rek(); assert.ok(osw(d) === OSWIETLENIE.zwykle && nr(d) > 0 && nr(d) !== zRury && b()[7] > 1e5); Q.zaPlatforma(siec.glowny, 200000); d = rek(); assert.ok(d[13] === TRYB.prosto && nr(d) > 0 && Math.abs(d[2] - Z_TORU) < .01);
  // powrót: pod prąd toru głównego, a na rampie nad dnem kanału jego światło
  Q.zaPlatforma(siec.powrot, siec.powrot.dl - 40000); d = rek(); assert.ok(d[14] === -.5 && t.uniformy.zwrot.value === -1); Q.zaPlatforma(siec.powrot, siec.powrot.dl - 1000); d = rek(); assert.equal(d[15] % 8, 6);
  t.iglicaPortu(1); for (const [w, u] of [[q, -12500], [q, 5000], [q, 50000], [siec.glowny, 150000], [siec.powrot, siec.powrot.dl - 60000], [siec.powrot, siec.powrot.dl - 6000], [siec.powrot, 20000]]) { Q.zaPlatforma(w, u); const f = Array.from({ length: L.swiatlo.ile }, (_, i) => L.swiatlo.d.slice(i * POLA, i * POLA + POLA)).filter((r) => r[15] < .5 && r[14] === 0 && Math.abs(r[5]) < 1300); assert.ok(f.length >= 1, `${w.id} ${u}: cewki pod platformą`); } t.iglicaPortu(0);
});

test('iglica zejścia: podniesiona jest dzisiejszą szyną, opuszczona znika w szynie głównej, a ramiona odsuwają się od drogi platformy', () => {
  t.gracz(null); const oko = [330000, 0, -2000], na = [345000, 0, -3400], ile = () => rekordy(/./).length && [...L.pelne, ...L.pelneP].filter(([id]) => id === 'szyny-zejscie').reduce((s, [, l]) => s + l.ile, 0);
  t.iglicaZejscia(1); Q.kadr(oko, na); const pelna = ile(); const stale = [...L.pelne, ...L.pelneP].filter(([id]) => id === 'szyny-zejscie').flatMap(([, l]) => Array.from({ length: l.ile }, (_, i) => l.d[i * POLA + 13])); assert.ok(stale.every((v) => v === TRYB.rampa));
  t.iglicaZejscia(.4); Q.kadr(oko, na); assert.equal(ile(), pelna); t.iglicaZejscia(0); Q.kadr(oko, na); assert.ok(pelna - ile() >= 8, `${pelna} → ${ile()}`);
  for (const e of M.elementy.ramiona) { const p = e.c.pudlo; let naj = Infinity; for (const x of [p[0], p[3]]) for (const y of [p[1], p[4]]) { const q = wygnijPunkt({ x: e.x, y: e.y, z: e.z, kurs: e.kurs, roll: 0, skret: 0, ky: 0, kz: 0, kat: e.kat }, [x, y, 0], [0, 0, 0]); naj = Math.min(naj, Math.abs(Math.hypot(q[0], q[1]) - o.r)); } assert.ok(e.ruchome ? naj > 1000 : naj < 700, `ramię w ${e.s | 0}: ${naj | 0} m od osi`); }
  t.iglicaZejscia(1); Q.kadr(oko, na); assert.equal(ile(), pelna);
});

test('pamięć: kolej w mieście A dokłada na kartę do 32 MB siatek, z pulami do 45; Brama i widełki, które coś zastępują, liczą się różnicą', async () => {
  const bez = await wczytajZestaw21(), waga = (Z) => { let siatki = 0, pule = 0; for (const c of Z.czesci.values()) { for (const g of new Set([...(c.czolo ? c.poziomy : [c.poziomy[0]]), c.szklo, ...c.ekrany.map((e) => e.siatka)].filter(Boolean))) siatki += g.n * 28 + g.idx.byteLength; if (!c.czolo) for (const g of [c.poziomy[1], c.poziomy[2], c.fala].filter(Boolean)) pule += g.idx.length * 24; } return [siatki / 1048576, pule / 1048576]; };
  const [s1, p1] = waga(await wczytajZestaw21({ siec: true })), [s0, p0] = waga(bez), siatki = s1 - s0, pule = p1 - p0;
  assert.ok(siatki < 32 && siatki + pule < 45, `siatki +${siatki.toFixed(1)} MB, pule +${pule.toFixed(1)} MB`); if (process.env.WYPISZ) console.log(`siatki +${siatki.toFixed(1)} MB, pule +${pule.toFixed(1)} MB`);
});

test('klatka na stacji z kolejką bez alokacji', async () => {
  const G = t.rozklad.goscie, q = STACJE[0].dane; G.length = 0; for (let i = 0; i < 5; i++) G.push({ rodzaj: ['jacht', 'kurier', 'liniowiec', 'fregata', 'niszczyciel'][i], s: q.front - 300 - i * 640, y: 4700, z: -410, kat: 0, v: 100, zwrot: 1, swieci: true, pusta: false });
  const oko = Q.kadr([-15000, -300, 1800], [-14110, 2900, 0]), g = STACJE[0].poza(q.slot0, 0, 0, {}), cam = { przod: [0, 1, 0], fov: 50, aspect: 1.7, wiersze: 1080 }; let czas = 50; const klatka = () => { czas += 1 / 60; t.gracz(STACJE[0].s0 + q.slot0, 1, g, true, 0); t.pojazdy(czas); t.pozycja(oko, czas, true, cam); }; for (let i = 0; i < 2500; i++) klatka();
  const b = await untilSteady(() => allocatedBytes(klatka, 200) / 200, (x) => x < 2500, { warm: () => { for (let i = 0; i < 300; i++) klatka(); } }); assert.ok(b < 2500, `${b | 0} B na klatkę`); G.length = 0;
});

test('karta: WGSL się buduje i mieści w limitach, żaden kadr kolei nie tworzy pipeline’u po rozgrzewce', async () => {
  const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init(); renderer.highPrecision = true; const potoki = []; for (const k of ['createRenderPipeline', 'createRenderPipelineAsync']) { const f = A.device[k]; A.device[k] = (d) => { potoki.push(d); return f(d); }; }
  for (const m of new Map(t.siatki.map((q) => [q.material, q])).values()) {
    const b = renderer.backend.createNodeBuilder(m, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build();
    // czwarta składowa normalnej to łuna lamp (miasto A, czoła miast) albo siła wygaszenia wsporników: przyciemnianie prześwitów między klingami nie może brać łuny, bo jasne stopy portali robiły się czarne
    if (/pełne|średnie/.test(m.material.name)) assert.ok(/if \( \( \( \( vTorN\.w \* \( 1\.0 - \w+ \) \) \* step\( vTorM\.w, 0\.5 \) \) > 0\.01 \) \)/.test(b.fragmentShader), `${m.material.name}: wsporniki czytają łunę`);
    for (const kod of [b.vertexShader, b.fragmentShader]) { assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(kod), m.material.name); assert.ok((kod.match(/var<uniform>/g) || []).length <= 12 && (kod.match(/var<storage/g) || []).length <= 8, m.material.name + ': bufory'); assert.ok((kod.match(/@location\( ?\d+ ?\)/g) || []).length <= 40); }
  }
  const scena = new T.Scene(), grupa = new T.Group(), kam = new T.PerspectiveCamera(50, 16 / 9, 300, 1e7); grupa.position.set(Q.S.x + 9e5, Q.S.y - 7e5, 0); grupa.add(...t.siatki); scena.add(grupa); kam.up.set(0, 0, 1); for (const m of t.siatki) { m.visible = true; WARIANT_INSTANCJI.apply(m); } kam.position.set(Q.S.x + 6e6, Q.S.y, 0); kam.updateMatrixWorld(true); renderer.render(scena, kam); const po = potoki.length; assert.ok(po > 0 && po < 22, 'pipeline’y rozgrzewki ' + po);
  for (const f of [() => Q.zaPlatforma(STACJE[0], -13000), () => Q.zaPlatforma(STACJE[0], -9000), () => Q.zaPlatforma(STACJE[0], 47000), () => Q.zaPlatforma(STACJE[2], 134000), () => Q.zaPlatforma(siec.glowny, 299000), () => Q.zaPlatforma(siec.powrot, siec.powrot.dl - 8000)]) { const p = f(); kam.position.set(p.x, p.y, p.z); kam.updateMatrixWorld(true); grupa.updateMatrixWorld(true); renderer.render(scena, kam); }
  assert.equal(potoki.length, po, 'pipeline w biegu'); assert.deepEqual(A.zle, []);
  const przed = Q.Z.czesci.get('komora-niska-a').poziomy[0].pos.length; assert.ok(przed > 0 && t.oddajKopie(renderer) > 40e6, 'kopie CPU'); assert.equal(Q.Z.czesci.get('komora-niska-a').poziomy[0].pos, null);
  // po przeglądzie pamięci (`src/gra/pamiec.js`, najpierw wysyła wszystko) na stronie nie zostaje ani jedna tablica części: pokładu, komór, rur, wind, platform i luster
  t.oddajKopie(renderer, true); let zostalo = 0; const zostaly = new Set(); for (const c of Q.Z.czesci.values()) for (const g of [...c.poziomy, c.szklo, c.fala, c.para, ...c.ekrany.map((e) => e.siatka)]) if (g) for (const k of ['pos', 'nor', 'kol', 'uv', 'idx']) if (g[k]?.byteLength) { zostalo += g[k].byteLength; zostaly.add(c.id); } assert.equal(zostalo, 0, [...zostaly].join()); for (const m of t.siatki) assert.ok((m.geometry.index?.array.length ?? 0) < 100, m.name);
});
void WYRZUT_PORT; void OKRES_DROGI;
