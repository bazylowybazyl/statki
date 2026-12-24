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
// ============================================================
import {
  If, acos, min, cameraViewMatrix, clamp, diffuseColor, dot, float, length, max, metalness, mix, normalView, normalize, positionViewDirection, renderGroup,
  select, sin, smoothstep, uniform, vec3, vec4
} from 'three/tsl';
import { Vector4 } from 'three/webgpu';
import { enableGridLights } from '../fx/lightGrid.js';
import { barwaOprawy, kanalAktywny, poleKanalu, wZasieguKanalu } from '../swiatloKanalu.js';
import { cienCialUniforms, luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';

const shared = (value, type) => uniform(value, type).setGroup(renderGroup);

/** Nastawy (uniformy grupy renderu; strojenie bez przebudowy). Wartości „nowego” — dobór zrzutami A/B (docs/nowa-gra). */
export const SWIATLO_KADLUBA = Object.freeze({
  nowy: shared(1),          // 1 — nowy wygląd, 0 — dawny (mnożniki niżej → 1)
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
  swiatlaOd: shared(0.2),
  swiatlaProg: shared(0.45)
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
  const pelna = C.poswiataBarwa.mul(faza).mul(U.poswiata).mul(U.nowy);
  return { L, barwa: pelna.mul(sinb.mul(sinb)), tarcza: pelna.mul(1 / Math.PI), wrap: sinb.mul(U.zawiniecie) };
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

function owin(model, V, fill, P, gasnie, sufit, krawedz) {
  if (!model || model.__swiatloKadluba === true) return model;
  model.__swiatloKadluba = true;
  const direct = model.direct;
  if (typeof direct === 'function') {
    model.direct = function swiatloKadlubaDirect(input, builder) {
      const ln = input.lightNode;
      if (isGameSun(ln)) {
        input.lightColor = input.lightColor.mul(V).mul(nowe(U.klucz));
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
        // światła własne i efektów (siatka): bez cienia ciał, gasną płynnie ku progowi bramki
        input.lightColor = input.lightColor.mul(gasnie).toVar();
      }
      else if (ln && ln.light && (ln.light.isDirectionalLight === true || ln.light.isPointLight === true)) input.lightColor = input.lightColor.mul(nowe(U.inne));
      return direct.call(this, input, builder);
    };
  }
  const indD = model.indirectDiffuse;
  if (typeof indD === 'function') {
    model.indirectDiffuse = function swiatloKadlubaIndD(builder) {
      const ctx = builder.context, ir = ctx.irradiance;
      if (!ir || !ir.isNode) return indD.call(this, builder);
      ctx.irradiance = ir.mul(nowe(U.otoczenie)).mul(fill);
      try { return indD.call(this, builder); } finally { ctx.irradiance = ir; }
    };
  }
  const indS = model.indirectSpecular;
  if (typeof indS === 'function') {
    model.indirectSpecular = function swiatloKadlubaIndS(builder) {
      const ctx = builder.context, r = ctx.radiance, ib = ctx.iblIrradiance;
      if (!r || !r.isNode || !ib || !ib.isNode) return indS.call(this, builder);
      ctx.radiance = r.mul(nowe(U.envOdb)).mul(fill);
      ctx.iblIrradiance = ib.mul(nowe(U.envRozpr)).mul(fill);
      try { return indS.call(this, builder); } finally { ctx.radiance = r; ctx.iblIrradiance = ib; }
    };
  }
  const indirect = model.indirect;
  if (typeof indirect === 'function' && typeof direct === 'function') {
    model.indirect = function swiatloKadlubaIndirect(builder) {
      const wynik = indirect.call(this, builder);
      const rl = builder.context.reflectedLight;
      if (rl && rl.directDiffuse) If(U.nowy.mul(U.poswiata).mul(cienCialUniforms.poswiata.w).greaterThan(0.0), () => {
        const p = poswiataPlanety(P);
        const barwa = vec3(p.barwa.mul(fill)).toVar();
        const Lv = vec3(normalize(cameraViewMatrix.mul(vec4(p.L, 0.0)).xyz)).toVar();
        // połysk i rozproszone modelu klasy (jak światło kierunkowe od środka tarczy), połysk do jasności tarczy (faza krawędzi — iskra jak od Słońca) …
        const przed = vec3(0.0).toVar();
        if (rl.directSpecular) przed.assign(rl.directSpecular);
        direct.call(this, { lightDirection: Lv, lightColor: barwa, reflectedLight: rl, lightNode: null }, builder);
        if (rl.directSpecular) {
          const granica = vec3(odbicieTarczy(p.tarcza.mul(fill), Lv)).toVar('kadlubOdbicieTarczy');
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
      // Jedna para źródeł na fragment. Każdy okręt korzysta z przęsła, pod którym leci.
      // W samym doku przejście na oprawy żeber i suwnicy, niezależnie od pory dnia.
      if (rl && rl.directDiffuse) If(wZasieguKanalu(P).or(SWIATLO_DOKU[0].w.greaterThan(0.0)), () => {
        const pole = poleKanalu(P);
        const udzial = smoothstep(0, .35, pole.moc).mul(kanalAktywny().select(1, 0)).toVar();
        for (let i = 0; i < SWIATLO_DOKU.length; i++) {
          const lampa = SWIATLO_DOKU[i];
          const d = mix(lampa.xyz.sub(P), pole.doOprawy(i ? 1 : -1), udzial).toVar();
          const r = float(max(length(d), 1.0)).toVar();
          const L = vec3(cameraViewMatrix.mul(vec4(d.div(r), 0.0)).xyz).toVar();
          const spadek = float(1.0).sub(smoothstep(650, 2320, r));
          const moc = mix(lampa.w.mul(1.22), pole.moc, udzial);
          const barwa = barwaOprawy(i).mul(moc).mul(spadek).toVar();
          // Szerokie źródło: miękkie przejście na pokład i ograniczony błysk na płaskiej stali.
          const przed = vec3(0.0).toVar();
          if (rl.directSpecular) przed.assign(rl.directSpecular);
          direct.call(this, { lightDirection: L, lightColor: barwa, reflectedLight: rl, lightNode: null }, builder);
          if (rl.directSpecular) rl.directSpecular.assign(przed.add(min(rl.directSpecular.sub(przed), barwa.mul(0.22))));
          const nl = dot(normalView, L).toVar();
          const dod = max(nl.add(0.38).div(1.38), 0.0).sub(max(nl, 0.0));
          rl.directDiffuse.addAssign(barwa.mul(max(dod, 0.0)).mul(diffuseColor.rgb.mul(float(1.0).sub(metalness))).mul(1 / Math.PI));
        }
      });
      return wynik;
    };
  }
  return model;
}

/**
 * Hak światła kadłuba na materiale węzłowym (MeshStandardNodeMaterial płyt, materiał wież). Materiał wraca ten sam.
 * `tag` — rozróżnia klucz programu (np. 'plyty', 'wieze'); `osobneMapy` — kopie z różnymi mapami otoczenia dostają osobne programy.
 * AGENT: three r183 kładzie w kluczu tylko rodzaj i filtry tekstury, a program wiąże mapę materiału, który zbudował go pierwszy:
 * bez `osobneMapy` nowy i dawny wygląd odbijają to samo niebo. Koszt: jedna budowa shadera więcej na mapę (płyty i wieże mają
 * jeden graf na wygląd) — nie włączać na `InstancedMesh`, tam to osobna budowa na każdą siatkę (`webgpu-tsl`, pułapka 48).
 */
export function zastosujSwiatloKadluba(mat, { tag = 'kadlub', flagaLampy = null, maskaKrawedzi = null, osobneMapy = false } = {}) {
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
  const lumSl = float(1.0).toVar('kadlubLumSlonca');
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
    const lum = float(1.0).toVar();
    lum.assign(luminancjaWidocznosci(V));
    const fill = float(1.0).toVar();
    fill.assign(mix(U.umbra, float(1.0), lum));
    const gasnie = float(0.0).toVar();
    gasnie.assign(float(1.0).sub(smoothstep(U.swiatlaOd, U.swiatlaProg, lum)).mul(U.swiatla));
    bramka.assign(select(lum.lessThan(U.swiatlaProg).and(U.swiatla.greaterThan(0.0)), float(1.0), float(0.0)));
    lumSl.assign(lum);
    let sufit = null, krawedz = null;
    if (maskaKrawedzi && maskaKrawedzi.isNode) {
      maskaKr.assign(clamp(maskaKrawedzi, 0.0, 1.0));
      sufit = mix(float(1e4), mix(U.sufitPolysku, U.sufitKrawedzi, maskaKr), U.nowy);
      krawedz = maskaKr;
    }
    return owin(model, V, fill, P, gasnie, sufit, krawedz);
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
 * Bryły belek (MeshBasic z własnym Lambertem): mnożnik członu Słońca (vec3) i otoczenia (float) z cienia ciał.
 * → { slonce, otoczenie } węzły do wstawienia w `colorNode` (fragment).
 */
export function swiatloBelek() {
  const V = vec3(widocznoscSlonca3D(pozycjaWzglOka())).toVar();
  return { slonce: V.mul(nowe(U.belkiKlucz)), otoczenie: mix(U.umbra, float(1.0), luminancjaWidocznosci(V)).mul(nowe(U.belkiOtoczenie)) };
}

