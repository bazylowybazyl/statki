// ŚWIATŁO ODBITE NA KARCIE według przepisu idTech 8 (`siatka.js` — co z czego). Jeden obieg klatki:
//   wpisz / swiec          miasto z kilkudziesięciu widoków trafia do wokseli (tylko po zmianie miejsca, pory albo miasta), a woksele liczą, ile oddają światła
//   wybierz, rozkaz        które sondy kaskady policzyć: te przy powierzchniach w każdym obiegu, wiszące w powietrzu co ósmy
//   promienieSond … stanSond   jedna kaskada sond na klatkę, 64 promienie na sondę
//   prowadnica             położenie i normalna co drugiego piksela: z głębi gotowego obrazu (`prowadnicaObrazu`) albo z osobnego rysunku sceny
//   zbierz                 jeden promień na piksel: ekran → woksele → sondy
//   czasowo, wygladz ×4, pakuj   łączenie klatek i odszumianie; wynik czyta materiał miasta (`model.js`)
// Wszystkie kolory to radiancja (E / π), więc światło z tego modułu mnoży się wprost przez barwę powierzchni.
import * as THREE from 'three/webgpu';
import {
  Break, Fn, If, Loop, Return, abs, atomicAdd, atomicLoad, atomicStore, clamp, cos, cross, dot, exp, exp2, float, floatBitsToUint, floor, fract, instanceIndex, int, ivec2, length, log2, max, min, mix, normalize,
  packHalf2x16, packUnorm2x16, pow, screenCoordinate, screenUV, select, sin, smoothstep, sqrt, step, storage, textureLoad, uint, uintBitsToFloat, uniform, uniformArray,
  unpackHalf2x16, unpackUnorm2x16, uvec2, uvec4, vec2, vec3, vec4
} from 'three/tsl';
import { NC, NS, NV, OC, OV, POZIOMOW, POZIOM_KASKADY, SONDY, WOKSELE } from './siatka.js';

const { WYS } = WOKSELE, { KASKAD, PROMIENI, OKO } = SONDY, B16 = SONDY.BOK;
export const MAPA = 2048;                    // bok widoku, z którego miasto trafia do siatki
const GRUPA = 64;

// Zmienna o stałym typie zamiast `.toVar()` wyrażenia: długie grafy budują się wtedy szybko (reguła `webgpu-tsl`, pułapka 40).
const zm = (w, v = float(0).toVar()) => { v.assign(w); return v; };
const v2 = () => vec2(0).toVar(), v3 = () => vec3(0).toVar(), v4 = () => vec4(0).toVar(), u1 = () => uint(0).toVar();
const znak = (v) => step(0, v).mul(2).sub(1);
const lum = (c) => dot(c, vec3(0.2126, 0.7152, 0.0722));

/** Barwa HDR w 32 bitach (9 bitów na składową, wspólny wykładnik). */
function doE5(c) {
  const k = zm(clamp(c, 0, 60000), v3()), m = zm(max(max(k.x, k.y), max(k.z, 1e-7))), e = zm(clamp(floor(log2(m)).add(16), 0, 31)), s = zm(exp2(float(24).sub(e)));
  If(floor(m.mul(s).add(0.5)).greaterThan(511.5), () => { e.addAssign(1); s.mulAssign(0.5); });
  const q = zm(min(floor(k.mul(s).add(0.5)), 511), v3());
  return uint(q.x).bitOr(uint(q.y).shiftLeft(uint(9))).bitOr(uint(q.z).shiftLeft(uint(18))).bitOr(uint(e).shiftLeft(uint(27)));
}
const zE5 = (u) => vec3(float(u.bitAnd(uint(511))), float(u.shiftRight(uint(9)).bitAnd(uint(511))), float(u.shiftRight(uint(18)).bitAnd(uint(511)))).mul(exp2(float(u.shiftRight(uint(27))).sub(24)));
/** Kierunek na kwadracie −1…1 (ośmiościan) i z powrotem. */
function doOkta(n) {
  const p = zm(n.div(max(abs(n.x).add(abs(n.y)).add(abs(n.z)), 1e-6)), v3()), q = zm(p.xy, v2());
  If(p.z.lessThan(0), () => { q.assign(vec2(1).sub(abs(p.yx)).mul(znak(p.xy))); });
  return q;
}
function zOkta(e) {
  const v = zm(vec3(e.x, e.y, float(1).sub(abs(e.x)).sub(abs(e.y))), v3()), q = zm(v.xy, v2());
  If(v.z.lessThan(0), () => { q.assign(vec2(1).sub(abs(v.yx)).mul(znak(v.xy))); });
  return normalize(vec3(q, v.z));
}
const normDoU = (n) => packUnorm2x16(doOkta(n).mul(0.5).add(0.5));
const uDoNorm = (u) => zOkta(unpackUnorm2x16(u).mul(2).sub(1));
const bezZera = (v) => v.add(step(abs(v), vec3(1e-5)).mul(2e-5));
const polowki = (v) => uvec2(packHalf2x16(v.xy), packHalf2x16(v.zw));
const zPolowek = (u) => vec4(unpackHalf2x16(u.x), unpackHalf2x16(u.y));

/**
 * @param {{ maksPikseli: number, gotowe?: boolean }} o `maksPikseli` — ile ma najwyżej połówkowy obraz (bufory mają stały rozmiar);
 *   `gotowe` — materiały sceny same liczą światło (ring): rysunek pomocniczy daje gotową barwę zamiast barwy powierzchni i jej światła,
 *   a normalna wychodzi z głębi. Woksel oddaje wtedy to, co widać, więc Słońca drugi raz nie liczy.
 */
export function utworzSwiatlo({ maksPikseli, gotowe = false }) {
  const NP = Math.ceil(maksPikseli / 64) * 64, atrybuty = [];
  const bufor = (n, typ, nazwa) => {
    const ile = { uint: 1, uvec2: 2, uvec4: 4 }[typ], a = new THREE.StorageBufferAttribute(new Uint32Array(n * ile), ile);
    atrybuty.push(a);
    return storage(a, typ, n).setName(nazwa);
  };
  // „Zestaw”: materiały czytają gotową siatkę, a nowa powstaje obok i zastępuje ją w jednej klatce.
  const B = {
    rad: bufor(2 * NV, 'uint', 'goRad'), mat: bufor(2 * NV, 'uint', 'goMat'), wlasne: bufor(2 * NV, 'uint', 'goWlasne'), cegly: bufor(2 * NC, 'uint', 'goCegly'),
    suma: bufor(NV, 'uint', 'goSuma').toAtomic(),      // własne światło woksela w budowie: suma jasności (20 bitów) i liczba pikseli (12 bitów)
    sondyE: bufor(KASKAD * NS * OKO * OKO, 'uint', 'goSondyE'), sondyD: bufor(KASKAD * NS * OKO * OKO, 'uint', 'goSondyD'), sondyS: bufor(KASKAD * NS, 'uvec2', 'goSondyS'),
    promienie: bufor(NS * PROMIENI, 'uvec2', 'goPromienie'),
    // numery sond do policzenia w tej klatce, na końcu ich liczba; `ileSond` zbiera ją w trakcie wybierania
    listaSond: bufor(NS + 1, 'uint', 'goListaSond'), ileSond: bufor(1, 'uint', 'goIleSond').toAtomic(),
    prow: bufor(2 * NP, 'uvec4', 'goProw'), surowe: bufor(NP, 'uvec2', 'goSurowe'), historia: bufor(2 * NP, 'uvec2', 'goHistoria'), gladkie: bufor(2 * NP, 'uvec2', 'goGladkie'),
    wynik: bufor(NP, 'uvec4', 'goWynik')
  };
  // rozkazy pośrednie: jedna grupa 64 wątków na sondę (promienie i zbiór) oraz 64 sondy na grupę (stan)
  const rozkazy = [0, 1].map(() => new THREE.IndirectStorageBufferAttribute(new Uint32Array([0, 1, 1, 0]), 1)), bufRozkazu = rozkazy.map((a, i) => storage(a, 'uint', 4).setName('goRozkaz' + i));
  const u = (v, t) => uniform(v, t), wektory = (n, nazwa) => uniformArray(Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName(nazwa);
  const U = {
    // przełączniki obrazu
    moc: u(1), podzial: u(0), wymus: u(0), jasnosc: u(1), odbicia: u(1), lampy: u(1),
    // prawdziwa noc: `ksiezyc` 0 gasi stałą nocną jasność wpisaną w materiały, `liscie` 1 daje drzewom światło z tego modułu
    ksiezyc: u(1), liscie: u(0),
    // cytadela: x, y, promień i ile razy mocniej świeci na okolicę, niż wygląda na ekranie (6 wybrał użytkownik)
    cytadela: u(new THREE.Vector4(0, 0, 150, 6)),
    // siatka i sondy; `przod`, `tyl` i `zestaw` mają bit na poziom: który z dwóch zestawów tego poziomu
    wybor: u(0), przod: u(0, 'uint'), tyl: u(2 ** POZIOMOW - 1, 'uint'), poz: wektory(2 * POZIOMOW, 'goPoz'), rog: wektory(KASKAD, 'goRog'), kaskada: u(0, 'uint'), obrot: u(new THREE.Matrix4()), swiezosc: u(0), epoka: u(0, 'uint'), przesun: u(0, 'uint'),
    // wpisywanie widoku i oświetlanie wokseli
    odV: u(0, 'uint'), doV: u(NV, 'uint'), odC: u(0, 'uint'), doC: u(NC, 'uint'),      // zakres kostek i cegieł układanego poziomu
    poziom: u(0, 'uint'), odVP: u(new THREE.Matrix4()), czescOd: u(0, 'uint'), czescCo: u(8, 'uint'), zestaw: u(0, 'uint'),
    // światła sceny (radiancja powierzchni o barwie 1)
    doSlonca: u(new THREE.Vector3(0, 0, 1)), slonce: u(new THREE.Vector3()), zenit: u(new THREE.Vector3()), spod: u(new THREE.Vector3()), luna: u(new THREE.Vector3()), dalekie: u(new THREE.Vector3(1, 0, 0)),
    // obraz
    szer: u(1, 'uint'), wys: u(1, 'uint'), pelne: u(new THREE.Vector2(2, 2)), strona: u(0, 'uint'), VP: u(new THREE.Matrix4()), dawneVP: u(new THREE.Matrix4()), odVPkadru: u(new THREE.Matrix4()),
    wGlab: u(new THREE.Vector4(0, 0, 1, 0)),
    // 1: światło policzone na obrazie poprzedniej klatki, więc miejsca, których na nim nie było, biorą je z sond
    zapas: u(0),
    // obraz, z którego promień bierze barwę widocznych miejsc: rozmiar, rzut i strona bufora z jego głębią; `zrodla` — ile razy mocniej świecą neony, niż wyglądają
    obraz: u(new THREE.Vector2(2, 2)), VPobrazu: u(new THREE.Matrix4()), stronaObrazu: u(1, 'uint'), stronaWyniku: u(0, 'uint'), zrodla: u(1), nr: u(0, 'uint'), naPiksel: u(1), ekranem: u(1), zasieg: u(1500), klatek: u(40), reset: u(0), krok: u(1, 'int'), zKtorego: u(0, 'uint'), rozmycie: u(1)
  };

  // ------------------------------------------------------------------------------------------------ adresy i niebo
  const poPoziomie = (lv, L) => select(lv.equal(uint(0)), L[0], select(lv.equal(uint(1)), L[1], L[2])), wysPoziomu = (lv) => poPoziomie(lv, WYS.map((w) => float(w)));
  /** Zestaw poziomu (0 albo 1) z maski `zest`, w której każdy poziom ma swój bit. */
  const bit = (zest, lv) => zest.shiftRight(lv).bitAnd(uint(1));
  const pozPoziomu = (zest, lv) => U.poz.element(int(bit(zest, lv).mul(uint(POZIOMOW)).add(lv)));
  const adres = (zest, lv, c) => uint(c.x).add(uint(c.y).mul(256)).add(uint(c.z).mul(65536)).add(poPoziomie(lv, OV.map((o) => uint(o)))).add(bit(zest, lv).mul(uint(NV)));
  const adresCegly = (zest, lv, c) => uint(c.x).shiftRight(uint(3)).add(uint(c.y).shiftRight(uint(3)).mul(32)).add(uint(c.z).shiftRight(uint(3)).mul(1024)).add(poPoziomie(lv, OC.map((o) => uint(o)))).add(bit(zest, lv).mul(uint(NC)));
  const wPoziomie = (q, wys) => min(min(q.x, q.y), q.z).greaterThanEqual(0).and(max(max(q.x.sub(256), q.y.sub(256)), q.z.sub(wys)).lessThan(0));
  /** Radiancja nieba: ten sam wzór co mapa otoczenia sceny (`dema/statki-3d/obraz/scena.js`), więc otwarty plac ma jasność sprzed zmiany. */
  const niebo = (d) => {
    const s = zm(max(dot(d, U.dalekie), 0)), s2 = zm(s.mul(s)), s8 = zm(s2.mul(s2).mul(s2).mul(s2));
    return mix(U.spod, U.zenit, smoothstep(0.55, 0.95, d.z.mul(0.5).add(0.5))).add(U.luna.mul(s2.mul(0.05).add(s8.mul(0.25)).add(s8.mul(s8).mul(s8).mul(s8).mul(0.8))));
  };

  // ------------------------------------------------------------------------------------------------ marsz promienia
  /**
   * Pierwszy zajęty woksel od `o` w kierunku `d` (bez zer) do `dal` metrów w zestawie `zest`. Zwraca { t, traf (kod barwy, 0 — nic), gdzie }.
   * Woksel, w którym promień zaczyna, liczy się dopiero po wyjściu z niego: punkt startu leży tuż przy ścianie.
   */
  function marsz(o, d, dal, limit, zest, nazwa, { zZewnatrz = false } = {}) {
    const t = float(0).toVar(), traf = u1(), gdzie = u1(), wolne = int(0).toVar();
    const [P0, P1, P2] = [0, 1, 2].map((k) => zm(pozPoziomu(zest, uint(k)), v4())), odwr = zm(vec3(1).div(d), v3()), wPrzod = zm(step(vec3(0), d), v3());
    if (zZewnatrz) {
      const a = zm(P2.xyz.sub(o).mul(odwr), v3()), b = zm(P2.xyz.add(vec3(256, 256, WYS[2]).mul(P2.w)).sub(o).mul(odwr), v3()), wej = min(a, b);
      t.assign(max(max(max(wej.x, wej.y), wej.z).add(0.01), 0));
    }
    Loop({ start: int(0), end: int(limit), type: 'int', condition: '<', name: nazwa }, () => {
      If(t.greaterThanEqual(dal), () => { Break(); });
      const p = zm(o.add(d.mul(t)), v3()), q = zm(p.sub(P0.xyz).div(P0.w), v3()), lv = u1(), PP = zm(P0, v4());
      If(wPoziomie(q, WYS[0]).not(), () => {
        lv.assign(uint(1)); PP.assign(P1); q.assign(p.sub(P1.xyz).div(P1.w));
        If(wPoziomie(q, WYS[1]).not(), () => { lv.assign(uint(2)); PP.assign(P2); q.assign(p.sub(P2.xyz).div(P2.w)); });
      });
      If(lv.equal(uint(2)).and(wPoziomie(q, WYS[2]).not()), () => { Break(); });
      const c = zm(floor(q), v3()), rozm = float(8).toVar(), kod = u1();
      If(B.cegly.element(adresCegly(zest, lv, c)).notEqual(uint(0)), () => {
        rozm.assign(1);
        const i = zm(adres(zest, lv, c), u1());
        kod.assign(B.rad.element(i));
        If(kod.notEqual(uint(0)).and(wolne.equal(int(1)).or(t.greaterThan(PP.w.mul(1.5)))), () => { traf.assign(kod); gdzie.assign(i); Break(); });
      });
      If(kod.equal(uint(0)), () => { wolne.assign(1); });
      const kr = zm(floor(c.div(rozm)).add(wPrzod).mul(rozm).mul(PP.w).add(PP.xyz).sub(o).mul(odwr), v3());
      t.assign(max(min(min(kr.x, kr.y), kr.z), t).add(PP.w.mul(0.004)));
    });
    return { t, traf, gdzie };
  }

  // ------------------------------------------------------------------------------------------------ sondy: odczyt
  // Kaskada leży w buforze według BOKU KOMÓRKI, nie numeru: po zmianie kostek z 0,5 m na 1 m kaskada k staje się dawną k + 1 z całym swoim światłem.
  // Od nowa liczy się tylko jedna, najdrobniejsza albo najgrubsza. Miejsce powtarza się co KASKAD skal, dlatego klucz pamięta, który to raz.
  const miejsceKaskady = (k) => k.add(U.przesun).mod(uint(KASKAD)), drugiRaz = (k) => select(k.add(U.przesun).greaterThanEqual(uint(KASKAD)), uint(1), uint(0));
  const nrSondy = (k, i) => { const s = zm(i.sub(floor(i.div(B16)).mul(B16)), v3()); return uint(s.x).add(uint(s.y).mul(B16)).add(uint(s.z).mul(B16 * B16)).add(miejsceKaskady(k).mul(NS)); };
  /** `epoka` unieważnia wszystkie sondy naraz: te same numery znaczą wtedy inne miejsca. */
  const kluczSondy = (i, k) => uint(i.x.add(512)).bitAnd(uint(1023)).bitOr(uint(i.y.add(512)).bitAnd(uint(1023)).shiftLeft(uint(10))).bitOr(uint(i.z.add(512)).bitAnd(uint(1023)).shiftLeft(uint(20))).bitOr(uint(1 << 30)).bitOr(U.epoka.bitXor(drugiRaz(k)).shiftLeft(uint(31)));
  /** Światło z sond na powierzchni o normalnej `n` w punkcie `p`: { barwa, waga }. Waga 0 — poza kaskadami. */
  function zSond(p, n, nazwa) {
    const suma = v4(), mam = int(0).toVar(), eo = zm(doOkta(n).mul(0.5).add(0.5).mul(OKO).sub(0.5), v2()), e0 = zm(floor(eo), v2()), ef = zm(eo.sub(e0), v2());
    Loop({ start: uint(0), end: uint(KASKAD), type: 'uint', condition: '<', name: nazwa + 'K' }, ({ [nazwa + 'K']: k }) => {
      const R = zm(U.rog.element(int(k)), v4()), pp = zm(p.add(n.mul(R.w.mul(0.3))), v3()), q = zm(pp.div(R.w).sub(0.5), v3()), i0 = zm(floor(q), v3()), f = zm(q.sub(i0), v3()), wzgl = zm(i0.sub(R.xyz), v3());
      If(min(min(wzgl.x, wzgl.y), wzgl.z).greaterThanEqual(0).and(max(max(wzgl.x, wzgl.y), wzgl.z).lessThan(B16 - 1)), () => {
        Loop({ start: uint(0), end: uint(8), type: 'uint', condition: '<', name: nazwa + 'R' }, ({ [nazwa + 'R']: r }) => {
          const g = zm(vec3(float(r.bitAnd(uint(1))), float(r.shiftRight(uint(1)).bitAnd(uint(1))), float(r.shiftRight(uint(2)))), v3()), i = zm(i0.add(g), v3()), nr = zm(nrSondy(k, i), u1()), st = zm(B.sondyS.element(nr), uvec2(0).toVar());
          If(st.x.equal(kluczSondy(i, k)).and(st.y.shiftRight(uint(16)).equal(uint(1))), () => {
            const tw = zm(mix(vec3(1).sub(f), f, g), v3()), w = zm(max(tw.x.mul(tw.y).mul(tw.z), 1e-4)), doP = zm(pp.sub(i.add(0.5).mul(R.w)), v3()), od = zm(max(length(doP), 1e-3)), kd = zm(doP.div(od), v3());
            const pn = zm(dot(kd, n).negate().mul(0.5).add(0.5)); w.mulAssign(pn.mul(pn).add(0.15));
            // sonda za ścianą nie świeci: jej średnia odległość w tę stronę jest krótsza niż do punktu
            const dt = zm(min(floor(doOkta(kd).mul(0.5).add(0.5).mul(OKO)), OKO - 1), v2()), md = zm(unpackHalf2x16(B.sondyD.element(nr.mul(OKO * OKO).add(uint(dt.x)).add(uint(dt.y).mul(OKO)))), v2());
            If(od.greaterThan(md.x), () => { const war = zm(max(md.y.sub(md.x.mul(md.x)), R.w.mul(R.w).mul(0.004))), dd = od.sub(md.x), c = zm(war.div(war.add(dd.mul(dd)))); w.mulAssign(max(c.mul(c).mul(c), 0.01)); });
            const b = v3();
            for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
              const tx = zm(e0.add(vec2(ax, ay)), v2());      // brzeg ośmiościanu zawija się na drugą stronę
              If(tx.x.lessThan(0).or(tx.x.greaterThan(OKO - 1)), () => { tx.assign(vec2(select(tx.x.lessThan(0), float(0), float(OKO - 1)), float(OKO - 1).sub(tx.y))); });
              If(tx.y.lessThan(0).or(tx.y.greaterThan(OKO - 1)), () => { tx.assign(vec2(float(OKO - 1).sub(tx.x), select(tx.y.lessThan(0), float(0), float(OKO - 1)))); });
              tx.assign(clamp(tx, 0, OKO - 1));
              const wt = (ax ? ef.x : ef.x.oneMinus()).mul(ay ? ef.y : ef.y.oneMinus());
              b.addAssign(zE5(B.sondyE.element(nr.mul(OKO * OKO).add(uint(tx.x)).add(uint(tx.y).mul(OKO)))).mul(wt));
            }
            suma.addAssign(vec4(b, 1).mul(w));
          });
        });
        If(suma.w.greaterThan(1e-5), () => { mam.assign(1); });
      });
      If(mam.equal(int(1)), () => { Break(); });
    });
    return { barwa: zm(suma.xyz.div(max(suma.w, 1e-5)), v3()), waga: zm(step(1e-5, suma.w)) };
  }

  // ------------------------------------------------------------------------------------------------ rysunki pomocnicze
  /** Trzy cele w jednym rysunku sceny: normalna, barwa powierzchni i własne światło (nazwy zgadzają się z `mrt` w `podlacz`). */
  const cel = (w, h, nazwa) => {
    if (gotowe) {
      const rt = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true });
      rt.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); rt.depthTexture.name = nazwa + ' — głębia'; rt.texture.name = nazwa;
      return rt;
    }
    const rt = new THREE.RenderTarget(w, h, { count: 3, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true });
    ['normalna', 'barwa', 'wlasne'].forEach((n, i) => { rt.textures[i].name = n; });
    rt.textures[1].type = THREE.UnsignedByteType;
    rt.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); rt.depthTexture.name = nazwa + ' — głębia';
    return rt;
  };
  const rtKadr = cel(16, 16, 'światło odbite: kadr'), rtWidok = cel(MAPA, MAPA, 'światło odbite: widok miasta');
  const odczytCelu = (rt) => gotowe ? { wlasne: textureLoad(rt.texture, ivec2(0)), glebia: textureLoad(rt.depthTexture, ivec2(0)) } : ({ normalna: textureLoad(rt.textures[0], ivec2(0)), barwa: textureLoad(rt.textures[1], ivec2(0)), wlasne: textureLoad(rt.textures[2], ivec2(0)), glebia: textureLoad(rt.depthTexture, ivec2(0)) });
  const tKadr = odczytCelu(rtKadr), tWidok = odczytCelu(rtWidok);
  const zGlebi = (M, x, y, w, h, g) => { const p = zm(M.mul(vec4(x.add(0.5).div(w).mul(2).sub(1), float(1).sub(y.add(0.5).div(h).mul(2)), g, 1)), v4()); return p.xyz.div(p.w); };
  /**
   * Normalna z głębi, zwrócona ku kamerze. Na płaszczyźnie głębia rośnie wzdłuż obrazu równo, więc w każdej osi wygrywa strona, której dwa
   * piksele przedłużone do środka trafiają w jego głębię. „Bliższy sąsiad” mylił się u podnóża ścian: tam bliżej bywa ziemia.
   */
  function normZGlebi(tex, M, x, y, w, h, P, g, [px, py] = [0, 0]) {
    const glebia = (dx, dy) => { const X = zm(x.add(dx)), Y = zm(y.add(dy)), gg = float(1).toVar(); If(min(X, Y).greaterThanEqual(0).and(X.lessThan(w)).and(Y.lessThan(h)), () => { gg.assign(float(tex.load(ivec2(int(X), int(Y))))); }); return gg; };
    const os = (a, b) => {
      const strony = [1, -1].map((s) => { const g1 = glebia(a * s, b * s), g2 = glebia(2 * a * s, 2 * b * s), blad = zm(select(g1.lessThan(1).and(g1.greaterThan(0)), abs(g1.mul(2).sub(g2).sub(g)), float(1e9))); return { s, g1, blad }; });
      const d = v3(), [p, m] = strony;
      If(min(p.blad, m.blad).lessThan(1e8), () => { const plus = zm(step(p.blad, m.blad)), k = plus.mul(2).sub(1), gg = mix(m.g1, p.g1, plus); d.assign(zGlebi(M, x.add(k.mul(a)).add(px), y.add(k.mul(b)).add(py), w, h, gg).sub(P).mul(k)); });
      return d;
    };
    const dx = os(1, 0), dy = os(0, 1);
    const ku = zm(normalize(zGlebi(M, x.add(px), y.add(py), w, h, g.mul(0.5)).sub(P)), v3()), c = zm(cross(dx, dy), v3()), l = zm(length(c)), n = zm(ku, v3());
    If(l.greaterThan(1e-12), () => { n.assign(c.div(l)); n.mulAssign(step(0, dot(n, ku)).mul(2).sub(1)); });
    return n;
  }

  /** Obraz jako światło: to, co świeci samo (jaśniejsze niż oświetlona biel), ma własną moc. */
  const zObrazu = (c) => { const k = zm(clamp(c.xyz, 0, 60), v3()); return zm(k.mul(mix(float(1), U.lampy.mul(U.zrodla), smoothstep(0.75, 1.1, lum(k)))), v3()); };

  // ------------------------------------------------------------------------------------------------ woksele
  const poziomKostki = (nr) => select(nr.lessThan(uint(OV[1])), uint(0), select(nr.lessThan(uint(OV[2])), uint(1), uint(2)));
  const poziomCegly = (nr) => select(nr.lessThan(uint(OC[1])), uint(0), select(nr.lessThan(uint(OC[2])), uint(1), uint(2)));
  const czysc = Fn(() => {
    const nr = zm(instanceIndex.add(U.odV), u1()), nc = zm(instanceIndex.add(U.odC), u1());
    If(nr.lessThan(U.doV), () => { const i = zm(nr.add(bit(U.tyl, poziomKostki(nr)).mul(uint(NV))), u1()); B.rad.element(i).assign(uint(0)); B.wlasne.element(i).assign(uint(0)); atomicStore(B.suma.element(nr), uint(0)); });
    If(nc.lessThan(U.doC), () => { B.cegly.element(nc.add(bit(U.tyl, poziomCegly(nc)).mul(uint(NC)))).assign(uint(0)); });
  });
  const wpisz = Fn(() => {
    const x = zm(instanceIndex.mod(uint(MAPA)), u1()), y = zm(instanceIndex.div(uint(MAPA)), u1()), ij = ivec2(int(x), int(y));
    const g = zm(float(tWidok.glebia.load(ij)));
    If(g.greaterThanEqual(1).or(g.lessThanEqual(0)), () => { Return(); });
    const wid = zm(zGlebi(U.odVP, float(x), float(y), MAPA, MAPA, g), v3()), PP = zm(pozPoziomu(U.tyl, U.poziom), v4());
    const n = gotowe ? normZGlebi(tWidok.glebia, U.odVP, float(x), float(y), float(MAPA), float(MAPA), wid, g) : zm(normalize(tWidok.normalna.load(ij).xyz.add(vec3(0, 0, 1e-5))), v3());
    const p = zm(wid.sub(n.mul(PP.w.mul(0.3))), v3()), q = zm(floor(p.sub(PP.xyz).div(PP.w)), v3());
    If(wPoziomie(q, wysPoziomu(U.poziom)), () => {
      const i = zm(adres(U.tyl, U.poziom, q), u1()), b = zm(gotowe ? vec3(0.45) : clamp(tWidok.barwa.load(ij).xyz, 0, 1), v3()), o = zm(floor(doOkta(n).mul(0.5).add(0.5).mul(255).add(0.5)), v2()), w = zm(gotowe ? zObrazu(tWidok.wlasne.load(ij)) : tWidok.wlasne.load(ij).xyz, v3());
      B.mat.element(i).assign(uint(o.x).bitOr(uint(o.y).shiftLeft(uint(8))).bitOr(uint(floor(b.x.mul(31).add(0.5))).shiftLeft(uint(16))).bitOr(uint(floor(b.y.mul(63).add(0.5))).shiftLeft(uint(21))).bitOr(uint(floor(b.z.mul(31).add(0.5))).shiftLeft(uint(27))));
      // Pasek światła zajmuje ułamek kostki, więc kostka bierze średnią z pikseli, a nie barwę ostatniego. Barwę daje ostatni świecący.
      const l = zm(lum(w));
      // Część ułamkowa rozstrzyga się losem z numeru piksela: nocna ściana o jasności 0,01 zaokrąglona zwykle dawałaby zero.
      const los = fract(float(x).mul(0.7548776662).add(float(y).mul(0.5698402910)));
      atomicAdd(B.suma.element(adres(uint(0), U.poziom, q)), uint(floor(min(l, 12).mul(32).add(los))).shiftLeft(uint(12)).bitOr(uint(1)));
      If(l.greaterThan(0.002), () => { B.wlasne.element(i).assign(doE5(w.div(l))); });
      B.rad.element(i).assign(uint(1));
      B.cegly.element(adresCegly(U.tyl, U.poziom, q)).assign(uint(1));
    });
  });
  /** Numer w zestawie → poziom, jego położenie i środek woksela. */
  const miejsceWoksela = (nr, zest) => {
    const lv = zm(poziomKostki(nr), u1()), l = zm(nr.sub(poPoziomie(lv, OV.map((o) => uint(o)))), u1()), PP = zm(pozPoziomu(zest, lv), v4());
    return { PP, srodek: zm(vec3(float(l.bitAnd(uint(255))), float(l.shiftRight(uint(8)).bitAnd(uint(255))), float(l.shiftRight(uint(16)))).add(0.5).mul(PP.w).add(PP.xyz), v3()) };
  };
  /** Po wszystkich widokach: barwa świecących pikseli kostki razy ich średnia jasność na całej jej powierzchni. */
  const usrednij = Fn(() => {
    const nr = zm(instanceIndex.add(U.odV), u1());
    If(nr.greaterThanEqual(U.doV), () => { Return(); });
    const i = zm(nr.add(bit(U.tyl, poziomKostki(nr)).mul(uint(NV))), u1()), k = zm(B.wlasne.element(i), u1());
    If(k.equal(uint(0)), () => { Return(); });
    const s = zm(atomicLoad(B.suma.element(nr)), u1()), jasnosc = zm(float(s.shiftRight(uint(12))).div(32).div(max(float(s.bitAnd(uint(4095))), 1)));
    // Okna cytadeli mają na ekranie jasność 1,4, żeby nie wypalić obrazu. Światło, które dają okolicy, jest osobną liczbą, jak przy neonach miasta.
    const M = miejsceWoksela(nr, U.tyl), wC = length(M.srodek.xy.sub(U.cytadela.xy)).lessThan(U.cytadela.z);
    B.wlasne.element(i).assign(doE5(zE5(k).mul(min(jasnosc.mul(select(wC, U.cytadela.w, float(1))), 24))));
  });
  const barwaWoksela = (m) => vec3(float(m.shiftRight(uint(16)).bitAnd(uint(31))).div(31), float(m.shiftRight(uint(21)).bitAnd(uint(63))).div(63), float(m.shiftRight(uint(27))).div(31));
  const normWoksela = (m) => zOkta(vec2(float(m.bitAnd(uint(255))), float(m.shiftRight(uint(8)).bitAnd(uint(255)))).div(255).mul(2).sub(1));
  const swiec = Fn(() => {
    const nr = zm(instanceIndex.mul(U.czescCo).add(U.czescOd).add(U.odV), u1());
    If(nr.greaterThanEqual(U.doV), () => { Return(); });
    const i = zm(nr.add(bit(U.zestaw, poziomKostki(nr)).mul(uint(NV))), u1());
    If(B.rad.element(i).equal(uint(0)), () => { Return(); });
    const { PP, srodek } = miejsceWoksela(nr, U.zestaw), m = zm(B.mat.element(i), u1()), n = zm(normWoksela(m), v3());
    const start = zm(srodek.add(n.mul(PP.w.mul(1.1))), v3());
    const b = zm(barwaWoksela(m), v3()), E = v3(), nl = zm(dot(n, U.doSlonca));
    If(nl.greaterThan(0.01).and(max(U.slonce.x, U.slonce.z).greaterThan(1e-4)), () => {
      const c = marsz(start, zm(bezZera(U.doSlonca), v3()), float(900), 160, U.zestaw, 'doSlonca');
      If(c.traf.equal(uint(0)), () => { E.assign(U.slonce.mul(nl)); });
    });
    const s = zSond(start, n, 'wS');
    E.addAssign(mix(niebo(n).mul(0.5), s.barwa, s.waga).mul(U.odbicia));
    B.rad.element(i).assign(doE5(b.mul(E).add(zE5(B.wlasne.element(i)).mul(U.lampy))).bitOr(uint(1)));
  });

  // ------------------------------------------------------------------------------------------------ sondy: liczenie
  const kierPromienia = (r) => {
    const i = float(r).add(0.5), zz = zm(i.mul(-2 / PROMIENI).add(1)), f = zm(fract(i.mul(0.6180339887)).mul(2 * Math.PI)), s = zm(sqrt(max(float(1).sub(zz.mul(zz)), 0)));
    return U.obrot.mul(vec4(cos(f).mul(s), sin(f).mul(s), zz, 0)).xyz;
  };
  /** Numer komórki świata sondy `s` (0…4095) w liczonej kaskadzie. */
  const komorkaSondy = (s, R) => { const q = vec3(float(s.mod(uint(B16))), float(s.div(uint(B16)).mod(uint(B16))), float(s.div(uint(B16 * B16)))), w = zm(q.sub(R.xyz), v3()); return R.xyz.add(w.sub(floor(w.div(B16)).mul(B16))); };
  /**
   * Czy sondę czyta jakaś powierzchnia. Punkt P o normalnej n bierze sondy odległe w każdej osi o mniej niż bok komórki od P + 0,3 · bok · n
   * (`zSond`), więc starczy zajęta kostka w pudle ± (1,3 boku + kostka). Sprawdzanie z normalną kostki dawało tylko 2% sond mniej, a gubiło krawędzie
   * domów, bo kostka pamięta jedną normalną. Niżej niż siatka jest tylko grunt, z boku i wyżej przejmuje grubszy poziom.
   */
  function obokPowierzchni(srodek, bokK, lv0) {
    const mam = float(0).toVar(), gotowe = float(0).toVar();
    for (let lv = 0; lv < POZIOMOW; lv++) If(gotowe.lessThan(0.5).and(lv0.lessThanEqual(uint(lv))), () => {
      const L = uint(lv), PP = zm(pozPoziomu(U.przod, L), v4()), pol = zm(bokK.mul(1.3).div(PP.w).add(1)), q = zm(srodek.sub(PP.xyz).div(PP.w), v3()), a = zm(floor(q.sub(pol)), v3()), b = zm(floor(q.add(pol)), v3()), gora = vec3(255, 255, WYS[lv] - 1);
      const caly = min(a.x, a.y).greaterThanEqual(0).and(max(max(b.x.sub(gora.x), b.y.sub(gora.y)), b.z.sub(gora.z)).lessThanEqual(0));
      If(lv === POZIOMOW - 1 ? float(0).lessThan(1) : caly, () => {
        gotowe.assign(1);
        const od = zm(max(a, vec3(0)), v3()), dok = zm(min(b, gora), v3()), cO = zm(floor(od.div(8)), v3()), cD = zm(floor(dok.div(8)), v3());
        If(min(min(dok.x.sub(od.x), dok.y.sub(od.y)), dok.z.sub(od.z)).greaterThanEqual(0), () => {
          const petla = (nazwa, A, Bk, co) => { const start = zm(int(A), int(0).toVar()), end = zm(int(Bk), int(0).toVar()); Loop({ start, end, type: 'int', condition: '<=', name: nazwa + lv }, (o) => { If(mam.greaterThan(0.5), () => { Break(); }); co(float(o[nazwa + lv])); }); };
          petla('cz', cO.z, cD.z, (cz) => petla('cy', cO.y, cD.y, (cy) => petla('cx', cO.x, cD.x, (cx) => {
            const c = zm(vec3(cx, cy, cz).mul(8), v3());
            If(B.cegly.element(adresCegly(U.przod, L, c)).notEqual(uint(0)), () => {
              const e = zm(max(od, c), v3()), f = zm(min(dok, c.add(7)), v3());
              petla('vz', e.z, f.z, (vz) => petla('vy', e.y, f.y, (vy) => petla('vx', e.x, f.x, (vx) => { If(B.rad.element(adres(U.przod, L, vec3(vx, vy, vz))).notEqual(uint(0)), () => { mam.assign(1); }); })));
            });
          })));
        });
      });
    });
    return mam;
  }
  const wybierz = Fn(() => {
    If(instanceIndex.greaterThanEqual(uint(NS)), () => { Return(); });
    const R = zm(U.rog.element(int(U.kaskada)), v4()), lv0 = u1();
    POZIOM_KASKADY.forEach((lv, k) => { if (lv) If(U.kaskada.equal(uint(k)), () => { lv0.assign(uint(lv)); }); });
    const kom = zm(komorkaSondy(instanceIndex, R), v3()), st = zm(B.sondyS.element(instanceIndex.add(miejsceKaskady(U.kaskada).mul(NS))), uvec2(0).toVar());
    // Każda sonda ma być gotowa, bo światło z powietrza biorą liście i rzeczy, których nie ma w kostkach (drzewo za kadrem, auto). Nowa liczy się od razu,
    // a potem co obieg tylko te przy powierzchniach; pozostałe i wyłączone, z wnętrza brył (`stanSond`), odświeżają się co ósmy obieg.
    const zbiera = U.swiezosc.greaterThan(0.5).or(st.x.notEqual(kluczSondy(kom, U.kaskada))).or(st.y.bitAnd(uint(65535)).lessThan(uint(4))), kolej = U.nr.div(uint(KASKAD)).add(instanceIndex).bitAnd(uint(7)).equal(uint(0));
    If(zbiera.or(kolej).not(), () => {
      If(st.y.lessThan(uint(65536)), () => { Return(); });
      const mam = obokPowierzchni(zm(kom.add(0.5).mul(R.w), v3()), R.w, lv0);
      If(mam.lessThan(0.5), () => { Return(); });
    });
    B.listaSond.element(atomicAdd(B.ileSond.element(uint(0)), uint(1))).assign(instanceIndex);
  });
  const rozkaz = Fn(() => {
    If(instanceIndex.greaterThan(uint(0)), () => { Return(); });
    const n = zm(atomicLoad(B.ileSond.element(uint(0))), u1());
    atomicStore(B.ileSond.element(uint(0)), uint(0)); B.listaSond.element(uint(NS)).assign(n);
    bufRozkazu[0].element(uint(0)).assign(n); bufRozkazu[1].element(uint(0)).assign(n.add(uint(63)).div(uint(64)));
    for (const b of bufRozkazu) { b.element(uint(1)).assign(uint(1)); b.element(uint(2)).assign(uint(1)); }
  });
  /** Która sonda kaskady ma numer `i` w tej klatce: z listy potrzebnych albo po kolei. */
  const sondaNr = (i) => { const s = zm(i, u1()); If(U.wybor.greaterThan(0.5), () => { s.assign(B.listaSond.element(i)); }); return s; };
  const ileSond = () => { const n = zm(uint(NS), u1()); If(U.wybor.greaterThan(0.5), () => { n.assign(B.listaSond.element(uint(NS))); }); return n; };
  const promienieSond = Fn(() => {
    const w = zm(instanceIndex.div(uint(PROMIENI)), u1()), r = zm(instanceIndex.mod(uint(PROMIENI)), u1());
    If(w.greaterThanEqual(ileSond()), () => { Return(); });
    const s = sondaNr(w);
    const R = zm(U.rog.element(int(U.kaskada)), v4()), p = zm(komorkaSondy(s, R).add(0.5).mul(R.w), v3()), d = zm(bezZera(kierPromienia(r)), v3()), b = v3(), od = zm(float(1e4));
    const m = marsz(p, d, float(1400), 160, U.przod, 'krokSondy');
    If(m.traf.equal(uint(0)), () => { b.assign(niebo(d)); }).Else(() => {
      b.assign(zE5(m.traf)); od.assign(m.t);
      If(dot(normWoksela(B.mat.element(m.gdzie)), d).greaterThan(0.15), () => { od.assign(m.t.negate().sub(1e-3)); b.assign(vec3(0)); });      // ściana widziana od środka
    });
    B.promienie.element(instanceIndex).assign(uvec2(doE5(b), floatBitsToUint(od)));
  });
  const zbiorSond = Fn(() => {
    const w = zm(instanceIndex.div(uint(OKO * OKO)), u1()), o = zm(instanceIndex.mod(uint(OKO * OKO)), u1());
    If(w.greaterThanEqual(ileSond()), () => { Return(); });
    const s = sondaNr(w);
    const R = zm(U.rog.element(int(U.kaskada)), v4()), n = zm(zOkta(vec2(float(o.mod(uint(OKO))), float(o.div(uint(OKO)))).add(0.5).div(OKO).mul(2).sub(1)), v3()), E = v4(), D = v3(), dal = zm(R.w.mul(2.5));
    Loop({ start: uint(0), end: uint(PROMIENI), type: 'uint', condition: '<', name: 'pr' }, ({ pr }) => {
      const zg = zm(dot(kierPromienia(pr), n));
      If(zg.greaterThan(0), () => {
        const q = zm(B.promienie.element(w.mul(PROMIENI).add(pr)), uvec2(0).toVar()), od = zm(min(abs(uintBitsToFloat(q.y)), dal)), w4 = zm(zg.mul(zg).mul(zg).mul(zg)), wd = zm(w4.mul(w4).mul(w4));
        E.addAssign(vec4(zE5(q.x), 1).mul(zg)); D.addAssign(vec3(od, od.mul(od), 1).mul(wd));
      });
    });
    const st = zm(B.sondyS.element(s.add(miejsceKaskady(U.kaskada).mul(NS))), uvec2(0).toVar()), nr = zm(s.mul(OKO * OKO).add(o).add(miejsceKaskady(U.kaskada).mul(NS * OKO * OKO)), u1()), ile = zm(select(st.x.equal(kluczSondy(komorkaSondy(s, R), U.kaskada)), float(st.y.bitAnd(uint(65535))), float(0)));
    const a = zm(max(float(1).div(ile.add(1)), mix(float(0.06), float(0.5), U.swiezosc))), nowe = zm(E.xyz.div(max(E.w, 1e-4)), v3()), odl = zm(D.xy.div(max(D.z, 1e-6)), v2());
    B.sondyE.element(nr).assign(doE5(mix(zE5(B.sondyE.element(nr)), nowe, a)));
    B.sondyD.element(nr).assign(packHalf2x16(mix(unpackHalf2x16(B.sondyD.element(nr)), odl, a)));
  });
  const stanSond = Fn(() => {
    If(instanceIndex.greaterThanEqual(ileSond()), () => { Return(); });
    const s = sondaNr(instanceIndex), R = zm(U.rog.element(int(U.kaskada)), v4()), zle = float(0).toVar(), nr = zm(s.add(miejsceKaskady(U.kaskada).mul(NS)), u1()), klucz = zm(kluczSondy(komorkaSondy(s, R), U.kaskada), u1());
    Loop({ start: uint(0), end: uint(PROMIENI), type: 'uint', condition: '<', name: 'pr' }, ({ pr }) => { zle.addAssign(step(uintBitsToFloat(B.promienie.element(instanceIndex.mul(PROMIENI).add(pr)).y), 0)); });
    const st = zm(B.sondyS.element(nr), uvec2(0).toVar()), ile = zm(select(st.x.equal(klucz), st.y.bitAnd(uint(65535)), uint(0)), u1());
    B.sondyS.element(nr).assign(uvec2(klucz, min(ile.add(uint(1)), uint(60000)).bitOr(select(zle.lessThan(PROMIENI * 0.2), uint(65536), uint(0)))));
  });

  // ------------------------------------------------------------------------------------------------ piksele
  const pikseli = U.szer.mul(U.wys);
  const nrPiksela = (x, y) => uint(y).mul(U.szer).add(uint(x));
  const poz = (q) => vec3(uintBitsToFloat(q.x), uintBitsToFloat(q.y), uintBitsToFloat(q.z));
  const wGlab = (p) => dot(vec4(p, 1), U.wGlab);
  /** Punkt świata na połówkowym obrazie: { x, y (piksele, ułamkowe), przed }. */
  const naEkran = (M, p) => { const c = zm(M.mul(vec4(p, 1)), v4()), w = zm(max(c.w, 1e-6)); return { x: zm(c.x.div(w).mul(0.5).add(0.5).mul(float(U.szer))), y: zm(float(0.5).sub(c.y.div(w).mul(0.5)).mul(float(U.wys))), przed: c.w.greaterThan(1e-5).and(c.z.greaterThan(0)) }; };
  const wKadrze = (e) => e.przed.and(min(e.x, e.y).greaterThanEqual(0)).and(e.x.lessThan(float(U.szer))).and(e.y.lessThan(float(U.wys)));

  const prowadnica = Fn(() => {
    If(instanceIndex.greaterThanEqual(pikseli), () => { Return(); });
    const x = zm(instanceIndex.mod(U.szer), u1()), y = zm(instanceIndex.div(U.szer), u1()), ij = ivec2(int(x), int(y)), g = zm(float(tKadr.glebia.load(ij))), wyn = uvec4(0).toVar();
    If(g.lessThan(1).and(g.greaterThan(0)), () => {
      const p = zm(zGlebi(U.odVPkadru, float(x), float(y), float(U.szer), float(U.wys), g), v3()), n = gotowe ? normZGlebi(tKadr.glebia, U.odVPkadru, float(x), float(y), float(U.szer), float(U.wys), p, g) : zm(normalize(tKadr.normalna.load(ij).xyz.add(vec3(0, 0, 1e-5))), v3());
      const lisc = gotowe ? uint(0) : select(tKadr.normalna.load(ij).w.lessThan(0.5), uint(2), uint(0));
      wyn.assign(uvec4(floatBitsToUint(p.x), floatBitsToUint(p.y), floatBitsToUint(p.z), normDoU(n).bitAnd(uint(4294967292)).bitOr(uint(1)).bitOr(lisc)));
    });
    B.prow.element(instanceIndex.add(U.strona.mul(NP))).assign(wyn);
  });

  /**
   * To samo bez osobnego rysunku: `glebia` to głębia gotowego obrazu w pełnej rozdzielczości (`U.obraz`), a normalna wychodzi z niej.
   * `probka` — gdzie w pikselu leży próbka, którą się czyta (obraz z wygładzaniem krawędzi ma ich cztery, bierze się pierwszą).
   */
  const prowadnicaObrazu = (glebia, probka) => Fn(() => {
    If(instanceIndex.greaterThanEqual(pikseli), () => { Return(); });
    const W = U.obraz.x, H = U.obraz.y, x = zm(min(floor(float(instanceIndex.mod(U.szer)).add(0.5).div(float(U.szer)).mul(W)), W.sub(1))), y = zm(min(floor(float(instanceIndex.div(U.szer)).add(0.5).div(float(U.wys)).mul(H)), H.sub(1)));
    const g = zm(float(glebia.load(ivec2(int(x), int(y))))), wyn = uvec4(0).toVar(), [px, py] = probka;
    If(g.lessThan(1).and(g.greaterThan(0)), () => {
      const p = zm(zGlebi(U.odVPkadru, x.add(px), y.add(py), W, H, g), v3()), n = normZGlebi(glebia, U.odVPkadru, x, y, W, H, p, g, probka);
      wyn.assign(uvec4(floatBitsToUint(p.x), floatBitsToUint(p.y), floatBitsToUint(p.z), normDoU(n).bitAnd(uint(4294967292)).bitOr(uint(1))));
    });
    B.prow.element(instanceIndex.add(U.strona.mul(NP))).assign(wyn);
  });

  /** `ostatni` — tekstura obrazu z poprzedniej klatki w pełnej rozdzielczości. */
  const zbierz = (ostatni) => Fn(() => {
    If(instanceIndex.greaterThanEqual(pikseli), () => { Return(); });
    const g = zm(B.prow.element(instanceIndex.add(U.strona.mul(NP))), uvec4(0).toVar()), wyn = v4();
    If(g.w.notEqual(uint(0)), () => {
      const P = zm(poz(g), v3()), n = zm(uDoNorm(g.w), v3());
      const bok = zm(pozPoziomu(U.przod, uint(0)).w);
      // Liście (bit 2) biorą światło z sond: każdy ma inną normalną i rusza się na wietrze, więc pojedyncze promienie by na nich migotały.
      If(U.naPiksel.lessThan(0.5).or(U.liscie.greaterThan(0.5).and(g.w.bitAnd(uint(2)).notEqual(uint(0)))), () => {
        const s = zSond(P, n, 'pS');
        wyn.assign(vec4(mix(niebo(n).mul(0.5), s.barwa, s.waga), bok.mul(8)));
      }).Else(() => {
        // kierunek z rozkładem cosinusa: stały hasz piksela i ciąg R2 po klatkach, więc 40 klatek pokrywa półkulę równo
        const h = zm(instanceIndex.mod(U.szer).mul(uint(1664525)).add(instanceIndex.div(U.szer).mul(uint(22695477))).add(uint(1013904223)), u1());
        h.assign(h.bitXor(h.shiftRight(uint(16))).mul(uint(73244475))); h.assign(h.bitXor(h.shiftRight(uint(16))).mul(uint(73244475))); h.assign(h.bitXor(h.shiftRight(uint(16))));
        const kl = float(U.nr.mod(uint(1024))), a = zm(fract(float(h.bitAnd(uint(65535))).div(65536).add(kl.mul(0.7548776662)))), b = zm(fract(float(h.shiftRight(uint(16))).div(65536).add(kl.mul(0.5698402910))));
        const r = zm(sqrt(a)), f = zm(b.mul(2 * Math.PI)), sg = zm(znak(n.z)), k1 = zm(float(-1).div(sg.add(n.z))), k2 = zm(n.x.mul(n.y).mul(k1));
        const T = zm(vec3(sg.mul(n.x).mul(n.x).mul(k1).add(1), sg.mul(k2), sg.mul(n.x).negate()), v3()), Bt = zm(vec3(k2, n.y.mul(n.y).mul(k1).add(sg), n.y.negate()), v3());
        const d = zm(bezZera(normalize(T.mul(cos(f).mul(r)).add(Bt.mul(sin(f).mul(r))).add(n.mul(sqrt(max(a.oneMinus(), 1e-4)))))), v3()), barwa = v3(), od = float(-1).toVar(), glP = zm(wGlab(P));
        // 1. EKRAN: krótki marsz po głębi kadru. Łapie to, czego woksel nie widzi: auta, ławki, gzymsy, styk ściany z ziemią
        If(U.ekranem.greaterThan(0.5), () => {
          const skok = zm(max(glP.mul(0.0022), 0.03));
          Loop({ start: int(0), end: int(9), type: 'int', condition: '<', name: 'kr' }, ({ kr }) => {
            const s = zm(skok.mul(exp2(float(kr).add(a.mul(0.9)).mul(0.62)))), q = zm(P.add(n.mul(skok.mul(0.35))).add(d.mul(s)), v3()), e = naEkran(U.VP, q);
            If(s.greaterThan(bok.mul(2.5)).or(wKadrze(e).not()), () => { Break(); });
            const gg = zm(B.prow.element(nrPiksela(e.x, e.y).add(U.strona.mul(NP))), uvec4(0).toVar());
            If(gg.w.notEqual(uint(0)), () => {
              const za = zm(wGlab(q).sub(wGlab(poz(gg))));      // o ile próbka jest schowana za tym, co widać
              // powierzchnia zwrócona w tę samą stronę co promień pokazuje kamerze swój przód, a promień trafia w tył
              If(za.greaterThan(skok.mul(0.25)).and(za.lessThan(s.mul(0.8).add(0.25))).and(dot(uDoNorm(gg.w), d).lessThan(0.05)), () => {
                const ed = naEkran(U.VPobrazu, poz(gg));
                If(wKadrze(ed), () => { barwa.assign(zObrazu(ostatni.load(ivec2(int(ed.x.div(float(U.szer)).mul(U.obraz.x)), int(ed.y.div(float(U.wys)).mul(U.obraz.y)))))); od.assign(s); });
                Break();
              });
            });
          });
        });
        // 2. WOKSELE, 3. SONDY na końcu promienia, 4. niebo
        If(od.lessThan(0), () => {
          const o = zm(P.add(n.mul(bok.mul(0.9))), v3()), m = marsz(o, d, U.zasieg, 150, U.przod, 'krokPiksela');
          const mk = zm(select(m.traf.notEqual(uint(0)), B.mat.element(m.gdzie), uint(0)), u1()), pyt = float(0).toVar(), pN = zm(d, v3()), razy = zm(vec3(1), v3());
          od.assign(m.t);
          If(m.traf.notEqual(uint(0)).and(dot(normWoksela(mk), d).greaterThan(0.15)), () => {
            // kostka trafiona od tyłu: pasek, okno i słoneczna strona świecą w drugą stronę, więc zostaje samo światło z sond odbite od jej barwy
            pyt.assign(1); pN.assign(d.negate()); razy.assign(barwaWoksela(mk));
          }).ElseIf(m.traf.notEqual(uint(0)), () => {
            barwa.assign(zE5(m.traf));
            const q = zm(o.add(d.mul(m.t)), v3()), e = naEkran(U.VPobrazu, q);      // to samo miejsce widać w kadrze: jego obraz ma więcej szczegółu niż woksel; źródła zostają przy średniej kostki, bo mają osobną moc
            If(U.ekranem.greaterThan(0.5).and(lum(barwa).lessThan(0.6)).and(wKadrze(e)), () => {
              const gg = zm(B.prow.element(nrPiksela(e.x, e.y).add(U.stronaObrazu.mul(NP))), uvec4(0).toVar());
              If(gg.w.notEqual(uint(0)).and(length(poz(gg).sub(q)).lessThan(bok.mul(1.6))).and(dot(uDoNorm(gg.w), d).lessThan(0.05)), () => { barwa.assign(zObrazu(ostatni.load(ivec2(int(e.x.div(float(U.szer)).mul(U.obraz.x)), int(e.y.div(float(U.wys)).mul(U.obraz.y)))))); });
            });
          }).Else(() => {
            barwa.assign(niebo(d));
            If(m.t.greaterThanEqual(U.zasieg), () => { pyt.assign(1); });
          });
          If(pyt.greaterThan(0.5), () => { const s = zSond(o.add(d.mul(m.t)), pN, 'kS'); barwa.assign(mix(barwa, s.barwa.mul(razy), s.waga)); });
        });
        const l = zm(lum(barwa));      // pojedynczy bardzo jasny promień to później migająca kropka
        wyn.assign(vec4(barwa.mul(min(float(1), float(12).div(max(l, 1e-4)))), max(od, 0.01)));
      });
    });
    B.surowe.element(instanceIndex).assign(polowki(wyn));
  });

  const czasowo = Fn(() => {
    If(instanceIndex.greaterThanEqual(pikseli), () => { Return(); });
    const g = zm(B.prow.element(instanceIndex.add(U.strona.mul(NP))), uvec4(0).toVar()), s = zm(zPolowek(B.surowe.element(instanceIndex)), v4()), H = v4(), ws = float(0).toVar();
    If(g.w.notEqual(uint(0)).and(U.reset.lessThan(0.5)), () => {
      const P = zm(poz(g), v3()), n = zm(uDoNorm(g.w), v3()), e = naEkran(U.dawneVP, P), gl = zm(wGlab(P));
      If(wKadrze(e), () => {
        const px = zm(vec2(e.x, e.y).sub(0.5), v2()), i = zm(floor(px), v2()), f = zm(px.sub(i), v2());
        for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const c = zm(i.add(vec2(ax, ay)), v2());
          If(min(c.x, c.y).greaterThanEqual(0).and(c.x.lessThan(float(U.szer))).and(c.y.lessThan(float(U.wys))), () => {
            const k = zm(nrPiksela(c.x, c.y).add(uint(1).sub(U.strona).mul(NP)), u1()), gg = zm(B.prow.element(k), uvec4(0).toVar());
            If(gg.w.notEqual(uint(0)).and(abs(dot(poz(gg).sub(P), n)).lessThan(gl.mul(0.004).add(0.06))).and(dot(uDoNorm(gg.w), n).greaterThan(0.8)), () => {
              const w = zm(max((ax ? f.x : f.x.oneMinus()).mul(ay ? f.y : f.y.oneMinus()), 1e-3));
              H.addAssign(zPolowek(B.historia.element(k)).mul(w)); ws.addAssign(w);
            });
          });
        }
      });
    });
    const byly = zm(H.div(max(ws, 1e-4)), v4()), ile = zm(min(byly.w.mul(step(1e-3, ws)).add(1), U.klatek));
    B.historia.element(instanceIndex.add(U.strona.mul(NP))).assign(polowki(vec4(mix(byly.xyz, s.xyz, float(1).div(ile)), ile)));
  });

  /** Przebieg wygładzania o skoku `U.krok`: sąsiad liczy się tym mniej, im dalej leży od płaszczyzny piksela i im inaczej jest zwrócony. */
  const wygladz = (pierwszy) => Fn(() => {
    If(instanceIndex.greaterThanEqual(pikseli), () => { Return(); });
    const czytaj = (i) => zPolowek(pierwszy ? B.historia.element(i.add(U.strona.mul(NP))) : B.gladkie.element(i.add(U.zKtorego.mul(NP))));
    const g = zm(B.prow.element(instanceIndex.add(U.strona.mul(NP))), uvec4(0).toVar()), srodek = zm(czytaj(instanceIndex), v4()), suma = zm(srodek.xyz, v3()), ws = float(1).toVar();
    If(g.w.notEqual(uint(0)), () => {
      const P = zm(poz(g), v3()), n = zm(uDoNorm(g.w), v3()), gl = zm(wGlab(P)), x = zm(float(instanceIndex.mod(U.szer))), y = zm(float(instanceIndex.div(U.szer))), l0 = zm(lum(srodek.xyz));
      // im więcej klatek zebranych, tym mniej wolno rozmyć
      const luz = zm(float(2.2).div(sqrt(srodek.w)).add(0.12).mul(U.rozmycie)), plasko = zm(gl.mul(0.0025).add(0.02).mul(float(U.krok)));
      for (const [ax, ay, w0] of [[-1, 0, 0.5], [1, 0, 0.5], [0, -1, 0.5], [0, 1, 0.5], [-1, -1, 0.25], [1, -1, 0.25], [-1, 1, 0.25], [1, 1, 0.25]]) {
        const cx = zm(x.add(float(U.krok).mul(ax))), cy = zm(y.add(float(U.krok).mul(ay)));
        If(min(cx, cy).greaterThanEqual(0).and(cx.lessThan(float(U.szer))).and(cy.lessThan(float(U.wys))), () => {
          const k = zm(nrPiksela(cx, cy), u1()), gg = zm(B.prow.element(k.add(U.strona.mul(NP))), uvec4(0).toVar());
          If(gg.w.notEqual(uint(0)), () => {
            const c = zm(czytaj(k), v4()), nn = zm(max(dot(uDoNorm(gg.w), n), 0)), n4 = zm(nn.mul(nn).mul(nn).mul(nn)), n16 = n4.mul(n4).mul(n4).mul(n4), l1 = zm(lum(c.xyz));
            const w = zm(n16.mul(exp(abs(dot(poz(gg).sub(P), n)).div(plasko).add(abs(l1.sub(l0)).div(l0.add(l1).add(0.004).mul(luz))).negate())).mul(w0));
            suma.addAssign(c.xyz.mul(w)); ws.addAssign(w);
          });
        });
      }
    });
    B.gladkie.element(instanceIndex.add(pierwszy ? uint(0) : uint(1).sub(U.zKtorego).mul(NP))).assign(polowki(vec4(suma.div(ws), srodek.w)));
  });
  const pakuj = Fn(() => {
    If(instanceIndex.greaterThanEqual(pikseli), () => { Return(); });
    const g = zm(B.prow.element(instanceIndex.add(U.strona.mul(NP))), uvec4(0).toVar()), c = zm(zPolowek(B.gladkie.element(instanceIndex.add(U.zKtorego.mul(NP)))), v4());
    B.wynik.element(instanceIndex).assign(uvec4(doE5(c.xyz), floatBitsToUint(wGlab(poz(g))), g.w, uint(0)));
  });

  const kernel = (f, nazwa) => { const n = f().compute(0, [GRUPA]).setName('odbite_' + nazwa); n.name = 'Światło odbite — ' + nazwa; return n; };
  const Q = {
    wybierz: kernel(wybierz, 'wybierz_sondy'), rozkaz: kernel(rozkaz, 'rozkaz_sond'),
    czysc: kernel(czysc, 'czysc'), wpisz: kernel(wpisz, 'wpisz'), usrednij: kernel(usrednij, 'usrednij'), swiec: kernel(swiec, 'swiec'),
    promienieSond: kernel(promienieSond, 'promienie_sond'), zbiorSond: kernel(zbiorSond, 'zbior_sond'), stanSond: kernel(stanSond, 'stan_sond'),
    prowadnica: kernel(prowadnica, 'prowadnica'), czasowo: kernel(czasowo, 'czasowo'), wygladzA: kernel(wygladz(true), 'wygladz_a'), wygladzB: kernel(wygladz(false), 'wygladz_b'), pakuj: kernel(pakuj, 'pakuj')
  };

  // ------------------------------------------------------------------------------------------------ odczyt w materiale i podgląd
  /** Jaka część piksela bierze nowe światło (przełącznik i podział ekranu). W rysunkach pomocniczych zawsze cała. */
  const waga = max(U.wymus, U.moc.mul(step(U.podzial, screenUV.x)));
  /** Samo światło sond w punkcie `P` o normalnej `n` (poza kaskadami niebo). */
  const zSamychSond = (P, n, nazwa) => { const s = zSond(P, n, nazwa); return zm(mix(niebo(n).mul(0.5), s.barwa, s.waga), v3()); };
  /**
   * Światło odbite na powierzchni w punkcie `P`: cztery najbliższe połówkowe piksele obrazu, na którym je policzono (`U.VP`), z wagą zgodności
   * głębi i normalnej. Miejsca, którego na tamtym obrazie nie było (odsłonięte w tej klatce), piksele nie znają, więc bierze je z sond.
   */
  function odczyt(P, normalna) {
    const p = zm(P, v3()), n = zm(normalna, v3()), e = naEkran(U.VP, p), px = zm(vec2(e.x, e.y).sub(0.5), v2()), i = zm(floor(px), v2()), f = zm(px.sub(i), v2()), suma = v4(), najblizszy = zm(vec4(0, 0, 0, 1e9), v4()), obok = zm(float(1e9)), gl = zm(max(wGlab(p), 0.01));
    for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const c = zm(clamp(i.add(vec2(ax, ay)), vec2(0), vec2(float(U.szer), float(U.wys)).sub(1)), v2()), q = zm(B.wynik.element(nrPiksela(c.x, c.y)), uvec4(0).toVar());
      If(q.z.notEqual(uint(0)), () => {
        const b = zm(zE5(q.x), v3()), dg = zm(abs(uintBitsToFloat(q.y).sub(gl)).div(gl.mul(0.006).add(0.08))), nn = zm(max(dot(uDoNorm(q.z), n), 0));
        const w = zm((ax ? f.x : f.x.oneMinus()).mul(ay ? f.y : f.y.oneMinus()).add(0.02).mul(exp(dg.mul(dg).negate())).mul(nn.mul(nn).mul(nn).mul(nn).add(0.002)));
        suma.addAssign(vec4(b, 1).mul(w)); obok.assign(min(obok, dg));
        const zle = zm(dg.add(nn.oneMinus().mul(2)));
        If(zle.lessThan(najblizszy.w), () => { najblizszy.assign(vec4(b, zle)); });
      });
    }
    const wyn = zm(select(suma.w.greaterThan(1e-4), suma.xyz.div(max(suma.w, 1e-6)), najblizszy.xyz), v3());
    If(U.zapas.greaterThan(0.5).and(obok.greaterThan(2)), () => { wyn.assign(mix(wyn, zSamychSond(p, n, 'mS'), smoothstep(2, 4, obok))); });
    return wyn;
  }
  /**
   * To samo dla materiału, który zna tylko położenie `P` (w układzie wokseli): sąsiad liczy się, gdy `P` leży na jego płaszczyźnie.
   * Cztery najbliższe piksele, dwa bufory.
   */
  function odczytPolozenia(P) {
    const p = zm(P, v3()), px = zm(screenCoordinate.xy.div(U.pelne).mul(vec2(float(U.szer), float(U.wys))).sub(0.5), v2()), i = zm(floor(px), v2()), f = zm(px.sub(i), v2()), suma = v4(), najblizszy = zm(vec4(0, 0, 0, 1e9), v4()), tol = zm(max(wGlab(p), 0).mul(0.0025).add(0.05));
    for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const c = zm(clamp(i.add(vec2(ax, ay)), vec2(0), vec2(float(U.szer), float(U.wys)).sub(1)), v2()), k = zm(nrPiksela(c.x, c.y), u1()), g = zm(B.prow.element(k.add(U.stronaWyniku.mul(NP))), uvec4(0).toVar());
      If(g.w.notEqual(uint(0)), () => {
        const b = zm(zE5(B.wynik.element(k).x), v3()), d = zm(p.sub(poz(g)), v3()), zle = zm(abs(dot(d, uDoNorm(g.w))).div(tol).add(length(d).div(tol.mul(8)))), w = zm((ax ? f.x : f.x.oneMinus()).mul(ay ? f.y : f.y.oneMinus()).add(0.02).mul(exp(zle.mul(zle).negate())));
        suma.addAssign(vec4(b, 1).mul(w));
        If(zle.lessThan(najblizszy.w), () => { najblizszy.assign(vec4(b, zle)); });
      });
    }
    return select(suma.w.greaterThan(1e-4), suma.xyz.div(max(suma.w, 1e-6)), najblizszy.xyz);
  }
  /** Podglądy na cały ekran: 1 — samo światło odbite, 2 — jeden promień na piksel przed odszumieniem, 3 — miasto z wokseli. */
  const podglad = (tryb) => Fn(() => {
    const px = zm(floor(screenCoordinate.xy.div(U.pelne).mul(vec2(float(U.szer), float(U.wys)))), v2()), k = zm(nrPiksela(px.x, px.y), u1()), b = v3();
    If(tryb.lessThan(1.5), () => { b.assign(zE5(B.wynik.element(k).x)); }).ElseIf(tryb.lessThan(2.5), () => { b.assign(zPolowek(B.surowe.element(k)).xyz); }).Else(() => {
      const uv = screenUV, a = zm(zGlebi(U.odVPkadru, uv.x.sub(0.5), uv.y.sub(0.5), float(1), float(1), float(0.0001)), v3()), c = zm(zGlebi(U.odVPkadru, uv.x.sub(0.5), uv.y.sub(0.5), float(1), float(1), float(0.9)), v3());
      const d = zm(bezZera(normalize(c.sub(a))), v3()), m = marsz(a, d, float(6000), 400, U.przod, 'krokPodgladu', { zZewnatrz: true });
      b.assign(select(m.traf.equal(uint(0)), niebo(d).mul(0.4), zE5(m.traf)));
    });
    return b;
  })();

  const grupy = (n) => { const x = Math.ceil(n / GRUPA), sz = Math.min(x, 1024); return [sz, Math.ceil(x / sz), 1]; };
  return {
    U, B, Q, NP, atrybuty, rozkazy, rtKadr, rtWidok, zbierz: (tex) => kernel(zbierz(textureLoad(tex, ivec2(0))), 'zbierz'), waga, odczyt, odczytPolozenia, zSamychSond, podglad,
    /** Kernel prowadnicy z głębi `tex` gotowego obrazu; cztery próbki na piksel mają pierwszą w miejscu (0,375; 0,125). */
    prowadnicaObrazu: (tex, probek = 1) => kernel(prowadnicaObrazu(textureLoad(tex, ivec2(0)), probek === 4 ? [-0.125, -0.375] : [0, 0]), 'prowadnica_obrazu'),
    /** Wpisuje położenie poziomu `lv` do zestawu z maski `maska`. */
    ustawPoziom(maska, lv, p) { U.poz.array[POZIOMOW * (maska >> lv & 1) + lv].set(...p); },
    /** Bok kostki [m], pod który układają się kaskady (0,5 · 2^n). Kto zmienia go inaczej, przestawia `U.epoka`. */
    ustawBok(bok) { U.przesun.value = Math.max(0, Math.round(Math.log2(bok * 2))); },
    /** Zakres kostek i cegieł, na których pracują `czysc`, `usrednij` i `swiec`: jeden poziom albo (null) wszystkie. Zwraca liczbę kostek. */
    zakres(lv) { U.odV.value = lv === null ? 0 : OV[lv]; U.doV.value = lv === null ? NV : OV[lv + 1]; U.odC.value = lv === null ? 0 : OC[lv]; U.doC.value = lv === null ? NC : OC[lv + 1]; return U.doV.value - U.odV.value; },
    /** Zleca kernel z liczbą grup z karty (`rozkazy`). */
    liczZRozkazu(renderer, k, ktory) { renderer.compute(k, rozkazy[ktory]); },
    /** Zleca kernel na `watkow` wątków. */
    licz(renderer, k, watkow) { k.count = grupy(watkow); renderer.compute(k); }
  };
}
