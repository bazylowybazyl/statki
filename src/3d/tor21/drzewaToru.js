// TOR SZYBKIEGO RUCHU: DRZEWA. Pełne przęsło nie ma koron w siatce: eksport zapisuje miejsca (`drzewa.bin`), a tu każde drzewo jest obrazkiem
// zwróconym do oka, wypieczonym z modelu o tysiącach liści (scripts/blender/tor21/drzewa/, `assets/terra-nova/tor21-drzewa/`).
//   · Osiem stron i trzy wysokości oka: między stronami obrazki przenikają się, wysokość wybiera się osobno dla drzewa, więc nic nie przeskakuje.
//   · Barwa ma w sobie cień środka korony i spodu kęp, normalna daje Słońce i światło planety, jak na przęśle obok.
//   · Listy i progi są wspólne z pełnymi modelami (`rozklad21.js`): drzewo znika tam, gdzie zaczyna się średni model z żywopłotami.
//   · Krawędź wycina krycie próbek (alpha to coverage): bez sortowania i bez schodków. Bez MSAA zostaje zwykły próg.
// Jeden rysunek na wszystkie drzewa kadru: egzemplarz = przęsło, wierzchołki czytają miejsca z bufora (sześć na drzewo).
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, Loop, acos, attribute, clamp, cross, dot, float, floor, fract, fwidth, int, length, max, min, mix, mod, normalize, pow, select, smoothstep, sqrt, step,
  storage, texture, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4, vertexIndex, atan } from 'three/tsl';
import { pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { posrednieRingu } from '../ringStocznia/cienPortu21.js';
import { zeZrodel } from '../swiatloZrodel.js';
import { createCanvas2D } from '../canvas2d.js';
import { wspolnaTekstura } from '../tsl/kopiaCpu.js';
import { LINIE_TUNELU } from './geometria21.js';
import { Z_TORU } from './rozklad21.js';
import { cienZMapy, swiatloPlanety, ustawienie } from './materialToru.js';

export const BAJTY_DRZEWA = 16;
/** Strojenie obrazu: jasność liści w Słońcu i w cieniu, światło przeświecające przez liście, ciepły blask okien za drzewem. */
export const WYGLAD_DRZEW = Object.freeze({ slonce: 3.5, otoczenie: 3, przeswit: .6, wCieniu: .24, okna: [.075, .046, .020], tunel: 3, ostrosc: -.7 });

const adresMiejsc = (nazwa) => new URL(`../../../assets/terra-nova/tor21/${nazwa}`, import.meta.url), adresObrazkow = (nazwa) => new URL(`../../../assets/terra-nova/tor21-drzewa/${nazwa}`, import.meta.url);

/** Bajty `drzewa.bin` → dwa wektory na drzewo: (x, y, z, wysokość), (skala szerokości, gatunek + obrót 0…1, odcień, los 0…1). */
export function rozpakujDrzewa(bufor, gatunki) {
  const n = bufor.byteLength / BAJTY_DRZEWA | 0, w = new DataView(bufor), a = new Float32Array(Math.max(1, n) * 4), b = new Float32Array(Math.max(1, n) * 4);
  for (let i = 0; i < n; i++) {
    const o = i * BAJTY_DRZEWA, g = w.getUint8(o + 6); for (let k = 0; k < 3; k++) a[i * 4 + k] = w.getInt16(o + k * 2, true) / 8;
    a[i * 4 + 3] = w.getUint16(o + 8, true) / 64; b[i * 4] = w.getUint16(o + 10, true) / 64 / (gatunki[g]?.promien ?? .4); b[i * 4 + 1] = g + w.getUint8(o + 7) / 256.5;
    b[i * 4 + 2] = w.getUint8(o + 12) * 65536 + w.getUint8(o + 13) * 256 + w.getUint8(o + 14); const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; b[i * 4 + 3] = s - Math.floor(s);
  }
  return { a, b, n };
}

/** Poziomy tekstur liczone na procesorze: barwa ważona kryciem, a drobne liście nie nikną z oddali. `barwa`, `ksztalt` — piksele RGBA obrazków. */
export function poziomyDrzew(barwa, ksztalt, W, H, ile) {
  const A = [], B = []; let w = W, h = H, a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, r = y * W * 3 + x; a[i * 4] = barwa[i * 4]; a[i * 4 + 1] = barwa[i * 4 + 1]; a[i * 4 + 2] = barwa[i * 4 + 2]; b[i * 2] = ksztalt[r * 4]; b[i * 2 + 1] = ksztalt[(r + W) * 4]; const k = ksztalt[(r + 2 * W) * 4]; a[i * 4 + 3] = k < 10 ? 0 : k; }
  A.push({ data: a, width: w, height: h }); B.push({ data: b, width: w, height: h });
  for (let p = 1; p < ile; p++) {
    const w2 = w >> 1, h2 = h >> 1, a2 = new Uint8Array(w2 * h2 * 4), b2 = new Uint8Array(w2 * h2 * 2);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      const i = (y * 2 * w + x * 2), o = y * w2 + x; let s = 0, r = 0, g = 0, q = 0, u = 0, v = 0;
      for (let k = 0; k < 4; k++) { const j = i + (k & 1) + (k >> 1) * w, c = a[j * 4 + 3] + .5; s += c; r += a[j * 4] * c; g += a[j * 4 + 1] * c; q += a[j * 4 + 2] * c; u += b[j * 2] * c; v += b[j * 2 + 1] * c; }
      a2[o * 4] = r / s; a2[o * 4 + 1] = g / s; a2[o * 4 + 2] = q / s; b2[o * 2] = u / s; b2[o * 2 + 1] = v / s; a2[o * 4 + 3] = Math.min(255, (s - 2) / 4 * (p > 1 ? 1.1 : 1.04));
    }
    A.push({ data: a2, width: w2, height: h2 }); B.push({ data: b2, width: w2, height: h2 }); a = a2; b = b2; w = w2; h = h2;
  }
  return { A, B };
}

async function piksele(nazwa) {
  const r = await fetch(adresObrazkow(nazwa)); if (!r.ok) throw new Error(`tor21: ${nazwa} ${r.status}`);
  const o = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), k = createCanvas2D(o.width, o.height).getContext('2d', { willReadFrequently: true });
  k.drawImage(o, 0, 0); const wyn = { d: k.getImageData(0, 0, o.width, o.height).data, W: o.width, H: o.height }; o.close(); return wyn;
}

function tekstura(poziomy, format, nazwa) {
  const t = new THREE.DataTexture(poziomy[0].data, poziomy[0].width, poziomy[0].height, format, THREE.UnsignedByteType);
  Object.assign(t, { name: nazwa, mipmaps: poziomy, generateMipmaps: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.NoColorSpace, needsUpdate: true }); return wspolnaTekstura(t);
}

const pobierz = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`tor21: drzewa ${r.status}`); return r; };
let obrazki = null;
/** Opis i obrazki szesnastu gatunków: jedna para tekstur na stronę dla toru, dworców, gruntu i budowli miasta rozrywki (28 MB na karcie zamiast czterech takich par). */
export const obrazkiDrzew21 = () => (obrazki ??= wczytajObrazki().catch((e) => { obrazki = null; throw e; }));
async function wczytajObrazki() {
  const op = await pobierz(adresObrazkow('drzewa.json')).then((r) => r.json()); let P, W = 16, H = 16, poz = 2;
  if (typeof createImageBitmap === 'function') { const [b, k] = await Promise.all([piksele('barwa.webp'), piksele('ksztalt.webp')]); W = b.W; H = b.H; poz = 6; P = poziomyDrzew(b.d, k.d, W, H, poz); }
  else P = poziomyDrzew(new Uint8Array(W * H * 4).fill(128), new Uint8Array(W * H * 12).fill(200), W, H, poz);
  return { opis: op, barwa: tekstura(P.A, THREE.RGBAFormat, 'Tor TN • drzewa, barwa'), ksztalt: tekstura(P.B, THREE.RGFormat, 'Tor TN • drzewa, normalne') };
}

/**
 * Miejsca toru i obrazki albo null, gdy zestaw przęseł jest bez drzew. W Node (testy) obrazki zastępuje mała plansza. Kolej w mieście A ma własny plik miejsc (`opis.siec.drzewa`):
 * leżą za pozostałymi, od numeru `wlasnychOd`.
 */
export async function wczytajDrzewa21(opis) {
  if (!Object.values(opis.czesci).some((c) => c.drzewa)) return null;
  const pliki = ['drzewa.bin', ...(opis.siec?.drzewa ? [opis.siec.drzewa] : [])], [O, ...M] = await Promise.all([obrazkiDrzew21(), ...pliki.map((p) => pobierz(adresMiejsc(p)).then((r) => r.arrayBuffer()))]);
  let miejsca = M[0]; if (M[1]) { const w = new Uint8Array(M[0].byteLength + M[1].byteLength); w.set(new Uint8Array(M[0])); w.set(new Uint8Array(M[1]), M[0].byteLength); miejsca = w.buffer; }
  return { ...rozpakujDrzewa(miejsca, O.opis.gatunki), wlasnychOd: M[0].byteLength / BAJTY_DRZEWA, ...O };
}

/** Jeden materiał wszystkich gatunków. `U` — uniformy toru z `oko` (oko w osiach siatki toru), `cienie` — mapa cienia toru. */
export function materialDrzew({ U, D, slonce, cienie }) {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), O = D.opis, W_ = WYGLAD_DRZEW, K = O.komorka, Z = O.zapas - 1, wiersze = Math.ceil(O.gatunki.length / O.kolumny) * O.wysokosci.length, kolumn = O.kolumny * O.strony;
  mat.name = 'Tor TN / drzewa'; mat.alphaToCoverage = true; mat.map = mat.alphaMap = null;
  // komórka z jednym pikselem zapasu: (pół szerokości, środek, pół wysokości) drzewa o wysokości 1
  const zap = (K - 2 * Z) / (K - 2 * O.zapas), kadry = uniformArray(O.gatunki.flatMap((g) => O.wysokosci.map((el, i) => new THREE.Vector4(g.a * zap, g.kadry[i][0], g.kadry[i][1] * zap, Math.sin(el * Math.PI / 180))))).setName('torDrzewaKadry');
  D.bufory = [new THREE.StorageBufferAttribute(D.a, 4), new THREE.StorageBufferAttribute(D.b, 4)];      // po wysłaniu na kartę strona ich nie potrzebuje (`tor.oddajKopie`)
  const mA = storage(D.bufory[0], 'vec4', D.a.length / 4).toReadOnly().setName('torDrzewaA'), mB = storage(D.bufory[1], 'vec4', D.b.length / 4).toReadOnly().setName('torDrzewaB');
  const vU = varyingProperty('vec4', 'vDrzUv'), vS = varyingProperty('vec4', 'vDrzStr'), vT = varyingProperty('vec3', 'vDrzTon'), vD = varyingProperty('vec3', 'vDrzOko'), vS0 = varyingProperty('vec3', 'vDrzSlonce'), vE = varyingProperty('vec3', 'vDrzTlo'), vO = varyingProperty('vec2', 'vDrzOs'), cien = cienZMapy(U, cienie);
  // Bez wielu próbek na piksel (opcje grafiki) krycie nie działa i brzeg wycina zwykły próg.
  const prog = uniform(.06).setName('torDrzewaProg').onRenderUpdate(({ renderer }) => ((renderer?.getRenderTarget?.()?.samples ?? 4) > 1 ? .06 : .45));

  mat.positionNode = Fn(() => {
    const t0 = attribute('tor0', 'vec4'), t1 = attribute('tor1', 'vec4'), t2 = attribute('tor2', 'vec4'), t3 = attribute('tor3', 'vec4');
    const nr = vertexIndex.div(uint(6)).toVar(), rog = vertexIndex.mod(uint(6)).toVar(), wynik = vec3(t0.xyz).toVar();
    If(float(nr).lessThan(t2.y), () => {
      const i = uint(t2.x.add(.5)).add(nr).toVar(), A = vec4(0).toVar(), B = vec4(0).toVar(); A.assign(mA.element(i)); B.assign(mB.element(i));
      const h = A.w, W = ustawienie(U, A.xyz, vec3(0, 0, 1), { t0, t1, t3 }), P0 = vec3(0).toVar(); P0.assign(W.poz);
      const ku = vec3(0).toVar(); ku.assign(U.oko.sub(P0).sub(vec3(0, 0, h.mul(.5)))); const odl = float(0).toVar(); odl.assign(length(ku));
      // całe drzewo znika w pasie progu, zanim piksele przęsła przejdą na średni model z żywopłotem
      If(odl.lessThan(t1.w.mul(B.w.sub(.5).mul(2).mul(U.pas).add(1))), () => {
        const d = vec3(0).toVar(); d.assign(ku.div(odl)); const prawo = vec3(0).toVar(), gora = vec3(0).toVar(); prawo.assign(normalize(vec3(d.y.negate(), d.x, 0).add(vec3(1e-5, 0, 0)))); gora.assign(cross(d, prawo));
        const gat = float(0).toVar(); gat.assign(floor(B.y)); const el = float(0).toVar(); el.assign(float(Math.PI / 2).sub(acos(clamp(d.z, 0, 1))).mul(180 / Math.PI));
        const ie = float(0).toVar(); ie.assign(clamp(floor(select(el.lessThan(30), el.div(30), el.sub(30).div(35).add(1)).add(.5).add(B.w.sub(.5).mul(.5))), 0, 2));
        const strona = float(0).toVar(); strona.assign(fract(atan(d.y, d.x).sub(t0.w).div(2 * Math.PI).sub(fract(B.y)).add(2)).mul(O.strony));
        const kadr = vec4(0).toVar(); kadr.assign(kadry.element(int(gat.mul(O.wysokosci.length).add(ie).add(.5))));
        const r = float(rog), cx = step(.5, r).mul(step(r, 2.5)).add(step(3.5, r).mul(step(r, 4.5))).mul(2).sub(1).toVar(), cy = step(1.5, r).mul(step(r, 2.5)).add(step(3.5, r)).mul(2).sub(1).toVar();
        const sz = B.x, pion = float(0).toVar(); pion.assign(mix(h, sz, kadr.w));
        wynik.assign(P0.add(d.mul(min(h, sz).mul(.16))).add(prawo.mul(cx.mul(kadr.x).mul(sz))).add(gora.mul(kadr.y.add(cy.mul(kadr.z)).mul(pion))));
        const kol = mod(gat, O.kolumny), wiersz = floor(gat.div(O.kolumny)).mul(O.wysokosci.length).add(ie).toVar(), k0 = floor(strona).toVar();
        vU.assign(vec4(mix(Z / K, 1 - Z / K, cx.mul(.5).add(.5)), mix(1 - Z / K, Z / K, cy.mul(.5).add(.5)), wiersz, smoothstep(.22, .78, strona.sub(k0))));
        vS.assign(vec4(kol.mul(O.strony).add(mod(k0, O.strony)), kol.mul(O.strony).add(mod(k0.add(1), O.strony)), t3.w.add(.5).div(8).floor().mod(16), 0));
        vT.assign(vec3(floor(B.z.div(65536)), mod(floor(B.z.div(256)), 256), mod(B.z, 256)).div(127.5)); vD.assign(d); vO.assign(W.os);
        // Cień toru w koronie i w połowie pnia: niżej drzewo stoi w cieniu sąsiadów, ale nigdy w zupełnej ciemności.
        const m = vec3(A.x.add(t2.w), A.y, A.z.add(t0.z).sub(Z_TORU)).toVar(), sl = vec3(0).toVar(), tlo = vec3(0).toVar();
        If(vS.z.lessThan(.5), () => {
          const S = float(0).toVar(); S.assign(cien(t2.z, vec3(m.xy, m.z.add(h.mul(select(cy.greaterThan(0), float(1), float(.55))))))); S.assign(select(cy.greaterThan(0), mix(W_.wCieniu, 1, S), S.mul(.5).add(.5)));
          sl.assign(vec3(1, .97, .925).mul(S));
        }).Else(() => {
          const z0 = int(vS.z.sub(.5)).mul(LINIE_TUNELU).toVar(), p = vec2(m.y, m.z.add(h.mul(.6))).toVar(); tlo.assign(U.linie.tlo.element(int(vS.z.sub(.5))).rgb);
          Loop(U.linie.ile, ({ i: j }) => {
            const a = U.linie.a.element(z0.add(j)).toVar(), b = U.linie.b.element(z0.add(j)).toVar(), c = U.linie.c.element(z0.add(j)).toVar(), q = a.xy.sub(p).toVar(), dl = max(length(q), 1).toVar(), e1 = m.x.sub(c.x).add(c.y), e2 = m.x.sub(c.x).sub(c.y);
            const odc = select(c.y.greaterThan(9e5), float(1), e1.div(sqrt(e1.mul(e1).add(dl.mul(dl)))).sub(e2.div(sqrt(e2.mul(e2).add(dl.mul(dl))))).mul(.5)), kuD = select(dot(a.zw, a.zw).greaterThan(.1), max(dot(a.zw, q.div(dl)).negate(), 0), float(.64)), g = dl.mul(max(c.w, 0));
            tlo.addAssign(b.rgb.mul(b.w).mul(kuD).mul(q.y.div(dl).mul(.3).add(.45)).mul(odc).div(max(dl, b.w.mul(.55)).mul(2)).div(g.mul(g).add(1)));
          });
          tlo.mulAssign(W_.tunel);
        });
        vS0.assign(sl); vE.assign(tlo);
      });
    });
    return wynik;
  })();

  mat.colorNode = Fn(() => {
    const P = pozycjaWzglOka().toVar(), siatka = vec2(1 / kolumn, 1 / wiersze), u0 = vec2(vS.x.add(vU.x), vU.z.add(vU.y)).mul(siatka).toVar(), u1 = vec2(vS.y.add(vU.x), vU.z.add(vU.y)).mul(siatka).toVar(), w = vU.w;
    const tB = texture(D.barwa, vec2(0)), tK = texture(D.ksztalt, vec2(0)), pr = (t, u) => t.sample(u).bias(W_.ostrosc);
    const c0 = vec4(0).toVar(), c1 = vec4(0).toVar(), n0 = vec2(0).toVar(), n1 = vec2(0).toVar(); c0.assign(pr(tB, u0)); c1.assign(pr(tB, u1)); n0.assign(pr(tK, u0).rg); n1.assign(pr(tK, u1).rg);
    const a = float(0).toVar(); a.assign(mix(c0.a, c1.a, w)); const alfa = float(0).toVar(); alfa.assign(clamp(a.sub(.5).div(max(fwidth(a), .34)).add(.5), 0, 1)); Discard(alfa.lessThan(prog));
    const q = w.mul(c1.a.add(.01)).div(mix(c0.a, c1.a, w).add(.01)).toVar(), barwa = vec3(0).toVar(); barwa.assign(pow(mix(c0.rgb, c1.rgb, q), vec3(2.2)).mul(vT));
    const xy = mix(n0, n1, q).mul(2).sub(1).toVar(), d = normalize(vD).toVar(), prawo = normalize(vec3(d.y.negate(), d.x, 0)).toVar(), gora = cross(d, prawo).toVar(), N = vec3(0).toVar();
    N.assign(normalize(prawo.mul(xy.x).add(gora.mul(xy.y)).add(d.mul(sqrt(max(float(1).sub(dot(xy, xy)), .02))))));
    const L = vec3(slonce).toVar(), E = vec3(0).toVar(); E.assign(vE);
    If(vS.z.lessThan(.5), () => {
      const wid = vec3(0).toVar(); wid.assign(widocznoscSlonca3D(P)); const lum = dot(wid, vec3(.2126, .7152, .0722)), os = vO, nT = vec3(dot(N.xy, os), N.y.mul(os.x).sub(N.x.mul(os.y)), N.z), nl = max(dot(N, L).add(.18).div(1.18), 0);
      E.assign(wid.mul(vS0).mul(nl.mul(.8).mul(W_.slonce).add(max(dot(d, L).negate(), 0).mul(W_.przeswit)).add(.05))
        .add(zeZrodel(vec3(.84, .92, 1).mul(lum.mul(.17)).mul(max(dot(nT, vec3(-.351, .802, .481)).mul(.7).add(.3), 0)).add(swiatloPlanety(P, N)).add(wid.mul(vec3(.046, .044, .040))), posrednieRingu(P, N, float(1), wid, .8))
          .add(vec3(...W_.okna).mul(zeZrodel(1, .55))).mul(W_.otoczenie)));
    });
    E.addAssign(swiatloRingu().walka(N, P));
    return vec4(max(barwa.mul(E), vec3(0)), alfa);
  })();
  return mat;
}
