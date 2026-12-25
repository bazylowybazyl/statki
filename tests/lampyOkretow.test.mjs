// Lampy i okna okrętów: nazwy materiałów świecących WSZYSTKICH modeli z rejestru, kanały zasilania, wpisy PBR i kierunek lamp
// Marsa (reguła `gra-3d`, „ŚWIATŁA WŁASNE”). Nazwa spoza list to okręt czarny w cieniu planety (Mars, 2026-12-22).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { LAMPY_MATERIALY, LAMPY_NA_MODEL, OBJ_MAT, WEKTORY_NA_MATERIAL, ZasobyPlyt, nazwaSwiecenia } from '../src/3d/okretySzkielet/partia.js';
import { SWIATLA_WLASNE } from '../src/3d/okretySzkielet/swiatlaWlasne.js';
import { ZasilanieObrazu, kanalSwiatla } from '../src/3d/okretySzkielet/zasilanie.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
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
  cieplo: 'wnętrze jachtu za szybą', pokoj: 'wnętrze jachtu za szybą', pokoj_s: 'wnętrze jachtu za szybą', pokoj_c: 'wnętrze jachtu za szybą',
  'Mars • laser': 'cewki i wylot superlasera', 'Mars • laser_j': 'cewki i wylot superlasera',
  woda: 'basen', holo: 'hologram na mostku jachtu', planeta: 'hologram na mostku jachtu',
  okno_c: 'chłodne okna Aquili i jachtu: ma kanał okien, świeci w dzień pełną mocą (do decyzji użytkownika)'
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
