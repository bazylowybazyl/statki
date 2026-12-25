// Nowa gra — ZASIĘGI BRONI POD 3D (rdzeń `src/okrety-szkielet/walka/bronie.js`: `nastawyWalki`, `lotBroni`; walka:
// `Walka.ustawNastawy`, rozkaz `nastawyWalki`): zasięg i życie pocisku z mnożnikiem, prędkość w obu trybach, brak
// tunelowania przy szybkich pociskach (krok do ~600 j.), przełączenie w biegu nie rusza pocisków w locie, rakiety z
// czasem lotu z zasięgu, cel w ruchu trafiany z wyprzedzeniem. Przełączniki w grze (`src/gra/walka/przelaczniki.js`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const saDane = existsSync('assets/statki-szkielet/atlas/rzadki/szkielet-fizyka.json') && existsSync('assets/statki-szkielet/pancernik-tn/rzadki/plyty.json');
const BEZ = saDane ? {} : { skip: 'brak danych okrętów (assets/statki-szkielet)' };

const _dane = new Map();
async function daneModelu(k) {
  if (_dane.has(k)) return _dane.get(k);
  const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
  const { daneModelu: dm } = await import('../src/okrety-szkielet/scena.js');
  const { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
  const p = plikiModelu(k), f = (u) => '.' + u;
  const ab = (u) => { const b = readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  const rz = existsSync(f(p.rzadki.szkielet)) ? { sj: JSON.parse(readFileSync(f(p.rzadki.szkielet), 'utf8')), pj: JSON.parse(readFileSync(f(p.rzadki.plyty), 'utf8')) } : null;
  const d = dm(JSON.parse(readFileSync(f(p.szkielet), 'utf8')), JSON.parse(readFileSync(f(p.plyty), 'utf8')), parsujGlb(ab(f(p.glb))),
    { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: rz });
  _dane.set(k, d);
  return d;
}
const OPCJE = { szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' };
async function scena(gracz, kukly, o = {}) {
  const { ScenaSzkieletu } = await import('../src/okrety-szkielet/scena.js');
  const modele = {};
  for (const k of new Set([gracz, ...kukly].filter(Boolean))) modele[k] = await daneModelu(k);
  return new ScenaSzkieletu(modele, { gracz, kukly, ...OPCJE, ...o });
}
async function wstawPocisk(sc, p, v, bronId = 'railgun_mk2', zycie = 5) {
  const { indeksBroni } = await import('../src/okrety-szkielet/walka/walka.js');
  const W = sc.walka, j = W.n++;
  W.px[j] = p[0]; W.py[j] = p[1]; W.pz[j] = p[2]; W.vx[j] = v[0]; W.vy[j] = v[1]; W.vz[j] = v[2];
  W.wiek[j] = 0; W.zycie[j] = zycie; W.bron[j] = indeksBroni(bronId); W.rodzaj[j] = 0; W.strzelec[j] = -1; W.mocObj[j] = -1; W.serial[j] = W.nastSerial++; W.rak[j] = -1;
  return W.serial[j];
}

test('lotBroni: zasięg × k, prędkość rośnie z zasięgiem albo stała (czas lotu × k), rakiety i wiązki; nastawy z wejścia', async () => {
  const { bronOkretu, lotBroni, nastawyWalki, NASTAWY_WALKI, NASTAWY_GRY, ZAPAS_ZYCIA, RODZAJ } = await import('../src/okrety-szkielet/walka/bronie.js');
  const { MNOZNIK_PD } = await import('../src/okrety-szkielet/walka/bronie.js');
  const T = bronOkretu('railgun_mk2'), Y = bronOkretu('special_yamato_l'), R = bronOkretu('missile_rack'), WZ = bronOkretu('beam_continuous');
  const PD = bronOkretu('laser_pd_mk1'), CW = bronOkretu('ciws_mk1');
  assert.equal(T.zasieg, 2250); assert.equal(Y.zasieg, 3000);   // karta zostaje (dema)
  for (const k of [1, 2, 3, 4]) {
    const zz = lotBroni(T, nastawyWalki({ zasiegDzial: k, predkosc: 'zZasiegiem' }));
    assert.equal(zz.zasieg, 2250 * k); assert.equal(zz.predkosc, 8000 * k);
    assert.ok(Math.abs(zz.czasLotu - 2250 / 8000) < 1e-12, 'czas lotu do końca zasięgu jak w karcie');
    assert.ok(Math.abs(zz.zycie - zz.czasLotu * ZAPAS_ZYCIA) < 1e-12);
    const st = lotBroni(Y, nastawyWalki({ zasiegDzial: k, predkosc: 'stala' }));
    assert.equal(st.zasieg, 3000 * k); assert.equal(st.predkosc, 9000);
    assert.ok(Math.abs(st.czasLotu - 3000 * k / 9000) < 1e-12, 'czas lotu × k');
    assert.equal(lotBroni(WZ, nastawyWalki({ zasiegDzial: k })).zasieg, WZ.zasieg * k, 'wiązka × k');
    // obrona punktowa: STAŁY mnożnik (`MNOZNIK_PD`), nie „Zasięg dział” (rozstrzygnięcie sesji prowadzącej 2026-12-15)
    assert.equal(lotBroni(PD, nastawyWalki({ zasiegDzial: k })).zasieg, PD.zasieg * MNOZNIK_PD, 'laser PD — stały mnożnik');
    const cw = lotBroni(CW, nastawyWalki({ zasiegDzial: k, predkosc: 'zZasiegiem' }));
    assert.equal(cw.zasieg, 1500 * MNOZNIK_PD); assert.equal(cw.predkosc, CW.predkosc * MNOZNIK_PD);
  }
  // rakiety: osobny mnożnik, prędkość z karty, życie rośnie z zasięgiem
  assert.equal(R.rodzaj, RODZAJ.RAKIETA);
  const r1 = lotBroni(R, nastawyWalki({ zasiegRakiet: 1, zasiegDzial: 4 })), r2 = lotBroni(R, nastawyWalki({ zasiegRakiet: 2, predkosc: 'zZasiegiem' }));
  assert.equal(r1.zasieg, 6000); assert.equal(r2.zasieg, 12000); assert.equal(r1.predkosc, R.predkosc); assert.equal(r2.predkosc, R.predkosc);
  assert.ok(r2.zycie > r1.zycie * 1.7, `życie rakiety rośnie (${r1.zycie} → ${r2.zycie})`);
  // nastawy: rdzeń domyślnie ×1 (karta), przełączniki gry ×2 / ×1,5; pola spoza zakresu — domyślne / poprzednie; ta sama pamięć
  assert.deepEqual({ ...nastawyWalki() }, { zasiegDzial: 1, zasiegRakiet: 1, predkosc: 'zZasiegiem', zasoby: false });
  assert.deepEqual({ ...NASTAWY_GRY }, { zasiegDzial: 4, zasiegRakiet: 3, predkosc: 'zZasiegiem', zasoby: true });
  const l1 = lotBroni(T, NASTAWY_WALKI);
  assert.equal(l1.zasieg, T.zasieg); assert.equal(l1.predkosc, T.predkosc, '×1 = liczby karty');
  assert.deepEqual({ ...nastawyWalki({ zasiegDzial: -1, predkosc: 'xx' }, { zasiegDzial: 3, zasiegRakiet: 1, predkosc: 'stala' }) }, { zasiegDzial: 3, zasiegRakiet: 1, predkosc: 'stala', zasoby: false });
  assert.equal(lotBroni(T, NASTAWY_GRY), lotBroni(T, nastawyWalki({ zasiegDzial: 4, zasiegRakiet: 3 })), 'pamięć: ten sam obiekt lotu');
});

test('życie pocisku z mnożnikiem: pocisk wieży gaśnie w zasięgu × k (×1, ×3 rośnie z zasięgiem, ×3 stała)', BEZ, async () => {
  const { bronOkretu, ZAPAS_ZYCIA } = await import('../src/okrety-szkielet/walka/bronie.js');
  const { DT } = await import('../src/okrety-szkielet/stale.js');
  for (const [k, tryb] of [[1, 'zZasiegiem'], [3, 'zZasiegiem'], [3, 'stala']]) {
    const sc = await scena('atlas', []);
    const W = sc.walka, g = sc.gracz, b = g.model.bodies[0];
    const n = W.ustawNastawy({ zasiegDzial: k, predkosc: tryb });
    assert.equal(n.zasiegDzial, k);
    // cel daleko przed dziobem (+Y) w pustce (strzelają wieże dziobowe); strzelamy, aż pierwszy pocisk zgaśnie
    W.ogien(g.id, 1, true, { punkt: [b.pos.x, b.pos.y + 20000, b.pos.z + 30] });
    const start = new Map(); let droga = null, czas = null;
    for (let s = 0; s < 900 && droga == null; s++) {
      for (let q = 0; q < 3; q++) { b.vel.x = 0; b.vel.y = 0; b.vel.z = 0; }
      sc.krok();
      for (let i = 0; i < W.n; i++) if (!start.has(W.serial[i])) start.set(W.serial[i], { x: W.px[i], y: W.py[i], z: W.pz[i], t: sc.czas, ost: null });
      for (const [s0, st] of start) {
        let i = -1; for (let q = 0; q < W.n; q++) if (W.serial[q] === s0) { i = q; break; }
        if (i >= 0) { st.ost = [W.px[i], W.py[i], W.pz[i]]; continue; }
        if (st.ost) { droga = Math.hypot(st.ost[0] - st.x, st.ost[1] - st.y, st.ost[2] - st.z); czas = sc.czas - st.t; break; }
      }
    }
    assert.ok(droga != null, `pocisk zgasł (×${k} ${tryb})`);
    const B = bronOkretu('railgun_mk2'), zas = B.zasieg * k, v = tryb === 'stala' ? B.predkosc : B.predkosc * k;
    // droga ≈ zasięg × zapas (± krok), czas życia ≈ zasięg / v × zapas
    assert.ok(Math.abs(droga - zas * ZAPAS_ZYCIA) <= v * DT + 2, `×${k} ${tryb}: droga ${droga.toFixed(0)} j., zasięg × zapas ${(zas * ZAPAS_ZYCIA).toFixed(0)}`);
    assert.ok(Math.abs(czas - zas / v * ZAPAS_ZYCIA) <= 2 * DT + 1e-9, `×${k} ${tryb}: czas ${czas.toFixed(3)} s`);
  }
});

test('brak tunelowania: pocisk 36 000 j/s (krok 600 j.) trafia tę samą płytę co wolny — w każdej fazie kroku', BEZ, async () => {
  const { DT } = await import('../src/okrety-szkielet/stale.js');
  const strzal = async (x, z, v, y0) => {
    const sc = await scena(null, ['bellator']);
    const A = sc.kukly[0]; A.dzialajacy = false; A.ustawPoze(0, 0, 0, 0); sc.krok();
    await wstawPocisk(sc, [x, y0, z], [0, v, 0], 'special_yamato_l', 3);
    for (let k = 0; k < 400 && sc.walka.n; k++) { sc.krok(); if (sc.walka.nTrafien) return Array.from(sc.walka.trafienia.subarray(0, 3)); }
    return null;
  };
  let n = 0;
  for (const [x, z] of [[0, 30], [25, 12], [-40, 20]]) {
    const ref = await strzal(x, z, 600, -900);             // 10 j. na krok
    assert.ok(ref, `wolny pocisk trafia (x ${x}, z ${z})`);
    for (let f = 0; f < 6; f++) {
      const v = 36000, y0 = -900 - 2000 - f * v * DT / 6;   // sześć faz kroku 600 j. względem kadłuba
      const t = await strzal(x, z, v, y0);
      assert.ok(t, `szybki pocisk trafia (x ${x}, faza ${f})`);
      const d = Math.hypot(t[0] - ref[0], t[1] - ref[1], t[2] - ref[2]);
      assert.ok(d < 3, `ta sama powierzchnia (x ${x}, faza ${f}): ${d.toFixed(2)} j. od trafienia wolnego`);
      n++;
    }
  }
  assert.equal(n, 18);
});

test('przełączenie nastaw w biegu: pociski w locie lecą z prędkością i życiem ze strzału, nowe — z nowymi', BEZ, async () => {
  const sc = await scena('atlas', []);
  const W = sc.walka, g = sc.gracz, b = g.model.bodies[0];
  W.ustawNastawy({ zasiegDzial: 1, predkosc: 'zZasiegiem' });
  W.ogien(g.id, 1, true, { punkt: [b.pos.x, b.pos.y + 20000, b.pos.z + 30] });
  for (let s = 0; s < 300 && W.n < 2; s++) sc.krok();
  assert.ok(W.n >= 2, 'pociski w locie');
  const stare = new Map();
  for (let i = 0; i < W.n; i++) stare.set(W.serial[i], { v: Math.hypot(W.vx[i], W.vy[i], W.vz[i]), zycie: W.zycie[i] });
  W.ustawNastawy({ zasiegDzial: 4, predkosc: 'stala' });
  W.ogien(g.id, 1, false);
  sc.krok();
  let sprawdzone = 0;
  for (let i = 0; i < W.n; i++) {
    const s = stare.get(W.serial[i]);
    if (!s) continue;
    sprawdzone++;
    assert.ok(Math.abs(Math.hypot(W.vx[i], W.vy[i], W.vz[i]) - s.v) < 1e-6, 'prędkość ze strzału');
    assert.equal(W.zycie[i], s.zycie, 'życie ze strzału');
  }
  assert.ok(sprawdzone >= 1, 'pociski sprzed zmiany dalej w locie');
  // nowe strzały: zasięg × 4, prędkość z karty (stała)
  W.ogien(g.id, 1, true);
  let nowy = -1;
  for (let s = 0; s < 300 && nowy < 0; s++) { sc.krok(); for (let i = 0; i < W.n; i++) if (!stare.has(W.serial[i])) { nowy = i; break; } }
  assert.ok(nowy >= 0, 'nowy strzał');
  assert.ok(Math.abs(W.zycie[nowy] - 2250 * 4 / 8000 * 1.1) < 1e-4, `życie nowego ${W.zycie[nowy]}`);
  // reset sceny zachowuje nastawy
  sc.reset();
  assert.equal(sc.walka.nastawy.zasiegDzial, 4); assert.equal(sc.walka.nastawy.predkosc, 'stala');
});

test('rakiety: czas lotu z zasięgu po mnożniku (×1 / ×1,5 / ×2 / ×3 — ×1 to nie dawne 9 s), rakieta bez celu gaśnie po nim', BEZ, async () => {
  const { bronOkretu, lotBroni, nastawyWalki } = await import('../src/okrety-szkielet/walka/bronie.js');
  const R = bronOkretu('missile_rack');
  for (const k of [1, 1.5, 2, 3]) {
    const sc = await scena('atlas', []);
    const W = sc.walka, g = sc.gracz, b = g.model.bodies[0];
    W.ustawNastawy({ zasiegRakiet: k });
    const lot = lotBroni(R, nastawyWalki({ zasiegRakiet: k }));
    // cel daleko (rakieta go nie osiągnie przed końcem czasu lotu)
    W.ogien(g.id, 3, true, { punkt: [b.pos.x, b.pos.y + 60000, b.pos.z] });
    let ser = -1, t0 = 0, t1 = null;
    for (let s = 0; s < 60 * 30 && t1 == null; s++) {
      sc.krok();
      if (ser < 0) { for (let i = 0; i < W.n; i++) if (W.rak[i] >= 0) { ser = W.serial[i]; t0 = sc.czas; W.ogien(g.id, 3, false); break; } continue; }
      let jest = false; for (let i = 0; i < W.n; i++) if (W.serial[i] === ser) { jest = true; break; }
      if (!jest) t1 = sc.czas;
    }
    assert.ok(t1 != null, `rakieta ×${k} zgasła`);
    if (k === 1) assert.ok(lot.zycie < 9 - 1, `×1: czas lotu z zasięgu karty (${lot.zycie.toFixed(2)} s), nie dawne 9 s`);
    assert.ok(Math.abs((t1 - t0) - lot.zycie) < 0.1, `×${k}: lot ${(t1 - t0).toFixed(2)} s, czas z zasięgu ${lot.zycie.toFixed(2)} s`);
  }
});

test('cel w ruchu bokiem (150 j/s) na 50% zasięgu ×2: wyprzedzenie trafia w obu trybach prędkości', BEZ, async () => {
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  for (const tryb of ['zZasiegiem', 'stala']) {
    const sc = await scena('atlas', ['bellator']);
    const W = sc.walka, g = sc.gracz, cel = sc.kukly[0], bg = g.model.bodies[0];
    W.ustawNastawy({ zasiegDzial: 2, predkosc: tryb });
    const odl = bronOkretu('railgun_mk2').zasieg * 2 * 0.5;
    // cel przed dziobem (+Y), burtą, leci w poprzek (+X)
    cel.dzialajacy = false; cel.ustawPoze(bg.pos.x - 400, bg.pos.y + odl, bg.pos.z, 0, 150, 0, 0);
    sc.krok();
    W.ogien(g.id, 1, true, { okret: cel.id, lokalny: [0, 0, 0] });
    let strz = 0, traf = 0;
    for (let s = 0; s < 360; s++) {
      bg.vel.x = 0; bg.vel.y = 0; bg.vel.z = 0;
      const vc = cel.model.bodies[0].vel; vc.x = 150; vc.y = 0; vc.z = 0;
      sc.krok();
      strz += W.nStrzalow;
      for (let t = 0; t < W.nTrafien; t++) if (W.trafienia[t * 14 + 10] === cel.id) traf++;
    }
    assert.ok(strz > 10, `${tryb}: strzały ${strz}`);
    assert.ok(traf / strz > 0.5, `${tryb}: trafienia ${traf}/${strz}`);
  }
});

test('przełączniki w grze walki: trzy wpisy rejestru na żywo, domyślne ×2 / ×1,5 / rośnie, zmiana → pełne nastawy', async () => {
  const { utworzRejestr } = await import('../src/gra/przelaczniki.js');
  const { zarejestrujPrzelacznikiWalki, PRZELACZNIKI_WALKI } = await import('../src/gra/walka/przelaczniki.js');
  const { bronOkretu, lotBroni } = await import('../src/okrety-szkielet/walka/bronie.js');
  const R = utworzRejestr({ magazyn: null, adres: '' });
  const zmiany = [];
  const n0 = zarejestrujPrzelacznikiWalki(R, (n) => zmiany.push({ ...n }));
  assert.deepEqual({ ...n0 }, { zasiegDzial: 4, zasiegRakiet: 3, predkosc: 'zZasiegiem', zasoby: true });
  for (const { wpis } of PRZELACZNIKI_WALKI) { assert.equal(R.wpis(wpis.id).tryb, 'naZywo'); assert.ok(wpis.opis.length > 20); }
  assert.ok(R.ustaw('zasiegDzial', 3));
  assert.ok(R.ustaw('predkoscPociskow', 'stala'));
  assert.deepEqual(zmiany.at(-1), { zasiegDzial: 3, zasiegRakiet: 3, predkosc: 'stala', zasoby: true });
  assert.equal(R.ustaw('zasiegDzial', 7), false, 'wartość spoza opcji');
  // adres narzędzi nadpisuje (tylko testy i zrzuty — użytkownikowi nie podajemy)
  const R2 = utworzRejestr({ magazyn: null, adres: '?zasiegDzial=1&zasiegRakiet=2' });
  assert.deepEqual({ ...zarejestrujPrzelacznikiWalki(R2, () => {}) }, { zasiegDzial: 1, zasiegRakiet: 2, predkosc: 'zZasiegiem', zasoby: true });
  // nastawy startowe gry → zasięg PO mnożniku
  assert.equal(lotBroni(bronOkretu('railgun_mk2'), n0).zasieg, 9000); assert.equal(lotBroni(bronOkretu('special_yamato_l'), n0).zasieg, 12000);
  assert.equal(lotBroni(bronOkretu('special_yamato_cannon'), n0).zasieg, 14000);
  assert.match(R.wpis('zasiegDzial').opis, /Yamato Capital .*14000/);
  assert.equal(lotBroni(bronOkretu('missile_rack'), n0).zasieg, 18000);
  assert.deepEqual(R.wpis('zasiegRakiet').opcje.map((o) => o.wartosc), [1, 1.5, 2, 3]);
  // rakiety ×1 bez słowa „dawny” (lot z zasięgu karty, nie dawne 9 s); działa ×1 — dawny
  assert.ok(R.wpis('zasiegRakiet').opcje.every((o) => !/dawny/.test(o.etykieta)));
  assert.ok(/dawny/.test(R.wpis('zasiegDzial').opcje[0].etykieta));
  assert.equal(zarejestrujPrzelacznikiWalki(null, () => {}).zasiegDzial, 4, 'bez rejestru — domyślne gry');
});

test('rdzeń bez rozkazu = liczby karty (×1): życie i prędkość pocisku wieży jak w karcie', BEZ, async () => {
  const { bronOkretu } = await import('../src/okrety-szkielet/walka/bronie.js');
  const sc = await scena('atlas', []);
  const W = sc.walka, g = sc.gracz, b = g.model.bodies[0];
  assert.deepEqual({ ...W.nastawy }, { zasiegDzial: 1, zasiegRakiet: 1, predkosc: 'zZasiegiem', zasoby: false });
  W.ogien(g.id, 1, true, { punkt: [b.pos.x, b.pos.y + 20000, b.pos.z + 30] });
  for (let s = 0; s < 300 && !W.n; s++) { b.vel.x = 0; b.vel.y = 0; b.vel.z = 0; sc.krok(); }
  assert.ok(W.n > 0, 'strzał');
  const B = bronOkretu('railgun_mk2');
  assert.ok(Math.abs(W.zycie[0] - B.zasieg / B.predkosc * 1.1) < 1e-5, `życie ${W.zycie[0]}`);
  const v = Math.hypot(W.vx[0] - W.ivx[0], W.vy[0] - W.ivy[0], W.vz[0] - W.ivz[0]);
  assert.ok(Math.abs(v - B.predkosc) < 1, `prędkość ${v}`);
});

test('kanał: rozkaz nastawyWalki do workera → lustro z migawki; reset w workerze zachowuje nastawy; dodajOkret w biegu; worker = scena na miejscu bit w bit', BEZ, async () => {
  const { ScenaSzkieletu, daneModelu: dm } = await import('../src/okrety-szkielet/scena.js');
  const { FizykaZdalna } = await import('../src/okrety-szkielet/fizykaZdalna.js');
  const { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
  const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
  const surowe = {};
  for (const k of ['atlas', 'bellator']) {
    const p = plikiModelu(k), f = (u) => '.' + u, b = readFileSync(f(p.glb)), js = (u) => JSON.parse(readFileSync(f(u), 'utf8'));
    surowe[k] = { sj: js(p.szkielet), pj: js(p.plyty), ab: b.buffer.slice(b.byteOffset, b.byteOffset + b.length),
      meta: { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, rzadki: { sj: js(p.rzadki.szkielet), pj: js(p.rzadki.plyty) } } };
  }
  const modele = Object.fromEntries(Object.entries(surowe).map(([k, r]) => [k, dm(r.sj, r.pj, parsujGlb(r.ab), r.meta)]));
  // worker w tym samym procesie (wzór: tests/statkiSzkielet.test.mjs) — wiadomości przez structuredClone, asynchronicznie
  const strona = { onmessage: null };
  if (!globalThis.self?.onmessage) { globalThis.self = {}; await import('../src/okrety-szkielet/fizyka.worker.js'); }
  const Wk = globalThis.self;
  Wk.postMessage = (m, tr) => { const c = structuredClone(m, { transfer: tr }); setTimeout(() => strona.onmessage?.({ data: c }), 0); };
  const fw = { postMessage: (m) => { const c = structuredClone(m); setTimeout(() => Wk.onmessage({ data: c }), 0); }, set onmessage(f) { strona.onmessage = f; }, set onerror(f) { } };
  const opc = { gracz: 'atlas', kukly: ['bellator'], trybKukiel: 'dzialajace', masy: 'gra', zgniot: 'wgryzanie', szkielet: 'rzadki' };
  const lustro = new ScenaSzkieletu(modele, { ...opc, lustro: true }), wzor = new ScenaSzkieletu(modele, opc);
  const bledy = [];
  // jak gra (`src/gra/okrety.js`): lustro wykonuje reset / dodanie / usunięcie z tymi samymi argumentami
  const z = new FizykaZdalna(fw, lustro, { blad: (t) => bledy.push(t), przedWynikiem: (n, m) => {
    if (n === 'reset') lustro.reset(m.args[0]); else if (n === 'dodajOkret') lustro.dodajOkret(...m.args); else if (n === 'usunOkret') lustro.usunOkret(m.args[0]);
  } });
  z.init(surowe, opc, {});
  const wej = {};
  await z.krokiTeraz(2, wej); for (let i = 0; i < 2; i++) wzor.krok();
  assert.equal(lustro.walka.nastawy.zasiegDzial, 1, 'rdzeń bez rozkazu — ×1');
  // rozkaz bez wyniku z prośbą o kroki; lustro NIE dostaje go od strony — tylko z migawki workera
  const N = { zasiegDzial: 3, zasiegRakiet: 2, predkosc: 'stala', zasoby: true };
  z.wKrokach('nastawyWalki', N); wzor.walka.ustawNastawy(N);
  await z.krokiTeraz(1, wej); wzor.krok();
  assert.deepEqual({ ...lustro.walka.nastawy }, N, 'lustro: nastawy z migawki');
  // reset w workerze (i w lustrze) — nastawy zostają
  await z.rozkaz('reset', {}); wzor.reset({});
  await z.krokiTeraz(1, wej); wzor.krok();
  assert.deepEqual({ ...lustro.walka.nastawy }, N, 'po resecie: nastawy zostają (worker i lustro)');
  assert.deepEqual({ ...wzor.walka.nastawy }, N);
  // okręt w biegu i ogień w niego z nastawami ×3 / stała
  const g = wzor.gracz.model.bodies[0].pos, miejsce = { x: g.x + 3000, y: g.y + 4000, z: g.z - 80, kurs: 0.3, dzialajacy: false };
  const id = await z.rozkaz('dodajOkret', 'bellator', miejsce), idW = wzor.dodajOkret('bellator', miejsce);
  assert.equal(id, idW, 'to samo id');
  const cel = { okret: id, lokalny: [0, 0, 10] };
  z.wKrokach('ogien', lustro.gracz.id, 1, true, cel); wzor.walka.ogien(wzor.gracz.id, 1, true, cel);
  await z.krokiTeraz(150, wej); for (let i = 0; i < 150; i++) wzor.krok();
  z.wKrokach('ogien', lustro.gracz.id, 2, true); wzor.walka.ogien(wzor.gracz.id, 2, true);
  await z.krokiTeraz(240, wej); for (let i = 0; i < 240; i++) wzor.krok();
  assert.deepEqual(bledy, []);
  const A = wzor.walka, B = lustro.walka;
  assert.ok(A.licz.strzaly > 20 && A.licz.trafienia > 0, `strzały ${A.licz.strzaly}, trafienia ${A.licz.trafienia}`);
  assert.equal(B.licz.strzaly, A.licz.strzaly); assert.equal(B.licz.trafienia, A.licz.trafienia); assert.equal(B.n, A.n);
  for (let i = 0; i < A.n; i++) {
    assert.equal(B.serial[i], A.serial[i]);
    assert.ok(B.px[i] === A.px[i] && B.py[i] === A.py[i] && B.pz[i] === A.pz[i], `pocisk ${i}: pozycja bit w bit`);
  }
  // cel: płyty i belki jak na miejscu
  const ca = wzor.okrety.find((o) => o.id === id), cb = lustro.okrety.find((o) => o.id === id);
  assert.equal(cb.zerwLicz, ca.zerwLicz); assert.deepEqual(Array.from(cb.stan.stan), Array.from(ca.stan.stan));
});
