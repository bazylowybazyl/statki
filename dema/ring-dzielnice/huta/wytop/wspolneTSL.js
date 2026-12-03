// HUTA — wytop: WSPÓLNE WĘZŁY TSL (uniformy elementu, szumy, światło komory). Funkcje wklejane (bez layoutu).
//
// Wszystkie materiały wytopu (kula, wyposażenie komory, ziarna, nitka i granulki żużla, iskry) czytają JEDEN zestaw uniformów
// i liczą światło w UKŁADZIE KOMORY (początek = środek kuli, y w górę; liczby małe — bez kłopotów z precyzją świata
// 7 mln j.): słońce z cieniem obrzeża studni i cieniem kuli, niebo z otwartej góry, światło kuli (barwa metalu × moc
// z temperatury × (R / d)²).
//
// EGZEMPLARZE (bateria trzech pieców, etap 0): WĘZŁY uniformów powstają RAZ na moduł (`wytopNodes()` — jeden graf
// i jeden komplet pipeline'ów niezależnie od liczby kotłów), a każdy egzemplarz ma własny ZESTAW WARTOŚCI
// (`createWytopValues()` — uchwyty `{ value }` / `{ array }`; kod klatki pisze `U.x.value` jak dawniej). Węzeł czyta
// wartość egzemplarza siatki, która się rysuje (`uniform().onObjectUpdate`; tablice — aktualizacja OBJECT z kopią
// tablicy egzemplarza): stan wisi w `userData.wytop` siatki albo przodka (`wytopStateOf`), siatka bez stanu dostaje
// wartości domyślne. Ten sam WGSL co przy uniformach wbudowanych w graf (tablice ze stałą nazwą — pułapka 25).
// PODZIAŁ WARTOŚCI: `WYTOP_SCENA` (słońce, niebo, strojenie — wspólne), kamera (`cam`, `frame` — w układzie egzemplarza),
// reszta to stan KOTŁA; materiały LINII czytają zestaw linii (osobny egzemplarz): metal linii `WYTOP_METAL_LINII`
// (`setLineMetal`) i stan kotła widziany z linii `WYTOP_KOCIOL_DLA_LINII` (`syncLineValues` — strona jednego kotła).
import * as THREE from 'three';
import { NodeUpdateType } from 'three/webgpu';
import {
  If, Loop, abs, clamp, dot, exp, float, floor, fract, int, length, max, min, mix, mod, pow, sin, smoothstep,
  sqrt, step, uniform, uniformArray, vec2, vec3, vec4
} from 'three/tsl';
import { KOMORA } from './geometria.js';
import { MODES } from './kula.js';
import { POOL } from './komora.js';
import { MASA_CELLS } from './masa.js';
import { GAZ_PROCES } from './gaz.js';

export const LUMA = vec3(0.2126, 0.7152, 0.0722);
const v4 = () => new THREE.Vector4(0, 0, 0, 0);
const v3 = () => new THREE.Vector3(0, 0, 0);

/**
 * Uniformy elementu: [nazwa, rodzaj] (v4 / v3 — od zer, pułapka 46). Opis:
 *   ball      promień (≥ 0,5 także bez kuli), kąt obrotu, temperatura, czas symulacji
 *   ball2     prędkość zmarszczek [rad/s], tempo wtopień 0…1, stożek czapy pod nitką: wysokość [ułamek R], szerokość [rad]
 *   off       środek kupy / kuli (kołysanie w polu; przy zrzucie — spadek do leja)
 *   port      0, 0, żużel w rurociągu i dzwonie ssawy 0…1, chłód strefy wsadu 0…1
 *   slag2     liczba wysp żużla w tablicy, stożek pod nitką 0…1, „ogon” spadającej kuli 0…1, 0
 *   thr0…2    nitka żużla: korzeń xyz + początek odcinka | wylot dzwonu + koniec odcinka | punkt kontrolny + grubość
 *   mach      maszyneria: dosunięcie segmentów cewek ku osi [j.], promień pierścienia, zjazd segmentów [j.], wysokość osi [j.]
 *   cage      środek klatki cewek (idzie za kołysaniem bryły w polu)
 *   grav      pierścień bramy 0 g: faza świateł [obroty], obieg 0…1 (generator pracuje), grawitacja 0…1, brama otwarta
 *   disp      WYŚWIETLACZ GRAWITACJI: faza obiegu szewronów [ułamek komórki], obrót 0…1, faza spływu [ułamek], jasność
 *   dcol      barwa × jasność wyświetlacza = światło robocze komory
 *   vor       ZASYSANIE: siła wiru 0…1, kąt skręcenia [rad], wgłębienie nad gardzielą [j.], promień lustra w spoczynku [j.]
 *   fun       lej: poziom metalu [y], najwyższy poziom [y], żar ścian 0…1, żar gardzieli 0…1
 *   fall      zrzut: wydłużenie w pionie, zwężenie w poziomie, wlanie kuli w masę 0…1, czas od zetknięcia [s] (−1 — przed)
 *   mass      masa w leju: promień odwzorowania wzoru [j.], płaskość 0…1, oś kuli w chwili zetknięcia x, z
 *   mass2     masa w leju: średnia grubość w pierwszym pierścieniu, odwzorowanie płaskie 0…1, kołysanie 0…1, jezioro ustalone 0…1
 *   heap      kupa: promień obrysu, średni żar 0…1, promień źródła światła, promień cienia
 *   limb      domieszka barwy przy brzegu tarczy (miedź: zielonkawa poświata), siła
 *   cam       kamera w układzie komory
 *   frame     postęp kroku 0…1, px na jednostkę × odległość, najmniejszy rozmiar ziarna [px], kąt piksela na kuli
 *   sunDir    kierunek ku słońcu (komora); sunColor; ambient — niebo z otwartej góry
 *   light     barwa światła kuli (rgb), moc
 *   glow      żar cewek, radiatorów, wylotu odbieralnika, kula czysta 0…1
 *   work      światło robocze komory 0…1; żar nitki żużla przy dzwonie 0…1; 0; 0
 *   ramp0…3, slag, slagHot, spark, shade0…2, vein — barwy metalu i rudy
 *   grain     promień bryłki, połysk żyłek, jasność rudy, przepływ przez granicę 0 g (0…1)
 *   mlook     (bateria, etap 1) WYGLĄD METALU KOTŁA poza barwą: przygaszenie żaru 0…1 (1 − moc żaru; glin „Realnie,
 *             ciemniejszy”), srebrne lustro 0…1 (ciekły glin odbija komorę), jasność kożucha tlenku, (K2-W) odbarwienie światła
 *             roboczego na rudzie kotła 0…1 (boksyt pod cyjanem — ochra, nie oliwka) — stal i miedź: zera
 *   oxy, oxy2, oxy3   ODCIĄG I TLEN (`odciag.js`): faza impulsów [przedziały], napełniany zbiornik, przepływ odciągu 0…1,
 *             otwarcie żaluzji | napełnienie zbiorników 0…2, opróżniany | droga do napełnianego [j.], z odgałęzienia,
 *             okapy ssą 0…1, dopływ do zbiorników 0…1
 */
const VEC_KEYS = Object.freeze([
  ['ball', 4], ['ball2', 4], ['off', 3], ['port', 4], ['slag2', 4], ['thr0', 4], ['thr1', 4], ['thr2', 4], ['mach', 4],
  ['cage', 3], ['grav', 4], ['disp', 4], ['dcol', 3], ['vor', 4], ['fun', 4], ['fall', 4], ['mass', 4], ['mass2', 4],
  ['heap', 4], ['limb', 4], ['cam', 3], ['frame', 4], ['sunDir', 3], ['sunColor', 3], ['ambient', 3], ['light', 4],
  ['glow', 4], ['work', 4], ['ramp0', 3], ['ramp1', 3], ['ramp2', 3], ['ramp3', 3], ['slag', 3], ['slagHot', 3],
  ['spark', 3], ['shade0', 3], ['shade1', 3], ['shade2', 3], ['vein', 3], ['grain', 4], ['oxy', 4], ['oxy2', 4], ['oxy3', 4],
  ['mlook', 4]
]);
/** Strojenie wyglądu (demo: `__wytop.tune`) — wartości początkowe. */
const TUNE = Object.freeze({
  t1: [0.5, 0.32, 5.5, 1.0],       // jasność żaru, emisyjność (reszta = odbicie komory), gęstość komórek, kontrast komórek
  t2: [0.55, 1.0, 1.0, 0.0042],    // żar odbitego nieba (0 = czerń), moc odbić jasnych, moc słońca, amplituda zmarszczek
  t3: [0.9, 0.62, 0.6, 1.0],       // pociemnienie brzegu: wykładnik, głębokość; moc światła kuli na komorze; żar ziaren
  t4: [1.0, 1.0, 1.0, 1.0],        // mnożnik pokrycia kadru, jasność cewek, jasność lamp, jasność iskier
  t5: [1.0, 1.0, 1.0, 1.0],        // kontrast mapy temperatury, pasy grzania cewek, żar nitki żużla, żar granulek
  t6: [0.008, 1.0, 0.13, 1.0]      // żużel: miękkość brzegu [rad], żar, menisk metalu przy brzegu, połysk
});
/**
 * Tablice uniformów: [długość (vec4), stała nazwa bufora]. `masa` — komórki pola grubości (`masa.js`): grubość rysowana [j.],
 * ostygnięcie 0…1; `duct` — gaz w przedziałach rury zbiorczej [t] (`view.gazRura`, po cztery w wektorze).
 */
const ARRAYS = Object.freeze({
  modes: [MODES / 4, 'WytopMody'],
  ripples: [POOL.ripples, 'WytopZmarszczki'],
  floes: [POOL.floes * 2, 'WytopKry'],
  masa: [MASA_CELLS, 'WytopMasa'],
  duct: [GAZ_PROCES.ductBuckets / 4, 'WytopRura']
});

/** Wartości SCENY (słońce, niebo, strojenie wyglądu) — w baterii jednakowe dla wszystkich zestawów. */
export const WYTOP_SCENA = Object.freeze(['sunDir', 'sunColor', 'ambient', 't1', 't2', 't3', 't5', 't6']);
/** Kamera egzemplarza (każdy zestaw w swoim układzie: kocioł — układ komory, linia — układ linii). */
export const WYTOP_KAMERA = Object.freeze(['cam', 'frame']);
/** Metal LINII (paleta żaru światła linii i zgorzeliny, iskry linii, barwa żaru wylewki) — `setLineMetal`. */
export const WYTOP_METAL_LINII = Object.freeze(['ramp0', 'ramp1', 'ramp2', 'ramp3', 'spark', 'light', 'mlook']);
/**
 * Stan KOTŁA czytany przez materiały linii: `ball.w` (czas — migotanie strugi w wylewce), `fun.w` (żar gardzieli),
 * `grav.y` (generator 0 g na makiecie naczynia), `t4` (mnożnik pokrycia kadru kulą i jasności lamp, iskier).
 */
export const WYTOP_KOCIOL_DLA_LINII = Object.freeze(['ball', 'fun', 'grav', 't4']);

/**
 * Zestaw WARTOŚCI egzemplarza (kocioł albo linia): `{ klucz: { value } }` (wektory od zer — pułapka 46; strojenie
 * `t1…t6` z wartości początkowych) i tablice `{ array: Vector4[] }`. Kod klatki pisze `U.x.value` / `U.x.array[i]`.
 */
export function createWytopValues() {
  const U = {};
  for (const [k, n] of VEC_KEYS) U[k] = { value: n === 4 ? v4() : v3() };
  for (const [k, t] of Object.entries(TUNE)) U[k] = { value: new THREE.Vector4(t[0], t[1], t[2], t[3]) };
  for (const [k, [n]] of Object.entries(ARRAYS)) U[k] = { array: Array.from({ length: n }, v4) };
  U.isWytopValues = true;
  return U;
}
/** (zgodność z etapem U) — zestaw wartości egzemplarza. */
export const createWytopUniforms = createWytopValues;

const DEFAULT_STATE = createWytopValues();
/** Zestaw wartości dla obiektu: `userData.wytop` obiektu albo najbliższego przodka; brak — wartości domyślne. */
export function wytopStateOf(object) {
  for (let o = object; o; o = o.parent) {
    const s = o.userData && o.userData.wytop;
    if (s) return s;
  }
  return DEFAULT_STATE;
}
/** Przypina zestaw wartości do siatek (lista albo jedna). */
export function tagWytop(meshes, values) {
  for (const m of Array.isArray(meshes) ? meshes : [meshes]) if (m) m.userData.wytop = values;
  return meshes;
}

/** Tablica uniformów czytana per obiekt: przed rysunkiem siatki kopia tablicy jej egzemplarza do bufora węzła. */
function objectArray(key, n, name) {
  const node = uniformArray(Array.from({ length: n }, v4), 'vec4').setName(name);
  const base = Object.getPrototypeOf(node).update;
  node.updateType = NodeUpdateType.OBJECT;
  node.update = function (frame) {
    if (frame && frame.object) this.array = wytopStateOf(frame.object)[key].array;
    // (bufor węzła powstaje przy budowie — `setup`; przed nią tylko tablica źródłowa)
    if (this.value) base.call(this, frame);
  };
  return node;
}

let _nodes = null;
/**
 * WĘZŁY uniformów elementu — jeden komplet na moduł (wszystkie egzemplarze, wszystkie materiały wytopu, linii, dzielenia
 * i światło linii pod kotłem). Węzeł bierze wartość z zestawu rysowanej siatki (`wytopStateOf`).
 */
export function wytopNodes() {
  if (_nodes) return _nodes;
  const N = { isWytopNodes: true };
  for (const [k, n] of VEC_KEYS) N[k] = uniform(n === 4 ? v4() : v3()).onObjectUpdate((f) => wytopStateOf(f.object)[k].value);
  for (const k of Object.keys(TUNE)) N[k] = uniform(v4()).onObjectUpdate((f) => wytopStateOf(f.object)[k].value);
  for (const [k, [n, name]] of Object.entries(ARRAYS)) N[k] = objectArray(k, n, name);
  _nodes = N;
  return N;
}
/** Węzły dla fabryk materiałów: komplet węzłów (podany wprost) albo — dla zestawu wartości / braku — węzły modułu. */
export const wytopNodesOf = (U) => (U && U.isWytopNodes ? U : wytopNodes());

/** Kopia wartości `keys` z zestawu `src` do `dst`. */
export function copyWytopValues(dst, src, keys) {
  for (const k of keys) dst[k].value.copy(src[k].value);
  return dst;
}
/**
 * Zestaw LINII z jedynego kotła (strony z jednym kotłem: dema wytopu i kompleksu): scena, kamera i stan kotła czytany
 * przez linię — obraz linii jak przy wspólnym zestawie. Metal linii ustawia `setLineMetal` (nie kopiuje się z kotła).
 */
export function syncLineValues(line, kettle) {
  if (line === kettle) return line;
  copyWytopValues(line, kettle, WYTOP_SCENA);
  copyWytopValues(line, kettle, WYTOP_KAMERA);
  return copyWytopValues(line, kettle, WYTOP_KOCIOL_DLA_LINII);
}
/** Metal linii (barwy z `metale.js`): paleta żaru, iskry, barwa światła wylewki (moc 0 — linia jej nie czyta). */
export function setLineMetal(U, M) {
  U.ramp0.value.set(...M.ramp[0]);
  U.ramp1.value.set(...M.ramp[1]);
  U.ramp2.value.set(...M.ramp[2]);
  U.ramp3.value.set(...M.ramp[3]);
  U.spark.value.set(...M.spark);
  U.light.value.set(M.light[0], M.light[1], M.light[2], 0);
  // (bateria, etap 1) moc żaru linii: × `zar` metalu (glin słabszy o klasę) — w składowej `mlook.x` (1 − moc; stal, miedź 0)
  U.mlook.value.set(1 - (M.zar ?? 1), 0, 0, 0);
  return U;
}
const _mixC = [0, 0, 0];
/**
 * (bateria, etap 1) METAL LINII ZE SKŁADU (udział miedzi `cu`, glinu `al`, stal — reszta): barwy `METALE` mieszane liniowo,
 * jak paleta pasma; czysty metal — wprost jego wiersz (`setLineMetal`, bit w bit). `METALE` podaje wołający (moduł TSL nie
 * importuje tabeli metali drugi raz). Bez alokacji.
 */
export function setLineComposition(U, METALE, cu, al) {
  if (al <= 0 && (cu <= 0 || cu >= 1)) return setLineMetal(U, METALE[cu >= 1 ? 1 : 0]);
  if (al >= 1) return setLineMetal(U, METALE[2]);
  const S = METALE[0]; const C = METALE[1]; const A = METALE[2];
  const mixK = (s, c, a) => { for (let i = 0; i < 3; i++) _mixC[i] = s[i] + (c[i] - s[i]) * cu + (a[i] - s[i]) * al; return _mixC; };
  for (let k = 0; k < 4; k++) U[`ramp${k}`].value.set(...mixK(S.ramp[k], C.ramp[k], A.ramp[k]));
  U.spark.value.set(...mixK(S.spark, C.spark, A.spark));
  const L = mixK(S.light, C.light, A.light);
  U.light.value.set(L[0], L[1], L[2], 0);
  U.mlook.value.set(1 - (1 + ((C.zar ?? 1) - 1) * cu + ((A.zar ?? 1) - 1) * al), 0, 0, 0);
  return U;
}

// ---------------------------------------------------------------------------
// Szumy

/** Hasz 3 → 3 bez funkcji trygonometrycznych (Hoskins). */
export const hash33 = (p) => {
  const q = vec3(0.0).toVar();
  q.assign(fract(p.mul(vec3(0.1031, 0.1030, 0.0973))));
  q.addAssign(dot(q, q.yxz.add(33.33)));
  return fract(q.xxy.add(q.yxx).mul(q.zyx));
};
export const hash21 = (p) => {
  const q = vec3(0.0).toVar();
  q.assign(fract(vec3(p.x, p.y, p.x).mul(0.1031)));
  q.addAssign(dot(q, q.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
};
export const hash22 = (p) => {
  const q = vec3(0.0).toVar();
  q.assign(fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.1030, 0.0973))));
  q.addAssign(dot(q, q.yzx.add(33.33)));
  return fract(q.xx.add(q.yz).mul(q.zy));
};

/** Gładki szum wartości 3D (0…1). */
export const noise3 = (p) => {
  const i = vec3(0.0).toVar();
  i.assign(floor(p));
  const f = vec3(0.0).toVar();
  f.assign(fract(p));
  const u = vec3(0.0).toVar();
  u.assign(f.mul(f).mul(vec3(3.0).sub(f.mul(2.0))));
  const h = (ox, oy, oz) => hash33(i.add(vec3(ox, oy, oz))).x;
  const x00 = mix(h(0, 0, 0), h(1, 0, 0), u.x);
  const x10 = mix(h(0, 1, 0), h(1, 1, 0), u.x);
  const x01 = mix(h(0, 0, 1), h(1, 0, 1), u.x);
  const x11 = mix(h(0, 1, 1), h(1, 1, 1), u.x);
  return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
};

/**
 * Komórki 3D z punktami płynącymi w czasie: zwraca vec4(F1, F2, hasz komórki, 0). Punkty krążą wokół swoich miejsc
 * (różne fazy i tempa), więc komórki rosną, kurczą się i zlewają bez przeskoków wzoru.
 */
export const cells3 = (p, time) => {
  const ip = vec3(0.0).toVar();
  ip.assign(floor(p));
  const fp = vec3(0.0).toVar();
  fp.assign(fract(p));
  const f1 = float(8.0).toVar();
  const f2 = float(8.0).toVar();
  const id = float(0.0).toVar();
  Loop({ start: 0, end: 27, type: 'int', condition: '<', name: 'wc' }, ({ wc }) => {
    const n = float(0.0).toVar();
    n.assign(float(wc));
    const o = vec3(0.0).toVar();
    o.assign(vec3(mod(n, 3.0), mod(floor(n.div(3.0)), 3.0), floor(n.div(9.0))).sub(1.0));
    const h = vec3(0.0).toVar();
    h.assign(hash33(ip.add(o)));
    const pt = vec3(0.0).toVar();
    pt.assign(o.add(0.5).add(sin(h.mul(6.2831853).add(time.mul(h.zxy.mul(0.7).add(0.45)))).mul(0.36)));
    const r = vec3(0.0).toVar();
    r.assign(pt.sub(fp));
    const d = float(0.0).toVar();
    d.assign(dot(r, r));
    If(d.lessThan(f1), () => {
      f2.assign(f1);
      f1.assign(d);
      id.assign(h.x);
    }).ElseIf(d.lessThan(f2), () => {
      f2.assign(d);
    });
  });
  return vec4(sqrt(f1), sqrt(f2), id, 0.0);
};

/**
 * Granulki 3D: suma miękkich plam wokół punktów płynących w czasie (każdy punkt ma własną siłę 0,35…1). Plamy
 * sąsiednich punktów zlewają się gładko, gdy punkty się zbliżają, i rozdzielają, gdy się oddalają — bez krawędzi
 * komórek. Zwraca sumę (0 … ok. 1,6).
 */
export const blobs3 = (p, time) => {
  const ip = vec3(0.0).toVar();
  ip.assign(floor(p));
  const fp = vec3(0.0).toVar();
  fp.assign(fract(p));
  const sum = float(0.0).toVar();
  Loop({ start: 0, end: 27, type: 'int', condition: '<', name: 'wg' }, ({ wg }) => {
    const n = float(0.0).toVar();
    n.assign(float(wg));
    const o = vec3(0.0).toVar();
    o.assign(vec3(mod(n, 3.0), mod(floor(n.div(3.0)), 3.0), floor(n.div(9.0))).sub(1.0));
    const h = vec3(0.0).toVar();
    h.assign(hash33(ip.add(o)));
    const pt = vec3(0.0).toVar();
    pt.assign(o.add(0.5).add(sin(h.mul(6.2831853).add(time.mul(h.zxy.mul(0.7).add(0.45)))).mul(0.42)));
    const r = vec3(0.0).toVar();
    r.assign(pt.sub(fp));
    sum.addAssign(exp(dot(r, r).mul(-5.5)).mul(h.y.mul(0.65).add(0.35)));
  });
  return sum;
};

/** Komórki 2D nieruchome: vec3(F1, F2, hasz). */
export const cells2 = (p) => {
  const ip = vec2(0.0).toVar();
  ip.assign(floor(p));
  const fp = vec2(0.0).toVar();
  fp.assign(fract(p));
  const f1 = float(8.0).toVar();
  const f2 = float(8.0).toVar();
  const id = float(0.0).toVar();
  Loop({ start: 0, end: 9, type: 'int', condition: '<', name: 'wk' }, ({ wk }) => {
    const n = float(0.0).toVar();
    n.assign(float(wk));
    const o = vec2(0.0).toVar();
    o.assign(vec2(mod(n, 3.0), floor(n.div(3.0))).sub(1.0));
    const h = vec2(0.0).toVar();
    h.assign(hash22(ip.add(o)));
    const r = vec2(0.0).toVar();
    r.assign(o.add(h.mul(0.8).add(0.1)).sub(fp));
    const d = float(0.0).toVar();
    d.assign(dot(r, r));
    If(d.lessThan(f1), () => {
      f2.assign(f1);
      f1.assign(d);
      id.assign(h.x);
    }).ElseIf(d.lessThan(f2), () => {
      f2.assign(d);
    });
  });
  return vec3(sqrt(f1), sqrt(f2), id);
};

// ---------------------------------------------------------------------------
// Żar

/**
 * Barwa żaru z temperatury (1 = spust), unormowana do luminancji 1: ciemna wiśnia (0,35) → czerwony pomarańcz (0,62)
 * → pomarańcz (0,95) → żółty (1,3 — najgorętsze miejsca: środki komórek, pasy cewek, menisk).
 */
export const heatColor = (U, T) => {
  const a = clamp(T.sub(0.35).div(0.27), 0.0, 1.0);
  const b = clamp(T.sub(0.62).div(0.33), 0.0, 1.0);
  const c = clamp(T.sub(0.95).div(0.35), 0.0, 1.0);
  const col = vec3(0.0).toVar();
  col.assign(mix(mix(mix(U.ramp0, U.ramp1, a), U.ramp2, b), U.ramp3, c));
  return col.div(max(dot(col, LUMA), 1e-3));
};
/** Luminancja żaru z temperatury (stroma: stygnięcie mocno przyciemnia). */
export const heatPower = (T) => {
  const t = clamp(T, 0.0, 1.5);
  return pow(t, 3.5).mul(0.97).add(0.03).mul(smoothstep(0.12, 0.36, t));
};

// ---------------------------------------------------------------------------
// Światło komory

const PIT = KOMORA.pitR;
const DECK = KOMORA.deckY;
const BAY = KOMORA.bay;

/**
 * Widoczność słońca w punkcie komory `P`: nad pokładem pełna; w studni — promień ku słońcu musi wyjść przez otwór
 * (studnia albo zatoka taśmy) i nie przeciąć kuli. Brzeg cienia miękki.
 */
export const sunVis = (U, P) => {
  const L = U.sunDir;
  const t = float(0.0).toVar();
  t.assign(max(float(DECK).sub(P.y), 0.0).div(max(L.y, 0.05)));
  const q = vec2(0.0).toVar();
  q.assign(vec2(P.x, P.z).add(vec2(L.x, L.z).mul(t)));
  const soft = t.mul(0.03).add(6.0);
  const inPit = float(1.0).sub(smoothstep(float(PIT - 4).sub(soft), float(PIT - 4).add(soft), length(q)));
  const inBay = smoothstep(float(BAY.z0).sub(soft), float(BAY.z0).add(soft), q.y)
    .mul(float(1.0).sub(smoothstep(float(BAY.z1).sub(soft), float(BAY.z1).add(soft), q.y)))
    .mul(float(1.0).sub(smoothstep(float(BAY.xb).sub(soft), float(BAY.xb).add(soft), q.x)));
  const open = max(max(inPit, inBay), step(float(DECK - 0.5), P.y));
  // cień bryły w środku (kupa albo kula): odległość jej środka od promienia ku słońcu
  const Pb = vec3(0.0).toVar();
  Pb.assign(P.sub(U.off));
  const b = float(0.0).toVar();
  b.assign(dot(Pb, L).negate());
  const d2 = max(dot(Pb, Pb).sub(b.mul(b)), 0.0);
  const R = U.heap.w;
  const ballShadow = mix(float(1.0), smoothstep(R.sub(8.0), R.add(22.0), sqrt(d2)), step(0.0, b).mul(step(1.0, R)));
  return open.mul(ballShadow);
};

/**
 * Światło kuli w punkcie `P` na powierzchnię o normalnej `N` (kula to duże źródło: miękkie owinięcie), z lekkim
 * półcieniem pierścieni klatki na dnie. Zwraca vec3 natężenia (barwa × moc).
 */
export const ballLight = (U, P, N) => {
  // źródło: kula w `U.off` (przy zrzucie spada i leży w leju), rozżarzona kupa albo metal w leju; promień źródła
  // `U.heap.z` (bez źródła moc `U.light.w` = 0)
  const Pb = vec3(0.0).toVar();
  Pb.assign(P.sub(U.off));
  const d2 = float(0.0).toVar();
  d2.assign(dot(Pb, Pb));
  const d = float(0.0).toVar();
  d.assign(sqrt(max(d2, 1.0)));
  const R = max(U.heap.z, 1.0);
  const geo = R.mul(R).div(max(d2, R.mul(R).mul(1.15)));
  const wrap = clamp(dot(N, Pb.div(d).negate()).add(0.32).div(1.32), 0.0, 1.0);
  return U.light.xyz.mul(U.light.w).mul(geo).mul(wrap).mul(U.t3.z);
};

/** Niebo z otwartej góry: słabsze w głębi studni, mocniejsze na ścianach zwróconych w górę. */
export const skyLight = (U, P, N) => {
  const open = smoothstep(float(KOMORA.floorY - 60), float(DECK + 40), P.y);
  return U.ambient.mul(N.y.mul(0.5).add(0.5).mul(0.7).add(0.3)).mul(open.mul(open).mul(0.72).add(0.28));
};

