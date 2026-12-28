// Huta Terra Novy — stanowisko rudy przy frachtowcu M03 (dema/huta-tn): układ, wywrotnica, ruda w kontenerze, bilans obiegu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KONTENER, M03, NABRZEZE, OS, PARA, POZIOM, PRZESLA, SKALA, SKRZYNIA, SRODEK_LADOWNI, STATEK, TASMA, ZASIEK, naNabrzeze, xKontenera } from '../dema/huta-tn/uklad.js';
import { utworzSkrzynie, wSciankach, wzorLadunku } from '../dema/huta-tn/skrzynia.js';
import { ETAP, POZA, utworzWywrotnice } from '../dema/huta-tn/wywrotnica.js';
import { FAZA, KROK, REK, STAN, promienBrylki, utworzNabrzeze } from '../dema/huta-tn/nabrzeze.js';
import { RUCHOMYCH } from '../dema/huta-tn/nabrzeze.worker.js';
import gniazda from '../assets/terra-nova/frachtowiec-m03/gniazda.json' with { type: 'json' };
import { DLUGI } from './helpers/dlugie.mjs';

const wzor = wzorLadunku(KONTENER.ziaren);
const maBycBlisko = (a, b, tol, opis) => assert.ok(Math.abs(a - b) <= tol, `${opis}: ${a} ≠ ${b}`);

test('huta-tn/układ: osie kontenerów stanowisk trafiają w 32 gniazda M03 (lewa burta = obrót o 180°)', () => {
  const trafione = new Set();
  for (let st = 0; st < 2; st++) for (let m = 0; m < 4; m++) for (let p = 0; p < 2; p++) for (let q = 0; q < 2; q++) {
    const [x, y, z] = naNabrzeze(st, xKontenera(m, p), NABRZEZE.vGniazda, POZIOM[q] + KONTENER.wys / 2);
    const g = gniazda.ladownia.gniazda.find((s) => Math.abs((s.xyz[0] - SRODEK_LADOWNI) * M03 - x) < 0.02 && Math.abs(s.xyz[1] * M03 - y) < 0.02 && Math.abs(s.xyz[2] * M03 - z) < 0.02);
    assert.ok(g, `brak gniazda przy ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`);
    trafione.add(g.id);
  }
  assert.equal(trafione.size, 32);
});

test('huta-tn/układ: para mieści się na tacy, wysyp trafia w zasiek i nie dotyka kopca ani nabrzeża', () => {
  assert.ok(2 * PARA > KONTENER.dl + 1, 'kontenery pary nachodzą na siebie');
  assert.ok(NABRZEZE.krawedz > NABRZEZE.burta + 2);
  const s = Math.sin(NABRZEZE.kat), c = Math.cos(NABRZEZE.kat), z0 = NABRZEZE.wysyp - NABRZEZE.osPod;
  const rb = SKRZYNIA.hb - OS.b, rh = SKRZYNIA.H - OS.h;                      // zewnętrzna krawędź ściany
  const v = NABRZEZE.os + (rb * c + rh * s) * SKALA, z = z0 + (-rb * s + rh * c) * SKALA;
  assert.ok(v > ZASIEK.z0 * SKALA + 2 && v < ZASIEK.z1 * SKALA - 10, `krawędź wysypu v = ${v}`);
  assert.ok(z > ZASIEK.korona * SKALA + 0.5, `krawędź wysypu schodzi do ${z} m, korona ${ZASIEK.korona * SKALA}`);
  for (const p of PRZESLA) assert.ok(Math.abs(p) + PARA + KONTENER.dl / 2 < ZASIEK.x1 * SKALA);
  for (const g of ZASIEK.gates) assert.ok(Math.abs(g / ZASIEK.cell - Math.round(g / ZASIEK.cell)) < 1e-9);
  assert.ok(TASMA.pts[2][1] * SKALA > NABRZEZE.poklad);
  assert.ok(STATEK.sworzen[0] > STATEK.dlugosc / 2);
});

test('huta-tn/ładunek: wzór mieści się w kontenerze, stoi w miejscu i nie nachodzi na siebie', () => {
  assert.equal(wzor.n, 1440);
  let ponad = 0;
  for (let i = 0; i < wzor.n; i++) if (wzor.p[i * 3 + 2] > SKRZYNIA.H - 1) ponad++;
  assert.equal(ponad, 0, 'ziarna wystają ponad krawędź');
  const b = utworzSkrzynie({ n: wzor.n });
  b.wczytaj(wzor);
  for (let k = 0; k < 20; k++) b.krok(KROK, null);
  let ruch = 0;
  for (let i = 0; i < wzor.n; i++) ruch = Math.max(ruch, Math.abs(b.px[i] - wzor.p[i * 3]), Math.abs(b.ph[i] - wzor.p[i * 3 + 2]));
  assert.ok(ruch < 4, `stojący ładunek przesunął się o ${ruch.toFixed(2)} j.r.`);
});

test('huta-tn/ładunek: bryłki w rysunku nie przebijają ścianek, przy krawędzi wracają na miejsce z fizyki', () => {
  const r = promienBrylki(0b1111000, 1.1), lim = SKRZYNIA.hb;                    // największa bryła (× 1,5)
  assert.ok(r > 6);
  assert.ok(Math.abs(wSciankach(lim - 2.85, lim, r, 10)) + r <= lim + 1e-9);
  assert.equal(wSciankach(lim - 2.85, lim, r, SKRZYNIA.H), lim - 2.85);
  assert.equal(wSciankach(3, lim, r, 10), 3);
  let pop = wSciankach(-lim + 2.85, lim, r, 0);
  for (let h = 0; h <= SKRZYNIA.H; h += 0.25) { const x = wSciankach(-lim + 2.85, lim, r, h); assert.ok(Math.abs(x - pop) < 0.2); pop = x; }
});

test('huta-tn/bryły: pudła części GLB zgadzają się z układem symulacji', () => {
  const b = readFileSync(new URL('../assets/terra-nova/h02-ruda/h02-ruda.glb', import.meta.url)), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n));
  const pudlo = Object.fromEntries(j.nodes.map((q) => { const a = j.accessors[j.meshes[q.mesh].primitives[0].attributes.POSITION]; return [q.name, [a.min, a.max].map((v) => v.map((x) => x * 1000))]; }));
  const K = pudlo.Kontener;
  maBycBlisko(K[1][0] - K[0][0], KONTENER.dl, 0.3, 'długość kontenera'); maBycBlisko(K[1][1] - K[0][1], KONTENER.sz, 0.5, 'szerokość kontenera');
  maBycBlisko(K[1][2], KONTENER.wys, 0.3, 'wysokość kontenera'); maBycBlisko(K[0][2], 0, 0.05, 'spód kontenera');
  // rama tacy obejmuje parę kontenerów stojącą na rolkach; głowica ramion stoi przed licem kontenera
  const T = pudlo.Taca, CY = NABRZEZE.os - NABRZEZE.taca;
  assert.ok(T[1][0] > PARA + KONTENER.dl / 2 && T[1][1] > CY + KONTENER.sz / 2, 'taca krótsza niż para kontenerów');
  assert.ok(pudlo.Ramie2[0][1] < CY - KONTENER.sz / 2, 'głowica ramion za licem kontenera');
  // taśma dojeżdża do pieca, sworzeń stoi w miejscu chwytaka
  assert.ok(pudlo.Nabrzeze[1][0] > TASMA.koniec[0] * SKALA + 20);
  maBycBlisko(pudlo.Sworzen[0][0], STATEK.sworzen[0] - 6 * M03, 0.1, 'kołnierz sworznia');
});

test('huta-tn/ładunek: do 25° nic nie wypada, przy pełnym przechyle kontener opróżnia się sam', () => {
  const b = utworzSkrzynie({ n: wzor.n });
  b.wczytaj(wzor);
  let wypadlo = 0;
  const licz = () => { wypadlo++; return true; };
  b.ruch[0] = 25 * Math.PI / 180;
  for (let k = 0; k < 40; k++) b.krok(KROK, licz);
  assert.ok(wypadlo < 20, `przy 25° wypadło ${wypadlo}`);
  b.ruch[0] = NABRZEZE.kat;
  for (let k = 0; k < 240 && b.ile > 0; k++) b.krok(KROK, licz);
  assert.equal(b.ile, 0);
  assert.equal(wypadlo, wzor.n);
});

test('huta-tn/ładunek: pełny odbiorca nie gubi ziaren', () => {
  const b = utworzSkrzynie({ n: wzor.n });
  b.wczytaj(wzor);
  b.ruch[0] = NABRZEZE.kat;
  for (let k = 0; k < 60; k++) b.krok(KROK, () => false);
  assert.equal(b.ile, wzor.n);
});

test('huta-tn/wywrotnica: ruch ciągły, dwa poziomy po kolei, czeka na puste kontenery', () => {
  const w = utworzWywrotnice(), etapy = [], p = w.poza;
  w.start(2);
  let wysypT = 0, pop = [p[0], p[1], p[2]];
  for (let k = 0; k < 60 * 60 && !(w.gotowe && p[POZA.etap] === ETAP.czeka); k++) {
    if (p[POZA.etap] === ETAP.wysyp) wysypT += KROK; else wysypT = 0;
    const n = w.krok(KROK, wysypT > 1);
    if (n >= 0) etapy.push(n);
    assert.ok(Math.abs(p[POZA.winda] - pop[0]) < 0.6 && Math.abs(p[POZA.kat] - pop[1]) < 0.05 && Math.abs(p[POZA.wysuw] - pop[2]) < 0.9, `skok pozy w etapie ${p[POZA.etap]}`);
    pop = [p[0], p[1], p[2]];
    // kontener nie wraca do statku przechylony i nie przechyla się z wysuniętymi ramionami
    if (p[POZA.kat] > 0.001) assert.ok(p[POZA.wysuw] < 1e-6, 'przechył z wysuniętymi ramionami');
  }
  const E = ETAP, obieg = [E.zatrzask, E.wciaga, E.przechyl, E.wysyp, E.powrot, E.wsuwa, E.pusc, E.cofa, E.poziom];
  assert.deepEqual(etapy, [...obieg, E.wysuw, ...obieg, E.czeka]);
  maBycBlisko(p[POZA.winda], POZIOM[0], 1e-6, 'taca wraca na górny poziom');
});

test('huta-tn/nabrzeże: początek wyładunku — bilans 0 po każdym kroku, ziarna lecą do zasieku', () => {
  const n = utworzNabrzeze({ start: 'wyladunek', zapas: 6000 });
  const L = {}, out = new Float32Array(RUCHOMYCH * REK);
  let sypalo = 0, lot = 0;
  for (let k = 0; k < 60 * 11; k++) {
    n.krok();
    assert.deepEqual(n.bilans(), [0, 0]);
    n.st[0].licz(L);
    sypalo = Math.max(sypalo, L.sypie); lot = Math.max(lot, L.lot);
  }
  assert.ok(sypalo > 1000 && lot > 500, `sypie ${sypalo}, w locie ${lot}`);
  const ile = n.st[0].zapiszRuchome(out, 0);
  for (let i = 0; i < ile * REK; i++) assert.ok(Number.isFinite(out[i]));
  for (let i = 0; i < ile; i++) {
    const o = i * REK, d = Math.hypot(out[o] - out[o + 3], out[o + 1] - out[o + 4], out[o + 2] - out[o + 5]);
    assert.ok(d < 26, `ziarno ${i} (rodzaj ${out[o + 11] & 15}) przeskoczyło ${d.toFixed(1)} j.r. w kroku`);
  }
});

test('huta-tn/nabrzeże: dwa statki — bilans, wszystkie kontenery wracają puste, kopiec pod koroną, przebieg powtarzalny', { ...DLUGI }, () => {
  const bieg = () => {
    const n = utworzNabrzeze(), stan = new Float64Array(STAN.rozmiar);
    let odloty = 0, faza = -1, szczyt = -1e9;
    for (let k = 0; k < 60 * 170 && odloty < 2; k++) {
      n.krok();
      assert.deepEqual(n.bilans(), [0, 0]);
      if (n.statek.faza !== faza) {
        faza = n.statek.faza;
        if (faza === FAZA.burtyZam) for (const s of n.st) assert.ok(s.ladunek.every((q) => q === 0), 'statek zamyka burty z rudą na pokładzie');
        if (faza === FAZA.odlot) odloty++;
      }
      if (k % 60 === 0) for (const s of n.st) for (let c = 0; c < s.krata.N; c++) if (s.krata.n[c] > 0 && s.krata.surf[c] > szczyt) szczyt = s.krata.surf[c];
    }
    assert.equal(odloty, 2);
    assert.ok(szczyt < ZASIEK.korona, `kopiec ${szczyt} ponad koronę ${ZASIEK.korona}`);
    return Array.from(n.zapiszStan(stan)).map((v, i) => (i === STAN.krokMs ? 0 : v));
  };
  assert.deepEqual(bieg(), bieg());
});
