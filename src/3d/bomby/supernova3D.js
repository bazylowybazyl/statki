// Supernova — fotosfera i rozrywany dysk wyrzuconej materii. Obie powierzchnie w przestrzeni
// gry, z testem głębi. Dysk i strugi wzdłuż biegunów dzielą tę samą oś, niezależną od kamery.
import * as THREE from 'three/webgpu';
import {
  Fn, uniform, float, vec2, vec3, vec4, abs, clamp, cos, sin, dot, length, mix, normalize, smoothstep,
  normalView, positionLocal, positionView, mx_noise_float, mx_fractal_noise_float, texture
} from 'three/tsl';
import { mieszaniePremul } from './efektyBomb3D.js';

export const OS_SUPERNOVY = new THREE.Vector3(0.39, 0.26, 1).normalize();
const parametr = (klucz) => uniform(0).onObjectUpdate(({ object }) => object.userData[klucz] ?? 0);

export function materialGwiazdy() {
  const m = new THREE.NodeMaterial();
  m.name = 'Supernova — fotosfera';
  mieszaniePremul(m);
  m.side = THREE.FrontSide;
  const t = parametr('t'), z = parametr('ziarno'), moc = parametr('moc');
  m.positionNode = Fn(() => {
    const p = vec3(positionLocal).toVar();
    const guz = mx_noise_float(p.mul(3.2).add(vec3(z.mul(13), 0, t.negate())));
    const rozszerzenie = smoothstep(0, 1.8, t).mul(0.23).add(0.05);
    return p.mul(guz.mul(rozszerzenie).add(1));
  })();
  m.fragmentNode = Fn(() => {
    const p = normalize(positionLocal).toVar();
    const v = clamp(abs(dot(normalize(normalView), normalize(positionView))), 0, 1).toVar();
    const gaz = p.mul(2.9).add(vec3(z.mul(8), t.mul(-0.56), z)).toVar();
    const wir = mx_noise_float(gaz).toVar();
    const szum = mx_fractal_noise_float(gaz.mul(2.5).add(wir.mul(1.3)), 4, 2, 0.56, 0.5).toVar();
    const pasma = float(1).sub(smoothstep(0.01, 0.16, abs(szum.add(wir.mul(0.37))))).toVar();
    const brzeg = float(1).sub(smoothstep(0, 0.46, v));
    const korona = vec3(0.35, 0.042, 1.7).mul(brzeg.mul(1.7).add(pasma.mul(0.19)));
    // Przed zapłonem widoczna głównie korona. Po zapłonie złote włókna dzielą
    // stygnącą powierzchnię, potem każdy płat przechodzi w przezroczystość osobno.
    const zaplon = smoothstep(-0.02, 0.03, t);
    const temp = clamp(v.mul(0.67).add(wir.mul(0.37)).add(szum.mul(0.74))
      .add(pasma.mul(0.31)).sub(t.mul(0.115)), 0, 1).toVar();
    const plazma = mix(vec3(0.07, 0.003, 0.12), vec3(1.7, 0.15, 0.025), smoothstep(0.22, 0.67, temp));
    const ogien = mix(plazma, vec3(4.2, 2.8, 1.1), smoothstep(0.6, 1, temp));
    const emisja = korona.add(ogien.mul(zaplon)).mul(moc);
    const a = smoothstep(0, 0.19, v).mul(float(1).sub(smoothstep(1.4, 3.9, t.sub(szum.mul(1.8)))));
    return vec4(emisja.mul(a), a);
  })();
  return m;
}

export function materialDysku(szum) {
  const m = new THREE.NodeMaterial();
  m.name = 'Supernova — dysk materii';
  mieszaniePremul(m);
  const t = parametr('t'), z = parametr('ziarno'), moc = parametr('moc');
  m.positionNode = Fn(() => {
    const p = vec2(positionLocal.xy).toVar();
    const h = mx_noise_float(vec3(p.mul(3.5), z.add(t.mul(0.24))));
    return vec3(p, h.mul(length(p)).mul(0.16));
  })();
  m.fragmentNode = Fn(() => {
    const p = positionLocal.xy, r = length(p).toVar();
    // Obrót zależny od promienia bez szwu na azymucie. Turbulencje w objętości
    // rozbijają pasma także w poprzek ich skrętu na zakrzywionej powierzchni.
    const pyl = texture(szum, p.mul(2.6).sub(t.mul(0.034))).toVar();
    const wir = mx_fractal_noise_float(positionLocal.mul(9).add(vec3(z, z.mul(3), t.mul(0.48))),
      4, 2.1, 0.54, 0.5).toVar();
    const a = r.mul(3.9).add(z.mul(6.28)).sub(t.mul(0.32)).add(wir.mul(0.28)).toVar();
    const c = cos(a), s = sin(a);
    const q = vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c))).toVar();
    const wiatr = texture(szum, q.mul(0.58).add(z)).toVar();
    const gaz = q.add(wiatr.rg.sub(0.5).mul(0.12)).add(pyl.rg.sub(0.5).mul(0.028)).toVar();
    const n = texture(szum, gaz.mul(1.31).add(t.mul(0.019))).toVar();
    const d = r.add(wiatr.g.sub(0.5).mul(0.31)).add(n.r.sub(0.5).mul(0.14)).toVar();
    const pas = smoothstep(0.07, 0.36, r).mul(float(1).sub(smoothstep(0.48, 0.91, d)))
      .mul(float(1).sub(smoothstep(0.84, 0.99, r)));
    const nitki = smoothstep(0.33, 0.79, n.g.mul(0.64).add(pyl.r.mul(0.36))).toVar();
    const gestosc = smoothstep(0.12, 0.81, wiatr.r.add(wir.mul(0.5))).mul(nitki.mul(1.5).add(0.2))
      .mul(smoothstep(-0.41, 0.47, wir.add(pyl.a.mul(0.51)))).mul(pas).mul(moc).toVar();
    const cieplo = float(1).sub(smoothstep(0.13, 0.71, d.add(t.mul(0.046)).sub(nitki.mul(0.16))));
    const kolor = mix(vec3(0.18, 0.047, 1.25), vec3(1.22, 0.03, 0.32), smoothstep(0, 0.56, cieplo));
    const zloty = mix(kolor, vec3(3.4, 1.26, 0.19), smoothstep(0.58, 1, cieplo));
    return vec4(zloty.mul(gestosc), clamp(gestosc.mul(0.36), 0, 1));
  })();
  return m;
}

// Jedna Supernova na okręt co 45 s. Zapas dla równoczesnych zdarzeń, oba grafy raz na pulę.
export function utworzSupernovy(grupa, szum) {
  const gwiazda = new THREE.IcosahedronGeometry(1, 14), dysk = new THREE.RingGeometry(0.06, 1, 128, 40);
  const mg = materialGwiazdy(), md = materialDysku(szum);
  const siatki = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Mesh(gwiazda, mg), d = new THREE.Mesh(dysk, md);
    g.name = mg.name; d.name = md.name;
    d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), OS_SUPERNOVY);
    g.renderOrder = 39; d.renderOrder = 38;
    g.visible = d.visible = false;
    siatki.push(g, d);
    grupa.add(g, d);
  }
  let n = 0;
  function pokaz(m, x, y, z, t, ziarno, r, moc) {
    if (r <= 1 || moc <= 0.001) return;
    m.position.set(x, y, z);
    m.scale.setScalar(r);
    m.userData.ziarno = ziarno; m.userData.t = t; m.userData.moc = moc;
    m.visible = true;
    m.updateMatrixWorld();
  }
  return {
    siatki,
    poczatek() { while (n > 0) siatki[--n].visible = false; },
    ustaw(x, y, z, t, ziarno, rg, mg, rd, md) {
      if (n >= siatki.length) return;
      pokaz(siatki[n++], x, y, z, t, ziarno, rg, mg);
      pokaz(siatki[n++], x, y, z, t, ziarno, rd, md);
    }
  };
}
