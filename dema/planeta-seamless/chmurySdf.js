// Lokalny wycinek sferycznej powłoki. Współrzędne xy są rzutem na płaszczyznę
// styczną w środku wypieku, z to wysokość nad poziomem morza. Jednostka = km.
import { HalfFloatType, LinearFilter, Storage3DTexture, Vector3, Vector4 } from 'three/webgpu';
import {
  Break, Fn, If, Loop, dot, exp, float, instanceIndex, ivec3, max, min,
  normalize, smoothstep, sqrt, texture3D, textureStore, uniform, vec2, vec3, vec4
} from 'three/tsl';
import { smooth } from './pole.js';
import { gestoscChmur } from './poleChmur.js';

const BOK = 224, POZIOMY = 32, DX = 0.48, ZASIEG = 2.8;
const ROZMIAR = BOK * DX, LICZBA = BOK * BOK * POZIOMY;
const wektor = () => uniform(new Vector3());
const odw = x => float(1).sub(x);
const odczyt = (mapa, uv) => texture3D(mapa, uv).level(0).toVar();

export function wagaSdf(wysokoscM) {
  return 1 - smooth(23000, 40000, wysokoscM);
}

function atlas(nazwa) {
  const t = new Storage3DTexture(BOK, BOK, POZIOMY);
  t.name = nazwa;
  t.type = HalfFloatType;
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  return t;
}

function komorka() {
  const i = instanceIndex;
  return ivec3(i.mod(BOK), i.div(BOK).mod(BOK), i.div(BOK * BOK)).toVar();
}

const rozmiar = () => vec3(BOK, BOK, POZIOMY);
const czytaj = (t, id) => texture3D(t, id).setSampler(false).toVar();
const kernel = (nazwa, kod) => Fn(kod)().compute(LICZBA, [128]).setName('planetaSdf' + nazwa);

// Rozdzielna transformacja odległości do najbliższego zajętego i pustego
// węzła. Minimum po osiach z sumy kwadratów odległości w km. Dalekie
// wartości można obciąć, bo służą wyłącznie do wyznaczania długości skoku.
function osSdf(nazwa, wejscie, wyjscie, os, krok) {
  return kernel(nazwa, () => {
    const id = komorka();
    const s = czytaj(wejscie, id);
    const d = vec2(0).toVar();
    d.assign(s.xy);
    const koniec = ivec3(BOK - 1, BOK - 1, POZIOMY - 1);
    Loop(Math.floor(ZASIEG / krok), ({ i }) => {
      const n = i.add(1);
      const delta = ivec3(...os).mul(n);
      const a = czytaj(wejscie, max(id.sub(delta), ivec3(0)));
      const b = czytaj(wejscie, min(id.add(delta), koniec));
      d.assign(min(d, min(a.xy, b.xy).add(float(n).mul(krok).pow2())));
    });
    textureStore(wyjscie, id, vec4(d, s.zw));
  });
}

// Wypiek nie zależy od kierunku patrzenia. Warstwa powstaje z tego samego
// pola gęstości i tej samej mapy frontów co zwykły lot. Bez powtarzania kafla.
export function przygotujSdf(u, R, dol, strop, parametry, gestoscBazowa) {
  const dz = (strop - dol) / POZIOMY;
  const mapa = atlas('Planeta 21 — odległość, gęstość, cień i niebo');
  const robocza = atlas('Planeta 21 — kwadraty odległości');
  const E = wektor(), N = wektor(), Z = wektor(), dryf = wektor();
  const waga = uniform(0);
  const masa = kernel('Masa', () => {
    const id = komorka();
    const xy = vec2(id.xy).add(0.5 - BOK * 0.5).mul(DX);
    const pion = normalize(Z.mul(R).add(E.mul(xy.x)).add(N.mul(xy.y))).toVar();
    const h = float(id.z).add(0.5).mul(dz).add(dol).toVar();
    const p = parametry();
    const x = pion.mul(h.add(R)).toVar();
    // Odległość do sumy obu obszarów. Wycięcie w chwili wypieku nie
    // może wydłużyć skoku, gdy po zmianie położenia wróci tu chmura.
    const d = gestoscBazowa(p, x, h, pion).toVar();
    const lokalna = gestoscChmur(p, x, d, 'sdf-masa');
    const zajeta = (p.zmiana ? max(d, lokalna) : d).greaterThan(0.008);
    const limit = ZASIEG * ZASIEG;
    textureStore(mapa, id, vec4(zajeta.select(0, limit), zajeta.select(limit, 0), zajeta.select(d, 0), 0));
  });
  const swiatlo = kernel('Swiatlo', () => {
    const id = komorka();
    const s = czytaj(robocza, id);
    const uv = vec3(id).add(0.5).div(rozmiar()).toVar();
    const p = parametry(), slonce = p.slonce;
    // Kanał Z niesie wzór bazowy. Nakładamy zmianę raz, w miejscu
    // próbki światła, również gdy przeliczamy samo oświetlenie.
    const gestoscSwiatla = (q, rodzaj) => {
      const baza = odczyt(robocza, q).z;
      const xy = q.xy.sub(0.5).mul(ROZMIAR);
      const pion = normalize(Z.mul(R).add(E.mul(xy.x)).add(N.mul(xy.y)));
      const x = pion.mul(q.z.mul(strop - dol).add(R + dol));
      return gestoscChmur(p, x, baza, rodzaj);
    };
    const lokalne = vec3(dot(E, slonce), dot(N, slonce), dot(Z, slonce)).toVar();
    const doSlonca = lokalne.mul(lokalne.z.lessThan(-0.15).select(-1, 1))
      .div(vec3(ROZMIAR, ROZMIAR, strop - dol)).toVar();
    const cien = float(0).toVar(), niebo = float(0).toVar();
    // Pierwsze kroki dokładnie przy brzegu, coraz dłuższe ku stropowi.
    // Także puste komórki zawierają cień do odczytu na powierzchni planety.
    Loop(12, ({ i }) => {
      const a = float(i).add(0.5);
      const q = uv.add(doSlonca.mul(a.mul(0.16).add(a.pow2().mul(0.094)))).toVar();
      If(q.z.greaterThan(1).or(q.z.lessThan(0)).or(cien.greaterThan(4.5)), () => { Break(); });
      cien.addAssign(gestoscSwiatla(q, 'sdf-slonce').mul(a.mul(0.188).add(0.16)));
    });
    Loop(4, ({ i }) => {
      const q = uv.add(vec3(0, 0, float(i).add(0.5).mul(2.4 / POZIOMY))).toVar();
      If(q.z.lessThan(1), () => { niebo.addAssign(gestoscSwiatla(q, 'sdf-niebo')); });
    });
    textureStore(mapa, id, vec4(sqrt(s.x).sub(sqrt(s.y)), s.z, cien, exp(niebo.mul(-0.58))));
  });
  const kroki = [masa, osSdf('X', mapa, robocza, [1, 0, 0], DX),
    osSdf('Y', robocza, mapa, [0, 1, 0], DX), osSdf('Z', mapa, robocza, [0, 0, 1], dz), swiatlo];
  const slonce = new Vector3(), pogoda = new Vector4();
  let czas = 0, rzadkie = 0, wypieki = 0, oswietlenia = 0, gotowe = false;
  function kierunekSlonca(out) {
    return out.copy(u.E.value).multiplyScalar(u.sun.value.x).addScaledVector(u.N.value, u.sun.value.y)
      .addScaledVector(u.Z.value, u.sun.value.z);
  }
  const teraz = new Vector3();
  function wypiecz(renderer, lokalnie = false) {
    if (lokalnie) {
      // Przesuwamy siatkę o całe komórki względem chmur niesionych wiatrem.
      // Równoległe przeniesienie osi zachowuje ich kierunek także przy biegunie.
      const e = E.value, n = N.value, z = Z.value;
      const od = R / z.dot(u.Z.value);
      const wx = dryf.value.dot(e), wy = dryf.value.dot(n);
      const dx = Math.round((od * e.dot(u.Z.value) - wx) / DX) * DX + wx;
      const dy = Math.round((od * n.dot(u.Z.value) - wy) / DX) * DX + wy;
      z.addScaledVector(e, dx / R).addScaledVector(n, dy / R).normalize();
      n.crossVectors(z, e).normalize();
      e.crossVectors(n, z).normalize();
    } else {
      E.value.copy(u.E.value);
      N.value.copy(u.N.value);
      Z.value.copy(u.Z.value);
    }
    pogoda.copy(u.pogoda.value);
    rzadkie = u.rzadkie.value;
    kierunekSlonca(slonce);
    czas = u.czasChmur.value;
    dryf.value.set(0, 0, 0);
    renderer.compute(kroki);
    wypieki++;
    oswietlenia++;
    gotowe = true;
  }
  const krok = {
    name: 'Planeta 21 — lokalne chmury SDF',
    warm({ renderer }) { if (!gotowe) wypiecz(renderer); },
    update({ renderer }) {
      waga.value = wlaczone && u.obloki.value && !u.pogoda.value.w ? wagaSdf(u.wys.value + u.baza.value) : 0;
      if (!waga.value) return;
      const dt = u.czasChmur.value - czas;
      const km2 = Z.value.distanceToSquared(u.Z.value) * R * R;
      dryf.value.set(0.021 * dt, 0.003 * dt, 0.014 * dt);
      if (!gotowe || km2 > 36 || Math.abs(dt) > 85 || rzadkie !== u.rzadkie.value || !pogoda.equals(u.pogoda.value)) {
        wypiecz(renderer, gotowe && km2 < 2500);
        return 'pole';
      } else {
        if (kierunekSlonca(teraz).distanceToSquared(slonce) > 1e-6) {
          slonce.copy(teraz);
          renderer.compute(swiatlo);
          oswietlenia++;
          return 'swiatlo';
        }
      }
    }
  };
  let wlaczone = true;
  return { mapa, kroki, krok, E, N, Z, dryf, waga, R, dol, strop, dz,
    ustaw(on) { wlaczone = !!on; },
    stan: () => ({ wlaczone, waga: waga.value, wypieki, oswietlenia }) };
}

function adres(s, punkt, h) {
  const x = punkt.sub(s.dryf).toVar();
  const xy = vec2(dot(s.E, x), dot(s.N, x)).mul(float(s.R / ROZMIAR).div(max(1, dot(s.Z, x))));
  return vec3(xy.add(0.5), h.sub(s.dol).div(s.strop - s.dol)).toVar();
}

// Na stykach z resztą świata zachowujemy ciągłość cienia i bryły.
export function cienSdf(s, p, start, h, pion, zaslona) {
  const punkt = start.add(p.slonce.mul(max(0, float(s.dol).sub(h)).div(pion))).toVar();
  const uv = adres(s, punkt, max(h, s.dol));
  const w = odw(smoothstep(0.38, 0.47, max(uv.x.sub(0.5).abs(), uv.y.sub(0.5).abs())))
    .mul(odw(smoothstep(0.92, 1, uv.z))).mul(s.waga).toVar();
  If(w.greaterThan(0), () => {
    const tau = odczyt(s.mapa, uv).z;
    zaslona.assign(odw(exp(tau.mul(-2.3))));
  });
  return w;
}

// Interpolacja gęstości może wystawać o przekątną komórki od zajętego węzła.
// Dochodzi błąd interpolacji odległości (do połowy przekątnej) i zaokrąglenie
// f16. Erozja zawęża ten obszar. W pustym miejscu wolno przeskoczyć tylko
// nadwyżkę ponad zapas. 0,97 uwzględnia skalę rzutu na sferze.
export function zapasSdf(dz) {
  return 1.52 * Math.sqrt(2 * DX * DX + dz * dz);
}

export function probkaSdf(s, x, h, t, zajety = null) {
  // Waga zero to zwykły marsz, pełna maska i brak skoku także PRZED
  // obszarem, w który promień wejdzie za kilka przedziałów.
  const waga = s.waga.mul(odw(smoothstep(44, 45, t)));
  const w = (zajety ? zajety.select(0, waga) : waga).toVar();
  const pole = vec4(0, 1, 0, 1).toVar();
  If(w.greaterThan(0), () => { pole.assign(odczyt(s.mapa, adres(s, x, h))); });
  const maska = odw(w.mul(odw(smoothstep(0, 0.012, pole.y)))).toVar();
  const skok = w.equal(1).select(max(0, pole.x.sub(zapasSdf(s.dz)).mul(0.97)), 0);
  return { w, maska, skok, cien: pole.z, niebo: pole.w };
}
