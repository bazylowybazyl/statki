// Powietrze planety pod zwartą pokrywą chmur (`profil.oslona`, opis pól: `src/game/planeta21/profilWenus.js`).
// Trzy części tego samego ośrodka: mgła między okiem a gruntem, kamieniem albo okrętem (wzór), pokrywa chmur na całym
// ekranie (marsz na karcie w połowie rozdzielczości) i kadłub okrętu we mgle. Wszystkie biorą barwę z `swiatloOslony`,
// więc wlot w chmury, wyjście z nich i horyzont nie mają szwów. Odległości i wysokości w kilometrach.
import { HalfFloatType, LinearFilter, Matrix4, Mesh, NodeMaterial, PlaneGeometry, StorageTexture, Vector2, Vector3, Vector4 } from 'three/webgpu';
import * as THREE from 'three/webgpu';
import {
  Break, Fn, If, Loop, Return, atan, cameraProjectionMatrix, clamp, dot, exp, float, instanceIndex, int, length, log2, max, min, mix,
  normalize, positionGeometry, positionLocal, screenUV, smoothstep, sqrt, texture, texture3D, textureStore, uint, uniform, uv, uvec2, vec2, vec3, vec4
} from 'three/tsl';
import { OSIE } from './pole.js';
import { alfaCiala } from '../../src/3d/slonce/zaSloncem.tsl.js';

const TAU = Math.PI * 2;
// Boki powtórzeń szumu [km]. Niewspółmierne i w innych osiach, żeby deseń się nie układał.
const OKRESY = [118, 31.7, 8.3, 2.3], ODBICIA = [1, 4, 6, 9];
const KROKI = 46, KROKI_Z_DALA = 32;
// Pod najniższą doliną. Wyżej promień tuż nad horyzontem kończyłby się na kuli, której tam nie ma, i prześwitywał.
const DNO = -4.2;
// Najwyższy wierzch nad średnim i zapas na spodzie [km].
const ZAPAS_GORY = 4.6, ZAPAS_DOLU = 0.4;
const sat = x => clamp(x, 0, 1);
const w3 = () => uniform(new Vector3()), w4 = () => uniform(new Vector4(0, 0, 0, 0));

/**
 * Liczby ośrodka. Materiały okrętów powstają raz na grę, więc przy kilku planetach obiekt jest wspólny
 * (`wspolne.wez('osłona', uniformyOslony)`), a wartości wpisuje planeta, przy której jest gracz.
 */
export function uniformyOslony() {
  return { aktywna: uniform(0), oko: uniform(0), promien: uniform(6052), slonce: w3(), widok: uniform(new Matrix4()),
    zakres: uniform(new Vector4(47, 66, 0.4, 3)), beta: w3(), skale: uniform(new Vector4(14, 0.01, 3, 0.2)),
    grunt: w3(), podstawa: w3(), wierzch: w3(), noc: w3(), okret: uniform(1), blysk: [w4(), w4()] };
}

export function ustawOslone(o, p, R) {
  o.promien.value = R;
  o.zakres.value.set(p.dol, p.gora, p.gestosc, p.relief);
  o.skale.value.set(p.hRo, p.pyl[0], p.pyl[1], p.mgla);
  for (const n of ['beta', 'grunt', 'podstawa', 'wierzch', 'noc']) o[n].value.fromArray(p[n]);
  o.okret.value = p.okret;
}

/** Światło rozproszone na wysokości `z`, gdy Słońce stoi nad miejscem na wysokości `mu` (sinus). */
export function swiatloOslony(o, z, mu) {
  const dol = o.zakres.x, gora = o.zakres.y;
  // Gruba pokrywa rozsyła światło na boki, więc zmierzch pod nią trwa długo.
  const dzien = smoothstep(-0.17, 0.44, mu).mul(0.94).add(smoothstep(-0.2, 0.05, mu).mul(0.06));
  const nizej = mix(o.grunt, o.podstawa, sat(z.div(dol)).pow(2.3));
  const barwa = mix(nizej, o.wierzch, smoothstep(dol.add(1), gora.add(1), z));
  const zachod = mix(vec3(1.0, 0.62, 0.36), vec3(1), smoothstep(-0.05, 0.4, mu));
  return barwa.mul(zachod).mul(dzien).add(o.noc.mul(smoothstep(dol, gora, z).mul(0.6).add(1)));
}

/** Światło całej półkuli nieba na gruncie i kamieniach. Oko przyzwyczaja się do pomarańczu, więc część barwy z niego schodzi. */
export function niebaNaGruncie(o, z, mu, razy) {
  const s = swiatloOslony(o, z, mu).toVar();
  return mix(s, vec3(dot(s, vec3(0.42, 0.48, 0.1))), 0.34).mul(razy);
}

// Średnia z e^(−z/H) na odcinku między dwiema wysokościami.
const srednia = (z0, z1, H) => {
  const a = min(z0, z1).div(H), x = max(z1.sub(z0).abs().div(H), 0.0001).toVar();
  return exp(a.negate()).mul(x.lessThan(0.001).select(1, exp(x.negate()).oneMinus().div(x)));
};

/**
 * Mgła na odcinku `d` km od wysokości `z0` do `z1`: { przez: vec3, blask: vec3 }. Sama pokrywa wchodzi tylko z `wPokrywie`
 * (okręty). Dla gruntu dokłada ją marsz, a czysty gaz nad jej spodem jest już przejrzysty.
 */
export function mglaOslony(o, z0, z1, d, mu, wPokrywie = null) {
  const gaz = o.beta.mul(srednia(z0, z1, o.skale.x)).add(o.skale.y.mul(srednia(z0, z1, o.skale.z)));
  const tau = gaz.mul(d).toVar();
  if (wPokrywie) tau.addAssign(vec3(wPokrywie.mul(d)));
  const przez = exp(tau.negate()).toVar();
  // Barwa należy do warstwy, którą naprawdę widać: najwięcej gazu jest przy niższym końcu odcinka, a przez gruby odcinek
  // widać tylko okolicę oka. Dzięki temu grunt i niebo schodzą się na horyzoncie w jedną barwę.
  const nizsza = min(z0, z1).add(min(z1.sub(z0).abs().mul(0.36), o.skale.x.mul(0.6)));
  const z = mix(nizsza, z0, sat(tau.g.sub(0.7).div(2.2)));
  return { przez, blask: swiatloOslony(o, z, mu).mul(przez.oneMinus()) };
}

const srodekPasa = (o, z) => smoothstep(o.zakres.x, o.zakres.x.add(3), z).mul(smoothstep(o.zakres.y.sub(3), o.zakres.y.add(1), z).oneMinus());

// Jaka część odcinka między wysokościami leży w pokrywie. Prawie poziomy odcinek ma gęstość swojej wysokości.
const udzialPokrywy = (o, z0, z1, srodek) => {
  const dol = o.zakres.x.add(1.5), gora = o.zakres.y.sub(1), dz = z1.sub(z0).abs().toVar();
  const wspolne = clamp(z1, dol, gora).sub(clamp(z0, dol, gora)).abs().div(max(dz, 0.5));
  // Przez całą grubość pokrywy nie widać już nic.
  return mix(srodekPasa(o, srodek), wspolne.mul(smoothstep(8, 17, wspolne.mul(dz)).add(1)), smoothstep(0.5, 3, dz));
};

/** Światło błyskawic w punkcie `p` (km od oka, osie pod kamerą). `zasieg` km: w chmurze i pod nią. */
const odBlyskow = (o, p, zasieg) => o.blysk.reduce((s, b) => {
  const d = p.sub(b.xyz).div(zasieg).toVar();
  return s.add(b.w.div(dot(d, d).mul(dot(d, d)).add(dot(d, d)).add(1)));
}, float(0));
const BARWA_BLYSKU = [0.72, 0.80, 1.0];

/** Kadłub, dysze i tarcza we mgle: węzeł dla `widokWAtmosferze`. `baza` — wynik materiału albo dalszego łańcucha. */
export function okretWOslonie(o, baza, pozycja, addytywny, normalna, farba) {
  const kolor = vec4(baza).toVar();
  If(o.aktywna.greaterThan(0), () => {
    const od = o.widok.mul(vec4(pozycja, 0)).xyz.mul(0.001).toVar(), d = length(od).toVar();
    const z = o.oko.add(od.z).add(dot(od.xy, od.xy).div(o.promien.mul(2))).toVar();
    const mu = o.slonce.z.toVar(), srodek = mix(o.oko, z, 0.5);
    const m = mglaOslony(o, o.oko, z, d, mu, udzialPokrywy(o, o.oko, z, srodek).mul(o.skale.w));
    const waga = o.aktywna;
    if (addytywny) kolor.mulAssign(vec4(mix(vec3(1), m.przez, waga), mix(float(1), m.przez.g, waga)));
    else {
      if (normalna) {
        // Pod chmurami świeci całe niebo, najmocniej z góry. Tarczy Słońca nie ma, jej światło gasi `SWIATLO_SLONCA.przezPowietrze`.
        const n = o.widok.mul(vec4(normalna, 0)).xyz.toVar();
        const niebo = n.z.mul(0.34).add(0.62).add(dot(n.xy, o.slonce.xy).mul(0.16));
        const swiatlo = swiatloOslony(o, z, mu).mul(niebo).add(vec3(...BARWA_BLYSKU).mul(odBlyskow(o, od, 26)).mul(n.z.mul(0.5).add(0.5)));
        kolor.rgb.addAssign(farba.mul(1.42).add(0.022).mul(swiatlo).mul(o.okret).mul(waga));
      }
      kolor.rgb.assign(mix(kolor.rgb, kolor.rgb.mul(m.przez).add(m.blask), waga));
    }
  });
  return kolor;
}

const watki = (w, h) => Math.ceil(w / 8) * Math.ceil(h / 8) * 64;

/**
 * Pokrywa chmur i niebo pod nią dla całego ekranu. `mapa` — tekstura wierzchu chmur z globu, `noc` — światła gruntu.
 * Zwraca krok efektów, siatkę do sceny planety i `ustaw` wołane co klatkę po uniformach położenia.
 */
export function pokrywaOslony({ p, o, szum, mapa, noc, luna, kamera, globus, u }) {
  const profil = p.profil.oslona, R = o.promien;
  const obraz = new StorageTexture(1, 1);
  obraz.name = 'Planeta — pokrywa chmur';
  obraz.type = HalfFloatType;
  obraz.generateMipmaps = false;
  obraz.minFilter = obraz.magFilter = LinearFilter;
  const rozmiar = uniform(new Vector2(1, 1)), uvObrazu = uniform(new Vector4(1, 1, 1, 1)), rzut = uniform(new Matrix4());
  const fazy = OKRESY.map(w3), osE = w3(), osN = w3(), osZ = w3(), zblizenie = uniform(1), krokKata = uniform(0.001);
  
  const doPlanety = a => osE.mul(a.x).add(osN.mul(a.y)).add(osZ.mul(a.z));
  const naUv = dir => vec2(atan(dir.z, dir.x.negate()).div(TAU), atan(dir.y, length(dir.xz)).div(Math.PI).add(0.5));
  const probka = (q, i) => {
    const os = vec3(...OSIE[ODBICIA[i]]);
    return texture3D(szum, fazy[i].add(q.sub(os.mul(dot(q, os).mul(2))).div(OKRESY[i])), float(0));
  };

  const jadro = Fn(() => {
    const w = uint(rozmiar.x).add(7).div(8), blok = instanceIndex.div(64);
    const id = uvec2(blok.mod(w).mul(8).add(instanceIndex.mod(8)), blok.div(w).mul(8).add(instanceIndex.div(8).mod(8))).toVar();
    If(id.x.greaterThanEqual(uint(rozmiar.x)).or(id.y.greaterThanEqual(uint(rozmiar.y))), () => { Return(); });
    const ekran = vec2(id).add(0.5).div(rozmiar).mul(vec2(2, -2)).add(vec2(-1, 1));
    const ray = normalize(o.widok.mul(vec4(rzut.mul(vec4(ekran, 1, 1)).xyz, 0)).xyz).toVar();
    const dol = o.zakres.x.toVar(), gora = o.zakres.y.toVar(), sigma = o.zakres.z, relief = o.zakres.w;
    const oko = o.oko.toVar(), r = R.add(oko).toVar(), b = r.mul(ray.z).toVar();
    // Odległości do sfery o wysokości H: różnice promieni zamiast kwadratów, bo te mają w f32 za mało cyfr.
    const sfera = H => {
      const c = oko.sub(H).mul(r.add(R).add(H)), D = b.mul(b).sub(c).toVar(), s = sqrt(max(D, 0)).toVar();
      const q = b.greaterThan(0).select(b.add(s).negate(), s.sub(b)).toVar();
      const inny = c.div(q.abs().lessThan(1e-6).select(1e-6, q));
      return vec3(min(q, inny), max(q, inny), D);
    };
    const szczyt = gora.add(ZAPAS_GORY), spod = dol.sub(ZAPAS_DOLU);
    const G = sfera(szczyt).toVar(), S = sfera(spod).toVar(), Z = sfera(float(DNO)).toVar();
    const wGrunt = Z.z.greaterThan(0).and(Z.x.greaterThan(0)).toVar();
    const wSpod = S.z.greaterThan(0).toVar();
    const od = float(0).toVar(), dokad = float(-1).toVar();
    If(oko.lessThan(spod), () => { od.assign(S.y); dokad.assign(wGrunt.select(-1, G.y)); })
      .ElseIf(G.z.greaterThan(0).and(G.y.greaterThan(0)), () => {
        od.assign(max(0, G.x));
        dokad.assign(wSpod.and(S.x.greaterThan(0)).select(S.x, G.y));
      });
    // Najniższy punkt promienia: przy brzegu tarczy mówi, czy przechodzi przez pokrywę, czy tylko ją muska.
    const najnizej = b.lessThan(0).select(r.mul(length(ray.xy)).sub(R), oko).toVar();
    const muW = t => {
      const q = vec3(ray.mul(t)).add(vec3(0, 0, r)).toVar();
      return dot(q, o.slonce).div(length(q));
    };
    const kolor = vec3(0).toVar(), przez = float(1).toVar(), przezGaz = vec3(1).toVar(), blaskGazu = vec3(0).toVar();

    // Czysty gaz pod pokrywą: do jej spodu albo, przy samym horyzoncie, wzdłuż całej drogi nad gruntem.
    If(oko.lessThan(spod), () => {
      const d = wGrunt.select(Z.x, S.y).toVar();
      const m = mglaOslony(o, oko, wGrunt.select(0, spod), min(d, 900), muW(min(d.mul(0.4), 160)));
      blaskGazu.assign(m.blask);
      przezGaz.assign(m.przez);
    });

    If(dokad.greaterThan(od).and(przezGaz.r.greaterThan(0.004)), () => {
      // Mapa raz na promień: jej teksel ma kilka kilometrów, a droga przez gęstą pokrywę kilkanaście.
      const wejscie = od.add(oko.greaterThan(spod).and(oko.lessThan(szczyt)).select(4, 2)).toVar();
      const gdzie = doPlanety(vec3(ray.mul(wejscie)).add(vec3(0, 0, r))).div(r).toVar(), uvM = naUv(gdzie).toVar();
      const poziom = max(0, log2(wejscie.mul(krokKata).div(5).max(0.001)));
      const m = texture(mapa, uvM, poziom).rgb.toVar(), jasnosc = dot(m, vec3(0.299, 0.587, 0.114)).toVar();
      const barwaMapy = mix(vec3(1), m.div(max(jasnosc, 0.05)), profil.barwaMapy).toVar();
      // Wiatr przesuwa pasma nad hutami. Łunę liczymy w osiach nieruchomego terenu.
      const odSpodu = luna ? vec3(0).toVar() : texture(noc, uvM, float(4.5)).rgb.mul(oko.lessThan(gora).select(1, 0)).toVar();
      if (luna) If(oko.lessThan(gora), () => {
        const grunt = vec3(ray.mul(wejscie)).add(vec3(0, 0, r)).toVar();
        odSpodu.assign(luna(u.E.mul(grunt.x).add(u.N.mul(grunt.y)).add(u.Z.mul(grunt.z))));
      });
      const luz = profil.luki ? smoothstep(profil.luki[0], profil.luki[1], jasnosc).toVar() : null;
      const wierzch = gora.add(jasnosc.sub(profil.srednia).mul(relief).mul(1.5).clamp(-2.4, 2.4)).toVar();
      const droga = min(dokad.sub(od), max(mix(float(70), 260, sat(od.div(900))), smoothstep(0.02, 0.2, ray.z.abs()).oneMinus().mul(420))).toVar();
      const kroki = mix(float(KROKI_Z_DALA), KROKI, zblizenie).toVar();
      // Sąsiednie piksele zaczynają w innych miejscach kroku. Połowa rozdzielczości i filtr rozmywają różnicę.
      const faza = float(id.x.mod(2).mul(2).add(id.y.mod(2))).sub(1.5).mul(0.13).add(0.5).toVar();
      const poprzednio = od.toVar(), sumaS = float(0).toVar();
      const kuSloncu = o.slonce.toVar();
      Loop({ start: int(0), end: int(KROKI), condition: '<' }, ({ i }) => {
        If(float(i).greaterThanEqual(kroki).or(przez.lessThan(0.004)), () => { Break(); });
        const x = float(i).add(faza).div(kroki), x1 = float(i).add(1).div(kroki);
        // Gęsto przy wejściu, bo tam powstaje widoczna powierzchnia.
        const t = od.add(droga.mul(x.pow(1.8))).toVar(), koniec = od.add(droga.mul(x1.pow(1.8))).toVar(), dt = koniec.sub(poprzednio).toVar();
        poprzednio.assign(koniec);
        const P = ray.mul(t).toVar(), z = oko.add(P.z).add(dot(P.xy, P.xy).div(r.mul(2))).toVar();
        const q = doPlanety(P).toVar();
        const a = probka(q, 0).toVar(), c = probka(q, 1).toVar();
        const ksztalt = a.y.mul(0.5).add(a.x.mul(0.2)).add(c.y.mul(0.3)).toVar();
        const lokalny = wierzch.add(ksztalt.sub(0.5).mul(relief).mul(2.6)).toVar();
        const profilZ = smoothstep(dol.sub(0.4), dol.add(2.4), z.add(c.x.sub(0.5).mul(2.6)))
          .mul(smoothstep(lokalny.sub(1.7), lokalny.add(0.4), z).oneMinus()).toVar();
        if (luz) profilZ.mulAssign(sat(luz.mul(1.9).sub(ksztalt.oneMinus().mul(0.9))));
        const drobne = float(0.5).toVar();
        const blisko = smoothstep(90, 240, t).oneMinus().toVar();
        If(blisko.greaterThan(0).and(profilZ.greaterThan(0.001)), () => {
          drobne.assign(mix(0.5, probka(q, 2).x, blisko));
          // Tuż przy oku także kłaczki po kilkaset metrów: bez nich wnętrze chmury jest gładką mgłą i nie widać pędu.
          const obok = smoothstep(16, 44, t).oneMinus().toVar();
          If(obok.greaterThan(0), () => { drobne.addAssign(probka(q, 3).x.sub(0.5).mul(1.1).mul(obok)); });
        });
        const g = profilZ.mul(c.x.mul(1.15).add(0.35)).mul(mix(drobne.mul(1.2).add(0.4), drobne.sub(0.3).mul(4.2).clamp(0.12, 2.6), blisko)).mul(sigma).toVar();
        If(g.greaterThan(0.0005), () => {
          // Światło z boku: różnica kształtu ku Słońcu to pochyłość wierzchu. Głębiej w pokrywie gaśnie.
          const mu = muW(t).toVar(), skok = doPlanety(kuSloncu).toVar();
          const dalej = probka(q.add(skok.mul(5.5)), 0).toVar(), dalej2 = probka(q.add(skok.mul(1.9)), 1).toVar();
          const roznica = ksztalt.sub(dalej.y.mul(0.5).add(dalej.x.mul(0.2)).add(dalej2.y.mul(0.3))).toVar();
          const wierzchem = smoothstep(lokalny.sub(7), lokalny.sub(0.5), z).toVar();
          const bok = roznica.mul(mix(float(6.2), 2.6, sat(mu.mul(1.6)))).clamp(-0.74, 0.5).mul(wierzchem).mul(smoothstep(-0.1, 0.15, mu)).toVar();
          const gleboko = exp(max(0, lokalny.sub(z)).mul(-0.085)).toVar();
          const odcien = mix(vec3(1), barwaMapy.mul(jasnosc.sub(profil.srednia).mul(1.35).add(1)), smoothstep(dol.add(4), gora.sub(3), z)).toVar();
          // Od spodu grubsze miejsca są ciemniejsze.
          const spodem = mix(ksztalt.sub(0.5).mul(-1.5).add(c.x.sub(0.5).mul(-0.8)).add(1), 1, smoothstep(dol, dol.add(9), z)).clamp(0.35, 1.6);
          const s = swiatloOslony(o, z, mu).mul(odcien).mul(bok.add(1)).mul(mix(gleboko, 1, 0.35)).mul(spodem)
            .mul(exp(c.x.sub(0.52).add(drobne.sub(0.5).mul(1.3)).mul(-1.5).mul(blisko)).clamp(0.45, 1.7)).toVar();
          s.addAssign(vec3(...BARWA_BLYSKU).mul(odBlyskow(o, P, 11)).mul(1.8));
          s.addAssign(odSpodu.mul(vec3(1.5, 0.86, 0.42)).mul(smoothstep(dol, dol.add(9), z).oneMinus()).mul(smoothstep(-0.05, 0.3, mu).oneMinus().mul(0.8).add(0.2)));
          const T = exp(g.mul(dt).negate()).toVar();
          kolor.addAssign(s.mul(T.oneMinus()).mul(przez));
          przez.mulAssign(T);
        });
      });
      // Reszta gęstej pokrywy za ostatnim krokiem, żeby pod nią nie prześwitywał kosmos ani grunt.
      If(oko.lessThan(spod).or(wSpod.not()).or(droga.lessThan(dokad.sub(od).mul(0.98))), () => {
        const wGlab = oko.lessThan(spod).select(1, smoothstep(gora.sub(5), gora.add(1), najnizej).oneMinus());
        const g = (luz ? smoothstep(0.35, 0.75, luz).mul(sigma).mul(6) : sigma.mul(10)).mul(wGlab);
        const T = exp(g.negate()), kres = od.add(droga).toVar();
        const z = oko.add(ray.z.mul(kres)).add(kres.mul(kres).mul(dot(ray.xy, ray.xy)).div(r.mul(2))).clamp(dol, gora);
        kolor.addAssign(swiatloOslony(o, z, muW(kres)).mul(mix(vec3(0.92), barwaMapy.mul(0.84), smoothstep(dol.add(4), gora.sub(3), z))).mul(przez).mul(T.oneMinus()));
        przez.mulAssign(T);
      });
      przez.assign(smoothstep(0.004, 0.02, przez).mul(przez));
    });

    // Rzadka mgiełka nad pokrywą: jasny brzeg tarczy na tle kosmosu.
    const nad = exp(max(0, najnizej.sub(gora)).div(-4.2)).mul(smoothstep(-60, 260, b).oneMinus().mul(0.82).add(0.18)).mul(0.5).mul(smoothstep(gora.sub(6), gora, oko)).toVar();
    const brzeg = exp(nad.negate()).toVar();
    kolor.addAssign(swiatloOslony(o, gora, muW(max(0, b.negate()))).mul(vec3(1, 0.84, 0.62)).mul(brzeg.oneMinus()).mul(przez));
    przez.mulAssign(brzeg);
    // Pokrywę widać przez gaz pod nią, który najmocniej zabiera błękit.
    kolor.assign(kolor.mul(przezGaz).add(blaskGazu));
    textureStore(obraz, id, vec4(kolor, przez.mul(dot(przezGaz, vec3(0.45, 0.42, 0.13))).oneMinus()));
  })().compute(1, [64]).setName('pokrywaOslony');

  const bliska = uniform(0), waga = uniform(1);
  const mat = new NodeMaterial();
  mat.name = 'Pokrywa chmur';
  mat.transparent = true;
  mat.depthWrite = false;
  mat.toneMapped = false;
  mat.lights = false;
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.OneFactor;
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  // Nad spodem pokrywy cały grunt leży za chmurą, więc rysunek kładzie się na nim. Pod spodem niebo widać tylko tam,
  // gdzie nie zasłania go teren. Ta sama głębia co niebo Planety 21: za horyzontem, przed tarczą Słońca.
  mat.vertexNode = Fn(() => {
    const h = max(0, u.wys.add(u.baza)), horyzont = sqrt(h.mul(h.add(2 * p.R)));
    const daleko = cameraProjectionMatrix.mul(vec4(0, 0, horyzont.add(p.R * 0.25).negate(), 1));
    return vec4(positionGeometry.xy, mix(min(1, daleko.z.div(daleko.w)), 0, bliska), 1);
  })();
  mat.fragmentNode = Fn(() => {
    const naObraz = screenUV.mul(uvObrazu.xy).toVar(), px = uvObrazu.xy.div(rozmiar);
    const wez = (x, y) => texture(obraz, min(naObraz.add(px.mul(vec2(x, y))), uvObrazu.zw)).level(0);
    return wez(-1, -1).add(wez(1, -1)).add(wez(-1, 1)).add(wez(1, 1)).mul(0.25).mul(waga);
  })();
  const siatka = new Mesh(new PlaneGeometry(2, 2), mat);
  siatka.name = 'Pokrywa chmur';
  siatka.frustumCulled = false;
  siatka.renderOrder = 10;

  const ekranPx = new Vector2(), Q = [new Vector3(), new Vector3(), new Vector3()], poz = new Vector3();
  let skala = 1, wl = false;
  const krok = {
    name: 'Planeta — pokrywa chmur',
    warm({ renderer }) { renderer.compute(jadro); },
    update({ renderer }) {
      if (!wl) return;
      renderer.getDrawingBufferSize(ekranPx);
      const szer = Math.ceil(ekranPx.x / 2), wys = Math.ceil(ekranPx.y / 2);
      if (obraz.image.width !== szer || obraz.image.height !== wys) { obraz.setSize(szer, wys); obraz.needsUpdate = true; }
      const { x, y } = rozmiar.value.set(Math.ceil(szer * skala), Math.ceil(wys * skala));
      uvObrazu.value.set(x / szer, y / wys, (x - 0.5) / szer, (y - 0.5) / wys);
      rzut.value.copy(kamera.projectionMatrixInverse);
      krokKata.value = 2 / (kamera.projectionMatrix.elements[5] * y);
      jadro.count = watki(x, y);
      renderer.compute(jadro);
      return true;
    }
  };
  const obrotOsi = (v, kat, wynik) => {
    // Pokrywa obraca się wokół osi planety (+Y pola). Punkt widzi szum i mapę cofnięte o tyle, ile przepłynęła.
    const c = Math.cos(kat), s = Math.sin(kat);
    return wynik.set(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
  };
  /** `s` — próbka gruntu pod kamerą (x, y, z na kuli R [m]), `h` — wysokość oka nad promieniem planety [m]. */
  function ustaw(s, h, czas, chmury) {
    const kat = czas / profil.obieg * TAU, km = 0.001, t = Math.min(1, Math.max(0, (h - globus.poczatek) / (globus.koniec - globus.poczatek)));
    [u.E, u.N, u.Z].forEach((os, i) => obrotOsi(os.value, kat, Q[i]));
    osE.value.copy(Q[0]); osN.value.copy(Q[1]); osZ.value.copy(Q[2]);
    obrotOsi(poz.set(s.x, s.y, s.z).multiplyScalar(km * (1 + h / p.R)), kat, poz);
    OKRESY.forEach((okres, i) => {
      const os = OSIE[ODBICIA[i]], rzutOsi = 2 * (poz.x * os[0] + poz.y * os[1] + poz.z * os[2]), f = fazy[i].value;
      f.set(poz.x - rzutOsi * os[0], poz.y - rzutOsi * os[1], poz.z - rzutOsi * os[2]).divideScalar(okres);
      f.set(f.x - Math.floor(f.x), f.y - Math.floor(f.y), f.z - Math.floor(f.z));
    });
    zblizenie.value = 1 - Math.min(1, Math.max(0, (h - 110000) / 90000));
    bliska.value = o.oko.value > profil.dol ? 1 : 0;
    waga.value = 1 - t * t * (3 - 2 * t);
    siatka.visible = wl = !!chmury && h < globus.koniec;
  }
  return { krok, siatka, ustaw, obraz,
    ustawSkale(s) { skala = Math.min(1, Math.max(0.5, s)); },
    zwolnijEkran() { wl = siatka.visible = false; if (obraz.image.width > 1) { obraz.setSize(1, 1); obraz.needsUpdate = true; } } };
}

// Barwa wierzchu pokrywy z mapy: z bliska w marszu i na globie ten sam wzór.
const odcienMapy = (m, jasnosc, profil) => mix(vec3(1), m.div(max(jasnosc, 0.05)), profil.barwaMapy).mul(jasnosc.sub(profil.srednia).mul(1.35).add(1));

/**
 * Pełna pokrywa na modelu orbitalnym: światło jak na jej wierzchu z bliska, więc zmierzch jest tak samo szeroki i miękki,
 * a przejście w glob nie zmienia jasności. `slonce` to kierunek w osiach powłoki, ustawiany co klatkę.
 */
export function powlokaGlobu(profil, mapa) {
  const o = uniformyOslony(), slonce = w3(), oko = w3();
  ustawOslone(o, profil, 6052);
  const mat = new NodeMaterial();
  mat.name = 'Pokrywa chmur — glob';
  mat.toneMapped = false;
  mat.lights = false;
  mat.fragmentNode = Fn(() => {
    const n = normalize(positionLocal).toVar(), mu = dot(n, slonce).toVar();
    const m = texture(mapa, uv()).rgb.toVar(), jasnosc = dot(m, vec3(0.299, 0.587, 0.114)).toVar();
    // Ku brzegowi tarczy widać wyższe, rzadsze piętra: jasność spada, a deseń blednie.
    const skos = max(0, dot(n, normalize(oko.sub(n)))).toVar(), brzeg = smoothstep(0, 0.55, skos).toVar();
    const barwa = mix(barwaPokrywySrednia(profil), odcienMapy(m, jasnosc, profil), brzeg.mul(0.6).add(0.4));
    return vec4(swiatloOslony(o, o.zakres.y, mu).mul(barwa).mul(0.86).mul(brzeg.mul(0.12).add(0.88)), alfaCiala());
  })();
  return { mat, slonce, oko };
}
const barwaPokrywySrednia = profil => mix(vec3(1), vec3(1.14, 0.95, 0.66), profil.barwaMapy);

/** Błyskawice: miejsce i chwila z czasu gry, bez losowania. Zapisuje `o.blysk` w km od oka, w osiach pod kamerą. */
export function ustawBlyski(o, profil, czas) {
  const [okres, moc] = profil.blyski;
  o.blysk.forEach((b, i) => {
    const T = okres * (1 + 0.37 * i), nr = Math.floor(czas / T + 0.5 * i), los = k => { const x = Math.sin(nr * 127.1 + i * 311.7 + k * 74.7) * 43758.5453; return x - Math.floor(x); };
    const t = (czas / T + 0.5 * i - nr) * T - los(5) * T * 0.6;
    // Trzy szybkie uderzenia, każde gaśnie w kilkadziesiąt milisekund.
    let e = 0;
    for (const [d, m] of [[0, 1], [0.09, 0.55], [0.21, 0.85]]) if (t > d) e += m * Math.exp(-(t - d) * 13);
    const kat = los(1) * TAU, r = 25 + 125 * los(2);
    b.value.set(Math.cos(kat) * r, Math.sin(kat) * r, profil.dol + 2 + 5 * los(3) - o.oko.value, moc * e * (0.5 + los(4)));
  });
}
