// Demo statków 3D: kolejność rysowania warstw (2026-12-08, koszt zbliżenia) — wnętrze (rdzeń, szkielet, systemy) po
// pancerzu, detalu i emisji, żeby zasłonięte wnętrze odpadało testem głębi przed cieniowaniem; tryb 'dawna' — bez grup.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { kolejnoscWarstwy, ustawKolejnosc, KOLEJNOSC_WNETRZA, WARSTWY_DOMYSLNE } from '../dema/statki-3d/obraz/okret.js';

test('kolejność warstw: wnętrze po powłoce, przełącznik „dawna” i z powrotem', () => {
  assert.equal(ustawKolejnosc('warstwy'), 'warstwy');
  for (const w of WARSTWY_DOMYSLNE) {
    const wn = w === 'rdzen' || w === 'szkielet' || w === 'systemy';
    assert.equal(kolejnoscWarstwy(w), wn ? 1 : 0, w);
    assert.equal(KOLEJNOSC_WNETRZA[w] || 0, wn ? 1 : 0);
  }
  const scena = new THREE.Scene();
  const m = (w) => { const s = new THREE.Mesh(new THREE.BufferGeometry()); s.userData.warstwa = w; s.renderOrder = kolejnoscWarstwy(w); scena.add(s); return s; };
  const pan = m('pancerz'), szk = m('szkielet'), inny = new THREE.Mesh(new THREE.BufferGeometry());
  inny.renderOrder = 12; scena.add(inny);
  assert.equal(ustawKolejnosc('dawna', scena), 'dawna');
  assert.equal(szk.renderOrder, 0); assert.equal(pan.renderOrder, 0); assert.equal(inny.renderOrder, 12, 'pył / iskry bez zmian');
  assert.equal(ustawKolejnosc('warstwy', scena), 'warstwy');
  assert.equal(szk.renderOrder, 1); assert.equal(pan.renderOrder, 0); assert.equal(inny.renderOrder, 12);
});

test('siatki warstw, kopie wraków, odłamki i bryły dostają kolejność przy tworzeniu (okret.js, bryla.js)', async () => {
  const { readFileSync } = await import('node:fs');
  const ok = readFileSync(new URL('../dema/statki-3d/obraz/okret.js', import.meta.url), 'utf8');
  for (const re of [/siatka\.renderOrder = kolejnoscWarstwy\(k\.warstwa\)/, /kopia\.renderOrder = kolejnoscWarstwy/, /odl\.renderOrder = kolejnoscWarstwy/,
    /b\.renderOrder = kolejnoscWarstwy/, /s\.renderOrder = kolejnoscWarstwy\(w\.userData\.warstwa\)/]) assert.match(ok, re);
  assert.match(readFileSync(new URL('../dema/statki-3d/obraz/bryla.js', import.meta.url), 'utf8'), /s\.renderOrder = kolejnoscWarstwy\(w\.userData\.warstwa\)/);
  assert.match(readFileSync(new URL('../dema/statki-3d.js', import.meta.url), 'utf8'), /kolejnosc\(tryb = 'warstwy'\) \{ return ustawKolejnosc\(tryb, scena\.scena\); \}/);
});
