// ============================================================
// GŁĘBIA DALEKICH CIAŁ — kto kogo zasłania, gdy bufor głębi nie rozróżnia już planet.
//
// Bufor ma 24 bity, a przy planecie oddalonej o setki tysięcy kilometrów jeden krok głębi to więcej niż jej średnica. Dwa ciała
// na jednej linii wzroku dostają wtedy tę samą głębię i wygrywa narysowane później, czyli zwykle dalsze. Co klatkę
// `ulozGlebie` wybiera takie pary i podaje bliższemu ciału stałą głębię o kilka kroków przed dalszym (`userData.glebiaCiala`
// siatek). Kula jest wypukła, a jej tył nie rysuje się wcale, więc jedna głębia na całe ciało nie psuje jej obrazu.
// Ciała, których głębia wystarcza, zostają przy prawdziwej: przy planecie zasłaniają się z okrętami i ringiem jak dotąd.
// ============================================================
import { select, uniform, vec4 } from 'three/tsl';

/** Krok 24-bitowej głębi. */
export const KROK_GLEBI = 2 ** -24;
/** Chmury i powłoki powietrza rysują się o tyle kroków przed kulą swojego ciała (`polygonOffsetUnits` ich materiałów). */
export const ODSUNIECIE_POWLOK = 4;
/** Tak samo dysk pierścieni (obie połówki): przed kulą swojej planety leży z daleka mniej niż 2 kroki, czyli mniej niż gubi rzut. */
export const ODSUNIECIE_DYSKU = 6;
/** Tyle kroków gubi rzut we float32 na jednej siatce, gdy ciało jest setki milionów metrów od oka. */
export const BLAD_RZUTU = 1.7;
/** Kroków między ciałami w parze i między ich prawdziwą głębią: powłoka i dysk dalszego, błąd rzutu obu siatek i zaokrąglenie bufora. */
const ODSTEP = ODSUNIECIE_DYSKU + 6, ZAPAS = ODSUNIECIE_DYSKU + 2 * BLAD_RZUTU + 1;
/** Prawdziwa głębia wystarcza, gdy promień dalszego ciała ma co najmniej tyle kroków. */
const DOSC = 64;
/** Cosinus kąta między osią kamery a brzegiem kadru, z zapasem. Ciało, którego środek leży dalej, mierzy się na tym brzegu. */
const BRZEG = 0.6;

const uGlebia = uniform(0).onObjectUpdate(({ object }) => object.userData.glebiaCiala ?? 0);

/**
 * Materiał ciała niebieskiego z głębią z `userData.glebiaCiala` siatki (0 — prawdziwa). Raz na materiał, przed rozgrzewką.
 * Zmienia sam rzut, nie `vertexNode`: z własnym `vertexNode` three odtwarza w pikselu `positionView` z głębi, a ta z daleka (i stała)
 * daje złą odległość albo dzielenie przez zero. Materiał, który ma już własny `vertexNode` z `modelViewProjection`, dostaje głębię w nim.
 */
export function zGlebiaCiala(material) {
  if (!material?.isNodeMaterial || material.userData.zGlebiaCiala) return material;
  material.userData.zGlebiaCiala = true;
  const rzut = material.setupModelViewProjection, klucz = material.customProgramCacheKey;
  material.setupModelViewProjection = function (builder) {
    // Samo wyrażenie, bez `toVar` i `assign`: przypisania trafiały w wierzchołku przed `positionNode`, więc powłoka powietrza traciła
    // swoją skalę, leżała na poziomie gruntu i wystawała z niego rombami przy wierzchołkach siatki.
    const p = rzut.call(this, builder);
    return vec4(p.xy, select(uGlebia.greaterThan(0), p.w.mul(uGlebia.oneMinus()), p.z), p.w);
  };
  // te same węzły bez głębi ciała to inny program
  material.customProgramCacheKey = function () { return klucz.call(this) + '|glebiaCiala'; };
  return material;
}

// Siatki spoza `planet3d.assets.js`, które idą głębią razem z ciałem (dysk pierścieni): id ciała → lista.
const dodatki = new Map();
export function dolaczDoCiala(id, siatki) {
  for (const s of siatki) zGlebiaCiala(s.material);
  dodatki.set(String(id), siatki);
}
export const siatkiPrzyCiele = (id) => dodatki.get(String(id)) ?? null;

/** Wpis ciała: środek (scena), R — promień kuli, zasieg — z powietrzem i pierścieniami; q — wynik w krokach głębi (0 — prawdziwa). */
export const nowyWpis = (siatki) => ({ x: 0, y: 0, z: 0, R: 0, zasieg: 0, siatki, q: 0, w: 0, d: 0, ux: 0, uy: 0, uz: 0, kat: 0, moc: 0, styczna: 0, osN: 1, osD: 1, wKadrze: true, przod: 0, srodek: 0 });

/**
 * Kolejność ciał na linii wzroku. `lista` — wpisy (pierwsze `n`), oko i `przod` kamery w scenie. Sortuje listę od najdalszego.
 * O tym, które z dwóch rozłącznych ciał zasłania drugie, rozstrzyga d² − R²: płaszczyzna potęgowa rozdziela kule.
 */
export function ulozGlebie(lista, n, ox, oy, oz, przod, near, far) {
  const kroki = (w) => (w <= near ? 1 / KROK_GLEBI : Math.max(0, near * (1 / w - 1 / far)) / KROK_GLEBI);
  for (let i = 0; i < n; i++) {
    const c = lista[i], x = c.x - ox, y = c.y - oy, z = c.z - oz, d2 = x * x + y * y + z * z, d = Math.sqrt(d2) || 1;
    c.q = 0; c.d = d; c.moc = d2 - c.R * c.R; c.w = x * przod[0] + y * przod[1] + z * przod[2];
    c.ux = x / d; c.uy = y / d; c.uz = z / d; c.kat = Math.asin(Math.min(1, c.zasieg / d));
    // widoczna część kuli kończy się na stycznej; oba kroki na promieniu przez środek ciała
    // cosinusy najbliższego i najdalszego od osi kamery promienia przez ciało, w kadrze
    const odOsi = Math.acos(Math.max(-1, Math.min(1, c.w / d))), os = Math.max(BRZEG, c.w / d);
    c.osN = Math.cos(Math.max(0, odOsi - c.kat)); c.osD = Math.max(BRZEG, Math.cos(Math.min(Math.PI, odOsi + c.kat))); c.wKadrze = c.osN > BRZEG;
    c.styczna = Math.sqrt(Math.max(0, c.moc)); c.srodek = kroki(c.styczna * os); c.przod = kroki((d - c.zasieg) * os);
  }
  for (let i = 1; i < n; i++) {
    const c = lista[i];
    let j = i - 1;
    while (j >= 0 && lista[j].moc < c.moc) { lista[j + 1] = lista[j]; j--; }
    lista[j + 1] = c;
  }
  for (let i = 1; i < n; i++) {
    const c = lista[i];
    if (!c.wKadrze) continue;
    for (let j = 0; j < i; j++) {
      const e = lista[j];
      if (!e.wKadrze) continue;
      // Głębia rośnie wzdłuż osi kamery, więc kroki zależą od kąta promienia, na którym ciała się nakładają: porównanie prawdziwych głębi
      // idzie po promieniu najbliższym osi (najmniej kroków), a stała głębia ma wygrać na najdalszym od niej.
      const osN = Math.min(c.osN, e.osN), osD = Math.max(c.osD, e.osD), pow = e.d - e.zasieg, dalszy = e.q || Math.ceil(kroki(pow * osD));
      if (c.q >= dalszy + ODSTEP || (!c.q && kroki(c.styczna * osN) >= (e.q || kroki(pow * osN)) + ZAPAS)) continue;
      if (!e.q && e.przod - e.srodek >= DOSC) continue;
      const x = c.ux - e.ux, y = c.uy - e.uy, z = c.uz - e.uz;
      if (2 * Math.asin(Math.min(1, Math.sqrt(x * x + y * y + z * z) / 2)) < c.kat + e.kat) c.q = dalszy + ODSTEP;
    }
  }
}

/** Wynik `ulozGlebie` do siatek. */
export function wpiszGlebie(lista, n) {
  for (let i = 0; i < n; i++) for (const s of lista[i].siatki) s.userData.glebiaCiala = lista[i].q * KROK_GLEBI;
}
