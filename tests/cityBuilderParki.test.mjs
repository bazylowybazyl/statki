// Parki city buildera: układ z danych, ziemia na stoku, zgodność modeli z plikami. Czysty Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PARKI, CZESCI, MODELE_PARKOW, WPISY_PARKOW, brylyParku, nachylenieDzialki, problemParku, projektParku, ulozPark } from '../src/game/cityBuilder/parkiBudowy.js';
import { ODSTEP } from '../src/game/cityBuilder/budowleBudowy.js';
import { TOR_KOLEJKI } from '../src/game/cityBuilder/parkiTor.js';
import { PoleZabudowy } from '../src/game/cityBuilder/terenBudowy.js';
import { polozNaTerenie } from '../src/game/cityBuilder/naTerenie.js';
import { PROJEKTY } from '../src/game/cityBuilder/parkiUklady.js';
import { R } from '../src/game/cityPlan/grunt/przekroje.js';

/** Zbocze o zadanym nachyleniu, bez wody. */
const stok = (gx, gy) => ({ baza: (x, y) => gx * x + gy * y, punkt: () => ({ z: 0, woda: 500 }) });
const RODZAJE = Object.keys(PARKI), park = (rodzaj, nr = 0, obrot = 0.3) => ({ id: `bo${nr}`, rodzaj, x: 1200, y: -640, obrot });
const lokalnie = (b, x, y) => { const c = Math.cos(b.obrot), s = Math.sin(b.obrot), dx = x - b.x, dy = y - b.y; return [dx * c + dy * s, dy * c - dx * s]; };

test('każdy projekt w każdym odbiciu mieści się w działce i jest pełny', () => {
  for (const r of RODZAJE) for (let nr = 0; nr < PROJEKTY[PARKI[r].projekty].length * (PARKI[r].rowny ? 1 : 4); nr++) {
    const b = park(r, nr), U = ulozPark(b), K = PARKI[r];
    for (const q of U.propy) { const [x, y] = lokalnie(b, q.x, q.y); assert.ok(Math.abs(x) <= K.dl / 2 + 0.02 && Math.abs(y) <= K.gl / 2 + 0.02, `${r} ${U.nazwa}: ${q.rodzina} poza działką`); }
    for (const k of U.kawalki) {
      assert.ok([...k.pozycje, ...k.normalne, ...k.pow, ...k.noc].every(Number.isFinite), `${r} ${U.nazwa}: nieliczba w gruncie`);
      for (let i = 0; i < k.pozycje.length; i += 3) { const [x, y] = lokalnie(b, k.pozycje[i] + k.ox, k.pozycje[i + 1] + k.oy); assert.ok(Math.abs(x) <= K.dl / 2 + 0.05 && y <= K.gl / 2 + 0.05 && y >= -K.gl / 2 - ODSTEP - 0.05, `${r} ${U.nazwa}: grunt poza działką ${x.toFixed(2)}, ${y.toFixed(2)}`); }
    }
    assert.ok(U.liczby.drzewa + U.liczby.krzewy >= K.dl * K.gl / (K.rowny ? 160 : 90), `${r} ${U.nazwa}: za mało zieleni (${U.liczby.drzewa} drzew, ${U.liczby.krzewy} krzewów)`);
    assert.equal(U.wejscia.length, 4);
    // ścieżka od frontu styka się z chodnikiem
    const przod = U.kawalki.flatMap((k) => { const t = []; for (let i = 0; i < k.pow.length; i += 4) if (k.pow[i] === R.sciezka) t.push(lokalnie(b, k.pozycje[i / 4 * 3] + k.ox, k.pozycje[i / 4 * 3 + 1] + k.oy)[1]); return t; });
    assert.ok(Math.abs(Math.min(...przod) + K.gl / 2 + ODSTEP) < 0.02, `${r} ${U.nazwa}: szpara między wejściem a chodnikiem`);
  }
});

test('drzewa nie stoją na ścieżkach, w wodzie ani w altanie', () => {
  for (const r of RODZAJE) for (let nr = 0; nr < 4; nr++) {
    const b = park(r, nr), U = ulozPark(b), { projekt } = projektParku(b);
    for (const q of U.propy) {
      if (q.rodzina !== 'las') continue;
      const [x, y] = lokalnie(b, q.x, q.y);
      for (const p of projekt.place) assert.ok(Math.hypot(p.x - x, p.y - y) > p.r, `${U.nazwa}: drzewo na placu`);
      for (const c of projekt.czesci) { const C = CZESCI[c.m]; if (C.luk || C.tor || C.prost) continue; const dx = x - c.x, dy = y - c.y, u = (dx * Math.cos(c.kat) + dy * Math.sin(c.kat)) / C.rx, v = (dy * Math.cos(c.kat) - dx * Math.sin(c.kat)) / C.ry; assert.ok(u * u + v * v > 1, `${U.nazwa}: drzewo w „${c.m}”`); }
    }
    for (const q of U.czesci) if (/krzewy-/.test(q.model)) { const [x, y] = lokalnie(b, q.x, q.y); for (const p of projekt.place) assert.ok(Math.hypot(p.x - x, p.y - y) > p.r + 0.4, `${U.nazwa}: krzew na placu`); }
  }
});

test('ten sam park wychodzi zawsze taki sam, a kolejne różnią się układem', () => {
  const a = ulozPark(park('park-sredni', 3)), b = ulozPark(park('park-sredni', 3));
  assert.deepEqual(a.propy, b.propy); assert.deepEqual(a.czesci, b.czesci);
  const rozne = new Set(Array.from({ length: 12 }, (_, i) => { const q = projektParku(park('park-sredni', i)); return `${q.numer}/${q.odbicie}`; }));
  assert.equal(rozne.size, 12);
  for (let i = 0; i < 12; i++) assert.notEqual(projektParku(park('park-sredni', i)).numer, projektParku(park('park-sredni', i + 1)).numer);
});

test('na stoku woda leży niżej niż wzgórze, z każdej strony świata', () => {
  for (const r of ['park-sredni', 'park-duzy']) for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6, T = stok(0.09 * Math.cos(a), 0.09 * Math.sin(a)), b = park(r, k, 0), { projekt: p } = projektParku(b, T), h = ([x, y]) => T.baza(b.x + x, b.y + y);
    const wszystkie = h(p.wysoko) - h(p.nisko);
    // duży park ma jeden projekt, więc na stoku w poprzek jego osi różnica bywa mała, ale nie odwrotna
    assert.ok(wszystkie > -0.6, `${r}, stok ${Math.round(a * 57.3)}°: wzgórze ${wszystkie.toFixed(1)} m nad wodą`);
  }
});

/** Kratka wysokości miasta z samym parkiem na zboczu; park blisko środka, bo mała kratka obejmuje ±256 m. */
const naKratce = (b, T) => { const pole = new PoleZabudowy({ N: 64 }); pole.ustaw(brylyParku(b, T), T); return pole; };

test('ziemia pod parkiem idzie za stokiem, pod modelami jest równa co do centymetra, a skarpy łagodne', () => {
  assert.ok(Math.abs(nachylenieDzialki(park('park-sredni'), stok(0.08, 0.03)).n - Math.hypot(0.08, 0.03)) < 1e-9);
  for (const rodzaj of ['park-maly', 'park-sredni', 'park-duzy']) for (let nr = 0; nr < 6; nr++) {
    const b = { id: `bo${nr}`, rodzaj, x: 5.5 + nr * 1.7, y: -3.2 + nr * 2.3, obrot: 0.3 + nr * 0.5 }, T = stok(0.05, 0.03), pole = naKratce(b, T), c = Math.cos(b.obrot), s = Math.sin(b.obrot), K = PARKI[rodzaj];
    const { projekt } = projektParku(b, T), h = (x, y) => pole.wysokosc(b.x + x * c - y * s, b.y + x * s + y * c);
    for (const q of projekt.czesci) {
      if (!q.taras) continue;
      const C = CZESCI[q.m], ck = Math.cos(q.kat), sk = Math.sin(q.kat), h0 = h(q.x, q.y);
      for (let i = 0; i < 40; i++) { const a = i * 2.4, r = Math.sqrt((i + 0.5) / 40), u = C.rx * r * Math.cos(a), v = C.ry * r * Math.sin(a), d = h(q.x + u * ck - v * sk, q.y + u * sk + v * ck) - h0; assert.ok(Math.abs(d) < (rodzaj === 'park-maly' ? 0.06 : 0.01), `${rodzaj} ${projekt.nazwa}: pod „${q.m}” nierówno o ${(100 * d).toFixed(0)} cm`); }
    }
    let g = 0; for (let x = -K.dl / 2 + 2; x < K.dl / 2 - 2; x += 5) for (let y = -K.gl / 2 + 2; y < K.gl / 2 - 2; y += 5) g = Math.max(g, Math.hypot(h(x + 1, y) - h(x - 1, y), h(x, y + 1) - h(x, y - 1)) / 2);
    assert.ok(g < 0.66, `${rodzaj} ${projekt.nazwa}: skarpa ${Math.round(g * 100)}% na stoku 6%`);
    // na brzegu działki park schodzi się z terenem
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = b.x + (x * c - y * s) * K.dl * 0.62, Y = b.y + (x * s + y * c) * K.gl * 0.62; assert.ok(Math.abs(pole.wysokosc(X, Y) - T.baza(X, Y)) < 0.4); }
  }
  assert.equal(brylyParku(park('park-sredni'), null)[0].wys, null);
});

test('na zboczu trawa nie przebija ścieżek, placów i boisk', () => {
  for (const [rodzaj, nr] of [['park-maly', 1], ['park-sredni', 0], ['park-sredni', 2], ['park-duzy', 0], ['park-duzy', 2]]) {
    const b = { id: `bo${nr}`, rodzaj, x: 3.3, y: -1.7, obrot: 0.35 }, T = { ...stok(0.08, 0.04), baza: (x, y) => 0.08 * x + 0.04 * y + 1.6 * Math.sin(x / 41) * Math.cos(y / 37) }, pole = naKratce(b, T), kom = new Map(), KR = 0.5;
    for (const k0 of ulozPark(b, { teren: T }).kawalki) {
      const k = polozNaTerenie(k0, (x, y) => pole.wysokosc(x, y)), P = k.pozycje, I = k.indeksy, z0 = k.plaskie.z;
      for (let t = 0; t < I.length; t += 3) {
        const [a, c, d] = [I[t], I[t + 1], I[t + 2]], ax = P[3 * a] + k.ox, ay = P[3 * a + 1] + k.oy, bx = P[3 * c] + k.ox, by = P[3 * c + 1] + k.oy, cx = P[3 * d] + k.ox, cy = P[3 * d + 1] + k.oy, D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (Math.abs(D) < 1e-9) continue;
        for (let j = Math.ceil(Math.min(ay, by, cy) / KR); j <= Math.max(ay, by, cy) / KR; j++) for (let i = Math.ceil(Math.min(ax, bx, cx) / KR); i <= Math.max(ax, bx, cx) / KR; i++) {
          const x = i * KR, y = j * KR, u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D, w = 1 - u - v;
          if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
          const q = i * 100000 + j, l = kom.get(q) || []; if (!l.length) kom.set(q, l);
          l.push([u * z0[a] + v * z0[c] + w * z0[d], u * P[3 * a + 2] + v * P[3 * c + 2] + w * P[3 * d + 2], k.pow[4 * a]]);
        }
      }
    }
    let plyty = 0, zle = 0, najgorzej = 0, dziury = 0;
    for (const l of kom.values()) {
      const g = l.reduce((a, q) => (q[0] > a[0] + 1e-4 ? q : a));
      if (g[2] === R.trawnik) continue;
      plyty++; const nad = Math.max(...l.map((q) => q[1])) - g[1]; if (nad > 0) { zle++; najgorzej = Math.max(najgorzej, nad); }
    }
    // każdy punkt działki jest przykryty: dziura w trawie leży zawsze pod płytą
    const c = Math.cos(b.obrot), s = Math.sin(b.obrot), hx = PARKI[rodzaj].dl / 2 - 0.6; for (let x = -hx; x < hx; x += 0.5) for (let y = -hx; y < hx; y += 0.5) if (!kom.has(Math.round((b.x + x * c - y * s) / KR) * 100000 + Math.round((b.y + x * s + y * c) / KR))) dziury++;
    assert.ok(plyty > 300 && zle / plyty < 0.02 && najgorzej < 0.05, `${rodzaj}/${nr}: trawa nad płytami na ${(100 * zle / plyty).toFixed(1)}%, najwyżej ${(100 * najgorzej).toFixed(0)} cm`);
    assert.equal(dziury, 0, `${rodzaj}/${nr}: ${dziury} punktów bez gruntu`);
  }
});

test('wesołe miasteczko: działka równa, drzewa nie wchodzą w tor, granica to przesunięta ziemia', () => {
  const b = park('wesole-miasteczko', 0), T = stok(0.05, 0), B = brylyParku(b, T), U = ulozPark(b, { teren: T });
  assert.equal(B.length, 1); assert.equal(B[0].wys(b.x, b.y), B[0].wys(b.x + 80, b.y - 60));
  assert.equal(problemParku(b, { ...T, punkt: (x, y) => ({ z: T.baza(x, y), woda: 500 }) }), '');
  assert.match(problemParku(b, { ...stok(0.2, 0), punkt: (x, y) => ({ z: 0.2 * x, woda: 500 }) }), /ziemi/);
  for (const q of U.propy) if (q.rodzina === 'las' && q.gatunek !== 'krzew' && q.gatunek !== 'podszyt') { const [x, y] = lokalnie(b, q.x, q.y); for (const t of TOR_KOLEJKI.os) assert.ok(t[2] > 9 || Math.hypot(t[0] - x, t[1] - y) > 3, 'drzewo w torze'); }
  assert.ok(TOR_KOLEJKI.os.every(([x, y]) => Math.abs(x) < 101 && Math.abs(y) < 101), 'tor mieści się w działce');
});

test('park nie staje na stromiźnie ani nad wodą', () => {
  assert.equal(problemParku(park('park-sredni'), stok(0.1, 0)), '');
  assert.match(problemParku(park('park-sredni'), stok(0.3, 0)), /za stromo/);
  assert.match(problemParku(park('park-duzy'), { ...stok(0, 0), punkt: () => ({ z: 0, woda: 3 }) }), /woda/);
  assert.equal(problemParku(park('park-duzy'), null), '');
});

test('każda część projektu ma wymiar i plik modelu w umowie tn-1', () => {
  for (const l of Object.values(PROJEKTY)) for (const p of l) for (const c of p.czesci) assert.ok(CZESCI[c.m], `brak wymiaru części „${c.m}”`);
  for (const m of MODELE_PARKOW) {
    const plik = `dema/budynki-miasta/tn2/${m}.json`;
    if (!existsSync(plik)) continue;                    // modele leżą poza gitem
    const J = JSON.parse(readFileSync(plik, 'utf8')), C = CZESCI[m.replace(/^tn-bo-(park-)?/, '')];
    assert.equal(J.umowa, 'tn-1'); assert.ok(J.lod1.trojkaty < Math.max(200, J.lod0.trojkaty / 3), `${m}: dalsza bryła za ciężka`);
    assert.ok(J.lod0.trojkaty <= (C.tor ? 40000 : m.includes('lunapark') ? 13000 : 7500), `${m}: ${J.lod0.trojkaty} trójkątów`);
    if (!C.luk && !C.prost) assert.ok(J.dzialka[0] <= (C.wPowietrzu || C.rx) * 2 + 2.5 && J.dzialka[1] <= (C.wPowietrzu || C.ry) * 2 + 3, `${m}: rzut ${J.dzialka} nie mieści się w ${C.rx * 2} × ${C.ry * 2}`);
  }
  for (const r of RODZAJE) { const w = WPISY_PARKOW[r]; assert.equal(w.obraz, 'park'); assert.equal(w.model, null); assert.ok(w.modele.length && w.modele.every((m) => MODELE_PARKOW.includes(m))); assert.ok(w.wysokosc > 0); }
});

test('do wszystkiego jest dojście: żadna ścieżka nie urywa się na trawie, a budynek stoi wejściem do alejki albo placu', () => {
  const DZIALKA = { skwer: 13, sredni: 39, duzy: 78, lunapark: 104 }, WEJSCIE = { palmiarnia: [0, -14.4], oranzeria: [0, -7], kawiarnia: [0, -6.4], 'lunapark-stacja': [0, -10], 'lunapark-brama': [0, -7] };
  const odOdcinka = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
  const wUkladzie = (q, x, y) => { const c = Math.cos(q.kat || 0), s = Math.sin(q.kat || 0), dx = x - q.x, dy = y - q.y; return [dx * c + dy * s, dy * c - dx * s]; }, naZiemi = (q, [u, v]) => [q.x + u * Math.cos(q.kat) - v * Math.sin(q.kat), q.y + u * Math.sin(q.kat) + v * Math.cos(q.kat)];
  for (const [grupa, lista] of Object.entries(PROJEKTY)) for (const p of lista) {
    // rzeczy, po których się chodzi: funkcja odległości [m] i punkty, którymi się stykają
    const pudlo = (q, rx, ry) => (x, y) => { const [u, v] = wUkladzie(q, x, y), a = Math.abs(u) - rx, b = Math.abs(v) - ry; return Math.max(a, b) < 0 ? 0 : Math.hypot(Math.max(a, 0), Math.max(b, 0)); };
    const chodzi = [
      ...p.sciezki.map((D, i) => { const n = D.p.length, P = D.petla ? [...D.p, D.p[0]] : D.p, pkt = P.slice(1).flatMap((b, k) => Array.from({ length: 13 }, (_, j) => [P[k][0] + (b[0] - P[k][0]) * j / 12, P[k][1] + (b[1] - P[k][1]) * j / 12])); return { co: `ścieżka ${i}`, konce: D.petla ? [] : [D.p[0], D.p[n - 1]], pkt, d: (x, y) => Math.max(0, Math.min(...P.slice(1).map((b, k) => odOdcinka(x, y, P[k], b))) - D.szer / 2) }; }),
      ...(p.place || []).map((q, i) => ({ co: `plac ${i} (${q.x}, ${q.y})`, konce: [], pkt: Array.from({ length: 24 }, (_, j) => [q.x + q.r * Math.cos(j * Math.PI / 12), q.y + q.r * Math.sin(j * Math.PI / 12)]), d: (x, y) => Math.max(0, Math.hypot(x - q.x, y - q.y) - q.r) })),
      ...(p.boiska || []).map((q, i) => ({ co: `boisko ${i}`, konce: [], boisko: true, pkt: Array.from({ length: 40 }, (_, j) => { const w = j % 10 / 9 * 2 - 1; return naZiemi({ kat: 0, ...q }, [[w, -1], [w, 1], [-1, w], [1, w]][j / 10 | 0].map((e, k) => e * (k ? q.W : q.L) / 2)); }), d: pudlo(q, q.L / 2, q.W / 2) })),
      ...p.czesci.filter((q) => q.m === 'mostek').map((q, i) => ({ co: `mostek ${i}`, konce: [], pkt: [naZiemi(q, [-9, 0]), naZiemi(q, [9, 0])], d: pudlo(q, 9.5, 2) }))
    ];
    const razem = new Set([chodzi.findIndex((q) => q.konce.some((e) => e[1] <= -DZIALKA[grupa]))]); assert.ok(!razem.has(-1), `${p.nazwa}: ścieżka od bramy`);
    const styka = (a, b) => { const zapas = a.boisko || b.boisko ? 3.4 : 0.6; return a.pkt.some(([x, y]) => b.d(x, y) <= zapas) || b.pkt.some(([x, y]) => a.d(x, y) <= zapas); };
    for (let zm = true; zm;) { zm = false; chodzi.forEach((q, i) => { if (!razem.has(i) && [...razem].some((j) => styka(chodzi[j], q))) { razem.add(i); zm = true; } }); }
    assert.deepEqual(chodzi.filter((_, i) => !razem.has(i)).map((q) => q.co), [], `${p.nazwa}: bez dojścia od bramy`);
    chodzi.forEach((q, i) => q.konce.forEach(([x, y]) => { const d = Math.min(DZIALKA[grupa] - Math.max(Math.abs(x), Math.abs(y)), ...chodzi.map((r, j) => (j === i ? Infinity : r.d(x, y))), ...p.czesci.filter((r) => !CZESCI[r.m].tor).map((r) => pudlo(r, CZESCI[r.m].rx, CZESCI[r.m].ry)(x, y))); assert.ok(d <= 2, `${p.nazwa}: ${q.co} urywa się w (${x}, ${y}), ${d.toFixed(1)} m od czegokolwiek`); }));
    for (const q of p.czesci) if (WEJSCIE[q.m]) { const [x, y] = naZiemi(q, WEJSCIE[q.m]), d = Math.min(...chodzi.map((r) => r.d(x, y))); assert.ok(d <= 1.6, `${p.nazwa}: wejście ${q.m} (${x.toFixed(0)}, ${y.toFixed(0)}) jest ${d.toFixed(1)} m od alejki`); }
  }
});

test('kwiaty nie leżą na alejkach', () => {
  for (const rodzaj of ['park-maly', 'park-sredni', 'park-duzy']) for (let nr = 1; nr <= 6; nr++) {
    const U = ulozPark({ id: `bo${nr}`, rodzaj, x: 0, y: 0, obrot: 0 }), oczka = new Map(), kwiaty = [], klucz = (x, y) => Math.floor(x / 4) * 4096 + Math.floor(y / 4);
    for (const k of U.kawalki) for (let t = 0; t < k.indeksy.length; t += 3) {
      const v = [0, 1, 2].map((a) => k.indeksy[t + a]), q = v.map((a) => [k.pozycje[3 * a], k.pozycje[3 * a + 1]]), r = Math.round(k.pow[4 * v[0]]), s = [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3];
      if (r === R.rabata) kwiaty.push(s); else if (r === R.sciezka) { const c = klucz(...s); if (!oczka.has(c)) oczka.set(c, []); oczka.get(c).push(q); }
    }
    assert.ok(kwiaty.length > 20);
    for (const s of kwiaty) for (let a = -4; a <= 4; a += 4) for (let c = -4; c <= 4; c += 4) for (const p of oczka.get(klucz(s[0] + a, s[1] + c)) || []) {
      const w = (A, B) => (B[0] - A[0]) * (s[1] - A[1]) - (B[1] - A[1]) * (s[0] - A[0]), d = [w(p[0], p[1]), w(p[1], p[2]), w(p[2], p[0])];
      assert.ok(!(d.every((e) => e > 1e-3) || d.every((e) => e < -1e-3)), `${U.nazwa} ${nr}: rabata na alejce w (${s.map((e) => e.toFixed(1))})`);
    }
  }
});
