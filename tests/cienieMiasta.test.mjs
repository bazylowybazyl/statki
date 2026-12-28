// Cienie ludzi, robotów i aut na ziemi miasta: liczone wzorem na białym materiale, a czarne zawsze, także pod lampą i przy pożarze. Prawdziwy kod karty w Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { Fn, diffuseColor, vec3, vec4 } from 'three/tsl';
import { polaczZestawy, rozlozModele, utworzPojazdy } from '../dema/pojazdy-miasta/pojazdy3D.js';
import { REKORD, SW } from '../dema/pojazdy-miasta/dane.js';
import { przygotujPostacie } from '../dema/budowa-miasta/piesiDane.js';
import { utworzPieszych3D } from '../dema/budowa-miasta/piesi3D.js';
import { CZYNNOSC, GDZIE_JEST, utworzBufor, wpisz, zajmij } from '../src/game/cityBuilder/agenciBufor.js';
import { GRUPA, KLASA, MODEL_LUDZI } from '../src/game/cityBuilder/agenciLiczby.js';
import * as RYS from './helpers/swiatlaProbne.mjs';

const bajty = (p) => { const b = readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, KAT = 'dema/pojazdy-miasta/modele/', zestaw = (n) => rozlozModele(JSON.parse(readFileSync(KAT + n + '.json', 'utf8')), bajty(KAT + n + '.bin'));
const SLONCE = [-6, 2, 7], kamera = () => { const k = new THREE.PerspectiveCamera(40, 16 / 9, 0.3, 900); k.up.set(0, 0, 1); k.position.set(0, -16, 12); k.lookAt(0, 0, 0); k.updateMatrixWorld(); return k; };

/** Piksele cienia na siatce 24 × 24 prostokąta egzemplarza 0. `lampa` — światło dokładane przez gospodarza planety, tak jak w `owin` (`naPlanecie.js`). */
function piksele(siatka, lampa) {
  const m = siatka.material, bylo = m.outputNode, k = kamera(), slo = new THREE.DirectionalLight(0xffffff, 3), L = []; slo.position.set(...SLONCE); new THREE.Scene().add(slo, siatka.parent); siatka.visible = true;
  if (lampa) m.outputNode = Fn(() => { const w = vec4(bylo).toVar(); w.rgb.addAssign(diffuseColor.rgb.mul(vec3(...lampa))); return w; })();
  const b = RYS.zbuduj(siatka, { kamera: k, swiatla: [slo] }), O = RYS.srodowisko(b, k, {}, siatka.matrixWorld), rog = RYS.wierzcholki(b, O), piksel = RYS.piksele(b, O); m.outputNode = bylo;
  Object.values(O.uniformy).find((q) => q?.isVector3 && q.lengthSq() === 0)?.copy(slo.position);      // położenie światła wpisuje dopiero prawdziwy rysunek
  for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) L.push(piksel(0, 0, rog({ position: [i / 23 - 0.5, j / 23 - 0.5, 0], normal: [0, 0, 1] }, 0).v)); return L;
}

test('cień człowieka, robota i auta jest czarny, a dołożone światło lampy ani ognia nie zmienia go wcale', () => {
  const poj = (nazwa) => { const p = utworzPojazdy({ modele: polaczZestawy(zestaw('pojazdy'), zestaw('roboty')), pojemnosc: 2 }); p.ustawSlonce(...SLONCE, 0.02); p.dodaj(nazwa, { swiatla: SW.pozycyjne }); for (let i = 0; i < REKORD; i++) p.gpu[i] = p.rek[i]; return p; };
  const B = utworzBufor(2), ludzie = utworzPieszych3D({ postacie: przygotujPostacie(bajty('assets/ludzie/postacie.bin')), pojemnosc: 2 }), i = zajmij(B, { klasa: KLASA.pieszy, grupa: GRUPA.ludzie, cel: 0, model: MODEL_LUDZI + 3, ziarno: 12345, numer: 7 });
  wpisz(B, i, GDZIE_JEST.chodnik, 0, 0, NaN, 0, 0, CZYNNOSC.stoi, 0); ludzie.klatka(B, { a: 1, kamera: kamera(), slonce: { x: SLONCE[0], y: SLONCE[1], z: SLONCE[2], moc: 0.02 } });
  for (const [kto, siatka] of [['człowiek', ludzie.cienie], ['robot', poj('pierscien').sladR], ['auto', poj('rodzinny').slad]]) {
    const bez = piksele(siatka, null), przyOgniu = piksele(siatka, [2.4, 0.9, 0.2]), naj = Math.max(...bez.map((q) => q[3])); assert.ok(naj > 0.5, `${kto}: cień jest, najciemniej ${naj.toFixed(2)}`);
    for (let n = 0; n < bez.length; n++) { assert.deepEqual(przyOgniu[n].slice(0, 3), [0, 0, 0], `${kto}: cień świeci ${przyOgniu[n]}`); assert.equal(przyOgniu[n][3], bez[n][3], `${kto}: ciemność cienia`); }
  }
});
