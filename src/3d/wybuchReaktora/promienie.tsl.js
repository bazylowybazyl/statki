// PROMIENIE WYBUCHU REAKTORA („god rays”) — ta sama technika co smugi Słońca (`src/3d/slonce/smugiSlonca.js`): CIEŃ BRYŁY z
// prawdziwych sylwetek w masce biegunowej wokół źródła. Nie wzór z szumu po kącie (użytkownik odrzucił go przy Słońcu).
//
//  ZNACZNIK: kwad w płaszczyźnie środka wybuchu (`utworzKwadPromieni`, koniec kolejki wybuchu, test głębi, zmienia tylko alfę)
//    odejmuje `PRZESUNIECIE_WYBUCHU` od alfy wszystkiego, co leży ZA wybuchem. Nieprzesunięte = stoi przed nim = zasłania:
//    płyty wraku, szczątki, okręty; niebo, planeta i ring za wybuchem nie rzucają klinów.
//  KERNEL 1 (kąty × promienie): E — czy punkt leży za wybuchem; w źródle też G — ile z niego świeci (jasność sceny wobec jasności
//    fazy): kula widziana przez szczeliny kadłuba i żar między ciemnymi kawałkami chmury świecą, ciemne miejsca nie.
//  KERNEL 2: światło źródła wzdłuż kąta × iloczyn E na zewnątrz — ostro, ±1° i ±6° (półcień); bufor kątów — początek zasłony.
//  „UBER” (`zastosujPromienieWybuchu`, przed blaskiem Słońca): w cieniu gaśnie ta część piksela, którą dało ZALANIE wybuchu
//    (wzór `swiatloTSL`), a w świetle dochodzi mgiełka barwy fazy. Zasięg w długościach okrętu.
// Wybuchu nie ma → kernele nie idą, gałąź „uber” stoi, przesunięcie 0 (znaczniki Słońca czytają te same liczby).
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Return, atan, clamp, cos, exp, float, floor, int, inverseSqrt, length, log, max, min, mix, pow, select, sin, smoothstep, storage, texture, textureStore, uint, uniform, uv, uvec2, vec2, vec3, vec4, instanceIndex } from 'three/tsl';
import { celSmug } from '../slonce/smugiSlonca.js';
import { PROG_PRZESUNIECIA, PRZESUNIECIE_WYBUCHU } from '../slonce/slonceWybory.js';
import { PROMIENIE_TUNE } from './promienieProfil.js';
import { STROJENIE } from './fable/profil.js';

/** Maska: kąty × promienie; `wZrodla` — teksele promienia w źródle (liniowo), reszta logarytmicznie do końca zasięgu. */
export const PROMIENIE_MASKA = Object.freeze({ katy: 1024, promienie: 96, wZrodla: 24 });
const PROBKI = 4, DWA_PI = Math.PI * 2, NA = PROMIENIE_MASKA.katy, NR = PROMIENIE_MASKA.promienie, NT = PROMIENIE_MASKA.wZrodla, T1 = NT / NR;
/** Półcień po kącie: krok [°] i liczba próbek z każdej strony. */
const SRODKOWY = [0.5, 2], SZEROKI = [1.0, 6];

const rhoT = (t, lnK) => select(t.lessThan(T1), t.div(T1), exp(t.sub(T1).div(1 - T1).mul(lnK)));
const tRho = (rho, lnK) => clamp(select(rho.lessThan(1), rho.mul(T1), log(max(rho, 1)).div(lnK).mul(1 - T1).add(T1)), 0, 1);
/** 1 — piksel leży za wybuchem (albo niebo), 0 — stoi przed nim (lustro `zaWybuchem`). */
const zaTSL = (a) => clamp(float(1).sub(a).div(1 - PROG_PRZESUNIECIA), 0, 1);

/** Promienie pierścieni kwadu znacznika [L] i jak daleko ZA środkiem leżą: w źródle płaszczyzna środka, dalej w bok — głębiej. */
const PIERSCIENIE = [0.35, 0.7, 1.1, 1.6, PROMIENIE_TUNE.koniec * 1.25], cofniecie = (r) => Math.max(0, Math.min(r, 1.6) - 0.7) * 1.42;
/**
 * Kwad znacznika (jednostka = L; ustawia go wybuch: środek, obrót kamery) — płytki lej cofający się od kamery: okręt stojący
 * OBOK wybuchu rzuca cień cały, a płaszczyzna przez środek przecinała jego kadłub na część zasłaniającą i „tło” (czarny dziób).
 * `glebia` — własny węzeł głębi (przy planecie kwad staje przed gruntem).
 */
export function utworzKwadPromieni(glebia = null) {
  const m = new THREE.NodeMaterial();
  m.name = 'Wybuch reaktora — znacznik promieni';
  m.lights = false; m.fog = false; m.transparent = true; m.depthWrite = false; m.depthTest = true; m.side = THREE.DoubleSide; m.forceSinglePass = true;
  m.blending = THREE.CustomBlending;
  m.blendEquation = m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrc = THREE.ZeroFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor;
  m.fragmentNode = vec4(0, 0, 0, -PRZESUNIECIE_WYBUCHU);
  if (glebia) m.depthNode = glebia;
  const s = new THREE.Mesh(lej(), m);
  s.name = 'Wybuch reaktora — znacznik promieni'; s.frustumCulled = false; s.castShadow = s.receiveShadow = false; s.renderOrder = 70; s.visible = false;
  return s;
}

function lej(N = 24) {
  const p = [0, 0, 0], ix = [];
  PIERSCIENIE.forEach((r, k) => {
    for (let i = 0; i < N; i++) p.push(Math.cos(i / N * DWA_PI) * r, Math.sin(i / N * DWA_PI) * r, -cofniecie(r));
    for (let i = 0; i < N; i++) {
      const a = 1 + k * N + i, b = 1 + k * N + (i + 1) % N;
      if (k === 0) ix.push(0, a, b); else ix.push(a - N, a, b, a - N, b, b - N);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  return g;
}

/** Uniformy, tekstury i 2 kernele promieni przy blasku `B` (Core3D, post nowej gry) → `B.promienie`. */
export function zbudujPromienieWybuchu(B, sceneTexture, bezpieczny) {
  const v4 = () => uniform(new THREE.Vector4(0, 0, 0, 0));
  const bufor = new THREE.StorageBufferAttribute(new Float32Array(NA), 1);
  const S = {
    uZr: v4(),       // środek i promień źródła [pół wysokości kadru, y w górę], ln(koniec / promień)
    uPar: v4(),      // szer. / wys., L na ekranie [pół wysokości], zasięg mgiełki [L], —
    uSila: v4(),     // mgiełka [HDR], gaszenie zalania, 1 — promienie w tym renderze, podgląd narzędzi
    uBarwa: v4(),    // barwa mgiełki, jasność pełnego źródła
    uZal: v4(),      // zalanie: A, moc rdzenia, promień rdzenia, biel
    uZal2: v4(),     // promień bieli
    maska: celSmug('promienieWybuchu.maska', NA, NR),
    suma: celSmug('promienieWybuchu.suma', NA, NR),
    scena: sceneTexture, bezpieczny, bufor,
    zasRW: storage(bufor, 'float', NA).setName('promienieWybuchuZaslona'),
    zasRO: storage(bufor, 'float', NA).toReadOnly().setName('promienieWybuchuZaslonaOdczyt'),
    kernele: []
  };
  // 1) MASKA
  S.kernele.push(Fn(() => {
    If(instanceIndex.greaterThanEqual(uint(NA * NR)), () => { Return(); });
    const i = instanceIndex.mod(uint(NA)).toVar(), j = instanceIndex.div(uint(NA)).toVar();
    const th = float(i).add(0.5).mul(DWA_PI / NA).sub(Math.PI).toVar();
    const kier = vec2(cos(th), sin(th)).mul(S.uZr.z).toVar();
    const wZr = j.lessThan(uint(NT)).toVar();
    const e = float(0).toVar(), g = float(0).toVar();
    for (let k = 0; k < PROBKI; k++) {
      const q = S.uZr.xy.add(kier.mul(rhoT(float(j).add((k + 0.5) / PROBKI).div(NR), S.uZr.w))).toVar();
      const uvS = vec2(q.x.div(S.uPar.x).mul(0.5).add(0.5), float(0.5).sub(q.y.mul(0.5))).toVar();
      const za = float(1).toVar(), sw = float(1).toVar();      // poza kadrem — pusto i świeci
      If(uvS.x.greaterThanEqual(0).and(uvS.y.greaterThanEqual(0)).and(uvS.x.lessThanEqual(1)).and(uvS.y.lessThanEqual(1)), () => {
        const c = bezpieczny(texture(sceneTexture, uvS)).toVar();
        za.assign(zaTSL(c.a));
        sw.assign(select(wZr, smoothstep(S.uBarwa.w.mul(0.2), S.uBarwa.w, max(c.r, max(c.g, c.b))), float(1)));
      });
      e.addAssign(za); g.addAssign(za.mul(sw));
    }
    textureStore(S.maska, uvec2(i, j), vec4(e.div(PROBKI), g.div(PROBKI), 0, 1));
  })().compute(NA * NR).setName('promienieWybuchuMaska'));
  // 2) ŚWIATŁO wzdłuż kąta
  {
    const wej = texture(S.maska, vec2(0)), przes = [0];
    for (let k = 1; k <= SRODKOWY[1]; k++) przes.push(k * SRODKOWY[0] / 360, -k * SRODKOWY[0] / 360);
    const nS = przes.length;
    for (let k = 1; k <= SZEROKI[1]; k++) przes.push(k * SZEROKI[0] / 360, -k * SZEROKI[0] / 360);
    S.kernele.push(Fn(() => {
      If(instanceIndex.greaterThanEqual(uint(NA)), () => { Return(); });
      const i = instanceIndex.toVar(), u0 = float(i).add(0.5).div(NA).toVar();
      const G = przes.map(() => float(0).toVar()), P = przes.map(() => float(1).toVar());
      const waga = float(0).toVar(), tZas = float(T1).toVar(), jest = float(0).toVar();
      Loop({ start: int(0), end: int(NR), type: 'int', condition: '<' }, ({ i: j }) => {
        const v = float(j).add(0.5).div(NR).toVar(), w = select(j.lessThan(int(NT)), v, float(0)).toVar();
        waga.addAssign(w);
        const T = przes.map((o, k) => {
          const m = texture(wej, vec2(u0.add(o), v), float(0)).toVar();
          G[k].addAssign(m.g.mul(w));                                 // w źródle: światło ważone polem
          P[k].mulAssign(select(w.greaterThan(0), float(1), m.r));    // na zewnątrz: raz zasłonięte zostaje w cieniu
          return G[k].div(waga).mul(P[k]);
        });
        If(jest.lessThan(0.5).and(P[0].lessThan(0.9)), () => { tZas.assign(float(j).div(NR)); jest.assign(1); });
        let sm = T[0], sw = T[0];
        for (let k = 1; k < nS; k++) sm = sm.add(T[k]);
        for (let k = nS; k < przes.length; k++) sw = sw.add(T[k]);
        textureStore(S.suma, uvec2(i, uint(j)), clamp(vec4(T[0], sm.div(nS), sw.div(przes.length - nS + 1), P[0]), vec4(0), vec4(1)));
      });
      S.zasRW.element(i).assign(tZas);
    })().compute(NA).setName('promienieWybuchuSuma'));
  }
  S.odczyt = texture(S.suma, uv());
  S.dispose = () => { S.maska.dispose(); S.suma.dispose(); for (const k of S.kernele) k.dispose?.(); };
  B.promienie = S;
  return S;
}

/** Promienie w „uber” (przed blaskiem Słońca, który zdejmuje znaczniki z alfy): `uvTex` — UV kwadu (v od góry). */
export function zastosujPromienieWybuchu(S, sceneColor, uvTex, uAspect) {
  const T = PROMIENIE_TUNE, Z = STROJENIE.zasieg;
  If(S.uSila.z.greaterThan(0.5), () => {
    const p = vec2(uvTex.x.mul(2).sub(1).mul(uAspect), float(1).sub(uvTex.y).mul(2).sub(1));
    const d = p.sub(S.uZr.xy).toVar(), D = length(d).toVar();
    const r = D.div(max(S.uPar.y, 1e-6)).toVar();                    // [L]
    If(r.lessThan(T.koniec), () => {
      const R = max(S.uZr.z, 1e-6).toVar(), rho = D.div(R).toVar(), lnK = S.uZr.w;
      const u = atan(d.y, d.x.add(1e-12)).mul(1 / DWA_PI).add(0.5).toVar();
      const v = clamp(tRho(rho, lnK).sub(0.5 / NR), 0.5 / NR, 1 - 0.5 / NR);
      const Tv = clamp(texture(S.odczyt, vec2(u, v), float(0)), vec4(0), vec4(1)).toVar();
      const rz = rhoT(S.zasRO.element(uint(clamp(floor(u.mul(NA)), 0, NA - 1))), lnK);
      const dz = max(rho.sub(rz), 0).mul(R).div(max(S.uPar.y, 1e-6)).toVar();     // od początku zasłony [L]
      const swiatlo = mix(mix(Tv.x, Tv.y, smoothstep(T.polcienOd, T.polcienSrodekDo, dz)), Tv.z, smoothstep(T.polcienSzerokiOd, T.polcienSzerokiDo, dz)).toVar();
      const wz = smoothstep(0.85, 1.3, rho).toVar();                // nad samym źródłem bez cieni
      // piksel przed wybuchem zostaje sylwetką; skala całego przesunięcia — krawędź MSAA to ułamek, nie ząbek
      const za = clamp(float(1).sub(S.bezpieczny(texture(S.scena, uvTex, float(0))).a).div(PRZESUNIECIE_WYBUCHU), 0, 1).toVar();
      // CIEŃ W ZALANIU: ułamek piksela, który dało światło wybuchu (P + biel z `swiatloTSL`)
      const r2 = r.mul(r).toVar(), x = r.div(max(S.uZal.z, 1e-3)), y = r.div(max(S.uZal2.x, 1e-3));
      const sur = S.uZal.x.mul(pow(float(3.24).div(r2.add(0.35)), float(1.3))).add(S.uZal.y.mul(exp(x.mul(x).negate()))).toVar();
      const zal = sur.mul(inverseSqrt(sur.mul(sur).div(121).add(1))).mul(float(1).sub(smoothstep(Z[0], Z[1], r))).add(S.uZal.w.mul(exp(y.mul(y).negate())));
      // (× 2: błona fali i bloom też są światłem wybuchu — bez zapasu krawędź fali odcinała się w cieniu ostrym kołem)
      const ulamek = clamp(zal.mul(2).div(max(max(sceneColor.r, max(sceneColor.g, sceneColor.b)), 1e-3)), 0, 1);
      sceneColor.rgb.mulAssign(float(1).sub(S.uSila.y.mul(float(1).sub(swiatlo)).mul(ulamek).mul(wz).mul(mix(float(T.naZaslonie), float(1), za))));
      // MGIEŁKA
      const re = max(D.sub(R), 0).div(max(S.uPar.y, 1e-6)).div(max(S.uPar.z, 1e-3)).toVar();
      const mg = exp(re.negate()).mul(1 - T.rdzenUdzial).add(exp(re.div(-T.rdzen)).mul(T.rdzenUdzial)).mul(float(1).sub(smoothstep(T.koniecOd * T.koniec, T.koniec, r)));
      sceneColor.rgb.addAssign(max(S.uBarwa.xyz.mul(min(S.uSila.x.mul(mg).mul(mix(float(T.wZrodle), swiatlo, wz)).mul(za), float(4))), vec3(0)));
      If(S.uSila.w.greaterThan(0.5), () => { sceneColor.rgb.assign(vec3(swiatlo.mul(mg), za.mul(0.25), 0)); });
    });
  });
}
