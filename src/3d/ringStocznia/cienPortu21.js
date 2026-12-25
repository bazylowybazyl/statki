// CIENIE I ŚWIATŁO POŚREDNIE PORTU: port, bramy, przęsła, kanał, doki, dworce i kadłub ringu rzucają prawdziwy cień Słońca na siebie i na
// okręty (kaskady: `src/3d/slonce/kaskadySlonca.js`), a okręty rzucają go na posadzki (mapa cienia gry z Core3D).
//
//   W materiale:  const { s, okolica } = slonceRingu(rel, n);   Słońce × s, wypełnienie z `posrednieRingu(rel, n, okolica, V, moc)`
//                 zwykle przez `swiatloPortu` (`src/3d/swiatloKanalu.js`), które woła obie
//   Okręt:        const { s, okolica } = cienRinguNaOkret(rel, n);      procesor: cienRinguCpu(x, y, z)
//   Klej strony:  `cienPortu21({ … })` w `src/gra/stocznia/modul.js`, lista rzucających: `rzucajacyPortu(siatki)`
//
// rel — punkt względem oka w osiach sceny (`pozycjaWzglOka()`), n — normalna bryły bez faktury. Same `textureLoad`, więc wolno wołać w gałęzi,
// ale raz na piksel. Materiał nie musi czekać na moduł stoczni: uniformy i tekstura zastępcza istnieją od importu, a przy mocy 0
// (brak ringu, „dawne” w F2, przed wypiekiem) wynik to s = 1 i okolica = 1.
//
// Stałej jasności tu nie ma. W cieniu świecą: planeta w dzień, Słońce odbite od brył obok (pomiar promieniami: .8% Słońca tam, gdzie obok nic
// nie jest oświetlone, 3,4% przy oświetlonym otoczeniu) i lampy, które dokłada materiał. Pierwsze dwa gasną w cieniu planety.
import * as T from 'three/webgpu';
import { Fn, If, attribute, clamp, cos, dot, float, floor, ivec2, max, mix, positionGeometry, renderGroup, sin, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { sredniaWidocznosc } from '../../game/slonce/kaskady.js';
import { cienPortuCpu } from '../../game/ringStocznia/cienPortuCpu.js';
import { kaskadySlonca } from '../slonce/kaskadySlonca.js';
import { swiatloPlanety } from '../slonce/swiatloPlanety.js';
import { ZRODLA } from '../swiatloZrodel.js';

const zm = (w, v = float(0).toVar()) => { v.assign(w); return v; };
const wspolny = (w, n) => uniform(w).setName('ringCien' + n).setGroup(renderGroup), v4 = () => new T.Vector4(0, 0, 0, 0);

/** Kaskady ringu: jedne na grę. */
export const KASKADY_RINGU = kaskadySlonca({ nazwa: 'ringCien' });
/** Nastawy światła pośredniego: udział światła planety, odbicie bez oświetlonego sąsiedztwa i przyrost od niego, barwa odbitego. */
export const POSREDNIE_RINGU = Object.freeze({ planeta: wspolny(.4, 'Planeta'), tlo: wspolny(.008, 'Tlo'), odbite: wspolny(.026, 'Odbite') });
const ODBITE = [1, .9, .78], srednia = wspolny(.57, 'Srednia');
/** 1 — kaskady ringu działają (także wtedy, gdy oko jest za daleko i zostaje sama średnia), 0 — nie ma ich: ring bez cieni. */
export const RING_PORTU = Object.freeze({ jest: wspolny(0, 'RingJest') });

// ── OKRĘTY RZUCAJĄ CIEŃ NA RING ──────────────────────────────────────────────────────────────────────────────────────
export const OKRETOW_CIENIA = 8;
const OKR = { macierz: wspolny(new T.Matrix4(), 'OkretMacierz'), pole: wspolny(v4(), 'OkretPole'), stan: wspolny(v4(), 'OkretStan'), kola: Array.from({ length: OKRETOW_CIENIA }, (_, i) => wspolny(v4(), 'OkretKolo' + i)) };
// Ten sam rodzaj wiązania co prawdziwa mapa cienia (porównanie ≤, własny cel), więc podmiana nie zmienia programu.
// AGENT: głębia bez celu bierze w three r183 liczbę próbek z celu, który akurat się rysuje, i w passie z MSAA shader dostawał teksturę wielopróbkową.
const zastepczaGlebia = new T.DepthTexture(1, 1); zastepczaGlebia.compareFunction = T.LessEqualCompare; zastepczaGlebia.name = 'ringCien / zastępcza głębia';
const zastepczyCel = new T.RenderTarget(1, 1); zastepczyCel.texture.name = 'ringCien / zastępczy cel'; zastepczyCel.depthTexture = zastepczaGlebia;
const tG = texture(zastepczaGlebia, vec2(0));

/** Ile Słońca zostawiają okręty: dziewięć próbek mapy cienia gry, tylko wewnątrz kół okrętów na tej mapie. */
function cienOkretow(rel, n) {
  const s = zm(float(1));
  If(OKR.stan.x.greaterThan(.5), () => {
    const q = zm(OKR.macierz.mul(vec4(rel.add(n.mul(1.5)), 1)).xyz, vec3(0).toVar()), uv = zm(vec2(q.x, q.y.oneMinus()), vec2(0).toVar()), blisko = zm(float(0));
    If(uv.x.greaterThan(OKR.pole.x).and(uv.x.lessThan(OKR.pole.z)).and(uv.y.greaterThan(OKR.pole.y)).and(uv.y.lessThan(OKR.pole.w)).and(q.z.lessThan(1)), () => {
      for (const K of OKR.kola) { const d = uv.sub(K.xy); blisko.assign(max(blisko, step(dot(d, d), K.z))); }
    });
    If(blisko.greaterThan(.5), () => {
      // Środek ciężkości tych wag wypada w `a − .5` numeru teksela, czyli dokładnie w punkcie `uv`.
      const a = zm(uv.mul(OKR.stan.y), vec2(0).toVar()), i = zm(floor(a), vec2(0).toVar()), f = zm(a.sub(i), vec2(0).toVar()), g = zm(f.oneMinus(), vec2(0).toVar());
      // Gładkie wagi: przy zwykłym progu brzeg cienia szedł w schodki teksela.
      const w = [zm(g.mul(g).mul(.5), vec2(0).toVar()), zm(f.mul(g).add(.5), vec2(0).toVar()), zm(f.mul(f).mul(.5), vec2(0).toVar())], z = zm(q.z.sub(OKR.stan.z)), suma = zm(float(0));
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) suma.addAssign(step(z, tG.load(ivec2(clamp(i.add(vec2(x - 1, y - 1)), 0, OKR.stan.y.sub(1)))).x).mul(w[x].x).mul(w[y].y));
      s.assign(suma);
    });
  });
  return s;
}

// ── ODCZYT ───────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Powierzchnia ringu: s — ile Słońca dochodzi zza brył i okrętów, okolica — ile przestrzeni przed nią jest w Słońcu. `bezposrednie: false` — rzecz
 *  z własną mapą cienia (dworzec, tor, Palma Nova): z kaskad bierze samą okolicę, a `s` to cień okrętów. `kiedy` — węzeł bool: w cieniu planety nie ma
 *  czego zasłaniać, więc materiał podaje „Słońce widać” i nocna strona mapy nie czyta. */
export function slonceRingu(rel, n, { bezposrednie = true, kiedy = null } = {}) {
  const s = zm(float(1)), okolica = zm(float(1)), czynne = ZRODLA.nowe.mul(RING_PORTU.jest).greaterThan(.5);
  If(kiedy ? czynne.and(kiedy) : czynne, () => {
    const q = KASKADY_RINGU.widocznosc({ rel, n, bezposrednie }), okrety = cienOkretow(rel, n);
    // Za ostatnim poziomem (±100 km) średnia zmierzona na zwykłych przęsłach: daleki ring ma tę samą jasność co bliski.
    s.assign(bezposrednie ? mix(srednia, q.s, q.waga).mul(okrety) : okrety); okolica.assign(mix(srednia, q.okolica, q.wagaO));
  });
  return { s, okolica };
}
/** Okręt w cieniu brył ringu (cienia okrętów tu nie ma: kadłub ma własną mapę Słońca). Poza zasięgiem kaskad jest w Słońcu. */
export function cienRinguNaOkret(rel, n) {
  const s = zm(float(1)), okolica = zm(float(1));
  If(ZRODLA.nowe.mul(KASKADY_RINGU.U.jest).greaterThan(.5), () => { const q = KASKADY_RINGU.widocznosc({ rel, n, tylem: true }); s.assign(mix(1, q.s, q.waga)); okolica.assign(mix(1, q.okolica, q.wagaO)); });
  return { s, okolica };
}
/** Światło planety i Słońce odbite od brył obok. V — widoczność Słońca zza planet (vec3), moc — natężenie Słońca w materiale. */
export const posrednieRingu = (rel, n, okolica, V, moc) => swiatloPlanety(rel, n).mul(POSREDNIE_RINGU.planeta).mul(mix(.35, 1, okolica))
  .add(V.mul(moc).mul(vec3(...ODBITE)).mul(okolica.mul(POSREDNIE_RINGU.odbite).add(POSREDNIE_RINGU.tlo)));

/** Ile zostaje z dawnych stałych „odbicia nieba” (obwódki szkła i krawędzi): świeci w nich oświetlone otoczenie, więc w cieniu planety i głęboko pod
 *  dachem gasną. Przy „dawne” 1. `lum` — luminancja widoczności Słońca zza planet. */
export const nieboRingu = (lum, okolica) => mix(1, lum.mul(okolica.mul(.9).add(.1)), ZRODLA.nowe);

/** Położenie egzemplarza z atrybutu `osadzenie` (x, y, z, kąt): przęsła, bramy i statki w dokach. Jeden pipeline cienia na wszystkie. */
export const osadzonaPozycja = Fn(() => { const t = attribute('osadzenie', 'vec4'), p = positionGeometry, c = cos(t.w), s = sin(t.w); return vec3(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)), p.z).add(t.xyz); })();

// ── KLEJ ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
let licznikCpu = null;
/** Procesor: 0…1 — ile Słońca widać z punktu sceny zza dachów bram, ścian doków i stropów (przybliżenie brył pudłami, bez alokacji). Bez ringu 1. */
export const cienRinguCpu = (x, y, z) => (licznikCpu && ZRODLA.nowe.value > .5 ? licznikCpu(x, y, z) : 1);

/** Promień największej bryły partii klocków [m]: połowy wymiarów, zwężenie i pochylenie rzutu z atrybutów `iB` i `iD`. Oddana tablica — nieznany. */
function promienBryl(g) {
  const B = g.attributes.iB, D = g.attributes.iD; let r = 0;
  if (!(B?.data.array.length && D)) return Infinity;
  for (let i = 0; i < Math.min(B.count, g.instanceCount); i++) {
    const x = B.getX(i) * Math.max(1, Math.abs(D.getX(i))) + Math.abs(D.getY(i)) / 2, y = B.getY(i), z = B.getZ(i) + x * Math.abs(D.getZ(i));
    r = Math.max(r, x * x + y * y + z * z);
  }
  return Math.sqrt(r);
}
/**
 * Łącznik dachów bramy G. Między halą `Portal` a `Przelot` jest dylatacja 285 m i Słońce kładło przez nią na posadzce wąski pasek i klin,
 * które wyglądały jak błąd rysowania. Bryła tylko rzuca cień (obrazu nie ma), stoi na miejscach siatki `Portal` i idzie po obrysie sklepienia.
 * Po zamknięciu szczeliny w modelu (`r01-portal.py`) jest zbędna.
 */
const SKLEPIENIE = [[0, 1700], [900, 1700], [1700, 1505], [2100, 955], [2140, 880]], DYLATACJA = [10190, 10550];
function lacznikDachow(portal) {
  const g = new T.InstancedBufferGeometry(), luk = [...SKLEPIENIE.slice(1).reverse().map(([x, z]) => [-x, z]), ...SKLEPIENIE], ix = [];
  g.setAttribute('position', new T.Float32BufferAttribute(luk.flatMap(([x, z]) => DYLATACJA.flatMap((y) => [x, y, z])), 3));
  for (let i = 0; i < luk.length - 1; i++) { const a = 2 * i; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  g.setIndex(ix); g.setAttribute('osadzenie', portal.geometry.attributes.osadzenie); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9);
  Object.defineProperty(g, 'instanceCount', { get: () => portal.geometry.instanceCount, set() {} });
  return { name: portal.name + ':łącznik', geometry: g, material: portal.material, matrixWorld: portal.matrixWorld, frustumCulled: false };
}
/**
 * Bryły, które rzucają cień, z siatek sceny ringu (`KlockiStoczni3D.siatki` i siatki modułów: dworzec, tor, miasto rozrywki). Ruch (promy, tablice,
 * suwnica M03) nie rzuca: mapa stoi, więc zostawiałby cień w starym miejscu. Dach hali C i strop tunelu rzucają zawsze, bo przekrój chowa je
 * tylko przed kamerą.
 */
export function rzucajacyPortu(siatki) {
  const lista = [];
  for (const siatka of siatki) {
    const n = siatka.name, g = siatka.geometry;
    if (/^RingStocznia:(bryly|dach)$/.test(n)) lista.push({ siatka, miejsca: 'iA', promien: promienBryl(g) });
    else if (/^RingStocznia:(R01(:kanal|:tunel)?|H02|M03|P04|korpus)$/.test(n)) lista.push({ siatka, pozycja: null });
    // Skorupa jest we wszystkich poziomach: cień dachu tarasu, którego nie zna poziom 2,5 m, znikałby tuż przy oku.
    else if (n === 'RingStocznia:21:Skorupa miasta') lista.push({ siatka, pozycja: null });
    else if (g.attributes.osadzenie && (siatka.userData.adresyTN || siatka.userData.postoj || n.startsWith('dworzec:dno '))) {
      lista.push({ siatka, pozycja: osadzonaPozycja, miejsca: 'osadzenie' });
      if (/:Portal(-LOD)?$/.test(n)) lista.push({ siatka: lacznikDachow(siatka), pozycja: osadzonaPozycja, miejsca: 'osadzenie' });
    }
    // Dworzec rzuca swoją scaloną postacią, także wtedy, gdy obok oka rysują się pełne moduły.
    else if (n.includes('z daleka:')) lista.push({ siatka, zawsze: true });
  }
  return lista;
}

// Oko dalej niż tyle od osi ringu [m]: kaskady gasną i ring zostaje przy średniej (najrzadsza sięga ±123 km).
const ZANIK = [100000, 150000];
const DALEKI_SKOK = 20;                             // [sektory] tyle przeskoku puli przęseł unieważnia też dalekie poziomy

/** Spięcie z ringiem. `uklad` — układ stoczni, `cienGry` — () => { tekstura, swiatlo } | null: mapa cienia Słońca gry (`Core3D.cienSlonca`). */
export function cienPortu21({ uklad, cienGry = () => null }) {
  const K = KASKADY_RINGU, L = { x: 0, y: 0, z: 1 }, wzgl = new T.Matrix4(), kola = new Float64Array(4 * OKRETOW_CIENIA), p = new T.Vector3(), oko = { x: 0, y: 0, z: 0 };
  let ile = 0, jest = false, sektor = null, montaz = null, przesla = null, gotowe = false;
  const c = uklad.srodekRingu, R = uklad.droga?.orbita?.r ?? 0;
  const cpu = cienPortuCpu(uklad, L); licznikCpu = cpu;

  /** Macierz „metry od oka → mapa cienia” składa procesor w double; raz na klatkę, przed passami, więc żaden rysunek nie widzi starej. */
  function okrety() {
    const C = ile > 0 && jest ? cienGry() : null, kam = C?.swiatlo.shadow.camera;
    if (!C || kam.coordinateSystem !== T.WebGPUCoordinateSystem) { OKR.stan.value.x = 0; return; }
    if (tG.value !== C.tekstura) tG.value = C.tekstura;
    const S = C.swiatlo.shadow, M = S.matrix, szer = kam.right - kam.left; S.updateMatrices(C.swiatlo);
    OKR.macierz.value.multiplyMatrices(M, wzgl.makeTranslation(oko.x, oko.y, oko.z));
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (let i = 0; i < OKRETOW_CIENIA; i++) {
      const k = OKR.kola[i].value;
      if (i >= ile) { k.set(0, 0, -1, 0); continue; }
      p.set(kola[4 * i], kola[4 * i + 1], kola[4 * i + 2]).applyMatrix4(M); const r = kola[4 * i + 3] / szer, u = p.x, v = 1 - p.y;
      k.set(u, v, r * r, 0); x0 = Math.min(x0, u - r); x1 = Math.max(x1, u + r); y0 = Math.min(y0, v - r); y1 = Math.max(y1, v + r);
    }
    const bok = S.mapSize.x, brzeg = 2 / bok;
    OKR.pole.value.set(Math.max(brzeg, x0), Math.max(brzeg, y0), Math.min(1 - brzeg, x1), Math.min(1 - brzeg, y1)); OKR.stan.value.set(1, bok, 2.5 / (kam.far - kam.near), 0);
  }
  const krok = {
    name: 'ring 21: cienie portu',
    get czynny() { return K.krok.czynny; }, set czynny(v) { K.krok.czynny = v; },
    update(ctx) {
      // Nowe przęsła w puli niosą dokładniejsze modele przy oku: gęste poziomy liczą się od nowa. Odłączona część zabiera cień wszędzie.
      if (przesla) {
        if (przesla.rewizja !== montaz) { if (montaz !== null) K.uniewaznij(); montaz = przesla.rewizja; }
        if (przesla.sektor !== sektor) {
          // Pula przepisała bufory: daleka mapa w połowie rysunku miałaby część przęseł ze starego układu, a część z nowego.
          if (sektor !== null) { K.harmonogram.przerwijRysunek(); K.uniewaznij(Math.abs(przesla.sektor - sektor) > DALEKI_SKOK ? undefined : 1); }
          sektor = przesla.sektor;
        }
      }
      K.krok.czynny = ZRODLA.nowe.value > .5 && gotowe;
      try { K.krok.update(ctx); } finally { RING_PORTU.jest.value = K.krok.czynny && K.gotowa ? 1 : 0; }
      okrety();
    }
  };
  return {
    kaskady: K, krok,
    /** `stanPrzesel` — { sektor, rewizja } z `przesla21.js`. */
    ustawRzucajace(lista, stanPrzesel) { przesla = stanPrzesel; K.ustawRzucajace(lista); },
    /** Raz na klatkę: oko sceny (double), kierunek widoku, odległość celu kamery, kierunek ku Słońcu, kąt piksela, `wolno`. Bez argumentów: ringu nie widać. */
    ustawOko(o, przod, odleglosc, slonce, piksel, wolno) {
      jest = o !== undefined;
      if (!jest) { K.ustawOko(); return; }
      const dx = o.x - c.x, dy = o.y - c.y, bok = R ? Math.sqrt(dx * dx + dy * dy) - R : 0, d = Math.sqrt(bok * bok + o.z * o.z), t = Math.max(0, Math.min(1, (ZANIK[1] - d) / (ZANIK[1] - ZANIK[0])));
      const l = Math.sqrt(slonce.x * slonce.x + slonce.y * slonce.y + slonce.z * slonce.z);
      L.x = slonce.x / l; L.y = slonce.y / l; L.z = slonce.z / l; oko.x = o.x; oko.y = o.y; oko.z = o.z; const sr = sredniaWidocznosc(L.z); if (srednia.value !== sr) srednia.value = sr;
      if (t > 0) K.ustawOko(o, przod, odleglosc, L, piksel, wolno, t); else K.ustawOko();
    },
    /** Do ośmiu okrętów najbliższych kadru, po cztery liczby: x, y, z sceny i promień [m]. */
    ustawOkretyCienia(dane, n) { ile = Math.min(OKRETOW_CIENIA, n); for (let i = 0; i < 4 * ile; i++) kola[i] = dane[i]; },
    /** Pod kurtyną, po `ustawRzucajace` i `ustawOko`: pipeline'y i cztery poziomy. Dopiero potem materiały czytają mapę. */
    async wypiecz(renderer) {
      gotowe = false; if (przesla) { sektor = przesla.sektor; montaz = przesla.rewizja; }
      await K.przygotuj(renderer);
      const w = await K.zbierz(renderer);
      gotowe = true; return w;
    },
    get gotowe() { return gotowe && K.gotowa; },
    dispose() { gotowe = false; RING_PORTU.jest.value = 0; if (licznikCpu === cpu) licznikCpu = null; ile = 0; OKR.stan.value.x = 0; tG.value = zastepczaGlebia; K.dispose(); }
  };
}
