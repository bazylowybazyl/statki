// Wspólna powierzchnia dla morza, jezior i rzek. Położenie grzbietów
// liczymy w osiach planety, odległości i amplitudy w metrach.
import * as THREE from 'three/webgpu';
import { If, abs, clamp, cos, cross, dot, exp, float, fract, length, max, min, mix, normalize, pow,
  reflect, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { widmoWody } from '../widmoWody.js';
import { TAU, fract as ulamek } from './pole.js';
import { barwaProfilu, zabarw } from './profil.js';
import { morzeIJezioro, probkaOceanu, swiatloOceanu } from '../../src/3d/ocean/tafla.js';
import { bystrza, fresnelRzeki } from '../../src/3d/ocean/rzeka.js';

export function teksturaWody() {
  const t = new THREE.DataTexture(widmoWody(), 256, 256);
  t.name = 'Planeta 21 — drobne fale';
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// Długość, amplituda, kierunek. Grzbiety rozproszone w kierunku
// i długości utrudniają nakładanie się białych grzyw w regularną siatkę.
// Dyspersja wody głębokiej omega² = g k.
export const FALE = [
  [93.7, 0.306, 0.91, -0.33, 0.25], [74, 0.374, 0.81, 0.31, 0.49],
  [60.3, 0.229, 0.13, 0.48, 0.87], [47, 0.202, 0.54, -0.37, 0.76],
  [39.1, 0.161, 0.73, -0.51, -0.45], [28, 0.145, 0.69, 0.64, 0.34],
  [17, 0.106, -0.11, 0.58, 0.81],
  [10.7, 0.081, 0.55, -0.68, 0.48], [6.8, 0.052, 0.69, 0.11, 0.71],
  [4.1, 0.034, 0.31, 0.88, 0.36], [2.4, 0.016, 0.8, -0.58, 0.15]
];

export function parametryFal() {
  return { fazy: FALE.map(() => uniform(0)), punkt: uniform(new THREE.Vector3()) };
}

export function ustawFale(f, s, czas) {
  // Odejmowanie pełnych okresów przed przejściem do float32.
  for (let i = 0; i < FALE.length; i++) {
    const [l, , x, y, z] = FALE[i];
    f.fazy[i].value = TAU * ulamek((s.x * x + s.y * y + s.z * z) / l - czas * Math.sqrt(9.81 / (TAU * l)));
  }
  f.punkt.value.set(s.x % 2048, s.y % 2048, s.z % 2048);
}

const odw = x => float(1).sub(x);
const sat = x => clamp(x, 0, 1);
const bystrze = v => smoothstep(0.002, 0.032, v.nurt.z);
const plynna = (v, h) => odw(max(smoothstep(0.026, 0.057, v.lod.z), max(smoothstep(0, 1, v.lod.w),
  max(v.lod.y, odw(smoothstep(-0.13, -0.02, v.warunki.y)).mul(smoothstep(0, 70, h))))));

// Profil Stokesa do drugiej harmonicznej. Ta sama funkcja daje
// przemieszczenie w wierzchołku i pochodną w pikselu.
function falowanie(u, delta, krok, morze, gradient) {
  // Dwa szerokie prądy odchylają grzbiety. Całkowite składowe osi
  // zawijają się razem z punktem bazowym. Pochodna tego przesunięcia
  // musi zmienić normalną w pikselu razem z geometrią w wierzchołku.
  const p = u.fale.punkt.add(delta).toVar();
  const a1 = vec3(3,-5,2).mul(TAU/2048), a2 = vec3(7,4,-3).mul(TAU/2048);
  const t1 = dot(p,a1).toVar(), t2 = dot(p,a2).toVar();
  const d1 = vec3(14,11,7), d2 = vec3(-0.48,4.2,4.48);
  const pozycja = delta.add(d1.mul(sin(t1))).add(d2.mul(sin(t2))).toVar();
  const wynik = vec4(0).toVar();
  for (let i = 0; i < FALE.length; i++) {
    const [l, a, x, y, z] = FALE[i], os = vec3(x, y, z);
    const faza = dot(pozycja, os).mul(TAU / l).add(u.fale.fazy[i]);
    const c = cos(faza).toVar();
    const filtr = odw(smoothstep(l / 6, l / 2.8, krok));
    const amp = filtr.mul(a * (u.profil?.woda?.fala ?? 1)).mul(morze);
    const h = c.add(c.pow2().sub(0.5).mul(0.31)).mul(amp);
    if (gradient) {
      const dh = sin(faza).mul(-TAU / l).mul(amp).mul(c.mul(0.62).add(1));
      wynik.addAssign(vec4(os.mul(dh), h));
    } else wynik.w.addAssign(h);
  }
  if (gradient) {
    const g = wynik.xyz;
    const zmiana = a1.mul(cos(t1).mul(dot(g,d1))).add(a2.mul(cos(t2).mul(dot(g,d2))));
    return vec4(g.add(zmiana),wynik.w);
  }
  return wynik;
}

// Prąd w m/s. Wektor jest styczny do zakola również na szwie sfery.
function przeplyw(v, dir, brzeg, rzeka) {
  const E = normalize(vec3(dir.z, 0, dir.x.negate().add(1e-8)));
  const os = E.mul(v.nurt.x).add(cross(dir, E).mul(v.nurt.y)).toVar();
  const szybki = smoothstep(0.00004, 0.005, v.nurt.z);
  const predkosc = bystrze(v).mul(2.38).add(szybki.mul(0.75)).add(0.74)
    .mul(smoothstep(0, 11, brzeg).mul(0.61).add(0.39)).mul(rzeka);
  return { os, predkosc: os.mul(predkosc).toVar() };
}

// Profil wody płynącej oraz jego pochodne pochodzą z jednego widma.
// Dwa przesunięcia z wygaszeniem przy resecie ograniczają rozciąganie
// na zakolach niezależnie od czasu działania dema.
function falaNurtu(u, v, mapa, delta, predkosc, krok) {
  const faza = fract(u.czas.div(3.2)).toVar(), fazaB = fract(faza.add(0.5));
  const w = smoothstep(0, 1, abs(faza.mul(2).sub(1)));
  const p = u.fale.punkt.add(delta);
  const pas = (a, b, bok) => {
    const uv = q => vec2(dot(q, a), dot(q, b)).div(bok);
    const probka = t => texture(mapa, uv(p.sub(predkosc.mul(t.mul(3.2)))), 0).rgb;
    const f = mix(probka(faza), probka(fazaB), w).sub(128 / 255).toVar();
    return vec4(a.mul(f.x).add(b.mul(f.y)).mul(-TAU * 2.45 / (0.38 * bok)), f.z);
  };
  const dluga = pas(vec3(1, -1, 2), vec3(1, 2, 1), 128);
  const krotka = pas(vec3(-1, 2, 0), vec3(2, 1, 1), 64);
  const skala = odw(smoothstep(0.38, 1.7, krok)).mul(bystrze(v).mul(0.405).add(0.09));
  return dluga.add(krotka.mul(0.43)).mul(skala);
}

export function wysokoscFali(u, v, mapa, przes, dir, h, rzeka, odstep, krok, bokFali = null) {
  const z = float(0).toVar();
  v.przyboj.assign(0);
  If(odstep.lessThan(27).and(min(h, rzeka).lessThan(0)), () => {
    const glebia = smoothstep(0, 8, h.negate());
    const woda = max(smoothstep(0, 1.8, h.negate()), smoothstep(0, 0.0007, rzeka.negate()));
    let fale;
    if (bokFali) {
      fale = vec4(0).toVar();
      If(u.ladowisko.ocean.wl.greaterThan(0), () => {
        const sila = morzeIJezioro(v, h, rzeka, glebia).mul(u.profil?.woda?.fala ?? 1);
        If(sila.greaterThan(0), () => { probkaOceanu(u, przes, odstep, false, fale); });
        fale.mulAssign(sila);
        bokFali.assign(vec2(dot(fale.xyz, u.E), dot(fale.xyz, u.N)).mul(woda).mul(plynna(v, h)));
        fale.w.assign(clamp(fale.w, -1.92, 1.92));
      }).Else(() => { fale.assign(falowanie(u, przes, odstep, glebia, false)); });
    } else fale = falowanie(u, przes, odstep, glebia, false);
    const ciek = odw(glebia).mul(smoothstep(0, 0.0008, v.nurt.w));
    If(ciek.greaterThan(0).and(odstep.lessThan(1.7)), () => {
      const brzeg = rzeka.negate().mul(krok);
      const { os, predkosc } = przeplyw(v, dir, brzeg, ciek);
      const dawna = () => { fale.w.addAssign(falaNurtu(u, v, mapa, przes, predkosc, odstep).w.mul(ciek)); };
      if (u.ladowisko?.rzeka) {
        If(u.ladowisko.rzeka.wl.greaterThan(0).and(ciek.greaterThan(0.5)), () => {
          fale.w.addAssign(bystrza(u, v, mapa, przes, os, dir, predkosc, brzeg, odstep).w.mul(ciek));
        }).Else(dawna);
      } else dawna();
    });
    z.assign(fale.w.mul(woda).mul(plynna(v, h)));
  });
  // Skracanie i załamanie fali na płyciźnie. Grzbiet biegnie ku
  // mniejszej głębokości, a cofająca się woda odsłania mokry piasek.
  If(h.greaterThan(-5).and(h.lessThan(0.38)).and(odstep.lessThan(6)), () => {
    const boczna = cos(dot(przes, vec3(0.69, 0.64, 0.34)).mul(TAU / 28).add(u.fale.fazy[2]));
    const czolo = sin(u.czas.mul(1.84).sub(h.mul(7.5)).add(boczna.mul(0.82))).toVar();
    const zasieg = plynna(v, h).mul(smoothstep(-5, -1.2, h)).mul(odw(smoothstep(1, 6, odstep)))
      .mul(smoothstep(0, 0.004, rzeka));
    const fala = czolo.mul(0.21).add(czolo.pow2().mul(0.09)).mul(zasieg);
    v.przyboj.assign(fala);
    z.addAssign(max(h, fala).sub(max(h, 0)));
  });
  return z;
}

// Rzut na dwie osie całkowite. Każdy bok dzieli 2048 m, więc
// zmiana początku układu kamery przesuwa UV o całe okresy.
function zmarszczki(u, v, mapa, dx, dy, predkosc, rzeka, poryw, tylkoPas = false) {
  const p = u.fale.punkt.add(v.delta).toVar();
  const czas = u.czas, faza = fract(czas.div(3.2)).toVar();
  const fazaB = fract(faza.add(0.5));
  const przejscie = smoothstep(0, 1, abs(faza.mul(2).sub(1))).toVar();
  const fala = (a, b, bok, dryf) => {
    const rzuc = x => vec2(dot(x, a), dot(x, b)).div(bok);
    const probka = uv => texture(mapa, uv).grad(rzuc(dx), rzuc(dy));
    const uv = rzuc(p);
    const ds = rzuc(predkosc).mul(3.2);
    const wynik = vec4(0).toVar();
    If(rzeka.greaterThan(0.5), () => {
      wynik.assign(mix(probka(uv.sub(ds.mul(faza))), probka(uv.sub(ds.mul(fazaB))), przejscie));
    }).Else(() => {
      wynik.assign(probka(uv.sub(vec2(fract(czas.mul(dryf / bok)), 0))));
    });
    const f = wynik.rgb.sub(128 / 255);
    return vec4(a.mul(f.x).add(b.mul(f.y)).mul(0.42), f.z);
  };
  const pas = fala(vec3(2, 1, 1), vec3(-1, 2, 0), 256, 6.4);
  if (tylkoPas) return pas.mul(0.13);
  const a = fala(vec3(1, -1, 2), vec3(1, 2, 0), 64, 3.9);
  const b = fala(vec3(2, 1, -1), vec3(1, -1, 1), 16, 1.97);
  const c = fala(vec3(1, 2, 1), vec3(1, -1, 2), 4, 1.22);
  const tekstura = a.mul(0.19).add(b.mul(0.17)).add(c.mul(0.115));
  return pas.mul(0.13).add(tekstura.mul(poryw));
}

// Przy tym rozmiarze piksela w metrach gaśnie wąski refleks Słońca.
export const KRES_REFLEKSU = 34;

export function swiatloWody(u, v, mapa, { h, nurt, pion, dir, ray, promien, cien, slonce, dal,
  plamy, dx, dy, piksel, atmosfera, pokrycie, podstawa, stokFali, glebiaJeziora, naFali = null, krok }) {
  const blisko = odw(smoothstep(4, KRES_REFLEKSU, piksel)).toVar();
  const ocean = smoothstep(0, 8, h.negate()).toVar();
  const rzeka = odw(ocean).mul(smoothstep(0, 0.0008, v.nurt.w)).toVar();
  const prog = bystrze(v).mul(rzeka).toVar();
  const brzeg = max(0, nurt.negate().mul(krok)).toVar();
  const glebokosc = max(v.przyboj.sub(h), min(brzeg.mul(0.124), v.nurt.w.mul(500).add(1.3))).toVar();
  if (glebiaJeziora) glebokosc.assign(max(glebokosc, glebiaJeziora));
  const lokalnie = x => vec3(dot(x, u.E), dot(x, u.N), dot(x, u.Z));
  const { os, predkosc } = przeplyw(v, dir, brzeg, rzeka);
  const nurt3D = lokalnie(os).toVar();
  const fale = vec4(0).toVar(), drobne = vec4(0).toVar();
  const fft = u.ladowisko?.ocean;
  const nurtGPU = u.ladowisko?.rzeka;
  const film = nurtGPU ? vec2(0).toVar() : null;
  const nowa = nurtGPU ? nurtGPU.wl.greaterThan(0).and(rzeka.greaterThan(0.5)) : null;
  const grzywy = fft ? float(0).toVar() : null, udzial = fft ? float(0).toVar() : null;
  If(piksel.lessThan(34), () => {
    const dawne = () => { fale.assign(falowanie(u, v.delta, piksel, ocean, true)); };
    if (fft) {
      If(fft.wl.greaterThan(0), () => {
        const sila = morzeIJezioro(v, h, nurt, ocean).toVar();
        // Przy widoku niemal wzdłuż wody kwadrat o dłuższym boku piksela
        // gubił drobne grzbiety. Zachowujemy pole rzutu do proporcji 1:8.
        const skala = max(piksel.mul(0.35), length(cross(dx, dy)).sqrt()).toVar();
        If(sila.greaterThan(0), () => { probkaOceanu(u, v.delta, skala, true, fale, grzywy); });
        // Przy widoku wzdłuż tafli skala potrafi być trzy razy mniejsza
        // od piksela. Stok ma zniknąć przed przejściem na daleki horyzont.
        fale.mulAssign(sila.mul(u.profil?.woda?.fala ?? 1).mul(blisko));
        grzywy.mulAssign(sila);
        udzial.assign(fft.wagi.x.mul(smoothstep(0, 0.6, sila)).mul(blisko));
      }).Else(dawne);
    } else dawne();
    const powierzchnia = () => {
      If(rzeka.greaterThan(0).and(piksel.lessThan(1.7)), () => {
        fale.addAssign(falaNurtu(u, v, mapa, v.delta, predkosc, piksel).mul(rzeka));
      });
      const wiatr = clamp(plamy.mul(1.9).add(0.96), 0.44, 1.42);
      const detal = () => { drobne.assign(zmarszczki(u, v, mapa, dx, dy, predkosc, rzeka, wiatr)); };
      if (fft) {
        If(fft.wl.lessThan(0.5).or(rzeka.greaterThan(0)).or(ocean.lessThan(0.99)), detal);
      } else detal();
    };
    if (nowa) {
      If(nowa, () => {
        If(piksel.lessThan(4), () => {
          const skala = max(piksel.mul(0.35), length(cross(dx, dy)).sqrt()).toVar();
          const profil = bystrza(u, v, mapa, v.delta, os, dir, predkosc, brzeg, piksel, { drobne, piana: film, podstawa, skala });
          fale.addAssign(profil.mul(rzeka));
          film.mulAssign(rzeka.mul(plynna(v, h)));
        });
        // Pod ostrym kątem długi bok piksela przykrywa kilka grzbietów.
        // Zostaw szerokie pasmo z filtrem anizotropowym aż po horyzont.
        If(piksel.greaterThan(1), () => {
          drobne.addAssign(zmarszczki(u, v, mapa, dx, dy, predkosc, rzeka, 1, true)
            .mul(smoothstep(1, 3.8, piksel)).mul(blisko));
        });
      }).Else(powierzchnia);
    } else powierzchnia();
  });
  const wzburzenie = mix(prog.mul(1.63).add(0.67), 1, ocean);
  const grad = lokalnie(fale.xyz.sub(drobne.xyz.mul(wzburzenie)).add(stokFali)).mul(plynna(v, h))
    .sub(nurt3D.mul(v.nurt.z).mul(rzeka));
  const normalna = normalize(pion.sub(grad.sub(pion.mul(dot(grad, pion))))).toVar();
  if (naFali) naFali.assign(normalna);
  const odbity = reflect(ray, normalna).toVar();
  const mu = sat(dot(ray.negate(), normalna)).toVar();
  const optyczna = glebokosc.div(mu.pow2().mul(0.56).add(0.44).sqrt());
  const zasieg = glebiaJeziora ? mix(115, 43, smoothstep(0, 30, glebiaJeziora)) : 115;
  const srodek = smoothstep(1, zasieg, glebokosc.add(plamy.mul(glebokosc).mul(0.84)));
  const barwy = u.profil?.woda;
  const morska = mix(barwaProfilu(barwy?.plytka, [0.006, 0.193, 0.185]), barwaProfilu(barwy?.glebia, [0.002, 0.018, 0.057]), srodek);
  const rzeczna = mix(barwaProfilu(barwy?.rzeka?.[0], [0.014, 0.152, 0.137]), barwaProfilu(barwy?.rzeka?.[1], [0.012, 0.056, 0.067]),
    smoothstep(1, 7, glebokosc));
  const udzialRzeki = smoothstep(-1.5, 0, h);
  const ton = mix(morska, rzeczna, glebiaJeziora
    ? udzialRzeki.mul(odw(smoothstep(1, 23, glebiaJeziora))) : udzialRzeki).toVar();
  if (barwy?.glob) {
    // Z wysoka ta sama skala głębokości, którą ma mapa globu. Plamy jezior z mapy nie pokrywają się z lustrami.
    const [mielizna, szelf, glebia] = barwy.glob;
    const zGory = mix(mix(vec3(...mielizna), vec3(...szelf), smoothstep(10, 250, glebokosc)), vec3(...glebia),
      smoothstep(400, 2200, glebokosc));
    ton.assign(mix(ton, zGory, smoothstep(6, 65, piksel).mul(odw(rzeka)).mul(0.93)));
  } else if (v.mapa) {
    // Z góry ta sama barwa zatok i ławic co na globie. Mapa Sol
    // rozróżnia cztery razy drobniejsze szczegóły brzegu niż siatka MOLA.
    const udzialMapy = smoothstep(6, 65, piksel).mul(odw(rzeka)).mul(0.93);
    ton.assign(mix(ton, v.mapa.rgb, udzialMapy));
  }
  const piana = float(0).toVar();
  If(piksel.lessThan(4), () => {
    const p = u.fale.punkt.add(v.delta);
    const uv = q => vec2(q.x.add(q.y), q.z.sub(q.y)).mul(0.125);
    const zwir = q => texture(mapa, q).grad(uv(dx), uv(dy)).a;
    const wir = drobne.w.mul(4.5).toVar();
    If(glebokosc.lessThan(9), () => {
      // Załamanie na pochylonej tafli przesuwa dno i skupia światło.
      const grunt = uv(p.add(drobne.xyz.mul(min(optyczna, 4)).mul(1.72)));
      const kamienie = zwir(grunt);
      const kaustyka = odw(smoothstep(0.01, 0.15, abs(wir.add(fale.w.mul(0.37)))))
        .mul(odw(smoothstep(0.07, 0.6, piksel)));
      const dno = zabarw(mix(vec3(0.049, 0.034, 0.016), vec3(0.52, 0.40, 0.25), kamienie), barwy?.dno)
        .mul(kaustyka.mul(0.78).add(0.7));
      ton.assign(mix(ton, dno, exp(vec3(-1.5, -0.59, -0.84).mul(optyczna))));
    });
    const ziarno = zwir(uv(p).add(drobne.xy.mul(0.39))).toVar();
    const pekanie = fale.w.add(wir.mul(0.58)).add(ziarno.mul(0.28));
    const dawna = smoothstep(0.96, 1.49, pekanie).mul(ocean);
    let grzywa = dawna;
    if (fft) {
      // Rozrywaj jednorodną plamę piany na pasma wzdłuż drobnych grzbietów.
      const strzepy = sat(ziarno.sub(0.45).mul(1.7).add(length(fale.xyz).mul(2.4)).add(0.25));
      grzywa = mix(dawna, sat(grzywy.mul(strzepy).mul(1.5)), udzial);
    }
    const przyboj = odw(smoothstep(0.24, 3.8, glebokosc)).mul(smoothstep(0, 0.004, nurt))
      .mul(smoothstep(0.6, 1.41, v.przyboj.mul(3.5).add(ziarno).add(wir)));
    let potok = smoothstep(0.67, 1.3, wir.add(ziarno).add(fale.w.mul(1.86)).add(pokrycie.mul(0.87)))
      .mul(prog.mul(0.93).add(0.08)).mul(rzeka);
    if (nowa) {
      potok = nowa.select(film.x, potok);
      If(nowa, () => {
        const babelki = film.y.mul(odw(smoothstep(0.52, 3.2, piksel)));
        ton.assign(mix(ton, vec3(0.13, 0.325, 0.288), babelki.mul(0.72)));
      });
    }
    piana.assign(max(max(przyboj, grzywa), potok).mul(odw(smoothstep(0.31, 3.2, piksel))));
  });

  const swiatlo = cien.mul(odw(v.cien.mul(0.92))).mul(odw(pokrycie.mul(0.82))).toVar();
  const rozproszone = ton.mul(slonce.max(0).mul(swiatlo).mul(1.05).add(0.36));
  // Przybliżony horyzont w odbiciu. Przez środek doliny widać
  // niebo, w poprzek nurtu zasłaniają je zbocza i pas drzew.
  const bok = abs(dot(cross(pion, nurt3D), odbity));
  const stok = bok.mul(prog.mul(0.27).add(0.115)).add(plamy.mul(0.19));
  const zaslona = odw(smoothstep(stok.sub(0.075), stok.add(0.102), dot(odbity, pion))).mul(rzeka).mul(0.91);
  const drzewa = mix(vec3(0.037, 0.065, 0.047), vec3(0.126, 0.14, 0.165), smoothstep(1800, 3600, h));
  const odbicie = mix(zabarw(atmosfera(odbity, u), barwy?.odbicie).mul(cien.mul(0.34).add(0.66)), drzewa, zaslona);
  const niebo = odbicie.mul(mix(0.81, 0.24, dal));
  let fresnel = pow(odw(mu), 5).mul(0.87).add(0.022);
  if (nowa) fresnel = nowa.select(mix(fresnel, fresnelRzeki(mu), blisko), fresnel);
  const blask = sat(dot(odbity, u.sun));
  const refleks = mix(pow(blask, 64).mul(0.23), pow(blask, 1160).mul(8.7).add(pow(blask, 90).mul(0.48)), blisko);
  const iskry = promien.mul(refleks).mul(swiatlo).mul(smoothstep(-0.03, 0.12, slonce)).mul(odw(zaslona));
  let blysk = iskry;
  if (fft) {
    const ggx = vec3(0).toVar();
    If(udzial.greaterThan(0), () => {
      swiatloOceanu(u, normalna, ray, mu, piksel, fale.w, promien, swiatlo, slonce, ggx);
    });
    blysk = mix(iskry, ggx, udzial);
  }
  const tafla = mix(rozproszone, niebo, fresnel).add(blysk);
  const biel = vec3(0.78, 0.87, 0.90).mul(promien.mul(swiatlo).mul(slonce.max(0)).add(0.32));
  return mix(tafla, biel, piana);
}
