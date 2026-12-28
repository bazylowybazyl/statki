// WODA Z WOZU STRAŻY — łuk wody od działka na dachu wozu do płonącego okna, z rozbryzgiem na ścianie. Jeden rysunek na wszystkie wozy,
// bez stanu: miejsce kropli wynika z zegara, więc pauza i 3× działają same. Kto i gdzie gasi, mówi `ogienMiasta.js`.
import * as THREE from 'three/webgpu';
import { Discard, Fn, cameraProjectionMatrix, clamp, cos, cross, exp, float, fract, hash, instanceIndex, int, length, max, mix, modelViewMatrix, normalize, positionGeometry, screenSize, sin, smoothstep, step, storage, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { kwady } from './ogienObraz.js';

/** Wozów naraz, kropli w strumieniu i w rozbryzgu. */
const STRUMIENI = 12, KROPLI = 170, ROZBRYZG = 40, NA_WOZ = KROPLI + ROZBRYZG;
const odw = x => float(1).sub(x);
const zm = (typ, w) => { const z = typ(0).toVar(); z.assign(w); return z; };

/** `u` — uniformy ognia (`uniformyOgnia`), `d` — uniformy dymu (światło Słońca i nieba). */
export function utworzWode(u, d) {
  const dane = new Float32Array(STRUMIENI * 8), atrybut = new THREE.StorageBufferAttribute(dane, 4), W = storage(atrybut, 'vec4', STRUMIENI * 2).toReadOnly().setName('strumienieWody');
  const vKropla = varyingProperty('vec4', 'vKroplaWody'), vBarwa = varyingProperty('vec4', 'vBarwaWody');
  const m = new THREE.NodeMaterial();
  m.name = 'Ogień — woda z wozów'; m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.toneMapped = false; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = false;
  m.vertexNode = Fn(() => {
    // 0: działko x, y, z, siła | 1: cel x, y, z, ziarno. Tempo kropel nie zależy od odległości: cel się przesuwa, a czas gry jest duży, więc
    // każda zmiana tempa przewijałaby strumień.
    const woz = int(instanceIndex).div(NA_WOZ).toVar(), k = zm(float, float(int(instanceIndex).sub(woz.mul(NA_WOZ)))), A = zm(vec4, W.element(woz.mul(2))), B = zm(vec4, W.element(woz.mul(2).add(1)));
    const l1 = zm(float, hash(k.add(B.w.mul(977)).add(3))), l2 = zm(float, hash(k.add(B.w.mul(977)).add(1711))), l3 = zm(float, hash(k.add(B.w.mul(977)).add(2903))), rozbryzg = zm(float, step(KROPLI - 0.5, k));
    const droga = zm(vec3, B.xyz.sub(A.xyz)), dl = zm(float, max(length(droga), 1)), czas = u.czas.mul(B.w.mul(0.12).add(0.62));
    const wiek = zm(float, fract(mix(czas.add(k.div(KROPLI)).add(l1.mul(0.06)), u.czas.mul(0.85).add(l1), rozbryzg))), luk = dl.mul(0.13).add(1.1), t = zm(float, mix(wiek, 1, rozbryzg));
    // Strumień na początku zwarty, pod koniec rozrywa się na pasma. Krople są półprzezroczyste i różnej jasności: nakładają się po kilka, więc gęstsze robiły z wody białą rurę.
    const kat = l2.mul(6.2832), rozrzut = t.mul(t.sqrt()).mul(dl.mul(0.045).add(0.3)).add(0.05).mul(l1.sqrt()), poprzek = zm(vec3, normalize(vec3(droga.y.negate(), droga.x, 0.001)));
    const naLuku = A.xyz.add(droga.mul(t)).add(vec3(0, 0, luk.mul(4).mul(t).mul(odw(t))));
    const pryska = vec3(poprzek.mul(cos(kat)).add(vec3(0, 0, sin(kat).mul(0.8).add(0.35))).sub(normalize(droga).mul(0.55))).mul(wiek.mul(3.4).mul(l1.mul(0.7).add(0.5))).sub(vec3(0, 0, wiek.mul(wiek).mul(4.5)));
    const p = zm(vec3, naLuku.add(poprzek.mul(cos(kat).mul(rozrzut))).add(vec3(0, 0, sin(kat).mul(rozrzut))).add(pryska.mul(rozbryzg)));
    const c = zm(vec3, modelViewMatrix.mul(vec4(p, 1)).xyz), bieg = droga.div(dl).add(vec3(0, 0, luk.mul(4).mul(odw(t.mul(2))).div(dl)));
    const kier = zm(vec3, normalize(modelViewMatrix.mul(vec4(bieg, 0)).xyz)), bok = zm(vec3, normalize(cross(kier, c).add(vec3(1e-6, 0, 0))));
    const px = c.z.negate().mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)), gr = zm(float, mix(t.mul(0.16).add(0.07), wiek.mul(1.1).add(0.4), rozbryzg)), szer = zm(float, max(gr, px.mul(0.6)));
    const sila = A.w.mul(step(0.02, A.w)), dlugosc = mix(dl.mul(0.022).add(0.4).mul(l3.mul(0.8).add(0.6)), szer.mul(1.1), rozbryzg);
    c.addAssign(kier.mul(positionGeometry.y.mul(max(dlugosc, szer))).add(bok.mul(positionGeometry.x.mul(szer))).mul(step(0.02, A.w)));
    vKropla.assign(vec4(positionGeometry.xy, 0, 0));
    const kryje = mix(mix(0.34, 0.17, t).mul(l3.mul(1.3).add(0.35)), odw(wiek).mul(odw(wiek).sqrt()).mul(0.13), rozbryzg).mul(sila).mul(gr.div(szer).min(1)).mul(smoothstep(0, 0.02, wiek));
    // Nad ogniem krople łapią jego blask, dalej tylko światło dnia.
    vBarwa.assign(vec4(vec3(0.72, 0.8, 0.86).mul(d.barwa.mul(0.5).add(d.niebo.mul(0.9))).add(vec3(1, 0.42, 0.14).mul(t.mul(t).mul(0.34))), kryje));
    return cameraProjectionMatrix.mul(vec4(c, 1));
  })();
  m.fragmentNode = Fn(() => {
    const r2 = zm(float, vKropla.x.mul(vKropla.x).add(vKropla.y.mul(vKropla.y))), a = zm(float, clamp(exp(r2.mul(-2.6)).sub(0.07).mul(vBarwa.w), 0, 1));
    Discard(a.lessThan(0.004));
    return vec4(vBarwa.xyz.mul(a), a);
  })();
  const mesh = kwady(m, 0);
  let n = 0;
  mesh.visible = false;
  return {
    mesh, get liczba() { return n; },
    zacznij() { n = 0; },
    /** Działko (x, y, z) → cel (x, y, z) w metrach miasta, `sila` 0…1, `ziarno` — stałe dla wozu. */
    strumien(ax, ay, az, bx, by, bz, sila, ziarno) {
      if (n >= STRUMIENI || sila < 0.02) return;
      dane.set([ax, ay, az, sila, bx, by, bz, ziarno], 8 * n++);
    },
    zakoncz() {
      mesh.geometry.instanceCount = n * NA_WOZ; mesh.visible = n > 0;
      if (n) { atrybut.clearUpdateRanges(); atrybut.addUpdateRange(0, n * 8); atrybut.needsUpdate = true; }
    }
  };
}
