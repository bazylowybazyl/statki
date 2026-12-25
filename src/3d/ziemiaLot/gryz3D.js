// Gryz Ziemi w prawdziwej skali: wycięcie w globie, chmurach i gruncie silnika Planety 21 oraz bryła wnętrza.
// Wielkość gryzu to jeden uniform, zmienia się w biegu bez przebudowy materiałów (`ustawRozmiar`).
//
// Osie: „generator” = układ `probka` i siatek kul (Y do bieguna północnego), „rama gryzu” = wschód, północ, C.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, bool, cos, dot, float, length, max, mix, positionLocal, positionView, sin, smoothstep, varying, varyingProperty, vec3, vec4, dFdx, dFdy } from 'three/tsl';
import { RAMA_GRYZU, wGryzie, zasiegGryzu } from '../../game/planeta21/ziemiaGryz.js';
import { earthBiteRadius, earthBiteRimRadius } from '../earthBiteShape.js';
import { EARTH_BITE } from '../../data/earthBite.js';
import { probka } from '../../game/planeta21/pole.js';
import { BRZEG_PROBEK, KOLUMNY, SOL_PLYTY, WIERSZE, odKrawedzi, osmalenie, powietrzeGryzu, uniformyGryzu, wRamieGryzu, zajechanaBarwa } from './ksztaltTSL.js';
import { niezmiennaPozycja } from '../okretySzkielet/glebiaKadluba.js';
import { wnetrzeGryzu } from './wnetrze3D.js';

const { C, E, N } = RAMA_GRYZU, TAU = Math.PI * 2;
const PORCJA = 256;                         // wysokości krawędzi liczonych w jednej klatce, ok. 1 ms
const il = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;

export function utworzGryz(pole) {
  const R = pole.R, g = uniformyGryzu(R, pole.noise);
  g.osE.value.fromArray(E); g.osN.value.fromArray(N); g.osC.value.fromArray(C);
  const wnetrze = wnetrzeGryzu(g);
  const rama = new THREE.Matrix4().makeBasis(new THREE.Vector3(...E), new THREE.Vector3(...N), new THREE.Vector3(...C));
  const widokSceny = new THREE.Matrix4();
  const s = {}, wPunkcie = {}, stan = { h: 0, r: 0, beta: 0, wewnatrz: false, odleglosc: 0 };
  const dane = g.brzeg.image.data, noweOkno = new Float32Array(BRZEG_PROBEK);
  // Okno, do którego dążymy (połowa szerokości 0 = żadne), i ile jego próbek jest już policzonych.
  let b = 0, celPhi = 0, celPol = 0, celSkala = 0, policzone = BRZEG_PROBEK;

  // Wysokość terenu na krawędzi w azymucie φ. Punkt krawędzi szukany razem z rzeźbą ściany.
  function brzegGruntu(phi, skala) {
    const cp = Math.cos(phi), sp = Math.sin(phi);
    let r = earthBiteRimRadius(phi, EARTH_BITE, b);
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < 3; i++) {
      const kat = 2 * Math.asin(Math.min(1, r / 2)), si = Math.sin(kat), co = Math.cos(kat);
      x = co * C[0] + si * (cp * E[0] + sp * N[0]);
      y = co * C[1] + si * (cp * E[1] + sp * N[1]);
      z = co * C[2] + si * (cp * E[2] + sp * N[2]);
      if (i < 2) r = wGryzie(pole.noise, b, x * R, y * R, z * R, wPunkcie, R, skala).beta / R;
    }
    probka(pole, Math.atan2(z, -x), Math.asin(y), s, skala);
    return s.h;
  }
  function wypelnij(cel, srodek, pol, skala, pierwsza, ile) {
    for (let i = pierwsza; i < pierwsza + ile; i++) cel[i] = brzegGruntu(srodek + (2 * (i + 0.5) / BRZEG_PROBEK - 1) * pol, skala);
  }
  function obwod(pierwsza = 0, ile = BRZEG_PROBEK) {
    wypelnij(dane, Math.PI, Math.PI, 3000, pierwsza, ile);
    g.brzeg.needsUpdate = true;
  }
  function bezOkna() { celPol = 0; policzone = BRZEG_PROBEK; g.okno.value.set(0, 0, 0, 0); }

  function ustawRozmiar(nowy) {
    if (nowy === b) return;
    b = pole.gryz = nowy;
    g.b.value = b;
    g.kres.value = zasiegGryzu(b, R) / R;
    bezOkna();
    if (pole.mapa) obwod();
  }
  /** Pole dostało dane po zbudowaniu gryzu (układ dużych planet): wysokości całej krawędzi porcjami. */
  async function wczytaj(nastepna) {
    bezOkna();
    for (let i = 0; i < BRZEG_PROBEK; i += PORCJA) { await nastepna(); obwod(i, PORCJA); }
  }

  /**
   * Okno dokładnych wysokości krawędzi idzie za kamerą, gdy odejdzie o jedną trzecią jego szerokości. Liczy się po porcji
   * na klatkę (całe naraz to 13–38 ms), a do tego czasu rysuje się poprzednie. Zaczęte kończymy, dopóki kamera jest w środku:
   * porzucane przy każdym przesunięciu nie powstałoby nigdy.
   */
  function przesunOkno(phi, pol, promien) {
    let od = phi - celPhi;
    od = Math.abs(od - TAU * Math.round(od / TAU));
    if (policzone < BRZEG_PROBEK ? od > celPol : od > celPol / 3 || pol > 2 * celPol || pol < celPol / 4) {
      celPhi = phi; celPol = pol; policzone = 0;
      celSkala = Math.max(2, 2 * pol * promien / BRZEG_PROBEK);
    }
    if (policzone === BRZEG_PROBEK) return;
    wypelnij(noweOkno, celPhi, celPol, celSkala, policzone, PORCJA);
    policzone += PORCJA;
    if (policzone < BRZEG_PROBEK) return;
    dane.set(noweOkno, BRZEG_PROBEK);
    g.brzeg.needsUpdate = true;
    g.okno.value.set(celPhi, celPol, 0, 0);
  }

  /**
   * Klatka. `x, y, z` — kamera względem środka planety w osiach generatora [m, double]; `slonce` — kierunek w tych osiach;
   * `waga` — 1 przy gruncie, 0 z orbity (globus gry jest gładki, więc brzeg schodzi do poziomu mórz).
   */
  function ustaw(x, y, z, slonce, waga = 1) {
    const vx = x - C[0] * R, vy = y - C[1] * R, vz = z - C[2] * R;
    const kx = il(E, vx, vy, vz), ky = il(N, vx, vy, vz), kz = il(C, vx, vy, vz);
    const r = Math.sqrt(kx * kx + ky * ky + kz * kz);
    const phi0 = Math.atan2(ky, kx);
    const brzeg = earthBiteRimRadius(phi0, EARTH_BITE, b), psiBrzegu = Math.acos(brzeg / 2);
    // Kamera nad otworem patrzy na dno, pod powierzchnią na najbliższą ścianę.
    const psi0 = Math.min(psiBrzegu, Math.max(1e-4, Math.acos(Math.min(1, Math.max(-1, -kz / r)))));
    wGryzie(pole.noise, b, x, y, z, wPunkcie, R);
    const sp = Math.sin(psi0), cp = Math.cos(psi0), b0 = betaZero(phi0, psi0);
    const ux = sp * Math.cos(phi0), uy = sp * Math.sin(phi0), uz = -cp;
    const dx = b0 * ux - kx, dy = b0 * uy - ky, dz = b0 * uz - kz;
    const d = Math.max(4, Math.sqrt(dx * dx + dy * dy + dz * dz));
    const dPsi = Math.min(1.5, Math.max(2e-6, 0.55 * d / b0)), dPhi = Math.min(Math.PI, dPsi / Math.max(0.02, sp));
    g.oko.value.set(kx, ky, kz);
    g.siatka.value.set(phi0, psi0, dPhi, dPsi);
    g.k.value = Math.max(0.02, Math.asinh(Math.PI / dPhi));
    // sinh(k·a)·δ kończy się dokładnie na ±π także przy ograniczonym k
    g.siatka.value.z = Math.PI / Math.sinh(g.k.value);
    g.beta0.value = b0;
    g.stopa.value.set(dx, dy, dz);
    g.slonce.value.set(il(E, slonce.x, slonce.y, slonce.z), il(N, slonce.x, slonce.y, slonce.z), il(C, slonce.x, slonce.y, slonce.z));
    const l = R / Math.sqrt(x * x + y * y + z * z);
    const gx = x * l - C[0] * R, gy = y * l - C[1] * R, gz = z * l - C[2] * R;
    g.grunt.value.set(il(E, gx, gy, gz), il(N, gx, gy, gz), il(C, gx, gy, gz));
    g.teren.value = waga;
    const doKrawedzi = Math.sqrt((kx - brzeg * R * Math.cos(phi0) * Math.sin(psiBrzegu)) ** 2
      + (ky - brzeg * R * Math.sin(phi0) * Math.sin(psiBrzegu)) ** 2 + (kz + brzeg * R * brzeg / 2) ** 2);
    if (waga > 0 && doKrawedzi < 400000) przesunOkno(phi0, Math.min(0.5, Math.max(0.004, 6 * doKrawedzi / (brzeg * R))), brzeg * R);
    stan.r = r; stan.beta = wPunkcie.beta; stan.wewnatrz = r < wPunkcie.beta; stan.odleglosc = d;
    return stan;
  }
  // Gładki promień bez rzeźby, ten sam wzór co w wierzchołku.
  function betaZero(phi, psi) { return earthBiteRadius(phi, psi, EARTH_BITE, b) * R; }

  /** Grunt silnika Planety 21 i jego przebieg głębi: dziura i osmalony brzeg. Czyta istniejące zmienne terenu. */
  function wytnijGrunt(mat, Z, zBarwa = false) {
    const delta = varyingProperty('vec3', 'vDelta'), warunki = varyingProperty('vec4', 'vWarunki');
    const punkt = () => {
      const q = delta.add(Z.add(delta.div(R)).mul(warunki.x)).toVar();
      return g.grunt.add(vec3(dot(q, g.osE), dot(q, g.osN), dot(q, g.osC))).toVar();
    };
    const wycieta = Fn(() => {
      const zostaje = float(1).toVar(), piksel = max(length(dFdx(delta)), length(dFdy(delta))).toVar();
      const P = punkt();
      If(length(P).lessThan(g.b.mul(R).mul(1.25)), () => {
        const e = odKrawedzi(g, P);
        zostaje.assign(e.x.greaterThan(e.y.mul(-0.2).sub(piksel)).select(1, 0));
      });
      return bool(zostaje.greaterThan(0.5));
    });
    // Przy własnym `fragmentNode` (droga do gruntu w głębi) three pomija `maskNode`. Grunt nad otworem zostawał wtedy
    // w głębi i zasłaniał okręt lecący niżej niż dawny ląd.
    const dawny = mat.fragmentNode;
    if (dawny) mat.fragmentNode = Fn(() => { Discard(wycieta().not()); return dawny; })();
    else mat.maskNode = wycieta();
    if (!zBarwa) return;
    const barwa = mat.colorNode;
    mat.colorNode = Fn(() => {
      const dystans = length(varyingProperty('vec3', 'vLok').sub(vec3(0, 0, g.wys)));
      const wynik = zajechanaBarwa(g, barwa, varyingProperty('vec4', 'vPustynia').z, delta, dystans).toVar(), P = punkt();
      If(length(P).lessThan(g.b.mul(R).mul(1.6)), () => {
        // Spieczony brzeg traci barwę razem z jasnością, inaczej ciemny beż wychodzi rdzawy.
        const sadza = osmalenie(g, P, odKrawedzi(g, P).x).toVar(), szary = dot(wynik, vec3(0.3, 0.59, 0.11)).mul(vec3(1.06, 1, 0.94));
        wynik.assign(mix(wynik, szary, float(1).sub(sadza.x)).mul(sadza));
      });
      return wynik;
    })();
  }

  /** Wysokość gruntu [m] pod punktem w osiach generatora, wygładzona na 200 km, nigdy poniżej lustra mórz. */
  const wysokoscPod = (w, r) => Math.max(0, probka(pole, Math.atan2(w.z, -w.x), Math.asin(w.y / r), podPunktem, 200000).gladka);
  const podPunktem = {};

  /** Spieczony brzeg na gruncie terenu, ten sam mnożnik co na globie (`wytnijKule`). */
  const spieczonyGrunt = Z => () => {
    const delta = varyingProperty('vec3', 'vDelta'), q = delta.add(Z.add(delta.div(R)).mul(varyingProperty('vec4', 'vWarunki').x));
    const P = g.grunt.add(vec3(dot(q, g.osE), dot(q, g.osN), dot(q, g.osC))).toVar(), wynik = vec3(1).toVar();
    If(length(P).lessThan(g.b.mul(R).mul(1.6)), () => { wynik.assign(osmalenie(g, P, odKrawedzi(g, P).x)); });
    return wynik;
  };

  /** Punkt pod kamerą `s` (osie generatora, metry) i wysokość kamery nad gruntem: faza pól soli, dystans dla barwy. */
  function podKamera(s, wys) {
    const p = [s.x, s.y, s.z], os = Math.abs(p[0]) > Math.abs(p[1]) ? (Math.abs(p[0]) > Math.abs(p[2]) ? 0 : 2) : (Math.abs(p[1]) > Math.abs(p[2]) ? 1 : 2);
    const a = (os + 1) % 3, b = (os + 2) % 3, reszta = (v, l) => { const t = v / (l * 256); return (t - Math.floor(t)) * 256; };
    g.solA.value.set(+(a === 0), +(a === 1), +(a === 2));
    g.solB.value.set(+(b === 0), +(b === 1), +(b === 2));
    g.solFaza.value.set(reszta(p[a], SOL_PLYTY[0]), reszta(p[b], SOL_PLYTY[0]), reszta(p[a], SOL_PLYTY[1]), reszta(p[b], SOL_PLYTY[1]));
    g.wys.value = wys;
  }

  /** Glob gry i jego chmury: ta sama krawędź co w gruncie. Materiały mają własny `fragmentNode`, więc owijamy go. */
  function wytnijKule(mesh, { smuga = false, szczegol = null, kleby = null, plynie = false, przed = null } = {}) {
    const dawny = mesh.material.fragmentNode;
    const vKula = varying(positionLocal, 'vGryzKula');
    mesh.material.fragmentNode = Fn(() => {
      // Chmury płyną nad gryzem, a otwór stoi: punkt chmury wraca najpierw do osi gruntu.
      const s = sin(g.obrotChmur), c = cos(g.obrotChmur), n = vKula.normalize();
      const P = wRamieGryzu(g, plynie ? vec3(n.x.mul(c).add(n.z.mul(s)), n.y, n.z.mul(c).sub(n.x.mul(s))) : n);
      // Chmury kuli z reguł przed samą kulą: jej shader pyta, ile gruntu przez nie widać.
      przed?.(vKula.normalize().toVar());
      const wynik = vec4(dawny).toVar();
      if (szczegol) wynik.rgb.assign(szczegol(vKula.normalize().toVar(), wynik.rgb.toVar()));
      if (kleby) wynik.assign(kleby(vKula.normalize().toVar(), wynik));
      const e = odKrawedzi(g, P);
      Discard(e.x.lessThan(e.y.mul(-0.1)));
      if (smuga) wynik.rgb.mulAssign(osmalenie(g, P, e.x));
      return wynik;
    })();
    mesh.material.needsUpdate = true;
  }

  /**
   * Kula z drogim gruntem w dwóch rysunkach: najpierw sama głębia z wyciętym otworem, potem barwa bez zapisu głębi. `Discard` razem z zapisem
   * wyłącza karcie wczesny test, więc liczyłaby też piksele za ringiem (start gry: 5,1 ms zamiast 2,2). Zwraca siatkę głębi, dziecko `mesh`.
   */
  function glebiaKuli(mesh) {
    const m = new THREE.NodeMaterial(), vKula = varying(positionLocal, 'vGryzKula');
    m.name = 'Ziemia — głębia kuli'; m.lights = m.fog = false; m.colorWrite = false;
    m.fragmentNode = Fn(() => {
      const P = wRamieGryzu(g, vKula.normalize()).toVar();
      If(length(P).lessThan(g.b.mul(R).mul(1.6)), () => { const e = odKrawedzi(g, P); Discard(e.x.lessThan(e.y.mul(-0.1))); });
      return vec4(0);
    })();
    const s = new THREE.Mesh(mesh.geometry, m);
    s.name = m.name; s.renderOrder = 1; mesh.renderOrder = 2;
    s.layers.mask = mesh.layers.mask; s.userData = mesh.userData; s.frustumCulled = mesh.frustumCulled;
    mesh.material.depthWrite = false;
    niezmiennaPozycja(m); niezmiennaPozycja(mesh.material);
    mesh.add(s);
    return s;
  }

  /**
   * Hak pogody chmur (`zmiana.pogoda`): nad otworem nie ma kropel. Ściany rysują się przed chmurami, więc chmury tam nie
   * widać, a okręt lecący w niej znikał (`obiektyWChmurach` odrzuca piksele za pełnym kryciem). Ujemne pokrycie i podstawa
   * głęboko pod ziemią zerują gęstość i od razu kończą próbkę marszu (`wZasiegu`).
   */
  function pogodaBezOtworu(dir, front) {
    const d = dir.sub(g.osC).toVar(), pole = vec4(-1, 0, 0, -40).toVar();
    const daleko = length(d).div(g.kres).toVar();
    If(daleko.greaterThan(1), () => {
      pole.assign(front());
      const brzeg = float(1).sub(smoothstep(1, 1.07, daleko));
      pole.subAssign(vec4(brzeg.mul(1.1), 0, 0, brzeg.mul(0.8)));
    });
    return pole;
  }

  /** Powietrze i pył gryzu na cudzych bryłach (elektrownia). */
  function zamglij(obiekt) {
    const gotowe = new Set();
    obiekt.traverse(o => {
      const mat = o.material;
      if (!mat || gotowe.has(mat)) return;
      gotowe.add(mat);
      const pole = mat.fragmentNode ? 'fragmentNode' : mat.outputNode ? 'outputNode' : 'colorNode', dawny = mat[pole];
      if (!dawny) return;
      mat[pole] = Fn(() => {
        const w = vec4(dawny).toVar(), lok = g.widok.mul(vec4(positionView, 0)).xyz;
        w.rgb.assign(powietrzeGryzu(g, w.rgb, lok, !mat.transparent));
        return w;
      })();
      mat.needsUpdate = true;
    });
  }

  /** Siatka wnętrza stoi w kamerze; obrót generator → scena w `orientacja`. */
  function osadz(polozenie, orientacja, kamera) {
    wnetrze.matrix.makeRotationFromQuaternion(orientacja).multiply(rama);
    // widok → scena → rama gryzu
    g.widok.value.copy(wnetrze.matrix).transpose().multiply(widokSceny.makeRotationFromQuaternion(kamera));
    wnetrze.matrix.setPosition(polozenie);
    wnetrze.matrixWorldNeedsUpdate = true;
    wnetrze.updateMatrixWorld(true);
  }
  return { uniformy: g, wnetrze, stan, ustawRozmiar, wczytaj, ustaw, osadz, podKamera, wysokoscPod, wytnijGrunt, spieczonyGrunt, wytnijKule, glebiaKuli, pogodaBezOtworu, zamglij, brzegGruntu,
    get b() { return b; }, kolumny: KOLUMNY, wiersze: WIERSZE, zasieg: () => zasiegGryzu(b, R) };
}
