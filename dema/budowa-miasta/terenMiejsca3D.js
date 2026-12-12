// Budowa miasta na planecie — TEREN MIEJSCA NA GRUNCIE STRONY (start z orbity): rodzaj gruntu `teren` (wszystko poza
// drogami i strefami, także daleki grunt do 60 km) dostaje wygląd wybranego miejsca planety z MAPY TERENU miejsca
// (`generateTerrainMap` — albedo w barwach roślinności planety, rzeka, brzeg, torfowiska, piasek) zamiast łąki strony.
// Teren jest PŁASKI dla logiki (z = 0); woda i las to obraz (etap 2 — pytania `co(x, y)` w `miejscePlanety.js`).
//
// Owinięcie materiału gruntu strony (`gruntMiasta3D.js`) — graf budowany RAZ, przed kompilacją:
//   colorNode = mix(stary, teren, maska · uTeren), roughnessNode — woda gładka (odblask słońca).
// Maska = rodzaj `teren` albo (lądowanie) pas wokół cytadeli, w którym chowają się początki dróg do przyziemienia.
// Teren: albedo mapy (teksel 15–20 m) z zaburzeniem współrzędnych szumem (granice klas bez kratki tekseli), maski klas
// wyostrzone szumem, detal: trawa i kępy z bliska, korony 7 m ze światłocieniem od słońca (las poza mapą lasu strony),
// woda z falą i odblaskiem nieba, poza mapą — średnia barwa lądu z szumem. Las strony (mapa pokrycia materiału — korony i ściółka,
// drzewa 3D nad nimi) przykrywa teren tam, gdzie rośnie. Pochodne i próbki tekstur na początku funkcji (bez gałęzi
// zależnych od piksela — pułapki 15 i 29).
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, clamp, dot, float, floor, fract, fwidth, length, max, mix, positionWorld, smoothstep, step,
  cameraViewMatrix, normalViewGeometry, normalize, sin, texture, uniform, vec2, vec3, vec4
} from 'three/tsl';

/** Nastawy obrazu terenu. */
export const TEREN_MIEJSCA = Object.freeze({
  /** Zaburzenie współrzędnych mapy [× teksel] i jego skala [1/m]. */
  zaburzenie: 1.4, zaburzenieSkala: 0.0105,
  /** Pas chowania początków dróg wokół cytadeli: zewnętrzny promień [m]. */
  pasCytadeli: 240,
  szorstkoscWody: 0.22
});

// (bez `toVar` / `assign` — używane też poza `Fn`, w węzłach współrzędnych mapy)
const hasz21 = (p) => {
  const q0 = fract(vec3(p.x, p.y, p.x).mul(0.1031));
  const q = q0.add(dot(q0, q0.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
};
const szum = (p) => {
  const i = floor(p), f = fract(p);
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0));
  const h = (x, y) => hasz21(i.add(vec2(x, y)));
  return mix(mix(h(0, 0), h(1, 0), u.x), mix(h(0, 1), h(1, 1), u.x), u.y);
};

/** Tekstura zastępcza (osobny obiekt na każde wiązanie, filtr liniowy z mipmapami — jak prawdziwe). */
function zastepcza(rgba, srgb) {
  const n = 4, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) d.set(rgba, i * 4);
  return teksturaDanych(d, n, srgb);
}
function teksturaDanych(dane, n, srgb) {
  const t = new THREE.DataTexture(dane, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.flipY = false;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/**
 * Owinięcie materiału gruntu. `material` — materiał gruntu strony (przed kompilacją), `UG` — jego uniformy (las:
 * `UG.pokrycie`), `rodzaje` — lista rodzajów (kod = indeks). Zwraca { U, ustawMape(m), wlacz(bool), ukryjPoczatki(…),
 * stats }.
 */
export function utworzTerenMiejsca({ material, UG, rodzaje, niebo }) {
  const kodTeren = rodzaje.indexOf('teren');
  const U = {
    uTeren: uniform(0),
    // x0 (lewa krawędź mapy), yG (górna krawędź) [m miasta], 1 / bok [1/m], teksel [m]
    uRama: uniform(new THREE.Vector4(-20000, 20000, 1 / 40000, 20)),
    uSrednia: uniform(new THREE.Color(0.045, 0.06, 0.028)),
    // pas chowania początków dróg: środek cytadeli (x, y), promień odsłonięcia [m], włączony (0 / 1)
    // AGENT: w r183 UniformsGroup.updateVector4 porównuje w z offset + 4 zamiast + 3.
    // Osobne skalary gwarantują przejście 0 → 1 także przy „Pomiń” bez klatki pośredniej.
    uUkryj: uniform(new THREE.Vector3()), uUkryjDrogi: uniform(0),
    uSlonce: uniform(new THREE.Vector2(-0.55, 0.45)),
    // SPALONY KRĄG po lądowaniu cytadeli (trwały ślad): środek (x, y), promień [m], siła 0…1
    uSpal: uniform(new THREE.Vector3(0, 0, 400)), uSpalenie: uniform(0)
  };
  const texA = zastepcza([46, 62, 30, 255], true), texP = zastepcza([0, 0, 0, 0], false);
  const T = TEREN_MIEJSCA;
  const P = attribute('pow', 'vec4');
  const jestTeren = float(1).sub(step(0.5, abs(P.x.sub(kodTeren))));
  const LP = UG?.pokrycie || null;

  // współrzędne mapy z zaburzeniem — węzły tekstur budowane RAZ (podmiana `.value` w `ustawMape`)
  const xy0 = positionWorld.xy;
  const zab = vec2(szum(xy0.mul(T.zaburzenieSkala)), szum(xy0.mul(T.zaburzenieSkala).add(vec2(17.3, 4.1)))).sub(0.5).mul(U.uRama.w.mul(T.zaburzenie));
  const pw = xy0.add(zab);
  const uvM = vec2(pw.x.sub(U.uRama.x), U.uRama.y.sub(pw.y)).mul(U.uRama.z);
  const nA = texture(texA, uvM), nP = texture(texP, uvM);

  const teren = Fn(() => {
    // pochodne i próbki na początku (przed jakimkolwiek wyborem zależnym od piksela)
    const xy = positionWorld.xy.toVar();
    const fw = vec2(0).toVar(); fw.assign(fwidth(xy));
    const ww = max(fw.x, fw.y).toVar();
    const alb = vec3(0).toVar(); alb.assign(nA.rgb);
    const pk = nP.toVar();
    const uv = uvM.toVar();
    const n1 = szum(xy.mul(0.043)).toVar(), n2 = szum(xy.mul(0.31)).toVar(), n3 = szum(xy.mul(1.7)).toVar();
    const blisko = float(1).sub(smoothstep(0.25, 1.2, ww));
    // trawa i kępy (gasną z odległością — bez migotania)
    const trawa = n2.mul(0.16).add(0.92).mul(n3.sub(0.5).mul(0.24).mul(blisko).add(1.0));
    // maski klas wyostrzone szumem (filtr liniowy daje miękkie przejścia o szerokości teksela)
    const las = smoothstep(0.33, 0.66, pk.y.add(n1.sub(0.5).mul(0.32))).toVar();
    // korony z daleka (las mapy poza mapą lasu strony): kopuły 7 m na mijankę, światło od słońca, gasną poniżej piksela
    const q = xy.div(7.0).toVar();
    const qq = vec2(q.x.add(fract(floor(q.y).mul(0.5))), q.y).toVar();
    const f = fract(qq).sub(0.5).toVar();
    const kop = clamp(float(1).sub(dot(f, f).mul(3.2)), 0.0, 1.0);
    const sw = clamp(dot(f, U.uSlonce).mul(1.6).add(0.78), 0.35, 1.25).mul(kop.mul(0.35).add(0.65));
    const kontrast = float(1).sub(smoothstep(1.1, 2.5, ww));
    const korony = mix(float(0.86), sw, kontrast).mul(n1.mul(0.25).add(0.87));
    const kol = alb.mul(mix(trawa, korony, las)).toVar();

    const woda = smoothstep(0.4, 0.62, pk.x.add(n1.sub(0.5).mul(0.2))).toVar();
    const nurt = smoothstep(0.51, 0.98, pk.x);
    const wodaKol = mix(vec3(0.064, 0.198, 0.177), vec3(0.012, 0.069, 0.099), nurt);
    const wilgoc = smoothstep(0.01, 0.44, pk.x).mul(0.38);
    kol.assign(mix(kol.mul(wilgoc.oneMinus()), wodaKol.mul(n1.mul(0.14).add(0.93)), woda));
    // poza mapą: średnia barwa lądu z plamami
    const brzeg = smoothstep(0.0, 0.03, uv.x).mul(smoothstep(0.0, 0.03, float(1).sub(uv.x))).mul(smoothstep(0.0, 0.03, uv.y)).mul(smoothstep(0.0, 0.03, float(1).sub(uv.y)));
    kol.assign(mix(U.uSrednia.mul(n1.mul(0.3).add(0.85)), kol, brzeg));
    return kol;
  })();

  const stary = material.colorNode, staryR = material.roughnessNode;
  // las strony (mapa pokrycia materiału): tam, gdzie rośnie, zostaje obraz materiału (korony, ściółka) — drzewa 3D nad nim
  let lasStrony = float(0);
  if (LP) {
    const uvL = positionWorld.xy.sub(LP.uRama.xy).mul(LP.uRama.zw);
    const wMapie = step(0.0, uvL.x).mul(step(uvL.x, 1.0)).mul(step(0.0, uvL.y)).mul(step(uvL.y, 1.0));
    lasStrony = smoothstep(0.05, 0.6, LP.wezel.x.mul(wMapie));
  }
  // pas chowania początków dróg (lądowanie): poza promieniem odsłonięcia, do `pasCytadeli`
  const dc = length(positionWorld.xy.sub(U.uUkryj.xy));
  const ukryj = U.uUkryjDrogi.mul(step(U.uUkryj.z, dc)).mul(step(dc, T.pasCytadeli)).mul(float(1).sub(jestTeren));
  const maska = max(jestTeren.mul(float(1).sub(lasStrony)), ukryj);
  // bez gałęzi: wspólny węzeł w obu gałęziach `select` dostaje wartość tylko w pierwszej (pułapka 39) — wybór mnożnikiem;
  // obraz materiału i terenu liczone na początku, w zmiennych przypisanych w miejscu
  // spalony krąg: zwęglony środek, osmalony pas, jaśniejszy brzeg popiołu (poszarpany szumem); tylko rodzaj `teren`
  const xyS = positionWorld.xy;
  const dS = length(xyS.sub(U.uSpal.xy)).div(U.uSpal.z.max(1.0));
  const nS = szum(xyS.mul(0.018)).mul(0.6).add(szum(xyS.mul(0.11)).mul(0.4)).sub(0.5);
  const dSn = dS.add(nS.mul(0.22));
  const zweglony = float(1).sub(smoothstep(0.45, 0.8, dSn));
  const brzegS = smoothstep(0.72, 0.92, dSn).mul(float(1).sub(smoothstep(0.95, 1.12, dSn)));
  const barwaSpal = mix(mix(vec3(0.055, 0.042, 0.03), vec3(0.018, 0.016, 0.015), zweglony), vec3(0.15, 0.135, 0.11), brzegS.mul(0.75));
  const maskaSpal = float(1).sub(smoothstep(0.98, 1.16, dSn)).mul(U.uSpalenie).mul(jestTeren).mul(U.uTeren);
  material.colorNode = Fn(() => {
    const s = vec3(0).toVar(); s.assign(stary);
    const t = vec3(0).toVar(); t.assign(teren);
    const k = vec3(0).toVar(); k.assign(mix(s, t, maska.mul(U.uTeren)));
    return mix(k, barwaSpal.mul(szum(xyS.mul(0.6)).mul(0.3).add(0.85)), maskaSpal);
  })();
  const nadMapa = smoothstep(0, 0.03, float(0.5).sub(max(abs(uvM.x.sub(0.5)), abs(uvM.y.sub(0.5)))));
  const udzial = jestTeren.mul(U.uTeren).mul(nadMapa).mul(maskaSpal.oneMinus());

  const wodaR = smoothstep(0.4, 0.62, nP.x).mul(lasStrony.oneMinus());
  if (staryR) material.roughnessNode = mix(staryR, float(T.szorstkoscWody), wodaR.mul(udzial));
  const czas = niebo?.pogoda.czas ?? float(0);
  const relief = nP.zw.mul(255).sub(128).div(127).mul(0.69);
  const rozmycie = max(fwidth(xy0.x), fwidth(xy0.y));
  const wir = szum(xy0.mul(0.051).add(czas.mul(0.023))).mul(7.5);
  const fala = (x, y, v, r) => sin(dot(xy0, vec2(x, y)).add(czas.mul(v)).add(wir))
    .mul(smoothstep(r, r * 2, rozmycie).oneMinus());
  const fale = vec2(fala(0.37, 1.12, 1.4, 1.3), fala(-0.15, 0.38, -0.8, 2.2)).mul(0.042)
    .add(vec2(szum(xy0.mul(0.31)), szum(xy0.mul(0.22))).sub(0.5).mul(0.054));
  const nachylenie = mix(relief, fale, wodaR);
  const normalna = normalize(cameraViewMatrix.mul(vec4(nachylenie, 1, 0)).xyz);
  material.normalNode = normalize(mix(material.normalNode ?? normalViewGeometry, normalna, udzial));

  const st = { mapy: 0, n: 0, cellM: 0, L: 0 };
  return {
    U,
    /**
     * Mapa miejsca: { albedo (RGBA8 sRGB, wiersz 0 = północ), pokrycie (RGBA8 — woda, las, normalna XY), n, cellM, x0, yG
     * (krawędzie mapy w metrach miasta), srednia [r, g, b] (liniowo) }. Ta sama tekstura przy tym samym rozmiarze —
     * podmiana danych; inny rozmiar — nowe obiekty tekstur w tych samych węzłach (bez nowego pipeline'u).
     */
    ustawMape(m) {
      for (const [wezel, dane, srgb] of [[nA, m.albedo, true], [nP, m.pokrycie, false]]) {
        const stara = wezel.value;
        if (stara.image && stara.image.width === m.n && stara.image.height === m.n && stara !== texA && stara !== texP) {
          stara.image.data.set(dane);
          stara.needsUpdate = true;
        } else {
          wezel.value = teksturaDanych(new Uint8Array(dane), m.n, srgb);
          if (stara !== texA && stara !== texP) stara.dispose();
        }
      }
      U.uRama.value.set(m.x0, m.yG, 1 / (m.n * m.cellM), m.cellM);
      if (m.srednia) U.uSrednia.value.setRGB(m.srednia[0], m.srednia[1], m.srednia[2]);
      st.mapy++; st.n = m.n; st.cellM = m.cellM; st.L = m.n * m.cellM;
    },
    /** Teren miejsca włączony (planeta) / wyłączony (łąka strony — obraz jak bez owinięcia). */
    wlacz(v) { U.uTeren.value = v ? 1 : 0; },
    /** Kierunek słońca na gruncie [x, y] (światłocień koron). */
    slonce(x, y) { const l = Math.hypot(x, y) || 1; U.uSlonce.value.set(x / l, y / l); },
    /** Początki dróg schowane poza promieniem `r` od (cx, cy); `wl` = false — pas wyłączony. */
    ukryjPoczatki(cx, cy, r, wl = true) { U.uUkryj.value.set(cx, cy, r); U.uUkryjDrogi.value = wl ? 1 : 0; },
    /** Spalony krąg po lądowaniu: środek, promień [m], siła 0…1 (zostaje — trwały ślad). */
    spalenie(cx, cy, R, sila) { U.uSpal.value.set(cx, cy, R); U.uSpalenie.value = Math.max(0, Math.min(1, sila)); },
    stats: () => ({ ...st, wlaczony: U.uTeren.value > 0.5 })
  };
}
