// ============================================================
// NOWA GRA — ŚWIATŁO KADŁUBÓW OKRĘTÓW NA SZKIELECIE (płyty, wieże, bryły belek; zadanie 2026-12-14).
//
// Słowa użytkownika: „Planety — muszą rzucać ogromny cień, w którym statki są czarne i rozświetla je własne światło”,
// „w grze kadłub jest blady, nie ma żadnych refleksji”; decyzja 2026-12-03: „cień planety = czarno, hull powinien być
// czarny i oświetlany tylko przez światła własne”.
//
// HAK MODELU ŚWIATŁA (`zastosujSwiatloKadluba` — wzór `applyShipLighting`, `shipLight3D.tsl.js`): w `setupLightingModel`
// (główny stos fragmentu, przed światłami — pułapka 39) liczy RAZ na piksel:
//   V    — widoczność Słońca z barwą (cień ciał 3D, `src/3d/slonce/cienCial.js`; pas zachodu w półcieniu atmosfery),
//   fill — światło pośrednie: mix(umbra, 1, luminancja V) — w umbrze `umbra` (domyślnie 0 = czerń).
// i owija model klasy:
//   direct   — Słońce gry (kierunkowe z mapą cienia) × V × klucz; ŚWIATŁA SIATKI (`isGridLightsNode`) BEZ ZMIAN — to droga
//              świateł własnych okrętu w głębokim cieniu (następny etap: `enableGridLights` + bramka jak `gridGateNode`);
//              inne światła sceny Core3D (fiolet 0,1, punkt rdzenia) × `inne` (nowy wygląd: 0 — nie barwią kadłuba);
//   indirect — AmbientLight sceny (granat Core3D 0,5 + biel planet 0,02) × `otoczenie` × fill, mapa otoczenia × fill,
//              potem POŚWIATA PLANETY (ciało o największym rozmiarze kątowym z oka: barwa albedo × faza × kąt bryłowy,
//              rozproszone z zawinięciem + połysk modelu klasy) × fill.
// Emisja (okna, lampy, żar) — bez zmian. Wszystkie nastawy to uniformy grupy renderu (`SWIATLO_KADLUBA`): przełącznik
// „Kadłub: nowy / dawny” (`nowy` 1 / 0) działa na żywo — przy `nowy` = 0 mnożniki wracają do 1 (dawny wygląd + cień ciał).
// Mapa otoczenia płyt jest w kluczu programu (`osobneMapy`), więc dawna i nowa to DWA materiały (oba w rozgrzewce) —
// `obrazOkretow.js`. Kopia na okręt niesie mapę bazy (`klonZHakami`).
//
// ŚWIATŁO TYLKO ZE ŹRÓDEŁ (F2, `ZRODLA.nowe` = 1; słowa użytkownika 2026-12-24: „źródłami światła powinny być lampy, neony, źródła
// światła i oczywiście słońce”). Dawne gałęzie zostają w shaderze do decyzji. W nowym świetle:
//   Słońce    × cień planet × cień brył ringu (`cienRinguNaOkret`): pod dachem bramy i w doku okręt stoi w cieniu, z włączonymi lampami;
//   walka     — siatka świateł gry działa zawsze, także na oświetlonym kadłubie. Suma idzie osobno (`K.walka`), dostaje zapas do bieli
//               i dopiero wtedy wchodzi do obrazu, więc ciemna burta rozbłyskuje, a jasna nie robi się biała;
//   lampy     — własne lampy okrętu (właściciel `MODEL_LIGHT_OWNER`) idą obok tego, z mocą jak dawniej (decyzja: moc lamp bez zmian);
//   ring      — wypieczone pole lamp, neonów i okien (`poleRingu`) z tej strony, z której świecą, i Słońce odbite od jego brył;
//   niebo     — mapa otoczenia i poświata planety × tyle nieba, ile naprawdę widać z tego miejsca;
//   stałego otoczenia sceny (AmbientLight) i zastępczych lamp kanału nie ma.
// ============================================================
import {
  F_Schlick, If, acos, min, cameraViewMatrix, cameraWorldMatrix, clamp, clearcoat, clearcoatNormalView, diffuseColor, dot, exp, float, length, max, metalness, mix, normalView, normalize, positionViewDirection, pow, reflect,
  renderGroup, roughness, select, sin, smoothstep, sqrt, step, uniform, vec3, vec4
} from 'three/tsl';
import { Vector3, Vector4 } from 'three/webgpu';
import { MODEL_LIGHT_OWNER, OMNI_WYRWA, enableGridLights } from '../fx/lightGrid.js';
import { barwaOprawy, kanalAktywny, poleKanalu, wZasieguKanalu } from '../swiatloKanalu.js';
import { cienCialUniforms, luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { ZRODLA, zeZrodel } from '../swiatloZrodel.js';
import { cienRinguNaOkret } from '../ringStocznia/cienPortu21.js';
import { POLE_RINGU, barwaLamp, mocDoku, poleRingu } from '../ringStocznia/poleSwiatla21.js';

const shared = (value, type) => uniform(value, type).setGroup(renderGroup);

/** Nastawy (uniformy grupy renderu; strojenie bez przebudowy). Wartości „nowego” — dobór zrzutami A/B (docs/nowa-gra). */
export const SWIATLO_KADLUBA = Object.freeze({
  nowy: shared(1),          // 1 — nowy wygląd, 0 — dawny (mnożniki niżej → 1)
  kierunek3D: shared(0),    // gra włącza z F2 „prawdziwy kierunek 3D”. Dema zachowują własne oświetlenie.
  umbra: shared(0),         // ile światła pośredniego zostaje w pełnym cieniu ciała (0 — czerń)
  klucz: shared(1.4),       // Słońce gry na kadłubie (nowy)
  otoczenie: shared(0.12),  // AmbientLight sceny na kadłubie (nowy; granat Core3D nie barwi cieni)
  inne: shared(0.0),        // pozostałe światła sceny Core3D (fiolet, rdzeń) na kadłubie (nowy)
  envRozpr: shared(3.0),    // mapa otoczenia — rozproszone (nowy)
  envOdb: shared(3.0),      // mapa otoczenia — odbicia (nowy; × 3 — wybór użytkownika 2026-12-22: „Mocniejsze”)
  poswiata: shared(8.0),    // poświata planety (nowy; × 8 — chłodne wypełnienie ma być widać naprzeciw Słońca)
  zawiniecie: shared(1.0),  // miękkie zawinięcie poświaty (× rozmiar kątowy planety)
  granicaPoswiaty: shared(1.0), // połysk poświaty na płaskiej płycie ≤ jasność tarczy planety × Fresnel × to (duża liczba — bez granicy)
  krawedz: shared(0.0),     // poświata krawędzi materiału wież (`shipRimNode`) w nowym wyglądzie
  belkiKlucz: shared(1.3),  // bryły belek: Słońce (nowy)
  belkiOtoczenie: shared(0.4), // bryły belek: stałe otoczenie 0,35 × to (nowy)
  // ŚWIATŁA WŁASNE (siatka świateł w cieniu — `swiatlaWlasne.js`): bramka pętli przy luminancji widoczności < `swiatlaProg`,
  // jasność × (1 − smoothstep(`swiatlaOd`, `swiatlaProg`, luminancja)) — na progu bramki 0 (bez skoku), w umbrze 1
  // EMISJA LAMP I OKIEN W SŁOŃCU (runda 3): × mix(1, `emisjaDzien`, luminancja widoczności) — oko przyzwyczajone do dnia;
  // żar silników bez zmian (flaga materiału z puli PBR płyt)
  emisjaDzien: shared(0.4),
  // SUFIT POŁYSKU Słońca (runda 3, biała połać dużej płyty przy 30°): energia połysku światła kierunkowego na płaskiej płycie
  // ≤ `sufitPolysku`, na pasie fazy krawędzi ≤ `sufitKrawedzi` (iskry na krawędziach zostają)
  sufitPolysku: shared(0.55),
  sufitKrawedzi: shared(1.5),
  swiatla: shared(1.0),
  swiatlaOd: shared(0.2),        // oba progi tylko w dawnym świetle (`tor`, `dok` podnoszą je na czas pędu i spawania)
  swiatlaProg: shared(0.45),
  // ŚWIATŁO WALKI (nowe): moc siatki świateł na kadłubie, próg ściskania pojedynczego światła (bomba 90, reaktor 120 nie wybielają),
  // o ile szybciej niż na ringu gaśnie z odległością (jasna plama przy trafieniu, ciemno kilka płyt dalej), do jakiej jasności dochodzi na wprost
  // jedno światło, najjaśniej, jak rozświetlą kadłub wszystkie razem z resztą światła (z połyskiem tuż pod progiem bloomu gry .9), od jakiej mocy
  // POJEDYNCZE światło ma oślepiać (bomba 90; cała salwa trafień po 6 jeszcze nie), połysk i zawinięcie świateł tuż przy poszyciu
  walka: shared(1.15),
  walkaScisk: shared(6.0),
  walkaSpadek: shared(12.0),
  walkaPlyta: shared(1.0),
  walkaSufit: shared(0.75),
  walkaOslepia: shared(30.0),
  walkaPolysk: shared(0.6),
  walkaBlisko: shared(0.35),
  // RING (nowe): ile odbicia nieba i poświaty zostaje głęboko pod dachem, gdy pola światła tam nie ma, i sufit połysku lamp ringu
  podDachem: shared(0.12),
  // ile z pary lamp zastępczych (żebra bramy, oprawy krawędzi kanału, reflektory stanowiska w doku) zostaje przy polu ringu: pole wie, ile światła jest dookoła,
  // ale ma za rzadką siatkę na snop z opraw, a bez niego pancerz w doku i kanale jest płaski
  lampyPary: shared(0.5),
  polePolysk: shared(0.6)
});
/** Wartości domyślne (narzędzia, test). */
export const SWIATLO_KADLUBA_DOMYSLNE = Object.freeze(Object.fromEntries(Object.entries(SWIATLO_KADLUBA).map(([k, u]) => [k, u.value])));

/** Nastawy na żywo (narzędzia, przełącznik): { nowy, umbra, klucz, … }. */
export function ustawSwiatloKadluba(o = {}) {
  for (const [k, v] of Object.entries(o)) if (SWIATLO_KADLUBA[k] && Number.isFinite(Number(v))) SWIATLO_KADLUBA[k].value = Number(v);
  return Object.fromEntries(Object.entries(SWIATLO_KADLUBA).map(([k, u]) => [k, u.value]));
}

// ŚWIATŁO WYBUCHU REAKTORA wprost na kadłubach (użytkownik 2026-12-16: „wybuch powinien oświetlać tak jak słońce”): do dwóch
// źródeł, miejsce WZGLĘDEM OKA (duże liczby tylko na CPU), bez bramki cienia ciał — siatka świateł działa tylko w cieniu planet.
// `poz` — xyz, zasięg [j.]; `barwa` — barwa × moc (jak barwa światła Słońca), odległość połowy mocy [j.]. Moc 0 — gałąź stoi.
const zrodloWybuchu = () => Object.freeze({ poz: shared(new Vector4(0, 0, 0, 0)), barwa: shared(new Vector4(0, 0, 0, 0)) });
export const SWIATLO_WYBUCHU = Object.freeze([zrodloWybuchu(), zrodloWybuchu()]);
/** Ile mocy światła wybuchu dociera na odległość `d` [j.] (lustro grafu): połowa w `blisko`, zero od `zasieg`. */
export function spadekWybuchu(d, blisko, zasieg) {
  const q = d / Math.max(blisko, 1e-3), w = Math.max(0, 1 - Math.pow(d / Math.max(zasieg, 1e-3), 4));
  return w * w / (1 + q * q);
}
/**
 * Światła wybuchów tej klatki: `dane` — po 8 liczb (x, y, z sceny, zasięg, r, g, b × moc, połowa mocy), `n` źródeł (najwyżej
 * 2), `kamera` — kamera tego renderu (macierz świata aktualna). Bez alokacji; n = 0 gasi.
 */
export function ustawSwiatloWybuchu(dane, n, kamera) {
  const oko = n > 0 ? kamera.matrixWorld.elements : null;
  for (let i = 0; i < 2; i++) {
    const Z = SWIATLO_WYBUCHU[i], o = i * 8;
    if (i >= n) { if (Z.poz.value.w !== 0) { Z.poz.value.set(0, 0, 0, 0); Z.barwa.value.set(0, 0, 0, 0); } continue; }
    Z.poz.value.set(dane[o] - oko[12], dane[o + 1] - oko[13], dane[o + 2] - oko[14], dane[o + 3]);
    Z.barwa.value.set(dane[o + 4], dane[o + 5], dane[o + 6], Math.max(1, dane[o + 7]));
  }
}
/** Źródło `i` w punkcie P (względem oka): { L — kierunek do źródła (świat), barwa }. */
function zWybuchu(Z, P) {
  const d = vec3(Z.poz.xyz.sub(P)).toVar(), dl = float(max(length(d), 1.0)).toVar();
  const q = dl.div(Z.barwa.w), x = dl.div(Z.poz.w), x2 = x.mul(x), w = max(float(1.0).sub(x2.mul(x2)), 0.0);
  // kula wybuchu jest duża: z bliska świeci też zza krawędzi pokładu (zawinięcie = jej rozmiar kątowy)
  return { L: d.div(dl), barwa: Z.barwa.xyz.mul(w.mul(w)).div(q.mul(q).add(1.0)), wrap: clamp(float(0.7).div(q), 0.0, 0.6) };
}

// Dwa pasma lamp roboczych: po jednym źródle zastępczym na każdą burtę.
// xyz względem oka (osie sceny), w = natężenie. Nie zajmują slotów wybuchów.
export const SWIATLO_DOKU = Object.freeze([shared(new Vector4(0, 0, 0, 0)), shared(new Vector4(0, 0, 0, 0))]);
/** Środek pary w scenie i wektor do prawego pasma. Wywołanie bez argumentów gasi obie lampy. */
export function ustawSwiatloDoku(kamera, x, y, z, dx, dy, moc) {
  const a = SWIATLO_DOKU[0].value, b = SWIATLO_DOKU[1].value;
  if (!kamera || !(moc > 0)) {
    if (a.w) { a.set(0, 0, 0, 0); b.set(0, 0, 0, 0); }
    return;
  }
  const oko = kamera.matrixWorld.elements;
  x -= oko[12]; y -= oko[13]; z -= oko[14];
  a.set(x - dx, y - dy, z, moc);
  b.set(x + dx, y + dy, z, moc);
}

const U = SWIATLO_KADLUBA;
const nowe = (x) => mix(float(1.0), x, U.nowy);
// Zmienna o stałym typie przypisana w miejscu (pułapki 29 i 40).
const zm = (w, v = float(0.0).toVar()) => { v.assign(w); return v; };
const zm3 = (w) => zm(w, vec3(0.0).toVar());
const najw = (e) => max(e.x, max(e.y, e.z));

// RAMKA ŚWIATEŁ KLATKI: komórka siatki to słup w pionie, więc bez ramki kadłub nad miastem przeglądałby lampy kilometr pod sobą,
// a w spokojnym locie pętla nie rusza wcale. Reflektor liczy się tylko w swoim stożku.
const ramki = new WeakMap();
const siega = (os, c, r) => (c <= 0 || os >= c ? r : Math.max(1, r * (os * c + Math.sqrt(Math.max(0, (1 - os * os) * (1 - c * c))))));
/** Prostopadłościan wszystkich świateł siatki [układ lokalny] → a, b (Vector3); bez świateł pusty (a > b). */
export function obejmijSwiatlaKadluba(grid, a, b) {
  a.set(1, 1, 1); b.set(-1, -1, -1);
  const L = grid.lights;
  for (let i = 0; i < grid.count; i++) {
    const o = i * 16, r = L[o + 3], c = L[o + 11];
    const x0 = L[o] - siega(-L[o + 8], c, r), y0 = L[o + 1] - siega(-L[o + 9], c, r), z0 = L[o + 2] - siega(-L[o + 10], c, r);
    const x1 = L[o] + siega(L[o + 8], c, r), y1 = L[o + 1] + siega(L[o + 9], c, r), z1 = L[o + 2] + siega(L[o + 10], c, r);
    if (i === 0) { a.set(x0, y0, z0); b.set(x1, y1, z1); continue; }
    if (x0 < a.x) a.x = x0; if (y0 < a.y) a.y = y0; if (z0 < a.z) a.z = z0;
    if (x1 > b.x) b.x = x1; if (y1 > b.y) b.y = y1; if (z1 > b.z) b.z = z1;
  }
}
function ramkaSwiatel(grid) {
  let r = ramki.get(grid);
  if (r) return r;
  const od = uniform(new Vector3(1, 1, 1)).setName('kadlubSwiatlaOd').setGroup(renderGroup), po = uniform(new Vector3(-1, -1, -1)).setName('kadlubSwiatlaDo').setGroup(renderGroup);
  od.onRenderUpdate(() => { obejmijSwiatlaKadluba(grid, od.value, po.value); });
  po.onRenderUpdate(() => { obejmijSwiatlaKadluba(grid, od.value, po.value); });
  ramki.set(grid, r = { od, po });
  return r;
}
/** Czy punkt P (względem oka) leży w ramce świateł klatki. */
function wRamce(grid, P) {
  const r = ramkaSwiatel(grid), p = zm3(P.add(grid.camLocal));
  return p.greaterThan(r.od).all().and(p.lessThan(r.po).all());
}
/** Pojedyncze światło siatki na kadłubie: słabe bez zmian, silne rośnie pierwiastkiem. */
const scisnij = (e) => { const w = zm3(e.mul(U.walka)); return w.div(sqrt(najw(w).div(U.walkaScisk).add(1.0))); };
/** Światło siatki o numerze właściciela `owner` jest lampą kadłuba, a nie błyskiem walki: 1 / 0. */
const jestLampa = (owner) => step(MODEL_LIGHT_OWNER - 0.5, owner).mul(step(owner, MODEL_LIGHT_OWNER + 0.5));
/** Ostrzejszy spadek błysku na kadłubie: `x` — odległość / zasięg. Błyski o zasięgu poniżej 960 m (pociski, trafienia w tarczę) gasną z samej odległości, bo
 *  krótkie światło straciłoby od razu całą moc. */
const spadekBlysku = (x, zasieg) => { const r = min(zasieg.div(960.0), 1.0); return float(1.0).div(x.mul(x).mul(r.mul(r)).mul(U.walkaSpadek).add(1.0)); };
/** Bomba ma oślepiać: oba sufity rosną z mocą pojedynczego światła, a nie z sumą salwy. */
const oslepia = (moc) => pow(max(moc.div(U.walkaOslepia), 1.0), 0.35);
/**
 * ZAPAS DO BIELI w dwóch krokach, oba tylko rosną, gdy dochodzi światło (test „dołożenie światła nie przyciemnia płyty”).
 *   1. Pojedyncze światło (`scisnijNaPlycie`): mnożnik z jasności, jaką płyta miałaby zwrócona do niego wprost, a nie z tej, którą ma.
 *      Skośna ściana gaśnie wtedy tak samo jak sąsiednia i biała burta zachowuje bryłę.
 *   2. Suma `D` na powierzchni, która ma już jasność `reszta` (`wZapasie`): do 70% zapasu bez zmian, dalej łagodnie do sufitu. Połysk `S` dostaje
 *      to, co po rozproszonym zostało do progu bloomu, więc salwa nie robi z białego pancerza lampy. Krawędzie mają własny sufit (iskry).
 */
const scisnijNaPlycie = (z, moc) => float(1.0).div(najw(z).mul(najw(diffuseColor.rgb)).mul(float(1.0).sub(metalness)).mul(1 / Math.PI).div(U.walkaPlyta.mul(oslepia(moc))).add(1.0));
function wZapasie(D, S, reszta, naj, krawedz) {
  const A = zm(max(U.walkaSufit.mul(oslepia(naj)).sub(najw(reszta)), 0.15)), m = zm(max(najw(D), 1e-4)), k = A.mul(0.7), r = A.mul(0.3);
  const g = zm(min(m, k).add(r.mul(float(1.0).sub(exp(min(k.sub(m), 0.0).div(r))))));
  const doProgu = min(U.walkaPolysk, A.add(0.12).sub(g)), sufitS = krawedz ? mix(doProgu, U.sufitKrawedzi, krawedz) : doProgu;
  return { D: D.mul(g.div(m)), S: S.div(najw(S).div(sufitS).add(1.0)) };
}
// Pole światła ringu wczytane i ring w pobliżu, przy nowym świetle.
const jestPole = POLE_RINGU.miejsce.w.mul(ZRODLA.nowe).greaterThan(0.0);
const isGameSun = (ln) => { const L = ln && ln.light; return !!(L && L.isDirectionalLight === true && L.castShadow === true); };

/** Poświata planety w punkcie P (względem oka): { kierunek (świat, do ciała), barwa (bez fill), tarcza (jasność tarczy, bez fill), zawinięcie }. */
function poswiataPlanety(P) {
  const C = cienCialUniforms;
  const doB = vec3(C.poswiata.xyz.sub(P)).toVar();
  const dB = float(max(length(doB), 1.0)).toVar();
  const L = doB.div(dB);
  const sinb = float(clamp(C.poswiata.w.div(dB), 0.0, 1.0)).toVar();
  // faza (kula Lamberta): α = kąt Słońce — ciało — okręt; Φ = (sin α + (π − α) cos α) / π — 1 przy pełni, 0 nocą
  const nS = normalize(C.slonce.xyz.sub(C.poswiata.xyz));
  const cosA = clamp(dot(nS, L.negate()), -1.0, 1.0);
  const al = acos(cosA);
  const faza = max(sin(al).add(float(Math.PI).sub(al).mul(cosA)).div(Math.PI), 0.0);
  // Daleko od planety zostaje wzmocnienie widoczności. Z bliska oświetlona tarcza
  // zajmuje do pół nieba. Ogranicz tę samą energię dla rozproszenia i połysku.
  const pole = sinb.mul(sinb), moc = faza.mul(U.poswiata);
  const pelna = C.poswiataBarwa.mul(moc.div(moc.mul(pole).mul(U.kierunek3D).add(1.0))).mul(U.nowy);
  return { L, barwa: pelna.mul(pole), tarcza: pelna.mul(1 / Math.PI), wrap: sinb.mul(U.zawiniecie) };
}

/**
 * Najjaśniejsze odbicie tarczy planety w lakierze: jasność tarczy × Fresnel (Schlick) w połowie między okiem a planetą. Model klasy
 * liczy poświatę jak punktową lampę w środku tarczy, więc z bliska, gdzie planeta zajmuje pół nieba, skupiałby jej światło w piku
 * ok. 20 × jaśniejszym od niej samej: pokład biały, gdy odbija środek planety w kamerę (tor ringu, 135–150 km łuku).
 */
function odbicieTarczy(tarcza, Lv) {
  const vh = clamp(dot(positionViewDirection, normalize(Lv.add(positionViewDirection))), 0.0, 1.0);
  const x = float(1.0).sub(vh).toVar(), x2 = x.mul(x).toVar(), f0 = mix(vec3(0.04), diffuseColor.rgb, metalness);
  return tarcza.mul(mix(f0, vec3(1.0), x2.mul(x2).mul(x))).mul(U.granicaPoswiaty);
}

/**
 * K — zmienne piksela z `setupLightingModel`: P (względem oka), V (cień planet), slonce (V × cień ringu), fill (umbra), gasnie (dawna siatka),
 * sufit i krawedz (połysk Słońca), okolica, pole (`poleRingu`), N i R (normalna i odbicie, osie sceny), nieboN, nieboR (ile nieba widać),
 * walka { directDiffuse, directSpecular, naj (moc najsilniejszego światła) }, wybuchy (źródła reaktorów w układzie widoku), siatka (czy materiał czyta siatkę).
 */
function owin(model, K) {
  if (!model || model.__swiatloKadluba === true) return model;
  const { P, fill, gasnie, sufit, krawedz } = K;
  model.__swiatloKadluba = true;
  const direct = model.clearcoat ? polyskLakieru(model.direct) : model.direct;
  if (typeof direct === 'function') {
    model.direct = function swiatloKadlubaDirect(input, builder) {
      const ln = input.lightNode;
      if (isGameSun(ln)) {
        // PMREM zawiera szeroką łunę Słońca. Nie może ona oświetlać spodniej strony płyty
        // ani świecić przez nadbudówkę. Wykorzystaj ten sam odczyt cienia co światło kierunkowe.
        // W cieniu zostaje słaby rozproszony blask nieba. Lampy i planeta mają własne kierunki.
        const widac = builder.object?.receiveShadow && ln.shadowNode ? vec3(ln.shadowNode).x : float(1);
        const strona = smoothstep(-0.14, 0.18, dot(normalView, input.lightDirection));
        K.luna.assign(mix(float(1), mix(float(0.08), float(1), strona.mul(widac).mul(K.cienRingu)), U.kierunek3D.mul(U.nowy)));
        input.lightColor = input.lightColor.mul(K.slonce).mul(nowe(U.klucz));
        // sufit połysku Słońca (płaska płyta — bez białej połaci; krawędź fazy — iskra zostaje)
        const rl = input.reflectedLight;
        if (sufit && rl && rl.directSpecular) {
          const przed = vec3(0.0).toVar();
          przed.assign(rl.directSpecular);
          const wynik = direct.call(this, input, builder);
          rl.directSpecular.assign(przed.add(min(rl.directSpecular.sub(przed), vec3(sufit))));
          return wynik;
        }
      }
      else if (ln && ln.isGridLightsNode === true) {
        // światła walki: suma osobno (`K.walka`), do obrazu wchodzi na końcu światła pośredniego z zapasem do bieli
        const W = K.walka, rl = input.reflectedLight, g = input.gridLight, Lv = input.lightDirection, nl = zm(dot(normalView, Lv)), odl = g ? g.x.mul(g.range) : float(1e4);
        const lampa = zm(g ? jestLampa(g.owner) : float(0.0)), e = zm3(input.lightColor.mul(g ? zeZrodel(float(1.0), mix(spadekBlysku(g.x, g.range), float(1.0), lampa)) : float(1.0)));
        // trafienie w burtę świeci tuż nad poszyciem: bez zawinięcia sąsiednie płyty, widziane na płask, zostają czarne
        const zaw = zm(float(1.0).sub(smoothstep(15.0, 60.0, odl)).mul(U.walkaBlisko).mul(ZRODLA.nowe).mul(lampa.oneMinus()));
        // Klosz jest kilka jednostek od ściany. Światło rozproszone w głębi
        // dochodzi także pod ostrym kątem. Na poszyciu zostaje tylko skraj rany.
        if (g) If(g.cosOuter.equal(OMNI_WYRWA), () => {
          e.mulAssign(max(K.grodz, K.brzegWyrwy.mul(smoothstep(18, 40, odl).oneMinus())));
          zaw.assign(K.grodz.mul(0.65));
          // Rozproszone odbicie od osprzętu we wnęce, tylko od tego źródła.
          // Widać je też na osmalonym metalu, który prawie nie odbija wprost.
          const odbite = max(nl.add(zaw), 0.0).mul(0.025 / (1.65 * Math.PI));
          rl.directDiffuse.addAssign(e.mul(odbite).mul(K.grodz).mul(ZRODLA.nowe));
        });
        let swieci = nl.greaterThan(zaw.negate()).and(najw(e).greaterThan(0.0));
        // wybuch reaktora świeci na kadłuby wprost (`SWIATLO_WYBUCHU`), więc jego światło w siatce liczyłoby się drugi raz
        if (g) for (let i = 0; i < SWIATLO_WYBUCHU.length; i++) {
          const d = Lv.mul(odl).sub(K.wybuchy[i]), prog = max(g.range.mul(0.01), 8.0);
          swieci = swieci.and(SWIATLO_WYBUCHU[i].poz.w.mul(ZRODLA.nowe).lessThanEqual(0.0).or(dot(d, d).greaterThan(prog.mul(prog))));
        }
        If(swieci, () => {
          const moc = zm(najw(e)), blysk = zm3(scisnij(e)), naPlycie = zm(zeZrodel(float(1.0), mix(scisnijNaPlycie(blysk, moc), float(1.0), lampa)));
          const kol = zm3(zeZrodel(e.mul(gasnie), mix(blysk, e, lampa)).mul(naPlycie)), D = zm3(W.directDiffuse), P0 = zm3(W.directSpecular), wprost = zm(max(nl.add(zaw).div(zaw.add(1.0)), 0.0));
          direct.call(this, { ...input, lightColor: kol, reflectedLight: W }, builder);
          W.directSpecular.assign(P0.add(W.directSpecular.sub(P0).div(naPlycie)));      // połysk ma własny sufit
          W.directDiffuse.addAssign(kol.mul(max(wprost.sub(max(nl, 0.0)), 0.0)).mul(diffuseColor.rgb.mul(float(1.0).sub(metalness))).mul(1 / Math.PI));
          If(lampa.greaterThan(0.5), () => {
            rl.directDiffuse.addAssign(W.directDiffuse.sub(D)); rl.directSpecular.addAssign(W.directSpecular.sub(P0));
            W.directDiffuse.assign(D); W.directSpecular.assign(P0);
          }).Else(() => { W.naj.assign(max(W.naj, moc.mul(smoothstep(0.0, 0.3, wprost)))); });      // światło na płask nie podnosi sufitu skokiem
        });
        return;
      }
      else if (ln && ln.light && (ln.light.isDirectionalLight === true || ln.light.isPointLight === true)) input.lightColor = input.lightColor.mul(nowe(U.inne));
      return direct.call(this, input, builder);
    };
  }
  const indD = model.indirectDiffuse;
  if (typeof indD === 'function') {
    model.indirectDiffuse = function swiatloKadlubaIndD(builder) {
      const ctx = builder.context, ir = ctx.irradiance, ib = ctx.irradianceNieba;      // ib — niebo z mapy otoczenia, część ir (three/zgodnosc.js)
      if (!ir || !ir.isNode) return indD.call(this, builder);
      ctx.irradiance = (ib ? ir.sub(ib) : ir).mul(nowe(U.otoczenie)).mul(fill).mul(ZRODLA.nowe.oneMinus());      // stałe otoczenie sceny nie ma źródła
      if (ib) ctx.irradiance = ctx.irradiance.add(ib.mul(nowe(U.envRozpr)).mul(fill.mul(K.luna)).mul(K.nieboN));
      try { return indD.call(this, builder); } finally { ctx.irradiance = ir; }
    };
  }
  const indS = model.indirectSpecular;
  if (typeof indS === 'function') {
    model.indirectSpecular = function swiatloKadlubaIndS(builder) {
      const ctx = builder.context, r = ctx.radiance;
      if (!r || !r.isNode || !ctx.irradianceNieba) return indS.call(this, builder);
      const niebo = fill.mul(K.luna);
      ctx.radiance = r.mul(nowe(U.envOdb)).mul(niebo).mul(K.nieboR);
      if (this.clearcoat) {
        const odbicie = cameraWorldMatrix.mul(vec4(reflect(positionViewDirection.negate(), clearcoatNormalView), 0)).xyz;
        this.clearcoatRadiance.mulAssign(nowe(U.envOdb).mul(niebo).mul(K.nieboKu(odbicie)));
      }
      try { return indS.call(this, builder); } finally { ctx.radiance = r; }
    };
  }
  const indirect = model.indirect;
  if (typeof indirect === 'function' && typeof direct === 'function') {
    model.indirect = function swiatloKadlubaIndirect(builder) {
      const wynik = indirect.call(this, builder);
      const rl = builder.context.reflectedLight;
      if (rl && rl.directDiffuse) If(U.nowy.mul(U.poswiata).mul(cienCialUniforms.poswiata.w).greaterThan(0.0), () => {
        const p = poswiataPlanety(P), widac = zm(fill.mul(K.nieboKu(p.L)));
        const barwa = vec3(p.barwa.mul(widac)).toVar();
        const Lv = vec3(normalize(cameraViewMatrix.mul(vec4(p.L, 0.0)).xyz)).toVar();
        // połysk i rozproszone modelu klasy (jak światło kierunkowe od środka tarczy), połysk do jasności tarczy (faza krawędzi — iskra jak od Słońca) …
        const przed = vec3(0.0).toVar();
        if (rl.directSpecular) przed.assign(rl.directSpecular);
        direct.call(this, { lightDirection: Lv, lightColor: barwa, reflectedLight: rl, lightNode: null }, builder);
        if (rl.directSpecular) {
          const granica = vec3(odbicieTarczy(p.tarcza.mul(widac), Lv)).toVar('kadlubOdbicieTarczy');
          if (krawedz) granica.assign(mix(granica, max(granica, vec3(U.sufitKrawedzi)), krawedz));
          rl.directSpecular.assign(przed.add(min(rl.directSpecular.sub(przed), granica)));
        }
        // … i miękkie zawinięcie (tarcza planety to rozległe źródło): (N·L + w) / (1 + w) − max(N·L, 0)
        const nl = dot(normalView, Lv);
        const w = p.wrap;
        const dod = max(nl.add(w).div(w.add(1.0)), 0.0).sub(max(nl, 0.0));
        rl.directDiffuse.addAssign(barwa.mul(max(dod, 0.0)).mul(diffuseColor.rgb.mul(float(1.0).sub(metalness))).mul(1 / Math.PI));
      });
      // wybuchy reaktorów: rozproszone i połysk modelu klasy, druga strona kadłuba zostaje ciemna
      if (rl && rl.directDiffuse) for (const Z of SWIATLO_WYBUCHU) If(Z.poz.w.greaterThan(0.0), () => {
        const z = zWybuchu(Z, P), Lw = vec3(normalize(cameraViewMatrix.mul(vec4(z.L, 0.0)).xyz)).toVar();
        const barwa = vec3(z.barwa).toVar(), nl = dot(normalView, Lw).toVar(), zw = z.wrap;
        direct.call(this, { lightDirection: Lw, lightColor: barwa, reflectedLight: rl, lightNode: null }, builder);
        rl.directDiffuse.addAssign(barwa.mul(max(max(nl.add(zw).div(zw.add(1.0)), 0.0).sub(max(nl, 0.0)), 0.0)).mul(diffuseColor.rgb.mul(float(1.0).sub(metalness))).mul(1 / Math.PI));
      });
      // RING: lampy, neony i okna z wypieku, miasto pod okrętem i Słońce odbite od brył, każde z własnej strony
      if (rl && rl.indirectDiffuse) If(jestPole, () => {
        const E = zm3(K.pole.natezenie(K.N).add(K.pole.odbiteSlonce(K.N, cienCialUniforms.barwaSlonca.mul(nowe(U.klucz)), K.V, K.okolica)));
        rl.indirectDiffuse.addAssign(E.mul(diffuseColor.rgb.mul(float(1.0).sub(metalness))));
        const x = zm(float(1.0).sub(clamp(dot(normalView, positionViewDirection), 0.0, 1.0))), x2 = zm(x.mul(x)), f0 = zm3(mix(vec3(0.04), diffuseColor.rgb, metalness));
        const F = f0.add(max(vec3(float(1.0).sub(roughness)), f0).sub(f0).mul(x2.mul(x2).mul(x)));
        rl.indirectSpecular.addAssign(min(K.pole.jasnosc(K.R).mul(F), vec3(U.polePolysk)));
      });
      // OPRAWY RINGU, które świecą na okręt z bliska: jedna para zastępczych źródeł na fragment, z przęsła, pod którym leci okręt.
      // W samym doku i w bramie przejście na oprawy żeber i suwnicy, niezależnie od pory dnia. Przy wypieczonym polu ringu z częścią mocy.
      if (rl && rl.directDiffuse) If(wZasieguKanalu(P).or(SWIATLO_DOKU[0].w.greaterThan(0.0)), () => {
        const pole = poleKanalu(P), zPolem = select(jestPole, mix(U.lampyPary, float(1.0), clamp(mocDoku(P).sub(1.0).div(0.75), 0.0, 1.0)), float(1.0));      // w uchwytach stacja zapala okrętowi całe reflektory
        const udzial = smoothstep(0, .35, pole.moc).mul(kanalAktywny().select(1, 0)).toVar();
        // W otwartym kanale przy polu ringu para stoi tam, gdzie naprawdę świecą ściany (moc × pole trójkątów wypieku): od portu łuki i hale, −500…750 m,
        // ciepłe (pokład widzi tę połowę, która jest nad nim, średnio 400 m), od miasta tylko chłodny pas −1000…−750 m, osiem razy słabszy. Pokład dostaje przez
        // to wyraźnie mniej niż burta, a obie burty mają inną barwę.
        const otwarty = zm(select(jestPole, udzial, float(0.0))), zaw = zm(mix(float(.38), float(.2), otwarty));
        for (let i = 0; i < SWIATLO_DOKU.length; i++) {
          const lampa = SWIATLO_DOKU[i];
          const d = mix(lampa.xyz.sub(P), pole.doOprawy(i ? 1 : -1, mix(float(655), float(i ? 400 : -875), otwarty)), udzial).toVar();
          const r = float(max(length(d), 1.0)).toVar();
          const L = vec3(cameraViewMatrix.mul(vec4(d.div(r), 0.0)).xyz).toVar();
          const spadek = float(1.0).sub(smoothstep(650, 2320, r));
          const wKanale = i ? pole.moc : pole.moc.mul(mix(float(1.0), float(0.25), otwarty));
          const moc = mix(lampa.w.mul(1.22), wKanale, udzial).mul(zPolem);
          const kolor = mix(barwaOprawy(i), i ? barwaOprawy(0) : vec3(.5, .95, 1), otwarty), barwa = mix(kolor, barwaLamp(kolor), select(jestPole, float(1.0), float(0.0))).mul(moc).mul(spadek).toVar();
          // Szerokie źródło: miękkie przejście na pokład i ograniczony błysk na płaskiej stali.
          const przed = vec3(0.0).toVar();
          if (rl.directSpecular) przed.assign(rl.directSpecular);
          direct.call(this, { lightDirection: L, lightColor: barwa, reflectedLight: rl, lightNode: null }, builder);
          if (rl.directSpecular) rl.directSpecular.assign(przed.add(min(rl.directSpecular.sub(przed), barwa.mul(0.22))));
          const nl = dot(normalView, L).toVar();
          const dod = max(nl.add(zaw).div(zaw.add(1.0)), 0.0).sub(max(nl, 0.0));
          rl.directDiffuse.addAssign(barwa.mul(max(dod, 0.0)).mul(diffuseColor.rgb.mul(float(1.0).sub(metalness))).mul(1 / Math.PI));
        }
      });
      // ŚWIATŁO WALKI na końcu: wie, ile kadłub już ma światła
      if (rl && rl.directDiffuse && K.siatka) If(K.bramka.greaterThan(0.5), () => {
        const { directDiffuse: D, directSpecular: S } = K.walka, reszta = zm3(rl.directDiffuse.add(rl.directSpecular).add(rl.indirectDiffuse).add(rl.indirectSpecular));
        const w = wZapasie(D, S, reszta, K.walka.naj, krawedz);
        rl.directDiffuse.addAssign(zeZrodel(D, w.D));
        rl.directSpecular.addAssign(zeZrodel(S, w.S));
      });
      return wynik;
    };
  }
  return model;
}

// three r183 dodaje połysk powłoki dopiero w finish(), już poza limitami Słońca,
// tarczy planety i świateł walki. Włączamy go do połysku każdego źródła przed
// ograniczeniem. Dzielnik znosi tłumienie podkładu, które finish() nadal zastosuje.
function polyskLakieru(direct) {
  const F = F_Schlick({ dotVH: dot(clearcoatNormalView, positionViewDirection).clamp(), f0: float(0.04), f90: float(1) });
  const waga = zm(clearcoat.div(max(clearcoat.mul(F).oneMinus(), 1e-4)));
  return function (input, builder) {
    const wynik = direct.call(this, input, builder);
    input.reflectedLight.directSpecular.addAssign(this.clearcoatSpecularDirect.mul(waga));
    this.clearcoatSpecularDirect.assign(vec3(0));
    return wynik;
  };
}

/**
 * Hak światła kadłuba na materiale węzłowym (płyty, wieże). Materiał wraca ten sam.
 * `tag` — rozróżnia klucz programu (np. 'plyty', 'wieze'); `osobneMapy` — kopie z różnymi mapami otoczenia dostają osobne programy.
 * AGENT: three r183 kładzie w kluczu tylko rodzaj i filtry tekstury, a program wiąże mapę materiału, który zbudował go pierwszy:
 * bez `osobneMapy` nowy i dawny wygląd odbijają to samo niebo. Koszt: jedna budowa shadera więcej na mapę (płyty i wieże mają
 * jeden graf na wygląd) — nie włączać na `InstancedMesh`, tam to osobna budowa na każdą siatkę (`webgpu-tsl`, pułapka 48).
 */
export function zastosujSwiatloKadluba(mat, { tag = 'kadlub', flagaLampy = null, maskaKrawedzi = null, grodz = null, brzegWyrwy = null, osobneMapy = false } = {}) {
  if (!mat || mat.__swiatloKadluba === true) return mat;
  mat.__swiatloKadluba = true;
  const prevSetup = Object.prototype.hasOwnProperty.call(mat, 'setupLightingModel') ? mat.setupLightingModel : null;
  const prevKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  // ŚWIATŁA WŁASNE: siatka świateł (flaga w kluczu programu — przed rozgrzewką) z bramką ze zmiennej przypisanej w modelu
  // światła (wspólny węzeł zmiennej — każda budowa deklaruje ją u siebie, przed pętlą świateł)
  enableGridLights(mat);
  const bramka = float(0.0).toVar('kadlubBramkaSiatki');
  mat.gridLightsGate = bramka;
  // luminancja widoczności Słońca i maska krawędzi — zmienne przypisane w modelu światła (przed światłami i emisją)
  const lumSl = float(1.0).toVar('kadlubLumSlonca');     // z cieniem ringu: pod dachem lampy i okna świecą pełnie
  const maskaKr = float(0.0).toVar('kadlubMaskaKrawedzi');
  // poświata krawędzi materiału wież (udawane światło nieba) — gaśnie w cieniu ciał i w nowym wyglądzie (× `krawedz`);
  // widoczność ze zmiennej modelu światła (jedna pętla cienia na shader)
  if (mat.shipRimNode && mat.shipRimNode.isNode && mat.emissiveNode && mat.emissiveNode.isNode) {
    const zostaje = mix(U.umbra, float(1.0), lumSl).mul(nowe(U.krawedz));
    mat.emissiveNode = mat.emissiveNode.sub(mat.shipRimNode.mul(float(1.0).sub(zostaje)));
  }
  if (flagaLampy && flagaLampy.isNode && mat.emissiveNode && mat.emissiveNode.isNode) {
    mat.emissiveNode = mat.emissiveNode.mul(mix(float(1.0), mix(float(1.0), U.emisjaDzien, lumSl), flagaLampy.mul(U.nowy)));
  }
  mat.setupLightingModel = function swiatloKadlubaModel(builder) {
    const model = prevSetup ? prevSetup.call(this, builder) : Object.getPrototypeOf(this).setupLightingModel.call(this, builder);
    // raz na piksel, w głównym stosie (pułapka 39)
    const P = vec3(0.0).toVar();
    P.assign(pozycjaWzglOka());
    const V = vec3(1.0).toVar();
    V.assign(widocznoscSlonca3D(P));
    // osie sceny: normalna i kierunek odbicia z układu widoku
    const N = zm3(cameraWorldMatrix.mul(vec4(normalView, 0.0)).xyz), R = zm3(cameraWorldMatrix.mul(vec4(reflect(positionViewDirection.negate(), normalView), 0.0)).xyz);
    // cień brył ringu i jego światło (przy „dawne” i z dala od ringu: 1, 1 i zero)
    const cien = cienRinguNaOkret(P, N), slonce = zm3(V.mul(cien.s)), lumP = zm(luminancjaWidocznosci(V)), pole = poleRingu(P, lumP);
    const bezPola = zm(mix(U.podDachem, float(1.0), cien.okolica)), nieboKu = (d) => pole.nieboKu(d, bezPola);
    const nieboN = zm(pole.niebo(N, bezPola)), nieboR = zm(nieboKu(R));
    const lum = zm(lumP.mul(cien.s));
    const fill = zm(mix(U.umbra, float(1.0), lumP));      // decyzja: cień PLANETY = czerń; dach ringu gasi tylko to niebo, które zasłania
    const gasnie = zm(float(1.0).sub(smoothstep(U.swiatlaOd, U.swiatlaProg, lum)).mul(U.swiatla));
    const grid = builder.lightsNode?.isGridLightsNode === true ? builder.lightsNode.grid : null;
    const czynna = grid ? wRamce(grid, P) : lum.lessThan(U.swiatlaProg);
    bramka.assign(select(U.swiatla.greaterThan(0.0).and(ZRODLA.nowe.greaterThan(0.5).and(czynna).or(ZRODLA.nowe.lessThan(0.5).and(lum.lessThan(U.swiatlaProg)))), float(1.0), float(0.0)));
    lumSl.assign(lum);
    const walka = { directDiffuse: zm3(vec3(0.0)), directSpecular: zm3(vec3(0.0)), naj: zm(float(0.0)) };
    const wybuchy = SWIATLO_WYBUCHU.map((Z) => zm3(cameraViewMatrix.mul(vec4(Z.poz.xyz.sub(P), 0.0)).xyz));
    let sufit = null, krawedz = null;
    if (maskaKrawedzi && maskaKrawedzi.isNode) {
      maskaKr.assign(clamp(maskaKrawedzi, 0.0, 1.0));
      sufit = mix(float(1e4), mix(U.sufitPolysku, U.sufitKrawedzi, maskaKr), U.nowy);
      krawedz = maskaKr;
    }
    const luna = float(1).toVar('kadlubLunaSlonca');
    return owin(model, { P, V, N, R, slonce, fill, luna, cienRingu: cien.s, gasnie, sufit, krawedz, okolica: cien.okolica, pole, nieboN, nieboR, nieboKu, walka, wybuchy, bramka, siatka: !!grid,
      grodz: grodz ?? float(0), brzegWyrwy: brzegWyrwy ? zm(brzegWyrwy) : float(0) });
  };
  mat.customProgramCacheKey = function swiatloKadlubaKey() {
    const base = prevKey ? prevKey.call(this) : Object.getPrototypeOf(this).customProgramCacheKey.call(this);
    return `${base}|swiatloKadluba:${tag}${osobneMapy ? `|mapa:${this.envMap?.id ?? 0}` : ''}`;
  };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Klon materiału z hakami: ten sam graf i program co źródło (wzór `sharedModelMaterial`). `NodeMaterial.copy` (three r183)
 * przenosi węzły i stan rysowania, a gubi resztę: pola-funkcje i węzły haka (`setupLightingModel`, `customProgramCacheKey`)
 * oraz zwykłe pola PBR — mapę otoczenia, jej siłę i obrót, chropowatość, metal (płyty latały przez to bez odbić, 2026-12-22).
 */
export function klonZHakami(base) {
  const ud = base.userData;
  base.userData = {};
  const mat = base.clone();
  base.userData = ud;
  mat.userData = ud;
  for (const k of Object.keys(base)) {
    const v = base[k];
    if (mat[k] === v || k === 'uuid' || k === 'version') continue;
    if (typeof v !== 'object' || v === null || v.isNode === true || v.isTexture === true) mat[k] = v;
    else if (typeof v.copy === 'function' && mat[k]?.constructor === v.constructor) mat[k].copy(v);     // barwa, obrót mapy: własny egzemplarz
  }
  return mat;
}

/**
 * Światło walki dla materiału, który liczy światło sam (belki, myśliwce): natężenie / π dla normalnej N w punkcie P [osie sceny, od oka].
 * `grid` — siatka świateł gry (null — zero, bez kodu w shaderze).
 */
function walkaProsta(grid, N, P) {
  const E = zm3(vec3(0.0));
  if (!grid) return E;
  If(ZRODLA.nowe.mul(U.swiatla).greaterThan(0.5).and(wRamce(grid, P)), () => {
    grid.loop(zm3(P.add(grid.camLocal)), ({ toL, att, col, x, range, owner, cosOuter }) => {
      const zaw = select(cosOuter.equal(OMNI_WYRWA), 0.5, 0.15);
      E.addAssign(scisnij(col.mul(att).mul(mix(spadekBlysku(x, range), float(1.0), jestLampa(owner)))).mul(max(dot(N, toL).add(zaw).div(zaw.add(1.0)), 0.0)));
    });
    E.mulAssign(1 / Math.PI);
  });
  return E;
}

/**
 * Całe światło prostego materiału okrętu poza Słońcem: { slonce, reszta }. `slonce` — ile Słońca dochodzi (cień planet i ringu, z barwą),
 * `reszta` — natężenie / π z poświaty planety, ringu, miasta i walki. Przy „dawne” reszta = 0 i bez cienia ringu. N — normalna w osiach sceny.
 */
export function swiatloProste(N, grid = null, P = pozycjaWzglOka()) {
  const p = zm3(P), n = zm3(N), V = zm3(widocznoscSlonca3D(p)), lumP = zm(luminancjaWidocznosci(V)), cien = cienRinguNaOkret(p, n), pole = poleRingu(p, lumP), reszta = zm3(vec3(0.0));
  If(ZRODLA.nowe.greaterThan(0.5), () => {
    const niebo = zm(mix(U.podDachem, float(1.0), cien.okolica));
    If(cienCialUniforms.poswiata.w.greaterThan(0.0), () => {
      const q = poswiataPlanety(p), nl = max(dot(n, q.L).add(q.wrap).div(q.wrap.add(1.0)), 0.0);
      reszta.assign(q.barwa.mul(nl).mul(lumP).mul(pole.nieboKu(q.L, niebo)).mul(1 / Math.PI));
    });
    If(jestPole, () => { reszta.addAssign(pole.natezenie(n).add(pole.odbiteSlonce(n, cienCialUniforms.barwaSlonca, V, cien.okolica))); });
  });
  reszta.addAssign(walkaProsta(grid, n, p));
  return { slonce: zm3(V.mul(cien.s)), reszta, V, lumP };
}

/**
 * Bryły belek (MeshBasic z własnym Lambertem): mnożnik członu Słońca (vec3) i reszta światła (vec3, do pomnożenia przez barwę).
 * → { slonce, otoczenie } węzły do wstawienia w `colorNode` (fragment). N — normalna w osiach sceny.
 */
export function swiatloBelek(N, grid = null) {
  const S = swiatloProste(N, grid);
  // dawne: stałe otoczenie .35 gasnące tylko w cieniu planety; nowe: światło ze źródeł, w skali Słońca belek (1,5 × klucz wobec .9 płyt)
  const dawne = mix(U.umbra, float(1.0), S.lumP).mul(nowe(U.belkiOtoczenie)).mul(0.35);
  return { slonce: S.slonce.mul(nowe(U.belkiKlucz)), otoczenie: zeZrodel(vec3(dawne), S.reszta.mul(2.0)) };
}
