// Worker tylko obrazu. Zwraca plan spakowany w kolejności komórek, bez danych gry.
import katalog from './katalog.json' with { type: 'json' };
import { planTerraNova } from './plan.js';
import { utworzGrunt } from './grunt.js';
import { kwartaly } from './kwartaly.js';
import { poleTerenu, rozpakujTeren } from './teren.js';

self.onmessage = ({ data }) => {
  const start = performance.now();
  const wysokosci = rozpakujTeren(data.raw, data.w, data.h);
  const { teren, wolne } = poleTerenu({ ...data, wysokosci });
  const opcje = { L: data.L, W: data.W, sektory: data.sektory, katalog, teren, wolne };
  const k = kwartaly({ ...opcje, dachy: data.dachy });
  const grunt = utworzGrunt({ ...opcje, bryla: k.bryla });
  const indeks = planTerraNova({ ...opcje, emituj(o) {
    if (o.typ === 'dom') k.dom(o);
    grunt(o);
  } });
  grunt.zamknij(indeks);
  const p = k.zamknij();
  p.stat.generowanieMs = Math.round(performance.now() - start);
  self.postMessage(p, [p.mapa.buffer, p.indeks.buffer, p.dane.buffer, p.cienie.dane.buffer]);
};
