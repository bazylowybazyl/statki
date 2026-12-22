// Próba „Mars na silniku Planety 21” (dema/mars-proba): dane wejścia sceny planety z siatki wysokości.
// Siatka syntetyczna — plik z pomiarami MOLA leży poza gitem (`.tmp/planety/mars-21/`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { POZIOM_MORZA, R_MARSA, dopasujPole, lonSiatki, siatkaMarsa } from '../dema/mars-proba/dane.js';
import { przygotujPole } from '../src/game/planeta21/pole.js';
import { PLACE_T, decodeClimate } from '../src/data/formatTerenu.js';

const W = 256, H = 128, N = W * H;

// Niziny pod poziomem morza na północy, wyżyna 3 km na południu i jeden „wulkan” 20 km na równiku.
function siatka() {
  const bufor = new ArrayBuffer(3 * N), wys = new Int16Array(bufor, 0, N), szorst = new Uint8Array(bufor, 2 * N, N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, polnoc = y / (H - 1);
    const dx = x - 64, dy = y - 64, gora = Math.max(0, 1 - Math.hypot(dx, dy) / 10);
    wys[i] = Math.round((polnoc > 0.62 ? -5200 : 3000 - 6900 * Math.max(0, polnoc - 0.5) / 0.12) + 17000 * gora);
    szorst[i] = gora > 0 ? 120 : 8;
  }
  return { bufor, wys };
}

test('siatka Marsa: morze na −3900 m, wysokości z pomiaru po przejściu przez pole planety', () => {
  const { bufor, wys } = siatka();
  const d = siatkaMarsa(bufor, W, H);
  assert.equal(d.width, W);
  assert.equal(d.data.length, 4 * N);
  const p = przygotujPole(d, R_MARSA, 21);
  let najwiekszy = 0, lad = 0, morze = 0;
  for (let y = 4; y < H - 4; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, z = wys[i] - POZIOM_MORZA;
    if (z > 0) lad++; else morze++;
    // `przygotujPole` podnosi nadwyżkę ponad 1250 m o 35% — wejście ją z góry zmniejsza (zaokrąglenie Int16).
    if (z > 0 && p.suche[4 * i + 3] !== 255) najwiekszy = Math.max(najwiekszy, Math.abs(p.mapa[4 * i] - z));
  }
  assert.ok(lad > 0 && morze > 0, 'siatka ma ląd i morze');
  assert.ok(najwiekszy < 1.5, `wysokość pola = wysokość z pomiaru (odchyłka ${najwiekszy.toFixed(2)} m)`);
});

test('siatka Marsa: bez śniegu z samej wysokości, czapy tylko przy biegunach', () => {
  const { bufor, wys } = siatka();
  const d = siatkaMarsa(bufor, W, H), surowe = siatkaMarsa(bufor, W, H, { bezSnieguZWysokosci: false });
  const szczyt = 64 * W + 64, z = wys[szczyt] - POZIOM_MORZA;
  const t = decodeClimate(d.temp[szczyt], PLACE_T), t0 = decodeClimate(surowe.temp[szczyt], PLACE_T);
  // Materiał gruntu: klimat = temperatura − 0,00016 · (wysokość − wysokość sprzed wypiętrzenia); śnieg poniżej ~0,09.
  const wypietrzenie = z - (1250 + (z - 1250) / 1.35);
  assert.ok(t - 0.00016 * wypietrzenie > 0.6, 'szczyt po dopasowaniu zostaje ciepły');
  assert.ok(t0 - 0.00016 * wypietrzenie < 0.09, 'bez dopasowania szczyt wpada w śnieg');
  // Biegun południowy leży na wyżynie: liczy się klimat po odjęciu wypiętrzenia, jak w materiale.
  const zBieguna = wys[2 * W] - POZIOM_MORZA, wypBieguna = zBieguna - (1250 + (zBieguna - 1250) / 1.35);
  assert.ok(decodeClimate(d.temp[2 * W], PLACE_T) - 0.00016 * wypBieguna < -0.15, 'biegun poniżej progu czapy');
  assert.ok(decodeClimate(d.temp[(H - 3) * W], PLACE_T) < -0.15, 'biegun północny (morze) poniżej progu czapy');
  assert.ok(decodeClimate(d.temp[(H / 2) * W], PLACE_T) > 0.7, 'równik ciepły');
});

test('dopasowanie pola: suchy ląd staje się pustynią na każdej wysokości', () => {
  const { bufor } = siatka();
  const d = siatkaMarsa(bufor, W, H);
  const p = przygotujPole(d, R_MARSA, 21);
  const wyzyna = 4 * (20 * W + 200);            // 3 km nad areoidą, daleko od wody: scena sama jej nie wysusza
  const przed = p.suche[wyzyna];
  const wynik = dopasujPole(p, d.extra);
  assert.ok(wynik.sucheKomorki > 0);
  assert.ok(p.suche[wyzyna] > 200 && p.suche[wyzyna] >= przed, 'wyżyna sucha po dopasowaniu');
  assert.ok(p.mapa[wyzyna + 3] < 0.2, 'równina z pomiaru ma małą szorstkość mimo dużej wysokości');
  assert.ok(Math.abs(lonSiatki(-180)) < 1e-12 && Math.abs(lonSiatki(0) - Math.PI) < 1e-12, 'kolumna 0 = 180° W');
});
