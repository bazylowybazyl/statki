// NOWA GRA (krok 1, 2026-12-13): obraz okrętów na szkielecie w Core3D — kopia `dema/statki-szkielet/obraz/partia.js` (demo zostaje
// bez zmian, ocenia w nim użytkownik). Zmiany względem dema opisane w `src/3d/okretySzkielet/obrazOkretow.js` i regule `gra-3d`.
// Demo „okręt na szkielecie z płytami” — OBRAZ PŁYT I CZĘŚCI W PARTIACH (TSL, three r183 WebGPU).
//
// Jedna siatka na okręt (wszystkie materiały GLB; numer materiału w atrybucie `obj`, parametry PBR w tablicy uniformów). Wierzchołek: pozycja spoczynkowa (rama P0),
// normalna, barwa (unorm8), identyfikator obiektu (`obj`), wagi skórowania do 6 punktów mocowania (`skinA`, `skinB`
// unorm8). Pozy obiektów w JEDNYM buforze storage (`StorageBufferAttribute`, 12 × vec4 na obiekt: wiersze R | t, 6 reszt i 3 wektory łuku
// w układzie obiektu) — wspólnym dla wszystkich materiałów; strona wysyła tylko zmieniony zakres obiektów.
// Łuk obraca też normalną. Potem nakładamy reszty szkieletu i pozę bryły.
// Grupa siatek wisi w RAMIE M (macierz grupy = poza ciała głównego, `ramaM`).
// GRA (krok 3, 2026-12-13 — dług „MATERIAŁ NA OKRĘT” z reguły `gra-3d` zdjęty): GRAF RAZ NA RODZAJ. Pozy i rekordy lotu
// WSZYSTKICH okrętów w jednej puli buforów storage (`ZasobyPlyt`: zakres obiektów na okręt, przydział i zwrot w biegu),
// parametry PBR materiałów GLB w puli tablicy (zakres na MODEL), geometria — raz na model (wspólna dla okrętów tego
// modelu). Materiał okrętu to lekka kopia materiału bazowego (`clone()` — te same węzły, ten sam program) z wartościami
// w `material.uniforms` (baza obiektów, baza materiałów, czas lotu, rama obrazu, postacie drgań — węzły
// `uniform().onObjectUpdate`). Okręt dodany w biegu nie buduje grafu ani pipeline'u (ten sam układ atrybutów i program).
// Części ukryte w obrazie (wieże zastąpione modelem broni, `walka/gniazda.js` — `ukryjCzesc`) wypadają z geometrii
// modelu; trafienia fizyki mają swoje dane (`d.glb.trafienia`) bez zmian.
import * as THREE from 'three/webgpu';
import { widokWAtmosferze } from './atmosfera.js';
import { lukPlytyTSL } from './lukPlytyTSL.js';
import { IndeksPlyt } from './indeksPlyt.js';
import { indeksyZlomu, ZlomOkretu } from './zlom.js';
import { Fn, If, attribute, cameraProjectionMatrix, clamp, renderGroup, cross, dFdx, dFdy, positionView, normalView, screenSize, smoothstep, tan, cos, dot, float, hash, int, length, max, min, mix, mx_noise_float, normalGeometry, normalLocal, normalize, positionGeometry, select, sin, storage, uniform, varying, vec3, vec4 } from 'three/tsl';
import { SWIATLO_KADLUBA, klonZHakami, zastosujSwiatloKadluba } from './swiatloKadluba.js';
import { GlebiaKadluba, materialGlebi, niezmiennaPozycja } from './glebiaKadluba.js';
import { LOT_FLOAT, POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { LUK } from '../../okrety-szkielet/plyty/mocowania.js';
import { zUgieciem, uniformyDrganObiektu } from './drganiaTSL.js';
import { naprawTrojkaty } from '../../okrety-szkielet/obraz/naprawaTrojkatow.js';
import { fazaKrawedzi, ukladZFaza, naF16, FAZA_DUZO } from './fazaKrawedzi.js';
import { zbierzZakresy, scalZakresy } from '../zakresyWysylki.js';
import { KLAPY, klapyModelu } from '../../okrety-szkielet/klapy.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { oznaczeniaTN, przemalujZlomiarzy } from './barwyZlomiarzy.js';
import { farbaTN, lakierTN } from './lakierTN.js';
import { odczytajLod, poziomDetalu, odczytajMaske, podpisIndeksu, indeksPosredni } from './lod.js';
import { ZasilanieObrazu, emisjaZasilana, kanalSwiatla } from './zasilanie.js';
import { SzybyOkretu, danePodzialu, rozdzielIndeks, szklaModelu, wydzielSzyby, zasobSzyb } from './szybyOkretu.js';
import { materialSzkla } from '../szklo/szkloTSL.js';
import { SladyOkretu } from './sladyTrafien.js';
import { sasiedziWyrw } from './sasiedziWyrw.js';
import { osloniecieOpraw } from './oprawyGrodzi.js';
import { PulaSladow, skazaBrzegu } from './sladyTrafienTSL.js';
import { rodzajEmisji, emisjaModulu } from './emisjaModulow.js';
import { materialRzazu, stopionyBrzeg } from './zarRzazuTSL.js';
import { zarPoszycia } from './ogienWejscia/zarPoszycia.js';
import { KLASA_SZKLA } from '../../okrety-szkielet/plyty/szklo.js';
import { KawalkiModelu, PulaSzkla, pekniecieTSL, podzielWWorkerze, pozycjaKawalka } from './odlamkiSzyb.js';
import { wyslijGeometrie, zwolnijGeometrie } from '../tsl/kopiaCpu.js';

const VEC4_NA_OBIEKT = POZA_FLOAT / 4;
const VEC4_LOTU = LOT_FLOAT / 4;
const OKNO_LOTU_S = 0.25;
/** Cień płyt w locie (przełącznik strony, wspólny dla okrętów): 0 — wszystkie (jak dotąd), 1 — tylko duże
 *  (rozmiar ≥ `CIEN_DUZE_OD`), 2 — żadne. Tylko pass mapy cienia (`castShadowPositionNode`); obraz bez zmian. */
export const CIEN_LOTU = { tryb: uniform(0), duzeOd: uniform(30) };
/** Numer obiektu i materiału w jednym atrybucie `obj` (float32, dokładny do 2²⁴): obiekt + materiał · OBJ_MAT. */
export const OBJ_MAT = 8192;
/**
 * ZRÓŻNICOWANIE PŁYT (nowy wygląd kadłuba, 2026-12-14; uniformy — × `SWIATLO_KADLUBA.nowy`, dawny = 1): z haszu numeru
 * obiektu (płyta, część) — chropowatość × 0,7–1,25, jasność × 0,9–1,08, odchylenie normalnej ≤ ~1° (odblask Słońca
 * przeskakuje płyta po płycie), faktura chropowatości i zabrudzeń z szumu 3D w pozycji SPOCZYNKOWEJ (trzyma się blachy
 * przy gięciu i w locie); `chrop` — ogólny mnożnik chropowatości GLB (gładszy lakier: pancerz 0,5 → ~0,36, stal 0,48 → ~0,34).
 */
export const PLYTY_WYGLAD = Object.freeze({
  // FAZA KRAWĘDZI (`fazaKrawedzi.js`): szerokość pasa [j.], kąt normalnej na samej krawędzi [rad], siła, przetarcie lakieru
  faza: uniform(0.9), fazaMax: uniform(3.0), fazaPx: uniform(2.0), fazaKat: uniform(0.7), fazaSila: uniform(1), fazaPrzetarcie: uniform(0.35),
  sila: uniform(1), chrop: uniform(0.8), normalna: uniform(0.018), faktura: uniform(0.15), brud: uniform(0.05), skalaFaktury: uniform(0.07)
});
/** Wektory PBR na materiał GLB w puli: barwa + metal, emisja + chropowatość, flagi (lampa, kanał, moduł, lakier TN). */
export const WEKTORY_NA_MATERIAL = 3;
/** Pojemność pul: obiekty płyt wszystkich okrętów (Iron Skull ~4300, Atlas ~2150) i wektory PBR (2 na materiał GLB). */
export const PULA_PLYT = Object.freeze({ obiekty: 131072, wektoryPbr: 12288 });

// wartość okrętu z `material.uniforms` rysowanego OBIEKTU (graf wspólny). AGENT: z `object.material`, nie z `material`
// ramki — w passie mapy cienia three podmienia materiał na wspólny materiał cienia (bez `uniforms`): wartości spadały do
// zera i cień każdego okrętu poza pierwszym (i płyt w locie) liczył się z cudzych danych puli.
export const wartoscObiektu = (klucz, init) => ({ object, material }) => (object?.material?.uniforms ?? material?.uniforms)?.[klucz]?.value ?? init;
const zObiektu = (klucz, init, typ) => uniform(init, typ).onObjectUpdate(wartoscObiektu(klucz, init));

/**
 * Pule GPU płyt wszystkich okrętów (jedna na świat obrazu) + materiał bazowy (graf raz) + geometria raz na model.
 */
export class ZasobyPlyt {
  constructor({ obiekty = PULA_PLYT.obiekty, wektoryPbr = PULA_PLYT.wektoryPbr, envMap = null, envMapIntensity = 1, envMapNowy = null, nowyWyglad = false, slonce = null } = {}) {
    /** Nowy wygląd kadłuba (hak światła, cień ciał, faza, zróżnicowanie, emisja dnia) — tylko gra; dema: materiał jak dawniej. */
    this.nowyWyglad = !!nowyWyglad;
    /** Kierunek światła Słońca gry (Vector3 strony, ten sam co światło kadłubów) — odblask na szybach. */
    this.slonce = slonce || new THREE.Vector3(0, 0, 1);
    this.cap = obiekty;
    this.atrPoz = new THREE.StorageBufferAttribute(new Float32Array(obiekty * POZA_FLOAT), 4);
    this.atrPoz.name = 'statkiSzkielet/pozy (pula)';
    this.wezelPoz = storage(this.atrPoz, 'vec4', obiekty * VEC4_NA_OBIEKT).toReadOnly().setName('pozyPlyt');
    this.atrLot = new THREE.StorageBufferAttribute(new Float32Array(obiekty * LOT_FLOAT), 4);
    this.atrLot.name = 'statkiSzkielet/lot (pula)';
    this.wezelLot = storage(this.atrLot, 'vec4', obiekty * VEC4_LOTU).toReadOnly().setName('lotPlyt');
    // zawiasy klap z pancerza (`okrety-szkielet/klapy.js`): 2 × vec4 na obiekt, pisane raz na okręt; tylko gra
    this.atrZaw = this.nowyWyglad ? new THREE.StorageBufferAttribute(new Float32Array(obiekty * 8), 4) : null;
    if (this.atrZaw) this.atrZaw.name = 'statkiSzkielet/zawiasy (pula)';
    this.wezelZaw = this.atrZaw && storage(this.atrZaw, 'vec4', obiekty * 2).toReadOnly().setName('zawiasyPlyt');
    this.atrPbr = new THREE.StorageBufferAttribute(new Float32Array(wektoryPbr * 4), 4);
    this.atrPbr.name = 'statkiSzkielet/pbr (pula)';
    this.wezelPbr = storage(this.atrPbr, 'vec4', wektoryPbr).toReadOnly().setName('pbrPlyt');
    this.capPbr = wektoryPbr; this.nPbr = 0;
    this.wolne = [[0, obiekty]];           // wolne zakresy obiektów [start, ile] (przydział pierwszy pasujący)
    this.pbrModelu = new Map();            // klucz modelu → { baza, emisyjne }
    this.geometrie = new Map();            // klucz modelu → { geo, naprawa }
    // węzły wartości okrętu (graf wspólny)
    this.u = {
      kadlub: uniform(0).onObjectUpdate(({ object }) => object?.userData?.bezOdlamkow ? 1 : 0),
      bazaOb: zObiektu('bazaOb', 0), bazaMat: zObiektu('bazaMat', 0), t: zObiektu('t', 0),
      rmT: zObiektu('rmT', new THREE.Matrix3()), pm: zObiektu('pm', new THREE.Vector3()), klapy: zObiektu('klapy', new THREE.Vector2()),
      zar: zObiektu('zar', new THREE.Vector4(0, 0, 0, 0)), ogien: zObiektu('ogien', new THREE.Vector4(0, 0, 1, 1)), swiatloOgnia: zObiektu('swiatloOgnia', new THREE.Vector3(1.5, 0.55, 0.6)), osmalenie: zObiektu('osmalenie', 0),      // żar poszycia przy wejściu w atmosferę
      bazaSzkla: zObiektu('bazaSzkla', -1), naglowki: zObiektu('naglowki', 0), bazaKaw: zObiektu('bazaKaw', 0)   // podział szyb (`odlamkiSzyb.js`)
    };
    this.drg = uniformyDrganObiektu();
    // DWA materiały bazowe na JEDNYM grafie (hak światła kadłuba — `swiatloKadluba.js`): dawny (mapa otoczenia dema)
    // i nowy (mapa „kosmos”); mapa otoczenia jest w kluczu programu, więc przełącznik „Kadłub” podmienia materiał siatki
    // (oba w rozgrzewce), resztę różnic robią uniformy. Bez `envMapNowy` — oba z tą samą mapą. Bez nowego wyglądu (dema) —
    // jeden materiał, graf jak przed zmianą (bez haka).
    this.slady = this.nowyWyglad ? new PulaSladow(obiekty) : null;
    const mb = this._materialBazowy();
    /** Przebieg głębi z bliska (`glebiaKadluba.js`), tylko gra. Rusza, gdy rozgrzewka skończy jego pipeline'y. */
    this.materialGlebi = this.nowyWyglad ? materialGlebi(niezmiennaPozycja(mb).positionNode) : null;
    this.materialGlebiDziur = this.nowyWyglad ? materialGlebi(mb.positionNode, this._dziuryWGlebi()) : null;
    this.glebiaGotowa = false;
    if (this.nowyWyglad) {
      this.materialDawny = zastosujSwiatloKadluba(mb, { tag: 'plyty', flagaLampy: this.flagaLampy, maskaKrawedzi: this.maskaKrawedzi,
        grodz: this.grodz, brzegWyrwy: this.brzegWyrwy, osobneMapy: true });
      if (envMap) { this.materialDawny.envMap = envMap; this.materialDawny.envMapIntensity = envMapIntensity; }
      this.material = klonZHakami(this.materialDawny);
      this.material.name = 'statkiSzkielet/plyty (nowy)';
      const envN = envMapNowy || envMap;
      if (envN) { this.material.envMap = envN; this.material.envMapIntensity = envMapIntensity; }
    } else {
      if (envMap) { mb.envMap = envMap; mb.envMapIntensity = envMapIntensity; }
      this.material = this.materialDawny = mb;
    }
    /** Wygląd kadłuba: true — nowy (materiał `material`), false — dawny (`materialDawny`). */
    this.nowy = this.nowyWyglad;
    this.licz = { przydzialy: 0, zwroty: 0, uzyte: 0 };
  }

  /** Zakres `n` obiektów w puli → początek albo −1 (pula pełna). */
  przydziel(n) {
    for (let i = 0; i < this.wolne.length; i++) {
      const w = this.wolne[i];
      if (w[1] < n) continue;
      const s = w[0];
      w[0] += n; w[1] -= n;
      if (w[1] === 0) this.wolne.splice(i, 1);
      this.licz.przydzialy++; this.licz.uzyte += n;
      return s;
    }
    return -1;
  }
  /** Zwrot zakresu (scalanie sąsiednich). */
  zwolnij(s, n) {
    this.wolne.push([s, n]);
    this.wolne.sort((a, b) => a[0] - b[0]);
    for (let i = this.wolne.length - 2; i >= 0; i--) {
      const a = this.wolne[i], b = this.wolne[i + 1];
      if (a[0] + a[1] === b[0]) { a[1] += b[1]; this.wolne.splice(i + 1, 1); }
    }
    this.licz.zwroty++; this.licz.uzyte -= n;
  }

  /** Parametry PBR materiałów GLB modelu w puli (raz na model) → baza (indeks wektora). */
  pbrDla(klucz, partie, szkla = null, moduly = null) {
    let p = this.pbrModelu.get(klucz);
    if (p) return p;
    // lampki Marsa dzielą materiał z ramkami dysz: własny wpis za materiałami modelu (numery materiałów zgodne z plikami LOD)
    const dysze = partie.findIndex((P) => nazwaSwiecenia(P.material?.name || '') !== (P.material?.name || ''));
    const wpisy = dysze < 0 ? partie : [...partie, { material: { ...partie[dysze].material, name: nazwaSwiecenia(partie[dysze].material.name) } }];
    const baza = this.nPbr, n = wpisy.length * WEKTORY_NA_MATERIAL;
    if (baza + n > this.capPbr) throw new Error(`płyty: pula PBR pełna (${this.capPbr})`);
    const A = this.atrPbr.array, emisyjne = [];
    const zlomiarze = this.nowyWyglad && MODELE_SZKIELETU[klucz]?.zlomiarze;
    wpisy.forEach((P, m) => {
      const gm = zlomiarze ? przemalujZlomiarzy(P.material) : P.material, pbr = gm.pbrMetallicRoughness || {};
      const bc = pbr.baseColorFactor || [0.6, 0.6, 0.6, 1];
      const em = gm.emissiveFactor || [0, 0, 0];
      const es = gm.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
      // trzeci wektor: x — emisja „lampy / okna” (przygasza się w pełnym słońcu — `emisjaDzien`, nowy wygląd; żar nie)
      const lampa = LAMPY_MATERIALY[gm.name] ? 1 : 0;
      const modul = moduly && this.nowyWyglad ? rodzajEmisji(moduly, P) : 0;
      const lakier = this.nowyWyglad && farbaTN(klucz, gm.name) ? 1 : 0;
      A.set([bc[0], bc[1], bc[2], pbr.metallicFactor ?? 0, em[0] * es, em[1] * es, em[2] * es, pbr.roughnessFactor ?? 0.6, lampa, kanalSwiatla(gm.name, klucz), modul, lakier], (baza + m * WEKTORY_NA_MATERIAL) * 4);
      emisyjne.push(em[0] + em[1] + em[2] > 0);
      // szyba: barwa = odcień, metal = przydymienie, dalej chropowatość, siła i sufit odbicia (`_materialSzyb`)
      const sz = szkla?.[m];
      if (sz) A.set([...sz.odcien, sz.przydymienie, 0, 0, 0, sz.chropowatosc, 0, 0, sz.sila, sz.sufit], (baza + m * WEKTORY_NA_MATERIAL) * 4);
    });
    this.nPbr += n;
    zbierzZakresy(this.atrPbr, baza * 4, n * 4);
    p = { baza, emisyjne, dysze };
    this.pbrModelu.set(klucz, p);
    return p;
  }

  /**
   * Geometria modelu (raz na model; wspólna dla okrętów tego modelu): wszystkie partie GLB w jednej siatce, numer
   * materiału w `obj`, naprawa trójkątów, bez trójkątów obiektów `ukryte` (Set indeksów).
   */
  geometria(d, ukryte = null, opcje = {}) {
    const klucz = d.klucz || d.nazwa;
    let g0 = this.geometrie.get(klucz);
    if (g0) return g0;
    const partie = d.glb.partie, nOb = d.M.n;
    if (nOb >= OBJ_MAT) throw new Error(`płyty: ${nOb} obiektów — więcej niż OBJ_MAT (${OBJ_MAT})`);
    const zlomiarze = this.nowyWyglad && MODELE_SZKIELETU[klucz]?.zlomiarze;
    // SZYBY (`szybyOkretu.js`): trójkąty szkła mają własny rysunek — w płytach ich nie ma (null = model bez szkła)
    const szkla = this.nowyWyglad ? szklaModelu(partie) : null;
    const pbr = this.pbrDla(klucz, partie, szkla, d.moduly);
    let nW = 0, nI = 0;
    for (const P of partie) { nW += P.pos.length / 3; nI += (P.idxP0 || P.idx).length; }
    const pos = new Float32Array(nW * 3), nor = new Float32Array(nW * 3), col = new Uint8Array(nW * 4), skA = new Uint8Array(nW * 4), skB = new Uint8Array(nW * 4);
    const obj = new Float32Array(nW), idx = new Uint32Array(nI);
    let w0 = 0, i0 = 0, naklejki = null;
    partie.forEach((P, m) => {
      const n = P.pos.length / 3;
      const naklejka = zlomiarze && oznaczeniaTN(P.material.name);
      if (naklejka) {
        naklejki ??= new Int8Array(nW).fill(-1);    // danePodzialu: −1 zostaje na płycie, 0 wypada także przy zagięciu
        naklejki.fill(0, w0, w0 + n);
      }
      pos.set(P.pos, w0 * 3); nor.set(P.nor, w0 * 3); col.set(P.col, w0 * 4); skA.set(P.skinA, w0 * 4); skB.set(P.skinB, w0 * 4);
      for (let k = 0; k < n; k++) obj[w0 + k] = P.obj[k] + m * OBJ_MAT;
      if (m === pbr.dysze) wydzielLampki(obj.subarray(w0, w0 + n), pbr, d.M.nazwa);
      const I = szkla?.[m] || naklejka ? [] : P.idxP0 || P.idx;
      for (let t = 0; t < I.length; t += 3) {
        if (ukryte && ukryte.has(P.obj[I[t]])) continue;
        idx[i0++] = I[t] + w0; idx[i0++] = I[t + 1] + w0; idx[i0++] = I[t + 2] + w0;
      }
      w0 += n;
    });
    // AGENT: NAPRAWA TRÓJKĄTÓW (zgłoszenie 12-10, `naprawaTrojkatow.js`): rozdarte n-kąty, duplikaty w jednej płaszczyźnie
    // (żar silników na stali), części pod płyty — tylko obraz; dane trafień bez zmian.
    let G = { pos, nor, col, skA, skB, obj, idx: idx.subarray(0, i0) };
    let naprawa = null;
    if (opcje.naprawa !== false) {
      const t0 = performance.now();
      const r = naprawTrojkaty(G, { objMat: OBJ_MAT, emisyjny: (mt) => !!pbr.emisyjne[mt], typ: d.M.typ || null });
      G = r.g; naprawa = { ...r.stat, ms: Math.round(performance.now() - t0) };
    }
    // FAZA KRAWĘDZI (`fazaKrawedzi.js`, runda 3): geometria startuje z indeksem i fazą „daleko” (FAZA_DUZO) — bez pracy
    // na wątku strony; worker (`faza.worker.js`) liczy twarde krawędzie i układ, w którym rozindeksowane są TYLKO trójkąty
    // z twardą krawędzią (reszta w indeksie), a strona podmienia geometrię modelu w siatkach (ten sam układ atrybutów —
    // ten sam pipeline; stara geometria zwolniona). Bez Workera (testy w Node) — od razu. Bez nowego wyglądu (dema) — bez fazy.
    const nV = G.pos.length / 3;
    const g = nowaGeometria(G, null);
    const zlom = this.nowyWyglad ? indeksyZlomu(g, nOb, OBJ_MAT) : null;
    let T = d.glb.trafienia?.zagiete ? d.glb.trafienia : null;
    if (T && naklejki) T = danePodzialu(T, naklejki, false);
    const S = szkla && wydzielSzyby(partie, szkla, ukryte, OBJ_MAT);
    const podzial = T ? new IndeksPlyt(S ? danePodzialu(T, S.mapa, false) : T, nOb, OBJ_MAT) : null;
    podzial?.ustawGeometrie(g);
    g0 = { geo: g, lod: {}, podzial, naprawa, pbr, lampy: lampyModelu(partie, ukryte, d.M.nazwa, d.obrys), faza: null, siatki: new Set() };
    if (this.slady && d.glb.trafienia?.aabb) g0.wyrwy = sasiedziWyrw(d.M, d.glb.trafienia.aabb);
    if (this.slady && d.oprawy) osloniecieOpraw(d);
    if (zlom) { g0.zlom = zlom; g0.odlamki = new Set(); }
    if (S) {
      g0.szkla = szkla; g0.szyby = zasobSzyb(nowaGeometria(S.G, null), T && danePodzialu(T, S.mapa, true), nOb, OBJ_MAT);
      if (!opcje.lod) this._podzielSzyby(g0.szyby, S.G, d.M, nOb);
    }
    // Indeks sprzed zmian podziału jest potrzebny tylko do nadejścia maski z pliku.
    if (this.nowyWyglad || opcje.lod) {
      g0.indeksLod = G.idx;
      g0.podpis = podpisIndeksu(G.idx);
    }
    if (this.nowyWyglad && opcje.faza !== false) {
      g0.faza = { wierzcholkiZrodla: nV, msWatekStrony: 0, msWorker: null, gotowa: false };
      const t0 = performance.now();
      const zrodlo = { pos: G.pos, nor: G.nor, col: G.col, skA: G.skA, skB: G.skB, obj: G.obj, idx: G.idx };
      if (opcje.fazaWorker !== false && typeof Worker !== 'undefined') fazaWWorkerze(zrodlo, (U, stat) => this._podmienGeometrie(g0, U, stat));
      else {
        const F = fazaKrawedzi(zrodlo.pos, zrodlo.nor, zrodlo.idx, { f32: false });
        this._podmienGeometrie(g0, ukladZFaza(zrodlo, F), F.stat);
      }
      g0.faza.msWatekStrony = Math.round(performance.now() - t0);
    }
    this.geometrie.set(klucz, g0);
    return g0;
  }

  /** LOD 0,5 współdzieli wszystkie atrybuty LOD 0. LOD 1 i 2 mają własne wierzchołki. */
  dodajLod(d, poziom, ab) {
    const g0 = this.geometrie.get(d.klucz);
    if (poziom === 0.5) {
      const maska = odczytajMaske(ab, d, g0.podpis, g0.indeksLod.length / 3);
      g0.lod[0.5] = geometriaPosrednia(g0.geo, g0.indeksLod, maska);
      g0.maska = maska;
      g0.indeksLod = null;
      return;
    }
    const dane = odczytajLod(ab, d, OBJ_MAT);
    if (g0.pbr.dysze >= 0) wydzielLampki(dane.obj, g0.pbr, d.M.nazwa);
    // szyby z LOD do własnego rysunku; na LOD 2 (kilkadziesiąt pikseli) wypadają i wnętrze widać wprost
    const podzielony = g0.szkla ? rozdzielIndeks(dane.idx, dane.obj, g0.szkla, OBJ_MAT) : null;
    if (podzielony) dane.idx = podzielony.reszta;
    const g = nowaGeometria(dane, null);
    if (podzielony?.szyby.length && poziom === 1) g0.szyby.lod[1] = nowaGeometria({ ...dane, idx: podzielony.szyby }, null);
    g.userData.zapasLod = dane.zapas;
    g0.lod[poziom] = g;
  }

  /** Faza zmienia numery wierzchołków, ale zachowuje kolejność trójkątów. Maska może przyjść przed nią albo po niej. */
  _podmienGeometrie(g0, U, stat) {
    const t0 = performance.now();
    const stara = g0.geo, g = nowaGeometria(U, U.faza);
    if (g0.zlom) {
      g0.zlom = indeksyZlomu(g, g0.zlom.pelny.triStart.length - 1, OBJ_MAT);
      if (g0.pulaZlomu) {
        for (const kopia of g0.pulaZlomu) kopia.dispose();
        g0.pulaZlomu.length = 0;
      }
      if (g0.pulaKopii) g0.pulaKopii.length = 0;
    }
    g0.podzial?.ustawGeometrie(g);
    if (g0.zlom) for (const z of g0.odlamki) z.podmienGeometrie(g);
    g0.geo = g;
    const pol = g0.lod[0.5];
    if (pol) g0.lod[0.5] = geometriaPosrednia(g, U.idx, g0.maska);
    else if (g0.indeksLod) g0.indeksLod = U.idx;
    for (const s of g0.siatki) {
      if (s.geometry === stara) s.geometry = g;
      else if (pol && s.geometry === pol) s.geometry = g0.lod[0.5];
    }
    pol?.dispose();
    if (stara !== g) stara.dispose();
    Object.assign(g0.faza, stat, { gotowa: true, msPodmiany: Math.round(performance.now() - t0) });
  }

  /**
   * PAMIĘĆ STRONY: geometrie modeli leżą na karcie, więc strona oddaje swoje kopie (ok. 440 MB na dwanaście modeli). Zostają indeks płyt,
   * który `IndeksPlyt` przestawia przy uszkodzeniach, i indeksy złomu. Modele, których nikt jeszcze nie rysował, idą na kartę tutaj:
   * okręt dodany w biegu nie wysyła wtedy kilkudziesięciu MB w swojej pierwszej klatce. Wołać po `dodajLod`. `ile` — najwyżej tyle modeli.
   * → { bajty, czeka } — `czeka`: modele, którym worker jeszcze liczy fazę krawędzi (podmienia całą geometrię).
   */
  oddajKopie(renderer, ile = Infinity) {
    let bajty = 0, czeka = 0;
    for (const g0 of this.geometrie.values()) {
      if (g0.naKarcie) continue;
      if ((g0.faza && !g0.faza.gotowa) || ile <= 0) { czeka++; continue; }
      const S = g0.szyby, lista = [g0.geo, g0.lod[0.5], g0.lod[1], g0.lod[2], S?.geo, S?.lod[1]];
      if (!lista.every((g) => !g || wyslijGeometrie(renderer, g))) { czeka++; continue; }
      for (const g of lista) bajty += zwolnijGeometrie(renderer, g, g === g0.geo && g0.podzial || g === S?.geo && S?.podzial ? ['index'] : []);
      g0.indeksLod = null;          // czekał na maskę LOD 0,5, której model nie ma
      g0.naKarcie = true; ile--;
    }
    return { bajty, czeka };
  }

  /** Ściana zakrzepłego metalu po cięciu wiązką (`ranyCiecia.js`): jeden materiał na wszystkie rany. */
  get materialRzazu() { return this._rzaz ||= materialRzazu(this.slady.czas, this.slonce); }

  /** Punkty podziału i kawałki szyb wszystkich modeli (`odlamkiSzyb.js`), tworzone przy pierwszym szkle. */
  get pulaSzkla() { return this._pulaSzkla ||= new PulaSzkla(); }

  /** Tafle, które się tłuką (klasa `szyba`), pocięte na odłamki w workerze; do wyniku stłuczona szyba po prostu znika. */
  _podzielSzyby(zasob, G, M, nOb) {
    const tylko = Uint8Array.from({ length: nOb }, (_, o) => (M.klasa?.[o] === KLASA_SZKLA ? 1 : 0));
    if (!tylko.includes(1)) return;
    podzielWWorkerze({ G: { pos: G.pos, nor: G.nor, skA: G.skA, skB: G.skB, obj: G.obj, idx: G.idx }, nOb, objMat: OBJ_MAT, tylko }, (R) => {
      const K = new KawalkiModelu(R, this.pulaSzkla);
      if (K.baza < 0) { console.warn('[szyby] pula podziałów pełna — model bez odłamków'); return; }
      zasob.kawalki = K;
      for (const s of zasob.okrety) s.podepnijKawalki();
    });
  }

  /** Szkło okrętów: graf raz, przy pierwszym modelu z szybami; liczby rodzaju szkła z puli PBR, ruch jak płyty. */
  get materialSzyb() {
    return this._szyby ||= this._szklo('statkiSzkielet/szyby', this._pozycja(false), pekniecieTSL(this, OBJ_MAT));
  }

  /** To samo szkło na kawałkach stłuczonych tafli. */
  get materialKawalkow() {
    return this._kawalki ||= this._szklo('statkiSzkielet/odłamki szyb', pozycjaKawalka(this, OBJ_MAT), pekniecieTSL(this, OBJ_MAT, true));
  }

  _szklo(nazwa, pozycja, pekniecie) {
    const mat = int(attribute('obj', 'float')).div(OBJ_MAT).mul(WEKTORY_NA_MATERIAL).add(int(this.u.bazaMat));
    const v = (i, nazwa) => varying(this.wezelPbr.element(mat.add(i)), nazwa).setInterpolation('flat');
    const a = v(0, 'vSzybaA'), b = v(1, 'vSzybaB'), c = v(2, 'vSzybaC');
    const m = materialSzkla({ nazwa, L: uniform(this.slonce).setGroup(renderGroup),
      odcien: a.xyz, przydymienie: a.w, chropowatosc: b.w, sila: c.z, sufit: c.w, pekniecie, widok: widokWAtmosferze });
    m.positionNode = pozycja;
    m.uniforms = {};
    return m;
  }

  /** Materiał bazowy płyt: parametry PBR z puli po numerze materiału (etap wierzchołków), poza z puli obiektów. */
  _materialBazowy() {
    const m = this.nowyWyglad ? new THREE.MeshPhysicalNodeMaterial() : new THREE.MeshStandardNodeMaterial();
    m.name = 'statkiSzkielet/plyty';
    m.side = THREE.DoubleSide;     // części otwarte (wyloty dysz, spody skrzynek) — jak `doubleSided` w GLB
    m.map = null; m.alphaMap = null;
    // AGENT: przy MSAA środek piksela może leżeć daleko poza wąskim trójkątem złomu.
    // Uproszczony obrys łączy narożniki różnych materiałów. Ekstrapolacja PBR (np. lampy
    // i stali) daje wtedy tysiące jednostek HDR. Jeden materiał na trójkąt, kolor
    // wierzchołków próbkowany wewnątrz pokrytej części piksela.
    const kolor = varying(attribute('color', 'vec4'), 'vPlytaKolor').setInterpolation('perspective', 'centroid');
    const mat = int(attribute('obj', 'float')).div(OBJ_MAT).add(int(this.u.bazaMat.div(WEKTORY_NA_MATERIAL)));
    const a = varying(this.wezelPbr.element(mat.mul(WEKTORY_NA_MATERIAL)), 'vPbrA').setInterpolation('flat');
    const pbr = this.wezelPbr.element(mat.mul(WEKTORY_NA_MATERIAL).add(1));
    const flagi = this.wezelPbr.element(mat.mul(WEKTORY_NA_MATERIAL).add(2));
    const czesc = int(attribute('obj', 'float')).mod(OBJ_MAT);
    const emisja = this.nowyWyglad ? emisjaZasilana(pbr, flagi.y, czesc,
      zObiektu('fazaZasilania', new THREE.Vector4(2, 1, 1, 1)), zObiektu('pradKadluba', new THREE.Vector4(0, 1, 0, 1)),
      zObiektu('pradLamp', new THREE.Vector4(1, 1, 1, 1)), zObiektu('jasnoscOkien', 1)) : pbr;
    const zModulami = this.nowyWyglad ? emisjaModulu(emisja, flagi.z, zObiektu('moduly', new THREE.Vector4(0, 0, 0, -1)),
      this.wezelPoz.element(czesc.add(int(this.u.bazaOb)).mul(VEC4_NA_OBIEKT).add(3)).w) : emisja;
    const b = varying(zModulami, 'vPbrB').setInterpolation('flat');
    m.emissiveNode = b.xyz.mul(kolor.rgb);
    if (!this.nowyWyglad) {
      // graf jak przed nowym wyglądem (dema: `dema/warp-lejek` i inne strony z `SwiatOkretow3D`)
      m.colorNode = vec4(a.xyz.mul(kolor.rgb), 1.0);
      m.metalnessNode = a.w;
      m.roughnessNode = b.w;
    } else {
      // Wiek od oderwania jest niezależny od początku ostatniego odcinka lotu (odbicia, powrót).
      // Przenosimy go w wolnym kanale vPbrC. Ani nowej siatki, ani zapisu na kartę co klatkę.
      const ob = czesc.add(int(this.u.bazaOb));
      const ol = ob.mul(VEC4_LOTU);
      const flaga = this.wezelLot.element(ol.add(1)).w;
      const wiek = this.u.t.sub(this.wezelLot.element(ol.add(3)).w);
      const leci = flaga.equal(1.0);
      const odOderwania = select(leci, max(wiek, 0), float(100));
      // vPbrC.x: −1 lakier TN, 0 reszta, 1 lampa, 2/3 grodź bez lampy / z lampą.
      const grodz = czesc.greaterThanEqual(int(zObiektu('grodzieOd', OBJ_MAT)));
      const lampa = flagi.x.add(select(grodz, 2.0, flagi.w.negate()));
      const rozmiar = this.wezelLot.element(ol.add(4)).w;
      const c = varying(vec4(lampa, odOderwania, select(leci, 1, 0), rozmiar), 'vPbrC').setInterpolation('flat');
      const naGrodzi = select(c.x.greaterThan(1.5), 1.0, 0.0);
      this.flagaLampy = max(c.x, 0).sub(naGrodzi.mul(2));
      this.grodz = naGrodzi.mul(c.z.oneMinus());
      // Po oderwaniu gaśnie zasilanie lamp, okien i dysz. Żar uszkodzenia jest osobny.
      m.emissiveNode = m.emissiveNode.mul(float(1).sub(c.z));
      // Rozmiar w rzucie nie zależy od obrotu blachy. Przy kilku pikselach ostre
      // odbicia i żar pojedynczej krawędzi migały przy każdym obrocie odłamka.
      const pxPlyty = c.w.mul(cameraProjectionMatrix.element(1).y).mul(screenSize.y).mul(0.5).div(max(positionView.z.negate(), 1));
      const drobnyZlom = c.z.mul(float(1).sub(smoothstep(6, 20, pxPlyty))).toVar('drobnyZlom');
      // zróżnicowanie płyt (nowy wygląd): hasz obiektu (etap wierzchołków) i szum w pozycji spoczynkowej
      const W = PLYTY_WYGLAD, k = W.sila.mul(SWIATLO_KADLUBA.nowy);
      const obF = float(int(attribute('obj', 'float')).mod(OBJ_MAT));
      const h = varying(vec4(hash(obF.add(0.5)), hash(obF.add(1931.25)), hash(obF.add(7717.75)), this.slady.adres(czesc)), 'vPlytaHasz').setInterpolation('flat');
      const spocz = varying(positionGeometry, 'vPlytaSpocz');
      const szum = float(mx_noise_float(spocz.mul(W.skalaFaktury))).toVar();
      const szum2 = mx_noise_float(spocz.mul(W.skalaFaktury.mul(3.7)).add(vec3(13.1, 7.7, 3.3)));
      const jasnosc = mix(float(1.0), float(0.9).add(h.x.mul(0.18)).mul(float(1.0).sub(max(szum2, 0.0).mul(W.brud))), k);
      const chrop = mix(float(1.0), W.chrop.mul(float(0.7).add(h.y.mul(0.55))).mul(float(1.0).add(szum.mul(W.faktura))), k);
      // faza krawędzi: maska pasa przy twardej krawędzi (przetarcie: gładszy i jaśniejszy lakier), normalna skręcona ku krawędzi
      const fz = varying(attribute('faza', 'vec4'), 'vFaza');
      // Wąski biały brzeg i przygasająca otoczka. Odległość od twardych krawędzi w geometrii
      // spoczynkowej, więc żar nie przesuwa się po blasze podczas koziołkowania.
      const pix = max(max(length(dFdx(positionView)), length(dFdy(positionView))), 1e-5);
      const pas = clamp(pix.mul(1.18), 0.72, 3.2);
      const brzeg = max(min(fz.x, min(fz.y, fz.z)), 0.0).div(pas);
      const wiekZaru = c.y.div(h.z.mul(1.5).add(3.2));
      const cieplo = clamp(float(1).sub(wiekZaru).add(szum.mul(0.13)).sub(brzeg.mul(0.18)), 0, 1);
      const biel = smoothstep(0.85, 0.99, cieplo);
      const pomarancz = smoothstep(0.27, 0.8, cieplo);
      const zar = mix(vec3(0.62, 0.008, 0.001), vec3(3.25, 0.51, 0.024), pomarancz);
      const maskaZaru = float(1).sub(smoothstep(0, 1.35, brzeg)).mul(smoothstep(0, 0.33, cieplo))
        .mul(float(1).sub(smoothstep(0.78, 1, wiekZaru))).mul(clamp(pas.div(pix), 0, 1))
        .mul(float(1).sub(drobnyZlom));
      const stygnie = smoothstep(0.2, 1.55, c.y).oneMinus();
      m.emissiveNode = m.emissiveNode.add(mix(zar, vec3(7, 5.2, 3.2), biel).mul(maskaZaru).mul(mix(1, stygnie.mul(0.05), this.slady.wl)));
      const rana = this.slady.naPlycie(h.w, spocz, szum, szum2, smoothstep(0, 1.6, brzeg).oneMinus(), c.z, stygnie);
      // dziura w kształcie żaru: piksele w środku znikają, wąski brzeg jest najgorętszy i zostaje osmalony
      const adresD = varying(this.slady.adresDziur(czesc), 'vPlytaDziura').setInterpolation('flat');
      const brzegDziury = this.slady.wytnij(adresD.x, spocz, () => skazaBrzegu(szum, szum2)).toVar('brzegDziury');
      // cięcie gorącą wiązką: gładka szczelina, a przy niej stopiony i świecący brzeg blachy (`walka/rzaz.js`, `zarRzazuTSL.js`)
      const rzaz = this.slady.rzaz(adresD.y, spocz, () => skazaBrzegu(szum, szum2)).toVar('ranaRzazu');
      const stopione = stopionyBrzeg(rzaz, szum, szum2).toVar('stopionyBrzeg'), osmalenie = max(rana.w, stopione.w);
      m.emissiveNode = m.emissiveNode.add(stopione.xyz);
      m.emissiveNode = m.emissiveNode.add(rana.rgb.mul(brzegDziury.mul(1.6).add(1)));
      this.brzegWyrwy = c.z.oneMinus().mul(smoothstep(0.25, 0.85, rana.w)).mul(smoothstep(0, 2, brzeg).oneMinus());
      // Wejście w atmosferę: żar od strony naporu i na brzegach podniesionych klap (`ogienWejscia/zarPoszycia.js`).
      let farbaZaru = null;
      if (this.wezelZaw) {
        const klapa = varying(select(this.wezelZaw.element(ob.mul(2).add(1)).w.greaterThan(0), this.u.klapy.x, 0), 'vKlapaZaru').setInterpolation('flat');
        const Z = zarPoszycia({ zar: this.u.zar, ogien: this.u.ogien, swiatlo: this.u.swiatloOgnia, osmalenie: this.u.osmalenie, spocz, krawedz: fz, klapa, szum, farba: a.xyz.mul(kolor.rgb) });
        m.emissiveNode = m.emissiveNode.add(Z.emisja.mul(float(1).sub(c.z)));
        farbaZaru = mix(Z.farba, vec3(1), c.z);
      }
      const kF = W.fazaSila.mul(SWIATLO_KADLUBA.nowy);
      const maskaFazy = () => {
        // szerokość fazy w px: pas węższy niż ~1 px gaśnie (bez migotania z daleka)
        const w = clamp(pix.mul(W.fazaPx), W.faza, W.fazaMax);
        const wPx = smoothstep(0.7, 1.2, w.div(pix));
        const t = vec3(float(1.0).sub(clamp(fz.xyz.div(w), 0.0, 1.0)));
        return max(t.x, max(t.y, t.z)).mul(wPx).mul(kF);
      };
      const przetarcie = maskaFazy().mul(W.fazaPrzetarcie);
      this.maskaKrawedzi = maskaFazy();
      const lakier = a.xyz.mul(kolor.rgb).mul(jasnosc).mul(float(1.0).add(przetarcie.mul(0.5)));
      const grafit = mix(vec3(1), vec3(0.07, 0.062, 0.056), osmalenie);
      m.colorNode = vec4((farbaZaru ? lakier.mul(farbaZaru) : lakier).mul(grafit), 1.0);
      m.metalnessNode = a.w;
      const chropLakieru = clamp(b.w.mul(chrop).mul(float(1.0).sub(przetarcie)), 0.06, 1.0);
      // zastygły metal na samym brzegu cięcia jest gładki jak spoina, dalej matowa sadza
      m.roughnessNode = mix(max(max(chropLakieru, drobnyZlom.mul(0.7)), osmalenie.mul(0.95)), 0.34, smoothstep(2, 9, rzaz.x).oneMinus());
      m.normalNode = Fn(() => {
        // pochodne PRZED gałęziami (pułapki 15, 29) — jawne zmienne
        const dpx = vec3(0.0).toVar(); dpx.assign(dFdx(positionView));
        const dpy = vec3(0.0).toVar(); dpy.assign(dFdy(positionView));
        const ddx = vec3(0.0).toVar(); ddx.assign(dFdx(fz.xyz));
        const ddy = vec3(0.0).toVar(); ddy.assign(dFdy(fz.xyz));
        const odRany = float(rzaz.x).toVar(), drx = float(dFdx(odRany)).toVar(), dry = float(dFdy(odRany)).toVar();
        const n = vec3(normalView).toVar();
        const pix = max(max(length(dpx), length(dpy)), 1e-5);
        // szerokość pasa: co najmniej `fazaPx` px (z daleka krawędź dalej łapie linię odblasku), najwyżej `fazaMax` j.;
        // dalej (pas węższy niż ~1 px) gaśnie
        const w = clamp(pix.mul(W.fazaPx), W.faza, W.fazaMax).toVar();
        const wPx = smoothstep(0.7, 1.2, w.div(pix));
        // gradient powierzchniowy (Mikkelsen): ∇d = (∂d/∂x (dpy × n) + ∂d/∂y (n × dpx)) / (dpx · (dpy × n))
        const r1 = cross(dpy, n).toVar(), r2 = cross(n, dpx).toVar();
        const det = dpx.dot(r1);
        const detS = det.add(select(det.greaterThanEqual(0.0), float(1e-12), float(-1e-12)));
        const skret = vec3(0.0).toVar();
        for (const c of ['x', 'y', 'z']) {
          const g = r1.mul(ddx[c]).add(r2.mul(ddy[c])).div(detS);
          const gl = length(g);
          const o = g.div(max(gl, 1e-6)).negate();                // ku krawędzi
          const t = float(1.0).sub(clamp(fz[c].div(w), 0.0, 1.0));
          // zaokrąglenie: kąt rośnie ku krawędzi (kwadratowo — miękkie wejście z płaskiej płyty)
          skret.addAssign(o.mul(tan(t.mul(t).mul(W.fazaKat))).mul(select(gl.greaterThan(1e-6), float(1.0), float(0.0))));
        }
        // stopiony brzeg cięcia opływa: ostatnie jednostki blachy zaginają się ku szczelinie
        const gr = r1.mul(drx).add(r2.mul(dry)).div(detS).toVar(), gd = length(gr).toVar();
        const zagiecie = float(1.0).sub(clamp(odRany.div(max(pix.mul(2.0), 5.0)), 0.0, 1.0)).toVar();
        const wal = gr.div(max(gd, 1e-6)).mul(-1.1).mul(zagiecie.mul(zagiecie)).mul(select(gd.greaterThan(1e-6).and(gd.lessThan(2.5)), float(1.0), float(0.0)));
        return normalize(n.add(skret.mul(wPx.mul(kF))).add(wal));
      })();
      const czysta = max(c.x.negate(), 0).mul(osmalenie.oneMinus()).mul(drobnyZlom.oneMinus()).mul(przetarcie.oneMinus());
      const powloka = farbaZaru ? czysta.mul(smoothstep(0.25, 0.95, farbaZaru.g)) : czysta;
      lakierTN(m, spocz, pix, powloka.toVar('lakierTN'));
    }
    m.positionNode = this._pozycja(false);
    m.castShadowPositionNode = this._pozycja(true);
    m.uniforms = {};
    return widokWAtmosferze(m);
  }

  /** Przebieg głębi z tymi samymi dziurami co kadłub (ten sam szum i wzór brzegu, `_materialBazowy`). */
  _dziuryWGlebi() {
    const p = varying(positionGeometry, 'vGlebiaSpocz'), W = PLYTY_WYGLAD;
    const adres = varying(this.slady.adresDziur(int(attribute('obj', 'float')).mod(OBJ_MAT)), 'vGlebiaDziura').setInterpolation('flat');
    const skaza = () => skazaBrzegu(float(mx_noise_float(p.mul(W.skalaFaktury))), mx_noise_float(p.mul(W.skalaFaktury.mul(3.7)).add(vec3(13.1, 7.7, 3.3))));
    return vec4(this.slady.wytnij(adres.x, p, skaza), this.slady.rzaz(adres.y, p, skaza).x, 0, 1);
  }

  // wierzchołek po pozie i wygięciu obiektu (graf wklejany na materiał; węzły pul wspólne)
  _pozycja(cien) {
    const P = this.wezelPoz, U = this.u, drg = this.drg;
    return Fn(() => {
      const ob = int(attribute('obj', 'float')).mod(OBJ_MAT).add(int(U.bazaOb)).toVar();
      const o = ob.mul(VEC4_NA_OBIEKT).toVar();
      const wa = vec4(attribute('skinA', 'vec4')).toVar();
      const wb = vec4(attribute('skinB', 'vec4')).toVar();
      const s = float(max(wa.x.add(wa.y).add(wa.z).add(wa.w).add(wb.x).add(wb.y), 1e-4)).toVar();
      const d = vec3(P.element(o.add(3)).xyz.mul(wa.x)).toVar();
      d.addAssign(P.element(o.add(4)).xyz.mul(wa.y));
      d.addAssign(P.element(o.add(5)).xyz.mul(wa.z));
      d.addAssign(P.element(o.add(6)).xyz.mul(wa.w));
      d.addAssign(P.element(o.add(7)).xyz.mul(wb.x));
      d.addAssign(P.element(o.add(8)).xyz.mul(wb.y));
      const v = vec3(positionGeometry).toVar();
      const r0 = vec4(P.element(o)).toVar(), r1 = vec4(P.element(o.add(1))).toVar(), r2 = vec4(P.element(o.add(2))).toVar();
      const n = vec3(normalGeometry).toVar();
      lukPlytyTSL(P, o, v, n);
      v.addAssign(d.div(s));
      // Klapa: płyta na szkielecie obrócona wokół zawiasu, zanim dostanie pozę. W locie po oderwaniu zawias już nie działa.
      const vk = this.wezelZaw ? vec3(v).toVar() : v, nk = this.wezelZaw ? vec3(n).toVar() : n;
      if (this.wezelZaw) {
        If(U.klapy.x.greaterThan(0.0), () => {
          const za = vec4(this.wezelZaw.element(ob.mul(2))).toVar(), zb = vec4(this.wezelZaw.element(ob.mul(2).add(1))).toVar();
          If(zb.w.greaterThan(0.0), () => {
            // jak `otwarcieKlapy` w klapy.js; faza + 2 oznacza spód kadłuba z własnym otwarciem
            const spodem = za.w.greaterThan(1.5);
            const t = select(spodem, U.klapy.y, U.klapy.x).sub(select(spodem, za.w.sub(2.0), za.w).mul(KLAPY.kolejnosc)).div(1 - KLAPY.kolejnosc).saturate().toVar();
            const kat = t.mul(t).mul(float(3.0).sub(t.mul(2.0))).mul(zb.w).toVar(), c = cos(kat).toVar(), si = sin(kat).toVar();
            const obrocKlape = (r) => r.mul(c).add(cross(zb.xyz, r).mul(si)).add(zb.xyz.mul(dot(zb.xyz, r).mul(c.oneMinus())));
            vk.assign(za.xyz.add(obrocKlape(v.sub(za.xyz))));
            nk.assign(obrocKlape(n));
          });
        });
      }
      const nA = vec3(dot(r0.xyz, nk), dot(r1.xyz, nk), dot(r2.xyz, nk)).toVar();
      const pA0 = vec3(dot(r0.xyz, vk).add(r0.w), dot(r1.xyz, vk).add(r1.w), dot(r2.xyz, vk).add(r2.w));
      // płyta przypięta gnie się z kadłubem — przy odciętej części nie (znacznik w w pierwszej reszty, `plyty.js`)
      const pA = vec3(zUgieciem(pA0, drg, float(1.0).sub(P.element(o.add(3)).w))).toVar();
      // obiekt W LOCIE: p(t) = p0 + v (t − t0), q(t) = obrót o ω (t − t0) · q0 (jak `StanPlyt._wChwili`), wierzchołek
      // Rw (v − środek) + p, do ramy grupy: Rmᵀ (· − pm)
      const L = this.wezelLot, ol = ob.mul(VEC4_LOTU).toVar();
      const L0 = vec4(L.element(ol)).toVar(), L1 = vec4(L.element(ol.add(1))).toVar(), L2 = vec4(L.element(ol.add(2))).toVar();
      const L3 = vec4(L.element(ol.add(3))).toVar(), L4 = vec4(L.element(ol.add(4))).toVar();
      const dt = float(U.t.sub(L0.w)).toVar();
      const pw = vec3(L0.xyz.add(L1.xyz.mul(dt))).toVar();
      const w = vec3(L3.xyz).toVar(), wl = float(length(w)).toVar();
      const a = float(wl.mul(dt).mul(0.5)).toVar();
      const sa = float(select(wl.greaterThan(1e-9), sin(a).div(max(wl, 1e-9)), dt.mul(0.5))).toVar();
      const dw = float(cos(a)).toVar(), dv = vec3(w.mul(sa)).toVar();
      const bw = float(L2.x).toVar(), bv = vec3(L2.yzw).toVar();
      const q = vec4(dw.mul(bw).sub(dot(dv, bv)), dv.mul(bw).add(bv.mul(dw)).add(cross(dv, bv))).toVar();
      const qn = vec4(q.div(max(length(q), 1e-12))).toVar();
      const qw = float(qn.x).toVar(), qv = vec3(qn.yzw).toVar();
      const obroc = (r) => r.add(cross(qv, cross(qv, r).add(r.mul(qw))).mul(2.0));
      const pL = vec3(U.rmT.mul(obroc(v.sub(L4.xyz)).add(pw).sub(U.pm))).toVar();
      const nL = vec3(U.rmT.mul(obroc(n))).toVar();
      const lec = L1.w.greaterThan(0.5).and(L1.w.lessThan(1.5)), rozb = L1.w.greaterThan(1.5);
      // odchylenie normalnej płyty (nowy wygląd, ≤ ~1°): hasz numeru obiektu
      if (this.nowyWyglad) {
        const nT = vec3(hash(float(ob).add(311.5)), hash(float(ob).add(523.25)), hash(float(ob).add(829.75))).sub(0.5).mul(PLYTY_WYGLAD.normalna.mul(PLYTY_WYGLAD.sila).mul(SWIATLO_KADLUBA.nowy).mul(2.0));
        normalLocal.assign(normalize(select(lec, nL, nA).add(nT)));
      } else normalLocal.assign(normalize(select(lec, nL, nA)));
      // rozbity — trójkąty zwinięte do punktu
      // Współdzielony indeks kadłuba. Płytę w locie rysuje wyłącznie osobny indeks złomu.
      // 0,25 — stoi na kadłubie, ale rysuje ją kto inny (dawny silnik pod gondolą, `gondola/silnikiGry.js`)
      const pomin = rozb.or(lec.and(U.kadlub.greaterThan(0.5))).or(L1.w.greaterThan(0.1).and(L1.w.lessThan(0.5)));
      if (!cien) return select(pomin, vec3(0.0), select(lec, pL, pA));
      // pass cienia: płyta w locie bez cienia wg przełącznika (tryb 2 — żadna, tryb 1 — mniejsze niż próg)
      const bezCienia = lec.and(CIEN_LOTU.tryb.greaterThan(1.5).or(CIEN_LOTU.tryb.greaterThan(0.5).and(L4.w.lessThan(CIEN_LOTU.duzeOd))));
      return select(bezCienia.or(pomin), vec3(0.0), select(lec, pL, pA));
    })();
  }

  /** Raz na klatkę, po zapisach wszystkich okrętów: zakresy wysyłki scalone (mniej wywołań writeBuffer). */
  koniecKlatki() {
    scalZakresy(this.atrPoz, POZA_FLOAT * 64);
    scalZakresy(this.atrLot, LOT_FLOAT * 64);
    this.slady?.wyslij();
  }
}

function geometriaPosrednia(pelna, idx, maska) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(pelna.attributes)) g.setAttribute(k, a);
  g.boundingSphere = pelna.boundingSphere;
  g.setIndex(new THREE.BufferAttribute(indeksPosredni(idx, maska), 1));
  return g;
}

/** Geometria płyt z tablic (indeks — Uint32Array); faza — Uint16Array float16 × 4 albo null (cała „daleko”). */
function nowaGeometria(G, faza) {
  const g = new THREE.BufferGeometry();
  const nV = G.pos.length / 3;
  g.setAttribute('position', new THREE.BufferAttribute(G.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(G.nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(G.col, 4, true));
  g.setAttribute('skinA', new THREE.BufferAttribute(G.skA, 4, true));
  g.setAttribute('skinB', new THREE.BufferAttribute(G.skB, 4, true));
  g.setAttribute('obj', new THREE.BufferAttribute(G.obj, 1));
  // atrybut fazy jest w grafie materiału nowego wyglądu — KAŻDA geometria płyt go ma (bez fazy: same `FAZA_DUZO`)
  g.setAttribute('faza', new THREE.Float16BufferAttribute(faza || new Uint16Array(nV * 4).fill(naF16(FAZA_DUZO)), 4));
  g.setIndex(new THREE.BufferAttribute(G.idx instanceof Uint32Array ? G.idx.slice() : Uint32Array.from(G.idx), 1));
  // Sortowanie używa środka geometrii. Kula do odrzucania jest na siatce każdego egzemplarza.
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  return g;
}

// Worker fazy (jeden na stronę, zadania po kolei); wynik → `gotowe(U, stat)` (podmiana geometrii modelu).
let _wFazy = null, _nrFazy = 0;
const _czekaFaza = new Map();
// Osobna funkcja: domknięcie wewnątrz `fazaWWorkerze` trzymałoby do końca gry tablice modelu, od którego zaczął się worker (Atlas: ok. 35 MB).
function wynikFazy(ev) {
  const r = ev.data, c = _czekaFaza.get(r.id);
  if (!c) return;
  _czekaFaza.delete(r.id);
  if (r.blad) { console.warn(`[płyty] faza krawędzi: ${r.blad}`); return; }
  c(r.U, { ...r.stat, msWorker: Math.round(r.ms) });
}
function fazaWWorkerze(z, gotowe) {
  const naWatku = () => { const F = fazaKrawedzi(z.pos, z.nor, z.idx, { f32: false }); gotowe(ukladZFaza(z, F), F.stat); };
  try {
    if (!_wFazy) {
      _wFazy = new Worker(new URL('./faza.worker.js', import.meta.url), { type: 'module', name: 'faza-krawedzi' });
      _wFazy.onmessage = wynikFazy;
    }
    const id = ++_nrFazy;
    _czekaFaza.set(id, gotowe);
    // kopie (strukturalne) — geometria startowa dalej rysuje z tablic strony
    _wFazy.postMessage({ id, G: z });
  } catch (e) {
    console.warn(`[płyty] faza krawędzi bez workera: ${e?.message || e}`);
    naWatku();
  }
}

/**
 * ŚWIATŁA WŁASNE (2026-12-14, runda 2): obiekty materiałów-lamp modelu (`LAMPY_MATERIALY` — emisja z GLB) → lampy:
 * środek i normalna obiektu w pozycji SPOCZYNKOWEJ (rama P0, jak `positionGeometry` płyt), rozmiar (przekątna pudła), barwa
 * z emisji, waga = jasność × rozmiar. Raz na model; najwyżej `LAMPY_NA_MODEL` najmocniejszych (w biegu poza z pozy płyty —
 * `swiatlaWlasne.js`). Czyste (bez three) — test.
 */
export const LAMPY_MATERIALY = Object.freeze({ lampaBiala: 'lampa', okno: 'okno', oknoPirat: 'okno', 'TN • okno_c': 'okno', lampaCzerwona: 'lampa', lampaZielona: 'lampa',
  'Mars • bialy': 'lampa', 'Mars • swietlowka': 'lampa', 'Mars • led': 'lampa', 'Mars • okno': 'okno', 'Mars • lampka': 'okno' });
export const LAMPY_NA_MODEL = 48;
/**
 * Chłodne okna Terra Novy (głównie długie listwy) świecą OBOK lamp okrętu, nie zamiast nich: osobna mała pula na końcu listy, z zapasem
 * na zerwane płyty. Pierwsze są te o największej świecącej powierzchni, bo rozmiar obiektu myli (dwa okienka na końcach wielkiej płyty).
 */
export const CHLODNE_OKNA = 'TN • okno_c', CHLODNE_NA_MODEL = 12;
/** Powierzchnia trójkątów każdego obiektu partii GLB. */
function poleObiektow(P) {
  const I = P.idxP0 || P.idx, p = P.pos, pole = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, o = P.obj[I[t]];
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    pole.set(o, (pole.get(o) || 0) + Math.sqrt(x * x + y * y + z * z) / 2);
  }
  return pole;
}
/**
 * Nazwa świecenia obiektu. Błękit „Mars • lod” to na częściach silnika ramka dyszy (żar), a na reszcie okrętu lampki
 * mostka i burt: `Mars • lampka`. Pozostałe materiały mają tę samą nazwę na każdym obiekcie.
 */
export const nazwaSwiecenia = (material = '', obiekt = '') => (material === 'Mars • lod' && !obiekt.startsWith('czesc__silnik') ? 'Mars • lampka' : material);
/** Obiekty `obj` (obiekt + materiał · OBJ_MAT) z lampkami w materiale dysz → wpis PBR lampek (ostatni wpis modelu). */
function wydzielLampki(obj, pbr, nazwy) {
  const o1 = pbr.dysze * OBJ_MAT, ile = (pbr.emisyjne.length - 1 - pbr.dysze) * OBJ_MAT;
  const lampka = nazwy.map((n) => nazwaSwiecenia('Mars • lod', n) !== 'Mars • lod');
  for (let k = 0; k < obj.length; k++) if (lampka[obj[k] - o1]) obj[k] += ile;
}
/** Kierunek na zewnątrz kadłuba w punkcie p (rama P0): normalna elipsoidy o wymiarach okrętu `o` (`obrys`). */
function naZewnatrz(p, o) {
  const a = Math.max(-o.x0, o.x1), b = Math.max(-o.y0, o.y1), c = (o.z1 - o.z0) / 2;
  const n = [p[0] / (a * a), p[1] / (b * b), p[2] / (c * c)], l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
  return n.map((v) => v / l);
}
export function lampyModelu(partie, ukryte = null, nazwy = null, obrys = null) {
  const out = [];
  partie.forEach((P, m) => {
    const material = P.material?.name || '', nazwa = nazwaSwiecenia(material);
    const rodzaj = LAMPY_MATERIALY[nazwa];
    if (!rodzaj) return;
    const gm = P.material, em = gm.emissiveFactor || [0, 0, 0];
    const es = gm.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    const ob = new Map(), pola = nazwa === CHLODNE_OKNA ? poleObiektow(P) : null;
    const n = P.pos.length / 3;
    for (let k = 0; k < n; k++) {
      const o = P.obj[k];
      if (ukryte && ukryte.has(o)) continue;
      if (nazwa !== material && nazwy && nazwaSwiecenia(material, nazwy[o]) !== nazwa) continue;   // ramka dyszy
      let a = ob.get(o);
      if (!a) { a = { s: [0, 0, 0], nn: [0, 0, 0], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], c: 0 }; ob.set(o, a); }
      for (let q = 0; q < 3; q++) {
        const v = P.pos[k * 3 + q];
        a.s[q] += v; a.nn[q] += P.nor[k * 3 + q];
        if (v < a.lo[q]) a.lo[q] = v; if (v > a.hi[q]) a.hi[q] = v;
      }
      a.c++;
    }
    for (const [o, a] of ob) {
      const dx = a.hi[0] - a.lo[0], dy = a.hi[1] - a.lo[1], dz = a.hi[2] - a.lo[2];
      const rozm = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const nl = Math.sqrt(a.nn[0] * a.nn[0] + a.nn[1] * a.nn[1] + a.nn[2] * a.nn[2]) || 1;
      const kol = [em[0] * es, em[1] * es, em[2] * es], s = a.s.map((v) => v / a.c);
      let n = a.nn.map((v) => v / nl), jas = Math.max(kol[0], kol[1], kol[2]);
      const pole = pola ? pola.get(o) || 0 : 0, zewn = obrys && (pola || nazwa.startsWith('Mars •')) ? naZewnatrz(s, obrys) : null;
      // Lampy Marsa to zamknięte kostki, więc suma normalnych nie ma kierunku: świecą na zewnątrz kadłuba. Mają też po kilka
      // lamp na obiekt i dużo czerwonych diod: w budżecie pierwsze są jasne dla oka, a spód (niewidoczny z góry) na końcu.
      if (zewn) {
        n = zewn;
        jas = (0.2126 * kol[0] + 0.7152 * kol[1] + 0.0722 * kol[2]) * (n[2] < -0.5 ? 0.25 : 1);
      }
      // Chłodna listwa świeci z siebie na to, co ma wokół (bywa we wnęce albo w hangarze pod poszyciem): bez odsuwania światła.
      if (pola) n = [0, 0, 0];
      out.push({ obj: o, mat: m, rodzaj, nazwa, x: s[0], y: s[1], z: s[2], nx: n[0], ny: n[1], nz: n[2], rozm, kol, waga: jas * (pola ? pole : Math.max(rozm, 0.5)), chlodne: !!pola, pole });
    }
  });
  out.sort((a, b) => b.waga - a.waga);
  return [...out.filter((l) => !l.chlodne).slice(0, LAMPY_NA_MODEL), ...out.filter((l) => l.chlodne).slice(0, CHLODNE_NA_MODEL)];
}

/**
 * Płyty jednego okrętu: zakres puli obiektów (pozy i rekordy lotu — widoki tablic puli, migawka pisze wprost do nich),
 * siatka na geometrii modelu, lekki materiał (kopia bazowego) z wartościami okrętu w `material.uniforms`.
 */
export class PartiePlyt {
  /**
   * @param zasoby  `ZasobyPlyt`
   * @param d       dane modelu
   * @param drg     wartości postaci drgań okrętu ({ q, os, r } z `.value`)
   * @param ukryte  Set obiektów bez obrazu (wieże z modelem broni) — tylko przy pierwszej geometrii modelu
   */
  constructor(zasoby, d, drg, ukryte = null, opcje = {}) {
    const nOb = d.M.n;
    this.z = zasoby; this.nOb = nOb;
    this.baza = zasoby.przydziel(nOb);
    if (this.baza < 0) throw new Error(`płyty: pula obiektów pełna (${zasoby.cap}) — okręt ${d.klucz} bez obrazu`);
    this.poza = zasoby.atrPoz.array.subarray(this.baza * POZA_FLOAT, (this.baza + nOb) * POZA_FLOAT);
    this.lot = zasoby.atrLot.array.subarray(this.baza * LOT_FLOAT, (this.baza + nOb) * LOT_FLOAT);
    this.poza.fill(0); this.lot.fill(0);
    const G = zasoby.geometria(d, ukryte, opcje);
    this.slady = zasoby.slady ? new SladyOkretu(zasoby.slady, this.baza, nOb, G.wyrwy) : null;
    this.zagiete = G.podzial ? new Uint8Array(nOb) : null;
    this.naprawa = G.naprawa;
    this.lampy = G.lampy || [];
    this.grupa = new THREE.Group();
    this.grupa.name = 'płyty i części';
    this.grupa.matrixAutoUpdate = false;
    this.zasilanie = zasoby.nowyWyglad ? new ZasilanieObrazu(d) : null;
    let grodzieOd = nOb;
    while (grodzieOd && (d.M.klasa?.[grodzieOd - 1] === 'grodz' || d.M.klasa?.[grodzieOd - 1] === 'modul')) grodzieOd--;
    const uniforms = {
      moduly: { value: new THREE.Vector4(0, 0, 0, -1) },
      grodzieOd: { value: grodzieOd },
      slady: { value: this.slady },
      bazaOb: { value: this.baza }, bazaMat: { value: G.pbr.baza }, t: { value: 0 }, rmT: { value: new THREE.Matrix3() }, pm: { value: new THREE.Vector3() }, klapy: { value: new THREE.Vector2() },
      zar: { value: new THREE.Vector4(0, 0, 0, 0) }, ogien: { value: new THREE.Vector4(0, 0, 1, 1) }, swiatloOgnia: { value: new THREE.Vector3(1.5, 0.55, 0.6) }, osmalenie: { value: 0 },
      bazaSzkla: { value: -1 }, naglowki: { value: 0 }, bazaKaw: { value: 0 },
      drgQ: drg.q, drgOs: drg.os, drgR: drg.r
    };
    if (this.zasilanie) {
      uniforms.fazaZasilania = { value: this.zasilanie.faza };
      uniforms.pradKadluba = { value: this.zasilanie.kadlub };
      uniforms.pradLamp = { value: this.zasilanie.lampy };
      uniforms.jasnoscOkien = this.zasilanie.jasnoscOkien;
    }
    // kopie obu materiałów bazowych (nowy / dawny wygląd) na WSPÓLNYCH wartościach okrętu
    const mN = klonZHakami(zasoby.material), mD = zasoby.material === zasoby.materialDawny ? mN : klonZHakami(zasoby.materialDawny);
    mN.uniforms = uniforms; mD.uniforms = uniforms;
    this.u = uniforms;
    this.mNowy = mN; this.mDawny = mD;
    this.wyglad = zasoby.nowy ? mN : mD;
    const sm = new THREE.Mesh(G.geo, this.wyglad);
    sm.name = 'płyty (wszystkie materiały)';
    sm.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
    this.promienKadluba = 0;
    this.promienie = new Float64Array(nOb);
    this.sprawdzPromien = false;
    this.promienBazowy = Infinity;
    this.zapasKlap = 0;            // o tyle najwyżej wystaje otwarta klapa [m]
    this.lod = 0;
    this.autoLod = -1;
    this.kulaLotu = new THREE.Sphere();
    this.lotOd = -Infinity;
    this.mocowania = d.M;
    sm.castShadow = true; sm.receiveShadow = true;
    this.grupa.add(sm);
    this.siatki = [sm]; this.materialy = mN === mD ? [mN] : [mN, mD];
    // geometria modelu bywa podmieniana (faza krawędzi z workera) — siatka na liście modelu
    this.G = G; G.siatki?.add(sm);
    if (G.zlom) {
      sm.userData.bezOdlamkow = true;
      this.zlom = new ZlomOkretu(this, sm.material);
      G.odlamki.add(this.zlom);
      this.siatki.push(this.zlom.siatka);
      this.grupa.add(this.zlom.siatka);
    }
    // przezroczyste szyby — poza `siatki` (wygląd kadłuba i cień ich nie dotyczą); okręt bez szkła: null
    this.szyby = G.szyby ? new SzybyOkretu(this, G.szyby, zasoby) : null;
    this.glebia = zasoby.materialGlebi ? new GlebiaKadluba(this, zasoby) : null;
  }

  /** Jedna siatka rzuca cień i rysuje kadłub. Pozy płyt i dane lotu pozostają wspólne. */
  ustawLod(px, tryb = -1) {
    this.autoLod = poziomDetalu(px, this.autoLod);
    let l = tryb < 0 ? this.autoLod : tryb;
    while (l > 0 && !this.G.lod?.[l]) l = l === 2 ? 1 : l === 1 ? 0.5 : 0;
    if (l === this.lod) { this.glebia?.ustaw(px); return; }
    const s = this.siatki[0];
    this.lod = l;
    s.geometry = l ? this.G.lod[l] : this.G.geo;
    this.szyby?.ustawLod(l);
    s.boundingSphere.radius = this.promienBazowy + (s.geometry.userData.zapasLod || 0);
    this.glebia?.ustaw(px);
  }

  /** Wygląd kadłuba (przełącznik „Kadłub”): materiał siatki nowy albo dawny (oba rozgrzane — bez kompilacji w klatce). */
  ustawWyglad(nowy) {
    const m = this.wyglad = nowy ? this.mNowy : this.mDawny;
    for (const s of this.siatki) if (s.material !== m) s.material = m;
    this.glebia?.ustawMaterial(m);
  }

  /** Zawiasy klap tego modelu do puli. Raz na okręt, przy ładowaniu: układ liczy się ułamek sekundy. → klapy modelu */
  przygotujKlapy(d) {
    const w = klapyModelu(d), a = this.z.atrZaw;
    if (!a || this.zapasKlap) return w;
    a.array.set(w.zawiasy, this.baza * 8);
    zbierzZakresy(a, this.baza * 8, this.nOb * 8);
    for (const k of w.klapy) this.zapasKlap = Math.max(this.zapasKlap, k.dl * Math.sin(k.kat));
    return w;
  }
  /** Otwarcie klap 0…1, osobno spodnich (przy ziemi się chowają). Bez `przygotujKlapy` nic się nie rusza. */
  ustawKlapy(k, spod = k) { if (this.zapasKlap) this.u.klapy.value.set(k > 0 ? k : 0, spod > 0 ? spod : 0); }

  /** Żar poszycia: `w` — kierunek strumienia w ramie płyt albo null (zimne), temperatura i światło ognia 0…1, `dziob` — początek
   *  kadłuba na osi strumienia [m], `f` — metr wzorca, `migot` — migotanie światła, `barwa` — jego kolor (Vector3). */
  ustawZar(w, zar = 0, ogien = 0, dziob = 0, f = 1, migot = 1, barwa = null) {
    if (barwa) this.u.swiatloOgnia.value.copy(barwa);
    if (w) { this.u.zar.value.set(w.x, w.y, w.z, zar); this.u.ogien.value.set(ogien, dziob, f, migot); }
    else { this.u.zar.value.w = 0; this.u.ogien.value.x = 0; }
  }
  /** Sadza na poszyciu wraku 0…1 (`ogienWejscia/odpadki.js`). */
  ustawOsmalenie(ile) { this.u.osmalenie.value = ile; }

  /** Wysyłka zmienionych obiektów [lo, hi) (zakresy puli zbierane do końca klatki). */
  wyslij(lo, hi, brudne = null) {
    if (hi <= lo) return 0;
    // Poza przesuwa również fragmenty z odciętymi węzłami. Zapamiętujemy ich zasięg,
    // żeby po odpadnięciu skrajnej płyty zmniejszyć kulę bez ponownego liczenia poz.
    const P = this.poza, M = this.mocowania, C = M.srodek;
    const caly = !brudne && lo === 0 && hi === this.nOb;
    if (caly) { this.promienKadluba = 0; this.sprawdzPromien = false; }
    let start = lo, koniec = lo, wyslane = 0;
    for (let o = lo; o < hi; o++) {
      if (brudne && !brudne[o]) continue;
      // Rozdziel tylko duże przerwy (128 rekordów to 24 KiB). Indeks geometrii zmieniamy raz.
      if (o - koniec > 128) {
        zbierzZakresy(this.z.atrPoz, (this.baza + start) * POZA_FLOAT, (koniec - start) * POZA_FLOAT);
        wyslane += koniec - start;
        start = o;
      }
      koniec = o + 1;
      if (this.lot[o * LOT_FLOAT + 7] > 0) {
        this.lotOd = -Infinity;
        this._promien(o, 0);
        continue;
      }
      const b = o * POZA_FLOAT, i = o * 3;
      const x = P[b] * C[i] + P[b + 1] * C[i + 1] + P[b + 2] * C[i + 2] + P[b + 3];
      const y = P[b + 4] * C[i] + P[b + 5] * C[i + 1] + P[b + 6] * C[i + 2] + P[b + 7];
      const z = P[b + 8] * C[i] + P[b + 9] * C[i + 1] + P[b + 10] * C[i + 2] + P[b + 11];
      // Przekątna pudła obejmuje obiekt, zapas na reszty mocowań oraz łuk po trafieniu.
      this._promien(o, Math.sqrt(x*x + y*y + z*z) + M.rozmiar[o] * (P[b + LUK + 3] > 0 ? 4 : 1.5));
    }
    this.G.podzial?.zmien(this.zagiete, this.poza, lo, hi);
    this.szyby?.wyslij(this.poza, lo, hi);
    zbierzZakresy(this.z.atrPoz, (this.baza + start) * POZA_FLOAT, (koniec - start) * POZA_FLOAT);
    return wyslane + koniec - start;
  }

  _promien(o, r) {
    if (r >= this.promienKadluba) { this.promienKadluba = r; this.sprawdzPromien = false; }
    else if (this.promienie[o] === this.promienKadluba) this.sprawdzPromien = true;
    this.promienie[o] = r;
  }

  /** Rekordy lotu do wysyłki: lista obiektów (n) albo wszystkie obiekty okrętu. */
  wyslijLot(lista, n, wszystko) {
    const a = this.z.atrLot, b = this.baza;
    if (wszystko || n) {
      this.lotOd = -Infinity;
      this.zlom?.zmienLot(lista, n, wszystko);
      this.szyby?.zmienLot(lista, n, wszystko);
      // Przy samym oderwaniu migawka może przesłać tylko rekord lotu.
      const ile = wszystko ? this.nOb : n;
      for (let i = 0; i < ile; i++) {
        const o = wszystko ? i : lista[i];
        if (this.lot[o * LOT_FLOAT + 7] > 0) this._promien(o, 0);
      }
    }
    if (wszystko) { zbierzZakresy(a, b * LOT_FLOAT, this.nOb * LOT_FLOAT); return this.nOb; }
    if (!n) return 0;
    if (n <= 48) for (let i = 0; i < n; i++) zbierzZakresy(a, (b + lista[i]) * LOT_FLOAT, LOT_FLOAT);
    else {
      let lo = Infinity, hi = -1;
      for (let i = 0; i < n; i++) { const o = lista[i]; if (o < lo) lo = o; if (o > hi) hi = o; }
      zbierzZakresy(a, (b + lo) * LOT_FLOAT, (hi - lo + 1) * LOT_FLOAT);
    }
    return n;
  }
  /** Czas i rama obrazu dla lotu na karcie: czasObrazu − baza, Rᵀ ramy, początek ramy − kotwica (podwójna precyzja na CPU). */
  ustawLot(czasObrazu, tBazy, rama, kotwica) {
    this.u.t.value = czasObrazu - tBazy;
    const R = rama.R;
    this.u.rmT.value.set(R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]);
    this.u.pm.value.set(rama.pos[0] - kotwica[0], rama.pos[1] - kotwica[1], rama.pos[2] - kotwica[2]);
  }

  /** Odrzucanie niezależnie przez kamerę gry i kamerę cienia. Lot trwa również po wygaśnięciu kolizji. */
  ustawKule(wolne, drgania) {
    if (this.sprawdzPromien) {
      let r = 0;
      for (let i = 0; i < this.nOb; i++) r = Math.max(r, this.promienie[i]);
      this.promienKadluba = r;
      this.sprawdzPromien = false;
    }
    let r = this.promienKadluba + drgania;
    // Dema używające dawnego materiału bez osobnego indeksu nadal rysują lot wspólnie.
    if (!this.zlom && wolne.length) {
      const t = this.u.t.value, p = this.u.pm.value;
      if (t < this.lotOd || t > this.lotOd + OKNO_LOTU_S) this._kulaLotu(wolne, p, t);
      if (this.kulaLotu.radius > 0) r = Math.max(r, this.kulaLotu.radius + this.kulaLotu.center.distanceTo(p));
    }
    this.promienBazowy = r + 1 + this.zapasKlap * this.u.klapy.value.x;
    this.siatki[0].boundingSphere.radius = this.promienBazowy + (this.siatki[0].geometry.userData.zapasLod || 0);
  }

  // Między odbiciami środek leci po prostej. Kula obejmująca oba końce odcinka
  // wystarcza do kolejnej zmiany toru lub końca okna. Ruch ramy doliczamy w ustawKule.
  _kulaLotu(wolne, p, t) {
    const L = this.lot;
    let r = 0;
    for (let i = 0; i < wolne.length; i++) {
      const o = wolne[i], b = o * LOT_FLOAT;
      if (L[b + 7] !== 1) continue;
      const dt = t - L[b + 3];
      const x = L[b] + dt * L[b + 4] - p.x, y = L[b + 1] + dt * L[b + 5] - p.y, z = L[b + 2] + dt * L[b + 6] - p.z;
      const x1 = x + OKNO_LOTU_S * L[b + 4], y1 = y + OKNO_LOTU_S * L[b + 5], z1 = z + OKNO_LOTU_S * L[b + 6];
      const d2 = Math.max(x * x + y * y + z * z, x1 * x1 + y1 * y1 + z1 * z1);
      r = Math.max(r, Math.sqrt(d2) + L[b + 19] * (this.poza[o * POZA_FLOAT + LUK + 3] > 0 ? 4 : 1.5));
    }
    this.kulaLotu.set(p, r);
    this.lotOd = t;
  }

  /** Rama M → macierz grupy (pos, R wierszami, sh). */
  ustawRame(rama) {
    const R = rama.R, s = rama.sh, m = this.grupa.matrix;
    // świat = pos + R (p + sh) → macierz [R | pos + R sh]
    const tx = rama.pos[0] + R[0] * s[0] + R[1] * s[1] + R[2] * s[2];
    const ty = rama.pos[1] + R[3] * s[0] + R[4] * s[1] + R[5] * s[2];
    const tz = rama.pos[2] + R[6] * s[0] + R[7] * s[1] + R[8] * s[2];
    m.set(R[0], R[1], R[2], tx, R[3], R[4], R[5], ty, R[6], R[7], R[8], tz, 0, 0, 0, 1);
    this.grupa.matrixWorldNeedsUpdate = true;
  }

  /** Zwrot zakresu puli (okręt usunięty); geometria modelu i materiał bazowy zostają. */
  zwolnij() {
    if (this.baza < 0) return;
    if (this.zapasKlap) {              // następny okręt w tym miejscu puli nie dziedziczy zawiasów
      this.z.atrZaw.array.fill(0, this.baza * 8, (this.baza + this.nOb) * 8);
      zbierzZakresy(this.z.atrZaw, this.baza * 8, this.nOb * 8);
      this.zapasKlap = 0;
    }
    this.G.podzial?.zmien(this.zagiete, null, 0, this.nOb);
    this.z.zwolnij(this.baza, this.nOb);
    this.baza = -1;
    this.grupa.removeFromParent();
    for (const s of this.siatki) this.G?.siatki?.delete(s);
    if (this.zlom) { this.G.odlamki.delete(this.zlom); this.zlom.zwolnij(); }
    this.szyby?.zwolnij();
    this.glebia?.zwolnij();
    for (const m of this.materialy) m.dispose();
  }
}

/** Sztywny model (taran): siatki po materiale z prostym materiałem PBR (barwa × barwa wierzchołka, emisja). */
export function siatkiSztywne(partie, nazwa) {
  const g0 = new THREE.Group();
  g0.name = nazwa;
  const mats = [];
  for (const P of partie) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(P.nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(P.col, 4, true));
    g.setIndex(new THREE.BufferAttribute(P.idx, 1));
    // LOD z Blendera bywa bez normalnych (same pozycje) — normalne z trójkątów; ściany ostre: geometria bez indeksu
    if (P.bezNormalnych) { const g2 = g.toNonIndexed(); g2.computeVertexNormals(); g.copy(g2); g2.dispose(); }
    g.computeBoundingSphere();
    const gm = P.material, pbr = gm.pbrMetallicRoughness || {};
    const bc = pbr.baseColorFactor || [0.6, 0.6, 0.6, 1];
    const em = gm.emissiveFactor || [0, 0, 0];
    const es = gm.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    const m = new THREE.MeshStandardNodeMaterial();
    m.name = `statkiSzkielet/taran/${gm.name}`;
    m.side = THREE.DoubleSide; m.map = null; m.alphaMap = null;
    m.metalness = pbr.metallicFactor ?? 0; m.roughness = pbr.roughnessFactor ?? 0.6;
    const kolor = attribute('color', 'vec4');
    m.colorNode = vec4(vec3(bc[0], bc[1], bc[2]).mul(kolor.rgb), 1.0);
    if (em[0] + em[1] + em[2] > 0) m.emissiveNode = vec3(em[0] * es, em[1] * es, em[2] * es).mul(kolor.rgb);
    const s = new THREE.Mesh(g, m);
    s.name = `${nazwa}: ${gm.name}`;
    s.castShadow = true; s.receiveShadow = true;
    g0.add(s); mats.push(m);
  }
  return { grupa: g0, materialy: mats };
}

export { uniform };
