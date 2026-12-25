// Próba (bez obrazu): okręt uderza w ściany ringu w samej fizyce gry — ile traci, jak głęboko się gniecie, czy nie przelatuje.
// Uruchom z katalogu gry: node scripts/okrety-ring.mjs [--okret atlas,jacht-tn] [--scena brama,burta,slup] [--v 60,150,500] [--s 4]
// [--W 1] (trzymany ciąg z dopalaczem) [--przebieg 1] (wiersz co 0,25 s) [--zderzenia sztywne] [--wneki 1] (wnęki w burtach). Sceny:
//   brama — czołem w ścianę 20 m w poprzek kanału, burta — z kursem `--kat` [°] w burtę kanału, slup — czołem w słup 24 m.
// Pole ścian jest zastępcze (`tests/helpers/poleRinguTestowe.mjs`). Prawo i strojenie: `PRAWO_RINGU` w src/okrety-szkielet/ring/kontakt.js,
// umowa i liczby: docs/nowa-gra/KONTRAKT-kolizje-ringu.md, część ZDERZENIE.
import { scenaAi } from '../tests/helpers/aiScena.mjs';
import { ustawRing } from '../src/okrety-szkielet/ring/stan.js';
import { ORBITA_TESTU, doRingu, kanalTestowy, poleZPudel, predkoscWRingu, zRingu } from '../tests/helpers/poleRinguTestowe.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const okrety = arg('okret', 'atlas').split(','), sceny = arg('scena', 'brama').split(','), predkosci = arg('v', '60,150,500').split(',').map(Number);
const sekundy = Number(arg('s', 4)), W = arg('W', '0') === '1', przebieg = arg('przebieg', '0') === '1', kat = Number(arg('kat', 20)) * Math.PI / 180;
const energia = (b) => { const v = b.vel; return 0.5 * b.mass * (v.x * v.x + v.y * v.y + v.z * v.z); };

for (const klucz of okrety) for (const scena of sceny) for (const v of predkosci) {
  const sc = await scenaAi(klucz, [], { zderzenia: arg('zderzenia', 'kruche') });
  sc.ustawSprezystosc(true); sc.wnetrznosci.ustaw(true); sc.zderzeniaOdlamkow = true;
  const pole = poleZPudel(kanalTestowy({ brama: scena === 'brama', slup: scena === 'slup', wneki: arg('wneki', '0') === '1' }));
  ustawRing(sc, { pole, ...ORBITA_TESTU });
  const g = sc.gracz, ob = g.d.obrys, dziob = ob.x1 + g.d.com[0], b = g.model.bodies[0];
  const cel = scena === 'brama' ? 6000 : scena === 'slup' ? 2988 : 0, od = scena === 'burta' ? { luk: 0, bok: 1540 - 5 - dziob * Math.sin(kat) - 0.12 * (ob.y1 - ob.y0), kurs: kat } : { luk: cel - dziob - 40, bok: 0, kurs: 0 };
  const p = zRingu(od.luk, od.bok, 0), kurs = p.kurs + od.kurs;
  g.ustawPoze(p.x, p.y, 0, kurs, Math.cos(kurs) * v, Math.sin(kurs) * v, 0);
  const wezly0 = b.activeNodes;
  let E = energia(b), Ewzrost = 0, E0 = E, msMax = 0, msSuma = 0, ringMax = 0, ringSuma = 0, nR = 0, najdalej = -1e9, zderzen = 0, vnMax = 0, dmax = 0;
  const wiersze = [];
  const krok0 = sc.ring.krok.bind(sc.ring);
  let msR = 0; sc.ring.krok = (...a) => { const t = performance.now(); krok0(...a); msR = performance.now() - t; };
  for (let i = 0; i < sekundy * 60; i++) {
    sc.wejscie.naprzod = W; sc.wejscie.dopalacz = W;
    const ms = sc.krok(); msMax = Math.max(msMax, ms); msSuma += ms; ringMax = Math.max(ringMax, msR); ringSuma += msR; nR++;
    const e = energia(b); if (!W) Ewzrost = Math.max(Ewzrost, (e - E) / E0); E = e;
    const r = doRingu(b.pos), st = g.ring.styk; if (st.n) zderzen++;
    vnMax = Math.max(vnMax, st.zblizanie); dmax = Math.max(dmax, g.dmax);
    // najdalszy punkt poszycia ciała głównego wzdłuż kanału
    const S = g.ring, R = g.model.D._refreshRot(b); let maks = -1e9;
    for (let k = 0; k < S.W.n; k++) if (S.cialo[k] === 0) { const o = k * 3, x = R[0] * S.L[o] + R[1] * S.L[o + 1] + R[2] * S.L[o + 2] + b.pos.x, y = R[3] * S.L[o] + R[4] * S.L[o + 1] + R[5] * S.L[o + 2] + b.pos.y; const q = doRingu({ x, y, z: 0 }); maks = Math.max(maks, scena === 'burta' ? q.bok - 1540 : q.luk - cel); }
    najdalej = Math.max(najdalej, maks);
    if (przebieg && i % 15 === 0) { const w = predkoscWRingu(b.pos, b.vel), Q = g.model.ramaM.R; wiersze.push(`  ${(i / 60).toFixed(2)}s v ${w.map((x) => x.toFixed(0)).join('/')} luk ${r.luk.toFixed(0)} bok ${r.bok.toFixed(0)} | kontakty ${st.n} zbliżanie ${st.zblizanie.toFixed(0)} zgniot ${st.zgniot} przed ścianą ${(-maks).toFixed(0)} | belki ${g.zerwLicz} płyty ${g.stan.licz.oderwane} części ${g.model.czesci().length} węzły ${b.activeNodes} kadłub ${(g.wn?.kadlub ?? 1).toFixed(2)} obrót ${(b.angVel.z * 57.3).toFixed(1)}/${(Math.asin(Q[6]) * 57.3).toFixed(0)}° ring ${msR.toFixed(2)} ms`); }
  }
  const w = predkoscWRingu(b.pos, b.vel);
  console.log(`\n=== ${klucz} / ${scena}${scena === 'burta' ? ` ${(kat * 57.3).toFixed(0)}°` : ''}, ${v} m/s${W ? ' + ciąg' : ''}: koniec v ${w.map((x) => x.toFixed(0)).join('/')}, belki ${g.zerwLicz}/${g.sz.a.length} (${(100 * g.zerwLicz / g.sz.a.length).toFixed(1)}%), płyty ${g.stan.licz.oderwane}/${g.stan.n}, części ${g.model.czesci().length}, węzły ${b.activeNodes}/${wezly0}, kadłub ${(g.wn?.kadlub ?? 1).toFixed(2)}, zniszczony ${g.zniszczony} ${g.wrakPowod || ''}`);
  console.log(`  najdalej za ścianą ${najdalej.toFixed(1)} m, największe zbliżanie ${vnMax.toFixed(0)}, przesunięcie węzła ${dmax.toFixed(0)} m, kroków w styku ${zderzen}, przyrost energii ${(Ewzrost * 100).toFixed(3)}%, krok ${(msSuma / nR).toFixed(2)} / ${msMax.toFixed(1)} ms, ring ${(ringSuma / nR).toFixed(3)} / ${ringMax.toFixed(2)} ms`);
  if (przebieg) console.log(wiersze.join('\n'));
}
