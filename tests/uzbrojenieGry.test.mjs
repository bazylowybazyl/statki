// NOWA GRA — UZBROJENIE W DOKU: plan i kolejka montażu na prawdziwych okrętach i w prawdziwym rdzeniu doku, okręt 3D na atrapie karty
// (budowy shaderów, pipeline'y w klatce, macierze wież i obręczy).  node --test tests/uzbrojenieGry.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { daneModelu, saDaneOkretow } from './helpers/aiScena.mjs';
import { NASTAWY_GRY, bronOkretu, lotBroni } from '../src/okrety-szkielet/walka/bronie.js';
import { ramaWiezy } from '../src/okrety-szkielet/walka/walka.js';
import { MAGAZYN, cenaBroni, czasWymiany, doZamiany, wygladBroni } from '../src/okrety-szkielet/dok/uzbrojenie.js';
import { KLASY, KolejkaMontazu, PlanUzbrojenia, klasaGrupy, nazwaBroni, sklad } from '../src/gra/uzbrojenie/plan.js';

const BEZ = { skip: saDaneOkretow ? false : 'brak danych okrętów w assets/statki-szkielet' }, OKRETY = ['atlas', 'supercapital-tn', 'supercapital-mars', 'jacht-tn'];
const lot = (B) => lotBroni(B, NASTAWY_GRY);
/** Okręt, jakiego wymaga plan: dane modelu, stan płyt i broń na gniazdach. */
async function okret(klucz) { const { wiezeModelu } = await import('../src/okrety-szkielet/walka/gniazda.js'), d = await daneModelu(klucz), F = wiezeModelu(d); return { d, stan: { stan: new Uint8Array(d.M.n) }, walka: { def: F.slice() } }; }

test('magazyn: broń fabryczna okrętu stoi pierwsza, każda da się gdzieś osadzić, a zasięg idzie z nastaw gry', BEZ, async () => {
  for (const k of OKRETY) {
    const P = new PlanUzbrojenia(await okret(k), lot), M = P.magazyn(); assert.deepEqual(M.map((g) => g.klasa.id), KLASY.filter((q) => P.gniazda(q.grupa).length).map((q) => q.id), k);
    for (const { klasa, bronie } of M) {
      const G = P.gniazda(klasa.grupa), fabryczne = [...new Set(G.map((i) => P.F[i].bron))]; assert.deepEqual(bronie.slice(0, fabryczne.length).map((b) => b.id), fabryczne, `${k} ${klasa.id}`); assert.equal(new Set(bronie.map((b) => b.id)).size, bronie.length);
      for (const b of bronie) { assert.ok(G.some((i) => P.pasuje(i, b.id)), `${k}: ${b.id} bez gniazda`); assert.equal(b.zasieg, Math.round(lot(bronOkretu(b.id)).zasieg / 100) / 10); assert.equal(b.cena, cenaBroni(b.id)); assert.doesNotMatch(b.nazwa, /Special|undefined/); }
    }
  }
  const A = new PlanUzbrojenia(await okret('supercapital-tn'), lot).magazyn(); assert.deepEqual(A.slice(0, 2).map((g) => g.bronie[0].nazwa), ['Orbis Minor', 'Orbis'], 'wybór na Aquili zaczyna się od broni Terra Novy');
  const blisko = new PlanUzbrojenia(await okret('atlas'), (B) => lotBroni(B, { ...NASTAWY_GRY, zasiegDzial: 1 })), daleko = new PlanUzbrojenia(await okret('atlas'), lot); assert.ok(daleko.karta('railgun_mk2').zasieg > 3 * blisko.karta('railgun_mk2').zasieg);
});

test('plan: gniazdo, para burt i cała klasa, zamiana miejscami, cofanie; gniazdo nigdy nie jest puste', BEZ, async () => {
  const ok = await okret('atlas'), P = new PlanUzbrojenia(ok, lot), G = P.gniazda(1), a = G.find((i) => P.para(i) >= 0), b = P.para(a), id = 'lance_rail_m', fabryka = P.teraz.slice();
  assert.equal(P.para(b), a); assert.equal(P.F[a].gora, P.F[b].gora); assert.ok(P.F[a].p[1] * P.F[b].p[1] < 0, 'para stoi po dwóch burtach');
  assert.deepEqual(P.zaloz(a, 'special_yamato_cannon'), [], 'bateria nie wchodzi na gniazdo działa'); assert.equal(P.dawne.length, 0);
  assert.deepEqual(P.zaloz(a, id), [a]); P.naraz = 'para'; assert.deepEqual(P.zaloz(a, 'helios_laser').sort((x, y) => x - y), [a, b].sort((x, y) => x - y)); P.naraz = 'klasa'; assert.equal(P.zaloz(a, id).length, G.length); assert.deepEqual(P.zmiany, G);
  assert.equal(P.koszt, G.length * cenaBroni(id)); assert.equal(P.zaloz(a, id).length, 0, 'drugi raz nic nie zmienia');
  assert.ok(P.cofnij() && P.plan[a] === 'helios_laser'); assert.ok(P.cofnij() && P.plan[a] === id && P.plan[b] === fabryka[b]);
  // zamiana miejscami dwóch gniazd z różną bronią, zdjęcie cofa zmianę, a nie opróżnia gniazda
  assert.ok(P.przeloz(a, b)); assert.equal(P.plan[b], id); assert.equal(P.plan[a], fabryka[a]); assert.equal(P.przeloz(a, a), false); assert.equal(P.przeloz(a, P.gniazda(2)[0]), false, 'działo nie wejdzie na baterię');
  assert.ok(P.zdejmij(b)); assert.deepEqual(P.plan, fabryka); assert.equal(P.zdejmij(b), false); assert.equal(P.odNowa(), false); assert.equal(P.pierwsze(id), G[0]);
  P.zaloz(a, id, 'jedno'); assert.ok(P.odNowa()); assert.deepEqual(P.zmiany, []); assert.ok(P.plan.every(Boolean)); while (P.cofnij()); assert.deepEqual(P.plan, fabryka);
});

test('pobór mocy: energia strzału na czas przeładowania obok mocy reaktora, bez obrony punktowej; działa balistyczne nic nie biorą', BEZ, async () => {
  const { energiaModelu } = await import('../src/okrety-szkielet/walka/zasoby.js'), { mocBroni } = await import('../src/okrety-szkielet/dok/uzbrojenie.js'), mw = (id) => { const B = bronOkretu(id); return B.energia > 0 ? B.energia / B.przeladowanie : 0; };
  const ok = await okret('supercapital-tn'), P = new PlanUzbrojenia(ok, lot), chce = P.teraz.reduce((s, id, i) => s + (P.F[i].grupa === 4 ? 0 : mw(id)), 0); assert.equal(P.reaktor, energiaModelu('supercapital-tn').moc);
  assert.ok(Math.abs(P.bilans(P.teraz).moc - chce) < 1 && Math.abs(mocBroni(ok) - chce) < 1e-6, 'zbrojownia i panel doku mówią to samo'); assert.ok(chce > 0 && chce <= P.reaktor, `fabryczna Aquila strzela bez przerwy: ${chce.toFixed(0)} z ${P.reaktor} MW`);
  assert.equal(P.karta('railgun_mk2').moc, 0); assert.ok(P.karta('special_plasma_gatling').moc > 50);
});

test('plan: zniszczone gniazdo nie bierze broni, a rozkazy, czas i cena są tymi, które przyjmie dok', BEZ, async () => {
  for (const k of OKRETY) {
    const ok = await okret(k), P = new PlanUzbrojenia(ok, lot); let czas = 0, koszt = 0; const trafione = P.gniazda(4)[1]; ok.stan.stan[P.F[trafione].o] = 1;
    assert.equal(P.zniszczone, 1); for (const { klasa, bronie } of P.magazyn()) for (const b of bronie.slice(0, 3)) P.zaloz(P.gniazda(klasa.grupa).find((i) => P.plan[i] !== b.id && P.pasuje(i, b.id)) ?? P.gniazda(klasa.grupa)[0], b.id, 'jedno');
    P.zaloz(trafione, 'laser_pd_mk1', 'klasa'); assert.equal(P.plan[trafione], P.teraz[trafione], 'zniszczone zostaje przy swoim');
    const R = P.rozkazy(); assert.ok(R.length >= 1); assert.equal(new Set(R.map((r) => r.bron)).size, R.length, 'jedna broń na rozkaz'); assert.deepEqual(R.flatMap((r) => r.gniazda).sort((x, y) => x - y), P.zmiany);
    for (const r of R) { assert.deepEqual(doZamiany(ok, r.gniazda, r.bron), r.gniazda, `${k}: dok odmówiłby ${r.bron}`); czas += czasWymiany(ok, r.gniazda); koszt += r.gniazda.length * cenaBroni(r.bron); } assert.equal(P.czas, czas); assert.equal(P.koszt, koszt);
    // broń zmieniona na okręcie przestaje być zmianą, reszta planu zostaje; trafione w międzyczasie gniazdo wraca do swojej
    const [i] = R[0].gniazda; ok.walka.def[i] = { ...ok.walka.def[i], bron: R[0].bron }; P.odswiez(); assert.ok(!P.zmiany.includes(i)); assert.equal(P.zmiany.length, R.flatMap((r) => r.gniazda).length - 1); const j = P.zmiany[0]; if (j !== undefined) { ok.stan.stan[P.F[j].o] = 1; P.odswiez(); assert.ok(!P.zmiany.includes(j)); }
  }
  assert.equal(klasaGrupy(2).nazwa, 'SPECIAL'); assert.equal(nazwaBroni('special_yamato_cannon'), 'Yamato'); assert.equal(sklad(['mars_flak', 'mars_pd', 'mars_pd']), 'Laser PD ×2, Flak ×1'); for (const L of Object.values(MAGAZYN)) for (const id of L) assert.ok(nazwaBroni(id).length < 18, nazwaBroni(id));
});

test('montaż: trzy rodzaje broni idą do doku po kolei, panel wie, który z ilu, a przerwanie i odlot kasują resztę', BEZ, async () => {
  const { wPorcie } = await import('./helpers/dokScena.mjs'), S = await wPorcie('atlas', { lustro: true }), { g } = S; S.sc.walka.wiezeOkretu(g); await S.wDoku();
  const L = S.lustro, P = new PlanUzbrojenia(L.gracz, (B) => L.walka.lot(B)), K = new KolejkaMontazu(), dzialo = P.gniazda(1), nr = []; let czeka = [];
  const wyslij = (r) => new Promise((ok) => czeka.push([S.sc.czas, () => ok(S.rozkaz('bron', { gniazda: r.gniazda, bron: r.bron }))]));
  /** Kroki gry z kolejką; odpowiedź rdzenia wraca po dwóch krokach, jak z workera. */
  const biegnij = async (koniec, s = 200) => { for (let n = 0; n < s * 60 && !koniec(); n++) { S.krok(); K.krok(L.dokStan, wyslij); if (czeka.length && n % 3 === 2) { czeka.shift()[1](); await null; await null; } const o = K.opis(L.dokStan?.wymiana?.postep); if (o && nr.at(-1) !== o.nr) nr.push(o.nr); if (o) assert.ok(o.postep >= 0 && o.postep <= 1 + 1e-9 && o.czas >= 0, JSON.stringify(o)); } assert.ok(koniec(), 'nie skończyło się w czasie'); };
  P.zaloz(dzialo[0], 'lance_rail_m', 'jedno'); P.zaloz(dzialo[1], 'helios_laser', 'jedno'); P.zaloz(P.gniazda(4)[0], 'laser_pd_mk1', 'jedno'); const plan = P.plan.slice(), R = P.rozkazy(); assert.equal(R.length, 3); assert.equal(K.opis(), null);
  K.zacznij(R); assert.deepEqual([K.opis().nr, K.opis().ile], [1, 3]); await biegnij(() => !K.trwa); assert.deepEqual(nr, [1, 2, 3]); assert.equal(K.odmowa, '');
  for (const ok of [g, L.gracz]) assert.deepEqual(ok.walka.def.map((w) => w.bron), plan); P.odswiez(); assert.deepEqual(P.zmiany, []); assert.equal(P.dawne.length, 0, 'po montażu nie ma do czego cofać');
  // przerwanie: pierwszy rozkaz kończy zaczęte, drugiego dok nie dostaje
  P.zaloz(dzialo[2], 'heavy_autocannon', 'jedno'); P.zaloz(dzialo[3], 'vulcan_minigun', 'jedno'); K.zacznij(P.rozkazy()); await biegnij(() => L.dokStan.wymiana?.gniazda.some((q) => q[1] > 0)); K.przerwij(); S.rozkaz('stopBroni'); await biegnij(() => !L.dokStan.wymiana); await biegnij(() => true); assert.equal(K.opis(), null); P.odswiez(); assert.deepEqual(P.zmiany, [dzialo[3]], 'niezamontowana broń zostaje w planie');
  // odmowa pomija rozkaz i zostawia powód, a odlot kasuje kolejkę
  K.zacznij([{ bron: 'ciws_mk1', gniazda: [dzialo[4]], czas: 20 }, ...P.rozkazy()]); await biegnij(() => !!L.dokStan.wymiana); assert.match(K.odmowa, /CIWS.*Nie ma gdzie/); assert.equal(K.opis().nr, 2); S.rozkaz('dok'); await biegnij(() => !K.trwa, 5); assert.equal(L.dokStan.faza, 'odpina');
});

test('okręt 3D: cztery budowy shaderów w rozgrzewce i żadna w klatce, wieże i obręcze stoją na gniazdach okrętu, ikona nie psuje sceny', BEZ, async () => {
  const THREE = await import('three/webgpu'), { atrapaGpu } = await import('./helpers/atrapaGpu.mjs'), { Rozgrzewka } = await import('../src/3d/rozgrzewka.js'), { PartiePlyt, ZasobyPlyt } = await import('../src/3d/okretySzkielet/partia.js');
  const { WiezeObraz } = await import('../src/3d/okretySzkielet/wieze3D.js'), { wartosciDrgan } = await import('../src/3d/okretySzkielet/drganiaTSL.js'), { ScenaZbrojowni } = await import('../src/gra/uzbrojenie/scena.js'), { scena3d, ustawBarwy } = await import('../src/gra/interfejs/barwy.js');
  const { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js'), d = await daneModelu('supercapital-tn'), sc = new ScenaSzkieletu({ 'supercapital-tn': d }, { gracz: 'supercapital-tn', kukly: [], szkielet: 'rzadki', masy: 'gra' }), ok = sc.gracz; ok.ustawPoze(5200, -7400, 300, 2.1, 0, 0, 0); sc.krok(); sc.walka.wiezeOkretu(ok);
  const A = atrapaGpu(), renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init(); renderer.highPrecision = true;
  const B = renderer.backend, U = B.pipelineUtils, buduj = B.createNodeBuilder, rysuj = B.draw, potok = U.createRenderPipeline; let budowy = [], wKlatce = 0, rysunki = [];
  B.createNodeBuilder = function (o, r) { budowy.push(o.name); return buduj.call(this, o, r); }; U.createRenderPipeline = function (ro, obietnice) { if (!obietnice) wKlatce++; return potok.call(this, ro, obietnice); }; B.draw = function (ro, info) { rysunki.push(ro.object); return rysuj.call(this, ro, info); };
  const envMap = Object.assign(new THREE.DataTexture(new Uint8Array(4 * 48 * 64), 48, 64), { mapping: THREE.CubeUVReflectionMapping, isPMREMTexture: true, pmremVersion: 1, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  const zasoby = new ZasobyPlyt({ obiekty: 4096, wektoryPbr: 512, nowyWyglad: true, envMap }), partie = new PartiePlyt(zasoby, d, wartosciDrgan(), null, { faza: false, naprawa: false }); partie.poza.set(ok.stan.poza); partie.lot.set(ok.stan.lot);
  const wieze = new WiezeObraz(new THREE.Group()); await wieze.przygotuj(); const core = { renderer, composerTarget: new THREE.RenderTarget(160, 90, { type: THREE.HalfFloatType, samples: 4 }), scene: new THREE.Scene() }; core.warmup = new Rozgrzewka({ ...core, warmupCamera: () => null, warmupTarget: () => core.composerTarget }); core.warmup.ready = true;
  const P = new PlanUzbrojenia(ok, lot), bronie = P.magazyn().flatMap((g) => g.bronie.map((b) => b.id)), S = new ScenaZbrojowni({ core, okr3d: { zasoby, envMap }, wieze, barwaKlasy: () => '#ffb55e' }); ustawBarwy('tn'); S.ustawOkret(ok, { partie }, bronie); S.ustawNastroj(scena3d());
  const gotowe = S.rozgrzewka(); await core.warmup.flush({ pelnaKolejka: true }); await gotowe; assert.ok(S.gotowa); assert.equal(budowy.length, 4, budowy.join()); assert.equal(core.warmup.stats.bledy, 0);
  const klatka = (dt = 1 / 60) => { S.krok(dt); rysunki = []; renderer.setRenderTarget(core.composerTarget); renderer.render(S.scena, S.kam); }, ile = (n) => { const m = S.rodziny.get(n).siatki.find((s) => s.name.endsWith('/housing')); return m.visible ? m.geometry.instanceCount : 0; };
  S.kadr(1920, 1080, 0.5, 0.475, 0.52); S.najazd(); for (let i = 0; i < 240; i++) S.krok(1 / 60); klatka(); assert.deepEqual([ile('tnGlowna'), ile('tnBateria'), ile('tnDzialko')], [2, 10, 10]); assert.equal(S.obrecze.geometry.instanceCount, 30, 'wyrzutnie bez wieży też mają znak');
  // gniazdo na ekranie = ten sam punkt co w walce, a cały okręt mieści się między panelami
  const M = new Float64Array(9), Q = new Float64Array(3), r = ok.model.ramaM, v = new THREE.Vector3();
  for (let i = 0; i < P.F.length; i++) { ramaWiezy(ok, P.F[i], Q, M); const D = [0, 1, 2].map((q) => Q[q] - r.o[q]), w = [0, 1, 2].map((c) => r.R[c] * D[0] + r.R[3 + c] * D[1] + r.R[6 + c] * D[2]); assert.ok(Math.hypot(w[0] - S.bazy[i].elements[12], w[1] - S.bazy[i].elements[13], w[2] - S.bazy[i].elements[14]) < 1e-3); v.set(...w).project(S.kam); assert.ok(Math.abs((v.x * 0.5 + 0.5) * 1920 - S.rzuty.x[i]) < 0.5 && S.rzuty.x[i] > 460 && S.rzuty.x[i] < 1460 && S.rzuty.y[i] > 0 && S.rzuty.y[i] < 1080, `gniazdo ${i}: ${S.rzuty.x[i]}, ${S.rzuty.y[i]}`); }
  // nowa broń, podgląd niesionej i zniszczone gniazdo
  const g0 = P.gniazda(1)[0]; S.ustaw(g0, 'lance_rail_m'); klatka(); assert.deepEqual([ile('tnBateria'), ile('lance')], [9, 1]); const wys = () => S.rodziny.get('lance').siatki[0].userData.macierze.array[14], z0 = wys(); for (let i = 0; i < 40; i++) S.krok(1 / 60); assert.ok(Math.abs(wys() - z0) > 40, 'broń opadła na gniazdo');
  S.podglad(P.gniazda(1)[1], 'helios_laser'); klatka(); assert.deepEqual([ile('tnBateria'), ile('helios')], [8, 1]); S.podglad(-1); klatka(); assert.deepEqual([ile('tnBateria'), ile('helios')], [9, 0]); ok.stan.stan[P.F[P.gniazda(2)[0]].o] = 1; klatka(); assert.equal(ile('tnGlowna'), 1); assert.equal(S.obrecze.geometry.instanceCount, 29);
  for (const f of bronie) assert.ok(P.F.every((q) => { const w = wygladBroni(q, f).rodzina; return !w || S.rodziny.has(w); }), f);
  // ikona tym samym pipeline'em w swoim celu, potem scena jak przedtem; wyrzutnia bez wieży też ma model
  for (const id of ['tn_orbis', 'fast_missile_rack']) { rysunki = []; const k = await S.ikona(id); assert.deepEqual([k.w, k.h, k.dane.length], [256, 144, 256 * 144 * 4]); assert.ok(rysunki.length >= 3 && rysunki.every((m) => m !== S.kadlub && m !== S.tlo), id); } klatka(); assert.ok(rysunki.includes(S.kadlub) && rysunki.includes(S.tlo) && rysunki.includes(S.obrecze)); assert.equal(ile('tnBateria'), 9);
  assert.equal(budowy.length, 4, `budowy po rozgrzewce: ${budowy.slice(4).join()}`); assert.equal(wKlatce, 0); assert.deepEqual(A.zle, []);
});

test('start gry od razu w doku: ekran czeka na gotową grę, a nieudana próba nie blokuje następnej', async () => {
  const { modulUzbrojenia } = await import('../src/gra/uzbrojenie/modul.js'); const m = Object.create(modulUzbrojenia), zgloszenia = [], gracz = {}, ctx = { hak: {}, fiz: { dokStan: { faza: 'stoi' }, gracz }, F: { zdalna: {} }, zglos: (t) => zgloszenia.push(t) };
  m.start(ctx); let proby = 0, psuj = true; m._plan = () => { proby++; if (psuj) throw new Error('jeszcze nie'); throw new Error('dalej'); };
  for (let i = 0; i < 5; i++) m.poKrokuFizyki(ctx); assert.equal(proby, 0, 'bez haka walki nie próbuje'); assert.equal(m.otworz(), false); assert.deepEqual(zgloszenia, []);
  ctx.hak.walka = { wiezeObrazu: () => null }; for (let i = 0; i < 5; i++) m.poKrokuFizyki(ctx); assert.equal(proby, 1, 'raz, gdy gra jest gotowa'); assert.equal(zgloszenia.length, 1); assert.ok(m.blad); assert.equal(m.przygotowanie, null);
  let gotowe; m._przygotuj = () => { proby++; return new Promise((ok) => { gotowe = ok; }); }; psuj = false; const p = m.przygotuj(); assert.equal(m.blad, ''); assert.equal(m.przygotuj(), p, 'udana próba jest jedna'); assert.equal(proby, 2); gotowe(); await p;
  // błąd dopiero w rozgrzewce też zwalnia miejsce
  const n = Object.create(modulUzbrojenia); n.start(ctx); n._plan = () => {}; n.ekran = {}; n._naOkrecie = () => { throw new Error('scena'); }; await n.przygotuj(); assert.equal(n.przygotowanie, null); assert.ok(n.blad);
  // odlot w trakcie rozgrzewki kasuje plan, a ikony i tak znają listę broni
  const o = Object.create(modulUzbrojenia); let ikony = null; o.start(ctx); o._plan = function () { this.plan = { magazyn: () => [{ bronie: [{ id: 'a' }, { id: 'b' }] }] }; }; o.ekran = {}; o._ikony = (l) => { ikony = l; }; o._scena = () => ({ scena: 1, kam: 2, rozgrzewka: async () => { o.plan = null; } }); o._naOkrecie = () => {}; await o.przygotuj(); assert.equal(o.blad, ''); assert.deepEqual(ikony, ['a', 'b']);
});
