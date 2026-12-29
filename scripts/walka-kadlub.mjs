// Atlas kontra aktywny Bellator. Trzy świeże pojedynki na odległość startową.
// node scripts/walka-kadlub.mjs [3500 5000 6500 9000] [--bez-grodzi]
import { scenaAi } from '../tests/helpers/aiScena.mjs';
import { DT } from '../src/okrety-szkielet/stale.js';
import { GRUPY, NASTAWY_GRY, bronOkretu } from '../src/okrety-szkielet/walka/bronie.js';
import { ZD_STRZAL, ZD_TRAF, indeksBroni } from '../src/okrety-szkielet/walka/walka.js';

const grodzieBellatora = !process.argv.includes('--bez-grodzi');
const odleglosci = process.argv.slice(2).filter(a => a !== '--bez-grodzi').map(Number);
if (!odleglosci.length) odleglosci.push(3500, 5000, 6500, 9000);
const yamato = indeksBroni('special_yamato_cannon'), cruise = indeksBroni('missile_rack');
const przerwa = bronOkretu('special_yamato_cannon').przeladowanie / (2 * DT);

async function pojedynek(odl, tryb) {
  const sc = await scenaAi('atlas', [], { grodzieBellatora }), W = sc.walka, g = sc.gracz, p = g.model.ramaM.o;
  sc.wnetrznosci.ustaw(true);
  sc.tarczeWl = true;
  W.ustawObrone('wszyscy');
  W.ustawNastawy(NASTAWY_GRY);
  const id = sc.dodajOkret('bellator', { x: p[0] + odl, y: p[1], z: p[2], kurs: Math.PI, strona: 'piraci', ai: true });
  const cel = sc.okrety.find(o => o.id === id);
  sc.ai.rozkaz('wlacz', id, true);
  W.celeWskazane(g.id, [id]);
  if (tryb !== 'Yamato') W.salwaRakiet(g.id);
  const startBaterii = tryb === 'Yamato' ? 0 : tryb === 'Cruise + Yamato' ? Math.round(2 / DT) : Infinity;

  // Okno rakiet obejmuje dolot i osiadanie uszkodzeń. Yamato strzela do wraku lub limitu.
  const limit = Math.round((tryb === 'Cruise' ? 12 : 45) / DT);
  let k = 0, rakiety = 0, pociski = 0, salwy = 0, ostatni = -Infinity, pierwsze = null;
  while (k < limit && !cel.zniszczony && !g.zniszczony) {
    if (k === startBaterii) W.autoGrup(g.id, 1 << GRUPY.BATERIA);
    sc.krok();
    k++;
    for (let i = 0; i < W.nStrzalow; i++) {
      const o = i * ZD_STRZAL;
      if (W.strzaly[o + 9] !== yamato || W.strzaly[o + 10] !== g.id) continue;
      if (k - ostatni > przerwa) salwy++;
      ostatni = k;
    }
    for (let i = 0; i < W.nTrafien; i++) {
      const o = i * ZD_TRAF;
      if (W.trafienia[o + 13] !== g.id || W.trafienia[o + 10] !== id) continue;
      if (W.trafienia[o + 9] === cruise) rakiety++;
      else if (W.trafienia[o + 9] === yamato) pociski++;
      else continue;
      pierwsze ??= k;
    }
  }
  return {
    dystans: odl, ogień: tryb, 'salwy Yamato': salwy, 'traf. Cruise': rakiety, 'traf. Yamato': pociski,
    oderwane: cel.stan.licz.oderwane,
    'kadłub %': Math.round(100 * cel.wn.kadlub), 'reaktor %': Math.round(100 * cel.wn.hp / cel.wn.hpMax),
    'do wraku [s]': cel.zniszczony ? +(k * DT).toFixed(2) : null,
    'od trafienia [s]': cel.zniszczony && pierwsze ? +((k - pierwsze) * DT).toFixed(2) : null,
    wynik: cel.wrakPowod || (g.zniszczony ? 'Atlas zniszczony' : 'Bellator działa')
  };
}

const wyniki = [];
for (const odl of odleglosci) {
  if (!(odl > 0 && Number.isFinite(odl))) throw Error('Podaj dodatnie odległości w jednostkach gry.');
  for (const tryb of ['Cruise', 'Yamato', 'Cruise + Yamato']) wyniki.push(await pojedynek(odl, tryb));
}
console.table(wyniki);
