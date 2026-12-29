// NOWA GRA — CELOWANIE W CZĘŚĆ OKRĘTU (hologram namierzonego celu): części modelu, skupienie ognia automatu i salwy rakiet, odsłonięcie
// reaktora, uszkodzenia celu w migawce. Rdzeń w Node: node --test tests/skupienieOgnia.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';

const BEZ = { skip: saDaneOkretow ? false : 'brak danych okrętów w assets/statki-szkielet' };
const moduly = async () => ({
  ...await import('../src/okrety-szkielet/walka/czesci.js'), ...await import('../src/okrety-szkielet/walka/bronie.js'),
  ...await import('../src/okrety-szkielet/wnetrznosci/strefy.js'), ...await import('../src/okrety-szkielet/migawka.js')
});

/** Gracz w miejscu, cel burtą do niego `odl` j. przed dziobem, działa na automacie, zasięgi jak w grze. */
async function pojedynek(cel = 'bellator', odl = 2600) {
  const m = await moduly(), sc = await scenaAi('atlas', cel === 'bellator' ? [] : [cel]);
  while (sc.okrety.length > 1) sc.usunOkret(sc.okrety[1].id);
  sc.wnetrznosci.ustaw(true); sc.walka.ustawNastawy({ ...m.NASTAWY_GRY, zasoby: false });
  const g = sc.gracz, p = g.model.bodies[0].pos;
  const id = sc.dodajOkret(cel, { x: p.x + odl, y: p.y + 700, z: p.z + 40, kurs: Math.PI / 2 }), t = sc.walka.okretId(id);
  sc.krok();
  sc.walka.autoGrup(g.id, (1 << m.GRUPY.DZIALA) | (1 << m.GRUPY.BATERIA));
  sc.walka.celeWskazane(g.id, [id]);
  return { m, sc, g, t, W: g.walka };
}
const kroki = (sc, n) => { for (let i = 0; i < n; i++) sc.krok(); };
/** Odległość dwóch punktów z tablic (rama M celu). */
const odl = (A, a, B, b) => Math.sqrt((A[a] - B[b]) ** 2 + (A[a + 1] - B[b + 1]) ** 2 + (A[a + 2] - B[b + 2]) ** 2);

test('części: wieże z numerami walki, silniki, reaktor; miejsce z pozy zgadza się ze spoczynkowym na całym okręcie', BEZ, async () => {
  const { m, sc, t } = await pojedynek(), C = m.czesciOkretu(t), p = new Float64Array(3);
  assert.equal(C.rodzaj.filter((r) => r === m.CZESC.BRON).length, t.walka.n);
  assert.ok(C.rodzaj.includes(m.CZESC.SILNIK) && C.rodzaj.filter((r) => r === m.CZESC.RDZEN).length === 1);
  for (let i = 0; i < C.n; i++) {
    assert.ok(m.punktCzesci(sc, t, C.rodzaj[i], C.nr[i], p), `część ${i} jest`);
    assert.ok(odl(p, 0, C.p, i * 3) < 4, `część ${i}: ${odl(p, 0, C.p, i * 3)} j. od miejsca spoczynkowego`);
  }
  const mars = (await scenaAi('atlas', ['supercapital-mars'])).okrety[1], D = m.czesciOkretu(mars);
  assert.ok(m.indeksCzesci(D, m.CZESC.DZIALO, 0) >= 0, 'bateria Deimos jest częścią do zniszczenia');
});

test('skupienie: automat bije w jedną wieżę, aż padnie, potem wraca do kadłuba; bez skupienia losowanie bez zmian', BEZ, async () => {
  const { m, sc, g, t, W } = await pojedynek(), C = m.czesciOkretu(t);
  const cel = C.nr[C.rodzaj.indexOf(m.CZESC.BRON)];
  assert.equal(sc.walka.skupienie(g.id, t.id, m.CZESC.BRON, cel), true);
  sc.krok();
  const wCel = () => { let n = 0, w = 0; for (let i = 0; i < W.n; i++) if (W.celA[i] === t.id) { n++; if (odl(W.celL, i * 3, W.skupP, 0) < 1e-6) w++; } return { n, w }; };
  const a = wCel();
  assert.ok(a.n > 3 && a.w > a.n * 0.7, `wieże w części ${a.w} / ${a.n}`);
  let n = 0;
  while (t.walka.zyje[cel] && n < 60 * 40) { sc.krok(); n++; }
  assert.equal(t.walka.zyje[cel], 0, 'wskazana wieża zniszczona');
  kroki(sc, 2);
  assert.equal(W.skupCel, -1, 'skupienie kończy się z częścią');
  if (t.dzialajacy) { const b = wCel(); assert.ok(b.n > 0 && new Set(Array.from({ length: W.n }, (_, i) => (W.celA[i] === t.id ? W.celL[i * 3].toFixed(3) : ''))).size > 3, 'znowu różne punkty kadłuba'); }
});

test('skupienie: punkt kadłuba, zdjęcie, cel usunięty; siebie nie da się wskazać', BEZ, async () => {
  const { m, sc, g, t, W } = await pojedynek();
  sc.walka.skupienie(g.id, t.id, m.CZESC.PUNKT, 0, 30, 5, 8); kroki(sc, 2);
  assert.ok(Array.from({ length: W.n }, (_, i) => i).some((i) => W.celA[i] === t.id && W.celL[i * 3] === 30 && W.celL[i * 3 + 2] === 8));
  sc.walka.skupienie(g.id, -1); assert.equal(W.skupCel, -1);
  assert.equal(sc.walka.skupienie(g.id, g.id, m.CZESC.PUNKT), false);
  sc.walka.skupienie(g.id, t.id, m.CZESC.SILNIK, 0); sc.usunOkret(t.id); sc.krok();
  assert.equal(W.skupCel, -1, 'okrętu nie ma');
});

test('salwa rakiet leci dokładnie we wskazaną część, a bez wskazania w różne miejsca', BEZ, async () => {
  const { m, sc, g, t, W } = await pojedynek('bellator', 5000), C = m.czesciOkretu(t), i = m.indeksCzesci(C, m.CZESC.SILNIK, 0), p = new Float64Array(3);
  const cele = () => { const L = []; for (let r = 0; r < sc.walka.rakCel.length; r++) if (sc.walka.rakCel[r] === t.id) L.push(Array.from(sc.walka.rakLok.subarray(r * 3, r * 3 + 3))); return L; };
  sc.walka.autoGrup(g.id, 0);
  sc.walka.skupienie(g.id, t.id, m.CZESC.SILNIK, C.nr[i]); sc.krok();
  assert.ok(sc.walka.salwaRakiet(g.id) > 3); sc.krok();
  m.punktCzesci(sc, t, m.CZESC.SILNIK, C.nr[i], p);
  const L = cele();
  assert.ok(L.length > 3 && L.every((q) => odl(q, 0, p, 0) < 6), `cele rakiet ${JSON.stringify(L.slice(0, 3))}, silnik ${p}`);
});

test('reaktor odsłania dopiero rozbite poszycie nad nim', BEZ, async () => {
  for (const k of ['bellator', 'supercapital-mars', 'pancernik-tn', 'custos']) {
    const { m, sc, t } = await pojedynek(k), L = m.oslonyRdzenia(t)[0];
    assert.equal(m.odslonieteRdzenie(t), 0, `${k}: na całym okręcie reaktora nie widać`);
    // płyty daleko od komory: dalej nie widać
    const osl = new Set(L.flatMap((Q) => Q.filter((_, j) => j % 4 === 0))), M = t.stan.M;
    let ile = 0;
    for (let o = 0; o < t.stan.grodzieOd && ile < 40; o++) if (M.typ[o] === 0 && !osl.has(o)) { t.stan.stan[o] = 1; ile++; }
    assert.equal(m.odslonieteRdzenie(t), 0, `${k}: dziura gdzie indziej`);
    const Q = L[0]; for (let j = 0; j < Q.length; j += 4) t.stan.stan[Q[j]] = 1;
    assert.equal(m.odslonieteRdzenie(t), 1, `${k}: bez płyt nad komorą`);
    void sc;
  }
});

test('migawka: uszkodzenia okrętu z podglądu z wieżami i bajtem reaktora, gracz bez zmian, po zdjęciu cisza', BEZ, async () => {
  const { m, sc, t } = await pojedynek(), znane = { wolne: new Map(), stan: new Map() }, n = t.stan.n;
  const paczka = (pelna = false) => m.zbierzPaczke(sc, znane, pelna).paczka.okrety;
  sc.walka.autoGrup(sc.gracz.id, 0);
  assert.equal(paczka(true)[1].uszkodzenia, undefined, 'bez podglądu nic nie idzie');
  sc.podglad = t.id;
  const cale = paczka()[1].uszkodzenia;
  assert.ok(cale && cale.length === m.STREF + n + 1 && cale.every((v) => v === 0));
  kroki(sc, 6); assert.equal(paczka()[1].uszkodzenia, undefined, 'bez zmian — bez bajtów');
  const o = t.walka.def[0].o; t.stan.hp[o] *= 0.5;
  for (const Q of [m.oslonyRdzenia(t)[0][0]]) for (let j = 0; j < Q.length; j += 4) t.stan.stan[Q[j]] = 1;
  kroki(sc, 6);
  const L = paczka(), u = L[1].uszkodzenia;
  assert.ok(u && Math.abs(u[m.STREF + o] - 128) <= 1, 'ubytek HP wieży');
  assert.equal(u[m.STREF + n], 1, 'reaktor odsłonięty');
  assert.ok(L[0].uszkodzenia === undefined || L[0].uszkodzenia.length === m.STREF + sc.gracz.stan.n);
  sc.podglad = -1; t.stan.hp[o] *= 0.5; kroki(sc, 6);
  assert.equal(paczka()[1].uszkodzenia, undefined);
});

test('Gungnir: narysowana linia tnie na skos i obraca się z celem; linia wzdłuż strzału daje zwykłe cięcie pionowe', BEZ, async () => {
  const { odcinekLinii, odcinekCiecia } = await import('../src/okrety-szkielet/walka/superbronie.js');
  const od = new Float64Array(3), dp = new Float64Array(3), a = new Float64Array(3), b = new Float64Array(3), r = Math.SQRT1_2;
  odcinekLinii([0, 0, 0], [1000, 0, 0], [0, r, r], od, dp);
  assert.ok(Math.abs(Math.sqrt((dp[0] - od[0]) ** 2 + (dp[1] - od[1]) ** 2 + (dp[2] - od[2]) ** 2) - 720) < 1e-6 && Math.abs(dp[1] - dp[2]) < 1e-9 && dp[1] > 200, 'skos 45°, długość 720');
  odcinekLinii([0, 0, 0], [1000, 0, 0], [0.999, 0, 0.02], od, dp); odcinekCiecia([0, 0, 0], [1000, 0, 0], 0, a, b); assert.deepEqual([od, dp], [a, b]);
  const { sc, t } = await pojedynek(), S = sc.superbronie; sc.walka.autoGrup(sc.gracz.id, 0);
  assert.equal(S.uruchom('gungnir', { okret: t.id, lokalny: [0, 0, 0] }, [r, 0, r]), 'ok');
  sc.krok(); const R = t.model.ramaM.R, s = S.stan;
  assert.ok(Math.abs(s.kx - (R[0] + R[2]) * r) < 1e-6 && Math.abs(s.kz - (R[6] + R[8]) * r) < 1e-6, 'kierunek w świecie z ramy celu');
  for (let i = 0; i < 60 * 8 && s.faza !== 'zanik'; i++) sc.krok();
  assert.ok(s.belki > 0, `przecięte belki ${s.belki}`);
  const N = [0, 0, 0]; for (let q = 0; q < 3; q++) N[q] = S.doP[q] - S.od[q];
  assert.ok(Math.abs(N[2]) > 150, 'cięcie ma część pionową'); assert.ok(Math.sqrt(N[0] ** 2 + N[1] ** 2) > 150, 'i część w bok');
  assert.equal(S.uruchom('gungnir', { okret: t.id, lokalny: [0, 0, 0] }, [NaN, 0, 0]) === 'ok' && S.maKier, false);
});
