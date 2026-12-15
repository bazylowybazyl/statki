// Pomiar OBRONY PUNKTOWEJ nowej gry w rdzeniu (Node, bez przeglądarki): ile rakiet z salwy dochodzi do celu z PD i bez,
// koszt kroku walki. Scena jak w grze (rzadki szkielet, masy z gry), nastawy gry (×4 działa, ×3 rakiety), AI zamrożone
// (cele stoją, nie strzelają z dział — liczy się tylko salwa i obrona).
//   A — „wróg w Atlasa”: trzy Bellatory (piraci) w `--odl` j. przed Atlasem odpalają salwy rakiet w Atlasa (4 wyrzutnie × 3);
//   B — „gracz we wroga”: Atlas odpala salwę (19 wyrzutni × 3) w Bellatora z obroną punktową (6 × CIWS Mk I);
//   C — „wiele okrętów”: sześć Bellatorów i Atlas naraz odpalają salwy w siebie (koszt kroku walki przy dużej bitwie).
// Użycie: node scripts/obrona-punktowa.mjs [--odl 9000] [--salwy 2] [--scen A,B,C] [--tarcze 1] [--json plik]
import { writeFileSync } from 'node:fs';
import { scenaAi } from '../tests/helpers/aiScena.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const ODL = Number(arg('odl', 9000)), SALWY = Number(arg('salwy', 2)), JSONP = arg('json', null), SCEN = String(arg('scen', 'A,B,C')).split(',');

async function przebieg(scenariusz, pd) {
  const { ZD_TRAF, ZD_ZESTRZELENIE } = await import('../src/okrety-szkielet/walka/walka.js');
  const { NASTAWY_GRY } = await import('../src/okrety-szkielet/walka/bronie.js');
  const sc = await scenaAi('atlas', []);
  sc.ai.krok = () => {};
  const W = sc.walka;
  W.ustawNastawy(NASTAWY_GRY);
  W.ustawObrone(pd ? 'wszyscy' : 'wyl');
  if (arg('tarcze', '0') === '1') sc.tarczeWl = true;
  const g = sc.gracz, p = g.model.ramaM.o;
  const wrogowie = [];
  const ile = scenariusz === 'A' ? 3 : scenariusz === 'C' ? 6 : 1;
  for (let k = 0; k < ile; k++) {
    const id = sc.dodajOkret('bellator', { x: p[0] + (k - (ile - 1) / 2) * 1800, y: p[1] + ODL + (scenariusz === 'C' ? (k % 2) * 1500 : 0), z: p[2], kurs: 0, strona: 'piraci', ai: true });
    sc.ai.rozkaz('wlacz', id, true);
    wrogowie.push(id);
  }
  const strzelcy = scenariusz === 'A' ? wrogowie : scenariusz === 'C' ? [...wrogowie, g.id] : [g.id];
  const cel = scenariusz === 'B' ? wrogowie[0] : g.id;
  for (const s of strzelcy) W.celeWskazane(s, [s === g.id ? wrogowie[2] : cel]);
  const r = { scenariusz, okrety: sc.okrety.length, pd, rakiety: 0, trafiaCel: 0, zestrzelone: 0, pdStrzaly: 0, pdTrafienia: 0, msWalka: 0, msWalkaMax: 0, kroki: 0, maksPdNaraz: 0 };
  const salwa = () => {
    for (const s of strzelcy) {
      const ok = sc.okrety.find((q) => q.id === s), T = W.wiezeOkretu(ok);
      for (let i = 0; i < T.n; i++) if (T.def[i].grupa === 3) { T.przel[i] = 0; }
      W.salwaRakiet(s);
    }
  };
  const strzalyPrzed = W.licz.strzaly;
  for (let n = 0; n < SALWY; n++) {
    salwa();
    for (let k = 0; k < 60 * 14; k++) {
      sc.krok();
      r.kroki++;
      const ms = sc.stat.walkaMs; r.msWalka += ms; if (ms > r.msWalkaMax) r.msWalkaMax = ms;
      if (W.nPd > r.maksPdNaraz) r.maksPdNaraz = W.nPd;
      for (let i = 0; i < W.nTrafien; i++) {
        const o = i * ZD_TRAF;
        if (W.trafienia[o + 12] === 1 && W.trafienia[o + 10] === cel) r.trafiaCel++;
        if (W.trafienia[o + 12] === ZD_ZESTRZELENIE) r.zestrzelone++;
      }
      if (k > 120 && W.male.ile === 0) break;
    }
  }
  r.rakiety = W.male.licz.dodane;
  r.pdStrzaly = W.licz.pdStrzaly; r.pdTrafienia = W.licz.pdTrafienia;
  r.msWalka = +(r.msWalka / r.kroki).toFixed(3); r.msWalkaMax = +r.msWalkaMax.toFixed(2);
  r.strzalyWszystkie = W.licz.strzaly - strzalyPrzed;
  // los rakiet (wszystkie salwy): wystrzelone = zestrzelone + kadłub + tarcza + próżnia (zapalnik) + koniec życia (minęły)
  const L = W.licz;
  r.los = { wystrzelone: L.rakWystrzelone, zestrzelone: L.zestrzelone, kadlub: L.rakKadlub, tarcza: L.rakTarcza, proznia: L.rakProznia, koniec: L.rakKoniec, tarcze: !!sc.tarczeWl };
  return r;
}

const wyniki = [];
for (const s of SCEN) for (const pd of [false, true]) {
  const r = await przebieg(s, pd);
  wyniki.push(r);
  console.log(JSON.stringify(r));
}
if (JSONP) writeFileSync(JSONP, JSON.stringify({ odl: ODL, salwy: SALWY, wyniki }, null, 2));
