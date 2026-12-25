// CIENIE I ŚWIATŁO POŚREDNIE PORTU: port, bramy, przęsła, kanał, doki, dworce i kadłub ringu rzucają prawdziwy cień Słońca na siebie i na
// okręty (kaskady: `src/3d/slonce/kaskadySlonca.js`), a okręty rzucają go na posadzki (mapa cienia gry z Core3D).
//
//   W materiale:  const { s, okolica } = slonceRingu(rel, n);   Słońce × s, wypełnienie z `posrednieRingu(rel, n, okolica, V, moc)`
//                 zwykle przez `swiatloPortu` (`src/3d/swiatloKanalu.js`), które woła obie
//   Okręt:        const { s, okolica } = cienRinguNaOkret(rel, n);      procesor: cienRinguCpu(x, y, z)
//   Klej strony:  `cienPortu21({ … })` w `src/gra/stocznia/modul.js`
//
// rel — punkt względem oka w osiach sceny (`pozycjaWzglOka()`), n — normalna bryły bez faktury. Same `textureLoad`, więc wolno wołać w gałęzi,
// ale raz na piksel. Materiał nie musi czekać na moduł stoczni: uniformy i tekstura zastępcza istnieją od importu, a przy mocy 0
// (brak ringu, „dawne” w F2, przed wypiekiem) wynik to s = 1 i okolica = 1.
//
// Stałej jasności tu nie ma. W cieniu świecą: planeta w dzień, Słońce odbite od brył obok (pomiar promieniami: .8% Słońca tam, gdzie obok nic
// nie jest oświetlone, 3,4% przy oświetlonym otoczeniu) i lampy, które dokłada materiał. Pierwsze dwa gasną w cieniu planety.
import * as T from 'three/webgpu';
import { Fn, If, attribute, clamp, cos, dot, float, floor, ivec2, max, min, mix, positionGeometry, renderGroup, sin, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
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

// ── OKRĘTY RZUCAJĄ CIEŃ NA RING ──────────────────────────────────────────────────────────────────────────────────────
export const OKRETOW_CIENIA = 8;
const OKR = { macierz: wspolny(new T.Matrix4(), 'OkretMacierz'), pole: wspolny(v4(), 'OkretPole'), stan: wspolny(v4(), 'OkretStan'), kola: Array.from({ length: OKRETOW_CIENIA }, (_, i) => wspolny(v4(), 'OkretKolo' + i)) };
// Ten sam rodzaj wiązania co prawdziwa mapa cienia (porównanie ≤), więc podmiana nie zmienia programu.
const zastepczaGlebia = new T.DepthTexture(1, 1); zastepczaGlebia.compareFunction = T.LessEqualCompare; zastepczaGlebia.name = 'ringCien / zastępcza głębia';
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
      const a = zm(uv.mul(OKR.stan.y).sub(.5), vec2(0).toVar()), i = zm(floor(a), vec2(0).toVar()), f = zm(a.sub(i), vec2(0).toVar()), g = zm(f.oneMinus(), vec2(0).toVar());
      // Gładkie wagi: przy zwykłym progu brzeg cienia szedł w schodki teksela.
      const w = [zm(g.mul(g).mul(.5), vec2(0).toVar()), zm(f.mul(g).add(.5), vec2(0).toVar()), zm(f.mul(f).mul(.5), vec2(0).toVar())], z = zm(q.z.sub(OKR.stan.z)), suma = zm(float(0));
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) suma.addAssign(step(z, tG.load(ivec2(clamp(i.add(vec2(x - 1, y - 1)), 0, OKR.stan.y.sub(1)))).x).mul(w[x].x).mul(w[y].y));
      s.assign(suma);
    });
  });
  return s;
}

// ── ODCZYT ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const czynne = () => ZRODLA.nowe.mul(KASKADY_RINGU.U.jest).greaterThan(.5);
/** Powierzchnia ringu: s — ile Słońca dochodzi zza brył i okrętów, okolica — ile przestrzeni przed nią jest w Słońcu. `bezposrednie: false` — rzecz
 *  z własną mapą cienia (dworzec, tor, Palma Nova): z kaskad bierze samą okolicę, a `s` to cień okrętów. */
export function slonceRingu(rel, n, { bezposrednie = true } = {}) {
  const s = zm(float(1)), okolica = zm(float(1));
  If(czynne(), () => {
    const q = KASKADY_RINGU.widocznosc({ rel, n, bezposrednie }), okrety = cienOkretow(rel, n);
    // Za ostatnim poziomem (±100 km) średnia zmierzona na zwykłych przęsłach: daleki ring ma tę samą jasność co bliski.
    s.assign(bezposrednie ? mix(srednia, q.s, q.waga).mul(okrety) : okrety); okolica.assign(mix(srednia, q.okolica, q.wagaO));
  });
  return { s, okolica };
}
/** Okręt w cieniu brył ringu (cienia okrętów tu nie ma: kadłub ma własną mapę Słońca). Poza zasięgiem kaskad jest w Słońcu. */
export function cienRinguNaOkret(rel, n) {
  const s = zm(float(1)), okolica = zm(float(1));
  If(czynne(), () => { const q = KASKADY_RINGU.widocznosc({ rel, n, tylem: true }); s.assign(mix(1, q.s, q.waga)); okolica.assign(mix(1, q.okolica, q.wagaO)); });
  return { s, okolica };
}
/** Światło planety i Słońce odbite od brył obok. V — widoczność Słońca zza planet (vec3), moc — natężenie Słońca w materiale. */
export const posrednieRingu = (rel, n, okolica, V, moc) => swiatloPlanety(rel, n).mul(POSREDNIE_RINGU.planeta).mul(mix(.35, 1, okolica))
  .add(V.mul(moc).mul(vec3(...ODBITE)).mul(okolica.mul(POSREDNIE_RINGU.odbite).add(POSREDNIE_RINGU.tlo)));

/** Położenie egzemplarza z atrybutu `osadzenie` (x, y, z, kąt): przęsła, bramy i statki w dokach. Jeden pipeline cienia na wszystkie. */
export const osadzonaPozycja = Fn(() => { const t = attribute('osadzenie', 'vec4'), p = positionGeometry, c = cos(t.w), s = sin(t.w); return vec3(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)), p.z).add(t.xyz); })();

// ── KLEJ ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
let licznikCpu = null;
/** Procesor: 0…1 — ile Słońca widać z punktu sceny zza dachów bram, ścian doków i stropów (przybliżenie brył pudłami, bez alokacji). Bez ringu 1. */
export const cienRinguCpu = (x, y, z) => (licznikCpu && ZRODLA.nowe.value > .5 ? licznikCpu(x, y, z) : 1);

/**
 * Spięcie z ringiem. `uklad` — układ stoczni, `cienGry` — () => { tekstura, swiatlo } | null (mapa cienia Słońca gry), `siatki` — rzucający w postaci
 * dla `ustawRzucajace`, `rewizja` — () => liczba, która zmienia się z przęsłami w puli i z montażem.
 */
export function cienPortu21({ uklad, cienGry = () => null }) {
  const K = KASKADY_RINGU, L = { x: 0, y: 0, z: 1 }, wzgl = new T.Matrix4(), kola = new Float64Array(4 * OKRETOW_CIENIA), p = new T.Vector3(), oko = { x: 0, y: 0, z: 0 };
  let ile = 0, jest = false, sektor = null, montaz = null, przesla = null;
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
        if (przesla.sektor !== sektor) { if (sektor !== null) K.uniewaznij(1); sektor = przesla.sektor; }
      }
      K.krok.czynny = ZRODLA.nowe.value > .5 && gotowe;
      K.krok.update(ctx); okrety();
    }
  };
  let gotowe = false;
  return {
    kaskady: K, krok,
    /** `stanPrzesel` — { sektor, rewizja } z `przesla21.js`. */
    ustawRzucajace(lista, stanPrzesel) { przesla = stanPrzesel; K.ustawRzucajace(lista); },
    /** Raz na klatkę: oko sceny (double), kierunek widoku, odległość celu kamery, kierunek ku Słońcu, kąt piksela, `wolno`. Bez argumentów: ringu nie widać. */
    ustawOko(o, przod, odleglosc, slonce, piksel, wolno) {
      jest = o !== undefined;
      if (!jest) { K.ustawOko(); return; }
      const l = Math.sqrt(slonce.x * slonce.x + slonce.y * slonce.y + slonce.z * slonce.z);
      L.x = slonce.x / l; L.y = slonce.y / l; L.z = slonce.z / l; oko.x = o.x; oko.y = o.y; oko.z = o.z; srednia.value = sredniaWidocznosc(L.z);
      K.ustawOko(o, przod, odleglosc, L, piksel, wolno);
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
    dispose() { gotowe = false; if (licznikCpu === cpu) licznikCpu = null; ile = 0; OKR.stan.value.x = 0; tG.value = zastepczaGlebia; K.dispose(); }
  };
}
void min;
