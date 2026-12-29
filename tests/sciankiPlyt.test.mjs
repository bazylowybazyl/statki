// Ścianki cięcia płyt we wszystkich okrętach (`scripts/scianki-plyt.mjs`, reguła `okrety-glb`): zwykły podział niepłaskiego wielokąta daje
// kliny wystające z gładkiej blachy — trójkąty odwrócone od swojej normalnej o ponad 60°. Test mierzy ich łączne pole.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { MODELE_SZKIELETU } from '../src/okrety-szkielet/modele.js';
import { daneModelu } from './helpers/aiScena.mjs';

// [j.²]; bez naprawy: Atlas 772 tys., supercapital Marsa 1329 tys., pancernik Marsa 134 tys., Iron Skull 57 tys., Bellator 37 tys.,
// Hasta 7,1 tys., Custos 1,7 tys. Reszta pola to zaokrąglone części okrętów TN (gładkie normalne) i ściany wzięte wprost z modelu.
// Augusta (powierzchnia dziesięć razy większa niż Aquila): 276 tys. to ciemne, zaokrąglone dna dolin obu reaktorów, blachy mają 14 tys.
const LIMIT = { atlas: 6000, 'supercapital-tn': 1500, 'augusta-tn': 300000, 'pancernik-tn': 200, 'niszczyciel-tn': 25, 'fregata-tn': 20,
  'supercapital-mars': 22000, 'pancernik-mars': 500, 'niszczyciel-mars': 32000, 'fregata-mars': 8500, bellator: 16000, hasta: 2500, custos: 700, frachtowiec: 800, 'iron-skull': 500 };

for (const [klucz, limit] of Object.entries(LIMIT)) {
  const brak = !existsSync(`.${MODELE_SZKIELETU[klucz].kat}/plyty.json`);
  test(`${klucz}: ścianki cięcia nie przechodzą przez blachę`, { skip: brak }, async () => {
    let pole = 0;
    for (const { pos, nor, idx } of (await daneModelu(klucz)).glb.partie) {
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
        if (l > 0.02 && Math.min(x * nor[a] + y * nor[a + 1] + z * nor[a + 2], x * nor[b] + y * nor[b + 1] + z * nor[b + 2], x * nor[c] + y * nor[c + 1] + z * nor[c + 2]) < l / 2) pole += l / 2;
      }
    }
    assert.ok(pole < limit, `kliny ${pole.toFixed(0)} j.² (limit ${limit}) — po eksporcie płyt puść scripts/scianki-plyt.mjs`);
  });
}
