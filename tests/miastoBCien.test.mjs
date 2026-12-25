// Cień miasta Palma Nova po oddaniu kopii siatek (src/3d/miastoB/cienMiastaB.js, zestaw.js). Osobny plik: zwolnienie zabiera zestawowi
// wierzchołki, więc scena musi być własna.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kadrGry, scenaB } from '../scripts/miastoB-scena.mjs';
import { mapaCieniaB } from '../src/3d/miastoB/cienMiastaB.js';

const { z, uklad, W } = await scenaB();

test('cień po oddaniu kopii: nowy kierunek Słońca (F2) daje tę samą mapę co z kopiami, a po wysłaniu dane znów odchodzą', async () => {
  const C = mapaCieniaB(), k = kadrGry(uklad, 6000), S0 = W.slonce.value.clone(), rzut = () => Math.max(.14, W.slonce.value.z);
  const doKonca = () => { let n = 0; do z.klatka(k.oko, 10, k.widok); while (++n < 4000 && Math.hypot(C.uniform.value.x - W.slonce.value.x / rzut(), C.uniform.value.y - W.slonce.value.y / rzut()) > 1e-5); return n; };
  const S30 = S0.clone(); S30.z = Math.hypot(S0.x, S0.y) * Math.tan(Math.PI / 6); S30.normalize();
  W.slonce.value.copy(S30); assert.ok(doKonca() < 4000, 'z kopiami mapa się przelicza'); const wzor = C.dane.slice(); W.slonce.value.copy(S0); doKonca();
  z.zwolnij({ backend: { get: () => ({ buffer: {}, texture: {} }) } }); await new Promise((ok) => setTimeout(ok)); assert.ok(C.dane === null && C.tekstura.image.data === null, 'kopia nie odeszła');
  const v = C.tekstura.version; W.slonce.value.copy(S30); assert.ok(doKonca() < 4000, 'po oddaniu kopii mapa stoi w miejscu'); assert.ok(C.tekstura.version > v); let rozne = 0; for (let i = 0; i < wzor.length; i++) if (C.dane[i] !== wzor[i]) rozne++; assert.equal(rozne, 0, 'teksele inne niż z kopiami'); assert.ok(C.tekstura.image.data === C.dane);
  C.tekstura.onUpdate(C.tekstura); assert.ok(C.dane === null && C.tekstura.image.data === null); W.slonce.value.copy(S0);
});
