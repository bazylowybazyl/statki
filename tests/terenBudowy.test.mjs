// Miasto na prawdziwym terenie planety: pole odległości od zabudowy, skarpa i odmowa budowy na wodzie albo zboczu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { przygotujPole, probka } from '../src/game/planeta21/pole.js';
import { utworzMiasto, wykonaj, strefaMiasta } from '../src/game/cityBuilder/miastoBudowy.js';
import { KRAG_CYTADELI, PoleZabudowy, SKARPA, TerenPlanety, brylyZabudowy, mostyNadWoda, wyrownanie } from '../src/game/cityBuilder/terenBudowy.js';
import { drogiPodPromieniem, problemyPoziomow, rodzajeKrawedzi, zW } from '../src/game/cityBuilder/poziomyDrog.js';
import { obrazSkladowej, skladowePoziomow } from '../src/game/cityBuilder/obrazPoziomow.js';
import { krawedzTunelu } from '../src/game/cityBuilder/tunelePlanety.js';
import { polozNaTerenie, przelozNaTerenie } from '../src/game/cityBuilder/naTerenie.js';
import { WysokoscMiasta, udzialTerenu } from '../src/game/cityBuilder/wysokoscMiasta.js';
import { polSzerokosci } from '../src/game/cityBuilder/katalogBudowy.js';
import { R as RODZ } from '../src/game/cityPlan/grunt/przekroje.js';

const R = 5675000;
function pole(h) {
  const width = 256, height = 128, n = width * height;
  return przygotujPole({ width, height, data: new Uint8Array(4 * n), heightM: Int16Array.from({ length: n }, (_, i) => h(i % width, Math.floor(i / width))),
    temp: new Uint8Array(n).fill(128), moist: new Uint8Array(n).fill(150) }, R, 21);
}
/** Teren ze wzoru zamiast planety: te same metody, które pyta logika miasta. */
const zWzoru = f => {
  const t = Object.assign(Object.create(TerenPlanety.prototype), { punkt(x, y) { const q = f(x, y); this.w.z = (q.z ?? 0) * udzialTerenu(Math.hypot(x, y)); this.w.woda = q.woda ?? 1e4; return this.w; } });
  t.przygotuj();
  return t;
};
const wylot = (m, nazwa) => m.stan.wezly.find(w => w.wylot === nazwa);

test('metry miasta trafiają w ten sam grunt planety co lot i korzenie roślin', () => {
  const p = pole(() => 400), miejsce = { lon: 0.7, lat: 0.3 }, s = probka(p, miejsce.lon, miejsce.lat);
  const t = new TerenPlanety(p, { ...miejsce, wysokosc: s.h });
  assert.ok(Math.abs(t.punkt(0, 0).z) < 1e-6);
  for (const [x, y] of [[900, 0], [0, -1300], [-2200, 1700]]) {
    const q = probka(p, miejsce.lon + x / (R * Math.cos(miejsce.lat)), miejsce.lat + y / R);
    assert.ok(Math.abs(t.punkt(x, y).z - (q.h - s.h)) < 2.5, `${x}, ${y}`);
  }
});

test('odległość od drogi jest dokładna, a cofnięcie przywraca dawne pole', () => {
  const m = utworzMiasto(), f = new PoleZabudowy({ N: 512 });
  f.ustaw(brylyZabudowy(m.stan));
  const przed = f.d.slice(), E = wylot(m, 'E');
  assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[E.x, E.y], [E.x + 600, E.y]] }).ok);
  const zmiana = f.ustaw(brylyZabudowy(m.stan));
  assert.ok(zmiana);
  // Ulica ma 26 m: 13 m od osi jest brzeg chodnika.
  for (const od of [13, 25, 60]) assert.ok(Math.abs(f.w(E.x + 400, E.y + od) - (od - 13)) < 0.35, `${od} m od osi`);
  assert.ok(f.w(E.x + 400, E.y) < 0);
  assert.equal(f.ustaw(brylyZabudowy(m.stan)), null, 'bez zmian nic się nie liczy');
  assert.ok(wykonaj(m, { typ: 'cofnij' }).ok);
  f.ustaw(brylyZabudowy(m.stan));
  assert.deepEqual(f.d, przed);
  const c = m.stan.cytadela;
  assert.ok(Math.abs(f.w(c.x + 300, c.y + 300) - (Math.hypot(300, 300) - KRAG_CYTADELI)) < 0.6);
});

test('pod zabudową grunt jest równy, a skarpa wraca do natury tym dalej, im wyżej sięga', () => {
  for (const dz of [-30, -4, 0, 8, 30]) assert.equal(wyrownanie(0, dz), 1);
  const koniec = dz => { let d = 0; while (wyrownanie(d, dz) > 0) d++; return d; };
  assert.ok(koniec(30) > koniec(10) && koniec(10) >= koniec(2));
  // Najstromszy odcinek skarpy zostaje do przejścia: wysokość na metr drogi poniżej 1.
  let stromo = 0;
  for (let d = 0; d < 200; d++) stromo = Math.max(stromo, 30 * (wyrownanie(d, 30) - wyrownanie(d + 1, 30)));
  assert.ok(stromo < 0.75, stromo);
  assert.equal(wyrownanie(30, 12, 40), 1, 'z daleka wyrównanie sięga dalej niż oczko siatki');
});

const droga = (m, a, b, klasa = 'ulica') => wykonaj(m, { typ: 'droga', ksztalt: 'prosta', klasa, punkty: [a, b] });

test('droga idzie za łagodnym stokiem, a za stroma odmawia i niczego nie zostawia', () => {
  const stok = n => zWzoru(x => ({ z: Math.max(0, x - 430) * n })), m = utworzMiasto({ teren: stok(0.1) }), E = wylot(m, 'E');
  assert.ok(droga(m, [E.x, E.y], [E.x + 900, E.y]).ok);
  const f = new PoleZabudowy(), teren = m.teren;
  f.ustaw(brylyZabudowy(m.stan, [], teren), teren);
  // Grunt po robotach leży na wysokości jezdni, a w poprzek drogi jest równy.
  for (const x of [600, 800, 1000]) {
    assert.ok(Math.abs(f.wysokosc(x, E.y) - (x - 430) * 0.1) < 0.3, `${x}: ${f.wysokosc(x, E.y)}`);
    assert.ok(Math.abs(f.wysokoscPo(teren, x, E.y + 10) - f.wysokosc(x, E.y)) < 0.02);
  }
  const s = utworzMiasto({ teren: stok(0.3) }), ile = s.stan.krawedzie.length, w = droga(s, [E.x, E.y], [E.x + 900, E.y]);
  assert.equal(w.ok, false);
  assert.match(w.blad, /za stromo: \d+%, najwięcej 15%/);
  assert.equal(s.stan.krawedzie.length, ile);
});

test('w poprzek zbocza droga jest równa, a grunt planety nigdzie nie wystaje nad nią', () => {
  const teren = zWzoru((x, y) => ({ z: 0.16 * y * Math.min(1, Math.max(0, (Math.hypot(x, y) - 205) / 300)) + 3 * Math.sin(x / 23) * Math.sin(y / 31) }));
  const m = utworzMiasto({ teren }), E = wylot(m, 'E');
  assert.ok(droga(m, [E.x, E.y], [E.x + 700, E.y]).ok);
  const f = new PoleZabudowy();
  f.ustaw(brylyZabudowy(m.stan, [], teren), teren);
  for (let x = E.x + 120; x < E.x + 690; x += 7) for (const y of [-13, -5, 5, 13]) {
    assert.ok(Math.abs(f.wysokosc(x, E.y + y) - f.wysokosc(x, E.y)) < 0.35, `${x}, ${y}`);
    assert.ok(Math.abs(f.wysokoscPo(teren, x, E.y + y) - f.wysokosc(x, E.y + y)) < 1e-6);
  }
});

// Rzeka 200 m w poprzek drogi na wschód, lustro 6 m pod poziomem miasta.
const rzeka = () => zWzoru(x => { const woda = Math.abs(x - 700) - 100; return { woda, z: woda < 0 ? -6 : Math.min(0, -6 + woda * 0.08) }; });

test('droga przez rzekę sama staje się mostem od brzegu do brzegu', () => {
  const teren = rzeka(), m = utworzMiasto({ teren }), E = wylot(m, 'E'), H = teren.baza;
  assert.ok(droga(m, [E.x, E.y], [E.x + 800, E.y]).ok);
  const W = m.stan.wezly, R = rodzajeKrawedzi(m.stan), most = m.stan.krawedzie.filter((k, i) => R[i] === 1);
  assert.ok(most.length >= 5);
  for (const k of m.stan.krawedzie) if (!most.includes(k)) assert.equal(teren.woda(W[k.a].x, W[k.a].y, W[k.b].x, W[k.b].y, polSzerokosci(k.klasa)), false);
  // Nad wodą jezdnia jest wysoko, przy brzegu schodzi do drogi, a nachylenie nie przekracza dozwolonego.
  const srodek = W.filter(w => Math.abs(w.x - 700) < 30 && zW(w));
  assert.ok(srodek.length && srodek.every(w => H(w.x, w.y) + zW(w) > -6 + 5));
  assert.deepEqual(problemyPoziomow(m.stan, H), []);
  assert.ok(wykonaj(m, { typ: 'cofnij' }).ok);
  assert.equal(m.stan.wezly.some(w => zW(w)), false);
  const w = droga(m, [E.x, E.y], [700, E.y]);
  assert.equal(w.ok, false);
  assert.match(w.blad, /drugi brzeg/);
  assert.deepEqual(mostyNadWoda(teren, [[200, 0], [400, 0]], [0, 0], 'ulica'), { pts: [[200, 0], [400, 0]], zs: [0, 0] });
});

test('filary mostu sięgają dna, jezdnia łączy się z drogą, a rośliny znikają spod przęseł bez ruszania brzegu', () => {
  const teren = rzeka(), m = utworzMiasto({ teren }), E = wylot(m, 'E');
  assert.ok(droga(m, [E.x, E.y], [E.x + 800, E.y]).ok);
  const sk = skladowePoziomow(m.stan);
  assert.equal(sk.length, 1);
  const o = obrazSkladowej(m.stan, sk[0], { teren });
  assert.ok(o.liczby.filary >= 4);
  let dol = Infinity, gora = -Infinity;
  for (const k of o.kawalki) for (let i = 0; i < k.pozycje.length; i += 3) { dol = Math.min(dol, k.pozycje[i + 2]); gora = Math.max(gora, k.pozycje[i + 2]); }
  assert.ok(dol < -12 && gora < 6, `${dol} … ${gora}`);
  const f = new PoleZabudowy();
  f.ustaw(brylyZabudowy(m.stan, [], teren), teren);
  assert.ok(f.czytaj(f.r, 700, E.y) < 0 && f.w(700, E.y) > 50, 'most nie wyrównuje wody');
});

test('płaski kawałek kładzie się na terenie bez szpar, a każdy trójkąt mieści się w jednym trójkącie oczka', () => {
  const T = Float32Array, w = (x, y) => 0.1 * x + 4 * Math.sin(y / 40);
  const k = { ox: 1000, oy: 0, pozycje: T.from([0, 0, 0, 300, 0, 0, 300, 120, 0, 0, 120, 0]), normalne: T.from([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), pow: new T(16).fill(RODZ.plyta), noc: new T(16), indeksy: Uint16Array.from([0, 1, 2, 0, 2, 3]) };
  const g = polozNaTerenie(k, w), P = g.pozycje, krawedzie = new Map();
  let pole = 0;
  for (let t = 0; t < g.indeksy.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(q => g.indeksy[t + q]);
    pole += ((P[3 * b] - P[3 * a]) * (P[3 * c + 1] - P[3 * a + 1]) - (P[3 * b + 1] - P[3 * a + 1]) * (P[3 * c] - P[3 * a])) / 2;
    // linie kratki (węzły 8k + 4) i przekątne: całkowite U, V i U − V
    const uv = [a, b, c].map(q => [(P[3 * q] + 1000 - 4) / 8, (P[3 * q + 1] - 4) / 8]);
    for (const f of [q => q[0], q => q[1], q => q[0] - q[1]]) { const l = uv.map(f); assert.ok(Math.max(...l) <= Math.floor(Math.min(...l) + 1e-3) + 1.001, 'trójkąt przechodzi przez załamanie ziemi'); }
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const kl = Math.min(p, q) + ',' + Math.max(p, q);
      krawedzie.set(kl, (krawedzie.get(kl) || 0) + 1);
    }
  }
  assert.ok(Math.abs(pole - 36000) < 1, 'zwrot i pole trójkątów bez zmian');
  // Krawędź z jednym trójkątem leży tylko na obrysie.
  for (const [kl, n] of krawedzie) if (n === 1) { const [p, q] = kl.split(',').map(Number), naObrysie = i => P[3 * i] === 0 || P[3 * i] === 300 || P[3 * i + 1] === 0 || P[3 * i + 1] === 120; assert.ok(naObrysie(p) && naObrysie(q)); }
  for (let i = 0; i < P.length; i += 3) assert.ok(Math.abs(P[i + 2] - w(P[i] + 1000, P[i + 1])) < 1e-3);
});

test('komórki stref omijają wodę', () => {
  const woda = (x, y) => y > 90 && x > 300 && x < 420, teren = zWzoru((x, y) => ({ woda: woda(x, y) ? -5 : 500 }));
  const bez = utworzMiasto(), z = utworzMiasto({ teren });
  const droga = m => { const E = wylot(m, 'E'); return wykonaj(m, { typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[E.x, E.y], [E.x + 520, E.y]] }); };
  assert.ok(droga(bez).ok && droga(z).ok);
  const srodki = m => m.komorki.strony.flatMap(S => S.geo.kol.flatMap(k => k.sr.filter(Boolean)));
  assert.ok(srodki(bez).some(([x, y]) => woda(x, y)));
  assert.ok(srodki(z).length > 0 && !srodki(z).some(([x, y]) => woda(x, y)));
});

test('wzgórze na trasie: w gruncie za stromo, z poziomem pod ziemią tunel z końcami na powierzchni', () => {
  const teren = zWzoru(x => ({ z: 45 * Math.exp(-(((x - 700) / 110) ** 2)) })), m = utworzMiasto({ teren }), E = wylot(m, 'E');
  assert.match(droga(m, [E.x, E.y], [E.x + 1000, E.y]).blad, /za stromo/);
  const t = wykonaj(m, { typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', poziomy: [0, -1], punkty: [[E.x, E.y], [E.x + 1000, E.y]] });
  assert.ok(t.ok, t.blad);
  const W = m.stan.wezly, wGlebi = m.stan.krawedzie.filter(k => krawedzTunelu(W, k));
  assert.ok(wGlebi.length > 5);
  const koniec = W.find(w => Math.abs(w.x - E.x - 1000) < 1);
  assert.ok(koniec && !zW(koniec), 'droga wychodzi na powierzchnię');
  const f = new PoleZabudowy();
  f.ustaw(brylyZabudowy(m.stan, [], teren), teren);
  assert.ok(Math.abs(f.wysokoscPo(teren, 700, E.y) - 45) < 0.5, 'wzgórze nad tunelem zostaje');
});

test('strefa wylana przy drodze wchodzi do pola razem z budynkami', () => {
  const m = utworzMiasto(), E = wylot(m, 'E'), f = new PoleZabudowy({ N: 512 });
  assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[E.x, E.y], [E.x + 520, E.y]] }).ok);
  assert.ok(wykonaj(m, { typ: 'wylej', x: E.x + 300, y: E.y + 40, strefa: 'mieszkaniowa' }).ok);
  const strefy = m.stan.strefy.map(s => strefaMiasta(m, s.klucz).strefa);
  f.ustaw(brylyZabudowy(m.stan, strefy));
  for (const b of m.stan.budynki) assert.ok(f.w(b.x, b.y) < 1, `${b.klocek} stoi na równym`);
});

test('kursor na zboczu wskazuje drogę pod sobą, a nie tę, którą promień mija na wysokości lądowiska', () => {
  const teren = zWzoru(x => ({ z: Math.max(0, x - 430) * 0.08 })), m = utworzMiasto({ teren }), E = wylot(m, 'E');
  assert.ok(droga(m, [E.x, E.y], [E.x + 900, E.y]).ok);
  const x = E.x + 800, y = E.y, z = teren.baza(x, y), el = 25 * Math.PI / 180;
  assert.ok(z > 30);
  // Kamera patrzy z południa pod kątem 25°: na wysokości lądowiska promień jest już 70 m za drogą.
  const D = [0, Math.cos(el), -Math.sin(el)], O = [x, y - D[1] * 600, z - D[2] * 600];
  assert.equal(drogiPodPromieniem(m.stan, O, D).length, 0);
  const [q] = drogiPodPromieniem(m.stan, O, D, { grunt: teren.baza });
  assert.ok(q && Math.abs(q.x - x) < 1 && Math.abs(q.y - y) < 1 && q.z === 0, JSON.stringify(q));
});

test('jezdnia nie ma garbu przy węzłach, a most styka się z drogą bez progu', () => {
  // Stok z rzeką w poprzek trasy: droga opada, przechodzi mostem na drugi brzeg i idzie dalej pod górę.
  const teren = zWzoru(x => ({ z: Math.abs(x - 900) * 0.05 - 20, woda: Math.abs(x - 900) - 60 })), m = utworzMiasto({ teren }), E = wylot(m, 'E');
  assert.ok(droga(m, [E.x, E.y], [E.x + 1300, E.y]).ok);
  const f = new PoleZabudowy(), W = m.stan.wezly, R0 = rodzajeKrawedzi(m.stan), wys = (x, y) => f.wysokosc(x, y);
  f.ustaw(brylyZabudowy(m.stan, [], teren), teren);
  m.stan.krawedzie.forEach((k, i) => {
    if (R0[i] || Math.min(W[k.a].x, W[k.b].x) < 440) return;
    const L = Math.abs(W[k.b].x - W[k.a].x), x0 = Math.min(W[k.a].x, W[k.b].x);
    // Przy samym przyczółku jezdnia celowo łagodnie przechodzi w most.
    for (let s = 0; s < L; s += 3) if (Math.abs(x0 + s - 900) > 130) assert.ok(Math.abs(wys(x0 + s, E.y) - teren.baza(x0 + s, E.y)) < 0.1, `garb w ${x0 + s}`);
  });
  const [sk] = skladowePoziomow(m.stan), o = obrazSkladowej(m.stan, sk, { teren, wysokosc: wys });
  const naziemne = new Set(m.stan.krawedzie.filter((_, i) => !R0[i]).flatMap(k => [k.a, k.b]));
  const styki = [...new Set(sk.krawedzie.flatMap(i => [m.stan.krawedzie[i].a, m.stan.krawedzie[i].b]))].filter(i => naziemne.has(i)).map(i => W[i]);
  assert.equal(styki.length, 2);
  for (const w of styki) {
    let ile = 0;
    for (const k of o.kawalki) for (let i = 0; i < k.pozycje.length / 3; i++) {
      const x = k.pozycje[3 * i] + k.ox, y = k.pozycje[3 * i + 1] + k.oy;
      if (Math.abs(x - w.x) > 0.05 || k.pow[4 * i] !== RODZ.jezdnia || k.normalne[3 * i + 2] < 0.7) continue;
      ile++;
      assert.ok(Math.abs(k.pozycje[3 * i + 2] - wys(x, y)) < 0.03, `próg ${(k.pozycje[3 * i + 2] - wys(x, y)).toFixed(3)} m`);
    }
    assert.ok(ile > 1);
  }
});

test('partie budynków biorą wysokość gruntu, nie wysokość modelu o tej samej nazwie', () => {
  // W `utworzBudynki` funkcja `wysokosc(b)` przesłaniała parametr `wysokosc(x, y)` i całe miasto stało na poziomie lądowiska.
  const kod = readFileSync(new URL('../dema/budowa-miasta/budynki3D.js', import.meta.url), 'utf8');
  assert.match(kod, /wysokosc: wysokoscGruntu = null/);
  // rekord budynku, ten sam rekord w ciągu budowy, wnętrza w druku i cokół: jedna podłoga (`podlogaBudynku.js`), też nad gruntem, a nie nad modelem
  assert.match(kod, /podnies \? podlogaBudynku\(b, wysokoscGruntu\) : 0/);
  assert.equal(kod.match(/\.podnies \|\| 0\) \+ podloga\(b\)/g)?.length, 4);
  assert.doesNotMatch(kod, /wysokoscGruntu\(b\.x/);
  assert.doesNotMatch(kod, /\bwysokosc\(b\.x/);
});

test('przestawienie w ramce daje to samo co położenie od nowa', () => {
  const T = Float32Array, stary = (x, y) => 0.05 * x, nowy = (x, y) => 0.05 * x + 2 * Math.max(0, 1 - Math.hypot(x - 1150, y - 60) / 40);
  const k = { ox: 1000, oy: 0, pozycje: T.from([0, 0, 0, 300, 0, 0, 300, 120, 0, 0, 120, 0]), normalne: T.from([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), pow: new T(16).fill(RODZ.farba), noc: new T(16), indeksy: Uint16Array.from([0, 1, 2, 0, 2, 3]) };
  const a = polozNaTerenie(k, stary), b = polozNaTerenie(k, nowy);
  assert.ok(przelozNaTerenie(a, nowy, { x0: 1105, y0: 15, x1: 1195, y1: 105 }) < a.pozycje.length / 3);
  assert.deepEqual(a.pozycje, b.pozycje);
  assert.deepEqual(a.normalne, b.normalne);
});

test('kafle wysokości liczone na zapas są te same i mieszczą się w budżecie kroku', () => {
  const f = (x, y) => Math.sin(x / 90) * 6 + y * 0.01, A = new WysokoscMiasta(f), B = new WysokoscMiasta(f);
  let t = 0, kroki = 0;
  // Zegar, który przeskakuje cały budżet w jednym wierszu: krok i tak robi postęp.
  while (!A.dogrzej(100, 100, 1, 1, () => (t += 2))) assert.ok(++kroki < 1000);
  assert.ok(kroki >= 9 * 32);
  assert.equal(A.surowe.size, 9);
  for (const [x, y] of [[0, 0], [300, 450], [120, 77]]) assert.equal(A.h(x, y), B.h(x, y));
});
