// Lampy i okna okrętów: nazwy materiałów świecących WSZYSTKICH modeli z rejestru, kanały zasilania, wpisy PBR i kierunek lamp
// Marsa (reguła `gra-3d`, „ŚWIATŁA WŁASNE”). Nazwa spoza list to okręt czarny w cieniu planety (Mars, 2026-12-22) albo okna,
// które w pełnym słońcu nie przygasają (chłodne okna Terra Novy, 2026-12-25).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { CHLODNE_NA_MODEL, CHLODNE_OKNA, LAMPY_MATERIALY, LAMPY_NA_MODEL, OBJ_MAT, WEKTORY_NA_MATERIAL, ZasobyPlyt, lampyModelu, nazwaSwiecenia } from '../src/3d/okretySzkielet/partia.js';
import { SWIATLA_WLASNE, krokSwiatel } from '../src/3d/okretySzkielet/swiatlaWlasne.js';
import { ZasilanieObrazu, kanalSwiatla } from '../src/3d/okretySzkielet/zasilanie.js';
import { LIGHT_FLOATS, LightGrid } from '../src/3d/fx/lightGrid.js';
import { STAN_CIENIA } from '../src/3d/slonce/cienCial.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { LOT_FLOAT, POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { createShipPower, POWER_OFF } from '../src/game/shipPower.js';
import { daneModelu } from './helpers/aiScena.mjs';

const plik = (p) => { const b = readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const LAMPA = kanalSwiatla('lampaBiala'), OKNO = kanalSwiatla('okno'), NAV = kanalSwiatla('lampaZielona'), ZAR = kanalSwiatla('atlasZar');

/** Żar dysz i wyrzutni: nigdy lampa. */
const ZAR_DYSZ = new Set(['zar', 'atlasZar', 'TN • zar_j', 'Mars • dysza', 'Mars • lod']);
/** Świecą, ale kadłuba nie oświetlają (bez przedrostka „TN • ”). Nowy materiał świecący: lampa w `LAMPY_MATERIALY` albo wpis tutaj z powodem. */
const NIE_LAMPY = {
  rdzenNiebieski: 'rdzeń reaktora', rdzen: 'rdzeń reaktora', rdzen_j: 'rdzeń reaktora', blask: 'poświata rdzenia',
  pole: 'błękit reaktora za żaluzjami wlotów niszczyciela TN (ns_biodra.py, wlot)',
  cieplo: 'wnętrze jachtu za szybą', pokoj: 'wnętrze jachtu za szybą', pokoj_s: 'wnętrze jachtu za szybą', pokoj_c: 'wnętrze jachtu za szybą',
  'Mars • laser': 'cewki i wylot superlasera', 'Mars • laser_j': 'cewki i wylot superlasera',
  woda: 'basen', holo: 'hologram na mostku jachtu', planeta: 'hologram na mostku jachtu'
};

for (const klucz of Object.keys(MODELE_SZKIELETU)) {
  const glb = `.${plikiModelu(klucz).glb}`;
  test(`${klucz}: każdy świecący materiał jest lampą z kanałem zasilania, żarem dysz albo świadomym wyjątkiem`, { skip: !existsSync(glb) }, () => {
    const { json } = parsujGlb(plik(glb));
    const lampy = new Set();
    for (const w of json.nodes) for (const p of w.mesh === undefined ? [] : json.meshes[w.mesh].primitives) {
      const m = json.materials[p.material];
      if (!m?.emissiveFactor?.some((v) => v > 0)) continue;
      const nazwa = nazwaSwiecenia(m.name, w.name), kanal = kanalSwiatla(nazwa, klucz);
      if (LAMPY_MATERIALY[nazwa]) {
        lampy.add(nazwa);
        assert.ok([LAMPA, OKNO, NAV].includes(kanal), `${nazwa}: lampa bez kanału zasilania (${kanal})`);
        assert.ok(LAMPY_MATERIALY[nazwa] !== 'okno' || kanal === OKNO, `${nazwa}: okno poza kanałem okien`);
      } else if (ZAR_DYSZ.has(nazwa)) {
        if (nazwa.startsWith('Mars •')) assert.match(w.name, /^czesc__silnik/, `${nazwa} poza silnikiem to lampka`);
        else assert.equal(kanal, ZAR, nazwa);
      } else assert.ok(NIE_LAMPY[nazwa.replace('TN • ', '')], `nieznany materiał świecący „${nazwa}” (${w.name}): dopisz lampę do LAMPY_MATERIALY i kanalSwiatla`);
    }
    if (!MODELE_SZKIELETU[klucz].probny) assert.ok(lampy.size > 0, 'okręt bez lamp jest czarny w cieniu planety');
  });
}

for (const klucz of Object.keys(MODELE_SZKIELETU).filter((k) => MODELE_SZKIELETU[k].mars)) {
  test(`${klucz}: lampki i żar mają osobne wpisy PBR, lampy świecą na zewnątrz kadłuba i gasną z zasilaniem`, { skip: !existsSync(`.${plikiModelu(klucz).glb}`) }, async () => {
    const d = await daneModelu(klucz), M = d.M, partie = d.glb.partie;
    const z = new ZasobyPlyt({ obiekty: 1, wektoryPbr: 256, nowyWyglad: true });
    const G = z.geometria(d, new Set(wiezeModelu(d).filter((w) => w.ukryjCzesc).map((w) => w.o)), { lod: true, faza: false, naprawa: false });
    const A = z.atrPbr.array, wpis = (m) => Array.from(A.subarray((G.pbr.baza + m * WEKTORY_NA_MATERIAL) * 4, (G.pbr.baza + (m + 1) * WEKTORY_NA_MATERIAL) * 4));
    // wierzchołki błękitu: dysza zostaje przy materiale modelu, lampka ma wpis za nim, z tą samą barwą i emisją
    const lod = partie.findIndex((p) => p.material.name === 'Mars • lod'), lampka = partie.length;
    assert.equal(G.pbr.dysze, lod);
    const sprawdz = (obj) => {
      const ile = [0, 0];
      for (const kod of obj) {
        const m = Math.floor(kod / OBJ_MAT);
        if (m !== lod && m !== lampka) continue;
        assert.equal(m === lod, M.nazwa[kod % OBJ_MAT].startsWith('czesc__silnik'), M.nazwa[kod % OBJ_MAT]);
        ile[m === lod ? 0 : 1]++;
      }
      return ile;
    };
    const [dysze, lampki] = sprawdz(G.geo.attributes.obj.array);
    assert.ok(dysze > 0);
    assert.equal(lampki > 0, klucz !== 'supercapital-mars', 'tylko superkapitał ma błękit wyłącznie w dyszach');
    z.dodajLod(d, 1, plik(`assets/lod3d/${klucz}-lod1.bin`));
    sprawdz(G.lod[1].attributes.obj.array);   // uproszczony model z daleka: ten sam podział
    const a = wpis(lod), b = wpis(lampka);
    assert.deepEqual(b.slice(0, 8), a.slice(0, 8));
    assert.deepEqual([a[8], a[9]], [0, kanalSwiatla('Mars • lod', klucz)], 'żar nie przygasa w słońcu');
    assert.deepEqual([b[8], b[9]], [1, OKNO]);
    assert.equal(G.pbr.emisyjne[lampka], true);
    partie.forEach((p, m) => {
      const w = wpis(m), n = p.material.name;
      assert.equal(w[8], LAMPY_MATERIALY[n] ? 1 : 0, n);
      assert.equal(w[9], kanalSwiatla(n, klucz), n);
    });
    // lista lamp: pełny budżet okrętu, na zewnątrz, bez dysz; jasne dla oka przed czerwonymi diodami, spód na końcu
    const L = G.lampy, o = d.obrys, budzet = L.slice(0, SWIATLA_WLASNE.lampNaOkret);
    assert.equal(L.length, LAMPY_NA_MODEL);
    for (const l of L) {
      assert.ok([l.x, l.y, l.z, l.rozm, l.waga].every(Number.isFinite) && l.kol.some((v) => v > 1));
      assert.ok(Math.abs(Math.hypot(l.nx, l.ny, l.nz) - 1) < 1e-9);
      assert.ok(l.nx * l.x >= 0 && l.ny * l.y >= 0 && l.nz * l.z >= 0, `${M.nazwa[l.obj]}: lampa świeci w głąb kadłuba`);
      assert.ok(l.nazwa !== 'Mars • lampka' || !M.nazwa[l.obj].startsWith('czesc__silnik'));
      assert.ok(l.x > o.x0 - 1 && l.x < o.x1 + 1);
    }
    const ile = (f) => budzet.filter(f).length;
    assert.ok(ile((l) => l.nazwa === 'Mars • led') < budzet.length / 3, 'czerwone diody nie zajmują budżetu');
    assert.ok(ile((l) => l.nz < -0.5) <= 2, 'spód, którego gracz nie widzi, nie zajmuje budżetu');
    // praca → wszystkie świecą, okręt wyłączony → żadna nie oświetla kadłuba
    const ok = { shipPower: createShipPower() }, Z = new ZasilanieObrazu(d);
    Z.ustaw(ok);
    assert.ok(L.every((l) => Z.mocLampy(l) === 1));
    ok.shipPower.state = POWER_OFF; Z.ustaw(ok);
    assert.ok(L.every((l) => Z.mocLampy(l) === 0));
  });
}

for (const klucz of ['supercapital-tn', 'augusta-tn', 'jacht-tn']) {
  test(`${klucz}: chłodne okna przygasają w słońcu jak ciepłe, a w cieniu świecą obok dotychczasowych lamp`, { skip: !existsSync(`.${plikiModelu(klucz).glb}`) }, async () => {
    const d = await daneModelu(klucz), M = d.M, partie = d.glb.partie, o = d.obrys;
    const ukryte = new Set(wiezeModelu(d).filter((w) => w.ukryjCzesc).map((w) => w.o));
    const z = new ZasobyPlyt({ obiekty: 1, wektoryPbr: 256, nowyWyglad: true });
    const G = z.geometria(d, ukryte, { lod: true, faza: false, naprawa: false }), L = G.lampy;
    // flaga dnia i kanał: te same co w ciepłych oknach obok
    const flaga = (n) => { const i = (G.pbr.baza + partie.findIndex((p) => p.material.name === n) * WEKTORY_NA_MATERIAL + 2) * 4; return Array.from(z.atrPbr.array.subarray(i, i + 2)); };
    assert.deepEqual(flaga(CHLODNE_OKNA), [1, OKNO]);
    assert.deepEqual(flaga(CHLODNE_OKNA), flaga('okno'));
    // lista: najpierw dokładnie te lampy, które okręt miałby bez chłodnych okien, potem osobna pula
    const bez = lampyModelu(partie.filter((p) => p.material.name !== CHLODNE_OKNA), ukryte, M.nazwa, o), chlodne = L.filter((l) => l.chlodne);
    const skrot = (l) => [l.obj, l.nazwa, l.x, l.y, l.z, l.nx, l.ny, l.nz, l.rozm, l.kol];
    assert.deepEqual(L.slice(0, bez.length).map(skrot), bez.map(skrot));
    assert.equal(bez.length, LAMPY_NA_MODEL);
    assert.deepEqual(L.slice(bez.length), chlodne);
    assert.equal(chlodne.length, CHLODNE_NA_MODEL);
    for (const l of chlodne) assert.deepEqual([l.nazwa, l.rodzaj, l.pole > 0], [CHLODNE_OKNA, 'okno', true]);
    // pierwsze: listwy o największej powierzchni (nie dwa okienka na końcach wielkiej płyty), bez spodu, którego gracz nie widzi
    const pierwsze = chlodne.slice(0, SWIATLA_WLASNE.chlodnychNaOkret);
    if (klucz !== 'jacht-tn') assert.ok(pierwsze.every((l) => l.pole > 0.5 * chlodne[0].pole), 'listwy');
    assert.ok(pierwsze.every((l) => l.z > o.z0 + 0.2 * (o.z1 - o.z0)), 'spód nie zajmuje puli');
    // siatka świateł okrętu w umbrze: 32 lampy bez zmian i 8 okien, także po zerwaniu płyty (bywa na niej i okno, i lampa)
    const S = STAN_CIENIA, cialo = { x: 1e6, y: 0, z: 0, R: 40000, atm: 0, tint: [1, 1, 1] };
    S.aktywny = true; S.wlaczony = true; S.slonce = { x: 0, y: 0, z: 0, R: 200000 }; S.wszystkie[0] = cialo; S.nWszystkich = 1;
    const poza = new Float32Array(M.n * POZA_FLOAT), lot = new Float32Array(M.n * LOT_FLOAT), grupa = { visible: true, matrixWorld: new THREE.Matrix4().makeTranslation(1.1e6, 0, 0) };
    grupa.parent = { matrixWorld: grupa.matrixWorld };
    for (let k = 0; k < M.n; k++) poza[k * POZA_FLOAT] = poza[k * POZA_FLOAT + 5] = poza[k * POZA_FLOAT + 10] = 1;
    const swiatla = (lampy) => {
      const ob = { okret: {}, d, rama: { pos: [0, 0, 0] }, partie: { lampy, poza, lot, grupa } }, grid = new LightGrid();
      grid.begin(1.1e6, 0); krokSwiatel({ obrazy: [ob], obrazGracza: () => ob }, { grid });
      return Array.from({ length: grid.count }, (_, i) => Array.from(grid.lights.subarray(i * LIGHT_FLOATS, i * LIGHT_FLOATS + 8)));
    };
    // jacht: dwie listwy hangaru łodzi, krąg w ogrodzie i listwa pod kadłubem; reszta okienek jest za mała, żeby coś oświetlić
    const { lampNaOkret, chlodnychNaOkret, progOkna } = SWIATLA_WLASNE, jacht = klucz === 'jacht-tn', dawne = swiatla(bez), nowe = swiatla(L);
    assert.equal(dawne.length, lampNaOkret);
    assert.deepEqual(nowe.slice(0, lampNaOkret), dawne, 'światło, które było, zostaje');
    assert.equal(nowe.length, lampNaOkret + (jacht ? 4 : chlodnychNaOkret));
    const zrodla = nowe.slice(lampNaOkret).map((s) => chlodne.find((l) => Math.hypot(s[0] - l.x, s[1] - l.y, s[2] - l.z) < 0.01));
    assert.ok(zrodla.every(Boolean), 'światło stoi w samej listwie');
    if (jacht) assert.deepEqual(zrodla.map((l) => M.nazwa[l.obj]).sort(), ['czesc__nadbudowka-049', 'czesc__nadbudowka-142', 'plyta__poklad-017', 'plyta__poklad-018']);
    const moce = nowe.slice(lampNaOkret).map((s) => s[6] / SWIATLA_WLASNE.moc);
    assert.ok(nowe.slice(lampNaOkret).every((s) => s[6] > s[5] && s[5] > s[4]), 'barwa chłodna');
    // siła z powierzchni: listwa wielkiego okrętu jak lampa, listwy jachtu słabiej
    assert.ok(moce.every((m) => m >= progOkna && m <= (jacht ? 0.6 : 1)), String(moce));
    lot[chlodne[0].obj * LOT_FLOAT + 7] = 1;
    const po = swiatla(L);
    assert.deepEqual(po.slice(0, lampNaOkret), swiatla(bez));
    assert.equal(po.length, lampNaOkret + (jacht ? 3 : chlodnychNaOkret), 'za zgaszonym oknem wchodzi następne, jeśli jest dość duże');
    assert.notDeepEqual(po.slice(lampNaOkret), nowe.slice(lampNaOkret));
    // wyłączony okręt nie oświetla się oknami
    const ok = { shipPower: createShipPower() }, Z = new ZasilanieObrazu(d);
    ok.shipPower.state = POWER_OFF; Z.ustaw(ok);
    assert.ok(L.every((l) => Z.mocLampy(l) === 0));
  });
}
