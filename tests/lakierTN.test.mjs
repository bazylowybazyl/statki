import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { float, normalView, uniform } from 'three/tsl';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { ZasobyPlyt, WEKTORY_NA_MATERIAL } from '../src/3d/okretySzkielet/partia.js';
import { lakierTN } from '../src/3d/okretySzkielet/lakierTN.js';
import { zastosujSwiatloKadluba } from '../src/3d/okretySzkielet/swiatloKadluba.js';
import { cienCialUniforms as C } from '../src/3d/slonce/cienCial.js';
import { scenaKadluba, luminancja } from './helpers/pikselKadluba.mjs';

test('pula płyt oznacza tylko farby sześciu okrętów TN, także gdy inna frakcja używa tej samej farby', () => {
  const tn = ['atlas', 'augusta-tn', 'supercapital-tn', 'pancernik-tn', 'niszczyciel-tn', 'fregata-tn'];
  const z = new ZasobyPlyt({ obiekty: 1, wektoryPbr: 1024, nowyWyglad: true });
  assert.ok(z.material.useClearcoat);
  assert.equal(z.material.clearcoatNode, z.materialDawny.clearcoatNode);
  assert.notEqual(z.material.clearcoatNormalNode, z.material.normalNode);
  for (const k of Object.keys(MODELE_SZKIELETU)) {
    const materialy = tn.includes(k) ? parsujGlb(readFileSync('.' + plikiModelu(k).glb).buffer).json.materials
      : [{ name: 'TN • kosc' }, { name: 'atlasPancerz' }];
    const { baza } = z.pbrDla(k, materialy.map(material => ({ material })));
    const wybrane = materialy.filter((_, i) => z.atrPbr.array[4 * (baza + i * WEKTORY_NA_MATERIAL + 2) + 3]).map(m => m.name);
    if (!tn.includes(k)) assert.deepEqual(wybrane, [], k);
    else if (k === 'atlas') assert.deepEqual(wybrane.sort(), ['atlasPancerz', 'atlasPancerzCiemny', 'atlasPancerzJasny']);
    else {
      for (const n of ['TN • kosc', 'TN • kosc_c', 'TN • kosc_j', 'TN • pas']) assert.ok(wybrane.includes(n), k + ' ' + n);
      for (const n of wybrane) assert.match(n, /^TN • (kosc|popiel|piora|pas)(_[cj])?$/);
    }
  }
});

test('WGSL lakieru: ziarno trzyma się blachy, znika w oddaleniu, gładki połysk zostaje pod limitem światła', async () => {
  const S = await scenaKadluba({ slonce: [0, 0, 1] });
  const spocz = uniform(new Vector3()), pix = uniform(0.1), maska = uniform(1);
  const m = new MeshPhysicalNodeMaterial({ color: 0x888888 });
  m.normalNode = normalView;
  m.metalnessNode = float(0);
  m.roughnessNode = float(0.42);
  lakierTN(m, spocz, pix, maska);
  const piksel = S.material(zastosujSwiatloKadluba(m, { maskaKrawedzi: float(0) }));
  const probka = (x, y, skos = 0.065) => {
    spocz.value.set(x, y, -10);
    return luminancja(piksel([0, 0, -900], [0, skos, 1]));
  };
  const pas = () => Array.from({ length: 64 }, (_, i) => probka(i * 0.137 - 4, 1.3));
  const blisko = pas();
  assert.deepEqual(pas(), blisko);
  assert.ok(Math.max(...blisko) - Math.min(...blisko) > 0.01);
  assert.ok(probka(0, 0, 0) < 0.8, 'odbicie Słońca nie wypala płyty');
  pix.value = 1;
  const daleko = pas();
  assert.equal(new Set(daleko).size, 1);
  maska.value = 0;
  pix.value = 0.1;
  const bez = pas();
  assert.equal(new Set(bez).size, 1);
  assert.ok(daleko[0] > bez[0], 'bez widocznych drobinek powłoka nadal odbija światło');

  maska.value = 1;
  C.wlaczony.value = 1;
  C.slonce.value.set(0, 0, 1e6, 5e4);
  C.cialo[0].value.set(0, 0, 1e5, 4e4);
  C.zasieg[0].value.set(1e7, 2e7);
  try {
    assert.ok(Math.max(...pas()) < 1e-5, 'w pełnym cieniu lakier nie świeci');
    S.swiatla([[0, 0, -750, 960, 6, 5, 4]]);
    const blysk = probka(0, 0, 0);
    assert.ok(blysk > 0.1 && blysk < 0.9, 'odbicie trafienia podlega limitowi świateł walki');
  } finally { C.wlaczony.value = 0; }
});

test('WGSL poza farbą TN: płyta odbija Słońce i światła walki tak jak w materiale standardowym', async () => {
  const powierzchnia = async (m) => {
    const S = await scenaKadluba({ slonce: [0.4, 0.1, 1] });
    m.normalNode = normalView;
    m.metalnessNode = float(0.7);
    m.roughnessNode = float(0.28);
    if (m.isMeshPhysicalNodeMaterial) lakierTN(m, uniform(new Vector3(1, 2, 3)), float(0.1), uniform(0));
    return { piksel: S.material(zastosujSwiatloKadluba(m, { maskaKrawedzi: float(0) })), swiatla: S.swiatla };
  };
  const przed = await powierzchnia(new MeshStandardNodeMaterial({ color: 0x68434a }));
  const po = await powierzchnia(new MeshPhysicalNodeMaterial({ color: 0x68434a }));
  const p = [0, 0, -900];
  for (const lampy of [[], [[0, 30, -820, 960, 1, 5, 2]]]) {
    przed.swiatla(lampy);
    po.swiatla(lampy);
    for (const n of [[0, 0, 1], [0.2, 0.05, 1], [-1, 0, 0.1]]) {
      const a = przed.piksel(p, n), b = po.piksel(p, n);
      assert.ok(a.every((x, i) => Math.abs(x - b[i]) < 1e-6), `normalna ${n}, przed ${a}, po ${b}`);
    }
  }
});
