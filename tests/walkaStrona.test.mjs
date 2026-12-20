// Nowa gra, krok 3 — strona walki: stan modułu (`src/gra/walka/stanWalki.js`: cel wysyłany po zmianie, spust, reset
// świata), wartości okrętu w grafie wspólnym płyt (pass cienia — materiał obiektu, nie ramki), wieże Iron Skulla bez
// zastępczego modelu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

function kanal() {
  const log = [];
  return { log, celuj: (id, cel) => log.push(['celuj', id, cel && JSON.parse(JSON.stringify(cel))]), ogien: (id, g, t) => log.push(['ogien', id, g, t]),
    autoGrup: (id, m) => log.push(['autoGrup', id, m]), celeWskazane: (id, ids) => log.push(['celeWskazane', id, [...ids]]), salwaRakiet: (id) => log.push(['salwaRakiet', id]) };
}

test('stan walki: cel wysyłany tylko po zmianie (≥ 2 j., okręt, rodzaj); spust grup w RĘCE', async () => {
  const { utworzStanWalki, celuj, wyslijOgien } = await import('../src/gra/walka/stanWalki.js');
  const S = utworzStanWalki(), F = kanal();
  S.celP.punkt[0] = 100; S.celP.punkt[1] = 50; S.celP.punkt[2] = 0;
  assert.equal(celuj(S, F, 1, S.celP), true);
  S.celP.punkt[0] = 100.4;
  assert.equal(celuj(S, F, 1, S.celP), false, 'drobny ruch kursora — bez rozkazu');
  S.celP.punkt[0] = 110;
  assert.equal(celuj(S, F, 1, S.celP), true);
  S.celO.okret = 3; S.celO.lokalny[0] = 110; S.celO.lokalny[1] = 50; S.celO.lokalny[2] = 0;
  assert.equal(celuj(S, F, 1, S.celO), true, 'ten sam punkt, ale na okręcie');
  assert.equal(celuj(S, F, 1, null), true);
  assert.equal(celuj(S, F, 1, null), false);
  // domyślnie działa AUTO, bateria RĘKA: LPM = spust baterii (rakiety — tylko salwą)
  S.spust = true;
  wyslijOgien(S, F, 1);
  assert.deepEqual(F.log.slice(-2), [['ogien', 1, 0, false], ['ogien', 1, 2, true]]);
  S.auto[1] = false;
  wyslijOgien(S, F, 1);
  assert.deepEqual(F.log.slice(-3), [['ogien', 1, 0, false], ['ogien', 1, 1, true], ['ogien', 1, 2, true]], 'obie w RĘCE — LPM obiema');
  S.auto[1] = true; S.auto[2] = true;
  wyslijOgien(S, F, 1);
  assert.deepEqual(F.log.at(-1), ['ogien', 1, 0, false], 'obie na AUTO — LPM nic nie dokłada');
  S.auto[2] = false;
  S.tryb = 'test'; wyslijOgien(S, F, 1);
  assert.deepEqual(F.log.at(-1), ['ogien', 1, 0, false], 'broń testowa — wieże milczą');
});

test('stan walki: reset świata — cel i spust idą do rdzenia od nowa, lista dodanych okrętów pusta (F10 nie usuwa cudzego)', async () => {
  const { utworzStanWalki, celuj, poResecie } = await import('../src/gra/walka/stanWalki.js');
  const S = utworzStanWalki(), F = kanal();
  S.celP.punkt[0] = 500;
  celuj(S, F, 1, S.celP);
  S.spust = true; S.dodane.push(5, 6); S.nrKukly = 2;
  F.log.length = 0;
  poResecie(S, F, 1);
  assert.deepEqual(S.dodane, []); assert.equal(S.nrKukly, 0);
  assert.deepEqual(F.log.slice(0, 2), [['ogien', 1, 0, false], ['ogien', 1, 2, true]], 'spust od nowa (bateria w RĘCE)');
  assert.deepEqual(F.log.slice(2), [['autoGrup', 1, 1 << 1], ['celeWskazane', 1, []]], 'automat i lista celów od nowa');
  // ten sam cel z kursora po resecie — wysłany znowu (rdzeń zapomniał cel)
  assert.equal(celuj(S, F, 1, S.celP), true);
  // cel ręczny (narzędzia) — wysłany od razu w resecie
  S.celRecznie = { okret: 2, lokalny: [0, 0, 20] };
  F.log.length = 0;
  poResecie(S, F, 1);
  assert.deepEqual(F.log[0], ['celuj', 1, { okret: 2, lokalny: [0, 0, 20] }]);
});

test('płyty: wartości okrętu z materiału OBIEKTU (pass cienia podmienia materiał ramki na wspólny, bez uniforms)', async () => {
  const { wartoscObiektu } = await import('../src/3d/okretySzkielet/partia.js');
  const f = wartoscObiektu('bazaOb', 0);
  const obiekt = { material: { uniforms: { bazaOb: { value: 4242 } } } };
  assert.equal(f({ object: obiekt, material: { uniforms: undefined } }), 4242, 'materiał cienia bez uniforms');
  assert.equal(f({ object: obiekt, material: obiekt.material }), 4242);
  assert.equal(f({ object: null, material: { uniforms: { bazaOb: { value: 7 } } } }), 7);
  assert.equal(f({ object: {}, material: {} }), 0);
  // drgania: to samo źródło
  const src = readFileSync('src/3d/okretySzkielet/drganiaTSL.js', 'utf8');
  assert.match(src, /object\?\.material\?\.uniforms/);
});

test('Iron Skull — ruchome wieże z GLB, rozstaw i wyloty luf, bez statycznej kopii', { skip: !existsSync('assets/statki-szkielet/pancernik-piraci/rzadki/plyty.json') && 'brak danych' }, async () => {
  const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
  const { daneModelu } = await import('../src/okrety-szkielet/scena.js');
  const { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
  const { wiezeModelu } = await import('../src/okrety-szkielet/walka/gniazda.js');
  const dm = (k) => {
    const p = plikiModelu(k), f = (u) => '.' + u, b = readFileSync(f(p.glb));
    return daneModelu(JSON.parse(readFileSync(f(p.szkielet), 'utf8')), JSON.parse(readFileSync(f(p.plyty), 'utf8')), parsujGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k });
  };
  const { wiezaPiracka, dalekaPiracka, odrzutLufy } = await import('../src/3d/okretySzkielet/wiezePirackie.js');
  const { buildWeapon3D } = await import('../src/3d/ships3d/weapons/weapons3D.js');
  const d = dm('iron-skull'), ws = wiezeModelu(d);
  assert.equal(ws.length, 12);
  assert.ok(ws.every(w => w.ukryjCzesc && w.rodzinaObrazu === w.rodzina && w.skala === d.uklad.s));
  for (const [id, rodzina, liczba, koniec] of [['pirate_ripper', 'pirateRipper', 4, 162.2], ['pirate_fang', 'pirateFang', 8, 51.68]]) {
    const wieze = ws.filter(w => w.bron === id && w.rodzina === rodzina);
    assert.equal(wieze.length, liczba);
    assert.equal(wieze.filter(w => w.gora === -1).length, 2);
    const model = wiezaPiracka(d, buildWeapon3D(rodzina));
    const { obudowy, barrel } = model.parts;
    assert.equal(obudowy.length, 3);
    const lod = dalekaPiracka(d, buildWeapon3D(rodzina), model);
    assert.equal(lod.wariant, model.wariant);
    assert.equal(lod.parts.obudowy.length, 3);
    assert.equal(odrzutLufy(model, 0), 0);
    assert.ok(odrzutLufy(model, 0.05) > odrzutLufy(model, 0.18));
    assert.equal(odrzutLufy(model, model.powrot), 0);
    const lufa = barrel.build();
    assert.ok(Math.abs(Math.max(...lufa.position.filter((_, i) => i % 3 === 0)) + model.trunnion[0] - koniec) < 0.001);
    for (const w of wieze) {
      const obudowa = obudowy[model.wariant[w.o]].build();
      assert.equal(obudowa.triangleCount + model.barrels.length * lufa.triangleCount, d.pj.obiekty[w.o].trojkaty, w.nazwa);
      assert.ok(Math.max(...obudowa.position.filter((_, i) => i % 3 === 0)) < koniec * 0.5, 'bez nieruchomych luf');
    }
  }
  const wb = wiezeModelu(dm('bellator'));
  assert.ok(wb.every((w) => w.ukryjCzesc && w.rodzinaObrazu === w.rodzina));
});

test('grupy broni: pole `zasieg` PO mnożniku — najmniejszy zasięg żywych wież grupy, rakiety po swoim mnożniku, na żywo z nastawami', async () => {
  const { zasiegGrupy, wiezaZasieguGrupy } = await import('../src/gra/walka/stanWalki.js');
  const { nastawyWalki, lotBroni } = await import('../src/okrety-szkielet/walka/bronie.js');
  // grupa 1: Tempest Mk II (2250) i Mk I (2000); grupa 2: Yamato L (3000); grupa 3: rakiety (6000)
  const wieze = [{ grupa: 1, bron: 'railgun_mk2' }, { grupa: 1, bron: 'railgun_mk1' }, { grupa: 2, bron: 'special_yamato_l' }, { grupa: 3, bron: 'missile_rack' }];
  // lot jak z lustra (`fiz.walka.lot`): nastawy sceny
  const lotZ = (n) => (B) => lotBroni(B, n);
  const x2 = lotZ(nastawyWalki({ zasiegDzial: 2, zasiegRakiet: 1.5 })), x3 = lotZ(nastawyWalki({ zasiegDzial: 3, zasiegRakiet: 2 }));
  assert.equal(zasiegGrupy(wieze, null, 1, x2), 4000, 'cała salwa doleci — najmniejszy zasięg grupy');
  assert.equal(zasiegGrupy(wieze, [1, 0, 1, 1], 1, x2), 4500, 'martwa wieża Mk I nie skraca zasięgu grupy');
  assert.equal(zasiegGrupy(wieze, [0, 0, 1, 1], 1, x2), 4000, 'bez żywych — najmniejszy ze wszystkich');
  assert.equal(zasiegGrupy(wieze, null, 1, x3), 6000, 'przełącznik zasięgu zmienia wartość');
  assert.equal(zasiegGrupy(wieze, null, 2, x2), 6000);
  assert.equal(zasiegGrupy(wieze, null, 3, x2), 9000, 'rakiety × 1,5');
  assert.equal(zasiegGrupy(wieze, null, 3, x3), 12000, 'rakiety × 2 (mnożnik dział nie działa na rakiety)');
  assert.equal(zasiegGrupy(wieze, null, 4, x2), 0, 'grupa bez wież');
  // jedno źródło pól grupy: wieża o najmniejszym zasięgu (Mk I), po jej śmierci — Mk II
  assert.equal(wieze[wiezaZasieguGrupy(wieze, null, 1, x2)].bron, 'railgun_mk1');
  assert.equal(wieze[wiezaZasieguGrupy(wieze, [1, 0, 1, 1], 1, x2)].bron, 'railgun_mk2');
  assert.equal(wiezaZasieguGrupy(wieze, null, 4, x2), -1);
});

test('kierowanie ogniem (strona): 1 / 2 przełączają AUTO ↔ RĘKA, maska do rdzenia po zmianie, broń testowa wyłącza automat', async () => {
  const { utworzStanWalki, maskaAuto, przelaczAuto, wyslijAuto, AUTO_DOMYSLNIE } = await import('../src/gra/walka/stanWalki.js');
  const S = utworzStanWalki(), F = kanal();
  assert.deepEqual({ ...AUTO_DOMYSLNIE }, { 1: true, 2: false }, 'domyślnie: działa AUTO, bateria RĘKA');
  assert.equal(maskaAuto(S), 1 << 1);
  assert.equal(wyslijAuto(S, F, 7), true); assert.equal(wyslijAuto(S, F, 7), false, 'bez zmiany — bez rozkazu');
  assert.equal(przelaczAuto(S, 2), true); assert.equal(przelaczAuto(S, 1), false);
  assert.equal(przelaczAuto(S, 3), null, 'rakiety nie mają stanu AUTO / RĘKA');
  wyslijAuto(S, F, 7);
  assert.deepEqual(F.log.at(-1), ['autoGrup', 7, 1 << 2]);
  S.tryb = 'test'; wyslijAuto(S, F, 7);
  assert.deepEqual(F.log.at(-1), ['autoGrup', 7, 0], 'broń testowa — automat wył.');
});

test('kierowanie ogniem (strona): lista celów — namiar pierwszy, wskazane w kolejności, nieważne spadają, wysyłka po zmianie', async () => {
  const { utworzStanWalki, wskazLubZdejmij, zlozCele, wyslijCele, komunikatSalwy } = await import('../src/gra/walka/stanWalki.js');
  const { AUTOMAT } = await import('../src/okrety-szkielet/walka/automat.js');
  const S = utworzStanWalki(), F = kanal();
  const zywe = new Set([3, 4, 5, 9]);
  const wazny = (id) => zywe.has(id);
  assert.equal(wskazLubZdejmij(S, 4), 'dodany'); assert.equal(wskazLubZdejmij(S, 5), 'dodany'); assert.equal(wskazLubZdejmij(S, 3), 'dodany');
  assert.equal(wskazLubZdejmij(S, null), null);
  let C = zlozCele(S, -1, wazny);
  assert.deepEqual(Array.from(C.ids.subarray(0, C.n)), [4, 5, 3]);
  // namiar T / Tab pierwszy, bez powtórzeń
  C = zlozCele(S, 5, wazny);
  assert.deepEqual(Array.from(C.ids.subarray(0, C.n)), [5, 4, 3]); assert.equal(C.namiar, 5);
  assert.equal(wyslijCele(S, F, 1), true); assert.deepEqual(F.log.at(-1), ['celeWskazane', 1, [5, 4, 3]]);
  assert.equal(wyslijCele(S, F, 1), false, 'bez zmiany — bez rozkazu');
  // LPM na wskazanym — zdjęty; cel martwy / daleko — spada z listy
  assert.equal(wskazLubZdejmij(S, 4), 'zdjety');
  zywe.delete(3);
  C = zlozCele(S, 5, wazny);
  assert.deepEqual(Array.from(C.ids.subarray(0, C.n)), [5]); assert.deepEqual(S.wskazane, [5]);
  wyslijCele(S, F, 1); assert.deepEqual(F.log.at(-1), ['celeWskazane', 1, [5]]);
  // limit listy: najstarszy wypada
  for (let i = 100; i < 100 + AUTOMAT.maksWskazanych; i++) wskazLubZdejmij(S, i);
  assert.equal(S.wskazane.length, AUTOMAT.maksWskazanych); assert.equal(S.wskazane[0], 100, 'najstarszy (5) wypadł');
  // napisy salwy
  assert.match(komunikatSalwy(0, 0), /BRAK CELÓW/); assert.match(komunikatSalwy(-1, 0), /ZABLOKOWANE/);
  assert.match(komunikatSalwy(2, 0), /PRZEŁADOWANIE/); assert.equal(komunikatSalwy(2, 19), 'SALWA: 19 WYRZUTNI → 2 CELE');
});

test('kierowanie ogniem: akcja trybu namierzania (lewy Ctrl i C, trzymana), C wolne w układzie gry', async () => {
  const { AKCJE_GRY } = await import('../src/gra/akcje.js');
  const a = AKCJE_GRY.find((x) => x.id === 'walka.namierzanie');
  assert.equal(a.rodzaj, 'hold'); assert.deepEqual(a.klawisze, ['ControlLeft', 'KeyC']);
  for (const x of AKCJE_GRY) if (x !== a) for (const k of a.klawisze) assert.ok(!x.klawisze.includes(k), `${k} zajęty przez ${x.id}`);
});

test('kierowanie ogniem (strona, runda 2): namiar T / Tab tylko wrogi i z bieżącego świata; cel poza progiem pomijany, nie usuwany', async () => {
  const { utworzStanWalki, wskazLubZdejmij, zlozCele, namiarJakoCel, komunikatSalwy } = await import('../src/gra/walka/stanWalki.js');
  const g = { id: 1, strona: 'gracz' }, pirat = { id: 4, strona: 'piraci' }, neutr = { id: 5, strona: 'neutralny' }, tn = { id: 6, strona: 'tn' };
  const okrety = [g, pirat, neutr, tn];
  assert.equal(namiarJakoCel(pirat, g, okrety), 4);
  assert.equal(namiarJakoCel(neutr, g, okrety), -1, 'neutralny pod T — namiar informacyjny');
  assert.equal(namiarJakoCel(tn, g, okrety), -1, 'sojusznik pod T — namiar informacyjny');
  assert.equal(namiarJakoCel({ id: 4, strona: 'piraci' }, g, okrety), -1, 'okręt sprzed resetu (to samo id, inny obiekt)');
  assert.equal(namiarJakoCel(null, g, okrety), -1);
  // cel poza progiem: pomijany przy wysyłce, wraca, gdy wejdzie w próg; wrak / usunięty — spada z listy
  const S = utworzStanWalki();
  wskazLubZdejmij(S, 4); wskazLubZdejmij(S, 5);
  const daleko = new Set([5]), zywe = new Set([4, 5]);
  let C = zlozCele(S, -1, (id) => zywe.has(id), (id) => !daleko.has(id));
  assert.deepEqual(Array.from(C.ids.subarray(0, C.n)), [4]); assert.deepEqual(S.wskazane, [4, 5], 'daleki zostaje na liście');
  daleko.clear();
  C = zlozCele(S, -1, (id) => zywe.has(id), (id) => !daleko.has(id));
  assert.deepEqual(Array.from(C.ids.subarray(0, C.n)), [4, 5], 'wrócił w próg');
  zywe.delete(5);
  C = zlozCele(S, -1, (id) => zywe.has(id), () => true);
  assert.deepEqual(S.wskazane, [4], 'wrak spada');
  // namiar poza progiem — też pominięty
  C = zlozCele(S, 4, (id) => zywe.has(id), () => false);
  assert.equal(C.namiar, -1); assert.equal(C.n, 0);
  assert.match(komunikatSalwy(-2, 0), /BRAK SPRAWNYCH WYRZUTNI/);
});

test('obraz rakiet: parametry z \`parametryRakiety\` (zapłon z karty, płomień, dym) skończone — NaN w płomieniu rysował czarne kwady', async () => {
  const { parametryRakiety, RAKIETY } = await import('../src/okrety-szkielet/walka/rakietyLot.js');
  for (const id of Object.keys(RAKIETY)) {
    const P = parametryRakiety(id);
    for (const v of [P.zaplon, P.dlugosc, P.promien, P.plomien.dl, P.plomien.szer, P.plomien.jasn, P.dym.w0, P.dym.w1, P.dym.zycie, P.dym.gestosc]) assert.ok(Number.isFinite(v) && v > 0, `${id}: ${JSON.stringify(P)}`);
  }
  assert.equal(RAKIETY.missile_rack.zaplon, undefined, 'sama tabela nie ma zapłonu — obraz bierze parametryRakiety');
  const zrodlo = readFileSync('src/gra/walka/smugiRakiet.js', 'utf8');
  assert.match(zrodlo, /parametryRakiety\(/);
  assert.doesNotMatch(zrodlo, /Math\.random\(/);
});
