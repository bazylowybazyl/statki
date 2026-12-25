// Statki w ringu Terra Novy (`src/game/ringStocznia/ruchRingu21.js`, `ustepowanie21.js`): jedno miejsce dla obrazu i rdzenia, ten sam ruch
// co dotąd, ustępowanie wielkiemu okrętowi bez wjeżdżania w ściany i w siebie, puste miejsce po uderzonym statku. Bez karty graficznej.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { TRAFFIC_HULL_LAYOUTS } from '../src/data/trafficHullLayouts.js';
import { parseShipGlb, placeShipGlbData } from '../src/3d/ships3d/ships/shipGlb.js';
import { wczytajTabor21 } from '../src/3d/ringStocznia/tabor21.js';
import { wczytajPortyC } from '../src/3d/ringStocznia/portyC.js';
import { lukRuchu21 } from '../src/3d/ringStocznia/lukTN.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { CO21, coStoi21 } from '../src/game/ringStocznia/coStoi21.js';
import { kilometrPromu21, planPromow21 } from '../src/game/ringStocznia/ruchPromow21.js';
import { SZLAKI_BRAM_21, lukBramy21, odcinekBram21, pozycjaKursu21, pozycjaNaWlocie21 } from '../src/game/ringStocznia/bramy21.js';
import { KORYTARZ, LINIA_RUCHU, PROSTE, STATKI_RUCHU, TYP_RUCHU, ZASIEG_RUCHU, kluczRuchu, liniaKlucza, numerKlucza, odcinekKlucza, pochylniaZajeta21, typKanalu21, utworzRuchRingu21 } from '../src/game/ringStocznia/ruchRingu21.js';
import { USTEPOWANIE_21, utworzUstepowanie21 } from '../src/game/ringStocznia/ustepowanie21.js';
import { ustawPrzerwe21, wPrzerwie21 } from '../src/game/tor21/przerwa21.js';
import { objazdWyrzutni21 } from '../src/game/tor21/objazd21.js';
import { dworce21 } from '../src/game/dworzec21/miejsca21.js';
import { cumy21, statek21 } from '../src/game/dworzec21/bryly21.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';

const DT = 1 / 60, promien = describePlanet({ type: 'terran', seed: 21 }).rKm * 1000;
function ring(przerwa = false) {
  const m = zbudujUklad(undefined, { orbity: 10 }); dodajPlanete(m, promien, 'ring');
  const we = wejscieStoczni(m, [], 'C'); if (przerwa) ustawPrzerwe21(we.orbita); return ukladStoczni(we);
}
const PELNY = ring(), Z_PRZERWA = ring(true), o = PELNY.droga.orbita, K = 60 * o.krok;
const bajty = (sciezka) => { const b = readFileSync(new URL('../assets/' + sciezka, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const czytaj = (plik, lod) => bajty(`ships3d/${plik}_lod${lod}.glb`);
const nowy = (u) => { const R = utworzRuchRingu21({ orbita: u.droga.orbita, montaz: u.droga.montaz }); return { R, U: utworzUstepowanie21(R) }; };
const gdzie = (R, czas, s, bok = 0, z = 0) => { R.WE[0] = czas; R.WE[1] = s; R.WE[2] = bok; R.WE[3] = z; return R.zbierz(); };

test('wymiary statków zgadzają się z modelami, które rysuje gra', async () => {
  const sprawdz = (typ, w) => {
    const t = STATKI_RUCHU[typ];
    assert.ok(Math.abs(Math.max(-w[0], w[3]) - t.pol) < 1 && Math.abs(Math.max(-w[1], w[4]) - t.szer) < 1 && Math.abs(w[2] - t.z0) < 1, `${t.id}: ${w.map((x) => x.toFixed(1))}`);
    assert.ok(t.z1 <= w[5] + .5, t.id);      // wierzch kadłuba, bez masztów
  };
  for (const [typ, id] of [[0, 'inter_station_shuttle'], [1, 'container_ship'], [2, 'long_haul_freighter'], [3, 'heavy_freighter']]) {
    const u = TRAFFIC_HULL_LAYOUTS[id], p = placeShipGlbData(await parseShipGlb(czytaj(u.file, 1)), u.uklad).position, w = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { w[k] = Math.min(w[k], p[i + k]); w[k + 3] = Math.max(w[k + 3], p[i + k]); }
    sprawdz(typ, w);
  }
  await MeshoptDecoder.ready;
  for (const [typ, id] of [[4, 'liniowiec'], [5, 'jacht'], [6, 'kurier']]) {
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bajty(`terra-nova/tor21-statki/statek-${id}.glb`), ''), m = scene.getObjectByName('poziom0');
    m.geometry.computeBoundingBox(); const B = m.geometry.boundingBox; sprawdz(typ, [...B.min.toArray(), ...B.max.toArray()]);
  }
});

/** Dawny rachunek obrazu (przed wydzieleniem modułu), zapisany tu jako wzorzec: { linia, s, bok, z, yaw − (a − π/2) }. */
function wzorzec(u, czas, s0, bok0, z0) {
  const q = u.droga.orbita, w = [], wy = { bok: 0, gora: 0, kurs: 0 }, ZAS = ZASIEG_RUCHU.kanal, blisko = (s, bok, z, zas) => (s - s0) ** 2 + (bok - bok0) ** 2 + (z - z0) ** 2 <= zas * zas;
  const jest = (s, typ, pas) => !q.przerwa || !wPrzerwie21(q, s, STATKI_RUCHU[typ].pol) && objazdWyrzutni21(q, s, pas, wy); wy.bok = wy.gora = wy.kurs = 0;
  for (const c of u.ruchome) if (c.rola === 'ruch') { const typ = c.sx > 220 ? 2 : c.sx > 120 ? 1 : 0, s = lukRuchu21(c, czas, { ...u.droga.pula, luk: s0 }); if (jest(s, typ, c.pas) && blisko(s, c.pas + wy.bok, c.z + wy.gora, ZAS[typ])) w.push([c.omega < 0 ? 0 : 1, s, c.pas + wy.bok, c.z + wy.gora, (c.omega > 0 ? 0 : Math.PI) + wy.kurs, typ]); }
  planPromow21(q).forEach((L, i) => { const k = Math.round((s0 - czas * L.v) / L.krok); for (let j = k - 40; j <= k + 40; j++) { const s = kilometrPromu21(L, j, czas); if (jest(s, 0, L.bok) && blisko(s, L.bok + wy.bok, L.z + wy.gora, 12800)) w.push([2 + i, s, L.bok + wy.bok, L.z + wy.gora, (L.v > 0 ? 0 : Math.PI) + wy.kurs, 0]); } });
  const M = u.droga.montaz;
  for (let i = -3; i < 60; i++) SZLAKI_BRAM_21.forEach((pas, l) => {
    const g = odcinekBram21({}, q, i, pas); if (s0 < g.b - pas.zasieg || s0 > g.a + pas.zasieg || !M.obecny(M.adres(g.osA, M.pola.zaklad)) || !M.obecny(M.adres(g.osB, M.pola.zaklad))) return;
    for (let nr = Math.floor((-60000 - czas * pas.v) / pas.rozstaw); nr <= (g.l + 60000 - czas * pas.v) / pas.rozstaw; nr++) { const p = pozycjaNaWlocie21({}, g, pozycjaKursu21(g, nr, czas)); if (blisko(p.s, p.bok, p.z, pas.zasieg)) w.push([6 + l, p.s, p.bok, p.z, p.kat, l ? 0 : (nr + g.id) % 3 ? 1 : 2]); }
  });
  return w;
}

test('ten sam ruch co dotąd: kanał, promy i kursy bram w pełnym ringu i z przerwą na tor', () => {
  let ile = 0;
  for (const u of [PELNY, Z_PRZERWA]) {
    const { R } = nowy(u), q = u.droga.orbita;
    for (const [n, czas, s, bok, z] of [[0, 3, K, 0, 0], [1, 812.4, lukBramy21(q, 2) + 400, 4000, 300], [2, 45, 27000, -6000, 2500], [3, 2222.2, 152 * q.krok, 300, 900], [4, 77, 862 * q.krok, 0, -300], [5, 5000.5, -9000, 9000, 0]]) {
      const w = wzorzec(u, czas, s, bok, z), m = gdzie(R, czas, s, bok, z), mam = []; for (let i = 0; i < m; i++) if (R.LINIA[i] < LINIA_RUCHU.ODPRAWA) mam.push([R.LINIA[i], R.S[i], R.BOK[i], R.Z[i], R.KURS[i], R.TYP[i]]);
      const po = (a, b) => a[0] - b[0] || a[1] - b[1] || a[5] - b[5]; w.sort(po); mam.sort(po); ile += w.length;
      assert.equal(mam.length, w.length, `miejsce ${n}`); w.forEach((a, i) => a.forEach((v, k) => assert.ok(Math.abs(v - mam[i][k]) < 1e-5, `miejsce ${n}, statek ${i}, pole ${k}: ${v} ≠ ${mam[i][k]}`)));
    }
  }
  assert.ok(ile > 1500, `${ile}`);
  // rodzaj statku kanału wynika z numeru, tak samo jak w planie drogi
  const plan = PELNY.ruchome.filter((r) => r.rola === 'ruch'); plan.forEach((r, i) => assert.equal(typKanalu21(i % 72, i < 72 ? -1 : 1), r.sx > 220 ? 2 : r.sx > 120 ? 1 : 0));
});

test('obraz rysuje statki dokładnie tam, gdzie widzi je moduł, także z poprawkami z migawki i w chwili między krokami', async () => {
  const tabor = await wczytajTabor21(PELNY, new T.MeshBasicMaterial(), czytaj), { R, U } = nowy(PELNY), stan = {}, S = PELNY.srodekRingu;
  let czas = 40; const okret = (k) => { U.przeszkoda(0, K + 150 * k * DT, -500, -1110, 0, 925, 300, 180, 150, 0, 0); U.stan.ile = 1; R.WE[0] = czas; R.WE[1] = K + 150 * k * DT; R.WE[2] = -500; R.WE[3] = -1110; U.krok(DT); };
  for (let k = 0; k < 900; k++) { czas += DT; okret(k); }
  assert.ok(U.stan.ustepuja > 3);
  const mig = R.zapisz(), s = R.WE[1], p = punktOrbity21(S, o, s + 700, 900, 600); PELNY.droga.pula.luk = s;
  for (const cofnij of [0, .4 * DT]) {
    tabor.statki.wczytaj(structuredClone(mig)); tabor.zegar.czas = czas - cofnij; tabor.zegar.cofnij = cofnij; tabor.ustaw(0, 0, 1e9, true, stan, p);      // `czas` z wywołania nie ma znaczenia, gdy zegar podaje czas gry
    const narysowane = tabor.siatki.flatMap((m) => { const g = m.geometry, a = g.attributes.osadzenie.array; return Array.from({ length: g.instanceCount }, (_, i) => [a[4 * i], a[4 * i + 1], a[4 * i + 2]]); });
    const I = tabor.statki; assert.equal(narysowane.length, I.stan.n); assert.ok(I.stan.n > 150);
    for (let i = 0; i < I.stan.n; i++) { const w = punktOrbity21({ x: 0, y: 0 }, o, I.S[i], I.BOK[i], I.Z[i]); assert.ok(narysowane.some((q) => Math.abs(q[0] - w.x) < 1 && Math.abs(q[1] - w.y) < 1 && Math.abs(q[2] - w.z) < .01)); }
    // te same statki w rdzeniu: miejsce z kroku cofnięte o ułamek kroku z prędkością statku
    R.stan.zawszeZapisy = true; const n = R.zbierz(); R.stan.zawszeZapisy = false; const wObrazie = new Map(); for (let i = 0; i < I.stan.n; i++) wObrazie.set(I.KLUCZ[i], i);
    let wspolne = 0; for (let i = 0; i < n; i++) { const j = wObrazie.get(R.KLUCZ[i]); if (j === undefined || R.LINIA[i] >= PROSTE) continue; wspolne++; const zn = R.linie[R.LINIA[i]].v > 0 ? 1 : -1; assert.ok(Math.abs(R.S[i] - zn * R.V[i] * cofnij - I.S[j]) < .02 && Math.abs(R.BOK[i] - zn * R.VB[i] * cofnij - I.BOK[j]) < .02 && Math.abs(R.Z[i] - R.VZ[i] * cofnij - I.Z[j]) < .02); }
    assert.ok(wspolne > 20, `${wspolne}`);
  }
  tabor.statki.wczytaj(null); assert.equal(tabor.statki.zapisy.licz.zapisow, 0);
});

test('numer statku jest stały w czasie i jednoznaczny, także za szwem obwodu', () => {
  for (const k of [[0, 0, 0], [5, 951, -2100000000], [9, 4, 1234567], [7, 951, 2147483000]]) { const q = kluczRuchu(...k); assert.ok(Number.isSafeInteger(q)); assert.deepEqual([liniaKlucza(q), odcinekKlucza(q), numerKlucza(q)], k); }
  const { R } = nowy(PELNY);
  for (const s of [K, o.obwod / 2 - 200, -o.obwod / 2 + 200, lukBramy21(o, 951)]) {
    const n = gdzie(R, 100, s), byly = new Map(); for (let i = 0; i < n; i++) byly.set(R.KLUCZ[i], [R.S[i], R.BOK[i]]); assert.equal(byly.size, n);
    const m = gdzie(R, 100.05, s + o.obwod); let te = 0; for (let i = 0; i < m; i++) { const b = byly.get(R.KLUCZ[i]); if (!b) continue; te++; assert.ok(Math.hypot(R.S[i] - o.obwod - b[0], R.BOK[i] - b[1]) < 330 * .05 + .01); }
    assert.ok(te > n * .95, `${te} z ${n}`);
  }
});

test('wielkie frachtowce stoją na tych pochylniach, na których stawia je lista przęseł', () => {
  for (const u of [PELNY, Z_PRZERWA]) {
    const q = u.droga.orbita, stawia = coStoi21(q, u.droga.montaz); let ile = 0;
    for (let k = -60; k < 900; k++) { let jest = false; stawia(k, (co, adres, luk, kosmos, odmiana) => { if (co === CO21.pochylnia && odmiana === 2) jest = true; }); assert.equal(pochylniaZajeta21(q, u.droga.montaz, k), jest, `przęsło ${k}`); ile += jest; }
    assert.ok(ile > 60);
  }
  const { R } = nowy(PELNY); let k = 60; while (!pochylniaZajeta21(o, PELNY.droga.montaz, k)) k++;
  const n = gdzie(R, 5, (k + .5) * o.krok, 2000, 0); let m = 0; for (let i = 0; i < n; i++) if (R.TYP[i] === TYP_RUCHU.OLBRZYM && Math.abs(R.S[i] - (k + .5) * o.krok) < 1) { m++; assert.equal(R.BOK[i], 2890); assert.equal(R.V[i], 0); } assert.equal(m, 1);
});

test('statki przy molu dworca: te same co w obrazie dworca, uderzony wraca dopiero przy następnej wizycie', () => {
  const dworce = dworce21(o).map((d) => ({ cumy: cumy21(d) })), R = utworzRuchRingu21({ orbita: o, montaz: PELNY.droga.montaz, dworce }), nr = dworce.findIndex((d) => d.cumy.length), c = dworce[nr].cumy.find((q) => statek21(q, 500, {}).stoi);
  const klucz = () => { for (let i = 0, n = gdzie(R, R.WE[0], c.s, c.bok, 0); i < n; i++) if (R.LINIA[i] === LINIA_RUCHU.DWORZEC && R.NR[i] % 256 === c.nr) return i; return -1; };
  R.WE[0] = 500; const i = klucz(), w = statek21(c, 500, {}); assert.ok(i >= 0 && Math.abs(R.S[i] - w.s) < 1e-6 && R.V[i] === 0); const k = R.KLUCZ[i]; assert.equal(k, kluczRuchu(LINIA_RUCHU.DWORZEC, nr, w.obieg * 256 + c.nr));
  const U = utworzUstepowanie21(R); U.wybij(i); assert.ok(R.brak(k)); assert.equal(klucz(), -1);
  R.WE[0] = 500 + 1080 * 1.01; let j = -1; for (let t = 0; t < 1100 && j < 0; t += 20) { R.WE[0] += 20; j = klucz(); } assert.ok(j >= 0 && R.KLUCZ[j] !== k, 'przypłynął następny');
});

const tnij = (P, f) => { const w = []; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], da = f(a), dc = f(c); if (da >= 0) w.push(a); if ((da >= 0) !== (dc >= 0)) { const t = da / (da - dc); w.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); } } return w; };
const wOknie = (P, [b0, b1, z0, z1]) => { for (const f of [(q) => q[0] - b0, (q) => b1 - q[0], (q) => q[1] - z0, (q) => z1 - q[1]]) { P = tnij(P, f); if (!P.length) return false; } return true; };

test('korytarze, w których statki schodzą ze szlaku, są puste: żebra, wnęki, bramy, porty R01, H02, M03, P04 i dworce', async () => {
  // na boki w trzech warstwach i w górę z najwyższej, w dół kolumną nad szlakiem frachtowców i bliżej osi, nad kanałem szlaki bram
  const p = KORYTARZ.pion, okna = [[-KORYTARZ.kanal, KORYTARZ.kanal, -1240, -794 + p.promGora[1] + 10], [-765, 765, -1225 + p.promDol[0] - 10, -1150], [KORYTARZ.nadOd, KORYTARZ.nadDo, 320, 363 + p.fracht[1] + 50]];
  const sprawdz = (nazwa, g, S, miejsce) => { const P = g.attributes.position, I = g.index; for (let i = 0; i < I.count; i += 3) { const t = [0, 1, 2].map((q) => miejsce(P, I.getX(i + q), S)); if (Math.min(...t.map((q) => Math.abs(q[0]))) > 1100 && t.every((q) => q[0] * t[0][0] > 0)) continue; for (const w of okna) assert.ok(!wOknie(t, w), `${nazwa} w korytarzu ${w}`); } };
  await MeshoptDecoder.ready;
  const wczytaj = async (f) => (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bajty(f), '')).scene;
  const modele = await wczytaj('terra-nova/orbita-21.glb'); let ile = 0;
  // płyta dna leży niżej niż korytarz, więc nie trzeba jej pomijać
  modele.traverse((m) => { if (m.isMesh && /^(Pylon|PasDna|Nabrzeze|Taras|Wneka|Portal|Odprawa|Przelot|Pasaz|Kil)/.test(m.name)) { ile++; for (const zn of [1, -1]) sprawdz(m.name, m.geometry, 1000, (P, j, S) => [zn * S * P.getY(j), S * P.getZ(j)]); } }); assert.ok(ile > 25);
  for (const f of ['sciana-ekran', 'sciana-loggia', 'taras-ogrody', 'taras-rotunda', 'wieza', 'hala', 'hala-kladka', 'koniec', 'perla-sciana-ekran', 'perla-sciana-loggia', 'perla-wieza']) (await wczytaj(`terra-nova/dworzec21/${f}.glb`)).traverse((m) => { if (m.isMesh) sprawdz(f, m.geometry, 1, (P, j) => [P.getY(j), P.getZ(j)]); });
  const S = PELNY.srodekRingu; for (const port of await wczytajPortyC(PELNY.punkty.porty, bajty('porty-c.glb'))) for (const g of [port.geo, port.kanal, port.tunel]) if (g) { sprawdz(port.p.id, g, 1, (P, j) => { const x = port.p.x + P.getX(j) - S.x, y = port.p.y + P.getY(j) - S.y; return [Math.sqrt(x * x + y * y) - o.r, P.getZ(j)]; }); g.dispose(); }
});

// ── Ustępowanie ──
const D = Math.PI / 180, ograniczone = (v, c, a) => v + Math.max(-a * DT, Math.min(a * DT, c - v));
/** Pilot: leci dziobem, skręca najwyżej 12°/s, trzyma zadany bok, wysokość i prędkość z `plan(t)`. */
const pilot = (p) => { const g = { s: K, bok: 0, z: 0, kurs: 0, v: 200, hx: 925, hy: 300, hz: 180, vs: 0, vb: 0, vz: 0, om: 0, ...p }; g.vs = g.v;
  g.leci = (t) => { const c = p.plan(t, g), cel = c.kurs ?? Math.max(-25 * D, Math.min(25 * D, (c.bok - g.bok) * .0012)), dk = Math.atan2(Math.sin(cel - g.kurs), Math.cos(cel - g.kurs)); g.om = ograniczone(g.om, Math.max(-12 * D, Math.min(12 * D, dk * .6)), 6 * D); g.kurs += g.om * DT; g.v = ograniczone(g.v, c.v, 60); g.vz = ograniczone(g.vz, Math.max(-60, Math.min(60, (c.z - g.z) * .4)), 40); g.vs += (g.v * Math.cos(g.kurs) - g.vs) * 1.5 * DT; g.vb += (g.v * Math.sin(g.kurs) - g.vb) * 1.5 * DT; g.s += g.vs * DT; g.bok += g.vb * DT; g.z += g.vz * DT; }; return g; };
/** Czy dwa pudła (środek, kurs, połowy) nachodzą na siebie w planie: osie rozdzielające. */
function nachodza(ax, ay, ak, aL, aW, bx, by, bk, bL, bW) {
  const dx = bx - ax, dy = by - ay;
  for (const [k, q] of [[ak, 0], [ak, 1], [bk, 0], [bk, 1]]) { const c = q ? -Math.sin(k) : Math.cos(k), s = q ? Math.cos(k) : Math.sin(k), r = (kat, L, W) => Math.abs((Math.cos(kat) * c + Math.sin(kat) * s) * L) + Math.abs((-Math.sin(kat) * c + Math.cos(kat) * s) * W); if (Math.abs(dx * c + dy * s) >= r(ak, aL, aW) + r(bk, bL, bW)) return false; }
  return true;
}
/** Przebieg z okrętem `g` przez `sekund`: liczy trafienia i pilnuje ścian, odstępów, ciągłości i tego, że nic nie znika w kadrze. */
function przebieg(u, g, sekund, czas = 100) {
  const { R, U } = nowy(u), q = u.droga.orbita, w = { trafienia: [], ustepuje: 0, stoi: 0, zapisow: 0, R, U }, byly = new Map(), wybite = new Set(), widac = (l, t) => (l < 2 ? ZASIEG_RUCHU.kanal[t] : l < PROSTE ? ZASIEG_RUCHU.promy : SZLAKI_BRAM_21[l - 6].zasieg);
  for (let k = 0; k < sekund * 60; k++) {
    czas += DT; g.leci(k * DT); U.przeszkoda(0, g.s, g.bok, g.z, g.kurs, g.hx, g.hy, g.hz, g.vs, g.vb, g.vz); U.stan.ile = 1; R.WE[0] = czas; R.WE[1] = g.s; R.WE[2] = g.bok; R.WE[3] = g.z; const n = U.krok(DT);
    w.ustepuje = Math.max(w.ustepuje, U.stan.ustepuja); w.stoi = Math.max(w.stoi, U.stan.stoja); w.zapisow = Math.max(w.zapisow, R.zapisy.licz.zapisow);
    for (let i = 0; i < n; i++) {
      const l = R.LINIA[i], t = STATKI_RUCHU[R.TYP[i]]; if (l > LINIA_RUCHU.ODPRAWA) continue;
      if (l < PROSTE && !(q.przerwa && Math.abs(R.Z[i] - R.linie[l].z) > 1200)) assert.ok(Math.abs(R.BOK[i]) + t.szer <= KORYTARZ.kanal + 1 || R.Z[i] > 200, `burta poza korytarzem: linia ${l}, bok ${R.BOK[i]}`);
      if (R.Z[i] + t.z0 < g.z + g.hz && R.Z[i] + t.z1 > g.z - g.hz && nachodza(g.s, g.bok, g.kurs, g.hx, g.hy, R.S[i], R.BOK[i], R.KURS[i], t.pol, t.szer)) { w.trafienia.push({ t: k * DT, id: t.id, l }); wybite.add(R.KLUCZ[i]); U.wybij(i); continue; }
      for (let j = k % 5 ? n : i + 1; j < n; j++) { if (R.LINIA[j] > LINIA_RUCHU.ODPRAWA || Math.abs(R.S[i] - R.S[j]) > 600) continue; const b = STATKI_RUCHU[R.TYP[j]]; if (R.Z[i] + t.z0 >= R.Z[j] + b.z1 || R.Z[j] + b.z0 >= R.Z[i] + t.z1) continue;
        assert.ok(!nachodza(R.S[i], R.BOK[i], R.KURS[i], t.pol, t.szer, R.S[j], R.BOK[j], R.KURS[j], b.pol, b.szer), `statek w statku: ${t.id} linia ${l}, ${b.id} linia ${R.LINIA[j]}, po ${(k * DT).toFixed(1)} s`); }
    }
    if (k % 12) continue;
    // co widzi gracz: obraz z migawki
    const O = w.obraz ??= nowy(u).R; O.CZYNNE[8] = O.CZYNNE[10] = 0; O.wczytaj(R.zapisz()); const m = gdzie(O, czas, g.s, g.bok, g.z), teraz = new Map(); for (let i = 0; i < m; i++) teraz.set(O.KLUCZ[i], [O.S[i], O.BOK[i], O.Z[i], Math.sqrt(O.D2[i]) / widac(O.LINIA[i], O.TYP[i])]);
    const objazd = q.przerwa && Math.abs(g.s - 153 * q.krok) < 45000;
    if (k > 12 && !objazd) {
      for (const [kl, a] of teraz) { const b = byly.get(kl); if (b) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 470 * 12 * DT, 'skok miejsca'); else assert.ok(a[3] > .95, `statek linii ${liniaKlucza(kl)} pojawił się w kadrze (${a[3].toFixed(2)} zasięgu)`); }
      for (const [kl, b] of byly) if (!teraz.has(kl) && !wybite.has(kl)) assert.ok(b[3] > .95, `statek linii ${liniaKlucza(kl)} zniknął w kadrze (${b[3].toFixed(2)} zasięgu)`);
    }
    byly.clear(); for (const [a, b] of teraz) byly.set(a, b);
  }
  return w;
}

test('zwykły lot kanałem nad ruchem niczego nie zmienia, a statki obok szlaku nie hamują', () => {
  const a = przebieg(PELNY, pilot({ plan: () => ({ bok: 0, z: 0, v: 300 }) }), 40); assert.deepEqual([a.trafienia.length, a.ustepuje, a.zapisow], [0, 0, 0]); assert.equal(a.R.zapisz(), null);
  const b = przebieg(PELNY, pilot({ z: -1110, plan: () => ({ bok: 0, z: -1110, v: 200 }) }), 40); assert.equal(b.trafienia.length, 0); assert.equal(b.ustepuje, 0);
});

test('okręt schodzi w szlak ruchu i slalomuje: statki uciekają w bok i pod niego, po minięciu wracają na wzór', () => {
  const opada = przebieg(PELNY, pilot({ bok: -705, z: 300, v: 0, plan: (t) => ({ bok: -705, kurs: 0, z: t < 60 ? -1110 : 900, v: 0 }) }), 230);
  assert.equal(opada.trafienia.length, 0, JSON.stringify(opada.trafienia)); assert.ok(opada.ustepuje > 12); assert.equal(opada.R.zapisy.licz.zapisow, 0, 'wszystkie wróciły na wzór');
  for (const v of [300, 500]) { const w = przebieg(PELNY, pilot({ z: -300, v, plan: (t) => ({ bok: 500 * Math.sin(t / 13), z: -1110, v }) }), 90); assert.ok(w.trafienia.length <= 3, `${v} m/s: ${JSON.stringify(w.trafienia)}`); assert.ok(w.ustepuje > 20); }
});

test('okręt stoi w poprzek kanału: ruch przechodzi dołem albo staje w kolejce, nikt nie wjeżdża w nikogo i nic nie znika w kadrze', () => {
  // zejście z góry na wysokość każdej z trzech warstw
  for (const z of [-800, -1110, -1290]) { const w = przebieg(PELNY, pilot({ z: 200, v: 0, kurs: Math.PI / 2, plan: () => ({ kurs: Math.PI / 2, z, v: 0 }) }), 100); assert.ok(w.trafienia.length <= 2, `${z}: ${JSON.stringify(w.trafienia)}`); assert.ok(w.ustepuje > 15); }
});

test('losowy lot przez kanał i bramy, pełny ring i ring z torem: ściany, odstępy i ciągłość trzymają się zawsze', () => {
  const los = (() => { let s = 77; return () => { s = s + 0x6D2B79F5 >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
  let trafien = 0; for (const [u, s] of [[PELNY, lukBramy21(o, 2) + 600], [Z_PRZERWA, 27000], [PELNY, -o.obwod / 2 + 900]]) {
    let c = { bok: 0, z: 0, v: 200 }, kiedy = 0; const g = pilot({ s, z: 400, plan: (t) => { if (t >= kiedy) { kiedy = t + 3 + 14 * los(); c = { bok: 1300 * (los() - .5), z: -1500 + 2300 * los(), v: 450 * los(), ...(los() < .2 ? { kurs: 6 * los() } : null) }; if (Math.abs(g.bok) > 900) { c.bok = 0; delete c.kurs; } } return c; } });
    trafien += przebieg(u, g, 60).trafienia.length;
  }
  assert.ok(trafien < 60, `${trafien}`);      // pilot bez opamiętania obraca się w poprzek kanału: część statków nie ma dokąd uciec
});

test('uderzony statek znika ze swojego miejsca, dopóki gracz je widzi, a potem jedzie nim następny', () => {
  const { R, U } = nowy(PELNY); let czas = 10; const krok = (s) => { czas += DT; R.WE[0] = czas; R.WE[1] = s; R.WE[2] = 0; R.WE[3] = -1110; U.przeszkoda(0, s, 0, -1110, 0, 925, 300, 180, 0, 0, 0); U.stan.ile = 1; return U.krok(DT); };
  krok(K); let i = 0; while (!(R.LINIA[i] === 0 && R.TYP[i] === 1 && R.D2[i] < 4e6)) i++; const k = R.KLUCZ[i]; U.wybij(i);
  const jest = () => { for (let j = 0; j < R.stan.n; j++) if (R.KLUCZ[j] === k) return true; return false; };
  for (let t = 0; t < 140 * 60; t++) { krok(K); assert.ok(!jest(), 'wrócił w kadrze'); }
  assert.equal(R.brak(k), false, 'zapis zwolniony, gdy miejsce odjechało');
  // gracz jedzie za tym miejscem: widzi je cały czas, więc jest puste
  const b = nowy(PELNY); let c2 = 10; const za = () => { c2 += DT; b.R.WE[0] = c2; b.R.WE[1] = K - 285 * (c2 - 10); b.R.WE[2] = 0; b.R.WE[3] = 0; b.U.stan.ile = 0; b.R.CZYNNE.fill(1); return b.U.krok(DT); };
  for (let j = 0, n = gdzie(b.R, 10, K); j < n; j++) if (b.R.KLUCZ[j] === k) b.U.wybij(j);
  for (let t = 0; t < 90 * 60; t++) za(); assert.ok(b.R.brak(k));
});
