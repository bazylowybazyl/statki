// Koszt salwy w rdzeniu gry. Uruchom kolejno na porównywanych wersjach z katalogu gry:
// node scripts/walka-odgiecia.mjs [liczba powtórzeń]
// Te same kroki po spuście nawet wtedy, gdy zmiana geometrii zmienia trafienia.
import { daneModelu } from '../tests/helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { NASTAWY_GRY } from '../src/okrety-szkielet/walka/bronie.js';
import { DT } from '../src/okrety-szkielet/stale.js';

const modele = { atlas: await daneModelu('atlas'), bellator: await daneModelu('bellator') };
const powtorzenia = Number(process.argv[2] || 30);
if (!Number.isInteger(powtorzenia) || powtorzenia < 1) throw Error('Podaj dodatnią liczbę całkowitą.');

function przebieg(grupa, spust, kroki, ustawienie) {
  const sc = new ScenaSzkieletu(modele, { gracz: 'atlas', kukly: ['bellator'], szkielet: 'rzadki',
    masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace' });
  const W = sc.walka, g = sc.gracz, cel = sc.kukly[0], p = g.model.bodies[0].pos;
  W.ustawNastawy(NASTAWY_GRY);
  cel.dzialajacy = false;
  // Cel pod kątem 30° i wyżej pozwala wszystkim ośmiu wieżom Yamato strzelać jednocześnie.
  const phi = ustawienie ? Math.PI / 6 : 0;
  cel.ustawPoze(p.x + 1800 * Math.cos(phi), p.y + 1800 * Math.sin(phi), p.z + (ustawienie ? 1350 : 0), Math.PI / 2);
  sc.krok();
  W.ogien(g.id, grupa, false, { okret: cel.id, lokalny: [0, 0, 0] });
  for (let i = 0; i < Math.round(4 / DT); i++) sc.krok();
  W.ogien(g.id, grupa, true);
  const ms = [], walka = [];
  let strzaly = 0, trafienia = 0, pierwszy = -1, ostatni = -1, maxOdgiec = 0;
  for (let i = 0; i < kroki; i++) {
    if (i === spust) W.ogien(g.id, grupa, false);
    const t = performance.now();
    sc.krok();
    ms.push(performance.now() - t);
    walka.push(sc.stat.walkaMs);
    strzaly += W.nStrzalow;
    maxOdgiec = Math.max(maxOdgiec, cel.stan.odgiecia?.n || 0);
    for (let j = 0; j < W.nTrafien; j++) if (W.trafienia[14 * j + 10] === cel.id) {
      if (pierwszy < 0) pierwszy = i;
      ostatni = i;
      trafienia++;
    }
  }
  return { ms, walka, strzaly, trafienia, pierwszy, ostatni, maxOdgiec, oderwane: cel.stan.licz.oderwane };
}

function statystyki(czasy) {
  czasy.sort((a, b) => a - b);
  const kwantyl = f => +czasy[Math.floor(czasy.length * f)].toFixed(4);
  return { mediana: kwantyl(0.5), p95: kwantyl(0.95), srednia: +(czasy.reduce((a, b) => a + b) / czasy.length).toFixed(4) };
}

for (const [bron, grupa, spust, kroki, poczatek, koniec] of [
  ['Yamato', 2, 1, 65, 4, 5], ['Tempest', 1, 120, 150, 3, 104], ['rakiety', 3, 12, 210, 96, 136]
]) {
  const wyniki = [];
  for (let i = -5; i < powtorzenia; i++) {
    const p = przebieg(grupa, spust, kroki, grupa === 2);
    if (i >= 0) wyniki.push(p);
  }
  const { strzaly, trafienia, pierwszy, ostatni, maxOdgiec, oderwane } = wyniki[0];
  if (wyniki.some(p => !p.trafienia || p.pierwszy < poczatek || p.ostatni >= koniec)) throw Error(`${bron} poza oknem pomiaru, trafienia ${pierwszy}–${ostatni}`);
  const okno = wyniki.flatMap(p => p.ms.slice(poczatek, koniec));
  console.log(JSON.stringify({ bron, powtorzenia, strzaly, trafienia, pierwszy, ostatni, maxOdgiec, oderwane,
    okno: [poczatek, koniec], krokMs: statystyki(okno), walkaMs: statystyki(wyniki.flatMap(p => p.walka.slice(poczatek, koniec))),
    calyPrzebiegMsNaKrok: statystyki(wyniki.flatMap(p => p.ms)) }));
}
