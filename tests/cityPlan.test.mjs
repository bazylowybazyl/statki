// Plan miasta (src/game/cityPlan/): powtarzalność, spójność grafu dróg, dojazdy do stref i celów, działki bez
// kolizji, autostrady poza polami celów, plan w obrysie, zgodność siatki z układem brył (dema/budynki-miasta/uklad.js),
// zapytania. Bez pomiaru czasu ściany.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { planMiasta, STREFY, UZYCIA, POZIOMY_POWIETRZA, KLASY_DROG } from '../src/game/cityPlan/planMiasta.js';
import { strefaW, dzielnicaW, uzycieW, najblizszaDroga, trasa, dzialkaW, srodekOczkaW, prostokatDzialki, osiePlanu } from '../src/game/cityPlan/zapytaniaPlanu.js';
import { odlOdOdcinka } from '../src/game/cityPlan/geometria.js';

// cele oblężenia: żywe `cityTargets` (src/3d/planetGen/planetGenSiege.js — niezacommitowana praca sesji miasta), gdy
// plik istnieje, inaczej nagranie tests/helpers/cityPlanCele.json (klucz = nazwa przypadku). CITYPLAN_CELE=nagrane
// wymusza nagranie, CITYPLAN_CELE=zapisz odświeża je z żywego modułu. Liczby, które JSON gubi (nieskończone — `hp`
// kapitolu, −0 w `local`), idą w nagraniu napisem.
const SIEGE = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url);
const NAGRANIE = new URL('./helpers/cityPlanCele.json', import.meta.url);
const TRYB_CELI = process.env.CITYPLAN_CELE || '';
const cityTargets = TRYB_CELI !== 'nagrane' && existsSync(SIEGE) ? (await import(SIEGE.href)).cityTargets : null;
if (TRYB_CELI === 'zapisz' && !cityTargets) throw new Error('CITYPLAN_CELE=zapisz: brak src/3d/planetGen/planetGenSiege.js');
const doJson = (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : Object.is(v, -0) ? '-0' : v);
const LICZBY_NAPISEM = { Infinity: Infinity, '-Infinity': -Infinity, NaN: NaN, '-0': -0 };
const zJson = (k, v) => (typeof v === 'string' && Object.hasOwn(LICZBY_NAPISEM, v) ? LICZBY_NAPISEM[v] : v);

const PRZYPADKI = [
  { nazwa: 'neon stolica z morzem i rzeką', rek: { radiusKm: 9, sea: [0.8, -0.6], rot: 0.35, seed: 417.3, style: 'neon', capital: true, kind: 'ujscie' } },
  { nazwa: 'ziemski stolica bez morza', rek: { radiusKm: 9, sea: null, rot: 0.35, seed: 417.3, style: 'ziemski', capital: true } },
  { nazwa: 'monument stolica z morzem', rek: { radiusKm: 10, sea: [-0.2, 0.98], rot: 1.1, seed: 88.25, style: 'monument', capital: true, kind: 'wybrzeze' } },
  { nazwa: 'neon miasto 6 km', rek: { radiusKm: 6, sea: [0.3, 0.95], rot: 0.9, seed: 712.6, style: 'neon', capital: false, kind: 'ujscie' } },
  { nazwa: 'ziemski miasto 11 km', rek: { radiusKm: 11, sea: [-0.9, -0.43], rot: 1.4, seed: 33.9, style: 'ziemski', capital: false, kind: 'wybrzeze' } },
  { nazwa: 'monument miasto 5 km bez morza', rek: { radiusKm: 5, sea: null, rot: 0.2, seed: 501.1, style: 'monument', capital: false } }
];
const celeZywe = (rek) => cityTargets([{ dir: [0, 0, 1], ...rek, sea: rek.sea || [1, 0] }], 6000);
if (TRYB_CELI === 'zapisz') {
  const zapis = Object.fromEntries(PRZYPADKI.map((p) => [p.nazwa, celeZywe(p.rek)]));
  writeFileSync(NAGRANIE, JSON.stringify(zapis, doJson, 2) + '\n');
}
const NAGRANE = cityTargets ? null : JSON.parse(readFileSync(NAGRANIE, 'utf8'), zJson);
// nagranie: świeża kopia na każde wywołanie (jak żywe `cityTargets`); przypadek po tożsamości `rek`
const celeDla = (rek) => (cityTargets ? celeZywe(rek) : structuredClone(NAGRANE[PRZYPADKI.find((p) => p.rek === rek).nazwa]));
const _plany = new Map();
const planDla = (p) => {
  if (!_plany.has(p.nazwa)) _plany.set(p.nazwa, planMiasta({ dir: [0, 0, 1], ...p.rek }, celeDla(p.rek)));
  return _plany.get(p.nazwa);
};
const odl = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const promienObrysu = (plan, x, y) => {
  let t = Math.atan2(y, x) / (Math.PI * 2);
  t = (t - Math.floor(t)) * 64;
  const k0 = Math.floor(t) % 64, k1 = (k0 + 1) % 64, f = t - Math.floor(t);
  return plan.obrys[k0] * (1 - f) + plan.obrys[k1] * f;
};
const rho = (plan, x, y) => Math.hypot(x, y) / promienObrysu(plan, x, y);
const uv = (plan, x, y) => [x * plan.siatka.u[0] + y * plan.siatka.u[1], x * plan.siatka.v[0] + y * plan.siatka.v[1]];
// prostokąt działki w (u, v) z ulicami brzegowymi włącznie / bez (siatka gęsta: linie między blokami o szerokości drogi)
const prostokat = (plan, d, zUlica = false) => prostokatDzialki(plan, d, zUlica);
const odlOdProstokata = ([u0, u1, v0, v1], pu, pv) => Math.hypot(Math.max(0, u0 - pu, pu - u1), Math.max(0, v0 - pv, pv - v1));
const serial = (plan) => JSON.stringify(plan, (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v));

for (const P of PRZYPADKI) {
  test(`plan miasta (${P.nazwa}): ten sam wynik dla tego samego wejścia`, () => {
    const a = planDla(P);
    const b = planMiasta({ dir: [0, 0, 1], ...P.rek }, celeDla(P.rek));
    assert.equal(serial(a), serial(b));
  });

  test(`plan miasta (${P.nazwa}): graf dróg spójny, klasy znane`, () => {
    const { wezly, krawedzie } = planDla(P).drogi;
    assert.ok(wezly.length > 50 && krawedzie.length > 50);
    const adj = wezly.map(() => []);
    for (const e of krawedzie) {
      assert.ok(KLASY_DROG[e.klasa], `klasa ${e.klasa}`);
      assert.ok(e.a !== e.b && e.dl >= 0);
      adj[e.a].push(e.b); adj[e.b].push(e.a);
    }
    const byl = new Uint8Array(wezly.length);
    const q = [0];
    byl[0] = 1;
    for (let t = 0; t < q.length; t++) for (const n of adj[q[t]]) if (!byl[n]) { byl[n] = 1; q.push(n); }
    assert.equal(q.length, wezly.length, 'węzły poza składową spójną');
    for (const k of ['ulica', 'aleja', 'arteria', 'autostrada']) assert.ok(krawedzie.some((e) => e.klasa === k), `brak klasy ${k}`);
  });

  test(`plan miasta (${P.nazwa}): każdy cel, każda działka i każda strefa ma dojazd`, () => {
    const plan = planDla(P);
    const { wezly, krawedzie } = plan.drogi;
    const naziemny = new Uint8Array(wezly.length);
    for (const e of krawedzie) if (e.klasa !== 'autostrada') { naziemny[e.a] = 1; naziemny[e.b] = 1; }
    for (const c of plan.cele) {
      assert.ok(c.dojazd >= 0 && c.brama >= 0, `cel ${c.kind} ${c.id} bez dojazdu`);
      const g = wezly[c.brama];
      assert.ok(Math.abs(odl(g.x, g.y, c.x, c.y) - c.r) < 1, 'brama na skraju pola');
      assert.ok(krawedzie.some((e) => (e.a === c.brama && e.b === c.dojazd) || (e.b === c.brama && e.a === c.dojazd)), 'odcinek dojazdu');
    }
    for (const d of plan.dzialki) {
      assert.ok(d.dojazd >= 0, `działka ${d.rodzaj} ${d.id} bez dojazdu`);
      if (d.rodzaj === 'wezel') continue;
      const w = wezly[d.dojazd];
      assert.ok(odlOdProstokata(prostokat(plan, d, true), ...uv(plan, w.x, w.y)) <= 41, `dojazd działki ${d.rodzaj} daleko`);
    }
    // strefy: węzeł naziemny w promieniu 350 m od któregoś oczka strefy
    const { N, W, uzycie, strefa } = plan.oczka;
    const potrzebne = new Set(['zabudowa', 'dzialka', 'plac'].map((n) => UZYCIA.indexOf(n)));
    const oczkaStref = new Map();
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
      const k = (i + N) * W + (j + N);
      if (!potrzebne.has(uzycie[k]) || strefa[k] === 0) continue;
      if (!oczkaStref.has(strefa[k])) oczkaStref.set(strefa[k], []);
      oczkaStref.get(strefa[k]).push(srodekOczkaW(plan, i, j));
    }
    for (const [z, lista] of oczkaStref) {
      const ok = lista.some(([x, y]) => wezly.some((w) => naziemny[w.id] && odl(x, y, w.x, w.y) < 350));
      assert.ok(ok, `strefa ${STREFY[z]} bez dojazdu`);
    }
    for (const nazwa of ['centrum', 'osiedla', 'przemysl', 'energetyka', 'kosmodrom', 'obrzeza']) {
      assert.ok(oczkaStref.has(STREFY.indexOf(nazwa)), `brak strefy ${nazwa}`);
    }
    if (plan.brzeg.morze) assert.ok(plan.dzialki.some((d) => d.strefa === 'port') || plan.strefy.some((z) => z.nazwa === 'port'), 'miasto z morzem bez portu');
  });

  test(`plan miasta (${P.nazwa}): działki nie nachodzą na cele ani na siebie`, () => {
    const plan = planDla(P);
    const zwykle = plan.dzialki.filter((d) => d.rodzaj !== 'wezel');
    for (const d of zwykle) {
      const pr = prostokat(plan, d);
      for (const c of plan.cele) assert.ok(odlOdProstokata(pr, ...uv(plan, c.x, c.y)) > c.r, `działka ${d.rodzaj} ${d.id} na polu celu ${c.kind}`);
    }
    for (let a = 0; a < zwykle.length; a++) for (let b = a + 1; b < zwykle.length; b++) {
      const p = zwykle[a], q = zwykle[b];
      const roz = p.i0 + p.ni <= q.i0 || q.i0 + q.ni <= p.i0 || p.j0 + p.nj <= q.j0 || q.j0 + q.nj <= p.j0;
      assert.ok(roz, `działki ${p.rodzaj} ${p.id} i ${q.rodzaj} ${q.id} nachodzą`);
    }
    for (const d of plan.dzialki.filter((x) => x.rodzaj === 'wezel')) {
      for (const c of plan.cele) assert.ok(odl(d.x, d.y, c.x, c.y) >= c.r + d.r - 1e-6, 'węzeł na polu celu');
    }
    // raster: każde oczko działki należy do jednej działki i nie leży na polu celu
    const { uzycie, dzialka } = plan.oczka;
    for (let k = 0; k < dzialka.length; k++) if (dzialka[k] >= 0) assert.notEqual(uzycie[k], UZYCIA.indexOf('cel'));
    // działki szczególne potrzebne rozgrywce
    for (const r of ['kosmodrom', 'elektrownia', 'podstacja', 'stacja']) assert.ok(plan.dzialki.some((d) => d.rodzaj === r), `brak działki ${r}`);
  });

  test(`plan miasta (${P.nazwa}): drogi omijają pola celów, autostrady z zapasem`, () => {
    const plan = planDla(P);
    const { wezly, krawedzie } = plan.drogi;
    for (const e of krawedzie) {
      if (e.klasa === 'dojazd') continue;
      const A = wezly[e.a], B = wezly[e.b];
      for (const c of plan.cele) {
        const d = odlOdOdcinka(c.x, c.y, A.x, A.y, B.x, B.y);
        const zapas = e.klasa === 'autostrada' ? KLASY_DROG.autostrada.szer / 2 : 0;
        assert.ok(d >= c.r + zapas - 0.5, `${e.klasa} ${e.id} przecina pole celu ${c.kind} (${d.toFixed(1)} < ${c.r + zapas})`);
      }
    }
  });

  test(`plan miasta (${P.nazwa}): plan mieści się w obrysie (poza wylotami w teren)`, () => {
    const plan = planDla(P);
    const { wezly, krawedzie } = plan.drogi;
    const terenowy = new Uint8Array(wezly.length);
    for (const e of krawedzie) if (e.teren) { terenowy[e.a] = 1; terenowy[e.b] = 1; }
    for (const w of wezly) if (!terenowy[w.id]) assert.ok(rho(plan, w.x, w.y) <= 1.003, `węzeł ${w.id} ${w.typ} poza obrysem (ρ ${rho(plan, w.x, w.y).toFixed(3)})`);
    assert.ok(plan.wyloty.length >= 1, 'miasto bez wylotu w teren');
    for (const d of plan.dzialki) assert.ok(rho(plan, d.x, d.y) <= 1, `działka ${d.rodzaj} poza obrysem`);
    for (const l of plan.kolej.linie) for (const [x, y] of l.punkty) assert.ok(rho(plan, x, y) <= 1.02, `kolej ${l.nazwa} poza obrysem`);
    for (const k of plan.powietrze.korytarze) for (const [x, y] of k.punkty) assert.ok(rho(plan, x, y) <= 1.02, 'korytarz poza obrysem');
    if (plan.brzeg.morze) {
      const [sx, sy] = plan.brzeg.s;
      for (const w of wezly) if (!terenowy[w.id]) assert.ok(w.x * sx + w.y * sy < plan.brzeg.d, 'droga w morzu');
      for (const d of plan.dzialki) assert.ok(d.x * sx + d.y * sy < plan.brzeg.d, 'działka w morzu');
    }
  });

  test(`plan miasta (${P.nazwa}): węzły wielopoziomowe, kolej i korytarze powietrzne`, () => {
    const plan = planDla(P);
    assert.ok(plan.wezly.length >= 2, 'za mało węzłów wielopoziomowych');
    for (const w of plan.wezly) {
      const klasy = new Set(w.ramiona.map((r) => r.klasa));
      assert.ok(w.ramiona.length >= 3 && klasy.has('autostrada') && klasy.has('arteria'), `węzeł ${w.id}: ramiona ${[...klasy]}`);
    }
    const m1 = plan.kolej.linie.find((l) => l.nazwa === 'M1');
    assert.ok(m1 && m1.punkty.length >= 2 && m1.dl > plan.R * 0.5, 'brak linii M1');
    for (const l of plan.kolej.linie) if (l.rodzaj === 'pasazerska') assert.ok(plan.kolej.stacje.filter((s) => s.linie.includes(l.id)).length >= 3, `linia ${l.nazwa}: za mało stacji`);
    assert.ok(plan.kolej.stacje.some((s) => s.typ === 'centralna'), 'brak stacji centralnej');
    const poziomy = new Set(plan.powietrze.korytarze.map((k) => k.poziom));
    assert.ok(poziomy.size >= 2, 'korytarze na mniej niż dwóch poziomach');
    for (const k of plan.powietrze.korytarze) {
      assert.equal(k.h, POZIOMY_POWIETRZA[k.poziom].h);
      for (let m = 1; m < k.punkty.length; m++) {
        for (const z of plan.powietrze.zakazane) {
          const d = odlOdOdcinka(z.x, z.y, ...k.punkty[m - 1], ...k.punkty[m]);
          assert.ok(d >= z.r * 0.97, `korytarz ${k.id} w strefie zakazanej celu ${z.kind}`);
        }
      }
    }
    assert.ok(plan.powietrze.ladowiska.some((l) => l.typ === 'hub') && plan.powietrze.ladowiska.some((l) => l.typ === 'kosmodrom'));
    // energia: każda dzielnica zasilana z jednej podstacji
    const zas = plan.energia.podstacje.flatMap((p) => p.zasila).sort((a, b) => a - b);
    assert.deepEqual(zas, plan.dzielnice.map((d) => d.id));
  });

  test(`plan miasta (${P.nazwa}): zapytania — strefa, dzielnica, najbliższa droga, trasa`, () => {
    const plan = planDla(P);
    assert.equal(strefaW(plan, plan.srodek[0], plan.srodek[1]), 'centrum');
    assert.equal(strefaW(plan, plan.R * 3, plan.R * 3), 'poza');
    const kos = plan.dzialki.find((d) => d.rodzaj === 'kosmodrom');
    assert.equal(strefaW(plan, kos.x, kos.y), 'kosmodrom');
    assert.equal(dzialkaW(plan, kos.x, kos.y).id, kos.id);
    assert.equal(uzycieW(plan, kos.x, kos.y), 'dzialka');
    for (const dz of plan.dzielnice.slice(0, 5)) {
      const id = dzielnicaW(plan, dz.x, dz.y);
      assert.ok(id >= -1 && id < plan.dzielnice.length);
    }
    const w = plan.drogi.wezly[Math.floor(plan.drogi.wezly.length / 3)];
    const nd = najblizszaDroga(plan, w.x + 3, w.y - 2);
    assert.ok(nd && nd.d < 4);
    // trasa z kosmodromu do każdego celu (desant → kapitol, baterie)
    for (const c of plan.cele) {
      const g = plan.drogi.wezly[c.brama];
      const t = trasa(plan, kos.x, kos.y, g.x, g.y);
      assert.ok(t && t.punkty.length >= 2 && t.dl > 0 && t.czas > 0, `brak trasy kosmodrom → ${c.kind}`);
      // kolejne punkty trasy połączone krawędziami (bez skoków dalszych niż najdłuższa krawędź)
      const maks = Math.max(...plan.drogi.krawedzie.map((e) => e.dl)) + 1;
      for (let m = 1; m < t.punkty.length; m++) assert.ok(odl(...t.punkty[m - 1], ...t.punkty[m]) <= maks);
    }
    // trasa tylko ulicami i alejami (pojazd naziemny bez autostrad) też istnieje między dwoma węzłami naziemnymi
    const t2 = trasa(plan, ...plan.srodek, kos.x, kos.y, { klasy: ['ulica', 'aleja', 'arteria', 'dojazd'] });
    assert.ok(t2 && t2.krawedzie.every((id) => plan.drogi.krawedzie[id].klasa !== 'autostrada'));
  });
}

// siatka gęsta: aleje między dzielnicami i ulice leżą na liniach między blokami o szerokości swojej drogi — oczka
// po obu stronach stoją tuż przy chodniku (szeroka droga nie zabiera rzędu oczek)
for (const P of PRZYPADKI) {
  test(`plan miasta (${P.nazwa}): drogi siatki na liniach o swojej szerokości, bez rzędów oczek pod drogę`, () => {
    const plan = planDla(P);
    const o = osiePlanu(plan);
    const [ux, uy] = plan.siatka.u, [vx, vy] = plan.siatka.v;
    const { wezly, krawedzie } = plan.drogi;
    let naLinii = 0;
    for (const e of krawedzie) {
      if (e.klasa !== 'ulica' && !(e.klasa === 'aleja' && e.linia === -4)) continue;
      const A = wezly[e.a], B = wezly[e.b];
      const au = A.x * ux + A.y * uy, av = A.x * vx + A.y * vy, bu = B.x * ux + B.y * uy, bv = B.x * vx + B.y * vy;
      // krawędź wzdłuż u leży na linii v (t = 3c + 1,5), wzdłuż v — na linii u
      const wzdluzU = Math.abs(av - bv) < 0.5, wzdluzV = Math.abs(au - bu) < 0.5;
      if (!wzdluzU && !wzdluzV) continue;
      const t = wzdluzU ? o.v.t(av) : o.u.t(au);
      const c = Math.round((t - 1.5) / 3);
      if (Math.abs(t - (3 * c + 1.5)) > 1e-3) continue;          // łącznik z rogu do drogi nabrzeżnej itp.
      naLinii++;
      const szer = (wzdluzU ? o.v : o.u).szerLinii(c);
      assert.ok(e.szer <= szer + 1e-6 && e.szer >= szer - 1e-6, `${e.klasa} ${e.id}: szerokość ${e.szer} na linii ${szer}`);
      if (e.klasa === 'aleja') assert.ok(szer >= KLASY_DROG.aleja.szer, `aleja ${e.id} na linii ${szer} m`);
    }
    assert.ok(naLinii > 100, `krawędzi na liniach: ${naLinii}`);
    // oczek „droga” (przecięte drogą ukośną, łukiem, nabrzeżną) mniej niż 15% oczek zabudowy
    assert.ok(plan.liczby.droga < 0.15 * plan.liczby.zabudowa, `oczek drogi: ${plan.liczby.droga}, zabudowy: ${plan.liczby.zabudowa}`);
  });
}

// zgodność z układem brył (plik dema — niezacommitowana praca sesji budynków; gdy go nie ma, test się pomija)
const UKLAD = new URL('../dema/budynki-miasta/uklad.js', import.meta.url);
test('plan miasta: ta sama siatka, obrys, brzeg i dzielnice co układ brył', { skip: !existsSync(UKLAD) && 'brak dema/budynki-miasta/uklad.js' }, async () => {
  const { ukladMiasta } = await import(UKLAD.href);
  for (const P of PRZYPADKI.filter((p) => p.rek.sea)) {
    const rek = { dir: [0, 0, 1], ...P.rek };
    const cele = celeDla(P.rek);
    const plan = planDla(P);
    const u = ukladMiasta(rek, cele, { plan });
    assert.equal(plan.R, u.R);
    for (let k = 0; k < 64; k++) assert.ok(Math.abs(plan.obrys[k] - u.obrys[k]) < 0.06);
    assert.ok(Math.abs(plan.brzeg.d - u.brzeg.d) < 0.06);
    assert.deepEqual(plan.siatka.u.map((v) => +v.toFixed(9)), u.siatka.u.map((v) => +v.toFixed(9)));
    assert.deepEqual(plan.siatka.oczko, u.siatka.oczko);
    assert.equal(plan.dzielnice.length, u.dzielnice.length);
    plan.dzielnice.forEach((d, k) => {
      assert.equal(d.typ, u.dzielnice[k].typ);
      assert.ok(Math.abs(d.x - u.dzielnice[k].x) <= 1 && Math.abs(d.y - u.dzielnice[k].y) <= 1);
    });
    // siatka gęsta: aleje leżą na liniach między blokami (układ nie oddaje rzędów oczek)
    assert.equal(u.aleje.length, 0);
    assert.equal(u.liczby.aleje, 0);
    // plan nie dokłada oczek zabudowy: oczko „zabudowa” planu jest wolne w układzie (brak klocka na polu celu itp.)
    for (const c of plan.cele) assert.notEqual(uzycieW(plan, c.x, c.y), 'zabudowa');
  }
});
