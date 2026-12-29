// Podwórka dużych domów, zieleń przy murach i półki w wysokich murach (`podworkaOsiedla.js`, `tarasyOsiedla.js`), meble ulicy (`osiedleSiatka.js`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { PODWORKA_MODELI } from '../src/game/cityBuilder/podworkaModeli.js';
import { BETON, PODWORKA, polozPodworko, rzutDzialki, ukladPodworka } from '../src/game/cityBuilder/podworkaOsiedla.js';
import { NAD_GRUNTEM, SCHODY, schodyDomow, schodyPrzyDrzwiach } from '../src/game/cityBuilder/podlogaBudynku.js';
import { TARASY, tarasyStrefy } from '../src/game/cityBuilder/tarasyOsiedla.js';
import { KATALOG_DRZEW } from '../src/game/cityPlan/lasy.js';
import { Bufor } from '../src/game/cityPlan/grunt/bufor.js';
import { R } from '../src/game/cityPlan/grunt/przekroje.js';
import { odegnijZeSwiata, wygnijDoSwiata } from '../src/game/cityPlan/giecieBudynkow.js';
import { Linia, Zajete, prostokat4, rozdzielone, rzutBudynku } from '../src/game/cityBuilder/osiedleGeometria.js';
import { dojsciaBudynkow } from '../src/game/cityBuilder/osiedleGrunt.js';
import { siecOsiedla } from '../src/game/cityBuilder/drogiOsiedli.js';
import { pozaSchodami, siatkaStrefy } from '../src/game/cityBuilder/osiedleSiatka.js';
import { utworzMiasto, wykonaj, strefaMiasta } from '../src/game/cityBuilder/miastoBudowy.js';
import { ZABUDOWA_DOMYSLNA, ZESTAWY_STREF, wariantBudynku } from '../src/game/cityBuilder/katalogBudowy.js';
import { budynkiPoziomu } from '../src/game/cityBuilder/wzrostBudowy.js';
import { odlKsztaltu } from '../src/game/cityPlan/ksztalty.js';

const BOK = { 52: 51.7, 78: 77.7, 104: 103.7 }, DUZE = Object.keys(PODWORKA_MODELI).filter((n) => /^tn-(os|kw|pg)-/.test(n));
const rozmiar = (n) => { const m = /-(\d+)(?:x(\d+))?-/.exec(n); return m[2] ? [BOK[m[1]], BOK[m[2]]] : [+m[1] + 5.2, /^tn-pg/.test(n) ? 54.4 : 23.2]; };
const wejscia = (dl, gl, q = 0) => [{ x: q * 4, y: -gl / 2, nx: 0, ny: -1 }, { x: dl / 2, y: gl * 0.2, nx: 1, ny: 0, auto: true }];
const uklad = (n, ziarno, q = 0) => { const [dl, gl] = rozmiar(n); return ukladPodworka(rzutDzialki(n), { dl, gl, wejscia: wejscia(dl, gl, q), ziarno, gatunki: KATALOG_DRZEW }); };
const odR = (r, x, y) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - y, 0, y - r[3])), wPierscieniu = (p, x, y) => { let w = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) w = !w; return w; }, naTrawie = (U, x, y) => U.trawniki.some((o) => o.pierscienie.filter((p) => wPierscieniu(p, x, y)).length % 2 === 1);

test('tabela działek zna każdy model domu mieszkalnego i zgadza się z plikami', async () => {
  const { RODZINY, rzutModelu } = await import('../scripts/budowa-podworka-modeli.mjs'), K = 'dema/budynki-miasta/tn2', pliki = readdirSync(K).filter((f) => RODZINY.test(f));
  assert.deepEqual(Object.keys(PODWORKA_MODELI).sort(), pliki.map((f) => f.slice(0, -4)).sort(), 'nowy albo usunięty model: puść scripts/budowa-podworka-modeli.mjs');
  for (const f of pliki.filter((_, i) => i % 9 === 0)) assert.deepEqual(rzutModelu(`${K}/${f}`), PODWORKA_MODELI[f.slice(0, -4)], `${f}: puść scripts/budowa-podworka-modeli.mjs`);
});

test('podwórko: trawnik na większości wolnego betonu, nic nie stoi w ścianie ani poza działką, dojścia od wejść dochodzą do chodników', () => {
  let ile = 0, bez = 0;
  for (const n of DUZE) for (const ziarno of [3, 77, 1234]) {
    const U = uklad(n, ziarno), M = rzutDzialki(n), [dl, gl] = rozmiar(n), gdzie = `${n}/${ziarno}`; if (!U) { bez++; continue; }
    ile++;
    assert.ok(U.trawy > 0.6 * U.pole, `${gdzie}: trawy ${U.trawy.toFixed(0)} z ${U.pole.toFixed(0)} m²`);
    for (const o of U.trawniki) for (const p of o.pierscienie) for (const [x, y] of p) { assert.ok(Math.abs(x) < dl / 2 - 1 && Math.abs(y) < gl / 2 - 1, `${gdzie}: trawnik poza działką`); for (const r of M.b) assert.ok(odR(r, x, y) > 0.7, `${gdzie}: trawnik w ścianie`); }
    for (const t of U.drzewa) { assert.ok(naTrawie(U, t.x, t.y), `${gdzie}: drzewo na betonie`); assert.ok(Math.min(...[...M.b, ...M.w].map((r) => odR(r, t.x, t.y))) - t.korona > 0.15, `${gdzie}: korona w ścianie`); for (const m of U.miejsca) if (m.rodzaj === 'boisko' || m.rodzaj === 'zabawa') assert.ok(odR(m.r4, t.x, t.y) > 1.9, `${gdzie}: drzewo na boisku`); }
    for (const q of [...U.krzewy, ...U.rabaty, ...U.meble]) assert.ok(naTrawie(U, q.x, q.y), `${gdzie}: zieleń albo mebel na chodniku ${q.x.toFixed(1)}, ${q.y.toFixed(1)}`);
    for (const m of U.miejsca) for (const r of M.b) assert.ok(!(m.r4[0] < r[2] && m.r4[2] > r[0] && m.r4[1] < r[3] && m.r4[3] > r[1]), `${gdzie}: ${m.rodzaj} w domu`);
    // furtka i brama: od krawędzi działki idzie dojście, którego nie zarasta trawa
    for (const w of wejscia(dl, gl)) { const x = w.x - w.nx * 1.6, y = w.y - w.ny * 1.6; assert.ok(!naTrawie(U, x, y), `${gdzie}: trawnik zagradza ${w.auto ? 'bramę' : 'furtkę'}`); assert.ok(U.dojscia.some((r) => odR(r, x, y) < 0.01) || M.b.some((r) => odR(r, x, y) < 3), `${gdzie}: brak dojścia`); }
  }
  assert.ok(ile > 50 && bez < 12, `${ile} podwórek, ${bez} działek bez miejsca`);
});

test('duże podwórko ma boisko albo plac zabaw, a dwa sąsiednie domy tego samego modelu nie są takie same', () => {
  for (const n of DUZE.filter((q) => /^tn-(os|kw-104)/.test(q))) {
    const A = uklad(n, 11), B = uklad(n, 12), podpis = (U) => U.miejsca.map((m) => `${m.rodzaj}@${m.x.toFixed(0)},${m.y.toFixed(0)}`).join(';');
    assert.ok(A.miejsca.some((m) => ['boisko', 'zabawa', 'zabawa_mala'].includes(m.rodzaj)), `${n}: ${podpis(A)}`); assert.ok(A.drzewa.length >= 14, `${n}: ${A.drzewa.length} drzew`);
    assert.notEqual(podpis(A), podpis(B), n); assert.deepEqual(uklad(n, 11), A, 'to samo ziarno, to samo podwórko');
  }
});

test('podwórko domu giętego po łuku leży w jego działce, na wysokości betonu modelu, i pokrywa cały trawnik', () => {
  const n = 'tn-pg-44-w-z1', [dl, gl] = rozmiar(n), b = { id: 'd', x: 40, y: -25, obrot: 0.7, dl, gl, luk: { kappa: 0.009, yF: -gl / 2, xMin: -dl / 2, xMax: dl / 2 } }, U = uklad(n, 5), B = new Bufor(1000), z = 12.4, P = polozPodworko(B, b, U, { z, ziarno: 5, gatunki: KATALOG_DRZEW, rabaty: 1.6 }), g = { x: b.x, y: b.y, obrot: b.obrot, kappa: b.luk.kappa, yF: b.luk.yF };
  let trawa = 0, brzeg = 0;
  for (const k of B.wynik()) for (let i = 0; i < k.indeksy.length; i += 3) {
    const T = [0, 1, 2].map((q) => k.indeksy[i + q]), W = T.map((v) => [k.pozycje[3 * v] + k.ox, k.pozycje[3 * v + 1] + k.oy, k.pozycje[3 * v + 2]]);
    for (const [x, y, h] of W) { const [u, v] = odegnijZeSwiata(x, y, g); assert.ok(Math.abs(u) < dl / 2 && Math.abs(v) < gl / 2, 'poza działką'); assert.ok(h > z - 0.05 && h < z + 0.09, `wysokość ${(h - z).toFixed(3)}`); }
    if (k.pow[4 * T[0]] !== R.trawnik) continue;
    const pole = ((W[1][0] - W[0][0]) * (W[2][1] - W[0][1]) - (W[2][0] - W[0][0]) * (W[1][1] - W[0][1])) / 2;
    if (k.pow[4 * T[0] + 3] !== 2) { trawa += pole; continue; }
    // ciemniejszy brzeg: osobny pas nad trawnikiem, zwrócony do góry, `t` — odległość od krawężnika
    brzeg += pole; assert.ok(pole > -1e-4, 'pas brzegu wywrócony'); for (const [q, v] of T.entries()) { const d = k.pow[4 * v + 2]; assert.ok(d === 0 || d === PODWORKA.brzeg, `odległość ${d}`); assert.ok(W[q][2] > z + PODWORKA.trawnik && W[q][2] < z + PODWORKA.kraweznik); }
  }
  // w głębi działki łuk jest ciaśniejszy, więc trawnik jest tam mniejszy niż na planie
  let wzor = 0; for (const o of U.trawniki) for (const p of o.pierscienie) { const Q = p.flatMap((a, i) => { const c = p[(i + 1) % p.length]; return Array.from({ length: 20 }, (_, k) => wygnijDoSwiata(a[0] + (c[0] - a[0]) * k / 20, a[1] + (c[1] - a[1]) * k / 20, g, [0, 0])); }); wzor += Q.reduce((s, a, i) => { const c = Q[(i + 1) % Q.length]; return s + (a[0] * c[1] - c[0] * a[1]) / 2; }, 0); }
  assert.ok(Math.abs(trawa - wzor) < 0.06 * wzor, `trawnik ${trawa.toFixed(0)} z ${wzor.toFixed(0)} m²`);
  assert.ok(brzeg > 20 && brzeg < trawa * 0.6, `brzeg ${brzeg.toFixed(0)} m²`);
  assert.ok(P.length > 8 && P.every((p) => p.dom === 'd' && Number.isFinite(p.x) && Number.isFinite(p.kat) && p.z >= 0 && p.z < 0.2));
});

// ------------------------------------------------------------------------------------------------ na zboczu

const O = 26, stok = (x, y) => 0.09 * x + 0.05 * y, model = (b) => { const l = ZESTAWY_STREF.mieszkaniowa['terranova-nowe'].elementy[b.klocek]; return Array.isArray(l) ? l[wariantBudynku(b.id, l.length)] : l; };
function osiedle(typ = 'mieszkaniowa') {
  const m = utworzMiasto({ ziarno: 417, zabudowa: ZABUDOWA_DOMYSLNA, osiedla: true }), rob = (p) => { const r = wykonaj(m, p); if (!r.ok && !/mają już ten typ/.test(r.blad)) throw new Error(r.blad); };
  for (const [a, b, c, d] of [[7, 0, 28, 0], [28, 0, 28, 13], [28, 13, 7, 13]]) rob({ typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[a * O, b * O], [c * O, d * O]] });
  for (const y of [3, 10]) rob({ typ: 'wylej', strefa: typ, x: 17.5 * O, y: y * O });
  return m;
}
test('tarasy: podwórka przy dużych domach, pas zieleni przy małych, wszystko na wysokości podłogi i nigdy w środku domu', () => {
  const m = osiedle(); let podworek = 0, pasow = 0, balustrad = 0, malych = 0;
  for (const s of m.stan.strefy) for (const lv of [2, 3]) {
    const { strefa } = strefaMiasta(m, s.klucz), B = budynkiPoziomu(m, s.klucz, lv), siec = siecOsiedla(strefa, B), o = { typ: strefa.typ, budynki: B, siec, grunt: stok }, T = tarasyStrefy({ ...o, podworka: { model, gatunki: KATALOG_DRZEW, rabaty: 1.6, ziarno: 417 } }), goly = tarasyStrefy(o);
    assert.deepEqual([...T.podlogi], [...goly.podlogi], 'zieleń nie zmienia poziomu domów'); assert.equal(goly.propy.length, 0);
    podworek += T.liczby.podworka; pasow += T.liczby.pasy; const dom = new Map(B.map((b) => [b.id, b]));
    for (const p of T.propy) {
      const b = dom.get(p.dom), M = rzutDzialki(model(b)), z = p.z - T.podlogi.get(b.id) - NAD_GRUNTEM - BETON, kappa = b.luk ? b.luk.kappa || 0 : 0, [u, v] = odegnijZeSwiata(p.x, p.y, { x: b.x, y: b.y, obrot: b.obrot, kappa, yF: b.luk ? b.luk.yF : -b.gl / 2 });
      assert.ok(z > -0.01 && z < 0.4, `${p.rodzina} ${z.toFixed(2)} m nad betonem`); assert.ok(Math.abs(u) < b.dl / 2 && Math.abs(v) < b.gl / 2, `${p.rodzina} poza działką`); if (p.rodzina === 'barierka') balustrad++;
      for (const r of M.b) assert.ok(odR(r, u, v) > 0, `${p.rodzina} w domu ${b.klocek}`);
    }
    // rezydencja patrycjusza ma własny ogród
    const duzy = B.find((b) => T.propy.some((p) => p.dom === b.id && p.rodzina === 'lawka')); if (duzy) { const T2 = tarasyStrefy({ ...o, budynki: B.map((b) => (b === duzy ? { ...b, przedRez: { podloga: b.podloga } } : b)), podworka: { model, gatunki: KATALOG_DRZEW, ziarno: 417 } }); assert.ok(!T2.propy.some((p) => p.dom === duzy.id)); }
    // to samo z małą działką: pas zieleni przy murze znika razem ze zwykłym domem
    const maly = B.find((b) => T.propy.some((p) => p.dom === b.id) && /^lz-/.test(b.klocek)); if (maly) { malych++; const T3 = tarasyStrefy({ ...o, budynki: B.map((b) => (b === maly ? { ...b, model: 'tn-rw-24-z1', przedRez: { podloga: b.podloga } } : b)), podworka: { model, gatunki: KATALOG_DRZEW, ziarno: 417 } }); assert.ok(!T3.propy.some((p) => p.dom === maly.id)); }
  }
  assert.ok(podworek >= 2 && pasow >= 10 && balustrad >= 20, `${podworek} podwórek, ${pasow} pasów, ${balustrad} balustrad`);
  assert.ok(malych > 0);
  // biura i galerie mają własny chodnik do granicy działki
  for (const typ of ['biurowa', 'handlowa']) { const m2 = osiedle(typ); for (const s of m2.stan.strefy) { const { strefa, budynki: B } = strefaMiasta(m2, s.klucz), T = tarasyStrefy({ typ: strefa.typ, budynki: B, siec: siecOsiedla(strefa, B), grunt: stok, podworka: { model: () => 'tn-kw-78-w-z1', gatunki: KATALOG_DRZEW, ziarno: 417 } }), D = B.flatMap((b) => rzutBudynku(b)); assert.equal(T.liczby.podworka + T.liczby.pasy, 0); for (const p of T.propy) assert.ok(D.every((q) => rozdzielone(prostokat4(p.x, p.y, 0, 0.1, 0.1), q, 0)), `${typ}: ${p.rodzina} na działce`); } }
});

test('mur wyższy niż 6 m dzieli się na dwa stopnie, a półka nie wchodzi na drogę, cudzą działkę ani poza strefę', () => {
  const b = { id: 'a', klocek: 'x', x: 0, y: 0, obrot: 0, dl: 50, gl: 24, podloga: 'osiedle', rzad: 1 }, siec = { budynki: {}, odcinki: [{ klasa: 'boczna', rodzaj: 'droga', szer: 5, chodnik: 1.5, pkt: [[60, -100], [60, 100]] }], place: [], wjazdy: [] }, skarpa = (x, y) => Math.max(0, Math.min(1, (y - 4) / 8)) * 17;
  const T = (o = {}) => tarasyStrefy({ typ: 'mieszkaniowa', budynki: [b], siec, grunt: skarpa, wStrefie: () => true, podworka: { model: () => null, gatunki: KATALOG_DRZEW }, ...o }), dwa = T(), jeden = T({ wStrefie: null });
  assert.ok(jeden.liczby.najwyzszy > TARASY.wysoki && jeden.polki.length === 0, `mur ${jeden.liczby.najwyzszy}`);
  assert.ok(dwa.polki.length >= 1 && dwa.liczby.najwyzszy <= jeden.liczby.najwyzszy / 2 + 0.6, `mur ${jeden.liczby.najwyzszy} → ${dwa.liczby.najwyzszy}`);
  assert.ok(dwa.propy.length > 5 && dwa.propy.every((p) => p.rodzina === 'las' && p.z >= 0.14) && dwa.propy.some((p) => p.z > 4), 'zieleń stoi na półce');
  for (const q of dwa.polki) for (const [x, y] of q.p) assert.ok(Math.abs(x) <= 25 + 3.3 && y <= 12 + 3.3);
  assert.equal(T({ wStrefie: (x, y) => y < 12.2 && Math.abs(x) < 25.2 }).polki.length, 0, 'za granicą strefy');
  assert.equal(T({ siec: { ...siec, odcinki: [{ ...siec.odcinki[0], pkt: [[-80, 16.5], [80, 16.5]] }] } }).polki.filter((q) => q.p.some(([, y]) => y > 12.6)).length, 0, 'na drodze');
});

// ------------------------------------------------------------------------------------------------ meble ulicy

test('meble ulicy: są wszystkie rodzaje, nic nie stoi w domu, na jezdni, w drzwiach ani na innym meblu', () => {
  const RZUT = { wiata: [4.95, 1.7], stojak: [2.55, 0.81], szafka: [1.04, 0.44], donica_uliczna: [1.82, 0.76], sygnalizator: [0.56, 0.63], hydrant: [0.42, 0.38], tablica: [1.04, 0.34], latarnia: [0.4, 0.4], lawka: [2, 0.6], kosz: [0.6, 0.6], lampa_niska: [0.2, 0.2] }, ile = {};
  for (const typ of ['mieszkaniowa', 'handlowa', 'biurowa']) { const m = osiedle(typ); for (const s of m.stan.strefy) {
    const { strefa, budynki } = strefaMiasta(m, s.klucz), siec = siecOsiedla(strefa, budynki), W = siatkaStrefy(m.stan, strefa, budynki, 417), domy = new Zajete(24), meble = new Zajete(12), D = dojsciaBudynkow(siec), drogi = siec.odcinki.filter((o) => o.rodzaj === 'droga' && o.klasa !== 'podjazd').map((o) => ({ L: new Linia(o.pkt), h: o.szer / 2 })); for (const b of budynki) for (const q of rzutBudynku(b)) domy.dodaj(q, b.id);
    for (const p of W.propy) {
      const r = p.rodzina === 'donica_uliczna' && p.wariant === 2 ? [1.6, 1.55] : RZUT[p.rodzina], q = prostokat4(p.x, p.y, p.kat + Math.PI / 2, r[0] - 0.05, r[1] - 0.05), gdzie = `${typ} ${p.rodzina} ${p.x}, ${p.y}`; ile[p.rodzina] = (ile[p.rodzina] || 0) + 1;
      assert.ok(odlKsztaltu(strefa.ksztalt, p.x, p.y) < 0, `${gdzie} poza strefą`); assert.ok(!domy.trafia(q, -0.02), `${gdzie} w domu`); assert.ok(!drogi.some((o) => q.some(([x, y]) => o.L.rzut(x, y).d < o.h)), `${gdzie} na jezdni`); assert.ok(!meble.trafia(q, 0.1), `${gdzie} na innym meblu`); meble.dodaj(q, p.rodzina);
      for (const d of D) { const dx = d.B[0] - d.A[0], dy = d.B[1] - d.A[1], l = Math.hypot(dx, dy); if (l < 0.3) continue; const u = ((p.x - d.A[0]) * dx + (p.y - d.A[1]) * dy) / l, v = Math.abs((p.x - d.A[0]) * -dy + (p.y - d.A[1]) * dx) / l; assert.ok(!(u > -0.5 && u < l + 0.3 && v < d.szer / 2 + 0.1), `${gdzie} w dojściu`); }
    }
  } }
  for (const r of ['wiata', 'stojak', 'szafka', 'donica_uliczna', 'sygnalizator', 'hydrant', 'latarnia', 'lawka']) assert.ok(ile[r] > 0, `brak: ${r} (${JSON.stringify(ile)})`);
  assert.ok(ile.szafka < ile.latarnia && ile.hydrant < ile.latarnia, JSON.stringify(ile));
});

test('na zboczu mebel ulicy nie stoi w biegu schodów domu, a pozostałe meble zostają', () => {
  assert.equal(schodyPrzyDrzwiach(0, () => 0.1), null, 'próg bez schodów'); assert.equal(schodyPrzyDrzwiach(0, () => 3), null, 'od tej różnicy jest dolne piętro');
  const b = schodyPrzyDrzwiach(2, (x) => 1 - 0.05 * x); assert.equal(b.k, 1, 'schodzą tam, gdzie chodnik się wznosi'); assert.ok(b.H < b.H0 && b.dl > SCHODY.podest + 1);
  let schodow = 0, zdjete = 0, wszystkie = 0;
  for (const typ of ['mieszkaniowa', 'handlowa']) { const m = osiedle(typ); for (const s of m.stan.strefy) {
    const { strefa, budynki } = strefaMiasta(m, s.klucz), siec = siecOsiedla(strefa, budynki), T = tarasyStrefy({ typ, budynki, siec, grunt: stok }), wys = Object.assign((x, y) => { const h = stok(x, y), q = T.kratka.w(x, y); return q ? Math.min(h, q.L) : h; }, { podlogi: T.podlogi });
    const schody = schodyDomow(budynki, new Map(Object.entries(siec.budynki)), wys), przed = siatkaStrefy(m.stan, strefa, budynki, 417).propy, po = pozaSchodami(przed, schody); schodow += schody.length; zdjete += przed.length - po.length; wszystkie += przed.length;
    for (const p of po) for (const q of schody) assert.ok(rozdzielone(prostokat4(p.x, p.y, 0, 0.1, 0.1), q, 0), `${typ} ${p.rodzina} ${p.x}, ${p.y} w schodach`);
  } }
  assert.ok(schodow > 10, `schodów ${schodow}`); assert.ok(zdjete > 0 && zdjete < wszystkie * 0.15, `zdjęte ${zdjete} z ${wszystkie}`);
});
assert.ok(PODWORKA.trawnik > PODWORKA.nawierzchnia);
