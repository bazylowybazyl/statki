// MATERIAŁY CITY BUILDERA NA RINGU. Barwy, okna, faktury i lampy liczą węzły buildera bez zmian (`materialTn.js`, `gruntMiasta3D.js`), a ten moduł podmienia im osie i światło.
// Builder zakłada, że „góra” to z sceny. Na ringu górą jest promień ku Ziemi, więc `overrideNodes` three daje jego węzłom położenie, normalną i kamerę w osiach dzielnicy.
// Światło: dzienna strona Ziemi w górze (`swiatloPlanety`), lampy, okna i odbicia z pola światła buildera (`swiatloMiasta.js`), powietrze jak w mieście wojskowym obok. Słońca nie ma.
import * as THREE from 'three/webgpu';
import { Fn, cameraWorldMatrix, clamp, diffuseColor, dot, float, max, min, mix, mul, normalView, normalWorld, normalize, overrideNodes, positionWorld, reflect, renderGroup, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { pozycjaWzglOka } from '../../3d/slonce/cienCial.js';
import { swiatloPlanety } from '../../3d/slonce/swiatloPlanety.js';
import { planetaWOdbiciu } from '../../3d/tor21/materialToru.js';
import { swiatloRingu } from '../../3d/ringStocznia/swiatloRingu.js';
import { wPowietrzu } from '../../3d/ringSzeroki/miasto/swiatlo.js';
import { utworzMaterialGruntu } from '../../3d/miasto/gruntMiasta3D.js';
import { materialTn } from '../../../dema/budowa-miasta/materialTn.js';
import { ustawNoweOkna, ustawSlonceSzkla } from '../../../dema/budowa-miasta/szkloMiasta.js';

const f3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; }, f1 = (w) => { const v = float(0).toVar(); v.assign(w); return v; };
/** Najjaśniejsze światło własne [HDR]: lampy i okna mają lekko świecić, a nie zalewać kadru. */
const SUFIT = 3.2;

/** `os` — macierz obrotu dzielnica → scena, `r` — promień posadzki, `poziom` — wysokość dzielnicy nad zerem lądu, `Umiasta` — uniformy miasta wojskowego, `swiatlo` — pole światła buildera. */
export function materialyDzielnicy({ os, r, poziom, Umiasta, swiatlo, rodzaje, ulica }) {
  const zMiasta = uniform(os.clone()).setGroup(renderGroup), doMiasta = uniform(os.clone().transpose()).setGroup(renderGroup), poz = varyingProperty('vec3', 'vDzielnica'), pion = vec3(os.elements[8], os.elements[9], os.elements[10]);
  const podmiana = [[positionWorld, () => poz], [normalWorld, () => normalize(cameraWorldMatrix.mul(vec4(normalView, 0)).xyz)], [cameraWorldMatrix, () => mul(doMiasta, cameraWorldMatrix)]], wOsiach = (w) => overrideNodes(podmiana, w);
  const wScenie = (v) => zMiasta.mul(vec4(v, 0)).xyz, powietrze = (kolor, P) => wPowietrzu(kolor, { P, U: Umiasta, z: poz.z.add(poziom), pion });
  const U = {
    uNoc: uniform(1), uOkna: uniform(.86), uZasilanie: uniform(1), nieboMiasta: { uHoryzont: uniform(new THREE.Color(.020, .028, .038)), uZenit: uniform(new THREE.Color(.012, .018, .028)) },
    // W szybach widać dzienną stronę Ziemi zamiast nieba. Kierunki przychodzą w osiach dzielnicy.
    szkloMiasta: { pozycja: poz, nieboKu: (R) => planetaWOdbiciu(wScenie(pozycjaWzglOka()), wScenie(R), float(.10)).add(vec3(.010, .015, .022)), powietrze: (k) => Fn(() => { const c = vec4(0).toVar(); c.assign(k); return vec4(powietrze(c.rgb, f3(wScenie(pozycjaWzglOka()))), c.a); })() }
  };
  ustawNoweOkna(true); ustawSlonceSzkla({ position: new THREE.Vector3(0, 0, 1), target: { position: new THREE.Vector3() }, color: new THREE.Color(0, 0, 0), intensity: 0 });

  /** Wierzchołek: miejsce z węzła buildera i ugięcie obręczy (dzielnica jest płaska, a posadzka obok zawija się o kilkanaście centymetrów). */
  const polozenie = (zrodlo) => Fn(() => { const p = vec3(0).toVar(); p.assign(zrodlo); p.z.addAssign(p.x.mul(p.x).mul(1 / (2 * r))); poz.assign(p); return p; })();
  /** Materiał oświetlony po naszemu z węzłów `m` buildera. `S` — odbiorca pola światła, `polysk` — czy liczyć odbicie Ziemi w gładkich ścianach. */
  function naRing(m, S, nazwa, polysk) {
    const w = new THREE.NodeMaterial(); Object.assign(w, { name: 'Próbna dzielnica: ' + nazwa, lights: false, fog: false, toneMapped: false, side: m.side });
    w.positionNode = polozenie(m.positionNode ?? vec3(0)); if (m.normalNode) w.normalNode = wOsiach(m.normalNode);
    const barwa = wOsiach(vec4(m.colorNode)), emisja = wOsiach(vec3(m.emissiveNode)), niebo = wOsiach(S.niebo), szorstko = m.roughnessNode ? wOsiach(float(m.roughnessNode)) : float(.8), metal = m.metalnessNode ? wOsiach(float(m.metalnessNode)) : float(0);
    w.colorNode = Fn(() => {
      const nw = f3(normalView), k = f3(barwa.rgb), P = f3(pozycjaWzglOka()), N = f3(normalize(cameraWorldMatrix.mul(vec4(nw, 0)).xyz)); diffuseColor.assign(vec4(k, 1)); const v = f1(niebo), mt = f1(metal), sz = f1(clamp(szorstko, .05, 1));
      const E = f3(swiatloPlanety(P, N).mul(v).mul(dot(N, pion).mul(.175).add(.825)).add(swiatloRingu().walka(N, P))), c = f3(k.mul(E).mul(mt.mul(.75).oneMinus()).add(S.dodaj(k)).add(min(emisja, vec3(SUFIT))));
      if (polysk) { const V = f3(normalize(P).negate()), nv = f1(clamp(dot(N, V), 0, 1)), x = f1(nv.oneMinus()), F = f3(mix(vec3(.04), k, mt).add(vec3(.96).mul(x.mul(x).mul(x).mul(x).mul(x)).mul(sz.oneMinus()))); c.addAssign(planetaWOdbiciu(P, reflect(V.negate(), N), sz.mul(1.1).add(.08)).mul(F).mul(sz.oneMinus()).mul(v)); }
      return vec4(max(powietrze(c, P), vec3(0)), 1);
    })(); return w;
  }

  const Tn = materialTn(U, { giecie: true }), dom = naRing(Tn, swiatlo.odbiorcy.miasto, 'domy', true);
  // Szyby z wnętrzem: przepis szkła gry zostaje, zmieniają się tylko osie. Alfy celu szkło nie rusza (`ustawMieszanieSzkla`).
  const Sz = materialTn(U, { giecie: true, druk: true, szyby: true }), szyby = Sz.clone(); szyby.name = 'Próbna dzielnica: szyby'; szyby.positionNode = polozenie(Sz.positionNode); szyby.fragmentNode = wOsiach(Sz.fragmentNode); szyby.fog = false; szyby.toneMapped = false;
  const G = utworzMaterialGruntu({ rodzaje, pozycja: poz, ulica }); G.U.uNoc.value = 1; G.U.uMocLatarn.value = 0;      // plamy latarń liczy pole światła
  const grunt = naRing(G.material, swiatlo.odbiorcy.ulica, 'ulice', false); return { U, G: G.U, dom, szyby, grunt, zMiasta, doMiasta, poz, naRing, wOsiach };
}
