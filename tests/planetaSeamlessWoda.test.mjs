import test from 'node:test';
import assert from 'node:assert/strict';
import { DRAIN_CODE_STEP, drainFlowEncode } from '../src/3d/planetGen/planetGenDrainage.js';
import { dalej, naRzece } from '../dema/planeta-seamless/dorzecza.js';
import { TAU, przygotujPole, probka, doRzeki } from '../dema/planeta-seamless/pole.js';
import { FALE, parametryFal, ustawFale } from '../dema/planeta-seamless/woda.js';

const w = 64, h = 32, R = 5675000, i = 16 * w + w - 3;
const d = { width: w, height: h, data: new Uint8Array(4 * w * h), heightM: new Int16Array(w * h).fill(460),
  temp: new Uint8Array(w * h).fill(205), moist: new Uint8Array(w * h).fill(166) };
function wezel(j, z, q, dx, dy) {
  d.heightM[j] = z;
  d.data[4 * j] = (5 + dx + 3 * dy) * DRAIN_CODE_STEP;
  d.data[4 * j + 1] = drainFlowEncode(q);
}
const j = 16 * w;
wezel(i, 3250, 1, 1, 0);
wezel(i + 1, 900, 12, 1, 0);
wezel(i + 2, 330, 32, 1, 0);
wezel(j, 640, 140, 0, 1); // Próg ponad dnem niecki i zakręt na szwie.
wezel(j - w, 1720, 115, 0, 1);
wezel(j + w, 190, 580, 1, 0);
d.heightM[j + w + 1] = -320;
const p = przygotujPole(d, R, 21);
const naOsi = (k, t, skala = 0) => {
  const { lon, lat } = naRzece(p, k, t);
  return probka(p, lon, lat, {}, skala);
};

test('wąski potok schodzi z gór przez próg, łączy się z dopływem i wpada do morza', () => {
  const droga = [i, i + 1, i + 2, j, j + w];
  assert.ok(naOsi(i, 0).h > 3000 && naOsi(i, 0).zrodlo === 1);
  assert.equal(dalej(p, i + 2), j);
  assert.ok(p.poziomy[j] < p.poziomy[i + 2]);
  assert.ok(p.rzeki[4 * i + 2] < p.rzeki[4 * j + 2]);
  assert.equal(naOsi(j - w, 1).h, naOsi(j, 0).h);
  let z = Infinity;
  for (const k of droga) for (let b = 0; b <= 200; b++) {
    const s = naOsi(k, b / 200);
    assert.ok(s.rzeka < 0 && s.spadek >= 0);
    assert.ok(s.h <= z + 1e-6, 'odcinek ' + k + ', próbka ' + b);
    assert.equal(s.h, naOsi(k, b / 200, 12500).h);
    z = s.h;
  }
  assert.equal(z, 0);
  assert.ok(naOsi(j + w, 1).teren < 0);
});

test('kierunek przepływu jest styczny do falującego koryta, także przez południk 0°', () => {
  for (const k of [i, i + 2, j, j + w]) for (const t of [0.24, 0.48, 0.63, 0.86]) {
    const a = naRzece(p, k, t - 1e-6), b = naRzece(p, k, t + 1e-6);
    const { lon, lat } = naRzece(p, k, t);
    const s = probka(p, lon, lat);
    const x = (b.lon - a.lon) * Math.cos(lat), y = b.lat - a.lat;
    assert.ok((s.nurtE * x + s.nurtN * y) / Math.sqrt(x * x + y * y) > 0.99999);
    assert.ok(Math.abs(s.h - probka(p, lon - TAU, lat).h) < 1e-6);
    assert.ok(Math.abs(s.brt - doRzeki(p, lon / TAU * w - 0.5, (lat / Math.PI + 0.5) * h - 0.5)) < 1e-8);
  }
});

test('grzbiety fali są stałe w przestrzeni planety przy zmianie bazy i płyną z czasem', () => {
  const a = parametryFal(), b = parametryFal(), c = parametryFal();
  const s = { x: -4132550.37, y: 624318.83, z: 2815531.37 };
  ustawFale(a, s, 183.14);
  ustawFale(b, { x: s.x + 98, y: s.y - 78, z: s.z + 11 }, 183.14);
  ustawFale(c, s, 183.24);
  let sufit = 0;
  FALE.forEach(([l, amp, x, y, z], n) => {
    const fala = b.fazy[n].value - TAU * (98 * x - 78 * y + 11 * z) / l;
    assert.ok(Math.abs(Math.cos(fala) - Math.cos(a.fazy[n].value)) < 1e-7);
    assert.notEqual(a.fazy[n].value, c.fazy[n].value);
    sufit += amp * 1.155;
  });
  assert.ok(sufit > 1 && sufit < 2, 'nawet złożony szczyt pozostaje niżej niż oko kamery');
});
