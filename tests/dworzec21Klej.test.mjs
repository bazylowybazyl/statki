// Dworce ringu w grze: przełącznik i miejsca startu (src/gra/dworzec/stanDworca.js). Czysta część kleju; obraz sprawdza dworzec21Obraz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { DWORCE_21, dworce21 } from '../src/game/dworzec21/miejsca21.js';
import { PODEJSCIA_DWORCOW, PRZELACZNIK_DWORCOW, dworceWlaczone, dworzecZKanalu, kadrOka, zDworcami } from '../src/gra/dworzec/stanDworca.js';
import { prowadzonePodejscie } from '../src/gra/stocznia/kadrRingu.js';

const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }, plan = planOrbity21({ x: 3e6, y: -2e6, R: 6371000 }, { x: 5.9e7, y: 2.4e7 }, HALA), o = plan.orbita, uklad = () => ({ srodekRingu: plan.srodek, droga: { orbita: o }, punkty: { podejscia: { BRAMA: {} } } });
const rejestr = (v) => { const m = new Map(); return { ma: (id) => m.has(id), wartosc: (id) => m.get(id), dodaj: (w) => { m.set(w.id, v ?? w.domyslna); return m.get(w.id); }, m }; }, LISTA = { id: 'podejscieC', opcje: [{ wartosc: 'BRAMA', etykieta: 'x' }] };

test('przełącznik: domyślnie włączony, przeładowuje grę, drugi moduł pyta o ten sam wpis', () => {
  const R = rejestr(); assert.equal(dworceWlaczone(R), true); assert.equal(R.m.size, 1); assert.equal(dworceWlaczone(R), true); assert.equal(R.m.size, 1); assert.equal(PRZELACZNIK_DWORCOW.tryb, 'przeladuj'); assert.equal(dworceWlaczone(null), false);
});

test('miejsca startu: przy każdym dworcu, na osi kanału przed nim albo z ujęciem; bez dworców lista się nie zmienia', () => {
  const u = uklad(), { lista, kadry } = zDworcami(LISTA, u, rejestr()); assert.equal(lista.opcje.length, 1 + PODEJSCIA_DWORCOW.length); assert.equal(LISTA.opcje.length, 1);
  assert.deepEqual([...new Set(PODEJSCIA_DWORCOW.map((p) => p.dworzec))].sort(), DWORCE_21.map((d) => d.id).sort());
  for (const p of PODEJSCIA_DWORCOW) {
    const q = u.punkty.podejscia[p.id], d = dworce21(o).find((x) => x.id === p.dworzec), dx = q.x - plan.srodek.x, dy = q.y - plan.srodek.y, s = (o.kat - Math.atan2(dy, dx)) * o.r, ds = s - (d.od + d.do) / 2, bliski = ds - o.obwod * Math.round(ds / o.obwod);
    assert.ok(Math.abs(bliski) < d.dl / 2 + 6000, `${p.id}: ${bliski | 0} m od środka`); assert.ok(p.oko ? kadry[p.id] : !kadry[p.id]);
    if (!p.oko) { assert.ok(Math.abs(Math.hypot(dx, dy) - o.r) < 1 && q.z === 0 && bliski < -d.dl / 2); assert.ok(prowadzonePodejscie({ tryb: 'auto' }, p.id) && dworzecZKanalu(p.id)); } else assert.ok(!prowadzonePodejscie({ tryb: 'auto' }, p.id));
  }
  const w = uklad(), bez = zDworcami(LISTA, w, rejestr('wyl')); assert.equal(bez.lista, LISTA); assert.deepEqual(Object.keys(w.punkty.podejscia), ['BRAMA']);
});

test('kadr z oka i celu: kąt od pionu, obrót od kursu i wysokość kadru oddają te same punkty', () => {
  const oko = [-2400, 700, 1034], cel = [-100, -1650, -766], k = kadrOka(oko, cel), R = Math.PI / 180, dl = k.wysokosc / (2 * Math.tan(25 * R)), v = [Math.sin(k.kat * R) * Math.cos(k.obrot * R), Math.sin(k.kat * R) * Math.sin(k.obrot * R), -Math.cos(k.kat * R)];
  [k.wzdluz, k.bok, k.nad].forEach((c, i) => { assert.equal(c, cel[i]); assert.ok(Math.abs(c - v[i] * dl - oko[i]) < 1e-6); });
});
