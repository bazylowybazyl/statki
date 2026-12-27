// Budowa miasta — SILNIKI I PYŁ LĄDOWANIA CYTADELI Z MODELU (fazy 6–7 sceny lądowania; `cytadelaModel3D.js`):
//  - STRUGI: jeden rysunek na wszystkie dysze (instancje na wspólnej geometrii stożka): 36 dysz hamujących pod
//    osłoną (w dół) i 4 dzwony napędu głównego (w górę, fazy lotu z orbity). Struga: rdzeń biało-żółty przy dyszy,
//    pomarańcz ku końcowi, rozszerza się w atmosferze, migocze (szum z czasu i fazy dyszy); emiter HDR, addytywny.
//  - POŚWIATA pod osłoną (duszek) i BLASK GRUNTU pod statkiem (dysk addytywny — strugi biją w grunt).
//  - PYŁ: dysk z falą pierścienia i mgiełką w środku + ŚCIANA PYŁU (otwarty walec na froncie fali) — barwa gruntu
//    miejsca, w nocy przygaszona.
// Wszystko TSL, grafy raz, sterowane uniformami; rozgrzewane z resztą sceny (`rozgrzewka`). Bez `Math.random`.
import * as THREE from 'three/webgpu';
import {
  abs, atan, attribute, exp, float, floor, fract, length, mix, normalView, positionLocal, sin, smoothstep, uniform, uv, vec2, vec3, dot
} from 'three/tsl';

export const HAMOWANIE = Object.freeze({
  /** Długość strugi [m] przy pełnej mocy: hamulce, napęd; poszerzenie strugi ku końcowi (× promień dyszy). */
  // (36 strug pod osłoną nakłada się w kadrze z boku — jasność jednej strugi niska, inaczej biała ściana i bloom na
  // cały statek; strugi wąskie, żeby czytały się osobno)
  // Barwy (decyzja sesji zlecającej po etapie 1, wzór — koncept hamowania): niebiesko-biały rdzeń, pomarańczowy brzeg.
  dlHam: 190, dlNap: 420, poszerzenie: 0.7,
  rdzen: [3.0, 4.0, 6.2], plomien: [2.6, 1.05, 0.3], koniec: [0.7, 0.2, 0.05], jasnosc: 0.28,
  /** Przy gruncie: struga rozlewa się na boki (× nadmiar długości) i wiruje. */
  rozlew: 1.5,
  pylR: 1500, scianaH: 120
});

const hasz = (p) => fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453));
const szum = (p) => {
  const i = floor(p), f = fract(p);
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0));
  return mix(mix(hasz(i), hasz(i.add(vec2(1, 0))), u.x), mix(hasz(i.add(vec2(0, 1))), hasz(i.add(vec2(1, 1))), u.x), u.y);
};

/**
 * Efekty: `dysze` — z modelu (`cytadelaModel3D.dysze`: hamulce, naped, oslona), `c` — cytadela (środek pyłu i blasku
 * gruntu). Przy `pylObjetosciowy` pył rysuje wspólny z okrętami podmuch, tu zostaje odblask na stoku.
 * Zwraca { statek (grupa — dziecko grupy statku), ziemia (grupa w świecie), U, klatka({ ham, nap, pyl, pylR,
 * ziemia, czas }), rozgrzewka(), ustawJasnosc(v), ustawBarwePylu([r, g, b]) }.
 */
export function utworzHamowanie({ dysze, c = { x: 0, y: 0 }, dopasujDoStoku = null, pylObjetosciowy = false }) {
  const H = HAMOWANIE;
  const U = {
    uHam: uniform(0), uNap: uniform(0), uCzas: uniform(0), uPyl: uniform(0), uPylR: uniform(0.2), uZiemia: uniform(0), uWys: uniform(5000),
    uJasnosc: uniform(1), uBarwaPylu: uniform(new THREE.Color(0.2, 0.18, 0.14))
  };
  // — strugi: stożek z ∈ [−1, 0] (0 przy dyszy), promień 1 przy dyszy
  const lista = [...dysze.hamulce.map((d) => ({ ...d, typ: 0 })), ...dysze.naped.map((d) => ({ ...d, typ: 1 }))];
  const baza = new THREE.CylinderGeometry(1, 1, 1, 20, 8, true);
  baza.rotateX(Math.PI / 2);
  baza.translate(0, 0, -0.5);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baza.index;
  for (const a of ['position', 'normal']) geo.setAttribute(a, baza.getAttribute(a));
  const iP = new Float32Array(lista.length * 4), iT = new Float32Array(lista.length * 4);
  lista.forEach((d, i) => {
    iP.set([d.p[0], d.p[1], d.p[2], d.r], i * 4);
    iT.set([d.typ, d.d[2] < 0 ? 1 : -1, (i * 0.618) % 1, 0], i * 4);
  });
  geo.setAttribute('iDysza', new THREE.InstancedBufferAttribute(iP, 4));
  geo.setAttribute('iTyp', new THREE.InstancedBufferAttribute(iT, 4));
  geo.instanceCount = lista.length;
  const mS = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
  mS.name = 'budowa: strugi silników cytadeli';
  {
    const D = attribute('iDysza', 'vec4'), T = attribute('iTyp', 'vec4');
    // AGENT: przy własnym `positionNode` three przypisuje `positionLocal` = wynik `positionNode` (setupPosition), więc
    // we fragmencie `positionLocal` to już przekształcona pozycja w metrach — kształt strugi z SUROWEGO atrybutu
    const pL = attribute('position', 'vec3');
    const moc = mix(U.uHam, U.uNap, T.x);
    const t = pL.z.negate().clamp(0.0, 1.0);
    const dl = mix(float(H.dlHam), float(H.dlNap), T.x).mul(moc.mul(0.75).add(0.25));
    const mig = szum(vec2(T.z.mul(37.0), U.uCzas.mul(23.0))).mul(0.25).add(0.88);
    const r = D.w.mul(t.mul(H.poszerzenie).add(1.0)).mul(moc.mul(0.15).add(0.8));
    // przy gruncie (z modelu −`uWys`): część strugi poniżej gruntu rozlewa się promieniście od osi statku i wiruje
    const zS = D.z.sub(t.mul(dl).mul(mig).mul(T.y));
    const grunt = U.uWys.negate().add(2.0);
    const nadmiar = grunt.sub(zS).max(0.0).mul(T.x.oneMinus());
    const kierXY = vec2(D.x, D.y).div(length(vec2(D.x, D.y)).max(1.0));
    const wir = szum(vec2(T.z.mul(13.0).add(pL.x.mul(2.0)), U.uCzas.mul(3.0).add(t.mul(4.0)))).sub(0.5).mul(nadmiar).mul(0.8);
    mS.positionNode = vec3(
      D.x.add(pL.x.mul(r)).add(kierXY.x.mul(nadmiar.mul(H.rozlew))).add(kierXY.y.mul(wir)),
      D.y.add(pL.y.mul(r)).add(kierXY.y.mul(nadmiar.mul(H.rozlew))).sub(kierXY.x.mul(wir)),
      zS.max(grunt));
    const kat = atan(pL.y, pL.x.add(1e-3));
    const wzor = szum(vec2(kat.mul(4.0).add(T.z.mul(9.0)), t.mul(9.0).sub(U.uCzas.mul(14.0)))).mul(0.45).add(0.6);
    const nz = abs(normalView.z);
    // rdzeń (środek strugi w kadrze, przy dyszy) niebiesko-biały, brzeg i koniec pomarańczowe
    const srodek = nz.mul(nz).mul(float(1).sub(smoothstep(0.1, 0.55, t)));
    const barwa = mix(mix(vec3(...H.plomien), vec3(...H.rdzen), srodek), vec3(...H.koniec), smoothstep(0.4, 1.0, t));
    const brzeg = nz.mul(nz).mul(0.85).add(0.15);
    mS.colorNode = barwa.mul(moc).mul(H.jasnosc);
    mS.opacityNode = float(1).sub(t).mul(float(1).sub(t)).mul(wzor).mul(brzeg).mul(smoothstep(0.0, 0.04, t)).mul(moc.min(1.0));
  }
  const strugi = new THREE.Mesh(geo, mS);
  strugi.name = 'budowa: strugi silników cytadeli';
  strugi.frustumCulled = false;
  strugi.renderOrder = 6;

  // — poświata pod osłoną
  const mP = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mP.name = 'budowa: poświata hamowania';
  {
    const d = uv().sub(0.5).length().mul(2.0);
    // (poświata nie może zasłaniać strug — mała, pomarańczowa, rdzeń tylko w środku)
    mP.colorNode = mix(vec3(...H.plomien), vec3(...H.rdzen).mul(0.5), exp(d.mul(d).mul(-30.0))).mul(U.uHam).mul(0.45);
    mP.opacityNode = exp(d.mul(-4.5)).mul(float(1).sub(d).max(0.0)).mul(U.uHam.min(1.0));
  }
  const poswiata = new THREE.Sprite(mP);
  poswiata.name = 'budowa: poświata hamowania';
  poswiata.frustumCulled = false;
  poswiata.renderOrder = 6;
  const o = dysze.oslona;
  poswiata.position.set(o.p[0], o.p[1], o.p[2] - 40);
  poswiata.scale.set(520, 520, 1);

  const statek = new THREE.Group();
  statek.name = 'budowa: silniki cytadeli';
  statek.add(strugi, poswiata);

  // — blask gruntu (addytywny dysk) i pył
  const mZ = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mZ.name = 'budowa: blask gruntu pod statkiem';
  {
    const r = length(uv().mul(2.0).sub(1.0));
    mZ.colorNode = vec3(...H.plomien).mul(U.uZiemia).mul(0.6);
    mZ.opacityNode = exp(r.mul(r).mul(-5.0)).mul(U.uZiemia.min(1.0));
  }
  const blask = new THREE.Mesh(dopasujDoStoku ? new THREE.RingGeometry(0, 1, 80, 24) : new THREE.CircleGeometry(1, 64), mZ);
  blask.name = 'budowa: blask gruntu';
  blask.frustumCulled = false;
  blask.position.set(c.x, c.y, 0.8);
  blask.scale.set(420, 420, 1);
  blask.renderOrder = 4;

  const ziemia = new THREE.Group();
  ziemia.name = 'budowa: pył lądowania cytadeli';
  ziemia.add(blask);
  const { pyl, sciana } = pylObjetosciowy ? {} : utworzPyl(c, U, H, dopasujDoStoku);
  if (pyl) ziemia.add(pyl, sciana);
  dopasujDoStoku?.({ pyl: pyl?.material, sciana: sciana?.material, blask: mZ, U, H });
  statek.visible = false;
  ziemia.visible = false;

  return {
    statek, ziemia, U,
    /** Stan efektów: moce silników (hamulce, napęd 0…~1,5), pył 0…1, front fali 0…1, blask gruntu, czas [s]. */
    klatka({ ham = 0, nap = 0, pyl: p = 0, pylR = 0.2, ziemia: zi = 0, czas = 0, wys = 5000 } = {}) {
      U.uWys.value = wys;
      U.uHam.value = ham; U.uNap.value = nap; U.uPyl.value = p; U.uPylR.value = pylR; U.uZiemia.value = zi; U.uCzas.value = czas;
      statek.visible = ham > 0.001 || nap > 0.001;
      ziemia.visible = (!pylObjetosciowy && p > 0.001) || zi > 0.001;
      const s = 230 + 110 * Math.min(1.5, ham);
      poswiata.scale.set(s, s, 1);
      if (!pylObjetosciowy) {
        const rw = H.pylR * Math.max(0.05, pylR);
        sciana.scale.set(rw, rw, H.scianaH * (0.4 + 0.6 * Math.min(1, p)));
        sciana.updateMatrixWorld();
      }
      blask.scale.set(260 + 300 * Math.min(1.5, zi), 260 + 300 * Math.min(1.5, zi), 1);
      poswiata.updateMatrixWorld();
      blask.updateMatrixWorld();
    },
    /** Rozgrzewka: wszystko widoczne z mocą (kompilacja w scenie); zwraca przywrócenie. */
    rozgrzewka() {
      statek.visible = true; ziemia.visible = true;
      U.uHam.value = 1; U.uNap.value = 1; U.uPyl.value = 0.5; U.uZiemia.value = 1;
      return () => { statek.visible = false; ziemia.visible = false; U.uHam.value = 0; U.uNap.value = 0; U.uPyl.value = 0; U.uZiemia.value = 0; };
    },
    ustawJasnosc(v) { U.uJasnosc.value = v; },
    ustawBarwePylu(rgb) { U.uBarwaPylu.value.setRGB(rgb[0], rgb[1], rgb[2]); }
  };
}

// Osobny pył z podejścia skróconego. Pełny lot rozgrzewa tylko objętościowy podmuch okrętów.
function utworzPyl(c, U, H, dopasujDoStoku) {
  const mD = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  mD.name = 'budowa: pył hamowania';
  {
    // (promień i kąt z uv dysku — CircleGeometry: uv = xy / 2 + ½)
    const q = uv().mul(2.0).sub(1.0);
    const r = length(q);
    // szum w płaszczyźnie (biegunowy — także przesunięcie zależne od kierunku — dawał „szprychy” widoczne z góry)
    const dryf = vec2(U.uCzas.mul(0.06), U.uCzas.mul(-0.04));
    const n = szum(q.mul(6.0).add(dryf).add(vec2(3.1, 1.7))).mul(0.55).add(szum(q.mul(17.0).sub(dryf.mul(1.6))).mul(0.3)).add(szum(q.mul(41.0)).mul(0.15));
    const front = U.uPylR;
    const fala = smoothstep(front.sub(0.38), front, r).mul(float(1).sub(smoothstep(front, front.add(0.06), r)));
    const srodek = float(1).sub(smoothstep(0.0, front.max(0.05), r)).mul(0.6);
    mD.colorNode = U.uBarwaPylu.mul(n.mul(0.35).add(0.8)).mul(U.uJasnosc).mul(1.5);
    mD.opacityNode = fala.mul(1.6).add(srodek.mul(1.2)).mul(n.mul(0.7).add(0.5)).mul(U.uPyl).clamp(0.0, 0.97);
  }
  const pyl = new THREE.Mesh(dopasujDoStoku ? new THREE.RingGeometry(0, 1, 128, 48) : new THREE.CircleGeometry(1, 128), mD);
  pyl.name = 'budowa: pył hamowania';
  pyl.frustumCulled = false;
  pyl.position.set(c.x, c.y, 0.7);
  pyl.scale.set(H.pylR, H.pylR, 1);
  pyl.renderOrder = 3;

  // ściana pyłu: otwarty walec (promień 1, wysokość 1, z ∈ [0, 1]) skalowany do frontu fali
  const gW = new THREE.CylinderGeometry(1, 1.25, 1, 96, 6, true);
  gW.rotateX(Math.PI / 2);
  gW.translate(0, 0, 0.5);
  const mW = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  mW.name = 'budowa: ściana pyłu';
  {
    // (wysokość i kąt z uv walca: y — od dołu 0 do góry 1, x — obwód; z `positionLocal` profil wychodził zerowy)
    const kat = uv().x.mul(Math.PI * 2);
    const z = uv().y.clamp(0.0, 1.0);
    // (szum gęsty po obwodzie — rzadki dawał z góry szprychy na kopule pyłu)
    const n = szum(vec2(kat.mul(38.0), z.mul(3.0).sub(U.uCzas.mul(0.4)))).mul(0.6).add(szum(vec2(kat.mul(97.0), z.mul(7.0))).mul(0.4));
    mW.colorNode = U.uBarwaPylu.mul(n.mul(0.3).add(0.85)).mul(U.uJasnosc).mul(z.mul(0.35).add(1.25));
    mW.opacityNode = float(1).sub(smoothstep(0.05, 0.9, z.add(n.mul(0.3)))).mul(n.mul(0.7).add(0.45)).mul(U.uPyl).mul(0.9).clamp(0.0, 0.85);
  }
  const sciana = new THREE.Mesh(gW, mW);
  sciana.name = 'budowa: ściana pyłu';
  sciana.frustumCulled = false;
  sciana.position.set(c.x, c.y, 0);
  sciana.renderOrder = 5;
  return { pyl, sciana };
}
