// Lot Bellatorem nad miastem — KAWAŁKI SIATKI BUDYNKÓW (etap 2; uwagi użytkownika 2026-12-05: „mocna wokselizacja”,
// „zamiana skóra → woksele wygląda jak mrugnięcie”).
//
// Obudzony budynek nie zamienia się w kostki. Jego siatka GLB, pocięta płaszczyznami komórek szablonu (`pocietaSiatka`
// w `src/3d/woksele/szablon.js`), rysuje się kawałkami w ramach węzłów solvera: wierzchołek kawałka węzła i leży
// w x_i + v_i · τ + F_i · (p − r_i), gdzie F_i — rama węzła z kernela kObraz (`obraz.js`: kolumny z żywych wiązań
// osiowych, w spoczynku obrót budynku), r_i — pozycja węzła w spoczynku w układzie modelu (bufor danych obrazu),
// p — wierzchołek w układzie modelu. W spoczynku to dokładnie bryła GLB (te same pozycje, normalne, uv i ten sam graf
// materiału budowli `materialCcg` — klon z inną pozycją), więc pobudka jest niewidoczna; przewracająca się wieża to
// obrócony budynek, a gruz niesie kawałki fasady. Kostki wokseli (`wokseleObraz.js`) rysują już tylko wnętrze
// i przełomy (beton).
// ŚLADY TRAFIEŃ (prośba użytkownika 2026-12-06: „sam ostrzał nie ma żadnych efektów”): osmalenie — plamy z szumu
// w układzie modelu, pokrycie rośnie z uszkodzeniem węzła d (kObraz: utracone wiązania przy dziurze); ciemniejsza barwa,
// większa szorstkość, gasnące okna; żar świeżego trafienia z `wZar` solvera (pomarańczowy, gaśnie ~1 s).
//
// BUDYNKI GIĘTE (elementy pierzei `lz-pz-…`, model z `giecie` w `miasto.modele`; zniszczenia budynków giętych, prośba
// użytkownika 2026-12-07): wierzchołek kawałka w ramie węzła z różnicy WYGIĘTYCH punktów modelu — x_i + F_i · J_i⁻¹ ·
// (g(p) − g(r_i)), g — gięcie po łuku (κ, yF z rekordu `iKaw.yz`, wzór `wygnijPunkt` z `giecieBudynkow.js` jak w materiale
// partii giętej `ccg.js`), J_i — rama węzła w spoczynku: postać zamknięta tego, co kObraz liczy z węzłów szablonu
// przedziału krzywizny κb (`iKaw.w`) przy masce wiązań osiowych węzła w spoczynku (dane[2i + 1].z z `zniszczenia.js`):
// cięciwa do sąsiadów wzdłuż x (koniec elementu — kąt κb·(r.x ± dx/2)), promień łuku w y, pion w z, osie bez wiązań —
// iloczyn wektorowy albo rzut ramy startowej. W spoczynku rama F_i = obrót budynku · J_i, więc kawałek leży dokładnie
// jak instancja gięta (pobudka niewidoczna; w Node błąd ≤ 2 cm), a ruch i obrót węzła niesie kawałek jak w prostym
// budynku. Sam obrót + skala zamiast pełnej ramy dawał przy łuku 42 m średnio 0,8 m, a w węzłach bez wiązań pionowych 5 m.
// Siatka na model (tekstury modelu to osobne wiązania), instancje = obudzone budynki tego modelu (rekord jak w partii
// miasta: `iKaw` = (od węzłów w puli, κ, yF, κb) — κ = 0: bez gięcia, `iBmB` = (ziarno, stan, k, flaga) — graf materiału czyta z niego
// ziarno). Przed szablonem siatka zastępcza tego samego układu atrybutów (rozgrzewka pipeline'ów pod kurtyną);
// pocięta siatka wchodzi przez podmianę `geometry` (ten sam pipeline). Bez alokacji w klatce.
// ZAMROŻONY GRUZ (`zniszczenia.js`, prośba użytkownika 2026-12-06: „gruz ma zostać i nie znikać”): budynek wyparty
// z puli solvera ma węzły w magazynie zamrożonych (ZAM_VEC4 vec4 na węzeł: pozycja i w, rama f0–f2, dane obrazu ×2,
// (maska wiązań, żar, 0, 0)); jego rekord `iKaw.x` = ZAMROZONE_OD + początek w magazynie, wierzchołek czyta stamtąd
// (prędkość 0 — gruz stoi), symulacji nie ma.
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, storage, uint, float, vec2, vec3, vec4, positionGeometry, normalLocal, normalize, varyingProperty, varying, select, exp, max, mix,
  smoothstep, mx_noise_float, abs, sin, cos, clamp, min, dot, cross,
} from 'three/tsl';
import { materialCcg } from '../budynki-miasta/ccg.js';
import { KAPPA_ZERO } from '../../src/game/cityPlan/giecieBudynkow.js';

/** Indeks węzła ≥ tyle = węzeł z magazynu zamrożonego gruzu (indeks − ZAMROZONE_OD); dokładny we float32. */
export const ZAMROZONE_OD = 1 << 22;
/** vec4 na węzeł w magazynie zamrożonego gruzu: pozycja (w ≥ 0 — żywy), rama ×3, dane obrazu ×2, (maska, żar, 0, 0). */
export const ZAM_VEC4 = 7;

const REKORD = 8;
/** Żar świeżego trafienia na fasadzie: czas zaniku [s], barwa HDR (jak żar kostek, `wokseleObraz.js`). */
const ZAR_TAU = 1.1;
const ZAR_BARWA = [4.0, 1.25, 0.32];
/** Barwa osmalonej fasady × tyle przy pełnym pokryciu. */
const SADZA_MIN = 0.2;

/**
 * o: { solver, obraz, miasto (modele, tekstury, uklad), U (uniformy materiałów miasta), pliki (modele katalogu), cap
 * (instancji na model), zamrozone (StorageInstancedBufferAttribute magazynu zamrożonego gruzu — ZAM_VEC4 vec4 na węzeł) }.
 * Wynik: { siatki (do sceny), ustawSiatke(plik, siatka), dodaj(b), usun(b), przepisz(b), wyczysc(), rozgrzewka() →
 * przywróć, stats() }. Rekord budynku zamrożonego (b.zamOd ≥ 0): ZAMROZONE_OD + b.zamOd.
 */
export function utworzKawalki({ solver, obraz, miasto, U, pliki, cap = 64, zamrozone }) {
  const MAX = solver.maxNodes;
  const wWezR = storage(solver.atrybuty.wez, 'vec4', 3 * MAX).setName('wokWez').toReadOnly();
  const wRamaR = storage(obraz.atrybuty.rama, 'vec4', 3 * MAX).setName('wokRama').toReadOnly();
  const wDaneR = storage(obraz.atrybuty.dane, 'vec4', obraz.atrybuty.dane.count).setName('wokDane').toReadOnly();
  const wZarR = storage(solver.atrybuty.zar, 'float', MAX).setName('wokZar').toReadOnly();
  const wZamR = storage(zamrozone, 'vec4', zamrozone.count).setName('wokZamrozone').toReadOnly();
  const { uTau, uKlatka, uDx } = obraz.uniformy;
  // ŚLADY TRAFIEŃ na fasadzie: (uszkodzenie węzła d z kObraz, żar świeżego trafienia z wZar solvera)
  const vUszk = varyingProperty('vec2', 'vKawUszk');

  // Wierzchołek kawałka w ramie węzła; martwy węzeł (krater, gaśnięcie) — kawałek zapada się w punkt (bez pikseli).
  // Węzeł z puli solvera albo z magazynu zamrożonego gruzu (indeks ≥ ZAMROZONE_OD): te same wielkości, prędkość 0.
  // Dwa grafy (raz na moduł): prosty (jak dotąd) i gięty (modele pierzei — BUDYNKI GIĘTE w nagłówku).
  const grafPozycji = (giety) => Fn(() => {
    const iK = attribute('iKaw', 'vec4');
    const q = attribute('aWezel', 'float');
    const nl = attribute('normal', 'vec3');
    const i = uint(iK.x.add(q).add(0.5)).toVar('kawI');
    const pw = vec4(0, 0, 0, -1).toVar('kawPw');
    const v = vec3(0).toVar('kawV');
    const f0 = vec4(0).toVar('kawF0');
    const f1 = vec4(0).toVar('kawF1');
    const f2 = vec4(0).toVar('kawF2');
    const r = vec4(0).toVar('kawR');
    const zk = float(0).toVar('kawZk');
    const dD = giety ? float(0).toVar('kawMaskaR') : null;   // maska wiązań osiowych węzła w spoczynku (dane[2i + 1].z)
    If(i.greaterThanEqual(uint(ZAMROZONE_OD)), () => {
      const z = uint(i.sub(uint(ZAMROZONE_OD)).mul(uint(ZAM_VEC4))).toVar('kawZ');
      pw.assign(wZamR.element(z));
      f0.assign(wZamR.element(z.add(uint(1))));
      f1.assign(wZamR.element(z.add(uint(2))));
      f2.assign(wZamR.element(z.add(uint(3))));
      r.assign(wZamR.element(z.add(uint(4))));
      zk.assign(wZamR.element(z.add(uint(6))).y);
      if (giety) dD.assign(wZamR.element(z.add(uint(5))).z);
    }).Else(() => {
      const i3 = uint(uint(3).mul(i)).toVar('kawI3');
      pw.assign(wWezR.element(i3));
      v.assign(wWezR.element(i3.add(uint(1))).xyz);
      f0.assign(wRamaR.element(i3));
      f1.assign(wRamaR.element(i3.add(uint(1))));
      f2.assign(wRamaR.element(i3.add(uint(2))));
      r.assign(wDaneR.element(uint(2).mul(i)));
      zk.assign(wZarR.element(i));
      if (giety) dD.assign(wDaneR.element(uint(2).mul(i).add(uint(1))).z);
    });
    const P = vec3(0).toVar('kawP');
    const N = vec3(nl).toVar('kawN');
    const Us = vec2(0).toVar('kawUs');
    If(pw.w.greaterThanEqual(0), () => {
      const rel = vec3(positionGeometry.sub(r.xyz)).toVar('kawRel');
      const nlR = giety ? vec3(nl).toVar('kawNlR') : nl;     // graf prosty — wierzchołek i normalna jak dotąd
      if (giety) {
        // różnica wygiętych punktów modelu (wierzchołek p, węzeł r) w ramie węzła w spoczynku: obrót o −κ·r.x, x / s
        const kap = float(select(abs(iK.y).lessThan(KAPPA_ZERO), select(iK.y.lessThan(0), float(-KAPPA_ZERO), float(KAPPA_ZERO)), iK.y)).toVar('kawKap');
        const yF = float(iK.z).toVar('kawYF');
        const giecie = (px, py, nazwa) => {
          const a = float(kap.mul(px)).toVar(`kawA${nazwa}`);
          const sa = float(sin(a)).toVar(`kawSa${nazwa}`), hs = float(sin(a.mul(0.5))).toVar(`kawHs${nazwa}`);
          const d = float(py.sub(yF)).toVar(`kawD${nazwa}`);
          return vec2(sa.div(kap).sub(sa.mul(d)), yF.add(hs.mul(hs).mul(2.0).div(kap)).add(cos(a).mul(d))).toVar(`kawG${nazwa}`);
        };
        const gp = giecie(positionGeometry.x, positionGeometry.y, 'P');
        const gr = giecie(r.x, r.y, 'R');
        const D = vec3(gp.sub(gr), positionGeometry.z.sub(r.z)).toVar('kawDg');
        // RAMA W SPOCZYNKU (układ budynku) — postać zamknięta tego, co kObraz (`obraz.js`) liczy z węzłów szablonu
        // przedziału κb przy masce wiązań osiowych węzła w spoczynku: kolumna osi ze swoich wiązań (x — cięciwa do
        // sąsiadów: kąt κb·(r.x ± dx/2), długość s · sin t / t z ograniczeniem 0,55–1,25; y — promień łuku; z — pion),
        // osie bez wiązań jak kObraz (iloczyn wektorowy dwóch znanych albo rzut starej kolumny — rama startowa
        // `wpiszObraz`: obrót κb·r.x, skala s), węzeł bez wiązań — rama startowa po ortogonalizacji. W spoczynku rama
        // węzła F = obrót budynku · Fs, więc wierzchołek = x_i + F · Fs⁻¹ · (g(p) − g(r)) leży dokładnie jak instancja.
        const kapB = float(select(abs(iK.w).lessThan(KAPPA_ZERO), select(iK.w.lessThan(0), float(-KAPPA_ZERO), float(KAPPA_ZERO)), iK.w)).toVar('kawKapB');
        const mR = uint(dD.add(0.5)).toVar('kawMR');
        const bit = (k, nazwa) => float(mR.shiftRight(uint(k)).bitAnd(uint(1))).toVar(`kawB${nazwa}`);
        const bxp = bit(0, 'xp'), bxm = bit(1, 'xm'), byp = bit(2, 'yp'), bym = bit(3, 'ym'), bzp = bit(4, 'zp'), bzm = bit(5, 'zm');
        const mx = float(min(bxp.add(bxm), 1)).toVar('kawMx'), my = float(min(byp.add(bym), 1)).toVar('kawMy'), mz = float(min(bzp.add(bzm), 1)).toVar('kawMz');
        const sR = float(float(1).sub(kapB.mul(r.y.sub(yF)))).toVar('kawSR');
        const a0 = float(kapB.mul(r.x)).toVar('kawA0');
        const c0 = float(cos(a0)).toVar('kawC0'), s0 = float(sin(a0)).toVar('kawS0');
        const sc = float(clamp(sR, 0.55, 1.25)).toVar('kawSc');
        const nX = float(max(bxp.add(bxm), 1)).toVar('kawNX');
        const ax = float(kapB.mul(r.x.add(bxp.sub(bxm).mul(uDx.mul(0.5))))).toVar('kawAx');
        const tX = float(kapB.mul(uDx).mul(nX).mul(0.5)).toVar('kawTX');
        const lx = float(clamp(sR.mul(sin(tX)).div(tX), 0.55, 1.25)).toVar('kawLx');
        const Fx = vec3(mix(vec3(c0.mul(sc), s0.mul(sc), 0), vec3(lx.mul(cos(ax)), lx.mul(sin(ax)), 0), mx)).toVar('kawFsx');
        const Fy = vec3(s0.negate(), c0, 0).toVar('kawFsy');     // promień łuku (ze swoich wiązań i w ramie startowej)
        const Fz = vec3(0, 0, 1).toVar('kawFsz');
        const EPS = vec3(1e-5, 2e-5, 3e-5);
        If(mx.add(my).add(mz).lessThan(0.5), () => {
          // węzeł bez wiązań osiowych (kObraz „samotny” w spoczynku): rama startowa po ortogonalizacji
          Fx.assign(normalize(Fx));
          Fy.assign(normalize(Fy.sub(Fx.mul(dot(Fx, Fy)))));
          Fz.assign(cross(Fx, Fy));
        }).Else(() => {
          If(mx.lessThan(0.5), () => {
            If(my.add(mz).greaterThan(1.5), () => { Fx.assign(cross(Fy, Fz)); }).Else(() => {
              const e = vec3(normalize(select(my.greaterThan(0.5), Fy, Fz))).toVar('kawEx');
              Fx.assign(normalize(Fx.sub(e.mul(dot(Fx, e))).add(EPS)));
            });
            mx.assign(float(1));
          });
          If(my.lessThan(0.5), () => {
            If(mz.add(mx).greaterThan(1.5), () => { Fy.assign(cross(Fz, Fx)); }).Else(() => {
              const e = vec3(normalize(select(mz.greaterThan(0.5), Fz, Fx))).toVar('kawEy');
              Fy.assign(normalize(Fy.sub(e.mul(dot(Fy, e))).add(EPS)));
            });
            my.assign(float(1));
          });
          If(mz.lessThan(0.5), () => {
            If(mx.add(my).greaterThan(1.5), () => { Fz.assign(cross(Fx, Fy)); }).Else(() => {
              const e = vec3(normalize(select(mx.greaterThan(0.5), Fx, Fy))).toVar('kawEz');
              Fz.assign(normalize(Fz.sub(e.mul(dot(Fz, e))).add(EPS)));
            });
          });
        });
        // Fs⁻¹ · v przez iloczyny wektorowe (wzór Cramera)
        const cyz = vec3(cross(Fy, Fz)).toVar('kawCyz');
        const det = float(dot(Fx, cyz)).toVar('kawDet');
        const odwr = (u, nazwa) => vec3(dot(u, cyz), dot(Fx, cross(u, Fz)), dot(Fx, cross(Fy, u))).div(det).toVar(`kawOd${nazwa}`);
        rel.assign(odwr(D, 'P'));
        // normalna: obrót o κ·p.x (wzór `wygnijKierunek`) w układzie budynku, potem przez Fs⁻¹ do ramy węzła
        const an = float(kap.mul(positionGeometry.x)).toVar('kawAn');
        const can = float(cos(an)).toVar('kawCan'), san = float(sin(an)).toVar('kawSan');
        nlR.assign(odwr(vec3(can.mul(nl.x).sub(san.mul(nl.y)), san.mul(nl.x).add(can.mul(nl.y)), nl.z), 'N'));
      }
      const x = vec3(pw.xyz.add(v.mul(uTau))).toVar('kawX');
      P.assign(x.add(f0.xyz.mul(rel.x)).add(f1.xyz.mul(rel.y)).add(f2.xyz.mul(rel.z)));
      N.assign(normalize(f0.xyz.mul(nlR.x).add(f1.xyz.mul(nlR.y)).add(f2.xyz.mul(nlR.z))));
      // żar: klatka trafienia (wZar = numer klatki + 1, 0 — nigdy), gaśnie z czasem ZAR_TAU
      const zar = float(select(zk.greaterThan(0), exp(max(uKlatka.sub(zk), 0).div(60 * ZAR_TAU).negate()), float(0))).toVar('kawZar');
      Us.assign(vec2(f0.w, zar));
    });
    vUszk.assign(Us);
    normalLocal.assign(N);
    return P;
  })();
  const pozycja = grafPozycji(false);
  let pozycjaGieta = null;
  /** Osmalenie: plamy z szumu w układzie modelu, pokrycie rośnie z uszkodzeniem węzła (sąsiedzi dziury ciemnieją nierówno). */
  const vPm = varying(positionGeometry, 'vKawPm');
  const sadzaN = mx_noise_float(vPm.mul(0.07)).mul(0.5).add(0.5);
  const pokrycie = smoothstep(sadzaN, sadzaN.add(0.18), vUszk.x.mul(1.8));
  const zarObraz = vec3(...ZAR_BARWA).mul(vUszk.y).mul(sadzaN.mul(0.6).add(0.4));

  /** Geometria kawałków (atrybuty: position, normal, uv, aWezel) + rekordy instancji z bufora modelu. */
  const geometria = (s, bufor) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2));
    g.setAttribute('aWezel', new THREE.BufferAttribute(s.wezel, 1));
    g.setAttribute('iKaw', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
    g.setAttribute('iBmB', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
    g.instanceCount = 0;
    // AGENT: sfera i pudło z góry. Renderer three przy `sortObjects` liczy `computeBoundingSphere` każdej nowej geometrii
    // przy pierwszym rysunku (także przy `frustumCulled = false`): siatka kawałków to 0,1–0,3 mln wierzchołków, 10–25 ms
    // w klatce pierwszej pobudki modelu (taran z dopalaczem budzi kilka modeli naraz). Pozycje i tak przestawia
    // wierzchołek (ramy węzłów) — granice geometrii nic tu nie znaczą.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e7, -1e7), new THREE.Vector3(1e7, 1e7, 1e7));
    return g;
  };
  const zastepcza = () => ({
    pos: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), nor: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uv: new Float32Array(6), wezel: new Float32Array(3), nTroj: 1,
  });

  const modele = new Map();
  const siatki = [];
  for (const plik of pliki) {
    const m = miasto.modele.get(plik);
    const tekstury = miasto.tekstury(plik);
    if (!m || !tekstury) continue;
    const baza = materialCcg(U, plik, m.raport, tekstury, { partia: true });
    const mat = baza.clone();
    mat.name = `kawałki ${plik}`;
    // model pierzei giętej: graf z gięciem (jeden na moduł, tworzony przy pierwszym takim modelu)
    if (m.giecie && !pozycjaGieta) pozycjaGieta = grafPozycji(true);
    mat.positionNode = m.giecie ? pozycjaGieta : pozycja;
    // ślady trafień: osmalenie (barwa, szorstkość, gasnące okna) i żar świeżego trafienia
    mat.colorNode = vec4(baza.colorNode.rgb.mul(mix(float(1), float(SADZA_MIN), pokrycie)), 1);
    mat.roughnessNode = mix(baza.roughnessNode, float(0.95), pokrycie);
    mat.emissiveNode = baza.emissiveNode.mul(float(1).sub(pokrycie.mul(0.9))).add(zarObraz);
    const dane = new Float32Array(REKORD * cap);
    const bufor = new THREE.InstancedInterleavedBuffer(dane, REKORD, 1);
    const geo = geometria(zastepcza(), bufor);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `kawałki ${plik}`;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = false;
    const wpis = { plik, mesh, mat, bufor, dane, lista: [], gotowa: false, trojkaty: 0, dotyk: 0, wRozgrzewce: false };
    modele.set(plik, wpis);
    siatki.push(mesh);
  }

  const P = miasto.uklad.pozycje;
  // ROZGRZEWKA I DOTYK: siatka z dwiema instancjami MARTWYCH węzłów (MAX − 2, MAX − 1 — pula ich nie przydziela,
  // `zniszczenia.js`) rysuje się bez pikseli, a three tworzy przy tym graf materiału (pass sceny i cienia), bufory GPU
  // i grupy wiązań. AGENT: szablony najbliższych modeli przychodzą W TRAKCIE rozgrzewki pod kurtyną — podmieniona siatka
  // musi dostać ten sam stan (`rozgrzewa`), inaczej pierwsza pobudka budowała graf w klatce (taran z dopalaczem: trzy
  // modele naraz, ~200 ms). Siatka z szablonu po rozgrzewce rysuje się tak jedną klatkę (`dotyk`, `klatka()`): graf
  // trafia wtedy w gotowy (ten sam klucz — układ atrybutów i materiał), a bufory kilku–kilkunastu MB powstają przy
  // przyjściu szablonu, nie w klatce pierwszej pobudki.
  let rozgrzewa = false, nrKlatki = 0;
  const dotyk = [];
  const stanMartwy = (wpis) => {
    const d = wpis.dane;
    for (let k = 0; k < 2; k++) { d[REKORD * k] = MAX - 2 + k; d[REKORD * k + 4] = 0; d[REKORD * k + 6] = 1; }
    wpis.bufor.needsUpdate = true;
    wpis.mesh.geometry.instanceCount = 2;
    wpis.mesh.visible = true;
  };
  /** Jedna klatka z martwymi instancjami (siatka bez obudzonych budynków; powrót w `klatka()`). */
  const dotknij = (wpis) => {
    if (wpis.lista.length) return;
    stanMartwy(wpis);
    wpis.dotyk = nrKlatki + 1;
    if (!dotyk.includes(wpis)) dotyk.push(wpis);
  };
  const zapisz = (wpis) => {
    const d = wpis.dane;
    wpis.lista.forEach((b, k) => {
      const o = REKORD * k;
      d[o] = b.zamOd >= 0 ? ZAMROZONE_OD + b.zamOd : b.od; d[o + 1] = b.luk ? b.kappa : 0; d[o + 2] = b.luk ? b.yF : 0; d[o + 3] = b.luk ? b.kBin : 0;
      d[o + 4] = P[b.i]?.ziarno ?? 0; d[o + 5] = 0; d[o + 6] = P[b.i]?.k ?? 1; d[o + 7] = 0;
    });
    wpis.bufor.needsUpdate = true;
    wpis.mesh.geometry.instanceCount = wpis.lista.length;
    wpis.mesh.visible = wpis.gotowa && wpis.lista.length > 0 && !wpis.mesh.userData.wylaczona;
  };

  return {
    siatki,
    /** Pocięta siatka modelu z szablonu: NOWA siatka z tym samym materiałem (ten sam układ atrybutów, ten sam pipeline). */
    ustawSiatke(plik, s) {
      const wpis = modele.get(plik);
      if (!wpis || !s || !s.nTroj) return false;
      // AGENT: nie `mesh.geometry = …` na siatce już rysowanej — three r183 `RenderObject.setGeometry` zeruje atrybuty,
      // ale nie `vertexBuffers`: pierwszy rysunek po podmianie szedł ze starymi buforami zastępczymi (3 wierzchołki)
      // i budynek znikał. Starej geometrii też nie zwalniać — dispose niszczy bufor GPU wspólnego
      // InstancedInterleavedBuffer instancji („Buffer used in submit while destroyed”).
      // AGENT: i NOWY bufor rekordów instancji — nowa InterleavedBufferAttribute na buforze, który ma już bufor GPU
      // (rozgrzewka), three r183 tworzy bez wysyłki danych i od razu uznaje za aktualną (`Attributes.update` →
      // `createAttribute` nie pisze do istniejącego bufora): pierwsza pobudka modelu z szablonem po rozgrzewce rysowała
      // kawałki z rekordami rozgrzewki (węzły martwe) i budynek znikał do następnej zmiany rekordów.
      wpis.dane = new Float32Array(REKORD * cap);
      wpis.bufor = new THREE.InstancedInterleavedBuffer(wpis.dane, REKORD, 1);
      const stara = wpis.mesh;
      const nowa = new THREE.Mesh(geometria(s, wpis.bufor), wpis.mat);
      nowa.name = stara.name;
      nowa.frustumCulled = false;
      nowa.castShadow = true;
      nowa.receiveShadow = true;
      nowa.visible = false;
      const rodzic = stara.parent;
      if (rodzic) { rodzic.add(nowa); rodzic.remove(stara); }
      siatki[siatki.indexOf(stara)] = nowa;
      wpis.mesh = nowa;
      wpis.gotowa = true;
      wpis.trojkaty = s.nTroj;
      zapisz(wpis);
      // w rozgrzewce — jak reszta siatek do jej końca (i dotyk po niej: szablon mógł przyjść tuż przed końcem); po niej —
      // jedna klatka z martwymi instancjami (ROZGRZEWKA I DOTYK)
      if (rozgrzewa) { stanMartwy(wpis); wpis.wRozgrzewce = true; } else dotknij(wpis);
      return true;
    },
    /** Co klatkę przed rysunkiem (`zniszczenia.klatka`): siatki po jednej klatce dotyku wracają do swoich instancji. */
    klatka() {
      nrKlatki++;
      for (let i = dotyk.length - 1; i >= 0; i--) {
        const wpis = dotyk[i];
        if (nrKlatki <= wpis.dotyk) continue;
        dotyk.splice(i, 1);
        wpis.dotyk = 0;
        zapisz(wpis);
      }
    },
    /** Budynek obudzony (b.od — początek węzłów w puli): kawałki jego modelu rysują się od tej klatki. */
    dodaj(b) {
      const wpis = modele.get(b.plik);
      if (!wpis || !wpis.gotowa || wpis.lista.includes(b) || wpis.lista.length >= cap) return false;
      wpis.lista.push(b);
      zapisz(wpis);
      return true;
    },
    usun(b) {
      const wpis = modele.get(b.plik);
      if (!wpis) return;
      const k = wpis.lista.indexOf(b);
      if (k < 0) return;
      wpis.lista.splice(k, 1);
      zapisz(wpis);
    },
    /** Rekord budynku od nowa (zamrożenie: węzły z puli solvera → magazyn zamrożonego gruzu). */
    przepisz(b) {
      const wpis = modele.get(b.plik);
      if (wpis && wpis.lista.includes(b)) zapisz(wpis);
    },
    wyczysc() { for (const wpis of modele.values()) { wpis.lista.length = 0; zapisz(wpis); } },
    odswiez() { for (const wpis of modele.values()) zapisz(wpis); },
    ma(plik) { return !!modele.get(plik)?.gotowa; },
    /** Rozgrzewka pod kurtyną: każda siatka widoczna z dwiema instancjami martwych węzłów (bez pikseli). Zwraca przywrócenie. */
    rozgrzewka() {
      const stan = [];
      rozgrzewa = true;
      for (const wpis of modele.values()) {
        stan.push([wpis, wpis.dane.slice(0, 2 * REKORD), wpis.mesh.geometry.instanceCount, wpis.mesh.visible]);
        stanMartwy(wpis);
      }
      return () => {
        rozgrzewa = false;
        for (const [wpis, kopia, n, vis] of stan) {
          wpis.dane.set(kopia, 0);
          wpis.bufor.needsUpdate = true;
          wpis.mesh.geometry.instanceCount = n;
          wpis.mesh.visible = vis;
        }
        for (const wpis of modele.values()) zapisz(wpis);
        for (const wpis of modele.values()) if (wpis.wRozgrzewce) { wpis.wRozgrzewce = false; dotknij(wpis); }
      };
    },
    stats(szczegoly = false) {
      let instancje = 0, trojkaty = 0, gotowe = 0;
      for (const wpis of modele.values()) { instancje += wpis.lista.length; trojkaty += wpis.trojkaty * wpis.lista.length; if (wpis.gotowa) gotowe++; }
      const out = { modele: modele.size, gotowe, instancje, trojkaty };
      if (szczegoly) {
        out.lista = [...modele.values()].map((w) => ({
          plik: w.plik, gotowa: w.gotowa, instancje: w.lista.length, trojkaty: w.trojkaty, widoczna: w.mesh.visible, wScenie: !!w.mesh.parent,
          licznik: w.mesh.geometry.instanceCount, wierzcholki: w.mesh.geometry.getAttribute('position').count, od: w.lista.map((b) => b.od),
        }));
      }
      return out;
    },
  };
}
