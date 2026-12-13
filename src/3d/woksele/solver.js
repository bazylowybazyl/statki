// Solver GPU dema wiązanych wokseli (docs/SPEC-woksele-zawalenia.md § 2): bufory § 2.2, kernele kF, kI, kWstaw, kLista, kZerujPo oraz zdarzenia i pęd § 2.8 (P2).
// Bez obrazu (P3). Moduł bez window i DOM, bez celów renderu: renderer przychodzi z parametru.
// Wzorzec: wzorzec-cpu.js. Test jednego podkroku (§ 8) porównuje wynik kLista + kF z migawką z Node węzeł po węźle, więc kolejność sprawdzeń przy wiązaniu nie może się zmienić.
//
// Czyta wyłącznie stan sprzed przebiegu, pisze tylko swoje kopie: symetria zerwań wynika z tego, że oba końce liczą to samo z tych samych danych.
// Układ danych § 2.2. Wszystko w lokalnym układzie budowli, rozmiary po `uN`, nie po MAX (kernele mają `setCount(n)` liczbą, § 2.2).
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, Continue, Return, instanceIndex, instancedArray, storage, uniform, uniformArray, uint, int, float, vec3, vec4,
  countOneBits, floatBitsToUint, sqrt, max, min, clamp, floor, round, dot, length, cross, select, atomicAdd, atomicMin, atomicMax, atomicLoad, texture, normalize, mix,
  vec2, sin, cos,
} from 'three/tsl';
import { ND, STRONA, N0X, N0Y, N0Z, KLASA_NAZWY, PARAMETRY } from './budowa.js';

/** Słowo sąsiada w polu z rekordu wiązania: bity 0–23 numer, 24–31 klasa + 1. Klasa + 1, żeby słowo nigdy nie było denormalem f32 (§ 2.2). */
export const slowoSasiada = (j, klasa) => (((klasa + 1) << 24) | j) >>> 0;
export const sasiadZeSlowa = (s) => s & 0xffffff;
export const klasaZeSlowa = (s) => (s >>> 24) - 1;

/** Upakowanie ijk i grupy węzła do jednego u32: i 10 bitów, j 10, k 10, grupa 2 (§ 2.2). */
export const slowoIjk = (i, j, k, grupa) => ((i & 1023) | ((j & 1023) << 10) | ((k & 1023) << 20) | ((grupa & 3) << 30)) >>> 0;

const REK_KLASA = 18, REK_LUT = 30, ILE_TAB = 57;
/** Klasy wiązań ciągliwych (zbrojenie, src/3d/woksele/kawalki.js): klasa betonu + 12, rząd tabeli ILE_TAB + (klasa − 12). Tylko w solverze z `ciagliwe`. */
export const KLASA_CIAGLA = 12;
const REK_CIAGL = ILE_TAB;

// Zdarzenia § 2.8. wLicz: [0, 1] głowice pierścieni (P4), [2] cel strzału, [3..5] suma kopów, [6] liczba trafionych, [7..9] suma pozycji, [10..12] moment, [13..18] tensor, [19] największe |q|.
const LICZ_N = 20, L_CEL = 2, L_P = 3, L_M = 6, L_S = 7, L_L = 10, L_I = 13, L_QMAX = 19;
export const BLAST_N = 24;    // rzędów pchnięcia na klatkę. Scena pochylonej wieży: główne kule po tau 0,3 s, reszta jedna klatka
export const KRATER_N = 4;    // kraterów na klatkę, reszta czeka do następnej
export const SLOTY_K = 32;    // środki kraterów policzone na GPU (nosiciel, strzał), pierścień
export const BLYSKI = 64;     // pierścień rekordów błysku (§ 4.8), obraz: pyl.js
// Moc, obcięcie promienia ognia i liczba cząstek kłębu wg rodzaju eksplozji (propozycja S5 § 4). Krater bez rodzaju i strzał jak kula główna.
// taran: krater co krok na drodze statku w demie (narzedzia.js), słaby błysk i trochę kłębu zamiast wybuchu w każdej klatce.
const BLYSK_RODZ = { glowna: { moc: 3.2, rMax: 1e9, klab: 40 }, wieza: { moc: 3.2, rMax: 110, klab: 40 }, wspornik: { moc: 2.4, rMax: 70, klab: 0 }, mala: { moc: 1.8, rMax: 1e9, klab: 10 }, taran: { moc: 0.5, rMax: 60, klab: 6 } };
/** Bit flagi węzła: rozerwanie z kCzas zostawia wiązania wewnątrz ziarna (S = 3 zamiast 2). */
export const BIT_ZOSTAW = 1 << 16;
/** Bit flagi węzła: reszta kuli krateru rozrywa go przez S = 3. Bez bitu węzeł poza rS zostaje nietknięty (scena z szwami). */
export const BIT_PAS = 1 << 17;
const POMIJANY_CEL = 0xffffffff;
// Oddanie wątku zadaniem (nie mikrozadaniem) między kompilacjami kerneli w rozgrzewce — klatki workera idą pomiędzy.
const oddajWatek = () => new Promise((ok) => setTimeout(ok, 0));
export const GINIE_BOK = 104;  // kubełki węzłów, które doleciały do skały w grze: siatka GINIE_BOK² w rzucie XY
/** Bok mapy kształtu skały w tekselach. */
export const WYS_BOK = 64;
const KULA_POD_J = 2000; // mapa kształtu sięga ±1600 j. od promienia średniego
const KULA_PAR_V = 600; // [j./s] szybszy węzeł przy skale może wyparować: po pierwszym kroku kontaktu z uderzenia 4000 j./s zostaje ~1200, a leżący gruz ma ułamek tego
const KULA_PAR_256 = 180; // ile węzłów na 256 paruje przy uderzeniu (~70 %), stałe po numerze węzła
const KULA_V_WYJ = 30; // [j./s] najszybciej, jak sprężyna kontaktu wypycha węzeł ze skały
const KULA_PAS_J = 200; // pas nad skałą, w którym odskok gaśnie
const KULA_PAS_TLUM = 12; // [1/s] tempo gaszenia w pasie: zabiera do 2400 j./s na drodze pasa

// AGENT: `ciagliwe` (demo kawałków ze zbrojeniem) dokłada wiązanie ciągliwe: klasa ≥ 12 ma własny rząd tabeli (iT, iC, krusz, twardy limit rozciągania w .w)
// i linie zginania przez nie nie pękają. Bez flagi graf kerneli jest ten sam co dotąd, a wypiek bez klas ≥ 12 liczy się bit w bit tak samo także z flagą.
// AGENT: `limityF0` (demo kawałków; druga opinia 2026-11-08): twarde limity rozciągania i ściskania także w gałęzi sprężenia. Bez flagi wiązanie z F0
// mogło się rozciągnąć ponad R0 · (1 + rozcHard) bez zerwania, póki siła z F0 mieściła się w limicie (Continue omijał oba limity). Gra jest bez flagi.
// AGENT: `statek` (demo bazy, prośba użytkownika 2026-11-09: Atlas latający w płaszczyźnie gry do testu taranowania): kadłub jako bryła kinematyczna w osobnym kernelu po kI
// w każdym podkroku (kStatekTakt + kStatek, wzór niżej). Bez flagi kerneli, buforów i list kroku nie ma: gra i reszta dema liczą jak dotąd.
export const STATEK_SDF = Object.freeze({ szer: 256, wys: 128 });
// AGENT: `falaPion` (demo, druga opinia Fable 2026-11-11, U4): w konstrukcji połączonej z kotwicami fala łamiąca liczy tylko składową prędkości wzdłuż grawitacji
// stałej (w dół). Szczyt wieży 1400 j. nad zawiasem przekracza próg 60 j./s już przy obrocie 2,5°/s, więc sztywny przewrót sam kruszył głowę; zawalenie to ruch w dół
// i dalej łamie (S1 miażdży się co do liczb tak samo). Bez flagi WGSL kF bez zmian (gra).
// AGENT: `obrotWiazan` (miasto lotu Bellatorem, etap 2: budynki pod dowolnym kątem do osi świata): kierunek projektowy wiązania n0 (sprężenie F0 i próg wypieku
// obrotu) obrócony wokół z o kąt z wolnego pola rekordu wiązania (w2.w, `pula.dopisz` pisze tam obrót budynku). Bez flagi n0 prosto z tabeli, a WGSL kF bez zmian.
// AGENT: `statekZ` (miasto lotu Bellatorem: taran okrętem w 3D): kadłub z pola odległości rzutu (kanał r) i zakresu wysokości na teksel (g: góra, b: dół, układ
// kadłuba), zamiast płyty ±uStH.z. Bez flagi kernel kadłuba jak dotąd (demo Atlasa), a bez `statek` żadnego.
// AGENT: `zginLuk` (miasto lotu Bellatorem: elementy pierzei giętej po łuku, szablon z opcją `giecie` w `szablon.js`): linie zginania osi x mają krzywiznę
// spoczynkową b0 węzła środka linii (wolne pole stanu stałego st1.z — `pula.dopisz` pisze `b0Luk` szablonu, inaczej 0), energia (kB/2)(|b| − b0)², więc
// b → b · (1 − b0 / |b|) przed progami zginania. Bez tego sprężyny zginania prostowały łuk i element o promieniu ≤ 60 m rozsypywał się sam (wzorzec CPU
// liczy to samo z `w.b0Luk`). Bez flagi WGSL kF bez zmian.
// AGENT: `ramy` (liczba ram, wymaga `statek`; próba „okręt na wokselach” w demie lotu nad miastem, `dema/miasto-lot/celeOkretow.js`): kotwice okrętu-celu
// jadą z pozą jego ramy. Węzeł z bitem kotwicy (flagi bit 0) i numerem ramy r + 1 w bitach flag 19–23 (`BITY_RAMY`) dostaje w każdym podkroku, po kI i kStatek,
// pozycję C + R(θ) · lokalna i prędkość V + ω × (R · lokalna); C, θ, V, ω — rama na początek kroku (uniformy `uRamy`, cztery vec4 na ramę: [C, θ], [V, ω],
// [gx0, gy0, z0, 0], [oi, oj, 0, czynna]), czas w kroku z licznika podkroków kadłuba (kStatekTakt), położenie lokalne z pola ijk węzła (i − oi + ½, j − oj + ½,
// k + ½) · dx. Bez flagi kernela, uniformów i wpisu na liście kroku nie ma: WGSL i lista kroku jak dotąd.
export const BITY_RAMY = 19;
export function createWokseleSolver({ maxNodes = 26000, par = PARAMETRY, ciagliwe = false, limityF0 = false, statek = false, falaPion = false, liny = 0, obrotWiazan = false, statekZ = false, zginLuk = false, ramy = 0 } = {}) {
  const MAX = maxNodes;
  const RAMY = statek ? Math.min(31, Math.max(0, ramy | 0)) : 0;
  const ILE_T = ciagliwe ? ILE_TAB + 6 : ILE_TAB;
  const N_KOM = par.nKom;
  const M = par.slotyListy;
  const S = par.slotyKomorki;
  const REK = M + 1;
  const PODKROKI = par.podkroki;
  const RYTM = par.rytmListy;

  // ── Bufory § 2.2 ── Każdy bufor czytany bez zapisu idzie przez osobny węzeł z toReadOnly: bez tego WGSL dostaje read_write.
  const wWez = instancedArray(3 * MAX, 'vec4').setName('wokWez');
  const wStan = instancedArray(4 * MAX, 'vec4').setName('wokStan');
  const wMaska = instancedArray(2 * MAX, 'uint').setName('wokMaska');
  const wWiaz = instancedArray(36 * MAX, 'vec4').setName('wokWiaz');
  const wLista = instancedArray(REK * MAX, 'uint').setName('wokLista');
  const wKomSloty = instancedArray(S * N_KOM, 'uint').setName('wokKomSloty');
  const aIjk = new THREE.StorageInstancedBufferAttribute(new Uint32Array(MAX), 1);
  const aTab = new THREE.StorageInstancedBufferAttribute(new Float32Array(4 * ILE_T), 4);
  const aKomLicz = new THREE.StorageInstancedBufferAttribute(new Uint32Array(N_KOM), 1);
  const wWezR = storage(wWez.value, 'vec4', 3 * MAX).setName('wokWez').toReadOnly();
  const wMaskaR = storage(wMaska.value, 'uint', 2 * MAX).setName('wokMaska').toReadOnly();
  const wListaR = storage(wLista.value, 'uint', REK * MAX).setName('wokLista').toReadOnly();
  const wKomSlotyR = storage(wKomSloty.value, 'uint', S * N_KOM).setName('wokKomSloty').toReadOnly();
  const wIjkR = storage(aIjk, 'uint', MAX).setName('wokIjk').toReadOnly();
  const wTabR = storage(aTab, 'vec4', ILE_T).setName('wokTab').toReadOnly();
  // Trzy węzły na jednym atrybucie licznika komórek: atomowy w kWstaw, czytany w kLista, zwykły zapis w kZerujPo (§ 2.2).
  const wKomLiczA = storage(aKomLicz, 'uint', N_KOM).setName('wokKomLicz').toAtomic();
  const wKomLiczR = storage(aKomLicz, 'uint', N_KOM).setName('wokKomLicz').toReadOnly();
  const wKomLiczW = storage(aKomLicz, 'uint', N_KOM).setName('wokKomLicz');
  // Zdarzenia § 2.8: czas zdarzenia węzła, liczniki sum (trzy węzły na jednym atrybucie, jak licznik komórek), środki kraterów z GPU.
  const wCzasU = instancedArray(MAX, 'float').setName('wokCzasU');
  const aLicz = new THREE.StorageInstancedBufferAttribute(new Uint32Array(LICZ_N), 1);
  const wLiczA = storage(aLicz, 'uint', LICZ_N).setName('wokLicz').toAtomic();
  const wLiczR = storage(aLicz, 'uint', LICZ_N).setName('wokLicz').toReadOnly();
  const wLiczW = storage(aLicz, 'uint', LICZ_N).setName('wokLicz');
  const wBlastK = instancedArray(SLOTY_K, 'vec4').setName('wokBlastK');
  const wBlastKR = storage(wBlastK.value, 'vec4', SLOTY_K).setName('wokBlastK').toReadOnly();
  // Przyczyna w obrazie (§ 4.8, pakiet P4): rekordy błysku z kKraterCel, chwila żaru węzła z kKrater. Fizyka ich nie czyta. Reszta w pyl.js i obraz.js.
  const wBlysk = instancedArray(3 * BLYSKI, 'vec4').setName('wokBlysk');
  const wZar = instancedArray(MAX, 'float').setName('wokZar');
  const wStanR = storage(wStan.value, 'vec4', 4 * MAX).setName('wokStan').toReadOnly();
  const wWiazR = storage(wWiaz.value, 'vec4', 36 * MAX).setName('wokWiaz').toReadOnly();

  // ── Uniformy § 10.4 i § 2.1 ── Zmiana sceny to zmiana wartości, bez nowych pipeline'ów (zasada 4).
  const uN = uniform(0, 'uint').setName('uN');
  const uH = uniform(1 / 480).setName('uH');
  const uK = uniform(30000).setName('uK');
  const uCB = uniform(0).setName('uCB');
  const uKB = uniform(0).setName('uKB');
  const uKC = uniform(0).setName('uKC');
  const uCC = uniform(0).setName('uCC');
  const uCT = uniform(0).setName('uCT');
  const uCosWyp = uniform(0).setName('uCosWyp');
  const uGStala = uniform(new THREE.Vector3()).setName('uGStala');
  // AGENT: bez uniformów vec4. three r183 UniformsGroup.updateVector4 porównuje a[offset + 4] zamiast a[offset + 3]: zmiana samego w przepada, gdy następne pole równa się nowemu w
  // (domyślne new Vector4() ma w = 1, set(0, 0, 0, 0) nie dochodziło do bufora i każdy węzeł dostawał odśrodkową ω = 1, § 10.4).
  const uGPunktC = uniform(new THREE.Vector3()).setName('uGPunktC');
  const uGPunktG = uniform(0).setName('uGPunktG');
  const uGPunktR0 = uniform(0).setName('uGPunktR0');
  const uGMiesz = uniform(new THREE.Vector2()).setName('uGMiesz'); // gra: pod z = x pole stałe przechodzi w punkt na drodze 1 / y. y = 0: suma obu, jak w scenach dema
  // Gra: pole rozbieżne z punktu uGRozbF wysoko nad bazą (na prostej środek skały → środek bazy). Lewa część bazy ląduje na lewej części skały, prawa na prawej; ku środkowi skały dopiero w pasie uGRozbPas nad nią. 0: samo pole ku środkowi, jak w demie.
  const uGRozbF = uniform(new THREE.Vector3()).setName('uGRozbF');
  const uGRozbPas = uniform(0).setName('uGRozbPas');
  // Gra: fala łamiąca w bryle oderwanej od kotwic ruszana prędkością WZGLĘDNĄ sąsiadów, nie prędkością lotu. Wspólny spadek bryły nic nie łamie, uderzenie tak. Stojąca konstrukcja: jak w demie. 0: prędkość bezwzględna wszędzie, jak w demie i we wzorcu CPU.
  const uFalaWzgl = uniform(0).setName('uFalaWzgl');
  // kPuscCzesc: zakres węzłów jednej części, próg wysokości, obrót startowy wokół punktu.
  const uPcOd = uniform(0, 'uint').setName('uPcOd');
  const uPcDo = uniform(0, 'uint').setName('uPcDo');
  const uPcZMin = uniform(-1e30).setName('uPcZMin');
  const uPcPiv = uniform(new THREE.Vector3()).setName('uPcPiv');
  const uPcOm = uniform(new THREE.Vector3()).setName('uPcOm');
  const uPcKotw = uniform(0).setName('uPcKotw');
  const uGObrotP = uniform(new THREE.Vector3()).setName('uGObrotP');
  const uGObrotOm = uniform(0).setName('uGObrotOm');
  const uGOs = uniform(new THREE.Vector3(0, 0, 1)).setName('uGOs');
  const uSkG = uniform(1).setName('uSkG');
  const uSkF0 = uniform(1).setName('uSkF0');
  const uKotwice = uniform(1, 'uint').setName('uKotwice');
  const uGruntZ = uniform(-1e30).setName('uGruntZ');
  const uGinieC = uniform(new THREE.Vector3()).setName('uGinieC');
  const uGinieR2 = uniform(0).setName('uGinieR2');
  const uKulaR = uniform(0).setName('uKulaR');
  // Gra: kształt skały pod bazą, r − uKulaR [j.] po rzucie XY węzłów (ustawWysokosciSkaly). Bryła skały odchodzi od kuli do ±1600 j., więc gruz na samej kuli chował się pod wzgórzem albo wisiał nad doliną, a efekty wypadały obok niego.
  const wysDane = new Uint16Array(WYS_BOK * WYS_BOK);
  const wysTex = new THREE.DataTexture(wysDane, WYS_BOK, WYS_BOK, THREE.RedFormat, THREE.HalfFloatType);
  wysTex.minFilter = THREE.LinearFilter;
  wysTex.magFilter = THREE.LinearFilter;
  wysTex.generateMipmaps = false;
  wysTex.needsUpdate = true;
  const uWysMin = uniform(new THREE.Vector2()).setName('uWysMin');
  const uWysOdw = uniform(0).setName('uWysOdw');
  const promienSkalyNa = (p) => uKulaR.add(texture(wysTex, p.xy.sub(uWysMin).mul(uWysOdw)).level(0).r);
  const uGinieMin = uniform(new THREE.Vector2()).setName('uGinieMin');
  const uGinieKom = uniform(1000).setName('uGinieKom');
  const aGinie = new THREE.StorageInstancedBufferAttribute(new Uint32Array(GINIE_BOK * GINIE_BOK), 1);
  const wGinieW = storage(aGinie, 'uint', GINIE_BOK * GINIE_BOK).setName('wokGinie');
  const wGinieA = storage(aGinie, 'uint', GINIE_BOK * GINIE_BOK).setName('wokGinie').toAtomic();
  const uDxP = uniform(10).setName('uDxP');
  const uCap = uniform(0).setName('uCap');
  const uLepL = uniform(0).setName('uLepL');
  const uLepV2 = uniform(0).setName('uLepV2');
  const uGruzP = uniform(0).setName('uGruzP');
  const uGruzV2 = uniform(0).setName('uGruzV2');
  const uFalaV2 = uniform(1e30).setName('uFalaV2');
  const uFalaTempoH = uniform(0).setName('uFalaTempoH');
  const uSzokProg = uniform(30).setName('uSzokProg');
  const uKontaktV = uniform(120).setName('uKontaktV');
  const uIKom = uniform(0).setName('uIKom');
  const uZasieg2 = uniform(0).setName('uZasieg2');
  // Parametry końcowe jako uniformy tylko po to, żeby mutacje § 8 szły przez ten sam kernel, a nie przez drugi pipeline.
  const uPekaProg = uniform(par.falaPeka.prog).setName('uPekaProg');
  const uPekaZakres = uniform(par.falaPeka.zakres).setName('uPekaZakres');
  const uZlomB2 = uniform(par.zlomB * par.zlomB).setName('uZlomB2');
  // Zdarzenia § 2.8. Czas w KLATKACH, nie w sekundach: w f32 przy t = 14 s sekundy gubią przydział do klatki, a Node liczy klatkami.
  const uT = uniform(0).setName('uT');
  const uBrakCzasu = uniform(1e30).setName('uBrakCzasu'); // literał 1e30 daje w WGSL 1e+30.0
  const uCelO = uniform(new THREE.Vector3()).setName('uCelO');
  const uCelDir = uniform(new THREE.Vector3(1, 0, 0)).setName('uCelDir');
  const uCelProg2 = uniform(0).setName('uCelProg2');
  const uKraterN = uniform(0, 'uint').setName('uKraterN');
  const uBlastN = uniform(0, 'uint').setName('uBlastN');
  const uZerujL = uniform(1, 'uint').setName('uZerujL');
  // AGENT: tablice uniformów vec4 nie mają błędu z § 1.7 (idą przez Float32Array, nie przez updateVector4). Rzędy pisze CPU raz na klatkę, kernele czytają pierwsze uKraterN / uBlastN.
  // uKrater, 3 × rząd: c.xyz + r²; rdzeń², rS², slot wBlastK, nosiciel (≥ 0 węzeł, −1 punkt z rzędu, −2 strzał); usuwa stojące, 0, 0, 0.
  const daneKrater = Array.from({ length: 3 * KRATER_N }, () => new THREE.Vector4());
  const uKrater = uniformArray(daneKrater, 'vec4').setName('uKrater');
  // uBlast, 2 × rząd: c.xyz + rP; Jk, slot wBlastK (−1: środek z rzędu), dz do środka ze slotu, 0.
  const daneBlast = Array.from({ length: 2 * BLAST_N }, () => new THREE.Vector4());
  const uBlast = uniformArray(daneBlast, 'vec4').setName('uBlast');

  // Zmienna o typie ze stałej, przypisana w miejscu (pułapka 40): budowa grafu bez wykładniczego pytania o typ.
  const fv = (e) => { const v = float(0).toVar(); v.assign(e); return v; };
  const uv = (e) => { const v = uint(0).toVar(); v.assign(e); return v; };
  const iv = (e) => { const v = int(0).toVar(); v.assign(e); return v; };
  const v3 = (e) => { const v = vec3(0).toVar(); v.assign(e); return v; };
  const v4 = (e) => { const v = vec4(0).toVar(); v.assign(e); return v; };

  // Kierunek projektowy wiązania budynku obróconego wokół z o kąt `kat` (flaga obrotWiazan). Wklejane, woła się tylko w Fn.
  const obrocN0 = (t, kat) => {
    const c = fv(cos(kat));
    const s = fv(sin(kat));
    return v3(vec3(t.x.mul(c).sub(t.y.mul(s)), t.x.mul(s).add(t.y.mul(c)), t.z));
  };

  const haszKomorki = (a, b, c) => uint(a.mul(int(73856093)).bitXor(b.mul(int(19349663))).bitXor(c.mul(int(83492791)))).bitAnd(uint(N_KOM - 1));
  const komorkaOsi = (x) => iv(floor(x.mul(uIKom)));

  /** Pole grawitacji w węźle (§ 10.4): stały wektor + punkt + obrót, bez gałęzi po scenie. Wklejane, woła się tylko w Fn. */
  const gNaWezle = (x, v) => {
    const g = v3(uGStala);
    If(uGPunktG.greaterThan(0), () => {
      const e = v3(uGPunktC.sub(x));
      const r2 = fv(dot(e, e).add(1e-6));
      const a = fv(select(uGPunktR0.greaterThan(0), uGPunktG.mul(uGPunktR0).mul(uGPunktR0).div(r2), uGPunktG));
      const t = fv(clamp(uGMiesz.x.sub(x.z).mul(uGMiesz.y), 0, 1));
      const w = fv(select(uGMiesz.y.greaterThan(0), t, float(1)));
      const r = fv(sqrt(r2));
      const kier = v3(e.div(r));
      If(uGRozbPas.greaterThan(0), () => {
        const s = fv(clamp(uKulaR.add(uGRozbPas).sub(r).div(uGRozbPas), 0, 1));
        kier.assign(normalize(mix(normalize(x.sub(uGRozbF)), kier, s)));
      });
      g.assign(g.mul(float(1).sub(t)).add(kier.mul(a.mul(w))));
    });
    If(uGObrotOm.notEqual(0), () => {
      const e = v3(x.sub(uGObrotP));
      const c = fv(dot(e, uGOs));
      g.addAssign(e.sub(uGOs.mul(c)).mul(uGObrotOm.mul(uGObrotOm)));
      g.addAssign(cross(uGOs, v).mul(uGObrotOm.mul(-2)));
    });
    return g.mul(uSkG);
  };

  // ── Kernel F, § 2.5 ── Lista kontrolna gałęzi § 2.11: martwy, fala łamie, krusz, sprężenie i wypiek, rozciąganie, ściskanie, tłumienie,
  // zginanie (dwie gałęzie plastyczne), maska, szkoda i szok, fala, stoi, kontakty z parą, impakt, etykieta, grawitacja i waga, grunt, lepkość.
  const kF = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const ni = uv(uN.add(i));
    const i3 = uv(uint(3).mul(i));
    const pi = v4(wWez.element(i3));
    const xi = v3(pi.xyz);
    const ri = fv(pi.w);
    If(ri.lessThan(0), () => {
      wMaska.element(ni).assign(uint(0));
      wStan.element(ni).x.assign(1);
      Return();
    });
    const vi = v3(wWez.element(i3.add(uint(1))).xyz);
    const bazaSt = uv(uN.mul(uint(2)).add(uint(2).mul(i)));
    const st0 = v4(wStan.element(bazaSt)); // bMax², rozlewW, szokW, iN0
    const st1 = v4(wStan.element(bazaSt.add(uint(1)))); // kUd, aLos, jasność, flagi
    const flagi = uv(uint(st1.w));
    const stoi = uv(flagi.bitAnd(uint(1)).mul(uKotwice));
    const nosny = uv(flagi.shiftRight(uint(1)).bitAnd(uint(1)));
    const si = v4(wStan.element(i)); // S, A, etykieta
    const szI = fv(si.x);
    const aI = fv(si.y);
    const eI = fv(si.z);
    const mI = uv(wMaska.element(i));
    const mNowa = uv(mI);
    const eMin = fv(65535);
    const szSas = fv(0);
    const aSas = fv(0);
    const sv = v3(vec3(0));
    const sn = fv(0);
    const a = v3(vec3(0));
    const baza = uv(uint(36).mul(i));

    Loop({ start: uint(0), end: uint(ND), type: 'uint', condition: '<', name: 'd' }, ({ d }) => {
      const bit = uv(uint(1).shiftLeft(d));
      If(mI.bitAnd(bit).equal(uint(0)), () => { Continue(); });
      const ox = uv(baza.add(uint(2).mul(d)));
      const w1 = v4(wWiaz.element(ox)); // L, D, F0, R0
      const w2 = v4(wWiaz.element(ox.add(uint(1)))); // Ft, Fc, sąsiad jako bity f32
      const nb = uv(floatBitsToUint(w2.z));
      const j = uv(nb.bitAnd(uint(0xffffff)));
      const kl = uv(nb.shiftRight(uint(24)).sub(uint(1)));
      const j3 = uv(uint(3).mul(j));
      const dX = v3(wWez.element(j3).xyz.sub(xi));
      const r = fv(max(length(dX), 1e-4));
      const n = v3(dX.div(r));
      const Lb = fv(w1.x);
      const f = fv(uK.mul(r.sub(Lb)));
      const dmg = fv(w1.y);
      const kap = fv(float(1).sub(dmg));
      const f0z = fv(w1.z);
      const f0b = fv(f0z.mul(uSkF0));
      const R0 = fv(w1.w);
      const sj = v4(wStan.element(j));
      const szJ = fv(sj.x);
      const aJ = fv(sj.y);
      const eJ = fv(sj.z);
      szSas.assign(max(szSas, szJ));
      aSas.assign(max(aSas, aJ));
      // Fala łamie granicę ziaren: próg z hasha PARY, A obu końców sprzed przebiegu, więc zerwanie symetryczne.
      If(kl.lessThan(uint(4)), () => {
        const aB = fv(max(aI, aJ));
        If(aB.greaterThan(uPekaProg), () => {
          const lo = uv(min(i, j));
          const hi = uv(max(i, j));
          const h0 = uv(lo.mul(uint(73856093)).bitXor(hi.mul(uint(19349663))));
          const h1 = uv(h0.bitXor(h0.shiftRight(uint(13))).mul(uint(0x5bd1e995)));
          const h2 = uv(h1.bitXor(h1.shiftRight(uint(15))));
          If(aB.greaterThan(uPekaProg.add(uPekaZakres.mul(float(h2.bitAnd(uint(1023)))).div(1023))), () => {
            mNowa.assign(mNowa.bitAnd(bit.bitNot()));
            Continue();
          });
        });
      });
      const tk = v4(wTabR.element(ciagliwe ? select(kl.lessThan(uint(KLASA_CIAGLA)), uint(REK_KLASA).add(kl), uint(REK_CIAGL - KLASA_CIAGLA).add(kl)) : uint(REK_KLASA).add(kl))); // iT, iC, krusz (, twardy limit wiązania ciągliwego)
      If(tk.z.greaterThan(0), () => {
        kap.mulAssign(max(float(1).sub(tk.z.mul(max(szI, szJ))), 0.03));
      });
      // Sprężenie martwe: siła wzdłuż kierunku projektowego. Wypiek przy uplastycznieniu, obrocie wiązania albo oderwaniu od kotwicy.
      If(f0b.notEqual(0), () => {
        const n0 = obrotWiazan ? obrocN0(wTabR.element(d).xyz, w2.w) : v3(wTabR.element(d).xyz);
        const ft = fv(f.add(f0b));
        const limS = fv(select(ft.greaterThan(0), w2.x, w2.y).mul(kap));
        const oderw = uCap.greaterThan(0).and(max(eI, eJ).greaterThanEqual(uCap));
        If(dot(n, n0).lessThan(uCosWyp).or(ft.abs().greaterThan(limS)).or(oderw), () => {
          Lb.subAssign(f0b.div(uK));
          f0z.assign(0);
          wWiaz.element(ox).assign(vec4(Lb, dmg, 0, R0));
          f.assign(uK.mul(r.sub(Lb)));
        }).Else(() => {
          if (limityF0) {
            const rozcLim = ciagliwe ? select(kl.greaterThanEqual(uint(KLASA_CIAGLA)), tk.w, float(1 + par.rozcHard)) : float(1 + par.rozcHard);
            If(r.greaterThan(R0.mul(rozcLim)).or(r.lessThan(R0.mul(par.sciskHard))), () => { mNowa.assign(mNowa.bitAnd(bit.bitNot())); Continue(); });
          }
          const w = v3(wWez.element(j3.add(uint(1))).xyz.sub(vi));
          sv.addAssign(w);
          sn.addAssign(1);
          const Fb = fv(f.add(uCB.mul(dot(w, n))));
          a.addAssign(n.mul(Fb).add(n0.mul(f0b)));
          eMin.assign(min(eMin, eJ));
          Continue();
        });
      });
      If(f.greaterThan(0), () => {
        const lim = fv(w2.x.mul(kap));
        If(f.greaterThan(lim), () => {
          const nad = fv(f.sub(lim).div(uK));
          Lb.addAssign(nad);
          const dN = fv(dmg.add(nad.mul(tk.x)));
          wWiaz.element(ox).assign(vec4(Lb, dN, f0z, R0));
          f.assign(lim);
          If(dN.greaterThanEqual(1), () => { mNowa.assign(mNowa.bitAnd(bit.bitNot())); Continue(); });
        });
        If(r.greaterThan(R0.mul(ciagliwe ? select(kl.greaterThanEqual(uint(KLASA_CIAGLA)), tk.w, float(1 + par.rozcHard)) : 1 + par.rozcHard)), () => { mNowa.assign(mNowa.bitAnd(bit.bitNot())); Continue(); });
      }).Else(() => {
        const lim = fv(w2.y.mul(kap));
        If(f.negate().greaterThan(lim), () => {
          const nad = fv(f.negate().sub(lim).div(uK));
          Lb.subAssign(nad);
          const dN = fv(dmg.add(nad.mul(tk.y)));
          wWiaz.element(ox).assign(vec4(Lb, dN, f0z, R0));
          f.assign(lim.negate());
          If(dN.greaterThanEqual(1), () => { mNowa.assign(mNowa.bitAnd(bit.bitNot())); Continue(); });
        });
        If(r.lessThan(R0.mul(par.sciskHard)), () => { mNowa.assign(mNowa.bitAnd(bit.bitNot())); Continue(); });
      });
      const w = v3(wWez.element(j3.add(uint(1))).xyz.sub(vi));
      sv.addAssign(w);
      sn.addAssign(1);
      const Fb = fv(f.add(uCB.mul(dot(w, n))));
      a.addAssign(n.mul(Fb));
      eMin.assign(min(eMin, eJ));
    });

    // Zginanie, linie osiowe. Energia zależy tylko od |b|, pięciopunktowo, więc pęd zachowany.
    const bMi = fv(st0.x);
    const kB2 = fv(uKB.mul(2));
    Loop({ start: uint(0), end: uint(6), type: 'uint', condition: '<', name: 'dg' }, ({ dg }) => {
      const bit = uv(uint(1).shiftLeft(dg));
      If(mI.bitAnd(bit).equal(uint(0)), () => { Continue(); });
      const slI = ciagliwe ? uv(floatBitsToUint(wWiaz.element(baza.add(uint(2).mul(dg)).add(uint(1))).z)) : null;
      const j = ciagliwe ? uv(slI.bitAnd(uint(0xffffff))) : uv(floatBitsToUint(wWiaz.element(baza.add(uint(2).mul(dg)).add(uint(1))).z).bitAnd(uint(0xffffff)));
      const xj = v3(wWez.element(uint(3).mul(j)).xyz);
      // Linia przez wiązanie ciągliwe (pręt) nie pęka od zginania: ponad granicą plastyczną bez siły. Klasa obu wiązań linii, więc trzy węzły liczą to samo.
      const ciagI = ciagliwe ? uv(select(slI.shiftRight(uint(24)).greaterThan(uint(KLASA_CIAGLA)), uint(1), uint(0))) : null;
      const mJ = uv(wMaska.element(j));
      const dp = uv(dg.bitXor(uint(1)));
      // Bit sąsiada jest już pod ręką: wiązanie osiowe żyje tylko przy obu bitach (§ 2.5, zabezpieczenie symetrii; w Node nigdy nie działa).
      If(mJ.bitAnd(uint(1).shiftLeft(dp)).equal(uint(0)), () => { mNowa.assign(mNowa.bitAnd(bit.bitNot())); });
      // i jest końcem, środek w j, drugi koniec jj.
      If(mJ.bitAnd(bit).notEqual(uint(0)), () => {
        const slJ = ciagliwe ? uv(floatBitsToUint(wWiaz.element(uint(36).mul(j).add(uint(2).mul(dg)).add(uint(1))).z)) : null;
        const jj = ciagliwe ? uv(slJ.bitAnd(uint(0xffffff))) : uv(floatBitsToUint(wWiaz.element(uint(36).mul(j).add(uint(2).mul(dg)).add(uint(1))).z).bitAnd(uint(0xffffff)));
        const b = v3(xi.add(wWez.element(uint(3).mul(jj)).xyz).sub(xj.mul(2)));
        if (zginLuk) {
          // krzywizna spoczynkowa linii osi x (środek w j): b0 z pola stanu stałego j
          If(dg.lessThan(uint(2)), () => {
            const b0 = fv(wStan.element(uN.mul(uint(2)).add(uint(2).mul(j)).add(uint(1))).z);
            If(b0.greaterThan(0), () => { b.mulAssign(float(1).sub(b0.div(max(length(b), 1e-9)))); });
          });
        }
        const b2 = fv(dot(b, b));
        const bMj = fv(wStan.element(uN.mul(uint(2)).add(uint(2).mul(j))).x);
        If(b2.greaterThan(bMj).and(b2.lessThanEqual(bMj.mul(uZlomB2))), () => {
          a.subAssign(b.mul(uKB.mul(sqrt(bMj.div(b2)))));
        }).ElseIf(b2.greaterThan(bMj), () => {
          if (ciagliwe) {
            If(ciagI.add(select(slJ.shiftRight(uint(24)).greaterThan(uint(KLASA_CIAGLA)), uint(1), uint(0))).equal(uint(0)), () => { mNowa.assign(mNowa.bitAnd(bit.bitNot())); });
          } else mNowa.assign(mNowa.bitAnd(bit.bitNot()));
        }).Else(() => {
          a.subAssign(b.mul(uKB));
        });
      });
      // i jest środkiem: raz na oś (d parzyste), drugi koniec w d ^ 1.
      If(dg.bitAnd(uint(1)).equal(uint(0)).and(mI.bitAnd(uint(1).shiftLeft(dp)).notEqual(uint(0))), () => {
        const slK = ciagliwe ? uv(floatBitsToUint(wWiaz.element(baza.add(uint(2).mul(dp)).add(uint(1))).z)) : null;
        const k = ciagliwe ? uv(slK.bitAnd(uint(0xffffff))) : uv(floatBitsToUint(wWiaz.element(baza.add(uint(2).mul(dp)).add(uint(1))).z).bitAnd(uint(0xffffff)));
        const b = v3(xj.add(wWez.element(uint(3).mul(k)).xyz).sub(xi.mul(2)));
        if (zginLuk) {
          // krzywizna spoczynkowa linii osi x (środek w i): b0 z pola stanu stałego i
          If(dg.equal(uint(0)).and(st1.z.greaterThan(0)), () => { b.mulAssign(float(1).sub(st1.z.div(max(length(b), 1e-9)))); });
        }
        const b2 = fv(dot(b, b));
        If(b2.greaterThan(bMi).and(b2.lessThanEqual(bMi.mul(uZlomB2))), () => {
          a.addAssign(b.mul(kB2.mul(sqrt(bMi.div(b2)))));
        }).ElseIf(b2.greaterThan(bMi), () => {
          if (ciagliwe) {
            If(ciagI.add(select(slK.shiftRight(uint(24)).greaterThan(uint(KLASA_CIAGLA)), uint(1), uint(0))).equal(uint(0)), () => { mNowa.assign(mNowa.bitAnd(bit.bitNot()).bitAnd(uint(1).shiftLeft(dp).bitNot())); });
          } else mNowa.assign(mNowa.bitAnd(bit.bitNot()).bitAnd(uint(1).shiftLeft(dp).bitNot()));
        }).Else(() => {
          a.addAssign(b.mul(kB2));
        });
      });
    });

    wMaska.element(ni).assign(mNowa);

    // Szkoda i szok (prędkości WZGLĘDNE, w próżni bez zmian).
    const sN = fv(max(max(float(1).sub(float(countOneBits(mI)).mul(st0.w)), st0.y.mul(szSas)), szI));
    If(st0.z.greaterThan(0).and(sn.greaterThan(0)), () => {
      const dv = fv(length(sv).div(sn).div(uSzokProg));
      If(dv.greaterThan(1), () => { sN.assign(max(sN, min(st0.z.mul(dv.sub(1)), 0.95))); });
    });
    // Fala, bez dysku. Próg z ramy: 1e30 bez ramy (§ 10.3).
    const aN = fv(aI);
    If(nosny.equal(uint(0)), () => {
      // Względna tylko w bryle oderwanej od kotwic (etykieta = cap: wieża w locie, spadające części). Stojąca konstrukcja liczy ruch względem kotwic, czyli bezwzględny:
      // kikut szybu popchnięty przez przewracającą się wieżę łamie się wtedy, a nie kołysze jak galareta (uwaga użytkownika 2026-11-07).
      // falaPion (demo): połączona z kotwicami liczy tylko prędkość wzdłuż grawitacji stałej (w dół), opis przy fladze.
      const vDol = falaPion ? fv(max(dot(vi, uGStala).div(max(length(uGStala), 1e-6)), 0)) : null;
      const v2Fali = fv(select(uFalaWzgl.greaterThan(0.5).and(eI.greaterThanEqual(uCap)), dot(sv, sv).div(max(sn.mul(sn), 1)), falaPion ? vDol.mul(vDol) : dot(vi, vi)));
      If(v2Fali.greaterThan(uFalaV2), () => {
        const cel = fv(select(szI.greaterThan(par.fala.prog), float(1), aSas.mul(par.fala.oslab)));
        If(cel.greaterThan(aN), () => { aN.addAssign(cel.sub(aN).mul(uFalaTempoH)); });
      });
      sN.assign(max(sN, aN.mul(st1.y).mul(par.fala.aMax)));
    });
    If(stoi.notEqual(uint(0)), () => {
      wStan.element(ni).assign(vec4(sN, aN, 0, 0)); // kotwica i fundament: tylko własne kopie stanu
      Return();
    });

    // Kontakty. Zakleszczenie PARY: względem partnera, pęd zachowany.
    const lb = uv(uint(REK).mul(i));
    const ile = uv(wListaR.element(lb));
    const udar = fv(0);
    Loop({ start: uint(0), end: ile, type: 'uint', condition: '<', name: 'ck' }, ({ ck }) => {
      const j3 = uv(uint(3).mul(wListaR.element(lb.add(uint(1)).add(ck))));
      const pj = v4(wWez.element(j3));
      If(pj.w.lessThan(0), () => { Continue(); });
      const dX = v3(pj.xyz.sub(xi));
      const sm = fv(ri.add(pj.w));
      const r2 = fv(dot(dX, dX));
      If(r2.greaterThanEqual(sm.mul(sm)).or(r2.lessThan(1e-8)), () => { Continue(); });
      const r = fv(sqrt(r2));
      const n = v3(dX.div(r));
      const w = v3(wWez.element(j3.add(uint(1))).xyz.sub(vi));
      const vn = fv(dot(w, n));
      const Fn_ = fv(uKC.mul(sm.sub(r)).sub(uCC.mul(vn)));
      If(Fn_.lessThanEqual(0), () => { Continue(); });
      udar.assign(max(udar, vn.negate()));
      a.subAssign(n.mul(Fn_));
      If(dot(w, w).lessThan(uGruzV2), () => { a.addAssign(w.mul(uGruzP)); });
      const t = v3(w.sub(n.mul(vn)));
      const vt = fv(length(t));
      If(vt.greaterThan(1e-3), () => {
        a.addAssign(t.mul(min(Fn_.mul(par.mu), uCT.mul(vt)).div(vt)));
      });
    });
    If(st1.x.greaterThan(0).and(udar.greaterThan(uKontaktV)), () => {
      sN.assign(max(sN, min(st1.x.mul(udar.div(uKontaktV).sub(1)), 0.95)));
    });

    // Etykieta dla wszystkich węzłów. Przy uCap = 0 wychodzi 0 i nic jej nie czyta (§ 1.6).
    const e = fv(select(eMin.equal(65535), uCap, min(eMin.add(1), uCap)));
    wStan.element(ni).assign(vec4(sN, aN, e, 0));

    // Grawitacja [G] i waga dysku od szkody.
    const gi = v3(gNaWezle(xi, vi));
    If(nosny.notEqual(uint(0)), () => {
      If(e.greaterThanEqual(uCap), () => {
        a.addAssign(gi);
      }).ElseIf(szI.greaterThan(par.wagaProg), () => {
        a.addAssign(gi.mul(min(szI.sub(par.wagaProg).mul(par.wagaS), 1)));
      });
    }).Else(() => {
      a.addAssign(gi);
    });

    // Grunt [G]: bez gruntu uGruntZ = −1e30.
    const zG = fv(uGruntZ.add(uDxP));
    If(xi.z.lessThan(zG), () => {
      const Fg = fv(uKC.mul(zG.sub(xi.z)).sub(uCC.mul(vi.z)));
      If(Fg.greaterThan(0), () => {
        a.addAssign(vec3(0, 0, Fg));
        If(dot(vi, vi).lessThan(uGruzV2), () => { a.subAssign(vi.mul(uGruzP)); });
        const vt = fv(length(vi.xy));
        If(vt.greaterThan(1e-3), () => {
          const sk = fv(min(Fg.mul(par.muGrunt), uCT.mul(vt)).div(vt));
          a.subAssign(vec3(vi.x.mul(sk), vi.y.mul(sk), 0));
        });
      });
    });

    // Gra: skała pod bazą jak grunt, tylko kula: siła wzdłuż normalnej, tłumienie, tarcie styczne. Demo: uKulaR = 0, warunek odpada.
    If(uKulaR.greaterThan(0), () => {
      const eK = v3(xi.sub(uGinieC));
      const dK = fv(length(eK));
      // Tanie odcięcie: nad najwyższym wzgórzem i pasem tłumienia nie ma czego czytać z mapy kształtu.
      If(dK.lessThan(uKulaR.add(float(KULA_POD_J + KULA_PAS_J))), () => {
        const wysK = fv(dK.sub(promienSkalyNa(xi)).sub(uDxP));
        const nK = v3(eK.div(max(dK, 1)));
        const vnK = fv(dot(vi, nK));
        If(wysK.lessThan(0), () => {
          // Uderzenie prawie nieelastyczne: składowa ku skale gaśnie w kilka podkroków. Sama sprężyna z tłumieniem przy 4000 j./s odbijała węzły na pół planety (GRA/t6).
          If(vnK.lessThan(0), () => { a.subAssign(nK.mul(vnK).mul(float(0.7).div(uH))); });
          const FgK = fv(uKC.mul(wysK.negate()).sub(uCC.mul(vnK)));
          If(FgK.greaterThan(0), () => {
            // Sprężyna tylko powoli wypycha z głębi: pełna oddawała węzłowi po uderzeniu ~500 j./s i drobny gruz skakał po skale jak piłeczki.
            If(vnK.lessThan(float(KULA_V_WYJ)), () => { a.addAssign(nK.mul(FgK)); });
            If(dot(vi, vi).lessThan(uGruzV2), () => { a.subAssign(vi.mul(uGruzP)); });
            const vtK = v3(vi.sub(nK.mul(vnK)));
            const vtlK = fv(length(vtK));
            If(vtlK.greaterThan(1e-3), () => {
              a.subAssign(vtK.mul(min(FgK.mul(par.muGrunt), uCT.mul(vtlK)).div(vtlK)));
            });
          });
        });
        // Pas tuż nad skałą gasi odskok, także ten od wiązań małej grudki. Tylko ruch od skały i tylko przy niej: wielka kupa dalej się rozbija, bo jej góra i odłamki lecą ponad pasem, a rozrzut na boki zostaje.
        If(wysK.lessThan(float(KULA_PAS_J)).and(vnK.greaterThan(0)), () => { a.subAssign(nK.mul(vnK).mul(float(KULA_PAS_TLUM))); });
      });
    });

    // Lepkość spoczynkowa [G]: tylko z żywą drogą do kotwicy, etykieta sprzed przebiegu.
    If(eI.lessThan(uCap).and(dot(vi, vi).lessThan(uLepV2)), () => { a.subAssign(vi.mul(uLepL)); });

    wWez.element(i3.add(uint(2))).assign(vec4(a, 0));
  })().compute(MAX).setName('wokF');

  // ── Kernel I, § 2.6 ── Półjawny Euler. Martwy i stojący: tylko kopia stanu.
  const vMax2 = par.vMax * par.vMax;
  const kI = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const ni = uv(uN.add(i));
    wStan.element(i).assign(wStan.element(ni));
    wMaska.element(i).assign(wMaska.element(ni));
    const i3 = uv(uint(3).mul(i));
    const p = v4(wWez.element(i3));
    const fl = uv(uint(wStan.element(uN.mul(uint(2)).add(uint(2).mul(i)).add(uint(1))).w));
    If(p.w.lessThan(0).or(fl.bitAnd(uint(1)).mul(uKotwice).notEqual(uint(0))), () => { Return(); });
    const v = v3(wWez.element(i3.add(uint(1))).xyz.add(wWez.element(i3.add(uint(2))).xyz.mul(uH)));
    const v2 = fv(dot(v, v));
    If(v2.greaterThan(vMax2), () => { v.mulAssign(sqrt(float(vMax2).div(v2))); });
    const xN = v3(p.xyz.add(v.mul(uH)));
    // Gra: bezpiecznik kontaktu ze skałą (kF, uKulaR): węzeł wbity głęboko pod powierzchnię ginie, zamiast wracać z ogromną siłą. Demo: R² = 0, warunek nigdy nie zachodzi.
    const doSkaly = v3(xN.sub(uGinieC));
    const d2Sk = fv(dot(doSkaly, doSkaly));
    const paruje = fv(0);
    // Gra: przy 4 km/s większość gruzu paruje w uderzeniu. Reszta leży, ale nie zakrywa kraterów, które sama zrobiła. Wielka bryła i tak się rozbija, bo jej góra uderza później.
    const rGoryK = fv(uKulaR.add(float(KULA_POD_J)));
    If(uKulaR.greaterThan(0).and(d2Sk.lessThan(rGoryK.mul(rGoryK))).and(dot(v, v).greaterThan(float(KULA_PAR_V * KULA_PAR_V))), () => {
      If(i.mul(uint(2654435761)).shiftRight(uint(24)).lessThan(uint(KULA_PAR_256)).and(sqrt(d2Sk).lessThan(promienSkalyNa(xN))), () => { paruje.assign(1); });
    });
    If(d2Sk.lessThan(uGinieR2).or(paruje.greaterThan(0.5)), () => {
      wWez.element(i3).assign(vec4(xN, -1));
      wWez.element(i3.add(uint(1))).assign(vec4(0));
      wMaska.element(i).assign(uint(0));
      wMaska.element(ni).assign(uint(0));
      Return();
    });
    wWez.element(i3.add(uint(1))).assign(vec4(v, 0));
    wWez.element(i3).assign(vec4(xN, p.w));
  })().compute(MAX).setName('wokI');

  // ── Lista kontaktów, § 2.7 ──
  const kZerujPo = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const p = v4(wWezR.element(uint(3).mul(i)));
    If(p.w.lessThan(0), () => { Return(); });
    const h = uv(haszKomorki(komorkaOsi(p.x), komorkaOsi(p.y), komorkaOsi(p.z)));
    wKomLiczW.element(h).assign(uint(0));
  })().compute(MAX).setName('wokZerujPo');

  const kWstaw = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const p = v4(wWezR.element(uint(3).mul(i)));
    If(p.w.lessThan(0), () => { Return(); });
    const h = uv(haszKomorki(komorkaOsi(p.x), komorkaOsi(p.y), komorkaOsi(p.z)));
    const q = atomicAdd(wKomLiczA.element(h), uint(1)).toVar();
    If(q.lessThan(uint(S)), () => { wKomSloty.element(h.mul(uint(S)).add(q)).assign(i); });
  })().compute(MAX).setName('wokWstaw');

  const kLista = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const lb = uv(uint(REK).mul(i));
    const p = v4(wWezR.element(uint(3).mul(i)));
    If(p.w.lessThan(0), () => { wLista.element(lb).assign(uint(0)); Return(); });
    const xi = v3(p.xyz);
    const a0 = komorkaOsi(p.x);
    const b0 = komorkaOsi(p.y);
    const c0 = komorkaOsi(p.z);
    const ijk = uv(wIjkR.element(i));
    const mI = uv(wMaskaR.element(i));
    const l = uv(uint(0));
    Loop({ start: int(-1), end: int(2), type: 'int', condition: '<', name: 'dc' }, ({ dc }) => {
      Loop({ start: int(-1), end: int(2), type: 'int', condition: '<', name: 'db' }, ({ db }) => {
        Loop({ start: int(-1), end: int(2), type: 'int', condition: '<', name: 'da' }, ({ da }) => {
          const ca = iv(a0.add(da));
          const cb = iv(b0.add(db));
          const cc = iv(c0.add(dc));
          const h = uv(haszKomorki(ca, cb, cc));
          const ile = uv(min(wKomLiczR.element(h), uint(S)));
          Loop({ start: uint(0), end: ile, type: 'uint', condition: '<', name: 'q' }, ({ q }) => {
            const j = uv(wKomSlotyR.element(h.mul(uint(S)).add(q)));
            If(j.equal(i), () => { Continue(); });
            const pj = v3(wWezR.element(uint(3).mul(j)).xyz);
            const dX = v3(pj.sub(xi));
            // Najpierw zasięg: odrzuca około 80% kandydatów przed trzema floor (§ 2.7).
            If(dot(dX, dX).greaterThanEqual(uZasieg2), () => { Continue(); });
            If(komorkaOsi(pj.x).notEqual(ca).or(komorkaOsi(pj.y).notEqual(cb)).or(komorkaOsi(pj.z).notEqual(cc)), () => { Continue(); });
            const ij2 = uv(wIjkR.element(j));
            // Ta sama grupa i sąsiednia komórka siatki budynku: żywe wiązanie wyłącza kontakt.
            If(ij2.shiftRight(uint(30)).equal(ijk.shiftRight(uint(30))), () => {
              const di = iv(int(ij2.bitAnd(uint(1023))).sub(int(ijk.bitAnd(uint(1023)))));
              const dj = iv(int(ij2.shiftRight(uint(10)).bitAnd(uint(1023))).sub(int(ijk.shiftRight(uint(10)).bitAnd(uint(1023)))));
              const dk = iv(int(ij2.shiftRight(uint(20)).bitAnd(uint(1023))).sub(int(ijk.shiftRight(uint(20)).bitAnd(uint(1023)))));
              If(di.greaterThanEqual(int(-1)).and(di.lessThanEqual(int(1))).and(dj.greaterThanEqual(int(-1))).and(dj.lessThanEqual(int(1))).and(dk.greaterThanEqual(int(-1))).and(dk.lessThanEqual(int(1))), () => {
                const lut = fv(wTabR.element(uint(int(REK_LUT).add(dk.add(int(1)).mul(int(9))).add(dj.add(int(1)).mul(int(3))).add(di).add(int(1)))).x);
                If(lut.greaterThanEqual(0), () => {
                  If(mI.bitAnd(uint(1).shiftLeft(uint(lut))).notEqual(uint(0)), () => { Continue(); });
                });
              });
            });
            If(l.lessThan(uint(M)), () => {
              wLista.element(lb.add(uint(1)).add(l)).assign(j);
              l.addAssign(uint(1));
            });
          });
        });
      });
    });
    wLista.element(lb).assign(l);
  })().compute(MAX).setName('wokLista');

  // ── Zdarzenia, § 2.8 ── Cudzych zapisów nie ma: kCzas i kKrater oznaczają w S, kCzysc czyści własne bity każdego węzła, kCzyscS sprowadza S do ≤ 1.
  const flagiWezla = (wS, i) => uv(uint(wS.element(uN.mul(uint(2)).add(uint(2).mul(i)).add(uint(1))).w));

  /** Usunięcie: węzeł martwy, prędkość 0, S = 1, własne maski 0 (§ 2.8, jak `usun`). */
  const usunWezel = (i, i3, p) => {
    wWez.element(i3).assign(vec4(p.xyz, -1));
    wWez.element(i3.add(uint(1))).assign(vec4(0));
    wMaska.element(i).assign(uint(0));
    wMaska.element(uN.add(i)).assign(uint(0));
    wStan.element(i).x.assign(1);
  };

  const kCzas = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const t = fv(wCzasU.element(i));
    If(t.abs().greaterThan(uT), () => { Return(); }); // brak zdarzenia: 1e30
    wCzasU.element(i).assign(uBrakCzasu);
    const i3 = uv(uint(3).mul(i));
    const p = v4(wWez.element(i3));
    If(p.w.lessThan(0), () => { Return(); });
    If(t.greaterThan(0), () => {
      usunWezel(i, i3, p);
    }).Else(() => {
      const zostaw = uv(flagiWezla(wStan, i).bitAnd(uint(BIT_ZOSTAW)));
      const znak = fv(2);
      If(zostaw.notEqual(uint(0)), () => { znak.assign(3); });
      wStan.element(i).x.assign(znak);
    });
  })().compute(MAX).setName('wokCzas');

  const kCzysc = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const ni = uv(uN.add(i));
    const wI = fv(wWezR.element(uint(3).mul(i)).w);
    If(wI.lessThan(0), () => { wMaska.element(ni).assign(uint(0)); Return(); });
    const mI = uv(wMaska.element(i));
    const mN = uv(mI);
    const sI = fv(wStanR.element(i).x);
    const baza = uv(uint(36).mul(i));
    Loop({ start: uint(0), end: uint(ND), type: 'uint', condition: '<', name: 'd' }, ({ d }) => {
      const bit = uv(uint(1).shiftLeft(d));
      If(mI.bitAnd(bit).equal(uint(0)), () => { Continue(); });
      const nb = uv(floatBitsToUint(wWiazR.element(baza.add(uint(2).mul(d)).add(uint(1))).z));
      const j = uv(nb.bitAnd(uint(0xffffff)));
      const kl = uv(nb.shiftRight(uint(24)).sub(uint(1)));
      const sJ = fv(wStanR.element(j).x);
      const wJ = fv(wWezR.element(uint(3).mul(j)).w);
      const miedzyZiarnami = uv(uint(0));
      If(kl.lessThan(uint(6)), () => { miedzyZiarnami.assign(uint(1)); });
      If(wJ.lessThan(0).or(sJ.equal(2)).or(sI.equal(2)).or(miedzyZiarnami.notEqual(uint(0)).and(sJ.equal(3).or(sI.equal(3)))), () => {
        mN.assign(mN.bitAnd(bit.bitNot()));
      });
    });
    wMaska.element(ni).assign(mN);
    // Żar (§ 4.8): numer klatki + 1, tylko obraz. Jak w Node: węzeł, któremu eksplozja naprawdę zabrała wiązanie, stąd tu, nie w kKrater. S = 3 w strefie pasa nie tnie wnętrza ziarna, a luźny gruz nie ma czego tracić:
    // zapis przy samym znaku S dawał równą żółtą łatę na całą kulę zamiast kratki po granicach ziaren (.tmp/woksele-demo/P4/c/S5v_t3.00.png kontra film/klatki/S5v_cala/k00180.jpg). Klatka kCzas bez krateru nie żarzy.
    If(uKraterN.greaterThan(uint(0)).and(sI.greaterThan(1)).and(mN.notEqual(mI)), () => { wZar.element(i).assign(uT); });
  })().compute(MAX).setName('wokCzysc');

  const kCzyscS = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    wMaska.element(i).assign(wMaska.element(uN.add(i)));
    const s = fv(wStan.element(i).x);
    If(s.greaterThan(1), () => { wStan.element(i).x.assign(1); });
  })().compute(MAX).setName('wokCzyscS');

  // ── Strzał i kratery ── kZerujCel, kCel: promień do najbliższego żywego węzła. kKraterCel: środek każdego rzędu do wBlastK, z flagą w .w, PRZED kKrater:
  // nosiciel leży w swojej kuli i ginie w kKrater, więc jego w < 0 nie może być czytane w tym samym przebiegu.
  const kZerujCel = Fn(() => {
    If(instanceIndex.greaterThanEqual(uint(1)), () => { Return(); });
    wLiczW.element(uint(L_CEL)).assign(uint(POMIJANY_CEL));
  })().compute(1).setName('wokZerujCel');

  const kCel = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const p = v4(wWezR.element(uint(3).mul(i)));
    If(p.w.lessThan(0), () => { Return(); });
    const e = v3(p.xyz.sub(uCelO));
    const t = fv(dot(e, uCelDir));
    If(t.lessThanEqual(0), () => { Return(); });
    If(dot(e, e).sub(t.mul(t)).lessThan(uCelProg2), () => {
      atomicMin(wLiczA.element(uint(L_CEL)), uint(t.mul(8)));
    });
  })().compute(MAX).setName('wokCel');

  const kKraterCel = Fn(() => {
    const r = instanceIndex;
    If(r.greaterThanEqual(uKraterN), () => { Return(); });
    const b = uv(uint(3).mul(r));
    const w0 = v4(uKrater.element(b));
    const w1 = v4(uKrater.element(b.add(uint(1))));
    const c = v3(w0.xyz);
    const vn = v3(vec3(0));
    const wazny = fv(1);
    If(w1.w.greaterThanEqual(0), () => {
      const pn = v4(wWezR.element(uint(3).mul(uint(w1.w))));
      c.assign(pn.xyz);
      vn.assign(wWezR.element(uint(3).mul(uint(w1.w)).add(uint(1))).xyz);
      If(pn.w.lessThan(0), () => { wazny.assign(0); }); // martwy nosiciel: pominięcie
    }).ElseIf(w1.w.lessThan(-1.5), () => {
      const T = uv(wLiczR.element(uint(L_CEL)));
      If(T.equal(uint(POMIJANY_CEL)), () => { wazny.assign(0); });
      c.assign(uCelO.add(uCelDir.mul(float(T).div(8))));
    });
    wBlastK.element(uint(w1.z)).assign(vec4(c, wazny));
    // Rekord błysku (§ 4.8): w2 = (usuwa stojące, slot + BLYSKI · liczba cząstek kłębu, moc, r ognia). Pudło i martwy nosiciel: moc 0.
    const w2 = v4(uKrater.element(b.add(uint(2))));
    const sl = uv(uint(w2.y));
    const s3 = uv(uint(3).mul(sl.mod(uint(BLYSKI))));
    wBlysk.element(s3).assign(vec4(c, uT));
    wBlysk.element(s3.add(uint(1))).assign(vec4(vn, w2.z.mul(wazny)));
    wBlysk.element(s3.add(uint(2))).assign(vec4(w2.w, uT.mul(7).add(float(sl.mod(uint(BLYSKI)))), float(sl.div(uint(BLYSKI))), 1));
  })().compute(KRATER_N).setName('wokKraterCel');

  const kKrater = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const i3 = uv(uint(3).mul(i));
    const p = v4(wWez.element(i3));
    If(p.w.lessThan(0), () => { Return(); });
    const fl = uv(flagiWezla(wStan, i));
    const stoi = uv(fl.bitAnd(uint(1)).mul(uKotwice));
    const pas = uv(fl.bitAnd(uint(BIT_PAS)));
    const usun = uv(uint(0));
    const znak = fv(0);
    Loop({ start: uint(0), end: uKraterN, type: 'uint', condition: '<', name: 'kr' }, ({ kr }) => {
      const b = uv(uint(3).mul(kr));
      const w0 = v4(uKrater.element(b));
      const w1 = v4(uKrater.element(b.add(uint(1))));
      const w2 = v4(uKrater.element(b.add(uint(2))));
      const ck = v4(wBlastKR.element(uint(w1.z)));
      If(ck.w.lessThanEqual(0), () => { Continue(); });
      const e = v3(p.xyz.sub(ck.xyz));
      const q2 = fv(dot(e, e));
      If(q2.greaterThanEqual(w0.w), () => { Continue(); });
      If(q2.lessThan(w1.x), () => {
        usun.assign(uint(1));
      }).ElseIf(stoi.notEqual(uint(0)).and(w2.x.greaterThan(0)), () => {
        usun.assign(uint(1));
      }).ElseIf(q2.lessThan(w1.y), () => {
        znak.assign(2);
      }).ElseIf(pas.notEqual(uint(0)).and(znak.lessThan(2)), () => {
        znak.assign(3);
      });
    });
    If(usun.notEqual(uint(0)), () => {
      usunWezel(i, i3, p);
    }).ElseIf(znak.greaterThan(0), () => {
      wStan.element(i).x.assign(znak);
    });
  })().compute(MAX).setName('wokKrater');

  // ── Pchnięcie, § 2.8 ── Stały przecinek z zaokrągleniem: suma atomowa, odjęta średnia zbioru, ten sam q we wszystkich trzech przebiegach.
  // AGENT: q leży między przebiegami w wWez[3i+2] (w = 1: trafiony). kF i tak nadpisze to pole przed kI, a kolejny kernel nie liczy dv drugi raz, więc sterownik nie może dać innego zaokrąglenia.
  const sumaA = (k) => float(int(uv(atomicLoad(wLiczA.element(uint(k))))));
  const sumaR = (k) => float(int(uv(wLiczR.element(uint(k)))));

  const kZerujWybuch = Fn(() => {
    const k = instanceIndex;
    If(k.greaterThanEqual(uint(LICZ_N)), () => { Return(); });
    If(k.lessThan(uint(L_P)), () => { Return(); }); // głowice i cel zostają: dlatego kernel, nie zapis z CPU
    wLiczW.element(k).assign(uint(0));
  })().compute(LICZ_N).setName('wokZerujWybuch');

  const kWybuchSuma = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const i3 = uv(uint(3).mul(i));
    const p = v4(wWez.element(i3));
    If(p.w.lessThan(0), () => { Return(); });
    If(flagiWezla(wStanR, i).bitAnd(uint(1)).mul(uKotwice).notEqual(uint(0)), () => { Return(); });
    const dv = v3(vec3(0));
    const traf = uv(uint(0));
    Loop({ start: uint(0), end: uBlastN, type: 'uint', condition: '<', name: 'bl' }, ({ bl }) => {
      const r0 = v4(uBlast.element(uint(2).mul(bl)));
      const r1 = v4(uBlast.element(uint(2).mul(bl).add(uint(1))));
      const c = v3(r0.xyz);
      If(r1.y.greaterThanEqual(0), () => {
        const ck = v4(wBlastKR.element(uint(r1.y)));
        If(ck.w.lessThanEqual(0), () => { Continue(); });
        c.assign(ck.xyz.add(vec3(0, 0, r1.z)));
      });
      const e = v3(p.xyz.sub(c));
      const r2 = fv(dot(e, e));
      If(r2.greaterThanEqual(r0.w.mul(r0.w)), () => { Continue(); });
      const r = fv(sqrt(r2).add(1e-6));
      dv.addAssign(e.mul(r1.x.mul(float(1).sub(r.div(r0.w))).div(r)));
      traf.assign(uint(1));
    });
    If(traf.equal(uint(0)), () => { Return(); });
    const qx = iv(int(round(dv.x.mul(64))));
    const qy = iv(int(round(dv.y.mul(64))));
    const qz = iv(int(round(dv.z.mul(64))));
    atomicAdd(wLiczA.element(uint(L_P)), uint(qx));
    atomicAdd(wLiczA.element(uint(L_P + 1)), uint(qy));
    atomicAdd(wLiczA.element(uint(L_P + 2)), uint(qz));
    atomicAdd(wLiczA.element(uint(L_M)), uint(1));
    atomicAdd(wLiczA.element(uint(L_S)), uint(int(round(p.x))));
    atomicAdd(wLiczA.element(uint(L_S + 1)), uint(int(round(p.y))));
    atomicAdd(wLiczA.element(uint(L_S + 2)), uint(int(round(p.z))));
    atomicMax(wLiczA.element(uint(L_QMAX)), uint(round(length(dv).mul(64))));
    wWez.element(i3.add(uint(2))).assign(vec4(float(qx), float(qy), float(qz), 1));
  })().compute(MAX).setName('wokWybuchSuma');

  const kWybuchMoment = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const i3 = uv(uint(3).mul(i));
    const p = v4(wWezR.element(i3));
    If(p.w.lessThan(0), () => { Return(); });
    const q4 = v4(wWezR.element(i3.add(uint(2))));
    If(q4.w.lessThanEqual(0), () => { Return(); });
    const iM = fv(float(1).div(sumaA(L_M)));
    const e = v3(p.xyz.sub(vec3(sumaA(L_S), sumaA(L_S + 1), sumaA(L_S + 2)).mul(iM)));
    const dv = v3(q4.xyz.div(64).sub(vec3(sumaA(L_P), sumaA(L_P + 1), sumaA(L_P + 2)).mul(iM).div(64)));
    const L = v3(cross(e, dv).mul(16));
    atomicAdd(wLiczA.element(uint(L_L)), uint(int(round(L.x))));
    atomicAdd(wLiczA.element(uint(L_L + 1)), uint(int(round(L.y))));
    atomicAdd(wLiczA.element(uint(L_L + 2)), uint(int(round(L.z))));
    const xx = fv(e.x.mul(e.x)), yy = fv(e.y.mul(e.y)), zz = fv(e.z.mul(e.z));
    atomicAdd(wLiczA.element(uint(L_I)), uint(int(round(yy.add(zz).div(16)))));
    atomicAdd(wLiczA.element(uint(L_I + 1)), uint(int(round(xx.add(zz).div(16)))));
    atomicAdd(wLiczA.element(uint(L_I + 2)), uint(int(round(xx.add(yy).div(16)))));
    atomicAdd(wLiczA.element(uint(L_I + 3)), uint(int(round(e.x.mul(e.y).negate().div(16)))));
    atomicAdd(wLiczA.element(uint(L_I + 4)), uint(int(round(e.x.mul(e.z).negate().div(16)))));
    atomicAdd(wLiczA.element(uint(L_I + 5)), uint(int(round(e.y.mul(e.z).negate().div(16)))));
  })().compute(MAX).setName('wokWybuchMoment');

  const kWybuch = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const i3 = uv(uint(3).mul(i));
    const p = v4(wWez.element(i3));
    If(p.w.lessThan(0), () => { Return(); });
    const q4 = v4(wWez.element(i3.add(uint(2))));
    If(q4.w.lessThanEqual(0), () => { Return(); });
    const m = fv(sumaR(L_M));
    const iM = fv(float(1).div(m));
    const dv = v3(q4.xyz.div(64).sub(vec3(sumaR(L_P), sumaR(L_P + 1), sumaR(L_P + 2)).mul(iM).div(64)));
    If(uZerujL.notEqual(uint(0)).and(m.greaterThanEqual(64)), () => {
      const e = v3(p.xyz.sub(vec3(sumaR(L_S), sumaR(L_S + 1), sumaR(L_S + 2)).mul(iM)));
      // Tensor w jednostkach 1/16, moment w 16: ω = I⁻¹·L, razem dzielnik 256.
      const Ixx = fv(sumaR(L_I)), Iyy = fv(sumaR(L_I + 1)), Izz = fv(sumaR(L_I + 2)), Ixy = fv(sumaR(L_I + 3)), Ixz = fv(sumaR(L_I + 4)), Iyz = fv(sumaR(L_I + 5));
      const A = fv(Iyy.mul(Izz).sub(Iyz.mul(Iyz)));
      const B = fv(Ixz.mul(Iyz).sub(Ixy.mul(Izz)));
      const C = fv(Ixy.mul(Iyz).sub(Ixz.mul(Iyy)));
      const det = fv(Ixx.mul(A).add(Ixy.mul(B)).add(Ixz.mul(C)));
      const sl = fv(Ixx.add(Iyy).add(Izz).div(3));
      If(det.abs().greaterThan(sl.mul(sl).mul(sl).mul(1e-3)), () => {
        const Lx = fv(sumaR(L_L)), Ly = fv(sumaR(L_L + 1)), Lz = fv(sumaR(L_L + 2));
        const E = fv(Ixx.mul(Izz).sub(Ixz.mul(Ixz)));
        const F = fv(Ixy.mul(Ixz).sub(Ixx.mul(Iyz)));
        const H = fv(Ixx.mul(Iyy).sub(Ixy.mul(Ixy)));
        const w = v3(vec3(A.mul(Lx).add(B.mul(Ly)).add(C.mul(Lz)), B.mul(Lx).add(E.mul(Ly)).add(F.mul(Lz)), C.mul(Lx).add(F.mul(Ly)).add(H.mul(Lz))).div(det).div(256));
        const u = v3(cross(w, e));
        // Bez obcięcia pięć węzłów w linii dostaje 10 303 j./s (§ 2.8).
        const uMax = fv(float(wLiczR.element(uint(L_QMAX))).div(64));
        const ul = fv(length(u));
        If(ul.greaterThan(uMax), () => { u.mulAssign(uMax.div(ul)); });
        dv.subAssign(u);
      });
    });
    wWez.element(i3.add(uint(1))).assign(vec4(wWez.element(i3.add(uint(1))).xyz.add(dv), 0));
  })().compute(MAX).setName('wokWybuch');

  // Gra: węzły przy powierzchni skały (leżące i martwe w niej), po kubełkach rzutu XY. Liczone od zera przy każdym odczycie (co 0,25 s, tylko po HP 0), poza krokiem: bez atomika i bufora w kF. Węzły z kraterów giną daleko od kuli, więc się nie liczą.
  const kGinieZeruj = Fn(() => {
    If(instanceIndex.greaterThanEqual(uint(GINIE_BOK * GINIE_BOK)), () => { Return(); });
    wGinieW.element(instanceIndex).assign(uint(0));
  })().compute(GINIE_BOK * GINIE_BOK).setName('wokGinieZeruj');
  const kGinieLicz = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const p = v4(wWezR.element(uint(3).mul(i)));
    const e = v3(p.xyz.sub(uGinieC));
    const dl = fv(length(e));
    If(dl.greaterThanEqual(uKulaR.add(float(KULA_POD_J))), () => { Return(); });
    If(dl.greaterThanEqual(promienSkalyNa(p.xyz).add(float(60))), () => { Return(); });
    // Poza siatką nie liczy się wcale: przycięcie do brzegu robiło z węzłów, które tam zabłądziły, proste rzędy kraterów.
    const fx = fv(floor(p.x.sub(uGinieMin.x).div(uGinieKom)));
    const fy = fv(floor(p.y.sub(uGinieMin.y).div(uGinieKom)));
    If(fx.lessThan(0).or(fy.lessThan(0)).or(fx.greaterThanEqual(float(GINIE_BOK))).or(fy.greaterThanEqual(float(GINIE_BOK))), () => { Return(); });
    const kx = uv(uint(fx));
    const ky = uv(uint(fy));
    atomicAdd(wGinieA.element(ky.mul(uint(GINIE_BOK)).add(kx)), uint(1));
  })().compute(MAX).setName('wokGinieLicz');
  const listaGinie = [kGinieZeruj, kGinieLicz];

  // Gra: kotwice puszczają falą od punktu (upadek bazy): węzeł w kole traci bit kotwicy. Baza uderza wtedy w skałę po kolei, od środka na zewnątrz, a nie całym obrysem naraz.
  const uPuscC = uniform(new THREE.Vector2()).setName('uPuscC');
  const uPuscR2 = uniform(0).setName('uPuscR2');
  const kPusc = Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const fl = uv(flagiWezla(wStan, i));
    If(fl.bitAnd(uint(1)).equal(uint(0)), () => { Return(); });
    const p = v4(wWezR.element(uint(3).mul(i)));
    const dx = fv(p.x.sub(uPuscC.x));
    const dy = fv(p.y.sub(uPuscC.y));
    If(dx.mul(dx).add(dy.mul(dy)).greaterThanEqual(uPuscR2), () => { Return(); });
    wStan.element(uN.mul(uint(2)).add(uint(2).mul(i)).add(uint(1))).w.assign(float(fl.sub(uint(1))));
  })().compute(MAX).setName('wokPusc');

  // Gra: cała część naraz (węzły [uPcOd, uPcDo) nad uPcZMin) traci kotwice i sprężenie, bez wypieku, z obrotem startowym ω × (x − p).
  // Kotwice puszczane węzeł po węźle zostawiały sprężenie na 0,47 s (etykieta szła do cap), a dolna warstwa brała całą reakcję: bryła pękała w locie, zanim w coś uderzyła.
  // Z uPcZMin w środku bryły to także CIĘCIE: wiązania do węzłów tej części po drugiej stronie płaszczyzny znikają (obie kopie maski, każdy koniec czyści swoją, z tych samych pozycji, więc symetrycznie).
  // Kratery szyi zostawiały pojedyncze wiązania, a wieża na nich wracała do pionu jak na sprężynie. uPcKotw = 1: węzły pod cięciem stają w miejscu (kotwica) do puszczenia całej części przy upadku: kikut się nie kołysze.
  const kPuscCzesc = Fn(() => {
    const i = instanceIndex;
    If(i.lessThan(uPcOd).or(i.greaterThanEqual(uPcDo)).or(i.greaterThanEqual(uN)), () => { Return(); });
    const i3 = uv(uint(3).mul(i));
    const p = v4(wWez.element(i3));
    If(p.w.lessThan(0), () => { Return(); });
    const pod = uv(select(p.z.lessThan(uPcZMin), uint(1), uint(0)));
    const bazaW = uv(uint(36).mul(i));
    const m = uv(wMaska.element(i));
    Loop({ start: uint(0), end: uint(ND), type: 'uint', condition: '<', name: 'd' }, ({ d }) => {
      const bit = uv(uint(1).shiftLeft(d));
      If(m.bitAnd(bit).equal(uint(0)), () => { Continue(); });
      const j = uv(floatBitsToUint(wWiaz.element(bazaW.add(uint(2).mul(d)).add(uint(1))).z).bitAnd(uint(0xffffff)));
      If(j.lessThan(uPcOd).or(j.greaterThanEqual(uPcDo)), () => { Continue(); });
      const podJ = uv(select(wWez.element(uint(3).mul(j)).z.lessThan(uPcZMin), uint(1), uint(0)));
      If(podJ.notEqual(pod), () => { m.assign(m.bitAnd(bit.bitNot())); });
    });
    wMaska.element(i).assign(m);
    wMaska.element(uN.add(i)).assign(m);
    const fl = uv(flagiWezla(wStan, i));
    const iFl = uv(uN.mul(uint(2)).add(uint(2).mul(i)).add(uint(1)));
    If(pod.notEqual(uint(0)), () => {
      If(uPcKotw.greaterThan(0.5).and(fl.bitAnd(uint(1)).equal(uint(0))), () => {
        wStan.element(iFl).w.assign(float(fl.add(uint(1))));
        wWez.element(i3.add(uint(1))).assign(vec4(0, 0, 0, wWez.element(i3.add(uint(1))).w));
      });
      Return();
    });
    If(fl.bitAnd(uint(1)).notEqual(uint(0)), () => {
      wStan.element(iFl).w.assign(float(fl.sub(uint(1))));
    });
    wStan.element(i).z.assign(uCap);
    wStan.element(uN.add(i)).z.assign(uCap);
    const baza = uv(uint(36).mul(i));
    Loop({ start: uint(0), end: uint(ND), type: 'uint', condition: '<', name: 'd' }, ({ d }) => {
      wWiaz.element(baza.add(uint(2).mul(d))).z.assign(0);
    });
    const vv = v4(wWez.element(i3.add(uint(1))));
    wWez.element(i3.add(uint(1))).assign(vec4(vv.xyz.add(cross(uPcOm, p.xyz.sub(uPcPiv))), vv.w));
  })().compute(MAX).setName('wokPuscCzesc');

  // ── Statek (demo, flaga `statek`) ── Kadłub: obrys z pola odległości (sprite, ujemne wewnątrz) wyciągnięty w z o ±uStH.z; środek uStC, kurs uStTh, prędkość uStV, obrót uStOm wokół z.
  // Pozę w podkroku liczy kernel z licznika podkroków (wStatek[ST_TAKT], kStatekTakt): kadłub jedzie ciągle, a nie skokiem co krok 1/60 s (przy 1500 j./s to 25 j., ponad pół komórki).
  // Węzeł w kadłubie: wypchnięty najkrótszą drogą (obrys albo wierzch / spód, najwyżej ST_PCH_MAX · dx na podkrok), prędkość wchodząca w kadłub zdjęta (zderzenie nieelastyczne), tarcie styczne uStMu.
  // Kotwica pod kadłubem puszcza: kadłub wyrywa węzeł z fundamentu. Zmiana prędkości węzłów (masa 1) idzie atomikami do wStatek: [0..2] Σ Δv, [3] Σ moment z, [4] styki, [5] wyrwane kotwice;
  // strona oddaje to kadłubowi (−Σ Δv / masa) po odczycie (odczytStatku, kopia przed zerowaniem w kolejce GPU).
  const ST_N = 8, ST_TAKT = 6, ST_KROK = 7;
  const ST_SKALA = 16; // Δv w 1/16 j./s: pchanie ciężkiej bryły to małe Δv na podkrok, a suma klatki mieści się w i32
  const ST_SKALA_M = 1 / 64; // moment: d [j.] · Δv · ST_SKALA / 64
  const ST_PCH_MAX = 0.5; // najdalsze wypchnięcie w podkroku, w dx: statek postawiony w budowli wypycha ją stopniowo
  const aStatek = statek ? new THREE.StorageInstancedBufferAttribute(new Uint32Array(ST_N), 1) : null;
  const wStatekA = statek ? storage(aStatek, 'uint', ST_N).setName('wokStatek').toAtomic() : null;
  const wStatekW = statek ? storage(aStatek, 'uint', ST_N).setName('wokStatek') : null;
  // statekZ: cztery kanały na teksel (r — pole odległości rzutu, g — wierzch, b — spód kadłuba [j., układ kadłuba], a — wolne).
  const sdfDane = statek ? new Uint16Array(STATEK_SDF.szer * STATEK_SDF.wys * (statekZ ? 4 : 1)).fill(statekZ ? 0 : THREE.DataUtils.toHalfFloat(1000)) : null;
  if (sdfDane && statekZ) for (let k = 0; k < sdfDane.length; k += 4) sdfDane[k] = THREE.DataUtils.toHalfFloat(1000);
  const sdfTex = statek ? new THREE.DataTexture(sdfDane, STATEK_SDF.szer, STATEK_SDF.wys, statekZ ? THREE.RGBAFormat : THREE.RedFormat, THREE.HalfFloatType) : null;
  if (sdfTex) {
    sdfTex.minFilter = THREE.LinearFilter;
    sdfTex.magFilter = THREE.LinearFilter;
    sdfTex.generateMipmaps = false;
    sdfTex.needsUpdate = true;
  }
  const uStAkt = uniform(0).setName('uStAkt');
  const uStC = uniform(new THREE.Vector3()).setName('uStC');
  const uStTh = uniform(0).setName('uStTh');
  const uStH = uniform(new THREE.Vector3(900, 400, 150)).setName('uStH'); // pół długości i szerokości prostokąta pola odległości, pół wysokości kadłuba
  const uStV = uniform(new THREE.Vector3()).setName('uStV');
  const uStOm = uniform(0).setName('uStOm');
  const uStMu = uniform(0.3).setName('uStMu');
  const uStKrok = uniform(0, 'uint').setName('uStKrok');
  const kStatekTakt = statek ? Fn(() => {
    If(instanceIndex.greaterThanEqual(uint(1)), () => { Return(); });
    If(wStatekW.element(uint(ST_KROK)).notEqual(uStKrok), () => {
      wStatekW.element(uint(ST_KROK)).assign(uStKrok);
      wStatekW.element(uint(ST_TAKT)).assign(uint(1));
    }).Else(() => {
      wStatekW.element(uint(ST_TAKT)).assign(wStatekW.element(uint(ST_TAKT)).add(uint(1)));
    });
  })().compute(1).setName('wokStatekTakt') : null;
  const kStatekZeruj = statek ? Fn(() => {
    If(instanceIndex.greaterThanEqual(uint(ST_TAKT)), () => { Return(); });
    wStatekW.element(instanceIndex).assign(uint(0));
  })().compute(ST_TAKT).setName('wokStatekZeruj') : null;
  const kStatek = statek ? Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN).or(uStAkt.lessThan(0.5)), () => { Return(); });
    const i3 = uv(uint(3).mul(i));
    const p = v4(wWez.element(i3));
    If(p.w.lessThan(0), () => { Return(); });
    const t = fv(float(atomicLoad(wStatekA.element(uint(ST_TAKT)))).mul(uH));
    const th = fv(uStTh.add(uStOm.mul(t)));
    const c = fv(cos(th));
    const s = fv(sin(th));
    const d = v3(p.xyz.sub(uStC.add(uStV.mul(t))));
    const lx = fv(d.x.mul(c).add(d.y.mul(s)));
    const ly = fv(d.y.mul(c).sub(d.x.mul(s)));
    const r = fv(p.w);
    If(lx.abs().greaterThan(uStH.x.add(r)).or(ly.abs().greaterThan(uStH.y.add(r))).or(d.z.abs().greaterThan(uStH.z.add(r))), () => { Return(); });
    const uu = fv(lx.div(uStH.x.mul(2)).add(0.5));
    const vv = fv(ly.div(uStH.y.mul(2)).add(0.5));
    // statekZ: wierzch i spód kadłuba z tekstury (bryła z mapy wysokości modelu), bez niego płyta ±uStH.z — graf i kolejność węzłów jak dotąd.
    const tx = statekZ ? v4(texture(sdfTex, vec2(uu, vv)).level(0)) : null;
    const sd = statekZ ? fv(tx.r) : fv(texture(sdfTex, vec2(uu, vv)).level(0).r);
    const penXY = fv(r.sub(sd));
    If(penXY.lessThanEqual(0), () => { Return(); });
    const penG = statekZ ? fv(tx.g.add(r).sub(d.z)) : null;
    const penD = statekZ ? fv(d.z.sub(tx.b).add(r)) : null;
    if (statekZ) If(penG.lessThanEqual(0).or(penD.lessThanEqual(0)), () => { Return(); });
    const penZ = statekZ ? fv(min(penG, penD)) : fv(uStH.z.add(r).sub(d.z.abs()));
    const n = v3(vec3(0, 0, 1));
    const gl = fv(penXY);
    If(penZ.lessThan(penXY), () => {
      n.assign(vec3(0, 0, statekZ ? select(penG.lessThan(penD), float(1), float(-1)) : select(d.z.lessThan(0), float(-1), float(1))));
      gl.assign(penZ);
    }).Else(() => {
      // Gradient pola różnicą środkową, w j. (teksel to 2·hx / szer w x i 2·hy / wys w y): normalna obrysu w układzie kadłuba, potem obrót do układu węzłów.
      const kx = float(1 / STATEK_SDF.szer), ky = float(1 / STATEK_SDF.wys);
      const gx = fv(texture(sdfTex, vec2(uu.add(kx), vv)).level(0).r.sub(texture(sdfTex, vec2(uu.sub(kx), vv)).level(0).r).mul(STATEK_SDF.szer / 4).div(uStH.x));
      const gy = fv(texture(sdfTex, vec2(uu, vv.add(ky))).level(0).r.sub(texture(sdfTex, vec2(uu, vv.sub(ky))).level(0).r).mul(STATEK_SDF.wys / 4).div(uStH.y));
      const gd = fv(sqrt(gx.mul(gx).add(gy.mul(gy))));
      const nx = fv(gx.div(max(gd, 1e-6)));
      const ny = fv(gy.div(max(gd, 1e-6)));
      // Środek grubego kadłuba (gradient zerowy): na bok, najbliższą burtą.
      If(gd.lessThan(1e-3), () => { nx.assign(0); ny.assign(select(ly.lessThan(0), float(-1), float(1))); });
      n.assign(vec3(nx.mul(c).sub(ny.mul(s)), nx.mul(s).add(ny.mul(c)), 0));
    });
    const vi = v3(wWez.element(i3.add(uint(1))).xyz);
    const vs = v3(uStV.add(vec3(d.y.mul(uStOm).negate(), d.x.mul(uStOm), 0)));
    const rel = v3(vi.sub(vs));
    const vn = fv(dot(rel, n));
    const vN = v3(vi);
    If(vn.lessThan(0), () => {
      vN.subAssign(n.mul(vn));
      const tg = v3(rel.sub(n.mul(vn)));
      const tl = fv(length(tg));
      If(tl.greaterThan(1e-3), () => { vN.subAssign(tg.mul(min(float(1), uStMu.mul(vn.negate()).div(tl)))); });
    });
    // Kotwica pod kadłubem: wyrwana z fundamentu (bit 0 flag, jak kPuscCzesc).
    const iFl = uv(uN.mul(uint(2)).add(uint(2).mul(i)).add(uint(1)));
    const fl = uv(uint(wStan.element(iFl).w));
    If(fl.bitAnd(uint(1)).notEqual(uint(0)), () => {
      wStan.element(iFl).w.assign(float(fl.sub(uint(1))));
      atomicAdd(wStatekA.element(uint(5)), uint(1));
    });
    const dv = v3(vN.sub(vi));
    wWez.element(i3).assign(vec4(p.xyz.add(n.mul(min(gl, uDxP.mul(2 * ST_PCH_MAX)))), p.w));
    wWez.element(i3.add(uint(1))).assign(vec4(vN, wWez.element(i3.add(uint(1))).w));
    atomicAdd(wStatekA.element(uint(0)), uint(int(round(dv.x.mul(ST_SKALA)))));
    atomicAdd(wStatekA.element(uint(1)), uint(int(round(dv.y.mul(ST_SKALA)))));
    atomicAdd(wStatekA.element(uint(2)), uint(int(round(dv.z.mul(ST_SKALA)))));
    atomicAdd(wStatekA.element(uint(3)), uint(int(round(d.x.mul(dv.y).sub(d.y.mul(dv.x)).mul(ST_SKALA * ST_SKALA_M)))));
    atomicAdd(wStatekA.element(uint(4)), uint(1));
  })().compute(MAX).setName('wokStatek') : null;

  // ── Ramy okrętów (flaga `ramy`, opis przy BITY_RAMY) ── Kotwica z numerem ramy: poza i prędkość z ramy w chwili końca podkroku.
  const daneRamy = RAMY ? Array.from({ length: 4 * RAMY }, () => new THREE.Vector4(0, 0, 0, 0)) : null;
  const uRamy = RAMY ? uniformArray(daneRamy, 'vec4').setName('uWokRamy') : null;
  const kRama = RAMY ? Fn(() => {
    const i = instanceIndex;
    If(i.greaterThanEqual(uN), () => { Return(); });
    const fl = uv(flagiWezla(wStan, i));
    If(fl.bitAnd(uint(1)).equal(uint(0)), () => { Return(); });
    const r = uv(fl.shiftRight(uint(BITY_RAMY)).bitAnd(uint(31)));
    If(r.equal(uint(0)).or(r.greaterThan(uint(RAMY))), () => { Return(); });
    const b = uv(r.sub(uint(1)).mul(uint(4)));
    const A = v4(uRamy.element(b));
    const B = v4(uRamy.element(b.add(uint(1))));
    const G = v4(uRamy.element(b.add(uint(2))));
    const O = v4(uRamy.element(b.add(uint(3))));
    If(O.w.lessThan(0.5), () => { Return(); });
    const i3 = uv(uint(3).mul(i));
    const p = v4(wWez.element(i3));
    If(p.w.lessThan(0), () => { Return(); });
    const t = fv(float(atomicLoad(wStatekA.element(uint(ST_TAKT)))).mul(uH));
    const th = fv(A.w.add(B.w.mul(t)));
    const c = fv(cos(th));
    const s = fv(sin(th));
    const w = uv(wIjkR.element(i));
    const dxR = fv(uDxP.mul(2));
    const lx = fv(G.x.add(float(int(w.bitAnd(uint(1023))).sub(int(O.x))).add(0.5).mul(dxR)));
    const ly = fv(G.y.add(float(int(w.shiftRight(uint(10)).bitAnd(uint(1023))).sub(int(O.y))).add(0.5).mul(dxR)));
    const lz = fv(G.z.add(float(w.shiftRight(uint(20)).bitAnd(uint(1023))).add(0.5).mul(dxR)));
    const rx = fv(lx.mul(c).sub(ly.mul(s)));
    const ry = fv(lx.mul(s).add(ly.mul(c)));
    wWez.element(i3).assign(vec4(A.xyz.add(B.xyz.mul(t)).add(vec3(rx, ry, lz)), p.w));
    const vv = v4(wWez.element(i3.add(uint(1))));
    wWez.element(i3.add(uint(1))).assign(vec4(B.xyz.add(vec3(ry.mul(B.w).negate(), rx.mul(B.w), 0)), vv.w));
  })().compute(MAX).setName('wokRama') : null;

  // ── Liny (baza piratów, prośba użytkownika 2026-11-12: „pusta przestrzeń ciągnie w dół — trzeba dodać coś, co trzyma, jakieś druty”) ──
  // Więzy między węzłami RÓŻNYCH części: części nie mają wspólnych wiązań, więc środek bazy nie mógł ciągnąć boków. Rekord: wLinyE [a, b], wLinyP [L0, rozcMax, k, stan].
  // a to koniec „ciężki” (od strony środka, tylko czytany), b — ciągnięty. Napięta lina (L > L0) przyciąga b o (L − L0) · k, najwyżej pół dx na podkrok, i zdejmuje b
  // prędkość oddalania się od a; L > L0 · (1 + rozcMax) albo martwy koniec: lina pęka (stan 0). Kotwica b (bit 0 flag) się nie rusza, lina rozciąga się, aż pęknie.
  // Każdy węzeł b jest w najwyżej jednej linie (pisze go jeden wątek). Kernel po kI (i po kadłubie) w każdym podkroku. Bez opcji liny kernela, buforów i wpisu w liście nie ma.
  const LINY_MAX = Math.max(0, liny | 0);
  const aLinyE = LINY_MAX ? new THREE.StorageInstancedBufferAttribute(new Uint32Array(2 * LINY_MAX), 2) : null;
  const aLinyP = LINY_MAX ? new THREE.StorageInstancedBufferAttribute(new Float32Array(4 * LINY_MAX), 4) : null;
  const uLinyN = uniform(0, 'uint').setName('uLinyN');
  const kLiny = LINY_MAX ? Fn(() => {
    const wLinyE = storage(aLinyE, 'uvec2', LINY_MAX).setName('wokLinyE').toReadOnly();
    const wLinyP = storage(aLinyP, 'vec4', LINY_MAX).setName('wokLinyP');
    const q = instanceIndex;
    If(q.greaterThanEqual(uLinyN), () => { Return(); });
    const P = v4(wLinyP.element(q));
    If(P.w.lessThan(0.5), () => { Return(); });
    const ab = wLinyE.element(q);
    const a3 = uv(uint(3).mul(ab.x));
    const b3 = uv(uint(3).mul(ab.y));
    const pa = v4(wWez.element(a3));
    const pb = v4(wWez.element(b3));
    If(pa.w.lessThan(0).or(pb.w.lessThan(0)), () => { wLinyP.element(q).w.assign(0); Return(); });
    const d = v3(pb.xyz.sub(pa.xyz));
    const L = fv(length(d));
    If(L.greaterThan(P.x.mul(P.y.add(1))), () => { wLinyP.element(q).w.assign(0); Return(); });
    If(L.lessThanEqual(P.x), () => { Return(); });
    const iFl = uv(uN.mul(uint(2)).add(uint(2).mul(ab.y)).add(uint(1)));
    If(uint(wStan.element(iFl).w).bitAnd(uint(1)).notEqual(uint(0)), () => { Return(); });
    const n = v3(d.div(L));
    const va = v3(wWez.element(a3.add(uint(1))).xyz);
    const vbW = v4(wWez.element(b3.add(uint(1))));
    const vb = v3(vbW.xyz);
    const vr = fv(dot(vb.sub(va), n));
    If(vr.greaterThan(0), () => { vb.subAssign(n.mul(vr)); });
    wWez.element(b3).assign(vec4(pb.xyz.sub(n.mul(min(L.sub(P.x).mul(P.z), uDxP))), pb.w));
    wWez.element(b3.add(uint(1))).assign(vec4(vb, vbW.w));
  })().compute(LINY_MAX).setName('wokLiny') : null;

  const kernele = { kF, kI, kWstaw, kLista, kZerujPo, kCzas, kCzysc, kCzyscS, kZerujCel, kCel, kKraterCel, kKrater, kZerujWybuch, kWybuchSuma, kWybuchMoment, kWybuch, kGinieZeruj, kGinieLicz, kPusc, kPuscCzesc,
    ...(statek ? { kStatekTakt, kStatek, kStatekZeruj } : {}), ...(LINY_MAX ? { kLiny } : {}), ...(RAMY ? { kRama } : {}) };
  // Kernele o stałej liczbie wywołań: nie po węzłach, więc wczytanie sceny nie zmienia im liczby.
  const STALA_LICZBA = new Set([kZerujCel, kKraterCel, kZerujWybuch, kGinieZeruj, ...(statek ? [kStatekTakt, kStatekZeruj] : []), ...(LINY_MAX ? [kLiny] : [])]);

  // ── Listy § 2.4, zbudowane raz ── Na krok: lista kontaktów co RYTM podkroków, reszta F + I.
  // AGENT: lista zależy tylko od podkroków i rytmu sceny (dx, materiał), a kernele są te same: nowa kombinacja to tablica w JS, bez nowego pipeline'u. Wczytanie sceny wybiera listę.
  const listyKroku = new Map();
  const listaNa = (podkroki, rytm) => {
    const klucz = podkroki * 1024 + rytm;
    let l = listyKroku.get(klucz);
    if (!l) {
      const sek = [];
      for (let s = 0; s < podkroki; s++) {
        if (s % rytm === 0) sek.push(['kWstaw', kWstaw], ['kLista', kLista], ['kZerujPo', kZerujPo]);
        sek.push(['kF', kF], ['kI', kI]);
        if (statek) sek.push(['kStatekTakt', kStatekTakt], ['kStatek', kStatek]);
        if (RAMY) sek.push(['kRama', kRama]);
        if (LINY_MAX) sek.push(['kLiny', kLiny]);
      }
      l = { sekwencja: sek, lista: sek.map((e) => e[1]) };
      listyKroku.set(klucz, l);
    }
    return l;
  };
  let { sekwencja, lista: listaKroku } = listaNa(PODKROKI, RYTM);
  const listaSiatki = [kWstaw, kLista, kZerujPo];
  const listaPodkroku = [kWstaw, kLista, kZerujPo, kF];
  const listaCalkowania = [kI];
  const listaZd = [kCzas, kCzysc, kCzyscS];
  const listaZdKrater = [kCzas, kKraterCel, kKrater, kCzysc, kCzyscS];
  const listaZdStrzal = [kCzas, kZerujCel, kCel, kKraterCel, kKrater, kCzysc, kCzyscS];
  const listaWb = [kZerujWybuch, kWybuchSuma, kWybuchMoment, kWybuch];
  const listaWbBezL = [kZerujWybuch, kWybuchSuma, kWybuch];

  const atrybuty = {
    wez: wWez.value, stan: wStan.value, maska: wMaska.value, wiaz: wWiaz.value, lista: wLista.value, ijk: aIjk, tab: aTab, komLicz: aKomLicz, komSloty: wKomSloty.value,
    czasU: wCzasU.value, licz: aLicz, blastK: wBlastK.value, blysk: wBlysk.value, zar: wZar.value,
  };
  const wiazF = atrybuty.wiaz.array;
  const wiazU = new Uint32Array(wiazF.buffer, wiazF.byteOffset, wiazF.length);
  let wypiek = null;

  const uniformy = {
    uN, uH, uK, uCB, uKB, uKC, uCC, uCT, uCosWyp, uGStala, uGPunktC, uGPunktG, uGPunktR0, uGObrotP, uGObrotOm, uGOs, uSkG, uSkF0, uKotwice, uGruntZ, uGinieC, uGinieR2, uKulaR, uDxP, uCap, uLepL, uLepV2,
    uGruzP, uGruzV2, uFalaV2, uFalaTempoH, uSzokProg, uKontaktV, uIKom, uZasieg2, uPekaProg, uPekaZakres, uZlomB2, uFalaWzgl, uGRozbF, uGRozbPas,
    uT, uBrakCzasu, uCelO, uCelDir, uCelProg2, uKraterN, uBlastN, uZerujL,
  };

  // ── Plan zdarzeń ── Bez pętli po węzłach w kroku: kCzas czyta czasy z bufora, tu tylko numer klatki i rzędy uniformów (najwyżej BLAST_N + KRATER_N zapisów).
  let plan = null;
  let fKlatka = 0;
  let qKrater = 0;
  let slotNast = 0;
  let blyskNast = 0;
  let koniecBlyskow = -1;
  const blyskiCpu = new Float32Array(4 * BLYSKI); // klatka + 1, moc, tau zaniku, r: światło na bryłach w obraz.js, pozycja zostaje na GPU
  let ileK = 0;
  let strzalCzeka = null;
  const pchK = Array.from({ length: BLAST_N }, () => ({ rP: 0, J: 0, tau: 0, t0: 0, slot: 0, dz: 0 }));
  const liczniki = { pominietePchniecia: 0, pominieteKratery: 0, wykonaneKratery: 0, pchnieteKlatki: 0 };
  const DT = 1 / 60;

  function resetPlanu() {
    plan = null; fKlatka = 0; qKrater = 0; slotNast = 0; blyskNast = 0; ileK = 0; strzalCzeka = null;
    blyskiCpu.fill(0); koniecBlyskow = -1;
    liczniki.pominietePchniecia = 0; liczniki.pominieteKratery = 0; liczniki.wykonaneKratery = 0; liczniki.pchnieteKlatki = 0;
    uBlastN.value = 0; uKraterN.value = 0; uT.value = 0;
  }

  /**
   * Plan zdarzeń sceny (§ 2.8, wynik planGpu z scena.js): czasy węzłów do wCzasU, pchnięcia znane z budowy, kratery o własnych czasach, środkach, promieniach i pchnięciach.
   * Klatka zdarzenia węzła jak w Node: f z (f/60 − 1e−9, (f + 1)/60 − 1e−9]. W buforze ±(f + 0,5): znak to rodzaj, połowa odsuwa od progu w f32.
   */
  function ustawPlan(pg) {
    if (!wypiek) throw new Error('ustawPlan przed wczytaj');
    resetPlanu();
    const n = wypiek.n;
    const czasU = atrybuty.czasU.array, stan = atrybuty.stan.array;
    czasU.fill(1e30);
    const c = pg.czasy;
    let maxF = 0;
    const fz = c ? new Int32Array(c.indeksy.length) : null;
    if (c) for (let q = 0; q < c.indeksy.length; q++) { fz[q] = Math.max(0, Math.ceil((c.t[q] + 1e-9) * 60) - 1); if (fz[q] > maxF) maxF = fz[q]; }
    const klatki = new Uint8Array(maxF + 1);
    if (c) {
      for (let q = 0; q < c.indeksy.length; q++) {
        const i = c.indeksy[q];
        czasU[i] = (c.rozerwij[q] ? -1 : 1) * (fz[q] + 0.5);
        klatki[fz[q]] = 1;
        if (c.rozerwij[q] && c.zostawZiarna) stan[4 * (2 * n + 2 * i) + 7] = (wypiek.flagi[i] | BIT_ZOSTAW) >>> 0;
      }
      atrybuty.stan.needsUpdate = true;
    }
    // Węzły, które reszta kuli krateru rozrywa przez S = 3 (scena z szwami). Dane budowy sceny, bez nowego bufora.
    if (pg.bitPas) {
      for (let i = 0; i < n; i++) if (pg.bitPas[i]) { const q = 4 * (2 * n + 2 * i) + 7; stan[q] = (stan[q] | BIT_PAS) >>> 0; }
      atrybuty.stan.needsUpdate = true;
    }
    atrybuty.czasU.needsUpdate = true;
    plan = { klatki, pchniecia: pg.pchniecia ?? [], kratery: pg.kratery ?? [], zerujL: pg.zerujL !== false, swobodnyG: pg.swobodnyG ?? 0, skalaG: pg.skalaG ?? null, puscKotwiceF: pg.puscKotwiceF ?? -1 };
    return plan;
  }

  /** Strzał myszą (§ 2.8, § 5.3): wykona się przed krokiem następnej klatki. Pudło: kKraterCel gasi slot, więc pchnięcie go pomija. */
  function strzel({ o, dir, r = 60, J = 300, tau = 0.3, rP = 160, rdzen = 0.4, rodz = undefined }) {
    const d = Math.sqrt(dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2]);
    uCelO.value.set(o[0], o[1], o[2]);
    uCelDir.value.set(dir[0] / d, dir[1] / d, dir[2] / d);
    const dx = wypiek.dx;
    uCelProg2.value = 0.49 * dx * dx;
    strzalCzeka = { nos: -2, x: 0, y: 0, z: 0, r, rdzen, rS: 1, J, tau, rP, dz: 0, usunStojace: false, rodz };
  }

  /**
   * Kratery zlecone w biegu (gra: rozpad kawałka bazy, szyja, upadek). `e.f` względem bieżącej klatki. Plan musi być ustawiony; alokacje tylko tu, na zdarzenie, nie w kroku.
   * AGENT: zdarzeniaKlatki czyta p.kratery rosnąco po f od qKrater, więc wstawienie przycina zużyte i sortuje resztę.
   */
  function dodajKratery(lista) {
    if (!plan) throw new Error('dodajKratery bez planu');
    const reszta = plan.kratery.slice(qKrater);
    for (const e of lista) reszta.push({ ...e, f: fKlatka + (e.f | 0) });
    reszta.sort((a, b) => a.f - b.f);
    plan.kratery = reszta;
    qKrater = 0;
  }

  /** Kotwice w kole (x, y, R) puszczają od tej chwili (upadek w grze, fala od habitatu). Woła się raz na klatkę w czasie fali. */
  function puscKolo(renderer, x, y, R) {
    uPuscC.value.set(x, y);
    uPuscR2.value = R * R;
    renderer.compute(kPusc);
  }

  /** Cała część naraz: węzły [od, od + n) nad zMin tracą kotwice i sprężenie (bez wypieku) i dostają obrót om (rad/s, wektor) wokół piv. Wiązania przez płaszczyznę zMin znikają; kotw: węzły pod nią stają w miejscu. */
  function puscCzesc(renderer, { od, n, zMin = -1e30, piv = null, om = null, kotw = false }) {
    uPcKotw.value = kotw ? 1 : 0;
    uPcOd.value = od;
    uPcDo.value = od + n;
    uPcZMin.value = zMin;
    uPcPiv.value.set(piv?.[0] ?? 0, piv?.[1] ?? 0, piv?.[2] ?? 0);
    uPcOm.value.set(om?.[0] ?? 0, om?.[1] ?? 0, om?.[2] ?? 0);
    renderer.compute(kPuscCzesc);
  }

  /**
   * Gra: skała pod bazą. c, R: kula kontaktu, x0, y0, kom: siatka kubełków liczących węzły przy powierzchni (róg, bok kubełka). Bezpiecznik: węzeł 250 j. pod powierzchnią ginie.
   * Pod zPola grawitacja przechodzi ze stałej w ku środkowi skały na drodze zakresPola. Stała −z na kuli zsuwała gruz z każdego zbocza powyżej kąta tarcia (35°), a nad zPola budowla stoi w polu, w którym ją wypieczono.
   * AGENT: odczyt rzadko i bez czekania klatki (odczytGinie): sam obraz uderzeń, gra o tym nie wie.
   */
  function ustawGinie({ c, R, x0, y0, kom, zPola = 0, zakresPola = 0, rozbF = null, rozbPas = 0 }) {
    if (rozbF) uGRozbF.value.set(rozbF[0], rozbF[1], rozbF[2]);
    uGRozbPas.value = rozbF ? rozbPas : 0;
    uGinieC.value.set(c[0], c[1], c[2]);
    uGPunktC.value.set(c[0], c[1], c[2]);
    uGPunktG.value = zakresPola > 0 ? uGStala.value.length() : 0;
    uGPunktR0.value = 0;
    uGMiesz.value.set(zPola, zakresPola > 0 ? 1 / zakresPola : 0);
    uKulaR.value = R;
    // Bezpiecznik pod najgłębszą doliną: wyżej zabijałby węzły leżące na skale.
    const Rg = Math.max(0, R - KULA_POD_J);
    uGinieR2.value = Rg * Rg;
    uGinieMin.value.set(x0, y0);
    uGinieKom.value = kom;
  }

  /** Kształt skały: WYS_BOK² wartości r − R [j.] w środkach tekseli, x0, y0 róg, bok długość boku [j.]. */
  function ustawWysokosciSkaly(dane, x0, y0, bok) {
    for (let i = 0; i < wysDane.length; i++) wysDane[i] = THREE.DataUtils.toHalfFloat(dane[i]);
    wysTex.needsUpdate = true;
    uWysMin.value.set(x0, y0);
    uWysOdw.value = 1 / bok;
  }

  /** Liczniki kubełków z GPU: Uint32Array GINIE_BOK², węzły na skale od wczytaj. Przelicza i czyta bez czekania klatki. */
  async function odczytGinie(renderer) {
    renderer.compute(listaGinie);
    return new Uint32Array(await renderer.getArrayBufferAsync(aGinie));
  }

  function wpiszKrater(k, e, f) {
    const b = 3 * k;
    const slot = slotNast;
    slotNast = (slotNast + 1) % SLOTY_K;
    const r2 = e.r * e.r;
    daneKrater[b].set(e.x ?? 0, e.y ?? 0, e.z ?? 0, r2);
    daneKrater[b + 1].set(e.rdzen * e.rdzen * r2, (e.rS ?? 1) * (e.rS ?? 1) * r2, slot, e.nos ?? -1);
    const bl = BLYSK_RODZ[e.rodz] ?? BLYSK_RODZ.glowna;
    const rB = Math.min(e.r, bl.rMax);
    daneKrater[b + 2].set(e.usunStojace ? 1 : 0, blyskNast + BLYSKI * bl.klab, bl.moc, rB);
    const qb = 4 * blyskNast;
    blyskiCpu[qb] = f + 1; blyskiCpu[qb + 1] = bl.moc; blyskiCpu[qb + 2] = bl.klab >= 20 ? 0.075 : 0.05; blyskiCpu[qb + 3] = rB;
    koniecBlyskow = f + 16;
    blyskNast = (blyskNast + 1) % BLYSKI;
    liczniki.wykonaneKratery++;
    if (e.J > 0) {
      if (ileK < BLAST_N) {
        const w = pchK[ileK++];
        w.rP = e.rP; w.J = e.J; w.tau = Math.max(e.tau, DT); w.t0 = f * DT; w.slot = slot; w.dz = e.dz ?? 0;
      } else liczniki.pominietePchniecia++;
    }
  }

  /** Listy LZd i LWb klatki (§ 2.4). Bez planu i strzału nic nie robi: krok jak w P1. Woła ją krok(); w ?profil=1 trzeba ją wołać ręcznie przed kernelami. */
  function zdarzeniaKlatki(renderer) {
    const f = fKlatka;
    const p = plan;
    const strzal = strzalCzeka;
    if (!p && !strzal && ileK === 0) return;
    if (p?.skalaG) {
      const [a, b, s0, s1] = p.skalaG;
      const u = Math.min(1, Math.max(0, (f * DT - a) / (b - a)));
      const s = s0 + (s1 - s0) * u;
      ustawUniformy(wypiek, s, Math.sqrt((wypiek.zr.gMod * s) / 400));
    }
    let nK = 0;
    if (p) {
      while (qKrater < p.kratery.length && p.kratery[qKrater].f <= f && nK < KRATER_N) wpiszKrater(nK++, p.kratery[qKrater++], f);
    }
    if (strzal) {
      if (nK === KRATER_N) nK--; // strzał gracza ważniejszy niż rząd planu, ten przepada
      wpiszKrater(nK++, strzal, f);
      strzalCzeka = null;
    }
    const czas = p !== null && f < p.klatki.length && p.klatki[f] === 1;
    if (czas || nK > 0) {
      uT.value = f + 1;
      uKraterN.value = nK;
      renderer.compute(strzal ? listaZdStrzal : nK > 0 ? listaZdKrater : listaZd);
    }
    let nb = 0;
    const t0 = f * DT, t1 = t0 + DT;
    if (p && p.pchniecia.length) {
      const h = wypiek.h;
      const dzSw = p.swobodnyG ? -p.swobodnyG * (0.5 * t0 * t0 + 0.5 * t0 * h) : 0;
      for (let q = 0; q < p.pchniecia.length; q++) {
        const e = p.pchniecia[q];
        const a = Math.max(t0, e.t0), c = Math.min(t1, e.t0 + e.tau);
        if (c <= a) continue;
        if (nb === BLAST_N) { liczniki.pominietePchniecia++; continue; }
        daneBlast[2 * nb].set(e.x, e.y, e.z + dzSw, e.rP);
        daneBlast[2 * nb + 1].set((e.J * (c - a)) / e.tau, -1, 0, 0);
        nb++;
      }
    }
    for (let q = ileK - 1; q >= 0; q--) {
      const e = pchK[q];
      const c = Math.min(t1, e.t0 + e.tau);
      if (c <= t0 + 1e-9) {
        const ost = pchK[--ileK];
        pchK[ileK] = e;
        pchK[q] = ost;
        continue;
      }
      if (nb === BLAST_N) { liczniki.pominietePchniecia++; continue; }
      daneBlast[2 * nb].set(0, 0, 0, e.rP);
      daneBlast[2 * nb + 1].set((e.J * (c - t0)) / e.tau, e.slot, e.dz, 0);
      nb++;
    }
    if (nb > 0) {
      const zerujL = p ? p.zerujL : true;
      uBlastN.value = nb;
      uZerujL.value = zerujL ? 1 : 0;
      liczniki.pchnieteKlatki++;
      renderer.compute(zerujL ? listaWb : listaWbBezL);
    }
    // Kotwice puszczają po zdarzeniach tej klatki (S5 planeta, jak m.odkotwicz w scena5): F0 tej sceny jest zerem z budowy, więc zostaje samo uKotwice. Wraca przy wczytaj.
    if (p && f === p.puscKotwiceF) uKotwice.value = 0;
  }

  /** Uniformy sceny (§ 10.4). skG i sFr z migawki albo z budowy. Te same liczby, które WzorzecCpu liczy na początku przebiegu F. */
  function ustawUniformy(w, skG = 1, sFr = w.sFr) {
    const sM = w.sM;
    // Budynek w skali s (par.skalaBud, plan LOD): prędkości progowe z √s, tempa z 1/√s. Przy s = 1 oba są jedynką.
    const pV = Math.sqrt(w.skalaBud ?? 1), pR = 1 / pV;
    uN.value = w.n;
    uH.value = w.h;
    uK.value = w.K;
    uCB.value = w.cB;
    uKB.value = w.kB;
    uKC.value = w.kC;
    uCC.value = w.cC;
    uCT.value = w.cT;
    uCosWyp.value = w.cosWypieku;
    uGStala.value.set(w.zr.gx, w.zr.gy, w.zr.gz);
    const pkt = w.zr.punkt, obr = w.zr.obrot;
    uGPunktC.value.set(pkt ? pkt.cx : 0, pkt ? pkt.cy : 0, pkt ? pkt.cz : 0);
    uGPunktG.value = pkt ? pkt.g : 0;
    uGPunktR0.value = pkt ? pkt.r0 : 0;
    uGMiesz.value.set(0, 0);
    uGObrotP.value.set(obr ? obr.px : 0, obr ? obr.py : 0, obr ? obr.pz : 0);
    uGObrotOm.value = obr ? obr.om : 0;
    uGOs.value.set(obr ? obr.ox : 0, obr ? obr.oy : 0, obr ? obr.oz : 1);
    uSkG.value = skG;
    uSkF0.value = skG; // F0 = 0 w scenie bez kotwic już z budowy (§ 2.3, krok 4)
    uKotwice.value = w.nieruchomy.indexOf(1) >= 0 ? 1 : 0;
    uGruntZ.value = w.gruntZ;
    uDxP.value = 0.5 * w.dx;
    uCap.value = w.capEtyk;
    uLepL.value = par.lepL * sFr * pR;
    uLepV2.value = (par.lepV * sFr * pV) * (par.lepV * sFr * pV);
    uGruzP.value = par.gruzPara * sFr * pR;
    uGruzV2.value = (par.gruzV * sFr * pV) * (par.gruzV * sFr * pV);
    uFalaV2.value = w.rama ? par.fala.v * par.fala.v * sFr * sFr * pV * pV : 1e30;
    uFalaTempoH.value = Math.min(1, par.fala.tempo * pR * (w.par?.falaZaDx ? w.skala : 1) * w.h) * sFr; // AGENT: h po skali (§ 2.1). Czoło fali biegnie więc tempo · dx j./s. Próba z tempo · skala (stałe 180 j./s) pogorszyła dach przy dx = 40 i 80, plan LOD § 5.
    uSzokProg.value = par.szokTempo * w.dx * Math.sqrt(sM) * pR;
    uKontaktV.value = par.kontaktSzokV * Math.sqrt(sM) * pV;
    uIKom.value = w.iKom;
    uZasieg2.value = w.zasieg * w.zasieg;
    uPekaProg.value = par.falaPeka.prog;
    uPekaZakres.value = par.falaPeka.zakres;
    // Zakres gięcia plastycznego z wypieku sceny (przełącznik kruchości dema), domyślnie ten sam co solvera. Wzorzec CPU też czyta par wypieku.
    const zlB = w.par?.zlomB ?? par.zlomB;
    uZlomB2.value = zlB * zlB;
  }

  /** Wczytanie budowy (§ 2.2): cały stan początkowy, tablice stałe i uniformy. Reset sceny: to samo jeszcze raz, bez nowych pipeline'ów. */
  function wczytaj(w) {
    const n = w.n;
    if (n > MAX) throw new Error(`Scena ma ${n} węzłów, a solver ${MAX}`);
    ({ sekwencja, lista: listaKroku } = listaNa(w.podkrokiEf, w.rytmEf ?? RYTM));
    wypiek = w;
    const wez = atrybuty.wez.array, stan = atrybuty.stan.array, maska = atrybuty.maska.array;
    const vel0 = w.vel0;
    for (let i = 0; i < n; i++) {
      const b = 12 * i;
      wez[b] = w.pos[3 * i]; wez[b + 1] = w.pos[3 * i + 1]; wez[b + 2] = w.pos[3 * i + 2]; wez[b + 3] = w.rk[i];
      wez[b + 4] = vel0 ? vel0[3 * i] : 0; wez[b + 5] = vel0 ? vel0[3 * i + 1] : 0; wez[b + 6] = vel0 ? vel0[3 * i + 2] : 0; wez[b + 7] = 0;
      wez[b + 8] = 0; wez[b + 9] = 0; wez[b + 10] = 0; wez[b + 11] = 0;
      const s = 4 * i, sN = 4 * (n + i), st0 = 4 * (2 * n + 2 * i), st1 = st0 + 4;
      stan[s] = 0; stan[s + 1] = 0; stan[s + 2] = w.etyk[i]; stan[s + 3] = 0;
      stan[sN] = 0; stan[sN + 1] = 0; stan[sN + 2] = w.etyk[i]; stan[sN + 3] = 0;
      stan[st0] = w.bMax2W[i]; stan[st0 + 1] = w.rozlewW[i]; stan[st0 + 2] = w.szokW[i]; stan[st0 + 3] = w.iN0[i];
      stan[st1] = w.kUd[i]; stan[st1 + 1] = w.aLos[i]; stan[st1 + 2] = 0; stan[st1 + 3] = w.flagi[i];
      maska[i] = w.maska[i];
      maska[n + i] = w.maska[i];
      atrybuty.ijk.array[i] = slowoIjk(w.ijk[3 * i], w.ijk[3 * i + 1], w.ijk[3 * i + 2], w.grupa[i]);
    }
    for (let q = 0; q < STRONA * n; q++) {
      const b = 8 * q;
      wiazF[b] = w.L[q]; wiazF[b + 1] = 0; wiazF[b + 2] = w.F0[q]; wiazF[b + 3] = w.R0[q];
      wiazF[b + 4] = w.Ft[q]; wiazF[b + 5] = w.Fc[q];
      wiazU[b + 6] = w.nbr[q] >= 0 ? slowoSasiada(w.nbr[q], w.klasaW[q]) : slowoSasiada(0, 0);
      wiazF[b + 7] = 0;
    }
    wpiszTablice(w);
    atrybuty.lista.array.fill(0);
    atrybuty.komLicz.array.fill(0);
    atrybuty.czasU.array.fill(1e30);
    atrybuty.licz.array.fill(0);
    atrybuty.blastK.array.fill(0);
    atrybuty.blysk.array.fill(0);
    atrybuty.zar.array.fill(0);
    aGinie.array.fill(0);
    aGinie.needsUpdate = true;
    if (aStatek) { aStatek.array.fill(0); aStatek.needsUpdate = true; }
    // Zakresy zostawione przez pulę (dopisz) zmieniłyby pełną wysyłkę w wysyłkę wycinków.
    for (const k of Object.values(atrybuty)) { k.clearUpdateRanges(); k.needsUpdate = true; }
    for (const k of Object.values(kernele)) if (!STALA_LICZBA.has(k)) k.setCount(n);
    resetPlanu();
    ustawUniformy(w);
    pula = null;
  }

  /** Tabela stała solvera (kierunki projektowe, klasy mięknięcia z parametrów wypieku, LUT kierunku po różnicy ijk): wspólna dla wczytaj i wczytajPule. */
  function wpiszTablice(w) {
    const tab = atrybuty.tab.array;
    for (let d = 0; d < ND; d++) { tab[4 * d] = N0X[d]; tab[4 * d + 1] = N0Y[d]; tab[4 * d + 2] = N0Z[d]; tab[4 * d + 3] = 0; }
    for (let k = 0; k < 12; k++) {
      // Klasy z parametrów WYPIEKU (jak zlomB w ustawUniformy): wzorzec CPU bierze iT, iC z wypieku, a tabela brała je z parametrów solvera,
      // więc nakładka sceny na dT / dC działała tylko na CPU (druga opinia Fable 2026-11-11, U3). Ciągliwość jak w budowa.js.
      const c = (w.par ?? par).klasy[KLASA_NAZWY[k % 6]];
      const cg = k % 6 <= 3 ? (w.par?.ciagliwosc ?? 1) : 1;
      const b = 4 * (REK_KLASA + k);
      tab[b] = 1 / (c.dT * cg * w.dx * w.skala);
      tab[b + 1] = 1 / (c.dC * cg * w.dx * w.skala);
      tab[b + 2] = w.kruszTab[k];
      tab[b + 3] = 0;
    }
    for (let q = 0; q < 27; q++) { const b = 4 * (REK_LUT + q); tab[b] = w.lutKier[q]; tab[b + 1] = 0; tab[b + 2] = 0; tab[b + 3] = 0; }
    if (ciagliwe) {
      // Klasy 12–17 (pręty): z wypieku ze zbrojeniem (kawalki.js, wybierzZbrojenie), bez niego kopia betonu (rzędy nieużywane).
      const cg = w.ciagl;
      for (let k = 0; k < 6; k++) {
        const b = 4 * (REK_CIAGL + k), z = 4 * (REK_KLASA + k);
        tab[b] = cg ? cg.iT[k] : tab[z];
        tab[b + 1] = cg ? cg.iC[k] : tab[z + 1];
        tab[b + 2] = cg ? cg.krusz : tab[z + 2];
        tab[b + 3] = cg ? cg.twardy : 1 + par.rozcHard;
      }
    }
  }

  // ── PULA (miasto lotu Bellatorem, etap 2: budzenie budynków na żądanie, plan LOD metoda A) ──
  // Pusta scena o pojemności C węzłów: krok układu buforów stanu uN = C (część „nowa” [uN + i] i stałe [2 · uN + 2i] w wStan, druga połowa wMaska stoją
  // w miejscu), więc dopisanie budynku nie przesuwa stanu żywych węzłów. Kernele po węzłach liczą tylko [0, zakres) (setCount), więc koszt idzie za węzłami
  // obudzonych budynków, a reszta pojemności to martwe węzły (w < 0) poza zakresem. Stałe sceny (K, h, podkroki, kontakty, tabela klas i kierunków) z `wzor`:
  // wypieku szablonu tego samego dx, materiału i grawitacji (szablon.js). WGSL bez zmian: to tylko dane i liczniki.
  // AGENT: po wczytajPule na GPU idą WYŁĄCZNIE zakresy (addUpdateRange): pełna wysyłka atrybutu (needsUpdate bez zakresu — wczytaj, wgraj, ustawPlan z czasami
  // albo bitPas) nadpisałaby stan żywych węzłów starą kopią z CPU. Plan zdarzeń (ustawPlan bez czasów: same kratery z dodajKratery) — raz, przed pierwszym dopisaniem.
  let pula = null;
  const doWysylki = (a, start, count) => { if (count > 0) { a.addUpdateRange(start, count); a.needsUpdate = true; } };

  /** Pusta pula o pojemności C (≤ maxNodes) ze stałymi sceny z wypieku `wzor`. Zwraca C. Pełna wysyłka buforów — tylko tu. */
  function wczytajPule(wzor, pojemnosc = MAX) {
    const C = Math.min(MAX, Math.max(1, pojemnosc | 0));
    ({ sekwencja, lista: listaKroku } = listaNa(wzor.podkrokiEf, wzor.rytmEf ?? RYTM));
    wypiek = { ...wzor, n: C, nieruchomy: Uint8Array.of(1), pula: true };
    const wez = atrybuty.wez.array;
    wez.fill(0);
    for (let i = 0; i < C; i++) wez[12 * i + 3] = -1;
    atrybuty.stan.array.fill(0);
    atrybuty.maska.array.fill(0);
    atrybuty.ijk.array.fill(0);
    wiazF.fill(0);
    wpiszTablice(wzor);
    atrybuty.lista.array.fill(0);
    atrybuty.komLicz.array.fill(0);
    atrybuty.czasU.array.fill(1e30);
    atrybuty.licz.array.fill(0);
    atrybuty.blastK.array.fill(0);
    atrybuty.blysk.array.fill(0);
    atrybuty.zar.array.fill(0);
    aGinie.array.fill(0);
    aGinie.needsUpdate = true;
    if (aStatek) { aStatek.array.fill(0); aStatek.needsUpdate = true; }
    for (const k of Object.values(atrybuty)) { k.clearUpdateRanges(); k.needsUpdate = true; }
    resetPlanu();
    ustawUniformy(wypiek);
    pula = { C, zakres: 0, cap: wzor.capEtyk };
    uCap.value = wzor.capEtyk;
    ustawZakres(0);
    return C;
  }

  /**
   * Dopisanie szablonu budynku do puli w węzłach [od, od + n): pozycje obrócone o `kat` wokół z i przesunięte o (x, y), sąsiedzi wiązań + od, pole ijk
   * przesunięte o (oi, oj) w grupie og (dwa bity: własne pole budynku — lista kontaktów rozpoznaje parę związaną po różnicy ijk, sąsiedni budynek nie może
   * leżeć w ijk tuż obok), kąt budynku w wolnym polu rekordu wiązania (flaga obrotWiazan). Wysyłka zakresami. Zwraca { od, n }.
   * Szablon z `katWiazan` (Float32Array STRONA · n — budynek gięty po łuku, `wygnijSzablon` w `dema/miasto-lot/promien.js`):
   * kąt wiązania = kat + katWiazan (kierunek projektowy sprężenia idzie po łuku); bez pola — kat budynku jak dotąd.
   */
  function dopisz(sz, { od, x = 0, y = 0, kat = 0, oi = 0, oj = 0, og = 0 }) {
    if (!pula) throw new Error('dopisz bez wczytajPule');
    const w = sz.w ?? sz, n = w.n, C = pula.C;
    if (!(od >= 0) || od + n > C) throw new Error(`dopisz: węzły [${od}, ${od + n}) poza pulą ${C}`);
    const c = Math.cos(kat), s = Math.sin(kat);
    const wez = atrybuty.wez.array, stan = atrybuty.stan.array, maska = atrybuty.maska.array, ijkA = atrybuty.ijk.array, czasU = atrybuty.czasU.array, zar = atrybuty.zar.array;
    for (let q = 0; q < n; q++) {
      const i = od + q, b = 12 * i;
      const px = w.pos[3 * q], py = w.pos[3 * q + 1];
      wez[b] = x + c * px - s * py; wez[b + 1] = y + s * px + c * py; wez[b + 2] = w.pos[3 * q + 2]; wez[b + 3] = w.rk[q];
      for (let k = 4; k < 12; k++) wez[b + k] = 0;
      const si = 4 * i, sN = 4 * (C + i), st0 = 4 * (2 * C + 2 * i), st1 = st0 + 4;
      stan[si] = 0; stan[si + 1] = 0; stan[si + 2] = w.etyk[q]; stan[si + 3] = 0;
      stan[sN] = 0; stan[sN + 1] = 0; stan[sN + 2] = w.etyk[q]; stan[sN + 3] = 0;
      stan[st0] = w.bMax2W[q]; stan[st0 + 1] = w.rozlewW[q]; stan[st0 + 2] = w.szokW[q]; stan[st0 + 3] = w.iN0[q];
      stan[st1] = w.kUd[q]; stan[st1 + 1] = w.aLos[q]; stan[st1 + 2] = w.b0Luk ? w.b0Luk[q] : 0; stan[st1 + 3] = w.flagi[q];
      maska[i] = w.maska[q];
      maska[C + i] = w.maska[q];
      ijkA[i] = slowoIjk(w.ijk[3 * q] + oi, w.ijk[3 * q + 1] + oj, w.ijk[3 * q + 2], og);
      czasU[i] = 1e30;
      zar[i] = 0;
    }
    const baza = STRONA * od;
    const katW = w.katWiazan ?? null;
    for (let q = 0; q < STRONA * n; q++) {
      const b = 8 * (baza + q);
      wiazF[b] = w.L[q]; wiazF[b + 1] = 0; wiazF[b + 2] = w.F0[q]; wiazF[b + 3] = w.R0[q];
      wiazF[b + 4] = w.Ft[q]; wiazF[b + 5] = w.Fc[q];
      wiazU[b + 6] = w.nbr[q] >= 0 ? slowoSasiada(w.nbr[q] + od, w.klasaW[q]) : slowoSasiada(0, 0);
      wiazF[b + 7] = obrotWiazan ? kat + (katW ? katW[q] : 0) : 0;
    }
    doWysylki(atrybuty.wez, 12 * od, 12 * n);
    doWysylki(atrybuty.stan, 4 * od, 4 * n);
    doWysylki(atrybuty.stan, 4 * (C + od), 4 * n);
    doWysylki(atrybuty.stan, 4 * (2 * C + 2 * od), 8 * n);
    doWysylki(atrybuty.maska, od, n);
    doWysylki(atrybuty.maska, C + od, n);
    doWysylki(atrybuty.wiaz, 8 * baza, 8 * STRONA * n);
    doWysylki(atrybuty.ijk, od, n);
    doWysylki(atrybuty.czasU, od, n);
    doWysylki(atrybuty.zar, od, n);
    if (w.capEtyk > pula.cap) { pula.cap = w.capEtyk; uCap.value = w.capEtyk; }
    return { od, n };
  }

  /** Węzły [od, od + n) giną (w < 0, maski 0): budynek wraca do puli. Wysyłka zakresami. */
  function zwolnij(od, n) {
    if (!pula || !(n > 0)) return;
    const wez = atrybuty.wez.array, maska = atrybuty.maska.array, C = pula.C;
    for (let i = od; i < od + n; i++) {
      wez[12 * i + 3] = -1;
      wez[12 * i + 4] = 0; wez[12 * i + 5] = 0; wez[12 * i + 6] = 0;
      maska[i] = 0;
      maska[C + i] = 0;
    }
    doWysylki(atrybuty.wez, 12 * od, 12 * n);
    doWysylki(atrybuty.maska, od, n);
    doWysylki(atrybuty.maska, C + od, n);
  }

  /** Zakres liczenia kerneli po węzłach: [0, z) zaokrąglone w górę do 64 (najmniej 64). Bez nowego pipeline'u. */
  function ustawZakres(z) {
    const k = Math.min(MAX, Math.max(64, Math.ceil(z / 64) * 64));
    for (const kern of Object.values(kernele)) if (!STALA_LICZBA.has(kern)) kern.setCount(k);
    if (pula) pula.zakres = z;
    return k;
  }

  /** Migawka Node na GPU (§ 8): stan z pól POLA_MIGAWKI, liczniki siatki od zera. Tablice stałe zostają z `wczytaj`. */
  function wgraj(m) {
    const w = wypiek;
    if (!w) throw new Error('wgraj przed wczytaj');
    const n = w.n;
    const wez = atrybuty.wez.array, stan = atrybuty.stan.array, maska = atrybuty.maska.array;
    for (let i = 0; i < n; i++) {
      const b = 12 * i;
      wez[b] = m.pos[3 * i]; wez[b + 1] = m.pos[3 * i + 1]; wez[b + 2] = m.pos[3 * i + 2]; wez[b + 3] = m.aktywny[i] ? w.rk[i] : -1;
      wez[b + 4] = m.vel[3 * i]; wez[b + 5] = m.vel[3 * i + 1]; wez[b + 6] = m.vel[3 * i + 2];
      wez[b + 8] = m.acc[3 * i]; wez[b + 9] = m.acc[3 * i + 1]; wez[b + 10] = m.acc[3 * i + 2];
      const s = 4 * i, sN = 4 * (n + i), st1 = 4 * (2 * n + 2 * i) + 4;
      stan[s] = m.szkoda[i]; stan[s + 1] = m.A[i]; stan[s + 2] = m.etyk[i];
      stan[sN] = m.szkoda[i]; stan[sN + 1] = m.A[i]; stan[sN + 2] = m.etyk[i];
      stan[st1 + 3] = (w.flagi[i] & ~1) | (m.nieruchomy[i] ? 1 : 0);
      maska[i] = m.maskaW[i];
      maska[n + i] = m.maskaW[i];
    }
    for (let q = 0; q < STRONA * n; q++) {
      const b = 8 * q;
      wiazF[b] = m.L[q]; wiazF[b + 1] = m.D[q]; wiazF[b + 2] = m.F0[q];
    }
    atrybuty.lista.array.fill(0);
    atrybuty.komLicz.array.fill(0);
    atrybuty.wez.needsUpdate = true;
    atrybuty.stan.needsUpdate = true;
    atrybuty.maska.needsUpdate = true;
    atrybuty.wiaz.needsUpdate = true;
    atrybuty.lista.needsUpdate = true;
    atrybuty.komLicz.needsUpdate = true;
    resetPlanu();
    ustawUniformy(w, m.skG ?? 1, m.sFr ?? w.sFr);
  }

  /**
   * Jeden krok fizyki 1/60 s: zdarzenia klatki, potem 22 dispatche w jednym compute passie (§ 2.4). Bez alokacji po stronie dema.
   * AGENT: ?profil=1 w glowny.js woła kernele z `sekwencja` wprost, z pominięciem tej funkcji: tam nie ma zdarzeń ani licznika klatek. Pomiar P6 ze zdarzeniami: zdarzeniaKlatki + nastawKlatke.
   */
  function krok(renderer) {
    zdarzeniaKlatki(renderer);
    if (statek) uStKrok.value = fKlatka;
    renderer.compute(listaKroku);
    fKlatka++;
  }

  /** Demo, statek: poza kadłuba na początek kroku (środek [x, y, z], kurs [rad], prędkość [j./s], obrót [rad/s]), połowy wymiarów [hx, hy, hz], tarcie. Kernel sam przesuwa kadłub w podkrokach. */
  function ustawStatek({ aktywny = true, c = null, kurs = null, v = null, om = null, h = null, mu = null } = {}) {
    uStAkt.value = aktywny ? 1 : 0;
    if (c) uStC.value.set(c[0], c[1], c[2]);
    if (kurs !== null) uStTh.value = kurs;
    if (v) uStV.value.set(v[0], v[1], v[2]);
    if (om !== null) uStOm.value = om;
    if (h) uStH.value.set(h[0], h[1], h[2]);
    if (mu !== null) uStMu.value = mu;
  }

  /** Demo, statek: pole odległości obrysu kadłuba [j., ujemne wewnątrz], STATEK_SDF.szer × wys, kolumna 0 to rufa (lx = −hx), wiersz 0 to ly = −hy. */
  function ustawKsztaltStatku(pole) {
    for (let k = 0; k < sdfDane.length; k++) sdfDane[k] = THREE.DataUtils.toHalfFloat(pole[k]);
    sdfTex.needsUpdate = true;
  }

  /**
   * Demo, statek: liczniki kadłuba [Σ Δv · skala.ped (3), Σ moment z · skala.moment, styki, wyrwane kotwice, licznik podkroków, krok] jako i32. Odczyt robi strona dema
   * (atlas.js; moduły src/3d nie dokładają odczytów z GPU, strażnik szwu renderu): kopia bufora, zaraz po niej `zeruj` w kolejce GPU, więc żaden podkrok nie przepada.
   */
  const odczytStatku = statek ? { atrybut: aStatek, zeruj: kStatekZeruj, skala: { ped: ST_SKALA, moment: ST_SKALA * ST_SKALA_M } } : null;

  /** Jeden przebieg kLista + kF bez całkowania: to, co porównuje test § 8. Wynik: odczyt(renderer). */
  function podkrokPorownania(renderer) { renderer.compute(listaPodkroku); }

  /** Sam kI: kopia stanu i całkowanie (test vMax, § 1.6). */
  function calkuj(renderer) { renderer.compute(listaCalkowania); }

  /**
   * Rozgrzewka: puste dispatche każdego kernela (zasada 5). Pipeline compute three r183 powstaje synchronicznie, więc tylko przed pierwszą klatką.
   * Po każdym kernelu oddanie wątku ZADANIEM (`computeAsync` po init kończy się mikrozadaniem): w grze worker rysuje klatki między
   * kompilacjami — wszystkie kernele w jednym zadaniu to ~0,2–0,3 s stania obrazu (pomiar 2026-11-15, misja1-trasa-gra.mjs).
   */
  async function rozgrzej(renderer) {
    for (const k of Object.values(kernele)) { await renderer.computeAsync(k, [0, 1, 1]); await oddajWatek(); }
  }

  /**
   * Odczyt stanu (§ 8), tylko w teście. Maski i stan z części „nowej” [n + i]: po kF to wynik przebiegu, po kI to samo co część bieżąca.
   */
  async function odczyt(renderer) {
    const w = wypiek;
    const n = w.n;
    const [bWez, bStan, bMaska, bWiaz, bLista] = await Promise.all([
      renderer.getArrayBufferAsync(atrybuty.wez), renderer.getArrayBufferAsync(atrybuty.stan), renderer.getArrayBufferAsync(atrybuty.maska),
      renderer.getArrayBufferAsync(atrybuty.wiaz), renderer.getArrayBufferAsync(atrybuty.lista),
    ]);
    const wez = new Float32Array(bWez), stan = new Float32Array(bStan), maska = new Uint32Array(bMaska), wiaz = new Float32Array(bWiaz), lista = new Uint32Array(bLista);
    const poz = new Float32Array(3 * n), vel = new Float32Array(3 * n), acc = new Float32Array(3 * n), aktywny = new Uint8Array(n);
    const szkoda = new Float32Array(n), A = new Float32Array(n), etyk = new Float32Array(n);
    const L = new Float32Array(STRONA * n), D = new Float32Array(STRONA * n), F0 = new Float32Array(STRONA * n);
    const lLicz = new Uint8Array(n);
    const listaW = new Int32Array(M * n);
    for (let i = 0; i < n; i++) {
      const b = 12 * i;
      poz[3 * i] = wez[b]; poz[3 * i + 1] = wez[b + 1]; poz[3 * i + 2] = wez[b + 2];
      aktywny[i] = wez[b + 3] < 0 ? 0 : 1;
      vel[3 * i] = wez[b + 4]; vel[3 * i + 1] = wez[b + 5]; vel[3 * i + 2] = wez[b + 6];
      acc[3 * i] = wez[b + 8]; acc[3 * i + 1] = wez[b + 9]; acc[3 * i + 2] = wez[b + 10];
      const s = 4 * (n + i);
      szkoda[i] = stan[s]; A[i] = stan[s + 1]; etyk[i] = stan[s + 2];
      const l = lista[REK * i];
      lLicz[i] = l;
      for (let c = 0; c < l && c < M; c++) listaW[M * i + c] = lista[REK * i + 1 + c];
    }
    for (let q = 0; q < STRONA * n; q++) { const b = 8 * q; L[q] = wiaz[b]; D[q] = wiaz[b + 1]; F0[q] = wiaz[b + 2]; }
    return {
      n, poz, vel, acc, aktywny, szkoda, A, etyk, L, D, F0, lLicz, lista: listaW,
      maskaW: maska.slice(n, 2 * n), mask: maska.slice(n, 2 * n), maskaBiezaca: maska.slice(0, n),
      stan: stan.slice(4 * n, 8 * n),
    };
  }

  /** Liny sceny (kLiny): lista [{ a, b, L0, rozcMax, k }] na bufory, wszystkie całe. Ponad LINY_MAX — reszta pominięta. Nowa scena: nowa lista (albo pusta). */
  function wczytajLiny(lista = []) {
    if (!LINY_MAX) return 0;
    const n = Math.min(LINY_MAX, lista?.length ?? 0);
    const e = aLinyE.array, p = aLinyP.array;
    e.fill(0); p.fill(0);
    for (let q = 0; q < n; q++) {
      const l = lista[q];
      e[2 * q] = l.a; e[2 * q + 1] = l.b;
      p[4 * q] = l.L0; p[4 * q + 1] = l.rozcMax ?? 0.5; p[4 * q + 2] = l.k ?? 0.15; p[4 * q + 3] = 1;
    }
    aLinyE.needsUpdate = true;
    aLinyP.needsUpdate = true;
    uLinyN.value = n;
    return n;
  }

  /** Odczyt do metryk sceny, w teście (§ 8): tylko pozycje, prędkości i maski. Wiązania zostają na GPU, więc odczyt co klatkę nie wstrzymuje biegu. */
  async function odczytLekki(renderer) {
    const n = wypiek.n;
    const [bWez, bMaska] = await Promise.all([renderer.getArrayBufferAsync(atrybuty.wez), renderer.getArrayBufferAsync(atrybuty.maska)]);
    const wez = new Float32Array(bWez), maska = new Uint32Array(bMaska);
    const pos = new Float32Array(3 * n), vel = new Float32Array(3 * n), aktywny = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const b = 12 * i;
      pos[3 * i] = wez[b]; pos[3 * i + 1] = wez[b + 1]; pos[3 * i + 2] = wez[b + 2];
      aktywny[i] = wez[b + 3] < 0 ? 0 : 1;
      vel[3 * i] = wez[b + 4]; vel[3 * i + 1] = wez[b + 5]; vel[3 * i + 2] = wez[b + 6];
    }
    return { n, pos, vel, aktywny, maskaW: maska.slice(0, n) };
  }

  return {
    maxNodes: MAX, ciagliwe, limityF0, falaPion, blyski: BLYSKI, blyskiCpu, blyskiCzynne: () => fKlatka <= koniecBlyskow, kernele, get sekwencja() { return sekwencja; }, get listaKroku() { return listaKroku; }, listaSiatki, listaPodkroku, atrybuty, uniformy, liczniki,
    wczytaj, wgraj, ustawUniformy, ustawPlan, strzel, dodajKratery, puscKolo, puscCzesc, ustawGinie, ustawWysokosciSkaly, promienSkalyNa, odczytGinie, zdarzeniaKlatki, krok, podkrokPorownania, calkuj, rozgrzej, odczyt, odczytLekki,
    gPole: gNaWezle, // pole grawitacji w punkcie, dla gruzu obrazu (wklejane, woła się tylko w Fn)
    statek: statek ? { ustaw: ustawStatek, ksztalt: ustawKsztaltStatku, ...odczytStatku } : null,
    /** Pula budynków dopisywanych w biegu (miasto lotu Bellatorem): wczytaj(wzor, C), dopisz(szablon, { od, x, y, kat, oi, oj, og }), zwolnij(od, n), ustawZakres(z). */
    pula: { wczytaj: wczytajPule, dopisz, zwolnij, ustawZakres, get C() { return pula?.C ?? 0; }, get zakres() { return pula?.zakres ?? 0; }, get aktywna() { return pula !== null; } },
    obrotWiazan, statekZ, zginLuk,
    /**
     * Ramy okrętów (flaga `ramy`): ustaw(r, { c: [x, y, z], kurs, v: [vx, vy, vz], om, poczatek: [gx0, gy0, z0], oi, oj, czynna }) — poza na początek kroku.
     * Numer ramy węzła (r + 1) idzie w bitach flag od BITY_RAMY (dopisanie szablonu: flagi | ((r + 1) << BITY_RAMY)).
     */
    ramy: RAMY ? {
      n: RAMY,
      /** Węzeł uniformów ram (obraz: obrót samotnych węzłów okrętu z ramą — `createWokseleObraz({ ramy })`). */
      wezel: uRamy,
      ustaw(r, { c, kurs, v, om, poczatek = null, oi = null, oj = null, czynna = true }) {
        const a = daneRamy, q = 4 * r;
        a[q].set(c[0], c[1], c[2], kurs);
        a[q + 1].set(v[0], v[1], v[2], om);
        if (poczatek) a[q + 2].set(poczatek[0], poczatek[1], poczatek[2], 0);
        a[q + 3].set(oi ?? a[q + 3].x, oj ?? a[q + 3].y, 0, czynna ? 1 : 0);
      },
    } : null,
    liny: LINY_MAX ? { max: LINY_MAX, wczytaj: wczytajLiny, atrybuty: { e: aLinyE, p: aLinyP }, uLinyN, get n() { return uLinyN.value; } } : null,
    get wypiek() { return wypiek; },
    get strzalCzeka() { return strzalCzeka !== null; },
    get fKlatka() { return fKlatka; },
    /** Numer klatki, gdy kroki idą poza krok(): zegar sceny, ?profil=1. */
    nastawKlatke(f) { fKlatka = f; },
  };
}
