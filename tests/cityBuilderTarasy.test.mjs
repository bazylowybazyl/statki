// Osiedla na zboczu: żaden dom nie stoi w ziemi, mury zostają na swoich działkach i mają przerwy na wjazdy, a tarasy są szczelne.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gruntStrefy, strefaMiasta, utworzMiasto, wykonaj } from '../src/game/cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA } from '../src/game/cityBuilder/katalogBudowy.js';
import { siecOsiedla } from '../src/game/cityBuilder/drogiOsiedli.js';
import { budynkiPoziomu, krok, utworzWzrost, zastosujZmiany } from '../src/game/cityBuilder/wzrostBudowy.js';
import { Linia, naScianie, rzutBudynku } from '../src/game/cityBuilder/osiedleGeometria.js';
import { NAD_GRUNTEM, podlogaBudynku } from '../src/game/cityBuilder/podlogaBudynku.js';
import { PoleZabudowy, brylyZabudowy } from '../src/game/cityBuilder/terenBudowy.js';
import { krokiPolozenia, polozNaTerenie } from '../src/game/cityBuilder/naTerenie.js';
import { TARASY, krokiTarasow, poziomDomu, tarasyStrefy } from '../src/game/cityBuilder/tarasyOsiedla.js';
import { R } from '../src/game/cityPlan/grunt/przekroje.js';

const O = 26, STOK = (x, y) => 0.09 * x + 0.07 * y + 6 * Math.sin(x / 47) * Math.cos(y / 39);
const TEREN = { baza: STOK, wysokosc: STOK, punkt: (x, y) => ({ z: STOK(x, y), woda: 999 }), pamiec: new Map() };
let gotowe = null;
/** Miasto na stoku około 11% z garbami co 100–150 m: ulica z łukiem, cztery strefy; pole wysokości i strefy z domami. */
function miasto() {
  if (gotowe) return gotowe;
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA, osiedla: true }), rob = (p) => { const r = wykonaj(m, p); if (!r.ok) throw new Error(r.blad); };
  rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'aleja', punkty: [[7 * O, 0], [30 * O, 0]] });
  rob({ typ: 'droga', ksztalt: 'luk', klasa: 'ulica', punkty: [[30 * O, 0], [42 * O, 4 * O], [49 * O, 16 * O]] });
  for (const [strefa, x, y] of [['mieszkaniowa', 18 * O, 60], ['handlowa', 18 * O, -60], ['biurowa', 41 * O, 6 * O], ['przemyslowa', 44 * O, O]]) rob({ typ: 'wylej', strefa, x, y });
  const strefy = m.stan.strefy.map((s) => strefaMiasta(m, s.klucz)), pole = new PoleZabudowy();
  pole.ustaw(brylyZabudowy(m.stan, strefy.map((s) => s.strefa), TEREN), TEREN);
  return gotowe = { m, strefy, pole, grunt: (x, y) => pole.bezTarasow(x, y) };
}
/** Domy strefy na poziomie 1, 2… albo na najwyższym, jaki daje jej ulica. */
const domyStrefy = (m, s, poziom) => budynkiPoziomu(m, s.strefa.klucz, poziom === 'sufit' ? s.strefa.poziom : Math.min(poziom, s.strefa.poziom));
/** Punkty wewnątrz rzutu domu, z dala od brzegu o 3%. */
function* wewnatrz(b) { for (const q of rzutBudynku(b, 8)) { const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2; for (const u of [-0.97, -0.5, 0, 0.5, 0.97]) for (const v of [-0.97, 0, 0.97]) { const k = (1 + u) / 2, w = (1 + v) / 2, x = (q[0][0] * (1 - k) + q[1][0] * k) * (1 - w) + (q[3][0] * (1 - k) + q[2][0] * k) * w, y = (q[0][1] * (1 - k) + q[1][1] * k) * (1 - w) + (q[3][1] * (1 - k) + q[2][1] * k) * w; yield [cx + (x - cx) * 0.99, cy + (y - cy) * 0.99]; } } }

for (const poziom of [1, 2, 'sufit']) test(`zbocze, poziom ${poziom}: żaden dom nie ma ziemi nad podłogą, a mur z tyłu nie jest za wysoki`, () => {
  const { m, strefy, grunt } = miasto(); let przed = 0, domow = 0, wysokie = 0;
  for (const s of strefy) {
    const budynki = domyStrefy(m, s, poziom), siec = siecOsiedla(s.strefa, budynki), T = tarasyStrefy({ typ: s.strefa.typ, budynki, siec, grunt });
    const wys = Object.assign((x, y) => { const h = grunt(x, y), q = T.kratka.w(x, y); return q && h > q.L ? q.L : h; }, { podlogi: T.podlogi });
    assert.equal(T.podlogi.size, budynki.length, 'każdy dom ma swój poziom');
    for (const b of budynki) {
      const L = podlogaBudynku(b, wys), dawna = podlogaBudynku(b, grunt); let ziemia = -99, byla = -99; domow++;
      for (const [x, y] of wewnatrz(b)) { ziemia = Math.max(ziemia, wys(x, y) - L); byla = Math.max(byla, grunt(x, y) - dawna); }
      assert.ok(ziemia < 0.15, `${s.strefa.typ} ${b.id}: ${ziemia.toFixed(2)} m ziemi nad podłogą`); if (byla > 1.2) przed++;
      const t = naScianie(b, 1, 0); if (s.strefa.typ !== 'przemyslowa' && grunt(t[0] + t[2] * 0.4, t[1] + t[3] * 0.4) - T.podlogi.get(b.id) > TARASY.tyl + 0.3) wysokie++;
    }
  }
  assert.ok(przed > domow * 0.2, `stok jest za łagodny na ten test: ${przed} z ${domow}`); assert.ok(wysokie <= domow * 0.03, `za wysokie mury: ${wysokie} z ${domow}`);
});

test('mur nie wchodzi w cudzą działkę ani w drogę osiedla, a przed wjazdem i drzwiami go nie ma', () => {
  const { m, strefy, grunt } = miasto(); let murow = 0, wjazdow = 0;
  for (const s of strefy) for (const poziom of [1, 'sufit']) {
    const budynki = domyStrefy(m, s, poziom), siec = siecOsiedla(s.strefa, budynki), T = tarasyStrefy({ typ: s.strefa.typ, budynki, siec, grunt });
    const drogi = siec.odcinki.filter((o) => o.klasa !== 'podjazd' && o.klasa !== 'prog').map((o) => ({ L: new Linia(o.pkt), r: o.szer / 2 + o.chodnik })), domy = budynki.map((b) => ({ b, Q: rzutBudynku(b, 8) }));
    const wGlab = (Q, x, y) => { let naj = -99; for (const p of Q) { let d = 99; for (let i = 0; i < 4; i++) { const a = p[i], c = p[(i + 1) % 4], l = Math.sqrt((c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2); d = Math.min(d, ((c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0])) / l); } naj = Math.max(naj, d); } return naj; };
    // korony murów: poziome wierzchołki krawężnika
    const korony = []; for (const k of T.kawalki) for (let i = 0; i < k.pozycje.length / 3; i++) if (k.pow[4 * i] === R.kraweznik && k.normalne[3 * i + 2] > 0.9) korony.push([k.pozycje[3 * i] + k.ox, k.pozycje[3 * i + 1] + k.oy]);
    murow += korony.length;
    for (const [x, y] of korony) {
      for (const d of drogi) assert.ok(d.L.rzut(x, y).d > d.r - 0.08, `${s.strefa.typ}: mur na drodze w ${x.toFixed(1)}, ${y.toFixed(1)}`);
      let ile = 0; for (const d of domy) if (Math.abs(d.b.x - x) + Math.abs(d.b.y - y) < 160 && wGlab(d.Q, x, y) > 0.005) ile++; assert.ok(ile <= 1, `${s.strefa.typ}: mur w cudzej działce w ${x.toFixed(1)}, ${y.toFixed(1)}`);
    }
    for (const b of budynki) { const a = siec.budynki[b.id]?.auto, L = T.podlogi.get(b.id); if (!a) continue; const d = grunt(a.x, a.y) - L; if (d < 0.05 || d > 1) continue; wjazdow++; assert.ok(!korony.some(([x, y]) => (x - a.x) ** 2 + (y - a.y) ** 2 < 1.2 ** 2), `${s.strefa.typ} ${b.id}: mur w poprzek wjazdu`); }
  }
  assert.ok(murow > 500 && wjazdow > 5, `${murow} wierzchołków murów, ${wjazdow} wjazdów`);
});

test('tarasy są szczelne: z góry w każdym miejscu widać podłogę, mur albo pochylnię, a tuż za murem grunt strefy', () => {
  const { m, strefy, grunt } = miasto(), K = 4;
  for (const s of strefy) {
    const siec = siecOsiedla(s.strefa, s.budynki), T = tarasyStrefy({ typ: s.strefa.typ, budynki: s.budynki, siec, grunt }), G = new Map();
    for (const k of [...gruntStrefy(s.strefa, s.budynki, { ziarno: 417, stan: m.stan, handel: true }).kawalki.map((q) => polozNaTerenie(q, grunt, T.kratka)), ...T.kawalki]) for (let i = 0; i < k.indeksy.length; i += 3) {
      const P = [0, 1, 2].map((d) => { const j = k.indeksy[i + d]; return [k.pozycje[3 * j] + k.ox, k.pozycje[3 * j + 1] + k.oy, k.pozycje[3 * j + 2]]; }), d = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]); if (Math.abs(d) < 1e-7) continue;
      const X = P.map((p) => p[0]), Y = P.map((p) => p[1]); for (let a = Math.floor(Math.min(...X) / K); a <= Math.floor(Math.max(...X) / K); a++) for (let b = Math.floor(Math.min(...Y) / K); b <= Math.floor(Math.max(...Y) / K); b++) { const q = a * 1e5 + b, l = G.get(q); if (l) l.push([P, d]); else G.set(q, [[P, d]]); }
    }
    const wierzch = (x, y) => { let naj = -Infinity; for (const [P, d] of G.get(Math.floor(x / K) * 1e5 + Math.floor(y / K)) || []) { const u = ((x - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (y - P[0][1])) / d, v = ((P[1][0] - P[0][0]) * (y - P[0][1]) - (x - P[0][0]) * (P[1][1] - P[0][1])) / d; if (u > -1e-9 && v > -1e-9 && u + v < 1 + 1e-9) naj = Math.max(naj, P[0][2] + u * (P[1][2] - P[0][2]) + v * (P[2][2] - P[0][2])); } return naj; };
    let zl = 7; const los = () => (zl = (zl * 1103515245 + 12345) % 2147483648) / 2147483648;
    assert.ok(T.pola.length, `${s.strefa.typ}: na tym stoku musi być co ścinać`);
    // odczyt wysokości nie może mieć dziury na szwie między częściami tego samego tarasu
    for (const q of T.pola) for (let i = 0; i < 4; i++) if (!q.brzeg[i]) { const a = q.p[i], b = q.p[(i + 1) % 4]; assert.ok(T.kratka.w((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), `${s.strefa.typ}: szew tarasu ${q.id} bez wysokości`); }
    for (const q of T.pola) for (let i = 0; i < 6; i++) {
      const a = los(), b = los(), pt = (j) => (q.p[0][j] * (1 - a) + q.p[1][j] * a) * (1 - b) + (q.p[3][j] * (1 - a) + q.p[2][j] * a) * b, x = pt(0), y = pt(1), ma = Math.min(grunt(x, y), q.L), h = wierzch(x, y);
      assert.ok(h > ma + 0.1, `${s.strefa.typ}: w tarasie ${q.id} widać coś ${(ma - h).toFixed(2)} m pod podłogą`);
    }
  }
});

test('domy, które jeszcze stoją, mają pierwszeństwo do tarasu przed nowymi na tym samym miejscu', () => {
  const { m, strefy, grunt } = miasto(), s = strefy.find((q) => q.strefa.typ === 'mieszkaniowa'), stare = domyStrefy(m, s, 1), nowe = domyStrefy(m, s, 2), siec = siecOsiedla(s.strefa, [...stare, ...nowe]);
  const T = tarasyStrefy({ typ: s.strefa.typ, budynki: [...stare, ...nowe], siec, grunt });
  const sam = tarasyStrefy({ typ: s.strefa.typ, budynki: stare, siec, grunt }), poziomy = tarasyStrefy({ typ: s.strefa.typ, budynki: nowe, siec, grunt }).podlogi, ids = (X) => new Set(X.pola.map((q) => q.id)), maja = ids(T);
  for (const id of ids(sam)) assert.ok(maja.has(id), 'stary dom stracił taras');
  for (const b of [...stare, ...nowe]) assert.ok(T.podlogi.has(b.id)); for (const b of nowe) assert.equal(T.podlogi.get(b.id), poziomy.get(b.id), 'poziom nowego domu nie może zależeć od starych');
  const czeka = nowe.filter((b) => !maja.has(b.id) && poziomy.size); assert.ok(czeka.length, 'nowe domy powinny czekać na rozbiórkę starych');
  for (const q of T.pola) for (const r of T.pola) if (q.id < r.id) { const x = (q.p[0][0] + q.p[2][0]) / 2, y = (q.p[0][1] + q.p[2][1]) / 2; assert.notEqual(T.kratka.w(x, y, q.id)?.id, r.id, 'dwa tarasy na jednym miejscu'); }
});

test('ulepszenie strefy na stoku: ani stary, ani nowy dom nie stoi w ziemi, gdy tarasy liczą się przy każdym nowym placu', () => {
  const { m, strefy, grunt } = miasto(), { strefa } = strefy.find((q) => q.strefa.typ === 'mieszkaniowa'), k = strefa.klucz, W = utworzWzrost({ cytadela: m.stan.cytadela, ziarno: 417 });
  const wejscie = (b) => ({ x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, h: 20, rzad: b.rzad, klocek: b.klocek, b }), opcje = { uklad: (q, p) => budynkiPoziomu(m, q, p)?.map(wejscie) };
  zastosujZmiany(W, { usuniete: [], dodane: [{ klucz: k, typ: strefa.typ, budynki: budynkiPoziomu(m, k, 1).map(wejscie), sufit: 2, poziom: 1, gotowa: true, z: null }] });
  const z = W.strefy[k]; let T = null, placow = 0, sprawdzonych = 0, nowychObokStarych = 0;
  // jak strona: najpierw stare domy, które jeszcze stoją
  const licz = () => { const e = z.e.filter((q) => q.st !== 6), B = [...e.filter((q) => q.stary), ...e.filter((q) => !q.stary)].map((q) => q.b); T = tarasyStrefy({ typ: strefa.typ, budynki: B, siec: siecOsiedla(strefa, e.map((q) => q.b)), grunt }); };
  licz();
  for (let t = 0; t < 2000 && z.poziom < 2; t++) {
    let zmiana = false; for (const e of krok(W, 1, [], opcje)) if (e.typ === 'przejscie' || e.typ === 'plac' || e.typ === 'poziom') { zmiana = true; if (e.typ === 'plac') placow++; }
    if (zmiana) licz(); else if (t % 6) continue;
    if (!z.e.some((q) => q.stary)) continue;
    for (const e of z.e) if (e.st === 0 || e.st === 1 || e.st === 2 || e.st === 4) {
      const L = T.podlogi.get(e.b.id); sprawdzonych++; if (!e.stary && z.e.some((q) => q.stary && q.st !== 6)) nowychObokStarych++;
      for (const q of rzutBudynku(e.b, 8)) { const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2; for (const [px, py] of q) { const x = cx + (px - cx) * 0.9, y = cy + (py - cy) * 0.9, c = T.kratka.w(x, y), h = c ? Math.min(grunt(x, y), c.L) : grunt(x, y); assert.ok(h < L + 0.5, `${e.stary ? 'stary' : 'nowy'} dom ${e.b.id} w ziemi na ${(h - L).toFixed(1)} m w ${t}. sekundzie`); } }
    }
  }
  assert.equal(z.poziom, 2); assert.ok(placow > 4 && sprawdzonych > 500 && nowychObokStarych > 100, `${placow} placów, ${sprawdzonych} sprawdzeń, ${nowychObokStarych} nowych obok starych`);
  // strona liczy tarasy właśnie wtedy: bez tego nowe domy stały w stoku przez minutę, do kilku rozbiórek
  assert.match(readFileSync(new URL('../dema/budowa-miasta.js', import.meta.url), 'utf8'), /e\.typ === 'plac'\) zlecTarasy\(e\.k\)/);
});

test('wysokość miasta: taras ścina grunt pod domem, dom i rezydencja stoją na jego poziomie, a po usunięciu wszystko wraca', () => {
  const { strefy, pole, grunt } = miasto(), s = strefy.find((q) => q.strefa.typ === 'mieszkaniowa'), T = tarasyStrefy({ typ: s.strefa.typ, budynki: s.budynki, siec: siecOsiedla(s.strefa, s.budynki), grunt });
  const P = []; for (const b of s.budynki) for (const p of wewnatrz(b)) P.push(p); const bylo = P.map(([x, y]) => pole.wysokosc(x, y));
  const r = pole.ustawTarasy(s.strefa.klucz, T); assert.ok(r && r.x1 > r.x0 && pole.ramkaTarasow && pole.sciete.some((v) => v > 0));
  const wys = Object.assign((x, y) => pole.wysokosc(x, y), { podlogi: pole.podlogi });
  for (const b of s.budynki) {
    const L = T.podlogi.get(b.id), nad = NAD_GRUNTEM; assert.equal(podlogaBudynku(b, wys), L + nad);
    assert.equal(podlogaBudynku({ ...b, podloga: 'gora', przedRez: { podloga: b.podloga } }, wys), L + nad, 'rezydencja przejmuje taras domu');
    for (const [x, y] of wewnatrz(b)) assert.ok(pole.wysokosc(x, y) <= L + 0.13, 'grunt pod domem wystaje nad taras');
  }
  assert.ok(P.some(([x, y], i) => pole.wysokosc(x, y) < bylo[i] - 1)); assert.ok(P.every(([x, y], i) => pole.bezTarasow(x, y) === bylo[i]), 'grunt sprzed ścięcia ma zostać');
  pole.ustawTarasy(s.strefa.klucz, null);
  assert.deepEqual(P.map(([x, y]) => pole.wysokosc(x, y)), bylo); assert.equal(pole.podlogi.size, 0); assert.ok(!pole.sciete.some((v) => v)); assert.equal(pole.kratkaTarasow.ile, 0);
});

test('poziom domu: droga z garażem za domem i wysoki stok podnoszą go, zakład stoi równo z bramą', () => {
  const b = { id: 'a', x: 0, y: 0, obrot: 0, dl: 30, gl: 24, podloga: 'ulica' }, stok = (s) => (x, y) => s * (y + 12), tyl = { x: 0, y: 12 };
  assert.ok(Math.abs(poziomDomu(b, null, 'mieszkaniowa', stok(0)).L) < 1e-9);
  assert.ok(Math.abs(poziomDomu(b, tyl, 'mieszkaniowa', stok(0.1)).L - 2.4) < 0.01, 'dom stoi równo z drogą za nim');
  assert.ok(Math.abs(poziomDomu(b, { x: 0, y: -12 }, 'mieszkaniowa', stok(0.1)).L) < 0.1, 'garaż od ulicy: dom zostaje przy chodniku');
  const L = poziomDomu(b, null, 'mieszkaniowa', stok(0.4)).L; assert.ok(L > 5 && 0.4 * 24 - L <= TARASY.tyl + 0.3, `mur z tyłu ${(9.6 - L).toFixed(1)} m`);
  assert.ok(Math.abs(poziomDomu(b, tyl, 'przemyslowa', stok(0.1)).L - 2.4) < 0.01);
});

test('praca idzie krokami i daje to samo co na raz: tarasy i położenie gruntu z dziurami', () => {
  const { m, strefy, grunt } = miasto(), s = strefy[0], o = { typ: s.strefa.typ, budynki: s.budynki, siec: siecOsiedla(s.strefa, s.budynki), grunt }, g = krokiTarasow(o); let n = 0, r;
  do { r = g.next(); n++; } while (!r.done);
  const T = tarasyStrefy(o); assert.ok(n > 5, `${n} kroków`); assert.deepEqual(r.value.liczby, T.liczby); assert.deepEqual(r.value.kawalki, T.kawalki);
  for (const k of gruntStrefy(s.strefa, s.budynki, { ziarno: 417, stan: m.stan, handel: true }).kawalki) {
    const q = krokiPolozenia(k, grunt, T.kratka); let w; do w = q.next(); while (!w.done);
    const na = polozNaTerenie(k, grunt, T.kratka); assert.deepEqual(w.value.pozycje, na.pozycje); assert.deepEqual(w.value.indeksy, na.indeksy);
  }
});
