// Terra Nova. Elewacje budowli technicznych (doki, elektrownie, krawędzie kanału), pas sterowni i witryny sklepów.
// Kody powierzchni w alfie COLOR_0: .41 ściana techniczna, .26 przeszklona sterownia, .44 witryna. Zwykłe okna biur i mieszkań
// zostają przy `biuraTN.js` (kod .35), na ringu tylko po stronie miasta.
import * as THREE from 'three/webgpu';
import { wspolnaTekstura } from '../tsl/kopiaCpu.js';
import { abs, clamp, dot, float, floor, fract, length, max, mix, smoothstep, step, texture, vec2, vec3, vec4 } from 'three/tsl';

export const KOD_TECHNIKI = .41, KOD_STEROWNI = .26, KOD_WITRYNY = .44;
export const ARKUSZ_TECHNIKI = Object.freeze({ szer: 1024, wys: 512, pole: 128, texel: .5, skala: 1.6, moc: 2.6 });
/** Barwa opraw roboczych i jasność dachu względem ściany. */
export const LAMPA_TECHNIKI = Object.freeze([1, .6, .27]), DACH_TECHNIKI = .78;
const A = ARKUSZ_TECHNIKI;

// Pola arkusza 128 × 128 m: dwa dolne rzędy to spokojne płyty, dwa górne osprzęt. Shader losuje pole osobno dla każdego miejsca
// ściany (`technikaTN`), więc wielka ściana nie powtarza wzoru, a sąsiednie budowle różnią się od siebie.
const OSPRZET = [
  'zaluzje', 'hala', 'czerpnie', 'rury', 'zaluzje', 'wentylator', 'rozdzielnia', 'czerpnie',
  'rury', 'zaluzje', 'brama', 'czerpnie', 'wentylator', 'zaluzje', 'hala', 'rozdzielnia'
];
/** Udział pól z samymi płytami. */
const PLYTY = .58, KOLUMNY = A.szer / A.pole, SPOKOJNE = 2 * KOLUMNY;
const GRANAT = [.10, .22, .50], MOSIADZ = [1.12, .74, .27], STAL = [.58, .68, .86], ZOLTY = [1.5, .86, .12];

/**
 * Arkusz elewacji 1024 × 512 m, pół metra na teksel. RGB — mnożnik barwy okładziny (1 = bez zmian przy 1/skala), A — światło opraw
 * i wnętrz hal już po odbiciu od ściany, więc mipmapy zachowują jego energię i daleka ściana ma tę samą jasność co bliska.
 */
export function malujTechnike() {
  const W = A.szer / A.texel, H = A.wys / A.texel, d = new Uint8Array(W * H * 4), P = A.pole / A.texel;
  let ziarno = 40961;
  const los = () => { ziarno = Math.imul(1664525, ziarno) + 1013904223 | 0; return (ziarno >>> 0) / 4294967296; };
  const Q = 255 / A.skala;
  let ox = 0, oy = 0;
  // Wymiary w metrach od lewego dolnego rogu pola. `f(u, v)` — udział 0…1 w prostokącie.
  const kazdy = (x, y, w, h, f) => {
    const x0 = Math.round(x / A.texel), y0 = Math.round(y / A.texel), x1 = Math.round((x + w) / A.texel), y1 = Math.round((y + h) / A.texel);
    for (let j = Math.max(0, y0); j < Math.min(P, y1); j++) for (let i = Math.max(0, x0); i < Math.min(P, x1); i++)
      f(((oy + j) * W + ox + i) * 4, (i - x0 + .5) / (x1 - x0), (j - y0 + .5) / (y1 - y0));
  };
  const prost = (x, y, w, h, c, a = 0) => { const [r, g, b] = typeof c === 'number' ? [c, c, c] : c;
    kazdy(x, y, w, h, (q) => { d[q] = r * Q; d[q + 1] = g * Q; d[q + 2] = b * Q; d[q + 3] = a * 255; }); };
  const mnoz = (x, y, w, h, f) => kazdy(x, y, w, h, (q, u, v) => { const k = typeof f === 'number' ? f : f(u, v); d[q] *= k; d[q + 1] *= k; d[q + 2] *= k; });
  const swiec = (x, y, w, h, f) => kazdy(x, y, w, h, (q, u, v) => { d[q + 3] = Math.min(255, d[q + 3] + 255 * f(u, v)); });
  const rama = (x, y, w, h, g, c) => { prost(x, y, w, g, c); prost(x, y + h - g, w, g, c); prost(x, y, g, h, c); prost(x + w - g, y, g, h, c); };
  const zaciek = (x, y, w, h, k) => mnoz(x, y - h, w, h, (u, v) => 1 - k * v * v * (.55 + .45 * Math.sin(u * 41 + x)));

  function plyty(x, y, w, h, rzedy) {
    let v = y; const kolumny = Math.max(1, Math.round(w / 38));
    for (const r of rzedy) {
      const wys = r * h, prz = los() > .5 ? .5 : 0;
      for (let k = -1; k < kolumny; k++) {
        const a = Math.max(x, x + (k + prz) * w / kolumny), b = Math.min(x + w, x + (k + 1 + prz) * w / kolumny);
        if (b - a < 2) continue;
        const ton = .93 + .13 * los();
        prost(a, v, b - a, wys, [ton, ton * (.985 + .02 * los()), ton * (.965 + .03 * los())]);
        prost(a, v, 1, wys, .4); prost(a + 1, v, .5, wys, 1.16);
        if (los() < .3) zaciek(a + 3, v + wys, 8 + 12 * los(), wys * .8, .1);
      }
      prost(x, v, w, 1, .36); prost(x, v + 1, w, .5, 1.14);
      v += wys;
    }
  }
  function wlaz(x, y, w = 11, h = 15) {
    prost(x - 1.5, y - 1.5, w + 3, h + 3, .3); prost(x, y, w, h, [.82, .84, .88]); rama(x + 1.5, y + 1.5, w - 3, h - 3, .5, .42);
    prost(x + w - 3, y + h * .45, 1.5, 3, MOSIADZ); zaciek(x, y - 1.5, w, 14, .16);
  }
  function lampa(x, y, w, zasieg, moc) {
    // Oprawa pod daszkiem i plama światła, która słabnie w dół ściany.
    prost(x - 2, y + 2, w + 4, 2, .24);
    swiec(x - zasieg * .35, y - zasieg, w + zasieg * .7, zasieg, (u, v) => { const b = Math.min(1, 3.2 * Math.min(u, 1 - u)); return moc * b * v * v; });
    prost(x, y, w, 2, 1.5, 1);
  }
  const wrota = (x, y, w, h) => {
    prost(x - 7, y, w + 14, h + 9, 1.2); prost(x - 7, y, 1, h + 9, .38); prost(x + w + 6, y, 1, h + 9, .38);
    prost(x - 2.5, y, w + 5, h + 2.5, MOSIADZ);
  };
  const RYSUJ = {
    plyty() { plyty(0, 0, 128, 128, los() > .5 ? [.18, .3, .22, .3] : [.26, .2, .34, .2]); const x = 18 + 66 * los(); wlaz(x, 30 + 40 * los()); if (los() > .5) { const u = 20 + 70 * los(); prost(u, 92, 22, 7, .3); prost(u + 1, 93, 20, 5, .14); for (let i = 0; i < 4; i++) prost(u + 1, 93.5 + i * 1.5, 20, .5, .5); } },
    zaluzje() {
      plyty(0, 0, 128, 128, [.24, .46, .3]);
      const x = 16, y = 40, w = 96, h = 54; prost(x - 3, y - 3, w + 6, h + 6, MOSIADZ); prost(x, y, w, h, .075);
      for (let v = y + 1; v < y + h - 2; v += 4.5) { prost(x, v, w, 2, .5); prost(x, v + 2, w, .5, .86); }
      for (let i = 1; i < 4; i++) prost(x + i * w / 4 - 1, y, 2, h, .3);
      zaciek(x, y - 3, w, 30, .14); wlaz(100, 10, 9, 13);
    },
    czerpnie() {
      plyty(0, 0, 128, 128, [.14, .72, .14]);
      for (let i = 0; i < 5; i++) { const x = 13 + i * 22; prost(x - 2, 22, 17, 84, 1.2); prost(x, 24, 13, 80, .065); for (let v = 26; v < 102; v += 3.5) prost(x, v, 13, 1.5, .36); prost(x + 13, 24, 1, 80, .4); }
      zaciek(10, 22, 108, 16, .12);
    },
    wentylator() {
      plyty(0, 0, 128, 128, [.2, .6, .2]); prost(18, 18, 92, 92, .86); rama(18, 18, 92, 92, 1.5, .38);
      kazdy(22, 22, 84, 84, (q, u, v) => {
        const a = (u - .5) * 84, b = (v - .5) * 84, r = Math.sqrt(a * a + b * b), f = Math.atan2(b, a); if (r > 41) return;
        let c = r > 36 ? MOSIADZ : r > 33 ? [.3, .3, .3] : [.06, .065, .075];
        if (r < 33 && r > 8 && Math.abs(((f * 9 / (2 * Math.PI) + r * .012) % 1 + 1) % 1 - .5) < .2) c = [.24, .25, .27];
        if (r < 8) c = STAL; else if (r < 33 && (Math.abs(a) < .8 || Math.abs(b) < .8)) c = [.62, .62, .62];
        for (let i = 0; i < 3; i++) d[q + i] = c[i] * Q;
      });
      zaciek(22, 18, 84, 16, .14);
    },
    rury() {
      plyty(0, 0, 128, 128, [.5, .5]); mnoz(14, 0, 100, 128, .56);
      for (const [x, w, c] of [[20, 9, STAL], [34, 12, MOSIADZ], [52, 7, STAL], [64, 7, STAL], [77, 14, [1.1, 1.05, .95]], [97, 9, MOSIADZ]]) {
        kazdy(x, 0, w, 128, (q, u) => { const k = .22 + 1.05 * Math.pow(Math.sin(Math.PI * u), .8) * (u < .5 ? 1 : .8); for (let i = 0; i < 3; i++) d[q + i] = c[i] * k * Q; });
        prost(x + w, 0, 2, 128, .24);
      }
      for (const y of [16, 48, 80, 112]) { prost(14, y, 100, 4, .7); prost(14, y, 100, 1, .26); prost(14, y + 3, 100, 1, 1.1); }
    },
    rozdzielnia() {
      plyty(0, 0, 128, 128, [.12, .74, .14]); prost(12, 18, 104, 90, .3);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) {
        const x = 14 + i * 20.4, y = 20 + j * 29, t = .82 + .2 * los(); prost(x, y, 18.5, 27, STAL.map((k) => k * t)); rama(x, y, 18.5, 27, .5, .34);
        for (let k = 0; k < 4; k++) prost(x + 3, y + 5 + k * 2, 12, .5, .3); prost(x + 15.5, y + 12, 1, 4, .25);
        if (los() < .4) { prost(x + 3, y + 21, 1.5, 1.5, 1.3, .55); }
        if (los() < .14) prost(x + 7, y + 19, 4, 3.5, ZOLTY);
      }
      prost(8, 109, 112, 3, MOSIADZ); lampa(44, 113, 40, 34, .05);
    },
    brama() {
      plyty(0, 0, 128, 128, [.3, .34, .36]); const x = 22, w = 72, h = 62; wrota(x, 6, w, h);
      for (let v = 0; v < h; v += 7.75) { const t = 1 + .12 * Math.sin(v); prost(x, 6 + v, w, 7.75, GRANAT.map((k) => k * t)); prost(x, 6 + v, w, 1, [.03, .06, .13]); prost(x, 7 + v, w, .5, [.2, .4, .78]); }
      for (const u of [.25, .5, .75]) prost(x + w * u - 1, 6, 2, h, GRANAT.map((k) => k * .5));
      for (let u = 0; u < w; u += 6) { prost(x + u, 6, 3, 2.5, ZOLTY); prost(x + u + 3, 6, 3, 2.5, .08); }
      lampa(x + 12, 82, w - 24, 66, .2); prost(108, 6, 10, 18, .24); prost(109, 6, 8, 16.5, [.5, .55, .62]); lampa(108.5, 26, 9, 20, .13);
    },
    hala() {
      // Otwarte wrota: oświetlone wnętrze z maszyną na łożu, suwnicą i regałami w głębi.
      plyty(0, 0, 128, 128, [.3, .34, .36]); const x = 24, w = 76, h = 60; wrota(x, 6, w, h); prost(x, 6, w, h, .16, .1);
      swiec(x, 6, w, h, (u, v) => .05 + .11 * v * v + .05 * Math.exp(-40 * (u - .5) ** 2));
      for (let i = 0; i < 6; i++) prost(x + 3 + i * 14, 14, 1.5, h - 14, .06, .035);
      for (let i = 0; i < 3; i++) prost(x + 8 + i * 23, 59, 14, 2, 1.4, .95);
      prost(x, 50, w, 3.5, [.8, .44, .06], .13); prost(x + 44, 45, 9, 6, [.8, .44, .06], .17); prost(x + 48, 34, 1, 11, .2, .1);
      kazdy(x + 14, 15, 48, 17, (q, u, v) => { const k = Math.sin(Math.PI * v), z = Math.abs((u * 6) % 1 - .5) > .4; d[q] = d[q + 1] = d[q + 2] = .5 * Q; d[q + 3] = 255 * (.03 + .24 * k * k * (z ? 1.5 : 1)); });
      prost(x + 12, 9, 52, 6, .1, .02); prost(x, 6, w, 1.5, ZOLTY, .1);
      lampa(x + 20, 80, w - 40, 14, .12);
    }
  };
  for (let nr = 0; nr < SPOKOJNE + OSPRZET.length; nr++) {
    const i = nr % KOLUMNY; ox = i * P; oy = Math.floor(nr / KOLUMNY) * P;
    RYSUJ[nr < SPOKOJNE ? 'plyty' : OSPRZET[nr - SPOKOJNE]]();
    // Pilaster i gzyms każdego pola: cień pod gzymsem, cienka mosiężna listwa.
    prost(0, 0, 6, 128, 1.13); prost(6, 0, 1.5, 128, .34); prost(0, 0, 1, 128, .5);
    prost(0, 119, 128, 9, 1.17); prost(0, 117.5, 128, 1.5, .26); prost(0, 122, 128, 1, i % 2 ? MOSIADZ : .7); prost(0, 127.5, 128, .5, .36);
  }
  // Średnia barwa i światło ściany w dali, z wagą losowania pól.
  const srednia = [0, 0, 0, 0], prog = W * H / 2;
  for (let q = 0; q < W * H; q++) for (let c = 0; c < 4; c++) srednia[c] += d[4 * q + c] / 255 * (q < prog ? PLYTY : 1 - PLYTY) / prog;
  return { dane: d, W, H, srednia: srednia.map((v, c) => v * (c < 3 ? A.skala : A.moc)) };
}

let arkusz = null, malowanie = null;
const maluj = () => malowanie ??= malujTechnike();
/** Jeden arkusz na stronę: przęsła i stocznia R01 dzielą teksturę. */
export function mapaTechnikiTN() {
  if (arkusz) return arkusz;
  const { dane, W, H } = maluj(), tex = arkusz = wspolnaTekstura(new THREE.DataTexture(dane, W, H, THREE.RGBAFormat));
  malowanie.dane = null;      // zostaje średnia; piksele trzyma tekstura, dopóki nie pójdą na kartę
  tex.name = 'Terra Nova • elewacje techniczne';
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Numer miejsca na ringu z kąta egzemplarza: ćwiartki przęsła. Ten sam dla pełnego i dalekiego modelu, więc wzór się nie zmienia. */
export const numerBudowli = (kat, liczba) => floor(kat.mul(liczba * 4 / (2 * Math.PI)).add(.5));

// Metry wzdłuż ściany: pozioma styczna każdego odcinka, wspólna wysokość modelu.
const styczna = (n) => vec2(n.y, n.x.negate()).div(max(.001, length(n.xy)));
const wzdluz = (t, n, p) => dot(t, p.xy).add(dot(n, p).mul(.73));
const pochodne = (t, dx, dy) => vec2(max(abs(dot(t, dx.xy)), abs(dot(t, dy.xy))), max(abs(dx.z), abs(dy.z)));
/** Pas o szerokości `w` co `okres`, uśredniony po szerokości piksela `px`: z daleka daje średnią zamiast migotania. */
function kreska(x, okres, w, px) {
  const s = max(px, okres * .002).div(okres), a = x.div(okres), d = w / okres;
  const calka = (q) => floor(q).mul(d).add(clamp(fract(q), 0, d));
  return clamp(calka(a.add(s.mul(.5))).sub(calka(a.sub(s.mul(.5)))).div(s), 0, 1);
}

/** Które pole arkusza stoi w miejscu `pole` (kolumna, rząd) ściany budowli `nr`. Ten sam wzór w JS (podgląd) i w TSL. */
export const poleTechniki = (kol, rzad, nr) => {
  const los = (Math.abs(Math.sin(kol * 12.9898 + rzad * 78.233 + Math.floor((nr * .6180339 % 1) * 64) * 7.113)) * 4375.5453) % 1;
  return los < PLYTY ? Math.floor(los / PLYTY * SPOKOJNE) : SPOKOJNE + Math.floor((los - PLYTY) / (1 - PLYTY) * OSPRZET.length);
};

/**
 * Ściana techniczna: vec4(mnożnik barwy okładziny, światło opraw). `nr` — numer budowli (węzeł) albo null.
 * Od ok. 7 km (5,5 m na piksel) wzór przechodzi w średnią: drobny osprzęt nie układa się w dali w mozaikę.
 */
export function technikaTN(p, n, nr, tex, dx, dy) {
  const t = styczna(n).toVar(), px = pochodne(t, dx, dy).toVar();
  const m = vec2(wzdluz(t, n, p), p.z).div(A.pole).toVar(), pole = floor(m).toVar();
  const ziarno = nr ? floor(fract(floor(nr.add(.5)).mul(.6180339)).mul(64)) : float(0);
  const los = fract(abs(pole.x.mul(12.9898).add(pole.y.mul(78.233)).add(ziarno.mul(7.113)).sin()).mul(4375.5453)).toVar();
  const numer = mix(SPOKOJNE, 0, step(los, PLYTY)).add(floor(mix(los.sub(PLYTY).div(1 - PLYTY).mul(OSPRZET.length), los.div(PLYTY).mul(SPOKOJNE), step(los, PLYTY)))).toVar();
  const kafel = vec2(numer.mod(KOLUMNY), floor(numer.div(KOLUMNY)));
  // Pół teksela od brzegu pola: sąsiad w arkuszu nie wchodzi na krawędź.
  const brzeg = A.texel / A.pole / 2, uv = kafel.add(clamp(fract(m), brzeg, 1 - brzeg)).mul(A.pole).div(vec2(A.szer, A.wys));
  const g = (d) => vec2(dot(t, d.xy), d.z).div(vec2(A.szer, A.wys));
  const s = texture(tex, vec2(0)).sample(uv).grad(g(dx), g(dy)).mul(vec4(A.skala, A.skala, A.skala, A.moc)).toVar();
  // Światło opraw spod gzymsu słabnie w dół pola, więc wielka ściana nie jest równo jasna. Średnia mnożnika wynosi 1.
  s.rgb.mulAssign(fract(m.y).mul(fract(m.y)).mul(.36).add(.88));
  const dal = smoothstep(5.5, 15, max(px.x, px.y));
  return mix(mix(s, vec4(...maluj().srednia), dal), vec4(DACH_TECHNIKI, DACH_TECHNIKI, DACH_TECHNIKI, 0), smoothstep(.5, .82, abs(n.z)));
}

/** Ciągły pas sterowni: jedno wspólne wnętrze za rzadkimi słupkami, pulpity w dole, oprawy w suficie. `niebo` 0…1 — ile oświetlonego otoczenia
 *  odbija się w szybie (`sloncePunktu`): w cieniu planety i pod dachem zostaje samo wnętrze. */
export function sterowniaTN(p, n, v, F, E, dx, dy, niebo = float(1)) {
  const t = styczna(n).toVar(), u = wzdluz(t, n, p).toVar(), px = pochodne(t, dx, dy).toVar();
  const slupek = kreska(u, 23, 1.3, px.x), sufit = smoothstep(.16, -.22, v.z);
  const zmiana = u.mul(.021).add(u.mul(.0083).sin().mul(2)).sin().mul(.14).add(.86);
  const pulpity = u.add(dot(t, v.xy).mul(9)).mul(.094).sin().mul(.5).add(.5).mul(smoothstep(-.1, .2, v.z));
  const wnetrze = vec3(1, .7, .4).mul(mix(.12, .3, sufit)).mul(zmiana).add(vec3(.05, .42, .5).mul(pulpity).mul(.12));
  const szklo = vec3(.008, .032, .042).add(vec3(.06, .12, .15).mul(F)).mul(niebo).add(E.mul(vec3(.012, .03, .036)));
  return mix(mix(wnetrze.add(szklo), E.mul(vec3(.12, .09, .055)), slupek), E.mul(vec3(.34, .31, .27)), smoothstep(.82, .95, abs(n.z)));
}

/**
 * Fronty sklepów i przystanków: odcinki po trzy pola, każdy z jedną funkcją na całą kondygnację. Połowa to otwarte sale za
 * taflami od podłogi do stropu, reszta pełne okładziny z pionową szczeliną światła, żaluzje i sale zgaszone. `k` = COLOR_0.rgb bez
 * okluzji: szerokość pola i wysokość kondygnacji [m / 200], faza kondygnacji. Żadnych rzędów drobnych jasnych prostokątów:
 * z kanału czytały się jak okna hotelu.
 */
export const ODCINKI_WITRYN = Object.freeze({ sala: .5, okladzina: .74, zaluzja: .87 });
/** Średnia frontu w dali z tego samego wzoru: światło wnętrz i udział światła otoczenia. */
const SREDNIA_WITRYN = [[.078, .05, .026], [.1, .11, .13]];
export function witrynaTN(p, n, v, F, E, k, nr, dx, dy, niebo = float(1)) {
  const t = styczna(n).toVar(), px = pochodne(t, dx, dy).toVar(), pole = k.r.mul(200).toVar(), pietro = k.g.mul(200).toVar();
  const x = wzdluz(t, n, p).div(pole).toVar(), y = p.z.div(pietro).sub(k.b).toVar(), sx = px.x.div(pole).toVar(), sy = px.y.div(pietro).toVar();
  const j = floor(y).toVar(), fy = fract(y).toVar(), seg = x.add(j).div(3).toVar(), i = floor(seg).toVar(), fs = fract(seg).toVar();
  // Numer budowli po zaokrągleniu: interpolacja zmienia ostatnie cyfry i los odcinka ziarnił się co piksel.
  const ziarno = nr ? floor(fract(floor(nr.add(.5)).mul(.6180339)).mul(64)) : float(0);
  const h = fract(i.mul(.6180339).add(j.mul(.3819)).add(ziarno.mul(.1931)).add(.0137)).toVar(), h2 = fract(h.mul(7.31).add(i.mul(.271)).add(.0071)).toVar();
  const O = ODCINKI_WITRYN, jestSala = step(h, O.sala), jestZaluzja = step(O.okladzina, h).mul(step(h, O.zaluzja)), jestZgaszona = step(O.zaluzja, h);
  // Sala: światło spod stropu gaśnie ku ladom, jedna ciągła listwa, głębokie słupy co pole. Środek odcinka jest jaśniejszy.
  const gx = x.add(dot(t, v.xy).mul(.3)), gy = y.add(v.z.mul(.3)).toVar(), srodek = fs.mul(Math.PI).sin().mul(.5).add(.5);
  const barwa = mix(vec3(1, .6, .28), vec3(.92, .8, .64), step(.68, h2));
  const listwa = kreska(gy.sub(.72), 1, .035, sy), slupy = kreska(gx.add(.46), 1, .08, sx);
  const lada = smoothstep(.15, .2, fract(gy)).oneMinus();
  const sala = barwa.mul(smoothstep(.1, .85, fy).mul(.34).add(.1)).mul(slupy.mul(-.6).add(1)).mul(lada.mul(-.7).add(1))
    .add(vec3(1, .74, .42).mul(listwa).mul(.8)).mul(srodek).mul(h2.mul(.55).add(.6));
  // Okładzina: kamień albo granatowy lakier, spoiny co pole, z boku szczelina światła na całą wysokość.
  const plyta = mix(vec3(.46, .39, .29), vec3(.045, .085, .17), step(.55, h2)).mul(kreska(x.add(.01), 1, .02, sx).mul(-.6).add(1)).mul(kreska(y.sub(.3), 1, .02, sy).mul(-.4).add(1));
  const szczelina = kreska(seg.sub(.07), 1, .014, sx.div(3)).mul(smoothstep(.1, .16, fy)).mul(smoothstep(.8, .86, fy).oneMinus());
  const lamele = mix(float(1), kreska(y, .07, .032, sy).mul(-.85).add(1.12), smoothstep(.12, .13, fy).mul(smoothstep(.84, .85, fy).oneMinus()));
  const pelna = mix(E.mul(plyta), E.mul(vec3(.17, .2, .23)).mul(lamele), jestZaluzja).add(vec3(1, .6, .27).mul(szczelina).mul(jestZaluzja.oneMinus()).mul(1.1));
  const ciemna = vec3(.012, .034, .046).mul(niebo).add(E.mul(vec3(.03, .05, .06))).add(sala.mul(.1));
  const wnetrze = mix(mix(pelna, ciemna, jestZgaszona), sala, jestSala);
  // Słupki tafli są cienkie, gruby filar stoi tylko na granicy odcinków.
  const rama = max(max(kreska(seg.add(.0133), 1, .0267, sx.div(3)), kreska(x, .5, .014, sx).mul(max(jestSala, jestZgaszona))), kreska(y.add(.04), 1, .1, sy));
  const bliskie = mix(wnetrze, E.mul(vec3(.5, .37, .2)), rama);
  const daleko = smoothstep(.3, .85, max(sx, sy));
  return mix(mix(bliskie, vec3(...SREDNIA_WITRYN[0]).add(E.mul(vec3(...SREDNIA_WITRYN[1]))), daleko).add(vec3(.05, .09, .115).mul(F).mul(niebo)), E.mul(vec3(.42, .38, .32)), smoothstep(.6, .85, abs(n.z)));
}
