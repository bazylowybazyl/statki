import test from 'node:test';
import assert from 'node:assert/strict';
import { KratkaOtworow, bezTuneli, brylyTunelu, TUNEL, obrazTunelu, odlOtworow, otworyTunelu, podpisGruntu, problemyTunelu, przekrojTunelu, tuneleStanu, tunelPrzezWzgorze, wymiaryTunelu } from '../src/game/cityBuilder/tunelePlanety.js';

const wzgorze = (h = 40, woda = () => 1e3) => ({ punkt: (x, y) => ({ z: h * Math.exp(-(x * x) / (2 * 90 * 90)) + 0.01 * y, woda: woda(x, y) }) });
const droga = (z = 0, p = [[-320, 0, z], [320, 0, z]]) => ({ p, pol: 13, we: 7.5 });

test('droga przez wzgórze: grunt, wykop, tunel, wykop, grunt i dwa portale patrzące do środka', () => {
  const t = wzgorze(), q = przekrojTunelu(droga(), t);
  assert.deepEqual(q.odcinki.map(o => o.rodzaj), ['grunt', 'wykop', 'tunel', 'wykop', 'grunt']);
  assert.equal(q.portale.length, 2);
  for (const { i, wGlab } of q.portale) {
    const s = q.probki[i];
    assert.ok(Math.abs(s.nad - TUNEL.skrajnia - TUNEL.strop) < 0.1, `portal ma ${s.nad} m gruntu nad jezdnią`);
    assert.ok(Math.sign(s.x) === -wGlab * Math.sign(s.ux), 'portal patrzy w głąb');
  }
  for (let i = 1; i < q.odcinki.length; i++) assert.equal(q.odcinki[i].od, q.odcinki[i - 1].do);
  assert.deepEqual(problemyTunelu(q, t), []);
});

test('zjazd pod miasto na płaskim: jeden portal, tunel ciągnie się do końca drogi', () => {
  const t = { punkt: () => ({ z: 0, woda: 1e3 }) }, q = przekrojTunelu(droga(0, [[0, 0, 0], [150, 0, -12], [260, 0, -12]]), t);
  assert.deepEqual(q.odcinki.map(o => o.rodzaj), ['grunt', 'wykop', 'tunel']);
  assert.equal(q.portale.length, 1);
  const poziom1 = przekrojTunelu(droga(0, [[0, 0, 0], [80, 0, -6], [200, 0, -6], [280, 0, 0]]), t);
  assert.deepEqual(poziom1.odcinki.map(o => o.rodzaj), ['grunt', 'wykop', 'tunel', 'wykop', 'grunt'], 'poziom −1 na równym mieści tunel');
  assert.ok(Math.abs(q.probki[q.portale[0].i].z + TUNEL.skrajnia + TUNEL.strop) < 0.1);
});

test('zagłębienie nad płytkim tunelem zostaje przysypane, głębokie zostaje otwarte', () => {
  const pod = dol => ({ punkt: x => ({ z: -dol * Math.exp(-(x * x) / 300), woda: 1e3 }) }), os = { ...droga(0, [[-200, 0, 0], [-90, 0, -6], [90, 0, -6], [200, 0, 0]]), klucz: 'p' };
  const t = pod(2.2), q = przekrojTunelu(os, t);
  assert.equal(q.portale.length, 2);
  assert.equal(q.przysyp.length, 1);
  // Grunt po robotach z tych brył zakrywa strop bez dalszego przysypywania.
  const nasyp = brylyTunelu(os, q).filter(b => b.odl(0, 0) < 0), po = { punkt: (x, y) => ({ z: nasyp.some(b => b.odl(x, y) < 1) ? nasyp[0].wys(x, y) : t.punkt(x, y).z, woda: 1e3 }) };
  assert.equal(nasyp.length, 1);
  const r = przekrojTunelu(os, po);
  assert.equal(r.portale.length, 2);
  assert.equal(r.przysyp.length, 0);
  assert.equal(przekrojTunelu(os, pod(5)).portale.length, 4);
});

test('niski garb zostaje wykopem, a za wysoki mur i woda są przeszkodą', () => {
  const niski = przekrojTunelu(droga(), wzgorze(5));
  assert.ok(!niski.odcinki.some(o => o.rodzaj === 'tunel'));
  const rzeka = wzgorze(40, x => Math.abs(x) - 30), plytko = przekrojTunelu(droga(30), rzeka);
  assert.ok(problemyTunelu(plytko, rzeka).some(q => /pod wodą/.test(q.opis)));
  assert.deepEqual(problemyTunelu(przekrojTunelu(droga(0), rzeka), rzeka), [], 'głęboko pod rzeką wolno');
  const brzeg = wzgorze(40, x => x + 160);
  assert.ok(problemyTunelu(przekrojTunelu(droga(), brzeg), brzeg).some(q => /blisko wody/.test(q.opis)));
  // Stok w poprzek drogi: z jednej strony strop się nie mieści, z drugiej mur jest za wysoki.
  const bok = { punkt: (x, y) => ({ z: 12 + y * 0.8, woda: 1e3 }) };
  assert.match(problemyTunelu(przekrojTunelu(droga(), bok), bok)[0].opis, /wykop ma/);
});

test('przed wykopem grunt wyrównuje się do jezdni, a nad tunelem zostaje naturalny', () => {
  const os = { ...droga(), klucz: 'a' }, q = przekrojTunelu(os, wzgorze()), bryly = brylyTunelu(os, q);
  assert.equal(bryly.length, 2);
  assert.ok(bryly.every(b => b.klucz && !b.most && Math.abs(b.wys(-300, 4)) < 1e-9));
  assert.ok(bryly.some(b => b.odl(-300, 0) < -12) && bryly.every(b => b.odl(0, 0) > 50));
  assert.notEqual(bryly[0].klucz, bryly[1].klucz);
  for (const { os: [x, y, dx, dy], odl } of bryly) assert.ok(Math.abs(odl(x + dx / 2, y + dy / 2) + 13) < 1e-9 && dx * dx + dy * dy > 1);
});

test('otwór obejmuje wykop do lica portalu i nie rusza gruntu nad tunelem', () => {
  const q = przekrojTunelu(droga(), wzgorze()), otwory = otworyTunelu(q), portal = q.probki[q.portale[0].i];
  assert.ok(odlOtworow(otwory, portal.x - 1, 0) < 0);
  assert.ok(odlOtworow(otwory, portal.x + 1, 0) > 0.9);
  assert.ok(odlOtworow(otwory, 0, 0) > 20);
  // Dojazd bez murów: otwór tylko pod nawierzchnią, bo trawa kilka centymetrów nad jezdnią wystawałaby przez nią.
  const [dojazd] = q.odcinki, s = q.probki[dojazd.do].x - 2;
  assert.equal(dojazd.rodzaj, 'grunt');
  assert.ok(odlOtworow(otwory, s, 12) < 0 && odlOtworow(otwory, s, 12.9) > 0);
  assert.ok(Math.abs(odlOtworow(otwory, portal.x - 4, 20) - (20 - 13.3)) < 1e-6);
});

test('kratka karty zgadza się ze wzorem, także na skos i na granicy oczek', () => {
  const os = droga(0, [[-300, -210, 0], [10, 20, 0], [300, 60, 0]]), otwory = otworyTunelu(przekrojTunelu(os, wzgorze()));
  const k = new KratkaOtworow().ustaw(otwory);
  assert.ok(k.ile > 2 && k.ile < 40 && !k.brakuje, `kafelki: ${k.ile}`);
  let blad = 0;
  for (const { ax, ay, bx, by, r } of otwory) for (let i = 0; i <= 300; i++) {
    // Brzeg otworu wzdłuż ściany: tu grunt jest cięty, więc tu liczy się dokładność.
    const L = Math.hypot(bx - ax, by - ay); if (L < 30) continue;
    const t = 0.05 + 0.9 * i / 300, x = ax + (bx - ax) * t - (by - ay) / L * r, y = ay + (by - ay) * t + (bx - ax) / L * r;
    blad = Math.max(blad, Math.abs(k.w(x, y) - odlOtworow(otwory, x, y)));
  }
  assert.ok(blad < 0.12, `błąd na brzegu ${blad} m`);
  // Tunel pod ziemią ma własny kanał i nie otwiera gruntu.
  const zTunelem = new KratkaOtworow().ustaw(otwory, otworyTunelu(przekrojTunelu(os, wzgorze()), 'tunel'));
  assert.ok(zTunelem.w(10, 20) > 0 && zTunelem.pod.some(v => v < -10) && zTunelem.ile > k.ile);
  assert.equal(k.w(4000, 4000), k.daleko);
  assert.equal(new KratkaOtworow().ustaw([]).w(0, 0), 60);
});

test('mury sięgają gruntu, wnętrze trzyma się w skrajni, a normalne ścian patrzą na jezdnię', () => {
  const t = wzgorze(), q = przekrojTunelu(droga(), t), { mury, wnetrze } = obrazTunelu(q, t);
  assert.ok(mury.every(k => ['estakady', 'grunt'].includes(k.warstwa) && !k.pozycje.some(Number.isNaN)));
  let najwyzej = 0;
  for (const k of mury) for (let i = 0; i < k.pozycje.length; i += 3) {
    const x = k.pozycje[i] + k.ox, y = k.pozycje[i + 1] + k.oy, nad = k.pozycje[i + 2] - t.punkt(x, y).z;
    assert.ok(nad < 2.4, `mur ${nad} m nad gruntem`);
    najwyzej = Math.max(najwyzej, k.pozycje[i + 2]);
  }
  assert.ok(najwyzej > TUNEL.skrajnia + TUNEL.strop);
  const { pozycje: P, normalne: N, indeksy: I, tun } = wnetrze;
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map(j => P.subarray(3 * j, 3 * j + 3)), u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = N.subarray(3 * I[i], 3 * I[i] + 3);
    assert.ok(n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0, 'trójkąt przodem do środka tunelu');
    if (tun[4 * I[i] + 2] === 1) assert.ok(m[1] * a[1] < 0, 'ściana patrzy na oś');
  }
});

test('styk ze zwykłą drogą: w węźle jezdnia leży na wysokości drogi, dalej na własnej prostej', () => {
  // Za węzłem wysokość drogi idzie za terenem i nie może pociągnąć jezdni za sobą.
  const t = { ...wzgorze(), jezdnia: x => 0.06 + Math.max(0, 320 - Math.abs(x)) * 0.1 }, q = przekrojTunelu(droga(), t), z = new Map();
  let zakladka = 0;
  for (const k of obrazTunelu(q, t).mury) for (let i = 0; i < k.pozycje.length / 3; i++) if (k.pow[4 * i] === 2) {
    const x = k.pozycje[3 * i] + k.ox, v = k.pozycje[3 * i + 2];
    // Zakładka pod końcem drogi: tuż za węzłem i odrobinę niżej, żeby szew nie prześwitywał.
    if (Math.abs(x) > 320.01) { zakladka++; assert.ok(Math.abs(x) < 320.5 && v > 0.05 && v < 0.08); continue; }
    z.set(Math.round(x), Math.max(z.get(Math.round(x)) ?? -1, v));
  }
  assert.equal(zakladka, 4);
  assert.ok(Math.abs(z.get(-320) - 0.08) < 1e-6 && Math.abs(z.get(320) - 0.08) < 1e-6);
  for (const [x, v] of z) assert.ok(v > 0.02 - 1e-6 && v < 0.08 + 1e-6, `jezdnia ${v} m w x = ${x}`);
  const daleko = [...z].filter(([x]) => Math.abs(x) < 304);
  assert.ok(daleko.length > 10 && daleko.every(([, v]) => Math.abs(v - 0.02) < 1e-6));
});

test('droga dochodzi do tunelu pod kątem: pierwszy przekrój leży na cięciu drogi, a dalsze się nie mijają', () => {
  const t = { ...wzgorze(), baza: () => 0 }, pol = wymiaryTunelu('ulica').pol;
  for (const stopnie of [-60, -20, 5, 20, 60]) for (const naKoncu of [false, true]) {
    const a = stopnie * Math.PI / 180, x0 = naKoncu ? 320 : -320, zw = naKoncu ? 1 : -1;
    const wezly = [{ x: -320, y: 0 }, { x: 0, y: 0, z: -1 }, { x: 320, y: 0 }, { x: x0 + zw * 80 * Math.cos(a), y: zw * 80 * Math.sin(a) }];
    const krawedzie = [{ a: 0, b: 1, klasa: 'ulica' }, { a: 1, b: 2, klasa: 'ulica' }, { a: naKoncu ? 2 : 0, b: 3, klasa: 'ulica' }];
    const [o] = tuneleStanu({ wezly, krawedzie }, t), { probki } = przekrojTunelu(o, t), w = naKoncu ? probki.at(-1) : probki[0];
    // Kierunek przekroju równy kierunkowi drogi oznacza to samo cięcie.
    assert.ok(Math.abs(w.ux - Math.cos(a)) < 1e-6 && Math.abs(w.uy - Math.sin(a)) < 1e-6, `${stopnie}°`);
    assert.ok(Math.abs(probki[probki.length >> 1].uy) < 1e-9, 'w głębi przekrój jest prostopadły do osi');
    for (let i = 1; i < probki.length; i++) for (const s of [-pol - 0.6, pol + 0.6]) {
      const [p, q] = [probki[i - 1], probki[i]].map(r => r.x - r.uy * s);
      assert.ok(q > p, `przekroje się mijają przy ${stopnie}° (${p} → ${q})`);
    }
    // Droga dobudowana później zmienia klucz, więc obraz tunelu powstaje od nowa.
    assert.notEqual(o.klucz, tuneleStanu({ wezly, krawedzie: krawedzie.slice(0, 2) }, t)[0].klucz);
  }
});

test('podpis gruntu: droga dobudowana na styku i ziemia wyrównana przy murze zmieniają obraz, reszta miasta nie', () => {
  const t = { ...wzgorze(), jezdnia: () => 0 }, o = { ...droga(), kier: null }, podpis = podpisGruntu(o, t);
  assert.equal(podpisGruntu(o, { ...t }), podpis);
  // Sama zmiana spadku w poprzek na węźle, oś bez zmian: tak wyglądał jasny klin na styku.
  assert.notEqual(podpisGruntu(o, { ...t, jezdnia: (x, y) => (x < -300 ? y * 0.02 : 0) }), podpis);
  const obok = (x0, y0) => ({ ...t, punkt: (x, y) => { const q = t.punkt(x, y); return Math.abs(x - x0) < 30 && Math.abs(y - y0) < 30 ? { ...q, z: q.z + 1 } : q; } });
  assert.notEqual(podpisGruntu(o, obok(-200, 30)), podpis);
  assert.equal(podpisGruntu(o, obok(-200, 300)), podpis);
});

test('przejazd przez wzgórze: końce na gruncie, środek pod ziemią, odmowa bez wyjścia i na stromiźnie', () => {
  const zBaza = t => ({ ...t, baza: (x, y) => t.punkt(x, y).z }), opcje = { pol: 13, we: 7.5 }, t = zBaza(wzgorze());
  const q = tunelPrzezWzgorze(t, [[-320, 0], [0, 10], [320, 0]], opcje);
  assert.equal(q.zs[0], 0); assert.equal(q.zs.at(-1), 0);
  assert.ok(Math.min(...q.zs) < -35 && q.pts.length === q.zs.length);
  assert.equal(tunelPrzezWzgorze(zBaza(wzgorze(4)), [[-320, 0], [320, 0]], opcje), null, 'na garbie wystarczy zwykła droga');
  assert.match(tunelPrzezWzgorze(zBaza({ punkt: x => ({ z: x > 100 ? 60 : x < 0 ? 0 : x * 0.6, woda: 1e3 }) }), [[-60, 0], [300, 0]], opcje)?.blad ?? 'brak tunelu', /stromo|brak tunelu/);
  assert.match(tunelPrzezWzgorze(zBaza(wzgorze(40, x => x + 160)), [[-320, 0], [320, 0]], opcje).blad, /wody/);
});

test('tunele ze stanu miasta: jeden łańcuch bez dróg w gruncie, ten sam klucz w obie strony', () => {
  const t = { ...wzgorze(), baza: (x, y) => wzgorze().punkt(x, y).z }, q = tunelPrzezWzgorze(t, [[-320, 0], [320, 0]], wymiaryTunelu('ulica')), n = q.pts.length;
  const wezly = [...q.pts.map(([x, y], i) => ({ x, y, z: q.zs[i] })), { x: -500, y: 0 }];
  const krawedzie = [{ a: n, b: 0, klasa: 'ulica' }, ...q.pts.slice(1).map((_, i) => ({ a: i, b: i + 1, klasa: 'ulica' }))];
  const [tunel, ...reszta] = tuneleStanu({ wezly, krawedzie }, t), odwrotnie = tuneleStanu({ wezly, krawedzie: krawedzie.map(k => ({ ...k, a: k.b, b: k.a })).reverse() }, t);
  assert.equal(reszta.length, 0);
  assert.equal(tunel.klucz, odwrotnie[0].klucz);
  assert.equal(tunel.pol, 13);
  // Wysokości z powrotem w układzie lądowiska: droga idzie prosto przez wzgórze.
  assert.ok(tunel.p.every(p => Math.abs(p[2] - 0.05) < 0.2), 'jezdnia nie faluje ze wzgórzem');
  assert.deepEqual(przekrojTunelu(tunel, t).odcinki.filter(o => o.rodzaj === 'tunel').length, 1);
  const reszta2 = bezTuneli({ wezly, krawedzie, ziarno: 7 });
  assert.deepEqual(reszta2.krawedzie, [krawedzie[0]]);
  assert.equal(reszta2.wezly[0].brama, 'poziom');
  assert.equal(reszta2.wezly[n].brama, undefined);
  assert.equal(reszta2.ziarno, 7);
  assert.deepEqual(tuneleStanu({ wezly: [{ x: 0, y: 0 }, { x: 9, y: 0, z: 6 }], krawedzie: [{ a: 0, b: 1, klasa: 'ulica' }] }, t), []);
});
