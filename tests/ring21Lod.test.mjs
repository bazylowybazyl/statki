// Ring Terra Novy nad Planetą 21: poziomy szczegółowości domów — progi z wielkości na ekranie i pary przenikania (bez GPU).
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { wczytajPrzesla21 } from '../src/3d/ringStocznia/przesla21.js';
import { BEZ_PRZENIKANIA, LOD_DOMOW, PROGI_LOD_DOMOW, koniecDomu, pasListy, poczatekKonca, polPasa, progBryly, progPary, progiLod, strefaDomu } from '../src/3d/ringStocznia/lodDomow21.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';

const K = (H, fov = 50) => H / (2 * Math.tan(fov * Math.PI / 360));   // px na metr z odległości 1 m
const WIERSZE = [600, 900, 1080, 1440, 1600, 2160];

test('Ring 21 LOD: progi z wielkości na ekranie rosną z wysokością kadru, pasy sąsiednich progów nie zachodzą na siebie', () => {
  const p = progiLod({}, 1440);
  // 1440 wierszy: pełny model, póki metr elewacji ma ≥ pxPelny px; średni — ≥ pxSredni px
  assert.ok(Math.abs(p.b2 - K(1440) / LOD_DOMOW.pxPelny) < 1e-9);
  assert.ok(Math.abs(p.b1 - K(1440) / LOD_DOMOW.pxSredni) < 1e-9);
  // dom 30 m przechodzi w bryłę bez tekstury dopiero poniżej pxBryla px wysokości
  // (dawny próg 1410 + 62 · 30 = 3270 m dawał przy 1440 wierszach bryłę o wysokości 14 px)
  const B = progBryly(p, 30);
  assert.ok(K(1440) * 30 / B <= LOD_DOMOW.pxBryla + 1e-9 && B > 3270, 'próg bryły ' + B);
  // model z teksturą nie sięga dalej niż `granica`, niski dom trzyma go co najmniej do b0min
  assert.equal(progBryly(p, 500), LOD_DOMOW.granica);
  assert.equal(progBryly(p, 1), p.b0min);
  // ten sam dom w niższym kadrze przełącza się bliżej (ta sama wielkość na ekranie), kąt widzenia wchodzi do progu
  assert.ok(progiLod({}, 1080).b2 < p.b2 && progiLod({}, 1080).k0 < p.k0);
  assert.ok(progiLod({}, 1440, 30).b2 > p.b2);
  // koszt nie rośnie bez końca z rozdzielczością; brak danych kamery (testy, narzędzia) = kadr domyślny
  assert.deepEqual(progiLod({}, 4320), progiLod({}, LOD_DOMOW.wierszeMax));
  assert.deepEqual(progiLod({}, 480), progiLod({}, LOD_DOMOW.wierszeMin));
  assert.deepEqual(progiLod({}, undefined), progiLod({}, LOD_DOMOW.wierszeDomyslne));
  assert.deepEqual(progiLod({}, 0, 0), progiLod({}, LOD_DOMOW.wierszeDomyslne, 50));
  for (const H of WIERSZE) {
    const q = progiLod({}, H);
    assert.ok(q.b2 + pasListy(q.b2) <= q.b1 - pasListy(q.b1), 'pełny / średni ' + H);
    assert.ok(q.b1 + pasListy(q.b1) <= q.b0min - pasListy(q.b0min), 'średni / daleki ' + H);
    // pas list obejmuje pas przenikania z zapasem na drogę oka między przebudowami (przebudowa w porcjach kończy się
    // najdalej 250 m od swojego startu)
    assert.ok(pasListy(q.b1) - polPasa(q.b1) > 250 && polPasa(q.b2) >= LOD_DOMOW.pasMin);
  }
  // bryła zaczyna zanikać przed końcem zasięgu, a do listy przenikania trafia jeszcze o zapas wcześniej
  for (const wys of [8, 30, 90, 204]) {
    const E = koniecDomu(wys);
    assert.ok(poczatekKonca(E) < (E - LOD_DOMOW.zapas) * (1 - LOD_DOMOW.koniecPas) && poczatekKonca(E) > E * .8);
    assert.ok(E <= LOD_DOMOW.koniecMax);
  }
});

test('Ring 21 LOD: postać domu maleje z odległością, para tylko w pasie progu i zawsze z zapasem na drogę oka', () => {
  const S = {};
  for (const H of WIERSZE) for (const wys of [4, 14, 30, 60, 120, 204]) {
    const p = progiLod({}, H), progi = [[3, p.b2], [2, p.b1], [1, progBryly(p, wys)]];
    let poprzedni = 3, pary = 0;
    for (let dl = 0; dl < 24000; dl += 7) {
      strefaDomu(S, p, wys, dl);
      assert.ok(S.blizsza <= poprzedni && S.blizsza >= 0, `poziom rośnie z odległością (${H}, ${wys}, ${dl})`);
      poprzedni = S.blizsza;
      if (S.dalsza >= 0) {
        pary++;
        assert.equal(S.dalsza, S.blizsza - 1);
        assert.ok(Math.abs(dl - S.prog) < pasListy(S.prog));
      }
      // Oko, które od tej przebudowy przejedzie do `zapas` metrów i trafi w pas przenikania progu, ma już parę w listach.
      for (const [poziom, B] of progi) if (Math.abs(dl - B) <= polPasa(B) + LOD_DOMOW.zapas - 8) {
        assert.ok(S.blizsza === poziom && S.dalsza === poziom - 1, `para przy progu ${poziom} (${H}, ${wys}, ${dl})`);
      }
    }
    assert.ok(pary > 0 && poprzedni === 0);
  }
});

const glb = nazwa => {
  const b = readFileSync(new URL('../assets/' + nazwa + '.glb', import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

test('Ring 21 LOD: listy domów — para przenikania ma bliźniaka w sąsiedniej liście, reszta domów jest w jednej liście bez odrzucania pikseli', async t => {
  t.mock.method(globalThis, 'fetch', async url => new Response(readFileSync(url)));
  const mapa = zbudujUklad(undefined, { orbity: 10 });
  dodajPlanete(mapa, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
  const a = ukladStoczni(wejscieStoczni(mapa, [], 'C'));
  const P = await wczytajPrzesla21(a, uniform(new T.Vector3(0, 0, 1)), glb('terra-nova/orbita-21'),
    glb('terra-nova/frachtowiec-m03/M03-pokaz'), (plik, lod) => glb('ships3d/' + plik + '_lod' + lod));
  t.after(() => {
    for (const m of P.siatki) m.geometry.dispose();
    for (const m of new Set(P.siatki.map(m => m.material))) m.dispose();
  });
  const o = a.droga.orbita, H = 1440;
  const siatka = nazwa => P.miasto.siatki.find(m => m.name === 'RingStocznia:21:' + nazwa);
  // poziom 0 — bryła, 1…3 — modele TN2 (daleki, średni, pełny); listy stałe i listy przenikania
  const STALE = ['Daleka zabudowa', 'TN2-0', 'TN2-1', 'TN2-2'], PRZENIKANIE = STALE.map(n => n + '-P');
  let oko = null;
  const ustaw = (luk, { bok = 0, z = 0, okoZ = 900, zaRufa = 1800 } = {}) => {
    const p = punktOrbity21(a.srodekRingu, o, luk, bok, z);
    a.droga.pula.luk = luk;
    const c = Math.cos(p.kurs), s = Math.sin(p.kurs), d = Math.hypot(zaRufa, okoZ);
    oko = { x: p.x - c * zaRufa, y: p.y - s * zaRufa, z: z + okoZ };
    P.pozycja(p.x, p.y, z, 1, true, { position: oko, fov: 50, aspect: 32 / 9, viewH: H, przod: [c * zaRufa / d, s * zaRufa / d, -okoZ / d] });
  };
  const wpisy = (nazwa, poziom, przenika) => {
    const m = siatka(nazwa), g = m.geometry, t = g.attributes.miejsceTN.data, d = t.array, st = t.stride, id = m.userData.adresyMiasta, wyn = [];
    for (let i = 0; i < g.instanceCount; i++) {
      const k = i * st;
      const x = d[k] + m.position.x - a.droga.pula.cx - (oko.x - a.srodekRingu.x), y = d[k + 1] + m.position.y - a.droga.pula.cy - (oko.y - a.srodekRingu.y);
      wyn.push({ id: id[i], poziom, przenika, p: [d[k], d[k + 1], d[k + 2]], pole: d[k + 3], gleb: d[k + 7], wys: Math.abs(poziom ? d[k + 7] : d[k + 11]), dach: !poziom && d[k + 11] < 0,
        odl: Math.hypot(x, y, d[k + 2] - oko.z) });
    }
    return wyn;
  };
  const S0 = 40 * o.krok + 300;
  const progi = progiLod({}, H);
  let pary = 0, zPrzenikaniem = 0, wszystkich = 0;
  const wRozrzucie = [0, 0];
  for (const [opis, opcje] of [['w kanale', { z: -350, okoZ: 700 }], ['nad miastem', { bok: -6000, z: 1500, okoZ: 1200 }], ['nisko nad ulicą', { bok: -5000, z: 300, okoZ: 150, zaRufa: 400 }]]) {
    ustaw(S0, opcje);
    assert.equal(P.miasto.stan.lodBrak, 0, opis + ': zabrakło miejsca w listach');
    // progi na karcie = progi list, z wysokości kadru kamery
    assert.deepEqual([...PROGI_LOD_DOMOW.value.toArray()].map(v => Math.round(v)), [progi.b2, progi.b1, progi.k0, progi.b0min].map(v => Math.round(v)));
    const domy = new Map();
    for (let poziom = 0; poziom < 4; poziom++) for (const przenika of [false, true]) {
      for (const w of wpisy((przenika ? PRZENIKANIE : STALE)[poziom], poziom, przenika)) {
        if (!domy.has(w.id)) domy.set(w.id, []);
        domy.get(w.id).push(w);
      }
    }
    const S = {};
    for (const [id, lista] of domy) {
      wszystkich++;
      // wzorzec: `strefaDomu` (gorąca ścieżka `domTN` ma ten wybór rozpisany w miejscu); pomijamy 2 m przy granicach pasów
      {
        const w = lista[0], dominanta0 = w.poziom === 0 && w.gleb < 0;
        strefaDomu(S, progi, w.wys, w.odl);
        const B0 = progBryly(progi, w.wys), granice = [progi.b2, progi.b1, B0].flatMap(B => [B - pasListy(B), B + pasListy(B)]);
        if (!dominanta0 && !granice.some(g => Math.abs(w.odl - g) < 2)) {
          const poziomy = lista.map(q => q.poziom).sort((x, y) => y - x);
          if (lista.length === 2) assert.deepEqual(poziomy, [S.blizsza, S.dalsza], `${opis}: para ${poziomy} wobec wzorca ${S.blizsza} / ${S.dalsza} (${Math.round(w.odl)} m)`);
          else if (S.dalsza < 0) assert.equal(poziomy[0], S.blizsza, `${opis}: postać ${poziomy[0]} wobec wzorca ${S.blizsza} (${Math.round(w.odl)} m)`);
          else assert.ok(poziomy[0] === S.blizsza || poziomy[0] === S.dalsza, `${opis}: postać ${poziomy[0]} poza parą wzorca`);
        }
      }
      const dominanta = lista[0].poziom === 0 && lista[0].gleb < 0;
      if (lista.length === 1) {
        const w = lista[0];
        // dom w jednej postaci: bez znacznika bliźniaka (numer modelu całkowity, szerokość bryły dodatnia)
        assert.ok(w.poziom ? Number.isInteger(w.pole) : w.pole > 0, `${opis}: znacznik bez pary (${id})`);
        // para średni / daleki model przełącza się bez przenikania, progiem z rozrzutem na dom (± `rozrzut` progu)
        if (w.poziom === 2) assert.ok(w.odl < progi.b1 * (1 + LOD_DOMOW.rozrzut) + 2, `${opis}: model średni ${Math.round(w.odl)} m`);
        if (w.poziom === 1 && !w.przenika) assert.ok(w.odl > progi.b1 * (1 - LOD_DOMOW.rozrzut) - 2, `${opis}: model daleki ${Math.round(w.odl)} m`);
        if (w.poziom === 1 && Math.abs(w.odl - progi.b1) < progi.b1 * LOD_DOMOW.rozrzut) wRozrzucie[0]++;
        if (w.poziom === 2 && Math.abs(w.odl - progi.b1) < progi.b1 * LOD_DOMOW.rozrzut) wRozrzucie[1]++;
        if (w.przenika) {
          // w liście przenikania sam stoi tylko koniec zasięgu bryły
          zPrzenikaniem++;
          assert.equal(w.poziom, 0, opis + ': model TN2 w liście przenikania bez bliźniaka');
          const E = dominanta ? w.wys * LOD_DOMOW.koniecDominanty : w.dach ? Math.min(koniecDomu(w.wys), LOD_DOMOW.koniecDach) : koniecDomu(w.wys);
          assert.ok(w.odl > poczatekKonca(E) - 400 && w.odl < E + 400, `${opis}: bryła ${Math.round(w.odl)} m poza końcem zasięgu ${Math.round(E)} m`);
        }
        continue;
      }
      // para: dwie sąsiednie postacie w listach przenikania, w tym samym miejscu, ze znacznikami na siebie
      pary++;
      assert.equal(lista.length, 2, `${opis}: dom ${id} w ${lista.length} listach`);
      const [dalsza, blizsza] = lista[0].poziom < lista[1].poziom ? lista : [lista[1], lista[0]];
      assert.ok(dalsza.przenika && blizsza.przenika && blizsza.poziom === dalsza.poziom + 1, `${opis}: para ${blizsza.poziom} / ${dalsza.poziom}`);
      assert.ok((LOD_DOMOW.pary >> dalsza.poziom) & 1, `${opis}: para ${blizsza.poziom} / ${dalsza.poziom} poza maską`);
      assert.deepEqual(blizsza.p, dalsza.p);
      assert.equal(blizsza.pole - Math.floor(blizsza.pole), .5, 'bliższa postać: znacznik bliźniaka dalszego');
      if (dalsza.poziom) assert.equal(dalsza.pole - Math.floor(dalsza.pole), .25, 'dalsza postać: znacznik bliźniaka bliższego');
      else assert.ok(dalsza.pole < 0, 'bryła: ujemna szerokość = bliźniak z teksturą');
      // para stoi przy swoim progu (z zapasem na drogę oka; w porcjach oko list wędruje z kamerą)
      const B = blizsza.poziom === 3 ? progi.b2 : blizsza.poziom === 2 ? progi.b1 : progBryly(progi, blizsza.wys);
      assert.ok(Math.abs(blizsza.odl - B) < pasListy(B) + 2, `${opis}: para ${Math.round(blizsza.odl)} m od oka przy progu ${Math.round(B)} m`);
    }
  }
  assert.ok(pary > 3000 && zPrzenikaniem > 500 && wszystkich > 40000, `pary ${pary}, końce ${zPrzenikaniem}, domy ${wszystkich}`);
  // w pasie rozrzutu stoją obok siebie domy w modelu średnim i dalekim (przełączenia nie idą jedną falą)
  assert.ok(wRozrzucie[0] > 100 && wRozrzucie[1] > 100, 'rozrzut progu średni / daleki: ' + wRozrzucie);

  // DUŻE BUDYNKI: para model daleki / pełny z przenikaniem przy progu rodziny × skala kadru
  ustaw(S0, { bok: -5000, z: 300, okoZ: 150, zaRufa: 400 });
  const duze = nazwa => {
    const m = siatka(nazwa), g = m.geometry, t = g.attributes.miejsceTN.data, d = t.array, st = t.stride, id = m.userData.adresyMiasta, wyn = new Map();
    for (let i = 0; i < g.instanceCount; i++) {
      const k = i * st;
      const x = d[k] + m.position.x - a.droga.pula.cx - (oko.x - a.srodekRingu.x), y = d[k + 1] + m.position.y - a.droga.pula.cy - (oko.y - a.srodekRingu.y);
      wyn.set(id[i], { odl: Math.hypot(x, y, d[k + 2] - oko.z), pole: d[k + 3] });
    }
    return wyn;
  };
  let wParach = 0, pelnych = 0;
  for (const [rodzina, typ, ile] of [['Wieza', 256, 12], ['Arkadia', 270, 3], ['Pierzeja', 280, 6], ['Skwer', 290, 3], ['Pawilon', 300, 3]]) for (let q = 0; q < ile; q++) {
    const B = progPary(typ + q) * progi.q, e = pasListy(B);
    const mDaleki = siatka(rodzina + '-' + q + '-LOD'), mPelny = siatka(rodzina + '-' + q);
    // próg i rola modelu dla karty: `userData` siatki, wpisane przy zatwierdzeniu list
    assert.ok(Math.abs(mDaleki.userData.lodProg - B) < 1e-6 && mPelny.userData.lodProg === mDaleki.userData.lodProg, rodzina + ': próg pary');
    assert.deepEqual([mDaleki.userData.lodRola, mPelny.userData.lodRola], [0, 1]);
    const daleki = duze(rodzina + '-' + q + '-LOD'), pelny = duze(rodzina + '-' + q);
    for (const [id, w] of pelny) {
      pelnych++;
      assert.ok(w.odl < B + e + 2, `${rodzina}: model pełny ${Math.round(w.odl)} m za pasem progu ${Math.round(B)} m`);
      if (daleki.has(id)) { wParach++; assert.ok(w.odl > B - e - 2 && daleki.get(id).pole === 0); }
      else assert.ok(w.odl <= B - e + 2, `${rodzina}: w pasie progu brakuje modelu dalekiego (${Math.round(w.odl)} m)`);
    }
    for (const [id, w] of daleki) {
      assert.ok(Math.abs(w.pole - BEZ_PRZENIKANIA) > 1e-4, rodzina + ': zabrakło miejsca na model pełny');
      if (!pelny.has(id)) assert.ok(w.odl >= B + e - 2, `${rodzina}: model daleki bez pełnego ${Math.round(w.odl)} m przed pasem progu ${Math.round(B)} m`);
    }
  }
  assert.ok(wParach > 5 && pelnych > 20, `duże budynki: pary ${wParach}, pełne ${pelnych}`);

  // KOLEJNOŚĆ OD PRZODU: siatki od pełnego modelu do brył, listy przenikania po nich; egzemplarze od najbliższych komórek
  const porzadek = ['TN2-2', 'TN2-1', 'TN2-0', 'Daleka zabudowa', 'Estakady', 'Ulice', 'Skorupa miasta', 'TN2-2-P', 'TN2-1-P', 'TN2-0-P', 'Daleka zabudowa-P'].map(n => siatka(n).renderOrder);
  assert.ok(porzadek[0] > 0, 'okno (−0,5; 0) kolejki rysowania należy do pasa asteroid');
  for (let i = 1; i < porzadek.length; i++) assert.ok(porzadek[i] > porzadek[i - 1], 'kolejność rysowania: ' + porzadek);
  ustaw(S0, { bok: -6000, z: 1500, okoZ: 1200 });
  const dalekie = wpisy('TN2-0', 1, false).map(w => w.odl), cwiartka = dalekie.length >> 2;
  const srednia = t => t.reduce((s, v) => s + v, 0) / t.length;
  assert.ok(cwiartka > 1000 && srednia(dalekie.slice(0, cwiartka)) < .9 * srednia(dalekie.slice(-cwiartka)),
    `lista od najbliższych: ${Math.round(srednia(dalekie.slice(0, cwiartka)))} m wobec ${Math.round(srednia(dalekie.slice(-cwiartka)))} m`);

  // SKRAJ DACHU TARASU: plan ma tam domy, których na dachu nie ma, więc bulwary, loggie, Korona i ich drzewa mają w adresie
  // znacznik `BEZ_PLANU`, a materiał nie bierze dla nich cienia ani światła z planu. Nikt inny znacznika nie nosi.
  {
    const p = a.punkty.podejscia.KORONA, na = /^RingStocznia:21:(Bulwar|Loggia|Korona)/;
    P.pozycja(p.x, p.y, p.z, 1, true, { position: { x: p.x, y: p.y, z: p.z + 900 }, fov: 50, aspect: 16 / 9 });
    let zespolow = 0, drzew = 0, reszta = 0;
    for (const m of P.siatki) {
      const { adresPlanu: t, miejsceTN } = m.geometry.attributes;
      if (!t) continue;
      for (let i = 0; i < m.geometry.instanceCount; i++) {
        if (miejsceTN.getW(i) < -1.5) continue;   // ekspres trzyma tu wygięcie
        const bez = t.getY(i) <= -1;
        if (na.test(m.name)) { assert.ok(bez, m.name); zespolow++; } else if (/:(Gaj|Podszyt)-/.test(m.name)) drzew += bez; else { assert.ok(!bez, m.name); reszta++; }
      }
    }
    assert.ok(zespolow > 20 && drzew > 50 && reszta > 1000, `zespołów ${zespolow}, drzew ${drzew}, reszty ${reszta}`);
  }

  // Narzędzia: jedna postać dla wszystkich domów (bez par), powrót do zwykłego wyboru
  ustaw(S0, { bok: -6000, z: 1500, okoZ: 1200 });
  const ile = nazwa => siatka(nazwa).geometry.instanceCount;
  const zwykle = STALE.concat(PRZENIKANIE).map(ile);
  P.miasto.lod.wymus('s');
  ustaw(S0, { bok: -6000, z: 1500, okoZ: 1200 });
  assert.deepEqual(['TN2-0', 'TN2-1', 'TN2-2', 'TN2-0-P', 'TN2-1-P', 'TN2-2-P'].map(ile), [0, 0, 0, 0, 0, 0]);
  P.miasto.lod.wymus(0);
  ustaw(S0, { bok: -6000, z: 1500, okoZ: 1200 });
  assert.ok(ile('TN2-0') > 20000 && ile('TN2-1') === 0 && ile('TN2-0-P') === 0 && ile('TN2-1-P') === 0);
  P.miasto.lod.wymus(null);
  ustaw(S0, { bok: -6000, z: 1500, okoZ: 1200 });
  assert.deepEqual(STALE.concat(PRZENIKANIE).map(ile), zwykle);

  // Materiały: odrzucanie pikseli (wyłącza wczesny test głębi) mają tylko listy przenikania
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const r = new T.WebGPURenderer({ canvas });
  r.hasFeature = () => false;
  const wgsl = nazwa => {
    const mesh = siatka(nazwa), b = r.backend.createNodeBuilder(mesh, r);
    b.material = mesh.material; b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.context.material = mesh.material;
    const ln = r.lighting.getNode(b.scene);
    ln.setLights([]);
    b.lightsNode = ln;
    b.build();
    return { fs: b.fragmentShader, vs: b.vertexShader };
  };
  for (const nazwa of ['TN2-0', 'Daleka zabudowa']) {
    const stala = wgsl(nazwa), przenika = wgsl(nazwa + '-P');
    assert.ok(!/\bdiscard\b/.test(stala.fs), nazwa + ': lista stała odrzuca piksele');
    assert.ok(/\bdiscard\b/.test(przenika.fs) && /progiLodDomow21/.test(przenika.vs), nazwa + '-P: brak przenikania');
  }
  // duże budynki w parach mają wariant przenikania, reszta modeli z Blendera (pasaże, perony) zwykły materiał
  assert.ok(/\bdiscard\b/.test(wgsl('Wieza-0').fs) && siatka('Wieza-0').material === siatka('Pierzeja-3-LOD').material);
  assert.ok(!/\bdiscard\b/.test(wgsl('Ogrod-LOD').fs));
  // trzy poziomy modelu dzielą materiał i bibliotekę modeli (jeden bufor na karcie dla obu wariantów)
  assert.equal(siatka('TN2-0').material, siatka('TN2-2').material);
  assert.equal(siatka('TN2-0-P').material, siatka('TN2-1-P').material);
  assert.notEqual(siatka('TN2-0').material, siatka('TN2-0-P').material);
});
