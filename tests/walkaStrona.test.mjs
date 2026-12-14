// Nowa gra, krok 3 — strona walki: stan modułu (`src/gra/walka/stanWalki.js`: cel wysyłany po zmianie, spust, reset
// świata), wartości okrętu w grafie wspólnym płyt (pass cienia — materiał obiektu, nie ramki), wieże Iron Skulla bez
// zastępczego modelu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

function kanal() {
  const log = [];
  return { log, celuj: (id, cel) => log.push(['celuj', id, cel && JSON.parse(JSON.stringify(cel))]), ogien: (id, g, t) => log.push(['ogien', id, g, t]) };
}

test('stan walki: cel wysyłany tylko po zmianie (≥ 2 j., okręt, rodzaj); spust grupy w ręku', async () => {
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
  S.spust = true; S.grupa = 2;
  wyslijOgien(S, F, 1);
  assert.deepEqual(F.log.slice(-2), [['ogien', 1, 0, false], ['ogien', 1, 2, true]]);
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
  assert.deepEqual(F.log, [['ogien', 1, 0, false], ['ogien', 1, 1, true]], 'spust od nowa');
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

test('gniazda: wieże pirackie Iron Skulla bez zastępczego modelu (rysuje je GLB), Bellator — model zamiast części', { skip: !existsSync('assets/statki-szkielet/pancernik-piraci/rzadki/plyty.json') && 'brak danych' }, async () => {
  const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
  const { daneModelu } = await import('../src/okrety-szkielet/scena.js');
  const { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
  const { wiezeModelu } = await import('../src/okrety-szkielet/walka/gniazda.js');
  const dm = (k) => {
    const p = plikiModelu(k), f = (u) => '.' + u, b = readFileSync(f(p.glb));
    return daneModelu(JSON.parse(readFileSync(f(p.szkielet), 'utf8')), JSON.parse(readFileSync(f(p.plyty), 'utf8')), parsujGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k });
  };
  const ws = wiezeModelu(dm('iron-skull'));
  assert.ok(ws.length > 0);
  assert.ok(ws.every((w) => w.rodzinaObrazu === null && !w.ukryjCzesc), 'Iron Skull: bez modelu wieży i bez ukrycia części');
  assert.ok(ws.filter((w) => /tempest|yamato/.test(w.rodzina || '')).length > 0, 'geometria wylotu dalej z rodziny broni');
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
