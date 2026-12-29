// Obraz doku okrętu bez karty: zestaw modeli i ruch sprzętu na prawdziwym przebiegu rdzenia (dokowanie, naprawa, paliwo, wymiana broni, odlot).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DLUGI } from './helpers/dlugie.mjs';
import { PORT, U as FIZYKA, poraniony, wPorcie } from './helpers/dokScena.mjs';
import { DOK_R01, GNIAZDO_W, daneDoku, gniazdaStoczni, wFizyce } from '../src/okrety-szkielet/dok/stanowiska.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { nosnik } from '../src/okrety-szkielet/dok/uzbrojenie.js';
import { KOSCI, ZESPOLY, wczytajCzesci, zlozZespol } from '../src/3d/dok/zespoly.js';
import { RuchDoku, SPRZET, UKLAD_GNIAZDA, UKLAD_R01, brzegBurty } from '../src/3d/dok/ruchDoku.js';

const zDysku = async () => { const stary = globalThis.fetch; globalThis.fetch = async (u) => { const b = await readFile(new URL(u)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; }; try { return await wczytajCzesci(); } finally { globalThis.fetch = stary; } };

test('zestaw: każdy zespół składa się z części, kości i kody powierzchni mieszczą się w atrybutach', async () => {
  const C = await zDysku(); let razem = 0;
  for (const [n, z] of Object.entries(ZESPOLY)) {
    const g = zlozZespol(C, z.czesci); assert.ok(z.czesci.length <= 16, n); assert.equal(g.nor.length, g.kol.length);
    for (let i = 3; i < g.nor.length; i += 4) { const k = g.nor[i] / 32767 * 16; assert.ok(Math.abs(k - Math.round(k)) < .01 && Math.round(k) < z.czesci.length, `${n}: kość ${k}`); }
    for (const i of g.ind) if (i >= g.poz.length / 3) assert.fail(n + ': indeks'); razem += g.trojkaty * z.ile;
  }
  const R = new RuchDoku(new Float32Array(KOSCI * 12)); for (const n in ZESPOLY) assert.ok(R.n[n] <= ZESPOLY[n].ile, `${n}: ${R.n[n]} egzemplarzy, miejsca na ${ZESPOLY[n].ile}`);
  assert.ok(razem < 1.4e6, `trójkątów najwyżej ${razem}`); assert.ok(KOSCI < 1200);
});

/** Ruch sprzętu karmiony migawką przebiegu rdzenia, klatka po klatce. */
function obraz(S) {
  const R = new RuchDoku(new Float32Array(KOSCI * 12)), P = { R, skoki: 0, zle: 0, poprz: null, klatki: 0, opis: '' };
  const okr = S.lustro.gracz;
  P.klatka = (k) => {
    P.poprz ??= R.a.slice(); P.klatki++;
    R.klatka(1 / 60, k.dok, 0, okr, 0, (o, p) => { const st = okr.stan, L = st.lot, b = o * 20, K = st.kotwica, dt = S.sc.czas - st.tBazy - L[b + 3], c = R.okret.com, q = okr.model.ramaM; const w = [0, 1, 2].map((i) => L[b + i] + K[i] + L[b + 4 + i] * dt - q.o[i]), m = [0, 1, 2].map((i) => q.R[i] * w[0] + q.R[3 + i] * w[1] + q.R[6 + i] * w[2]); R._wPorcie(m[0], m[1], m[2], p); void c; }, (o) => okr.stan.M.rozmiar[o], k.dok?.praca?.zd);
    const a = R.a, z = P.poprz;
    for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) P.zle++;
    // środek każdej kości wózków, uchwytów i ramion: najwyżej 12 m na klatkę (720 m/s)
    for (const n of ['uchwyt', 'ramie', 'paliwo']) for (let i = R.od[n] * 12; i < (R.od[n] + ZESPOLY[n].czesci.length * R.n[n]) * 12; i += 12) { const d = Math.hypot(a[i + 3] - z[i + 3], a[i + 7] - z[i + 7], a[i + 11] - z[i + 11]); if (P.klatki > 2 && d > P.skoki) { P.skoki = d; P.opis = `${n} kość ${(i / 12 - R.od[n]) % ZESPOLY[n].czesci.length} w fazie ${k.dok?.faza}`; } }
    P.poprz.set(a);
  };
  S.naKrok = P.klatka; return P;
}

for (const okret of ['jacht-tn', 'atlas', 'supercapital-tn', 'supercapital-mars']) test(`${okret}: uchwyty obejmują burty, ramiona sięgają pracy, nic nie skacze`, DLUGI, async () => {
  const S = await wPorcie(okret, { lustro: true, d: DOK_R01.postoj + 40, b: 5 }), { t, g } = S, P = obraz(S), { R } = P, ob = g.d.obrys;
  poraniony(S, okret === 'atlas' ? { strzaly: 40 } : { r: .05, strzaly: 6 }); S.ustaw(DOK_R01.postoj + 40, 5, 0, 0); S.krok(2);
  // złożony sprzęt zostawia korytarz dla największego okrętu
  let naj = Infinity; for (const n of ['uchwyt', 'ramie', 'paliwo']) for (let i = R.od[n]; i < R.od[n] + ZESPOLY[n].czesci.length * R.n[n]; i++) if (R.a[i * 12 + 3] > 0) naj = Math.min(naj, Math.abs(R.a[i * 12 + 3] - DOK_R01.os));
  assert.ok(naj > 640, `złożone ramię ${naj.toFixed(0)} m od osi`);
  assert.ok(S.rozkaz('dok').ok); S.do(() => t.faza === 'stoi', 60);
  for (const s of [-1, 1]) { const L = R.brzegi.uchwyt.get(s).filter(Boolean); assert.ok(L.length >= 2 && L.every((b) => b.pelne > .6), `${L.map((b) => b.pelne)}`); for (let i = 1; i < L.length; i++) assert.ok(L[i].p[1] - L[i - 1].p[1] > SPRZET.odstep * SPRZET.K * .98, 'wózki się nie stykają'); }
  for (const U of R.uchwyty) if (U.D === 0) {
    const B = R.brzegi.uchwyt.get(U.s)[U.i]; if (!B) continue; const k = (R.od.uchwyt + R.uchwyty.indexOf(U) * 8) * 12, z = (i) => R.a[k + i * 12 + 11], c = g.d.com[2], Kh = SPRZET.robocza * R.okret.glowa;
    assert.ok(Math.abs(z(6) - 14 * Kh - (B.hi + c)) < 25 && Math.abs(z(7) + 14 * Kh - (B.lo + c)) < 25, `szczęki ${z(6).toFixed(0)} / ${z(7).toFixed(0)}, burta ${(B.hi + c).toFixed(0)} / ${(B.lo + c).toFixed(0)}`);
  }
  assert.ok(S.rozkaz('napraw', 'wszystko').ok); assert.equal(S.rozkaz('tankuj').ok, false); S.rozkaz('paliwo', { ile: .5 }); assert.ok(S.rozkaz('tankuj').ok);
  let luki = 0, praca = 0, dal = [], drony = 0, zlacze = Infinity; const kl = S.naKrok;
  S.naKrok = (k) => { kl(k); if (k.dok.naprawa?.trwa) praca++; if (R.luki.length) luki++; drony = Math.max(drony, R.drony.filter((q) => q.stan === 1).length); for (const r of R.ramiona) if (r.luk) dal.push(Math.hypot(r.cel[0] - r.dysza[0], r.cel[1] - r.dysza[1], r.cel[2] - r.dysza[2])); if (k.dok.paliwo?.podpiete >= 1) { const r = R.paliwa.find((q) => q.D === 0 && q.s === 1), b = R.brzegi.paliwo.get(1); zlacze = Math.min(zlacze, Math.hypot(r.dysza[0] - b.p[0], r.dysza[1] - b.p[1], r.dysza[2] - b.p[2])); } };
  S.do(() => !t.naprawa && !t.paliwo, 200);
  dal.sort((a, b) => a - b); assert.ok(luki > .6 * praca, `spawanie widać przez ${(100 * luki / praca).toFixed(0)}% naprawy`); assert.ok(luki > 60 && drony > 0, `łuków ${luki}, dronów ${drony}`); assert.ok(dal[dal.length * .9 | 0] < 30, `palnik ${dal[dal.length >> 1]?.toFixed(0)} m od spoiny (połowa)`); assert.ok(zlacze < 3, `złączka ${zlacze} m od burty`);
  if (okret === 'atlas') {
    const F = wiezeModelu(g.d), L = F.map((_, i) => i).filter((i) => F[i].bron === 'special_yamato_cannon' && g.walka.zyje[i]); assert.ok(L.some((i) => nosnik(F[i]) === 'suwnica'));
    const w = S.rozkaz('bron', { gniazda: L, bron: 'special_valkyrie_railgun' }); assert.ok(w.ok, w.powod); let wieze = 0, hak = 0, os = 0, poprz = null, zryw = 0, lin = 0, luz = 0, skokZ = 0, zP = null;
    S.naKrok = (k) => { kl(k); wieze = Math.max(wieze, R.wieze.length); const q = R.suwnica; if (q) { os = Math.max(os, Math.abs(q.d)); if (poprz) zryw = Math.max(zryw, Math.hypot(q.d - poprz[0], q.b - poprz[1])); poprz = [q.d, q.b]; if (q.hak < -700) hak++;
      // broń na haku wisi w pierścieniu zawiesia, a liny sięgają od chwytaka do niego
      const n = (R.od.loze + R.n.loze - 1) * 12, z = R.a[n + 11], g = k.dok.wymiana?.gniazda.find((e) => nosnik(F[e[0]]) === 'suwnica'); assert.equal(R.weze.length, 8); if (zP !== null) skokZ = Math.max(skokZ, Math.abs(z - zP)); zP = z;
      if (g && g[1] >= 1 && g[1] <= 4 && g[2] > .34) { lin++; const w = R.wieze[R.wieze.length - 1]; luz = Math.max(luz, Math.hypot(R.a[n + 3] - w.p[0], R.a[n + 7] - w.p[1], z - w.p[2])); } } };
    S.do(() => !t.bron, 200); S.krok(1200); assert.ok(wieze >= L.length && hak > 60 && os > 1000, `${wieze} ${hak} ${os}`); assert.ok(zryw < 14, `suwnica ${zryw.toFixed(1)} m na klatkę`); assert.ok(lin > 200 && luz < 9 && skokZ < 14, `zawiesie: ${lin} klatek, ${luz.toFixed(1)} m od wieży, skok ${skokZ.toFixed(1)} m`);
    assert.equal(R.suwnica, null, 'suwnica wróciła na swoje miejsce');
  }
  if (okret === 'jacht-tn') { S.rozkaz('bron', { gniazda: [0], bron: 'laser_pd_mk1' }); S.do(() => R.wieze.length > 0, 20); R.zgas(); assert.ok(!R.suwnica && !R.wieze.length && !R.luki.length); S.do(() => !t.bron, 60); }
  S.rozkaz('dok'); S.do(() => t.faza === null, 30); S.krok(600); assert.equal(R.stoi, false); S.krok(420); assert.ok(R.stoi && R.hi < 0, 'po odlocie dok przestaje liczyć'); assert.ok(R.ramiona.every((r) => Math.abs(r.q[1]) + Math.abs(r.dl[1]) < .5), 'maszyny stanęły, zanim przestał');
  assert.equal(P.zle, 0); assert.ok(P.skoki < 16, `najszybsza część ${P.skoki.toFixed(1)} m na klatkę: ${P.opis}`); void ob;
});

test('suwnica w D01 i D02: chwytak z modelu portu staje dokładnie nad wieżą, którą niesie', DLUGI, async () => {
  const M = JSON.parse(await readFile('assets/terra-nova/porty-c.montaz.json')).R01, S = await wPorcie('supercapital-tn', { lustro: true }), { t, g } = S; await S.wDoku();
  const F = wiezeModelu(g.d), R = [0, 1].map(() => new RuchDoku(new Float32Array(KOSCI * 12))), dal = [0, 0]; let ile = 0;
  S.naKrok = (k) => R.forEach((r, D) => {
    r.klatka(1 / 60, k.dok, D, S.lustro.gracz, 0, () => {}, () => 20, null); const q = k.dok.wymiana?.gniazda.find((e) => nosnik(F[e[0]]) === 'suwnica'); if (!q || q[1] < 1 || q[1] > 4 || q[2] < .35) return;
    const p = M[`r01-${'ab'[D]}-wozek-z-chwytakiem`].pudlo, w = r.wieze[r.wieze.length - 1].p, s = r.suwnica; ile++; dal[D] = Math.max(dal[D], Math.hypot((p[0] + p[3]) / 2 + s.b - w[0], (p[1] + p[4]) / 2 + s.d - w[1])); assert.equal(s.D, D); assert.ok(p[2] + s.hak > w[2], 'chwytak nad wieżą');
  });
  assert.ok(S.rozkaz('bron', { gniazda: F.map((_, i) => i).filter((i) => F[i].bron === 'special_yamato_cannon'), bron: 'special_valkyrie_railgun' }).ok); S.do(() => !t.bron, 120); assert.ok(ile > 1000 && Math.max(...dal) < 6, `${ile} klatek, ${dal.map((v) => v.toFixed(1))} m`);
});

test('kierunek na zewnątrz: pokład Atlasa patrzy w górę mimo wysokiej nadbudowy, dno w dół, burta w bok', async () => {
  const { daneModelu } = await import('./helpers/aiScena.mjs'), { naZewnatrz } = await import('../src/okrety-szkielet/dok/naprawa.js'), d = await daneModelu('atlas'), ok = { d }, M = d.mapa, n = [0, 0, 0]; let ile = 0;
  for (let i = 10; i < M.W - 10; i += 7) for (const u of [-.4, 0, .4]) { const j = Math.round(M.H * (.5 + u * .5)), c = j * M.W + i; if (!(M.top[c] - M.bot[c] > 10)) continue; const x = M.x0 + (i + .5) * M.cell, y = M.y0 + (j + .5) * M.cell; ile++; naZewnatrz(ok, x, y, M.top[c], n); assert.ok(n[2] > .6, `pokład ${x} ${y}: ${n}`); naZewnatrz(ok, x, y, M.bot[c], n); assert.ok(n[2] < -.6, `dno ${n}`); }
  assert.ok(ile > 40); naZewnatrz(ok, 0, 900, 0, n); assert.ok(n[1] > .9);
});

test('brzeg burty: każdy okręt gracza ma lity brzeg pod szczękami', async () => {
  const { daneModelu } = await import('./helpers/aiScena.mjs');
  for (const k of ['supercapital-tn', 'supercapital-mars']) { const d = await daneModelu(k), ob = d.obrys, dl = ob.x1 - ob.x0; for (const u of [.2, .52, .82]) for (const s of [-1, 1]) { const b = brzegBurty(d.mapa, ob.x0 + dl * u, s); assert.ok(b.pelne > .55 && b.hi - b.lo < 200, `${k} ${u} ${s}: ${JSON.stringify(b)}`); } }
});

test('materiały doku: WGSL się buduje, jeden na cały sprzęt, i mieści się w limitach karty', async () => {
  const T = await import('three/webgpu'), { atrapaGpu } = await import('./helpers/atrapaGpu.mjs'), A = atrapaGpu(), r = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await r.init();
  const { materialDoku, uniformyDoku } = await import('../src/3d/dok/materialDoku.js'), { LukiDoku } = await import('../src/3d/dok/lukiDoku.js'), { WezeDoku } = await import('../src/3d/dok/wezeDoku.js');
  const C = await zDysku(), s = zlozZespol(C, ZESPOLY.ramie.czesci), kosci = new T.StorageBufferAttribute(new Float32Array(KOSCI * 12), 4), U = uniformyDoku(DOK_R01.os), g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(s.poz, 3)); g.setAttribute('norm4', new T.BufferAttribute(s.nor, 4, true)); g.setAttribute('kolor', new T.BufferAttribute(s.kol, 4, true)); g.setAttribute('iDok', new T.InstancedBufferAttribute(new Float32Array(48), 4)); g.setIndex(new T.BufferAttribute(s.ind, 1));
  const siatki = [new T.Mesh(g, materialDoku({ kosci, U })), new WezeDoku(8, { czas: U.czas }).siatka, new LukiDoku().siatka];
  for (const m of siatki) {
    const b = r.backend.createNodeBuilder(m, r); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build();
    const v = b.vertexShader, f = b.fragmentShader, n = m.material.name; assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(v + f), n);
    for (const kod of [v, f]) { assert.ok((kod.match(/var<uniform>/g) || []).length <= 12, n + ': bufory uniformów'); assert.ok((kod.match(/var<storage/g) || []).length <= 8, n + ': bufory'); }
    assert.ok(b.getAttributesArray().length <= 8, n + ': atrybuty'); const pr = (f.match(/textureSample\w*\(/g) || []).length; assert.ok(pr <= 3, `${n}: ${pr} odczytów tekstur`);
    if (process.env.POKAZ) console.log(n, v.length, f.length, pr);
  }
});

test('gniazdo stoczni: te same maszyny w małej skali trzymają fregatę od pierwszej klatki, puszczają ją przy odlocie i nie wystają za ściany', async () => {
  const S = await wPorcie('custos', { lustro: true }), P = { wylot: PORT.x + 400, b: 0, co: 460 }, F = UKLAD_GNIAZDA.skala, R = new RuchDoku(new Float32Array(KOSCI * 12), UKLAD_GNIAZDA), okr = S.lustro.gracz, ob = okr.d.obrys;
  S.rozkaz('miejsca', [...daneDoku(PORT, FIZYKA), ...wFizyce(gniazdaStoczni(P, (x) => ({ x, y: PORT.y + 20000, kurs: 0 })), FIZYKA)]); assert.ok(S.rozkaz('start', 'N1').ok); S.krok(1); const klatka = () => R.klatka(1 / 60, S.lustro.dokStan, 0, okr, 0, () => {}, () => 0, null);
  /** Kość `i` części `n`: miejsce w metrach gry, x od osi gniazda, d od tylnej ściany. */
  const kosc = (n, i) => { const o = (R.od[n] + i) * 12; return { x: R.a[o + 3] * F, d: GNIAZDO_W.postoj + (R.a[o + 7] - UKLAD_GNIAZDA.postoj) * F, z: R.a[o + 11] * F, skala: Math.hypot(R.a[o], R.a[o + 4], R.a[o + 8]) * F }; };
  const glowice = () => R.uchwyty.map((u, i) => ({ u, trzyma: !!R.brzegi?.uchwyt.get(u.s)[u.i] && !!R.okret, g: kosc('uchwyt', i * 8 + 5) })); klatka();
  let trzyma = glowice().filter((q) => q.trzyma); assert.equal(trzyma.length, 4, 'dwie pary uchwytów'); const siega = trzyma.map((q) => Math.abs(q.g.x)); for (const q of trzyma) { assert.ok(Math.abs(q.g.x) > 10 && Math.abs(q.g.x) < Math.max(ob.y1, -ob.y0) + 26, `głowica ${q.g.x.toFixed(0)} m od osi`); assert.ok(Math.abs(q.g.d - GNIAZDO_W.postoj) < (ob.x1 - ob.x0) / 2, 'przy kadłubie'); assert.ok(q.g.skala < .12); }
  for (let i = 0; i < 30; i++) { S.krok(1); klatka(); } glowice().filter((q) => q.trzyma).forEach((q, i) => assert.ok(Math.abs(Math.abs(q.g.x) - siega[i]) < .5, 'uchwyty nie dojeżdżają po starcie'));
  assert.equal(R.n.podajnik, 2 * GNIAZDO_W.wneki.ile); for (let i = 0; i < R.n.szyna; i++) { const q = kosc('szyna', i); assert.ok(Math.abs(Math.abs(q.x) - (GNIAZDO_W.polowa + 22)) < .5 && q.d > 30 && q.d < GNIAZDO_W.wlot, `szyna ${q.d}`); }
  S.rozkaz('dok'); let n = 0; while (S.lustro.dokStan?.faza && n++ < 900) { S.krok(1); klatka(); } for (let i = 0; i < 300; i++) klatka(); for (const q of glowice()) assert.ok(Math.abs(q.g.x) > Math.max(ob.y1, -ob.y0) + 40, `po odlocie głowica ${q.g.x.toFixed(0)} m od osi`); for (const v of R.a) if (!Number.isFinite(v)) assert.fail('NaN');
  assert.equal(new RuchDoku(new Float32Array(KOSCI * 12)).uklad, UKLAD_R01);
});
