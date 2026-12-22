// Próba (bez obrazu): taran Atlasa w drugi okręt w samej fizyce gry — ile się niszczy, jak głęboko wchodzi dziób,
// jak szybko wyrównują się prędkości. Uruchom z katalogu gry: node scripts/okrety-taran.mjs --cel bellator --v 300
// --cel klucze modeli po przecinku, --v prędkości [j/s], --strona prawa|lewa|dziob|rufa, --s sekundy, --W 0 (bez ciągu),
// --zderzenia kruche|sztywne (domyślnie kruche — jak gra), --przebieg 1 (wiersz co 0,5 s); próby strojenia: --tw (twardość
// obu), --wytrz (sufit granic belek), --para (twardość względna pary), --tau, --granica (`PRAWO_WGRYZANIA`).
// Reguła `zniszczenia-kadluba`, „ZDERZENIA KRUCHE”; liczby: docs/nowa-gra/ZDERZENIA-duzych-okretow-2026-12-21.md.
import { daneModelu } from '../tests/helpers/aiScena.mjs';
import { ScenaSzkieletu, PRAWO_WGRYZANIA } from '../src/okrety-szkielet/scena.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const cele = String(arg('cel', 'bellator,supercapital-mars,atlas')).split(',');
const predkosci = String(arg('v', '150,400')).split(',').map(Number);
const strona = arg('strona', 'prawa');
const sekundy = Number(arg('s', 8));
const tau = arg('tau', null), tw = arg('tw', null), W = arg('W', '1') === '1';
const gran = arg('granica', null);
const para = arg('para', null);
const wytrz = arg('wytrz', null);     // sufit mnożnika granic odkształcenia belek (A/B): belki okrętu twardszego niż tyle liczą się jak przy tej twardości
if (tau !== null) PRAWO_WGRYZANIA.tau = Number(tau);
if (gran !== null) PRAWO_WGRYZANIA.mnoznikGranicy = Number(gran);

const DT = 1 / 60;
const stan = (ok) => {
  const b0 = ok.model.bodies[0];
  return { belki: ok.zerwLicz, belkiRazem: ok.sz.a.length, plyty: ok.stan.licz.oderwane || 0, plytyRazem: ok.stan.n,
    czesci: ok.model.czesci().length, glowne: b0.activeNodes, wezly: ok.model.n,
    kadlub: ok.wn ? +ok.wn.kadlub.toFixed(2) : null, zniszczony: !!ok.zniszczony, dziala: ok.dzialajacy, powod: ok.wrakPowod || '' };
};

for (const cel of cele) {
  const modele = { atlas: await daneModelu('atlas'), [cel]: await daneModelu(cel) };
  if (tw !== null) for (const k in modele) modele[k] = { ...modele[k], twardosc: Number(tw) };
  for (const v of predkosci) {
    const sc = new ScenaSzkieletu(modele, { gracz: 'atlas', kukly: [cel], stezenia: true, siatka: 'pelna', tryb: 'okret',
      trybKukiel: 'dzialajace', stabilizatory: 'mocne', zgniot: 'wgryzanie', masy: 'gra', szkielet: 'rzadki', zderzenia: arg('zderzenia', 'kruche') });
    sc.zderzeniaOdlamkow = true; sc.ustawSprezystosc(true); sc.wnetrznosci.ustaw(true);
    if (wytrz !== null) for (const ok of sc.okrety) {
      const k = Math.min(1, Number(wytrz) / (ok.d.twardosc || 1)), e = ok.model.bodies[0].beamStore;
      for (let q = 0; q < e.count; q++) { e.brk[q] *= k; e.deform[q] *= k; }
    }
    if (para !== null) {
      // twardość względna w parze: obie twardości dzielone przez max(1, słabsza / T0) — tylko prawo styku (granica zgniotu)
      const tA = sc.gracz.d.twardosc || 1, tB = sc.kukly[0].d.twardosc || 1, k = Math.max(1, Math.min(tA, tB) / Number(para));
      sc.gracz.model.twardosc = tA / k; sc.kukly[0].model.twardosc = tB / k;
    }
    sc.krok();
    const g = sc.gracz, c = sc.kukly[0], bg = g.model.bodies[0], bc = c.model.bodies[0];
    const t = sc.taranuj(v, strona);
    const dx = Math.cos(t.yaw), dy = Math.sin(t.yaw);
    let pochMax = 0, przechMax = 0;
    let d0 = null, dMin = Infinity, tStyk = null, tWyrown = null, krokMax = 0, krokSuma = 0, n = 0, vGmin = Infinity;
    const N = Math.round(sekundy / DT);
    const przebieg = [];
    for (let i = 0; i < N; i++) {
      sc.wejscie.naprzod = W; sc.wejscie.dopalacz = W;
      const ms = sc.krok();
      krokMax = Math.max(krokMax, ms); krokSuma += ms; n++;
      const odl = (bc.pos.x - bg.pos.x) * dx + (bc.pos.y - bg.pos.y) * dy;
      const vg = bg.vel.x * dx + bg.vel.y * dy, vc = bc.vel.x * dx + bc.vel.y * dy;
      let kontakty = 0;
      for (const p of sc.pary) kontakty += p.styk.stat.kontakty;
      if (kontakty > 0 && d0 === null) { d0 = odl; tStyk = i * DT; }
      if (d0 !== null) {
        dMin = Math.min(dMin, odl); vGmin = Math.min(vGmin, vg);
        if (tWyrown === null && Math.abs(vg - vc) < 0.1 * v) tWyrown = i * DT - tStyk;
      }
      { const Rg = g.model.ramaM.R, Rc = c.model.ramaM.R;
        pochMax = Math.max(pochMax, Math.abs(Math.asin(Math.max(-1, Math.min(1, Rg[6]))) * 57.3));
        przechMax = Math.max(przechMax, Math.abs(Math.atan2(Rc[7], Rc[8]) * 57.3)); }
      if (i % 30 === 0) {
        const bok = -(bc.pos.x - bg.pos.x) * dy + (bc.pos.y - bg.pos.y) * dx;
        const Rg = g.model.ramaM.R, Rc = c.model.ramaM.R;
        przebieg.push(`${(i * DT).toFixed(1)}s vA ${vg.toFixed(0)} vC ${vc.toFixed(0)} wn ${d0 === null ? '-' : (d0 - odl).toFixed(0)} k ${kontakty}` +
          ` | odl ${odl.toFixed(0)} bok ${bok.toFixed(0)} dz ${(bc.pos.z - bg.pos.z).toFixed(0)} | kursA ${(Math.atan2(Rg[3], Rg[0]) * 57.3).toFixed(0)}° pochA ${(Math.asin(Math.max(-1, Math.min(1, Rg[6]))) * 57.3).toFixed(0)}° przechA ${(Math.atan2(Rg[7], Rg[8]) * 57.3).toFixed(0)}° kursC ${(Math.atan2(Rc[3], Rc[0]) * 57.3).toFixed(0)}° przechC ${(Math.atan2(Rc[7], Rc[8]) * 57.3).toFixed(0)}° | belkiA ${g.zerwLicz} belkiC ${c.zerwLicz} plytyC ${c.stan.licz.oderwane || 0}`);
      }
    }
    const A = stan(g), C = stan(c);
    const vg = bg.vel.x * dx + bg.vel.y * dy, vc = bc.vel.x * dx + bc.vel.y * dy;
    console.log(`\n=== [${sc.zderzenia}] Atlas → ${cel} (${strona}), v ${v} j/s, W ${W ? 'trzymane' : 'puszczone'}, tau ${PRAWO_WGRYZANIA.tau}, granica ×${PRAWO_WGRYZANIA.mnoznikGranicy}, twardość ${g.d.twardosc} / ${c.d.twardosc}, masy ${Math.round(bg.mass)} / ${Math.round(bc.mass)}`);
    console.log(`  długość Atlas ${(g.d.obrys.x1 - g.d.obrys.x0).toFixed(0)} × ${(g.d.obrys.y1 - g.d.obrys.y0).toFixed(0)}, cel ${(c.d.obrys.x1 - c.d.obrys.x0).toFixed(0)} × ${(c.d.obrys.y1 - c.d.obrys.y0).toFixed(0)} j.`);
    console.log(`  styk po ${tStyk?.toFixed(2)} s, wniknięcie dziobu najwięcej ${d0 === null ? '-' : (d0 - dMin).toFixed(0)} j., prędkości wyrównane po ${tWyrown === null ? '> ' + sekundy : tWyrown.toFixed(2)} s; koniec: vA ${vg.toFixed(0)}, vCel ${vc.toFixed(0)}; największe zadarcie dziobu Atlasa ${pochMax.toFixed(0)}°, przechył celu ${przechMax.toFixed(0)}°`);
    console.log(`  ATLAS: belki ${A.belki}/${A.belkiRazem} (${(100 * A.belki / A.belkiRazem).toFixed(1)}%), płyty ${A.plyty}/${A.plytyRazem}, części ${A.czesci}, kadłub ${A.kadlub}, zniszczony ${A.zniszczony} ${A.powod}`);
    console.log(`  CEL:   belki ${C.belki}/${C.belkiRazem} (${(100 * C.belki / C.belkiRazem).toFixed(1)}%), płyty ${C.plyty}/${C.plytyRazem}, części ${C.czesci}, węzły gł. ${C.glowne}/${C.wezly}, kadłub ${C.kadlub}, działa ${C.dziala} ${C.powod}`);
    console.log(`  krok fizyki: średnio ${(krokSuma / n).toFixed(2)} ms, najdłuższy ${krokMax.toFixed(1)} ms`);
    if (arg('przebieg', '0') === '1') console.log('  ' + przebieg.join('\n  '));
  }
}
