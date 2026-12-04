// Tekstury budowli łączonych z generatora (dema/budynki-miasta/lz/, umowa ccg-2): każdy model ze spisu ma trzy wpisy
// tekstur w JSON-ie, pliki istnieją i mają zapisany rozmiar; KTX2 czyta czytnik `ktx2bc.js` (format, przestrzeń barw,
// wymiar, poziomy i bajty na GPU zgodne z JSON-em; pomijanie najwyższego poziomu bez rozpakowania; uszkodzony plik → błąd).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three/webgpu';
import { teksturaZKtx2, bajtyTeksturySkompresowanej, maksPominiecia, FORMATY_BC } from '../dema/budynki-miasta/ktx2bc.js';

const KATALOG = join(dirname(fileURLToPath(import.meta.url)), '..', 'dema', 'budynki-miasta', 'lz');
const spis = JSON.parse(readFileSync(join(KATALOG, 'spis.json'), 'utf8'));
const RODZAJE = ['albedo', 'emisja', 'orm'];
/** Pole `format` JSON-a → oczekiwany format three i przestrzeń barw. */
const OCZEKIWANE = Object.fromEntries(Object.values(FORMATY_BC).map((o) => [o.nazwa, o]));
const bufor = (sciezka) => { const b = readFileSync(sciezka); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

test('spis lz ma modele', () => {
  assert.ok(Array.isArray(spis.modele) && spis.modele.length >= 1, 'spis bez modeli');
});

for (const m of spis.modele) {
  test(`${m.nazwa}: JSON, trzy tekstury, pliki i odczyt KTX2`, async () => {
    const sciezkaJson = join(KATALOG, `${m.nazwa}.json`);
    assert.ok(existsSync(sciezkaJson), `brak ${m.nazwa}.json`);
    const raport = JSON.parse(readFileSync(sciezkaJson, 'utf8'));
    for (const rodzaj of RODZAJE) {
      const w = raport.tekstury?.[rodzaj];
      assert.ok(w && typeof w.plik === 'string', `${m.nazwa}: brak wpisu tekstury ${rodzaj}`);
      const sciezka = join(KATALOG, w.plik);
      assert.ok(existsSync(sciezka), `${m.nazwa}: brak pliku ${w.plik}`);
      assert.equal(statSync(sciezka).size, w.bajty, `${w.plik}: rozmiar pliku ≠ bajty z JSON-a`);
      if (!/\.ktx2$/i.test(w.plik)) continue;

      const o = OCZEKIWANE[w.format];
      assert.ok(o, `${w.plik}: nieznany format „${w.format}”`);
      const t = await teksturaZKtx2(bufor(sciezka));
      assert.ok(t.isCompressedTexture, `${w.plik}: nie CompressedTexture`);
      assert.equal(t.format, o.format, `${w.plik}: format three`);
      assert.equal(t.colorSpace, o.przestrzen, `${w.plik}: przestrzeń barw`);
      assert.deepEqual([t.image.width, t.image.height], w.rozmiar, `${w.plik}: wymiar`);
      assert.equal(t.mipmaps.length, w.poziomy, `${w.plik}: poziomy`);
      assert.equal(bajtyTeksturySkompresowanej(t), w.bajtyGpu, `${w.plik}: bajty na GPU`);
      const ost = t.mipmaps[t.mipmaps.length - 1];
      assert.deepEqual([ost.width, ost.height], [1, 1], `${w.plik}: ostatni poziom nie 1 × 1`);
      assert.equal(t.generateMipmaps, false);
      assert.equal(t.minFilter, THREE.LinearMipmapLinearFilter);

      const p = await teksturaZKtx2(bufor(sciezka), { pominPoziomy: 1 });
      assert.deepEqual([p.image.width, p.image.height], [w.rozmiar[0] / 2, w.rozmiar[1] / 2], `${w.plik}: wymiar po pominięciu poziomu`);
      assert.equal(p.mipmaps.length, w.poziomy - 1, `${w.plik}: poziomy po pominięciu`);
      assert.equal(p.mipmaps[0].data.byteLength, t.mipmaps[1].data.byteLength);
      assert.deepEqual(p.mipmaps[0].data.subarray(0, 64), t.mipmaps[1].data.subarray(0, 64), `${w.plik}: poziom 1 inny po pominięciu`);
    }
  });
}

test('pominięcie poziomów ograniczone: baza zostaje całymi blokami 4 × 4, co najmniej jeden poziom', async () => {
  assert.equal(maksPominiecia(4096, 4096, 13), 10);
  assert.equal(maksPominiecia(2048, 1024, 12), 8);
  assert.equal(maksPominiecia(4, 4, 3), 0);
  const m = spis.modele[0];
  const raport = JSON.parse(readFileSync(join(KATALOG, `${m.nazwa}.json`), 'utf8'));
  const w = raport.tekstury.orm;
  if (!/\.ktx2$/i.test(w.plik)) return;
  const t = await teksturaZKtx2(bufor(join(KATALOG, w.plik)), { pominPoziomy: 99 });
  assert.ok(t.mipmaps.length >= 1);
  assert.deepEqual([t.image.width, t.image.height], [4, 4]);
  assert.equal(t.minFilter, THREE.LinearMipmapLinearFilter);
  const zero = await teksturaZKtx2(bufor(join(KATALOG, w.plik)), { pominPoziomy: -3 });
  assert.equal(zero.mipmaps.length, w.poziomy);
});

test('uszkodzony bufor → błąd', async () => {
  const m = spis.modele[0];
  const raport = JSON.parse(readFileSync(join(KATALOG, `${m.nazwa}.json`), 'utf8'));
  const w = raport.tekstury.albedo;
  if (!/\.ktx2$/i.test(w.plik)) return;
  const dobry = new Uint8Array(bufor(join(KATALOG, w.plik)));
  // zły podpis pliku
  const zlyPodpis = dobry.slice(); zlyPodpis[1] ^= 0xff;
  await assert.rejects(teksturaZKtx2(zlyPodpis.buffer), /KTX2/);
  // obcięty plik (koniec danych poziomów)
  await assert.rejects(teksturaZKtx2(dobry.slice(0, Math.floor(dobry.length / 2)).buffer));
  // śmieci w danych najwyższego poziomu (ostatnie bajty pliku — poziom 0 leży na końcu)
  const smieci = dobry.slice(); for (let i = smieci.length - 4096; i < smieci.length; i++) smieci[i] = (i * 131) & 0xff;
  await assert.rejects(teksturaZKtx2(smieci.buffer));
  // pusty bufor
  await assert.rejects(teksturaZKtx2(new ArrayBuffer(0)));
});
