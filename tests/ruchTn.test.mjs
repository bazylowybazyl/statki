// Ruch części budowli tn-1: prawdziwy kod karty z `ruchTn.js` policzony w Node dla każdego typu ruchu i porównany z geometrią liczoną wprost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { StorageBufferAttribute, Vector4, WebGPURenderer } from 'three/webgpu';
import { Fn, instanceIndex, storage, uniform, vec3, vec4 } from 'three/tsl';
import { DRUK_BUDOWLI, MNOZNIK_RUCHU, RUCH_TN, bezRuchuTn, krokRuchuTn, ruchTn, ustawRuchTn, ustawSlonceRuchuTn, ustawWiatrTn, zarejestrujRuchyTn } from '../dema/budowa-miasta/ruchTn.js';
import { TABLICA_TORU } from '../dema/budowa-miasta/parkiRuch.js';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';

const { kanwa, device, kontekst, zle } = atrapaGpu(), r = new WebGPURenderer({ canvas: kanwa, device, context: kontekst });
await r.init();

// ---- model z każdym typem ruchu; tor próbny to okrąg o promieniu 60 m na wysokości 12 m
const { M, N } = TABLICA_TORU, RT = 60, kolo = (i, n) => i / n * 2 * Math.PI, pas = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();
const TOR = { typ: 'tor', okres: 96, dlugosc: 2 * Math.PI * RT, skladow: 2, wagonow: 3, co: 4, rozstaw: 8, droga: pas(M, (i) => i / M * 2 * Math.PI * RT),
  tor: pas(N, (i) => [RT * Math.cos(kolo(i, N)), RT * Math.sin(kolo(i, N)), 12]), gora: pas(N, () => [0, 0, 1]) };
const CZESCI = {
  glowica: { typ: 'wiatr', srodek: [0, 0, 100], okres: 96, zakres: 6 },
  wirnik: { typ: 'obrot', srodek: [0, -5, 104], os: [0, -1, 0], okres: 6, rodzic: 1 },
  winda: { typ: 'przesuw', zakres: 40, okres: 60, postoj: 0.1, cien: true },
  brama: { typ: 'wahadlo', srodek: [4, 0, 0], zakres: 90, okres: 48 },
  rzad: { typ: 'slonce', srodek: [0, 0, 3], os: [0, 1, 0], zakres: 60, cien: true },
  panel: { typ: 'slonecznik', srodek: [10, 5, 6], zakres: 75, cien: true },
  obrecz: { typ: 'obrot', srodek: [0, 0, 39], os: [0, -1, 0], okres: 150 },
  kabiny: { typ: 'gondola', srodek: [0, 0, 39], os: [0, -1, 0], okres: 150, n: 28, promien: 34.6, faza: 7 },
  tor: TOR,
  luska: { typ: 'stan-obrot', srodek: [0, 5, -174], os: [0, 1, 0], zakres: -7, cien: true },
  wrota: { typ: 'stan-przesuw', os: [1, 0, 0], zakres: 12, cien: true },
  prom: { typ: 'stan-przesuw', zakres: 700, tylko: 2, maska: 0b110, cien: true },
  rampa: { typ: 'stan-przesuw', os: [-0.8, 0, 0.6], zakres: 17, tylko: 2, nasycenie: 35, rodzic: 12 },
  ludzie: { typ: 'stan-pochod', srodek: [20, 5, 4], os: [0.6, 0.8, 0], zakres: 40, krok: 1, cofniecie: 25, schody: 13, nachylenie: 0.8, maska: 0b10 },
  murawa: { typ: 'stoi', srodek: [1, 2, 3], cien: true, maska: 0b10001010 }
};
const od = zarejestrujRuchyTn({ nazwa: 'proba', ruch: Object.values(CZESCI).map((q) => ({ srodek: [0, 0, 0], os: [0, 0, 1], okres: 0, zakres: 0, postoj: 0, rodzic: 0, cien: false, ...q })) });
const nr = Object.fromEntries(Object.keys(CZESCI).map((n, i) => [n, od + i + 1]));

/** Karta z `ruchTn`: (lista [część, punkt, normalna], rekord) → lista { p, n }. */
function karta({ cien = false, druk = false, giecie = true } = {}) {
  const ILE = 64, [we, wn, wyP, wyN] = [0, 1, 2, 3].map(() => new StorageBufferAttribute(new Float32Array(ILE * 4), 4));
  const [sP, sN, sWyP, sWyN] = [we, wn, wyP, wyN].map((a, i) => storage(a, 'vec4', ILE).setName(['weP', 'weN', 'wyP', 'wyN'][i]));
  const iA = uniform(new Vector4(0, 0, 1, 0)), iB = uniform(new Vector4(0, 0, 0, 0)), iC = uniform(new Vector4(0, 0, 0, 0)), T = uniform(0);
  const jadro = Fn(() => {
    const w = sP.element(instanceIndex), p = vec3(w.xyz).toVar(), n = vec3(sN.element(instanceIndex).xyz).toVar();
    ruchTn(p, n, { iA, iB, iC: giecie ? iC : null, cien, czasWzrostu: druk ? T : null, pole: w.w });
    sWyP.element(instanceIndex).assign(vec4(p, bezRuchuTn(w.w))); sWyN.element(instanceIndex).assign(vec4(n, 0));
  })().compute(ILE);
  r.compute(jadro); assert.deepEqual(zle, []);
  const { kod, O } = srodowisko(r, jadro), licz = tlumacz(kod);
  assert.doesNotMatch(kod, /NaN|Infinity|undefined/);
  return (punkty, { obrot = 0, ziarno = 0.37, stan = 0, z = 0, pole = 0, tempo = 0, czas = 0 } = {}) => {
    iA.value.set(0, 0, Math.cos(obrot), Math.sin(obrot)); iB.value.set(ziarno, stan, z, 0); iC.value.set(1e-6, pole, tempo, 0); T.value = czas;
    punkty.forEach(([c, p, n = [0, 0, 1]], i) => { we.array.set([...p, 5 + MNOZNIK_RUCHU * (nr[c] ?? 0)], 4 * i); wn.array.set(n, 4 * i); licz(i, O); });
    return punkty.map((_, i) => ({ p: [...wyP.array.subarray(4 * i, 4 * i + 3)], n: [...wyN.array.subarray(4 * i, 4 * i + 3)], rola: wyP.array[4 * i + 3] }));
  };
}
const scena = karta(), cien = karta({ cien: true }), druk = karta({ druk: true });
const odl = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), rozn = (a, b) => a.map((v, i) => v - b[i]), ilocz = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const naMiasto = ([x, y, z], o) => [x * Math.cos(o) - y * Math.sin(o), x * Math.sin(o) + y * Math.cos(o), z], jedn = (v) => { const d = Math.hypot(...v); return v.map((q) => q / d); };
const OBROTY = [0, 0.7, Math.PI / 2, 2.6, Math.PI, 4.1, -Math.PI / 2, 5.9], CHWILE = [0, 3.3, 77, 411.5, 959];

test('prom słucha wysokości tylko w locie, a rampa chowa się w nim już dwadzieścia metrów nad płytą', () => {
  const S = (dach, pole) => scena([['prom', [1, 2, 3]], ['rampa', [10, 2, 3]]], { z: 1 - dach, pole }), blisko = (a, b) => assert.ok(odl(a, b) < 2e-3, `${a} zamiast ${b}`);
  for (const dach of [0, 0.05, 0.1, 0.5, 1]) {
    const droga = dach * dach * (3 - 2 * dach), chowa = Math.min(1, droga * 35) * 17, [a, b] = S(dach, 2), [c, d] = S(dach, 1);
    blisko(a.p, [1, 2, 3 + 700 * droga]); blisko(b.p, [10 - 0.8 * chowa, 2, 3 + 0.6 * chowa + 700 * droga]);
    blisko(c.p, [1, 2, 3]); blisko(d.p, [10, 2, 3]);           // na płycie to samo pole niesie pochód ludzi, a prom ani drgnie
  }
  assert.deepEqual(S(0.5, 0)[0].p, [0, 0, 0], 'na pustej płycie promu nie ma');
  const wCieniu = (dach, pole) => cien([['prom', [1, 2, 3]]], { z: 1 - dach, pole })[0].p[2] > 2.9;
  assert.deepEqual([[0, 2], [0.3, 2], [0.36, 2], [1, 2], [1, 1]].map((q) => wCieniu(...q)), [true, true, false, false, true], 'cień jedzie z promem nisko, a wysoko go nie ma');
});

test('pochód: każdy idzie równo i prosto, po schodach schodzi, a dalej idzie po płaskim', () => {
  // punkt modelu w metrach od końca schodów: wzdłuż drogi, w bok, w górę
  const wModelu = (s, bok, h) => [20 + 0.6 * s - 0.8 * bok, 5 + 0.8 * s + 0.6 * bok, 4 + h], naDrodze = ([x, y, z]) => [(x - 20) * 0.6 + (y - 5) * 0.8, (y - 5) * 0.6 - (x - 20) * 0.8, z - 4];
  for (const osoba of [0, 3, 11]) for (const dach of [0, 0.2, 0.37, 0.5, 0.8, 1]) {
    const punkty = [[0.1, -0.3, 0], [0.5, 0.2, 1.7], [0.9, 0.3, 0.9]], droga = dach * dach * (3 - 2 * dach), gdzie = osoba + 0.5 - 25 + 40 * droga;
    const w = scena(punkty.map(([s, bok, h]) => ['ludzie', wModelu(osoba + s, bok, h)]), { z: 1 - dach, pole: 1 }).map((q) => naDrodze(q.p));
    const podloga = Math.min(13, Math.max(0, -gdzie)) * 0.8, kolysanie = w[0][2] - podloga;
    assert.ok(kolysanie > -1e-3 && kolysanie < 0.041, `podłoga ${podloga}, stopy ${w[0][2]}`);
    punkty.forEach(([s, bok, h], i) => assert.ok(odl(w[i], [gdzie - 0.5 + s, bok, h + podloga + kolysanie]) < 2e-3, `osoba ${osoba}, ${dach}: ${w[i]}`));
  }
  assert.deepEqual(scena([['ludzie', wModelu(3.2, 0, 1)]], { z: 0.5, pole: 2 })[0].p.map(Math.fround), [20, 5, 4], 'w locie nikogo nie widać');
  assert.deepEqual(cien([['ludzie', wModelu(3.2, 0, 1)]], { z: 0.5, pole: 1 })[0].p.map(Math.fround), [20, 5, 4], 'cienia nie rzucają');
});

test('część bez ruchu zostaje na miejscu, a rola wraca bez numeru', () => {
  ustawRuchTn(123);
  const [a, b] = scena([['', [1, 2, 3], [0, 1, 0]], ['winda', [1, 2, 3]]]);
  assert.deepEqual([a.p, a.n], [[1, 2, 3], [0, 1, 0]]); assert.equal(a.rola, 5); assert.equal(b.rola, 5);
});

test('głowica staje pod wiatr przy każdym obrocie działki, wirnik kręci się na jej osi', () => {
  const wiatr = jedn([0.93, 0.36, 0]); ustawWiatrTn(0.93, 0.36);
  for (const o of OBROTY) for (const t of CHWILE) {
    ustawRuchTn(t);
    const [srodek, nos, piasta, lopata] = scena([['glowica', [0, 0, 100]], ['glowica', [0, -10, 100]], ['wirnik', [0, -5, 104]], ['wirnik', [40, -5, 104]]], { obrot: o });
    const kier = naMiasto(jedn(rozn(nos.p, srodek.p)), o);
    assert.ok(-ilocz(kier, wiatr) > Math.cos(6.2 * Math.PI / 180), `nos ${kier} przy obrocie ${o}`);
    assert.ok(Math.abs(odl(lopata.p, piasta.p) - 40) < 1e-3 && Math.abs(ilocz(rozn(lopata.p, piasta.p), rozn(nos.p, srodek.p))) < 0.05, 'łopata w płaszczyźnie wirnika');
  }
});

test('zegar miasta: pauza stoi, obieg trwa tyle, ile w modelu, a po 960 s nic nie skacze', () => {
  const kat = (z) => { const [a, b] = scena([['wirnik', [0, -5, 104]], ['wirnik', [40, -5, 104]]], { ziarno: z }), v = rozn(b.p, a.p); return v; };
  for (const z of [0.1, 0.42, 0.9]) {
    ustawRuchTn(50); const a = kat(z); krokRuchuTn(0); assert.deepEqual(kat(z), a, 'pauza');
    krokRuchuTn(1); const b = kat(z), d = Math.acos(ilocz(a, b) / 1600) / (2 * Math.PI);
    assert.ok(Math.abs(d * 6 - 1) < RUCH_TN.rozrzut + 0.01, `w 1 s ${d.toFixed(4)} obrotu`);
    ustawRuchTn(RUCH_TN.baza - 1e-3); const k = kat(z); ustawRuchTn(0); assert.ok(odl(k, kat(z)) < 0.1, 'zawinięcie fazy');
  }
  ustawRuchTn(50); assert.ok(odl(kat(0.1), kat(0.9)) > 0.5, 'dwa egzemplarze mają różne fazy');
});

test('budowla zniszczona stoi', () => {
  const p = [['wirnik', [40, -5, 104]], ['winda', [0, 0, 1]], ['kabiny', [34.6, 0, 39]]];
  ustawRuchTn(10); const a = scena(p, { stan: 2 }); ustawRuchTn(333); assert.deepEqual(scena(p, { stan: 2 }), a);
});

test('druk: części stoją do końca druku i ruszają bez skoku', () => {
  const p = [['wirnik', [40, -5, 104]], ['winda', [0, 0, 1]], ['kabiny', [34.6, 0, 39]]], t0 = 100, koniec = t0 + DRUK_BUDOWLI.s + DRUK_BUDOWLI.zapas;
  ustawRuchTn(koniec); const gotowa = scena(p), cel = druk(p);
  cel.forEach((q, i) => assert.ok(odl(q.p, gotowa[i].p) < 1e-6, 'gotowa budowla wygląda tak samo w obu wariantach'));
  for (const t of [t0, t0 + 4.3, t0 + 11.9, koniec]) { ustawRuchTn(t); druk(p, { z: t0, tempo: 9, czas: t }).forEach((q, i) => assert.ok(odl(q.p, gotowa[i].p) < 0.02, `część ${i} rusza się w druku, ${t - t0} s`)); }
});

test('winda i brama: droga i kąt z modelu, postój na końcach', () => {
  let min = Infinity, max = -Infinity, naKoncu = 0, kMax = 0;
  for (let k = 0; k < 400; k++) {
    ustawRuchTn(k * 0.31); const [w, b] = scena([['winda', [1, 2, 3]], ['brama', [6, 0, 0]]]), d = w.p[2] - 3;
    assert.ok(w.p[0] === 1 && w.p[1] === 2); min = Math.min(min, d); max = Math.max(max, d); if (d < 0.02 || d > 39.98) naKoncu++;
    const v = rozn(b.p, [4, 0, 0]); assert.ok(Math.abs(Math.hypot(...v) - 2) < 1e-4); kMax = Math.max(kMax, Math.atan2(v[1], v[0]));
  }
  assert.ok(Math.abs(min) < 0.02 && Math.abs(max - 40) < 0.02 && naKoncu > 50, `${min} … ${max}, na końcach ${naKoncu}`);
  assert.ok(Math.abs(kMax - Math.PI / 2) < 0.02);
});

test('panele patrzą w Słońce przy każdym obrocie działki, nocą leżą', () => {
  for (const o of OBROTY) for (const [az, wys] of [[0.4, 60], [2.2, 35], [4.5, 20], [5.5, 80]]) {
    const w = wys * Math.PI / 180, k = { x: Math.cos(az) * Math.cos(w), y: Math.sin(az) * Math.cos(w), z: Math.sin(w) }, s = [k.x, k.y, k.z]; ustawSlonceRuchuTn(k);
    const [panel, rzad] = scena([['panel', [11, 5, 6]], ['rzad', [1, 0, 3]]], { obrot: o });
    assert.ok(ilocz(naMiasto(panel.n, o), s) > 0.9999, `panel na maszcie, obrót ${o}`);
    const os = naMiasto([0, 1, 0], o), t = ilocz(s, os), cel = jedn(s.map((v, i) => v - t * os[i])), n = naMiasto(rzad.n, o);
    assert.ok(Math.abs(ilocz(n, os)) < 1e-6 && (cel[2] < 0.5 ? n[2] > 0.4999 && ilocz(n, cel) > 0 : ilocz(n, cel) > 0.9999), `rząd paneli, obrót ${o}, Słońce ${az} / ${wys}°`);
    ustawSlonceRuchuTn(k, 1); for (const q of scena([['panel', [11, 5, 6]], ['rzad', [1, 0, 3]]], { obrot: o })) assert.ok(q.n[2] > 0.999999, 'nocą płasko');
  }
});

test('mapa cienia: część bez cienia znika, pozostałe stoją tam, gdzie w obrazie', () => {
  ustawRuchTn(17); ustawSlonceRuchuTn({ x: 0.5, y: 0.2, z: 0.8 });
  const p = [['wirnik', [40, -5, 104]], ['winda', [1, 2, 3]], ['panel', [11, 5, 6]], ['kabiny', [34.6, 0, 39]], ['tor', [0, 4, 0]]], a = scena(p, { obrot: 1 }), b = cien(p, { obrot: 1 });
  const [w1, w2] = cien([['wirnik', [40, -5, 104]], ['wirnik', [-3, -5, 90]]]);
  assert.ok(odl(w1.p, w2.p) < 1e-5, 'łopaty zwijają się do punktu'); assert.deepEqual(b[3].p, [0, 0, 39]); assert.deepEqual(b[4].p, [0, 0, 0]);
  for (const i of [1, 2]) assert.ok(odl(a[i].p, b[i].p) < 1e-6);
});

test('stadion: dach z pola stanu, nie z zegara, a w druku otwarty', () => {
  const p = [['luska', [0, 5, 26]], ['wrota', [3, 0, 0]]], zamkniety = [200 * Math.sin(-7 * Math.PI / 180), 5, -174 + 200 * Math.cos(-7 * Math.PI / 180)];
  for (const t of CHWILE) {
    ustawRuchTn(t);
    const o = scena(p, { z: 1 }), k = scena(p, { z: 0 }), pol = scena(p, { z: 0.5 }), d = druk(p, { z: 0, tempo: 5, czas: 3 });
    assert.deepEqual(o.map((q) => q.p), [[0, 5, 26], [3, 0, 0]]); assert.ok(odl(k[0].p, zamkniety) < 1e-3 && odl(k[1].p, [15, 0, 0]) < 1e-5);
    assert.ok(Math.abs(pol[1].p[0] - 9) < 1e-5); assert.ok(odl(d[0].p, [0, 5, 26]) < 1e-5 && odl(d[1].p, [3, 0, 0]) < 1e-5);
  }
});

test('maska wydarzeń: część widać tylko przy swoich numerach', () => {
  for (const [nazwa, k] of [['obraz', scena], ['cień', cien]]) for (let s = 0; s < 8; s++) for (const frekwencja of [0, 200, 255]) {
    const [q] = k([['murawa', [30, 20, 10]]], { pole: s + 8 * frekwencja });
    assert.deepEqual(q.p, [1, 3, 7].includes(s) ? [30, 20, 10] : [1, 2, 3], `${nazwa}, wydarzenie ${s}`);
  }
});

test('wesołe miasteczko: kabiny jadą z obręczą i wiszą pionowo, wagony trzymają się toru', () => {
  for (const t of CHWILE) for (const i of [0, 5, 13, 27]) {
    ustawRuchTn(t); const a = kolo(i, 28), q = [34.6 * Math.cos(a), 0, 39 + 34.6 * Math.sin(a)], w = [q[0] + 1.2, 0.6, q[2] - 1.4];
    const [zawieszenie, obrecz, dol] = scena([['kabiny', q], ['obrecz', q], ['kabiny', w, [1, 0, 0]]]);
    assert.ok(odl(zawieszenie.p, obrecz.p) < 0.01, `kabina ${i} odjechała od obręczy w ${t} s`);
    assert.ok(odl(rozn(dol.p, zawieszenie.p), [1.2, 0.6, -1.4]) < 1e-3 && dol.n[0] === 1, 'kabina się przechyla');
  }
  for (const t of CHWILE) { ustawRuchTn(t); for (const q of scena([-20, -12, -4, 4, 12, 20].map((y) => ['tor', [0, y, 0]]))) assert.ok(Math.abs(Math.hypot(q.p[0], q.p[1]) - RT) < 0.1 && Math.abs(q.p[2] - 12) < 1e-3 && q.n[2] > 0.9999); }
});

test('materiał bez rekordu gięcia: ruch z zegara działa, dach stadionu zostaje otwarty', () => {
  const prosta = karta({ giecie: false }); ustawRuchTn(77);
  const p = [['wirnik', [40, -5, 104]], ['wrota', [3, 0, 0]]], a = prosta(p, { z: 0 }), b = scena(p, { z: 1 });
  a.forEach((q, i) => assert.ok(odl(q.p, b[i].p) < 1e-6));
});

test('model z nieznanym ruchem albo ponad tablicę stoi, a konsola mówi dlaczego', (t) => {
  const zglos = t.mock.method(console, 'error', () => {}), q = { srodek: [0, 0, 0], os: [0, 0, 1], okres: 1, zakres: 0, postoj: 0, rodzic: 0, cien: false };
  assert.equal(zarejestrujRuchyTn({ nazwa: 'obcy', ruch: [{ ...q, typ: 'taniec' }] }), null);
  assert.equal(zarejestrujRuchyTn({ nazwa: 'wielki', ruch: Array.from({ length: RUCH_TN.maks }, () => ({ ...q, typ: 'obrot' })) }), null);
  assert.equal(zglos.mock.callCount(), 2); assert.equal(zarejestrujRuchyTn({ nazwa: 'stojacy' }), null); assert.equal(zarejestrujRuchyTn({ nazwa: 'proba', ruch: [q] }), od);
});
