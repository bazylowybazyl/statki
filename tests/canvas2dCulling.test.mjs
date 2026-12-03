import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// Warstwa 2D rysowała bez cullingu: pętla po pociskach leciała po WSZYSTKICH
// pociskach świata (walki NPC vs NPC po drugiej stronie mapy też), a budżet
// MAX_PARTICLES_DRAW konsumowały cząstki spoza kadru — przez co wycinane były te
// widoczne. Do tego każde rzutowanie alokowało dwa obiekty (wynik + viewport).

const VW = 1000;
const VH = 800;

function installFakeWindow() {
  const prev = globalThis.window;
  const worldToScreenInto = (wx, wy, cam, out) => {
    const z = cam?.zoom || 1;
    out.x = (wx - (cam?.x || 0)) * z + VW / 2;
    out.y = (wy - (cam?.y || 0)) * z + VH / 2;
    return out;
  };
  globalThis.window = {
    W: VW,
    H: VH,
    worldToScreenInto,
    worldToScreen: (wx, wy, cam) => worldToScreenInto(wx, wy, cam, { x: 0, y: 0 })
  };
  return () => { globalThis.window = prev; };
}

function makeCtx() {
  const rec = { ops: 0, gradients: 0, canvas: { width: VW, height: VH } };
  const noop = () => { rec.ops++; };
  for (const m of [
    'save', 'restore', 'translate', 'rotate', 'beginPath', 'moveTo', 'lineTo',
    'closePath', 'fill', 'stroke', 'arc', 'fillRect', 'roundRect', 'setTransform'
  ]) rec[m] = noop;
  const grad = { addColorStop() {} };
  rec.createLinearGradient = () => { rec.ops++; rec.gradients++; return grad; };
  rec.createRadialGradient = () => { rec.ops++; rec.gradients++; return grad; };
  // save/restore same w sobie nie znaczą "narysowano" — liczymy je osobno.
  rec.save = () => {};
  rec.restore = () => {};
  return rec;
}

const CAM = { x: 0, y: 0, zoom: 1 };

// Cząstki i pociski kanwy (CanvasVFX: budżet cząstek, culling pocisków) usunięte z kanwą 2D (czyszczenie po 2D,
// 2026-12-03) — rysuje je 3D (WeaponFx).

test('rzutowanie świat→ekran nie alokuje viewportu', () => {
  // getViewportForCamera było wołane raz na KAŻDE rzutowanie i za każdym razem
  // zwracało świeży obiekt — drugie tyle śmieci co sam wynik.
  assert.match(
    indexHtml,
    /const _vpScratch = \{ x: 0, y: 0, w: 0, h: 0 \};/,
    'viewport musi iść przez scratch'
  );
  assert.doesNotMatch(
    indexHtml,
    /return \{ x: vpX, y: vpY, w: vpW, h: vpH \};/,
    'stara alokująca wersja nie może wrócić'
  );

  // Wariant bez alokacji dla gorących pętli; worldToScreen ZOSTAJE alokujący,
  // bo część wołających trzyma dwa wyniki naraz.
  // Gra 3D: opcjonalna wysokość punktu (wz) — rzut przez kamerę 3D (View3D) w trybie free3d.
  assert.match(indexHtml, /function worldToScreenInto\(wx, wy, cam, out, wz = 0\)/);
  assert.match(indexHtml, /window\.worldToScreenInto = worldToScreenInto;/);
  assert.match(
    indexHtml,
    /function worldToScreen\(wx, wy, cam, wz = 0\) \{\s*\n\s*return worldToScreenInto\(wx, wy, cam, \{ x: 0, y: 0 \}, wz\);/,
    'worldToScreen musi iść przez wspólną ścieżkę'
  );
});
