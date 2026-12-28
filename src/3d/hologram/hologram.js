// src/3d/hologram/hologram.js — HOLOGRAM OKRĘTU I TARCZY w kokpicie nowej gry (decyzja użytkownika 2026-12-22: „Jeden hologram”
// zamiast łuków KADŁUB / TARCZA; klej strony: `src/gra/interfejs/hologram.js`, demo wariantów: `dema/hologram-okretu.html`).
//
// Rysuje renderer Core3D (jeden na stronie): własna mała scena → własny cel (HalfFloat, MSAA 4, mipmapy) → kwad na kanwie
// PO poście (`Core3D.render()`), pod DOM-em kokpitu. Post gry (bloom, ACES, mgła) hologramu nie dotyka: barwy są od razu
// wartościami ekranu (kanwa rendererera jest liniowa, bez mapowania tonów), żar liczy kwad z mipmap celu.
//
// Części (rama P0 / M okrętu: X dziób, Y lewa burta, Z góra):
//  • OKRĘT — bryła lekkiego modelu gry (`assets/lod3d/<klucz>-lod1.bin`) pocięta i przypisana do prawdziwych płyt
//    (`poszycie.js`). Bufor stanu płyt: zużycie miejsca (0…1 — strefa nośności i HP samej płyty), chwila oderwania, chwila
//    trafienia.
//    Oderwana płyta odlatuje i gaśnie — zostaje dziura w tym samym miejscu co na okręcie, w niej widać szkielet;
//  • SZKIELET — belki pod uszkodzonym poszyciem (zerwanych nie ma); zasłaniają je płyty, które jeszcze siedzą;
//  • WNĘTRZE — rdzeń reaktora (przez kadłub) dopiero, gdy coś mu grozi; silnik żywy — błękitny punkt przy dyszy; stracony
//    rdzeń albo silnik — spokojny czerwony pierścień. Pulsuje tylko to, co da się jeszcze uratować: na wraku nic;
//  • TARCZA — te same płytki-heksy co pole w grze (`plytkiTarczy`), rzadsza siatka. HP tarczy = wielkość i jasność płytek
//    (cała powłoka naraz: pole ma jedną pulę HP, więc hologram nie udaje słabszej burty), dziury przebicia = brak płytek,
//    trafienie = błysk i fala od miejsca trafienia, poniżej 35% czerwień i drganie, rozruch od góry, pęknięcie — rozsyp;
//  • PIERŚCIEŃ — podstawa z odczytem: dzisiejsze łuki kopuły położone na płasko pod okrętem, na połowie bliższej kamery
//    (dalsza jest za kadłubem) — kadłub po lewej, tarcza po prawej, jak na kopule.
// KRYCIE nie zależy od jasności: przygaszony hologram ma ciemniejsze barwy, ale tło przez kadłub nie prześwituje, a powłoka
// i pierścień mają ciemny podkład w swoim kształcie (gra zaczyna się nad jasną drogą stoczni, bywa też tarcza Słońca
// i dzienna strona planety). Na czarnym niebie podkładu nie widać.
// HOLOGRAM CELU (użytkownik 2026-12-27, `src/gra/interfejs/hologramCelu.js`): ten sam obraz dla namierzonego okrętu, jeden obiekt na wszystkie modele.
// `pojemnosc` zamiast danych okrętu — materiały powstają i kompilują się raz na pustej bryle, a `ustawModel` podmienia geometrie. Bez płytek pola
// i pierścienia; reaktor widać dopiero, gdy poszycie nad nim jest rozbite (bajt za HP płyt w `ok.uszkodzenia`).
// DANE tylko z lustra okrętu: bajty uszkodzeń z migawki (`ok.uszkodzenia` — `okrety-szkielet/wnetrznosci/strefy.js`), stan płyt,
// zerwane belki, węzły odciętych części, `ok.wnStan`, `ok.tarcza`. Hologram niczego w nim nie zmienia.
// Grafy węzłów raz na instancję; wartości przez uniformy i bufory. Czas — zegar strony podany w `klatka`.
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, clamp, dot, exp, float, fract, frontFacing, int, length, max, min, mix, modelViewMatrix, cameraProjectionMatrix,
  normalView, normalize, positionGeometry, positionView, pow, sin, smoothstep, step, storage, texture, transformNormalToView, uniform,
  uniformArray, varying, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { compileAsyncNaCelu } from '../rozgrzewka.js';
import { resizeRenderTarget } from '../renderTargetResize.js';
import { plytkiTarczy, PLYTKA_FLOAT } from '../shield/plytkiTarczy3D.js';
import { MAX_MOC } from '../../okrety-szkielet/plyty/mocowania.js';
import { STREF, StrefyObrazu } from '../../okrety-szkielet/wnetrznosci/strefy.js';
import { brylaHologramu } from './poszycie.js';

/** Barwy ekranu (sRGB 0…1) — te same co w kokpicie (`cockpit-ui.css`). */
const BARWY = Object.freeze({
  stal: [0.62, 0.74, 0.83], bursztyn: [1.0, 0.70, 0.26], pomarancz: [1.0, 0.42, 0.04], czerwien: [1.0, 0.17, 0.19],
  tarcza: [0.20, 0.50, 1.0], tarczaBlysk: [0.80, 0.93, 1.0], kadlub: [1.0, 0.18, 0.21]
});
/** Ile ostatnich trafień pola pamięta hologram (błysk i fala). */
const TRAFIEN = 8;
/** Płytek tarczy w hologramie (w grze ~900 na slot — tu płytka ma mieć kilkanaście pikseli). */
const PLYTEK = 460;
/** [j.] połowa szerokości pasa podstawy (pas odczytu zajmuje środek, reszta to żar i podziałka). */
const PASEK = 34;
/** [s] odlot oderwanej płyty. */
const ODLOT = 1.15;
/** Pierścień: `burty` — widok z góry (lewa burta kadłub, prawa tarcza, od rufy do dziobu); reszta — połowa od strony kamery:
 *  `oba` (lewa ćwiartka kadłub, prawa tarcza) albo jeden odczyt na całej połowie. */
export const PIERSCIEN = Object.freeze({ burty: 0, oba: 1, kadlub: 2, tarcza: 3 });

/** Hologram celu: ile ostatnich modeli zostaje na karcie. */
const NA_KARCIE = 3;
const PUSTA = new THREE.BufferGeometry();
/** Pusta bryła do kompilacji materiałów, zanim znany jest pierwszy cel: po jednym trójkącie i odcinku w zerze, dwa znaki wnętrza. */
const PUSTY_MODEL = Object.freeze({ d: { M: { rozmiar: [0] } }, sz: { a: [0], b: [0] }, P0: [0, 0, 0],
  wn: { rdzen: { x: 0, y: 0, z: 0, r: 0 }, silniki: { n: 1, x: [0], y: [0], z: [0], r: [0], o: [0] }, druga: null },
  bryla: { pos: new Float32Array(9), nor: new Float32Array(9), info: new Float32Array(6), idx: new Uint32Array([0, 1, 2]), trojkaty: 1, linie: { pos: new Float32Array(6), nr: new Float32Array(2) } } });

const v3 = (c) => vec3(c[0], c[1], c[2]);
/** Kwadrat mnożeniem: `pow` z ujemną podstawą to NaN w WGSL. */
const kw = (x) => { const v = float(x).toVar(); return v.mul(v); };
const wylacz = (m) => { m.lights = false; m.fog = false; m.toneMapped = false; return m; };

/** Barwa zużycia: bursztyn → pomarańcz → czerwień. */
const barwaZuzycia = (z) => mix(mix(v3(BARWY.bursztyn), v3(BARWY.pomarancz), smoothstep(0.34, 0.68, z)), v3(BARWY.czerwien), smoothstep(0.70, 0.98, z));
/** Od jakiego zużycia miejsce przestaje być spokojne (stal → barwa zużycia). */
const ileZuzycia = (z) => smoothstep(0.12, 0.46, z);

export class HologramOkretu {
  /**
   * o: { renderer, d (dane modelu), sz, P0 (szkielet), lod, lodLinii (`odczytajLod` — bryła i krawędzie), objMat, K (kształt
   * tarczy), wn (`wnetrznosciModelu`), los (PRNG 0…1) } albo hologram celu: { renderer, pojemnosc (najwięcej płyt w modelu), los }
   */
  constructor(o) {
    const { renderer, d, K, los } = o, celu = this.celu = o.pojemnosc > 0;
    this.renderer = renderer; this.los = los;
    this.czas = 0;
    this.gotowy = false;                                     // pipeline'y skompilowane (`rozgrzej`) — przedtem nic nie rysuje
    this._modele = new Map();                                // dane i geometrie na wariant szkieletu (`ustawModel`)
    this.scena = new THREE.Scene();
    this.scena.name = 'hologram okrętu';
    this.grupa = new THREE.Group();
    this.scena.add(this.grupa);
    const U = this.U = {
      czas: uniform(0), jasnosc: uniform(1), kadlub: uniform(1), kadlubDuch: uniform(1), tarcza: uniform(1), tarczaDuch: uniform(1),
      kadlubTraf: uniform(0), tarczaTraf: uniform(0), rozruch: uniform(1), gaszenie: uniform(1), pekT: uniform(-1), duch: uniform(0),
      wsteczne: uniform(1), szklo: uniform(0.5), tryb: uniform(0), pasmo: uniform(0), linie: uniform(1), szkielet: uniform(1), pole: uniform(1), przod: uniform(0), znak: uniform(1),
      alarm: uniform(0), zyje: uniform(1), srodek: uniform(new THREE.Vector3(0, 0, 0)),
      traf: uniformArray(Array.from({ length: TRAFIEN }, () => new THREE.Vector4(0, 0, 0, -1e3)), 'vec4'),
      trafE: uniformArray(Array.from({ length: TRAFIEN }, () => new THREE.Vector4(0, 60, 0, 0)), 'vec4')
    };
    this._trafNr = 0;
    this._budujOkret(celu ? o.pojemnosc : d.M.n);
    this._budujSzkielet();
    this._budujWnetrze();
    this.nPlytek = 0;
    if (!celu) { this._budujTarcze(K); this._budujPierscien(K, d.obrys); }
    this._budujKwad();
    this.okret = null;
    this.stat = { rysunki: 0, wysylki: 0 };
    if (celu) this._wstaw(this._geometrie(PUSTY_MODEL)); else this.ustawModel({ ...o, bryla: brylaHologramu(o.lod, o.lodLinii, d, o.objMat) });
  }

  /**
   * Okręt innego modelu na tych samych materiałach. o: { d, sz, P0, K, wn, bryla (`brylaHologramu`), kadr (punkty, które mają się zmieścić) }. Geometrie modeli zostają, na karcie
   * najwyżej `NA_KARCIE` ostatnich. Potem `przywiaz(ok)`.
   */
  ustawModel(o) {
    const { d, sz, P0, K, wn } = o, M = d.M;
    let G = this._modele.get(sz);
    if (G) this._modele.delete(sz); else G = { ...this._geometrie(o), strefy: new StrefyObrazu(d, sz, P0) };
    this._modele.set(sz, G);                                 // ostatnio użyty na końcu
    this.d = d; this.sz = sz; this.K = K; this.wn = wn; this.strefy = G.strefy;
    this.nPlyt = M.n; this.nTrojkatow = o.bryla.trojkaty; this.nKrawedzi = o.bryla.linie.nr.length / 2;
    for (let i = 0; i < M.n; i++) {
      this.stanPlyt[i * 4 + 1] = -1; this.stanPlyt[i * 4 + 2] = -1e3; this.stanPlyt[i * 4 + 3] = this.los();
      this._srPlyt[i * 4] = M.srodek[i * 3]; this._srPlyt[i * 4 + 1] = M.srodek[i * 3 + 1]; this._srPlyt[i * 4 + 2] = M.srodek[i * 3 + 2]; this._srPlyt[i * 4 + 3] = M.rozmiar[i];
    }
    this.atrPlyt.needsUpdate = this._atrSrodkow.needsUpdate = true;
    this.U.srodek.value.set(K.c[0], K.c[1], K.c[2]);
    this._pam = null; this._kadr = o.kadr || null;
    for (const w of this.widoki) w.aspekt = 0;               // kadr od nowa
    this._wstaw(G);
    let ile = this._modele.size;
    for (const [k, q] of this._modele) if (ile-- > NA_KARCIE && k !== sz) for (const g of [q.okret, q.linie, q.szkielet, q.wnetrze]) g.dispose();
  }

  _wstaw(G) {
    this.mOkret.geometry = G.okret; this.mKrawedzie.geometry = G.linie; this.mSzkielet.geometry = G.szkielet; this.mWnetrze.geometry = G.wnetrze;
    this.stanBelek = G.stanBelek; this.atrBelek = G.atrBelek; this.stanWn = G.stanWn; this.atrWn = G.atrWn;
  }

  /** Geometrie modelu: poszycie, krawędzie, szkielet i wnętrze (układ atrybutów wspólny dla wszystkich modeli — jeden pipeline). */
  _geometrie({ d, sz, P0, wn, bryla }) {
    const okret = new THREE.BufferGeometry(), linie = new THREE.BufferGeometry(), szkielet = new THREE.BufferGeometry();
    okret.setAttribute('position', new THREE.BufferAttribute(bryla.pos, 3));
    okret.setAttribute('normal', new THREE.BufferAttribute(bryla.nor, 3));
    okret.setAttribute('info', new THREE.BufferAttribute(bryla.info, 2));
    okret.setIndex(new THREE.BufferAttribute(bryla.idx, 1));
    linie.setAttribute('position', new THREE.BufferAttribute(bryla.linie.pos, 3));
    linie.setAttribute('nr', new THREE.BufferAttribute(bryla.linie.nr, 1));
    // belki: żar widoczności 0…1 na koniec (0 — zerwana albo pod całym poszyciem)
    const m = sz.a.length, p = new Float32Array(m * 6), stanBelek = new Float32Array(m * 2), atrBelek = new THREE.BufferAttribute(stanBelek, 1);
    for (let e = 0; e < m; e++) for (let k = 0; k < 2; k++) {
      const w = (k ? sz.b[e] : sz.a[e]) * 3;
      for (let q = 0; q < 3; q++) p[e * 6 + k * 3 + q] = P0[w + q];
    }
    szkielet.setAttribute('position', new THREE.BufferAttribute(p, 3)); szkielet.setAttribute('stan', atrBelek);
    // rdzeń, silniki, drugi reaktor: środek i promień; stan 0…1 (1 — cały), rodzaj (0 rdzeń, 1 silnik), moc
    const S = wn.silniki, D = wn.druga, n = S.n + 1 + (D ? 1 : 0), a = new Float32Array(n * 4), stanWn = new Float32Array(n * 4);
    a.set([wn.rdzen.x, wn.rdzen.y, wn.rdzen.z, wn.rdzen.r * 1.3], 0);
    stanWn.set([1, 0, 0, 0], 0);
    for (let i = 0; i < S.n; i++) {
      // światełko u wylotu dyszy: za częścią silnika, ku rufie
      a.set([S.x[i] - d.M.rozmiar[S.o[i]] * 0.55, S.y[i], S.z[i], Math.max(13, S.r[i] * 0.85)], (i + 1) * 4);
      stanWn.set([1, 1, 1, 0], (i + 1) * 4);
    }
    if (D) { a.set([D.rdzen.x, D.rdzen.y, D.rdzen.z, D.rdzen.r * 1.3], (n - 1) * 4); stanWn.set([1, 0, 0, 0], (n - 1) * 4); }
    const wnetrze = new THREE.InstancedBufferGeometry(), atrWn = new THREE.InstancedBufferAttribute(stanWn, 4);
    wnetrze.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    wnetrze.setIndex([0, 1, 2, 0, 2, 3]);
    wnetrze.instanceCount = n;
    wnetrze.setAttribute('miejsce', new THREE.InstancedBufferAttribute(a, 4)); wnetrze.setAttribute('stan', atrWn);
    return { okret, linie, szkielet, wnetrze, stanBelek, atrBelek, stanWn, atrWn };
  }

  // ------------------------------------------------------------------------------------------------------ okręt
  /** n — najwięcej płyt w modelu. */
  _budujOkret(n) {
    const U = this.U;
    this.stanPlyt = new Float32Array(n * 4);                 // zużycie, chwila oderwania (−1), chwila trafienia, ziarno
    this._srPlyt = new Float32Array(n * 4);                  // środek i rozmiar płyty
    this.atrPlyt = new THREE.StorageBufferAttribute(this.stanPlyt, 4);
    const PL = storage(this.atrPlyt, 'vec4', n).toReadOnly().setName('holoPlyty');
    this._atrSrodkow = new THREE.StorageBufferAttribute(this._srPlyt, 4);
    const SR = storage(this._atrSrodkow, 'vec4', n).toReadOnly().setName('holoSrodki');
    // miejsce wierzchołka: siedząca płyta — bez zmian; oderwana odlatuje od osi okrętu, maleje i znika (trójkąt zdegenerowany)
    const miejsce = (nrPlyty) => Fn(() => {
      const st = vec4(PL.element(int(nrPlyty))).toVar(), sr = vec4(SR.element(int(nrPlyty))).toVar();
      const wolna = float(step(0.0, st.y)).toVar();
      const wiek = float(clamp(U.czas.sub(st.y), 0.0, ODLOT).mul(wolna)).toVar();
      const od = vec3(sr.xyz.sub(U.srodek).mul(vec3(0.25, 1.0, 1.4)).add(vec3(0.0, 0.0, 30.0))).toVar();
      const kier = vec3(od.div(max(length(od), 1.0))).toVar();
      const skala = float(float(1.0).sub(smoothstep(0.25, 1.0, wiek.div(ODLOT)).mul(wolna))).toVar();
      return sr.xyz.add(positionGeometry.sub(sr.xyz).mul(skala)).add(kier.mul(wiek.mul(float(130.0).add(st.w.mul(120.0)))));
    })();
    const nr = attribute('info', 'vec2');
    const stan = varying(vec4(PL.element(int(nr.x))), 'v_holoStan').setInterpolation('flat', 'first');
    const jas = varying(nr.y, 'v_holoJas');
    const m = wylacz(new THREE.MeshBasicNodeMaterial());
    m.name = 'hologram: okręt';
    m.side = THREE.DoubleSide; m.forceSinglePass = true;
    m.transparent = true; m.depthWrite = true; m.depthTest = true;
    m.blending = THREE.NoBlending;
    m.positionNode = miejsce(nr.x);
    m.fragmentNode = Fn(() => {
      const N = vec3(normalize(normalView)).toVar(), V = vec3(normalize(positionView.negate())).toVar();
      const przod = float(frontFacing.select(1.0, 0.0)).toVar();
      const obrys = float(pow(clamp(float(1.0).sub(abs(dot(N, V))), 0.0, 1.0), 2.4)).toVar();
      const klucz = float(max(dot(N, normalize(vec3(-0.42, 0.72, 0.55))), 0.0)).toVar();
      const niebo = float(N.y.mul(0.5).add(0.5)).toVar();
      const z = float(clamp(stan.x.add(U.alarm.mul(stan.x.mul(0.30).add(0.08))), 0.0, 1.0)).toVar();
      const ile = float(ileZuzycia(z)).toVar();
      const spokoj = vec3(v3(BARWY.stal).mul(klucz.mul(0.42).add(niebo.mul(0.15)).add(0.04).mul(jas).add(obrys.mul(0.40)))).toVar();
      const b = vec3(barwaZuzycia(z)).toVar();
      const rana = vec3(b.mul(klucz.mul(0.46).add(niebo.mul(0.17)).add(0.08).mul(jas.mul(0.6).add(0.4)).add(obrys.mul(0.42)))).toVar();
      const kol = vec3(mix(spokoj, rana, ile)).toVar();
      // stan krytyczny: czerwony żar na obrysie całego kadłuba, powolny puls; na wraku żar słabszy i bez pulsu
      kol.addAssign(v3(BARWY.czerwien).mul(U.alarm.mul(obrys).mul(sin(U.czas.mul(5.2)).mul(0.22).mul(U.zyje).add(mix(0.26, 0.42, U.zyje)))));
      // wnętrze kadłuba (tył poszycia widziany przez dziurę): ciemne, żeby dziura była dziurą, a szkielet w niej świecił
      kol.assign(mix(b.mul(0.055).add(v3(BARWY.stal).mul(0.02)), kol, przod));
      // świeże trafienie: biały żar, który stygnie
      const traf = float(exp(U.czas.sub(stan.z).max(0.0).mul(-4.2))).toVar();
      kol.addAssign(vec3(1.0, 0.80, 0.58).mul(traf.mul(1.1)));
      // odlatująca płyta świeci i gaśnie
      const wolna = float(step(0.0, stan.y)).toVar();
      const g2 = float(float(1.0).sub(smoothstep(0.1, 0.95, clamp(U.czas.sub(stan.y), 0.0, ODLOT).div(ODLOT)))).toVar();
      kol.assign(mix(kol, vec3(1.0, 0.55, 0.20).mul(g2.mul(1.3)), wolna));
      const a = float(mix(mix(0.94, 0.98, ile), g2, wolna)).toVar();
      // duch: tylko obrys okrętu (pod samą tarczą — wariant z dwoma modelami)
      const du = vec3(v3(BARWY.stal).mul(obrys.mul(0.16).add(0.018)).mul(wolna.oneMinus())).toVar();
      return vec4(mix(vec4(kol.mul(U.jasnosc), a), vec4(du, obrys.mul(0.35).add(0.10).mul(wolna.oneMinus())).mul(U.jasnosc), U.duch));
    })();
    this.mOkret = new THREE.Mesh(PUSTA, m);
    this.mOkret.name = 'hologram: okręt';
    this.mOkret.frustumCulled = false; this.mOkret.renderOrder = 1;
    this.grupa.add(this.mOkret);

    // krawędzie bryły: cienkie linie rysunku technicznego, w barwie zużycia
    const nrL = attribute('nr', 'float');
    const stanL = varying(vec4(PL.element(int(nrL))), 'v_holoStanL').setInterpolation('flat', 'first');
    const ml = wylacz(new THREE.LineBasicNodeMaterial());
    ml.name = 'hologram: krawędzie';
    ml.transparent = true; ml.depthWrite = false; ml.depthTest = true;
    blendAddytywnePremul(ml);
    ml.vertexNode = Fn(() => {
      const p = vec4(modelViewMatrix.mul(vec4(miejsce(nrL), 1.0))).toVar();
      p.z.addAssign(7.0);                                    // [j.] nad własną ścianą (krawędź leży na płytach)
      return cameraProjectionMatrix.mul(p);
    })();
    ml.fragmentNode = Fn(() => {
      const z = float(clamp(stanL.x.add(U.alarm.mul(stanL.x.mul(0.30).add(0.08))), 0.0, 1.0)).toVar();
      const b = vec3(mix(v3(BARWY.stal), barwaZuzycia(z), ileZuzycia(z).mul(U.duch.oneMinus()))).toVar();
      const k = float(U.linie.mul(U.jasnosc).mul(float(1.0).sub(step(0.0, stanL.y))).mul(mix(0.34, 0.50, z.mul(U.duch.oneMinus()))).mul(float(1.0).sub(U.duch.mul(0.62)))).toVar();
      return vec4(b.mul(k), k);
    })();
    this.mKrawedzie = new THREE.LineSegments(PUSTA, ml);
    this.mKrawedzie.name = 'hologram: krawędzie';
    this.mKrawedzie.frustumCulled = false; this.mKrawedzie.renderOrder = 2;
    this.grupa.add(this.mKrawedzie);
  }

  // ------------------------------------------------------------------------------------------------------ szkielet
  _budujSzkielet() {
    const U = this.U;
    const s = varying(attribute('stan', 'float'), 'v_holoBelka');
    const mat = wylacz(new THREE.LineBasicNodeMaterial());
    mat.name = 'hologram: szkielet';
    mat.transparent = true; mat.depthWrite = false; mat.depthTest = true;
    blendAddytywnePremul(mat);
    mat.vertexNode = Fn(() => {
      const w = vec4(modelViewMatrix.mul(vec4(positionGeometry, 1.0))).toVar();
      w.z.subAssign(6.0);                                    // [j.] pod poszyciem (belka przy płycie nie prześwituje)
      return mix(vec4(2.0, 2.0, 2.0, 1.0), cameraProjectionMatrix.mul(w), step(0.004, attribute('stan', 'float')));
    })();
    mat.fragmentNode = Fn(() => {
      const k = float(s.mul(0.56).mul(U.szkielet).mul(U.jasnosc).mul(float(1.0).sub(U.duch))).toVar();
      return vec4(vec3(mix(vec3(1.0, 0.70, 0.42), vec3(1.0, 0.36, 0.20), s)).mul(k), k);
    })();
    this.mSzkielet = new THREE.LineSegments(PUSTA, mat);
    this.mSzkielet.name = 'hologram: szkielet';
    this.mSzkielet.frustumCulled = false; this.mSzkielet.renderOrder = 2;
    this.grupa.add(this.mSzkielet);
  }

  // ------------------------------------------------------------------------------------------------------ rdzeń i silniki
  _budujWnetrze() {
    const U = this.U;
    const M = attribute('miejsce', 'vec4'), s = varying(attribute('stan', 'vec4'), 'v_holoWn'), r = varying(positionGeometry.xy, 'v_holoWnUv');
    const mat = wylacz(new THREE.MeshBasicNodeMaterial());
    mat.name = 'hologram: rdzeń i silniki';
    mat.transparent = true; mat.depthWrite = false; mat.depthTest = false; mat.side = THREE.DoubleSide; mat.forceSinglePass = true;
    blendAddytywnePremul(mat);
    mat.vertexNode = Fn(() => {
      const c = vec4(modelViewMatrix.mul(vec4(M.xyz, 1.0))).toVar();
      c.xy.addAssign(positionGeometry.xy.mul(M.w).mul(1.6));
      return cameraProjectionMatrix.mul(c);
    })();
    mat.fragmentNode = Fn(() => {
      const q = float(length(r).mul(1.6)).toVar();
      const kula = float(exp(q.mul(q).mul(-2.6))).toVar(), srodek = float(exp(q.mul(q).mul(-14.0))).toVar();
      const ring = float(exp(kw(q.sub(1.0).mul(9.0)).negate())).toVar();
      const zly = float(float(1.0).sub(clamp(s.x, 0.0, 1.0))).toVar();
      const puls = float(sin(U.czas.mul(mix(3.0, 11.0, zly))).mul(0.5).add(0.5)).toVar();
      // rdzeń: błękit → bursztyn → czerwień, pulsuje tym szybciej, im gorzej
      const kr = vec3(mix(vec3(0.45, 0.85, 1.0), barwaZuzycia(zly.mul(1.1)), smoothstep(0.02, 0.3, zly))).toVar();
      const rdzen = vec3(kr.mul(kula.mul(0.42).add(ring.mul(0.80))).add(vec3(1.0).mul(srodek.mul(0.55))).mul(mix(0.70, 1.0, puls))).toVar();
      // silnik żywy — mały żar
      const silnik = vec3(vec3(0.50, 0.80, 1.0).mul(kula.mul(0.30)).add(vec3(0.85, 0.95, 1.0).mul(srodek.mul(0.50)))).toVar();
      // stracony (stan 0: rdzeń po wybuchu, silnik bez części) — czerwony pierścień bez pulsu
      const stracony = vec3(v3(BARWY.czerwien).mul(ring.mul(0.80))).toVar();
      const k = vec3(mix(stracony, mix(rdzen, silnik, step(0.5, s.y)), step(0.001, s.x)).mul(s.z).mul(U.jasnosc).mul(float(1.0).sub(U.duch))).toVar();
      return vec4(k, max(k.x, max(k.y, k.z)));
    })();
    this.mWnetrze = new THREE.Mesh(PUSTA, mat);
    this.mWnetrze.name = 'hologram: rdzeń i silniki';
    this.mWnetrze.frustumCulled = false; this.mWnetrze.renderOrder = 3;
    this.grupa.add(this.mWnetrze);
  }

  // ------------------------------------------------------------------------------------------------------ tarcza
  _budujTarcze(K) {
    const U = this.U, P = plytkiTarczy(K, PLYTEK), n = P.n, D = P.dane;
    this.nPlytek = n;
    this.binPlytki = new Int32Array(n);
    this.stanPlytek = new Float32Array(n * 4);               // dziura 0/1, chwila zmiany, przy dziurze 0…1, −
    this._zDziura = new Int32Array(n);                       // numery płytek z dziurą (bufor `_stanTarczy`)
    const srodki = this._srPlytek = new Float32Array(n * 3);
    const poz = new Float32Array(n * 21), rog = new Float32Array(n * 21), nor = new Float32Array(n * 21), inf = new Float32Array(n * 28), idx = new Uint32Array(n * 18);
    for (let i = 0; i < n; i++) {
      const o = i * PLYTKA_FLOAT;
      this.binPlytki[i] = D[o + 3];
      this.stanPlytek[i * 4 + 1] = -1e3;
      for (let q = 0; q < 3; q++) srodki[i * 3 + q] = D[o + q];
      for (let k = 0; k < 7; k++) {
        const w = i * 7 + k, r = o + 8 + (k - 1) * 4;
        for (let q = 0; q < 3; q++) { poz[w * 3 + q] = D[o + q]; nor[w * 3 + q] = D[o + 4 + q]; rog[w * 3 + q] = k ? D[r + q] - D[o + q] : 0; }
        inf[w * 4] = k ? 1 : 0; inf[w * 4 + 1] = i; inf[w * 4 + 2] = D[o + 7]; inf[w * 4 + 3] = D[o + 11];
      }
      for (let k = 0; k < 6; k++) { idx[i * 18 + k * 3] = i * 7; idx[i * 18 + k * 3 + 1] = i * 7 + 1 + k; idx[i * 18 + k * 3 + 2] = i * 7 + 1 + (k + 1) % 6; }
    }
    this.atrPlytek = new THREE.StorageBufferAttribute(this.stanPlytek, 4);
    const PT = storage(this.atrPlytek, 'vec4', n).toReadOnly().setName('holoPlytki');
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(poz, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('rog', new THREE.BufferAttribute(rog, 3));
    g.setAttribute('inf', new THREE.BufferAttribute(inf, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const I = attribute('inf', 'vec4');
    // wygląd płytki liczony w wierzchołku: (jasność linii, energia trafienia, brzeg dziury, krawędź 0…1)
    const W = varyingProperty('vec4', 'v_holoTarcza');
    const mat = wylacz(new THREE.MeshBasicNodeMaterial());
    mat.name = 'hologram: tarcza';
    mat.transparent = true; mat.depthWrite = false; mat.depthTest = true; mat.side = THREE.DoubleSide; mat.forceSinglePass = true;
    blendAddytywnePremul(mat);
    mat.vertexNode = Fn(() => {
      const c = vec3(positionGeometry).toVar(), nl = vec3(attribute('normal', 'vec3')).toVar();
      const st = vec4(PT.element(int(I.y))).toVar();
      const hp = float(clamp(U.tarcza, 0.0, 1.0)).toVar();
      // energia: błysk w miejscu trafienia i fala, która biegnie po powłoce
      const en = float(0.0).toVar();
      for (let k = 0; k < TRAFIEN; k++) {
        const t = U.traf.element(k), e = U.trafE.element(k);
        const od = length(c.sub(t.xyz)), wiek = max(U.czas.sub(t.w), 0.0);
        const zyje = step(0.0, U.czas.sub(t.w));
        en.addAssign(zyje.mul(e.x).mul(exp(kw(od.div(e.y)).negate()).mul(exp(wiek.mul(-2.9))).mul(1.05)
          .add(exp(kw(od.sub(wiek.mul(1250.0)).div(80.0)).negate()).mul(exp(wiek.mul(-3.2))).mul(0.5))));
      }
      // wielkość płytki = HP; dziura przebicia zamyka płytkę do zera
      const otw = float(smoothstep(0.0, 0.18, U.czas.sub(st.y))).toVar();
      const dziura = float(mix(st.x.oneMinus(), st.x, otw)).toVar();
      const drga = float(sin(U.czas.mul(31.0).add(I.z.mul(40.0))).mul(0.5).add(0.5)).toVar();
      const slaba = float(float(1.0).sub(smoothstep(0.28, 0.40, hp))).toVar();
      const skala = float(mix(0.40, 0.95, pow(hp, 0.8))).toVar();
      skala.mulAssign(float(1.0).sub(slaba.mul(drga).mul(0.16)));
      skala.assign(min(skala.add(en.mul(0.35)), 0.98).mul(dziura.oneMinus()));
      // rozruch: czoło od szczytu w dół, płytki za czołem rosną
      const czolo = float(U.rozruch.mul(1.25)).toVar();
      const wl = float(smoothstep(0.0, 0.16, czolo.sub(I.w))).toVar();
      const przyCzole = float(exp(kw(czolo.sub(I.w).sub(0.06).mul(14.0)).negate()).mul(step(U.rozruch, 0.999))).toVar();
      skala.mulAssign(wl);
      // pęknięcie: płytki rozlatują się od powłoki
      const tp = float(max(U.czas.sub(U.pekT), 0.0)).toVar(), peka = float(step(0.0, U.pekT)).toVar();
      const rozl = float(peka.mul(float(1.0).sub(exp(tp.mul(-2.6)))).mul(I.z.mul(260.0).add(90.0))).toVar();
      const zanik = float(mix(1.0, exp(tp.mul(-3.4)), peka)).toVar();
      const p = vec3(c.add(nl.mul(rozl)).add(attribute('rog', 'vec3').mul(skala.mul(mix(1.0, 0.75, peka))))).toVar();
      const pv = vec4(modelViewMatrix.mul(vec4(p, 1.0))).toVar();
      const nv = vec3(normalize(transformNormalToView(nl))).toVar();
      const ku = float(dot(nv, normalize(pv.xyz.negate()))).toVar();
      const brzeg = float(pow(clamp(float(1.0).sub(abs(ku)), 0.0, 1.0), 1.7)).toVar();
      // tylna ścianka słabsza; `pasmo` 0…1 — ile ze środka powłoki znika (1: sam brzeg, okręt pod spodem czysty)
      const strona = float(mix(U.wsteczne.mul(0.42), 1.0, step(0.0, ku))).toVar();
      const jasnosc = float(brzeg.mul(0.85).add(mix(0.30, 0.0, U.pasmo)).mul(strona).mul(mix(0.66, 1.0, hp)).mul(slaba.mul(drga.mul(0.5).add(0.75)).add(1.0)).mul(U.pole)).toVar();
      jasnosc.assign(jasnosc.add(przyCzole.mul(0.9)).add(st.z.mul(0.55).mul(strona)).mul(zanik).mul(U.gaszenie));
      W.assign(vec4(jasnosc, en.mul(zanik).mul(mix(0.55, 1.0, step(0.0, ku))), st.z, I.x));
      return cameraProjectionMatrix.mul(pv);
    })();
    mat.fragmentNode = Fn(() => {
      const linia = float(smoothstep(0.74, 0.95, W.w)).toVar();
      const hp = float(clamp(U.tarcza, 0.0, 1.0)).toVar();
      const slaba = float(float(1.0).sub(smoothstep(0.24, 0.40, hp))).toVar();
      const b = vec3(mix(v3(BARWY.tarcza), vec3(1.0, 0.24, 0.17), slaba)).toVar();
      b.assign(mix(b, vec3(1.0, 0.62, 0.30), clamp(W.z.mul(0.75), 0.0, 1.0)));
      const wyp = float(linia.mul(1.0).add(0.22)).toVar();
      const kol = vec3(b.mul(W.x.mul(wyp))).toVar();
      const en = float(clamp(W.y, 0.0, 2.4)).toVar();
      kol.addAssign(mix(b, v3(BARWY.tarczaBlysk), clamp(en.mul(0.8), 0.0, 1.0)).mul(en.mul(linia.mul(0.65).add(0.32))));
      const k = vec3(kol.mul(U.jasnosc)).toVar();
      return vec4(k, clamp(max(max(k.x, max(k.y, k.z)), min(W.x, 1.0).mul(U.szklo)), 0.0, 1.0));
    })();
    this.mTarcza = new THREE.Mesh(g, mat);
    this.mTarcza.name = 'hologram: tarcza';
    this.mTarcza.frustumCulled = false; this.mTarcza.renderOrder = 4;
    this.grupa.add(this.mTarcza);
  }

  // ------------------------------------------------------------------------------------------------------ pierścień
  _budujPierscien(K, ob) {
    const U = this.U, n = 440, g = 3600, x0 = K.c[0], y0 = K.c[1], a = K.e[0] * 1.075, b = K.e[1] * 1.26, z = ob.z0 - 60, w = 2 / 2.6;
    // podłużna elipsa (wykładnik 2,6), punkty równo co długość łuku: od rufy lewą burtą do dziobu (s = 0,5) i prawą z powrotem
    const punkt = (f) => { const t = Math.PI - 2 * Math.PI * f, c = Math.cos(t), s = Math.sin(t); return [x0 + a * Math.sign(c) * Math.abs(c) ** w, y0 + b * Math.sign(s) * Math.abs(s) ** w]; };
    const dl = new Float64Array(g + 1);
    for (let i = 1, o = punkt(0); i <= g; i++) { const q = punkt(i / g); dl[i] = dl[i - 1] + Math.sqrt((q[0] - o[0]) ** 2 + (q[1] - o[1]) ** 2); o = q; }
    const tab = new Float64Array((n + 1) * 2), poz = [], wym = [], idx = [];
    for (let i = 0, k = 0; i <= n; i++) {
      const cel = dl[g] * i / n;
      while (k < g - 1 && dl[k + 1] < cel) k++;
      const q = punkt((k + (cel - dl[k]) / Math.max(1e-9, dl[k + 1] - dl[k])) / g);
      tab[i * 2] = q[0]; tab[i * 2 + 1] = q[1];
    }
    for (let i = 0; i <= n; i++) {
      const p = ((i - 1 + n) % n) * 2, q = ((i + 1) % n) * 2, tx = tab[q] - tab[p], ty = tab[q + 1] - tab[p + 1], l = Math.sqrt(tx * tx + ty * ty) || 1;
      for (const os of [-1, 1]) { poz.push(tab[i * 2] - ty / l * os * PASEK, tab[i * 2 + 1] + tx / l * os * PASEK, z); wym.push(i / n, os); }
      if (i < n) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    this._pier = { x0, y0, a, b, z, n, tab };
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(poz), 3));
    geo.setAttribute('wym', new THREE.BufferAttribute(new Float32Array(wym), 2));
    geo.setIndex(idx);
    const v = varying(attribute('wym', 'vec2'), 'v_holoPier');
    const mat = wylacz(new THREE.MeshBasicNodeMaterial());
    mat.name = 'hologram: pierścień';
    mat.transparent = true; mat.depthWrite = false; mat.depthTest = true; mat.side = THREE.DoubleSide; mat.forceSinglePass = true;
    blendAddytywnePremul(mat);
    mat.fragmentNode = Fn(() => {
      // x: −1…1 na połowie bliższej kamery (lewy koniec → prawy), dalej — za okrętem
      const x = float(fract(v.x.sub(U.przod).add(0.5)).sub(0.5).mul(U.znak).mul(4.0)).toVar();
      const burty = float(step(U.tryb, 0.5)).toVar(), jeden = float(step(1.5, U.tryb)).toVar();
      const oba = float(float(1.0).sub(burty).sub(jeden)).toVar(), lewaB = float(step(v.x, 0.5)).toVar();
      // odczyt r: 0 — zaczep łuku, 1 — pełny; `oba`: zaczepy na końcach połowy, łuki rosną ku środkowi (jak na kopule)
      const r = float(burty.mul(mix(v.x.oneMinus().mul(2.0), v.x.mul(2.0), lewaB)).add(oba.mul(abs(x).oneMinus())).add(jeden.mul(x.mul(0.5).add(0.5)))).toVar();
      const kadlub = float(burty.mul(lewaB).add(oba.mul(step(x, 0.0))).add(jeden.mul(step(U.tryb, 2.5)))).toVar();
      const czynna = float(max(burty, step(abs(x), 1.0))).toVar();
      const ile = float(mix(U.tarcza, U.kadlub, kadlub)).toVar(), duch = float(mix(U.tarczaDuch, U.kadlubDuch, kadlub)).toVar();
      const traf = float(mix(U.tarczaTraf, U.kadlubTraf, kadlub)).toVar();
      const b = vec3(mix(v3(BARWY.tarcza), v3(BARWY.kadlub), kadlub)).toVar();
      const os = float(v.y).toVar(), gest = float(mix(130.0, 65.0, oba)).toVar();
      const pas = float(float(1.0).sub(smoothstep(0.34, 0.50, abs(os)))).toVar();        // pas odczytu
      const zar = float(exp(os.mul(os).mul(-3.6))).toVar();
      const wl = float(float(1.0).sub(smoothstep(ile.sub(0.003), ile.add(0.003), r))).toVar();
      const cien = float(float(1.0).sub(smoothstep(duch.sub(0.003), duch.add(0.003), r)).sub(wl).max(0.0)).toVar();
      const koniec = float(exp(kw(r.sub(ile).mul(gest)).negate()).mul(step(0.012, ile)).mul(step(ile, 0.985))).toVar();
      const przerwa = float(smoothstep(0.004, 0.012, r).mul(float(1.0).sub(smoothstep(0.978, 0.988, r)))).toVar();
      const cw = float(abs(r.mul(4.0).sub(r.mul(4.0).add(0.5).floor())).div(4.0).mul(gest).div(130.0)).toVar();
      const kreska = float(float(1.0).sub(smoothstep(0.0022, 0.0036, cw)).mul(smoothstep(0.58, 0.66, os)).mul(float(1.0).sub(smoothstep(0.92, 0.98, os)))).toVar();
      const kol = vec3(b.mul(pas.mul(wl.add(0.17))).add(b.mul(zar.mul(wl).mul(0.30)))).toVar();
      kol.addAssign(vec3(mix(b, vec3(1.0), 0.55)).mul(cien.mul(pas).mul(0.55)));
      kol.addAssign(vec3(1.0).mul(pas.mul(koniec).mul(0.9)));
      kol.addAssign(vec3(1.0).mul(pas.mul(wl).mul(traf).mul(0.75)));
      kol.mulAssign(przerwa);
      kol.addAssign(vec3(0.75, 0.82, 0.88).mul(kreska.mul(0.42)));
      // dalsza połowa: sam cienki ślad podstawy
      const slad = float(float(1.0).sub(smoothstep(0.10, 0.20, abs(os)))).toVar();
      kol.assign(mix(vec3(0.42, 0.56, 0.68).mul(slad.mul(0.26)), kol, czynna));
      const k = vec3(kol.mul(U.jasnosc)).toVar();
      const podklad = float(float(1.0).sub(smoothstep(0.50, 0.92, abs(os))).mul(czynna).mul(0.62)).toVar();
      return vec4(k, clamp(max(max(k.x, max(k.y, k.z)), podklad), 0.0, 1.0));
    })();
    this.mPierscien = new THREE.Mesh(geo, mat);
    this.mPierscien.name = 'hologram: pierścień';
    this.mPierscien.frustumCulled = false; this.mPierscien.renderOrder = 0;
    this.grupa.add(this.mPierscien);
  }

  /** Środek połowy pierścienia bliższej kamerze i zwrot (lewo → prawo w kadrze); `r` — prawo kadru. */
  _przodPierscienia(w, r) {
    const { n, tab, x0, y0 } = this._pier;
    _q1.copy(w.q).invert();
    const p = _d.copy(r).applyQuaternion(_q1), px = p.x, py = p.y, k = _d.copy(w.kier).applyQuaternion(_q1);
    const d = (i) => { const j = ((i % n) + n) % n * 2; return (tab[j] - x0) * px + (tab[j + 1] - y0) * py; };
    let naj = -1e9, m = 0;
    for (let i = 0; i < n; i++) { const v = (tab[i * 2] - x0) * px + (tab[i * 2 + 1] - y0) * py; if (v > naj) { naj = v; m = i; } }
    const a = d(m - 1), b = d(m), c = d(m + 1), q = a - 2 * b + c, s = m + (Math.abs(q) > 1e-9 ? 0.5 * (a - c) / q : 0);
    const bl = (i) => { const j = ((Math.round(i) % n) + n) % n * 2; return (tab[j] - x0) * k.x + (tab[j + 1] - y0) * k.y; };
    w.znak = bl(s - n / 4) >= bl(s + n / 4) ? 1 : -1;
    w.przod = (((s - w.znak * n / 4) / n) % 1 + 1) % 1;
  }

  /** Punkt bliższej połowy pierścienia na kanwie [px CSS]: f = −1 lewy koniec … 1 prawy; zewnętrzny brzeg paska. */
  lukNaEkranie(w, f, out) {
    const { n, tab, x0, y0, z } = this._pier, s = ((w.przod + f * w.znak * 0.25) % 1 + 1) % 1 * n, i = Math.floor(s) % n, t = s - Math.floor(s);
    const x = tab[i * 2] + (tab[i * 2 + 2] - tab[i * 2]) * t, y = tab[i * 2 + 1] + (tab[i * 2 + 3] - tab[i * 2 + 1]) * t;
    const dx = x - x0, dy = y - y0, l = Math.sqrt(dx * dx + dy * dy) || 1;
    return this.naEkran(w, x + dx / l * PASEK, y + dy / l * PASEK, z, out);
  }

  /** Najniższy punkt pierścienia na kanwie [px CSS] — pod nim stoją liczby. */
  dolPierscienia(w) {
    let y = -1e9;
    for (let i = 0; i < 48; i++) y = Math.max(y, this.lukNaEkranie(w, i / 12 - 2, _e).y);
    return y;
  }

  // ------------------------------------------------------------------------------------------------------ złożenie na kanwie
  _budujKwad() {
    this.kwadScena = new THREE.Scene();
    this.kwadKamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.widoki = [];
  }

  /**
   * Widok hologramu (jeden cel i jeden kwad). o: { nazwa, fov, margines, okret, tarcza, pierscien, duch, wsteczne, pasmo,
   * tryb (`PIERSCIEN`), linie, kadrPola (kadr jak z powłoką, choć jej nie ma — dwa widoki tej samej wielkości) }. Położenie i rozmiar daje `ustawProstokat` (px CSS kanwy).
   */
  dodajWidok(o) {
    const rt = new THREE.RenderTarget(16, 16, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples: 4, depthBuffer: true,
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.name = `hologram: ${o.nazwa}`;
    const u = { prost: uniform(new THREE.Vector4(0, 0, 1, 1)), px: uniform(new THREE.Vector2(1 / 16, 1 / 16)), moc: uniform(1), tlo: uniform(1), zar: uniform(1) };
    const mat = wylacz(new THREE.MeshBasicNodeMaterial());
    mat.name = `hologram: złożenie (${o.nazwa})`;
    mat.transparent = true; mat.depthTest = false; mat.depthWrite = false;
    mat.blending = THREE.CustomBlending; mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.premultipliedAlpha = false;
    const T = texture(rt.texture, vec2(0.0));
    const uv = varyingProperty('vec2', 'v_holoUv');
    mat.vertexNode = Fn(() => {
      const q = vec2(positionGeometry.xy).toVar();
      uv.assign(vec2(q.x.mul(0.5).add(0.5), float(0.5).sub(q.y.mul(0.5))));
      return vec4(u.prost.xy.add(q.mul(u.prost.zw)), 0.0, 1.0);
    })();
    const probka = (d, lod) => T.sample(uv.add(d.mul(u.px))).level(lod);
    mat.fragmentNode = Fn(() => {
      const c = vec4(T.sample(uv).level(float(1.0))).toVar();
      // żar: trzy poziomy mipmap, po cztery próbki na poziom (bez kratki dwuliniowej)
      const g = vec3(0.0).toVar(), cien = float(0.0).toVar();
      for (const [lod, r, w] of [[2.2, 3.0, 0.16], [3.4, 7.0, 0.11], [4.6, 16.0, 0.08]]) {
        for (const [x, y] of [[1, 0.4], [-0.4, 1], [-1, -0.4], [0.4, -1]]) {
          const s = vec4(probka(vec2(x * r, y * r), float(lod))).toVar();
          g.addAssign(s.xyz.mul(w * 0.25));
          if (r > 5) cien.addAssign(s.w.mul(0.125));
        }
      }
      // brzeg kwadu gaśnie, żeby żar i cień nie kończyły się linią
      const e = vec2(min(uv, uv.oneMinus())).toVar();
      const brzeg = float(smoothstep(0.0, 0.06, e.x).mul(smoothstep(0.0, 0.06, e.y))).toVar();
      const a = float(max(c.w, smoothstep(0.02, 0.55, cien).mul(0.62).mul(u.tlo))).toVar();
      return vec4(c.xyz.add(g.mul(u.zar)), clamp(a, 0.0, 1.0)).mul(brzeg.mul(u.moc));
    })();
    const kwad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    kwad.name = mat.name; kwad.frustumCulled = false; kwad.visible = false;
    this.kwadScena.add(kwad);
    const w = { rt, u, kwad, kamera: new THREE.PerspectiveCamera(o.fov || 16, 1, 10, 60000), px: { x: 0, y: 0, w: 16, h: 16 }, o: { ...o }, jasnosc: 1, moc: 1, wl: false,
      kier: new THREE.Vector3(0, 0, 0), gora: new THREE.Vector3(0, 0, 1), q: new THREE.Quaternion(), stala: 0, przod: 0.75, znak: -1, aspekt: 0 };
    this.widoki.push(w);
    return w;
  }

  /** Miejsce widoku na kanwie [px CSS] (kanwa Core3D ma rozmiar okna; cel dwa razy gęstszy). */
  ustawProstokat(w, x, y, sz, wy, W, H) {
    w.px.x = x; w.px.y = y; w.px.w = sz; w.px.h = wy;
    const s = Math.max(1, this.renderer.getPixelRatio()), a = Math.max(16, Math.round(sz * s * 2)), b = Math.max(16, Math.round(wy * s * 2));
    resizeRenderTarget(w.rt, a, b, this.renderer);
    w.u.px.value.set(1 / a, 1 / b);
    w.u.prost.value.set((x + sz / 2) / W * 2 - 1, 1 - (y + wy / 2) / H * 2, sz / W, wy / H);
    if (w.kamera.aspect !== sz / wy) w.kamera.aspect = sz / wy;
  }

  /** Promień z oka widoku przez piksel kanwy [px CSS]: początek i kierunek w ramie okrętu (obrót hologramu musi być zerowy). */
  promien(w, x, y, o, d) {
    const p = w.kamera.position;
    _p.set((x - w.px.x) / w.px.w * 2 - 1, 1 - (y - w.px.y) / w.px.h * 2, 0.5).unproject(w.kamera).sub(p).normalize();
    o[0] = p.x; o[1] = p.y; o[2] = p.z; d[0] = _p.x; d[1] = _p.y; d[2] = _p.z;
  }

  /** Punkty do kadrowania widoku: obrys okrętu albo powłoka tarczy (i pierścień). */
  _punkty(w) {
    if (this._kadr) return this._kadr;
    const pole = w.o.tarcza || w.o.kadrPola, klucz = `${pole ? 1 : 0}${w.o.pierscien ? 1 : 0}`, pam = this._pam || (this._pam = {});
    if (pam[klucz]) return pam[klucz];
    const L = [], ob = this.d.obrys;
    if (pole) for (let i = 0; i < this.nPlytek; i += 2) L.push(this._srPlytek[i * 3], this._srPlytek[i * 3 + 1], this._srPlytek[i * 3 + 2]);
    else for (const x of [ob.x0, ob.x1]) for (const y of [ob.y0, ob.y1]) for (const z of [ob.z0, ob.z1]) L.push(x, y * (x === ob.x1 ? 0.45 : 1), z);
    if (w.o.pierscien) { const { n, tab, x0, y0, z } = this._pier; for (let i = 0; i < n; i += 14) { const x = tab[i * 2] - x0, y = tab[i * 2 + 1] - y0, l = 1 + PASEK / Math.sqrt(x * x + y * y); L.push(x0 + x * l, y0 + y * l, z); } }
    return (pam[klucz] = new Float64Array(L));
  }

  /**
   * Kamera widoku: kierunek od okrętu DO kamery i góra kadru (rama hologramu), obrót okrętu `q` (rama → hologram).
   * `stala` > 0 — stała skala (promień w j. na pół szerokości), środek w środku powłoki: okręt obraca się bez zmian wielkości.
   */
  ustawKamere(w, kier, gora, q = null, stala = 0) {
    _d.copy(kier).normalize();
    if (!q) q = _q0;
    if (w.aspekt === w.kamera.aspect && w.stala === stala && w.kier.equals(_d) && w.gora.equals(gora) && w.q.equals(q)) return;
    w.kier.copy(_d); w.gora.copy(gora); w.q.copy(q); w.stala = stala; w.aspekt = w.kamera.aspect;
    const k = w.kamera, f = _a.copy(w.kier).negate(), r = _b.crossVectors(f, w.gora).normalize(), u = _c.crossVectors(r, f);
    const tg = Math.tan(k.fov * Math.PI / 360), tx = tg * k.aspect, P = this._punkty(w), m = 1 - (w.o.margines ?? 0.12);
    _t.copy(this.U.srodek.value).applyQuaternion(w.q);
    let D = 6000;
    if (stala > 0) D = stala / (tx * m);
    else for (let it = 0; it < 7; it++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (let i = 0; i < P.length; i += 3) {
        _p.set(P[i], P[i + 1], P[i + 2]).applyQuaternion(w.q).sub(_t);
        const g = D + _p.dot(f), x = _p.dot(r) / (g * tx), y = _p.dot(u) / (g * tg);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      _t.addScaledVector(r, (x0 + x1) / 2 * D * tx).addScaledVector(u, (y0 + y1) / 2 * D * tg);
      D *= Math.max(x1 - x0, y1 - y0) / (2 * m);
    }
    k.up.copy(w.gora); k.position.copy(_t).addScaledVector(w.kier, D); k.lookAt(_t);
    const gl = Math.max(2600, (this.d.promien || 0) * 1.3);   // superkapitał z boku jest dłuższy niż dawne 2600 j.
    k.near = Math.max(10, D - gl); k.far = D + gl;
    k.updateProjectionMatrix(); k.updateMatrixWorld(true);
    if (this._pier) this._przodPierscienia(w, r);
  }

  /** Punkt ramy okrętu → px CSS kanwy w widoku `w` (odczyty przy modelu). */
  naEkran(w, x, y, z, out = { x: 0, y: 0 }) {
    _p.set(x, y, z).applyQuaternion(w.q).project(w.kamera);
    out.x = w.px.x + (_p.x * 0.5 + 0.5) * w.px.w; out.y = w.px.y + (0.5 - _p.y * 0.5) * w.px.h;
    return out;
  }

  // ------------------------------------------------------------------------------------------------------ stan
  /**
   * Okręt do pokazania (po starcie, po resecie, po przerwie w pokazywaniu): stan od zera, a to, co już jest zniszczone, znika
   * od razu — bez odlotów.
   */
  przywiaz(ok) {
    this.okret = ok; this._odRazu = true;
    this.strefy.wczytaj(null);
    for (let o = 0; o < this.nPlyt; o++) { this.stanPlyt[o * 4] = 0; this.stanPlyt[o * 4 + 1] = -1; this.stanPlyt[o * 4 + 2] = -1e3; }
    this.stanBelek.fill(0);
    for (let i = 0; i < this.stanWn.length; i += 4) { this.stanWn[i] = 1; this.stanWn[i + 2] = i ? 1 : 0; }
    for (let i = 0; i < this.nPlytek; i++) { this.stanPlytek[i * 4] = 0; this.stanPlytek[i * 4 + 1] = -1e3; this.stanPlytek[i * 4 + 2] = 0; }
    for (const t of this.U.traf.array) t.w = -1e3;
    this._werDziur = -1; this._stanT = -1; this.U.pekT.value = -1;
    this._tStanu = -1e9; this._cisza = 0;
    this.atrPlyt.needsUpdate = this.atrBelek.needsUpdate = this.atrWn.needsUpdate = true;
    if (this.nPlytek) this.atrPlytek.needsUpdate = true;
  }

  /**
   * Płyta w ciele głównym (na odciętej części jej na okręcie nie ma) — jak `obiektWKadlubie` rdzenia, z lustra: węzeł
   * odciętej części ma znacznik `czescWezla`, węzeł zniszczony — pozycję NaN.
   */
  _wKadlubie(ok, o) {
    if (ok.stan.stan[o] !== 0) return false;
    if (!this._podzielony) return true;
    const M = ok.d.M, C = ok.czescWezla, X = ok.X;
    let gl = 0, wsz = 0;
    for (let j = 0, nr = M.nRozne[o]; j < nr; j++) { const k = M.rozne[o * MAX_MOC + j]; if (!(X[k * 3] === X[k * 3])) continue; wsz++; if (!C[k]) gl++; }
    return wsz > 0 && gl * 2 >= wsz;
  }

  /** Trafienie pola w punkcie ramy M: energia 0…~1,5, promień błysku [j.]. */
  trafieniePola(x, y, z, energia, promien) {
    const i = this._trafNr++ % TRAFIEN;
    this.U.traf.array[i].set(x, y, z, this.czas);
    this.U.trafE.array[i].set(energia, promien, 0, 0);
  }
  /** Trafienie kadłuba w punkcie ramy M: płyty w promieniu `r` [j.] rozbłyskują. */
  trafienieKadluba(x, y, z, r = 70) {
    const S = this.d.M.srodek;
    for (let k = 0; k < this.nPlyt; k++) {
      const dx = S[k * 3] - x, dy = S[k * 3 + 1] - y, dz = S[k * 3 + 2] - z;
      if (dx * dx + dy * dy + dz * dz < r * r) this.stanPlyt[k * 4 + 2] = this.czas;
    }
    this.atrPlyt.needsUpdate = true;
  }

  /**
   * Stan okrętu → bufory (raz na rysunek; płyty i belki ~12 razy na sekundę). czas — zegar strony [s], z — { kadlub, tarcza (0…1,
   * wygładzone jak odczyty kokpitu), kadlubDuch, tarczaDuch, kadlubTraf, tarczaTraf (błyski 0…1) }.
   */
  klatka(czas, z) {
    this.czas = czas;
    const U = this.U, ok = this.okret;
    U.czas.value = czas;
    U.kadlub.value = z.kadlub; U.kadlubDuch.value = z.kadlubDuch; U.tarcza.value = z.tarcza; U.tarczaDuch.value = z.tarczaDuch;
    U.kadlubTraf.value = z.kadlubTraf; U.tarczaTraf.value = z.tarczaTraf;
    const al = Math.max(0, Math.min(1, (0.42 - z.kadlub) / 0.18));
    U.alarm.value = al * al * (3 - 2 * al);                  // 0 powyżej 42% kadłuba, 1 poniżej 24%
    if (!ok) return;
    U.zyje.value = ok.zniszczony ? 0 : 1;
    if (this.nPlytek) this._stanTarczy(ok, czas);
    if (czas - this._tStanu >= 0.08) { const dtS = Math.min(0.25, czas - this._tStanu); this._tStanu = czas; this._stanKadluba(ok, czas, dtS); }
  }

  _stanKadluba(ok, czas, dt) {
    const S = this.strefy, P = this.stanPlyt, u = ok.uszkodzenia, C = ok.czescWezla, odRazu = this._odRazu;
    const k = odRazu ? 1 : 1 - Math.exp(-dt * 7), kiedy = odRazu ? Math.max(0, czas - ODLOT) : czas;
    this._odRazu = false;
    S.wczytaj(u);
    this._podzielony = false;
    for (let w = 0; w < C.length; w++) if (C[w]) { this._podzielony = true; break; }
    let zm = false;
    for (let o = 0; o < this.nPlyt; o++) {
      const i = o * 4, tu = this._wKadlubie(ok, o);
      if (!tu) { if (P[i + 1] < 0) { P[i + 1] = kiedy; zm = true; } continue; }
      if (P[i + 1] >= 0) { P[i + 1] = -1; zm = true; }        // płyta wróciła (naprawa)
      // miejsce płyty: zużycie strefy, a w niej — ubytek HP samej płyty (świeża rana jaśniejsza od okolicy)
      const cel = Math.min(1, Math.max(S.wPlycie(o), u ? u[STREF + o] / 255 * 0.8 : 0));
      const n = P[i] + (cel - P[i]) * k;
      if (Math.abs(n - P[i]) > 0.0015) { P[i] = n; zm = true; }
    }
    if (zm) { this.atrPlyt.needsUpdate = true; this.stat.wysylki++; }
    // szkielet: widoczny tam, gdzie poszycie jest naruszone; zerwanych belek nie ma
    const B = this.stanBelek, Z = S.zuzycie, zerw = ok.zerw; let zb = false;
    for (let e = 0; e < zerw.length; e++) {
      const v = zerw[e] ? 0 : Math.min(1, Z[S.strefaBelki[e]] * 2.2);
      if (Math.abs(v - B[e * 2]) > 0.01) { B[e * 2] = B[e * 2 + 1] = v; zb = true; }
    }
    if (zb) this.atrBelek.needsUpdate = true;
    // rdzeń (widoczny dopiero, gdy coś mu grozi) i silniki
    const wn = ok.wnStan, W = this.stanWn, sil = this.wn.silniki;
    if (wn) {
      // wrak z całym rdzeniem (śmierć od kadłuba): nic mu już nie grozi, znaku nie ma
      const r = wn.rdzenZniszczony ? 0 : Math.max(0.01, wn.rdzen);
      const zagr = wn.rdzenZniszczony ? 1 : ok.zniszczony ? 0 : Math.max(1 - r, (0.55 - (wn.kadlub ?? 1)) * 1.5);
      // reaktor celu widać tylko przez rozbite poszycie, każdą komorę osobno
      const bity = this.celu ? (u ? u[STREF + this.nPlyt] : 0) : 0;
      W[0] = r; W[2] = this.celu ? bity & 1 : Math.max(0, Math.min(1, zagr * 2.2));
      // na wraku silnik, który przetrwał, gaśnie jak wszystkie światła okrętu; stracony zostaje oznaczony
      for (let i = 0; i < sil.n; i++) { const jest = this._wKadlubie(ok, sil.o[i]), k = (i + 1) * 4; W[k] = jest ? 1 : 0; W[k + 2] = jest && ok.zniszczony ? 0 : 1; }
      if (this.wn.druga) { const k = (sil.n + 1) * 4; W[k] = W[0]; W[k + 2] = this.celu ? (bity >> 1) & 1 : W[2]; }
      this.atrWn.needsUpdate = true;
    }
  }

  _stanTarczy(ok, czas) {
    const T = ok.tarcza, U = this.U;
    if (!T) { U.gaszenie.value = 0; return; }
    // 0 wył., 1 rozruch, 2 aktywna, 3 pękanie, 4 gaszenie (`STAN_TARCZY`)
    if (T.stan !== this._stanT) {
      if (T.stan === 3) U.pekT.value = czas;
      if (T.stan === 1) U.pekT.value = -1;
      this._stanT = T.stan;
    }
    U.rozruch.value = T.stan === 1 ? T.postep : 1;
    const peka = U.pekT.value >= 0 && czas - U.pekT.value < 1.6;
    U.gaszenie.value = T.stan === 4 ? T.postep : T.stan === 0 && !peka ? 0 : 1;
    if (T.wersjaDziur !== this._werDziur) {
      this._werDziur = T.wersjaDziur;
      const D = T.dziury, P = this.stanPlytek, S = this._srPlytek, n = this.nPlytek, L = this._zDziura;
      let ile = 0;
      for (let i = 0; i < n; i++) {
        const b = this.binPlytki[i], v = (D[b >>> 5] >>> (b & 31)) & 1;
        if (v !== P[i * 4]) { P[i * 4] = v; P[i * 4 + 1] = czas; }
        if (v) L[ile++] = i;
      }
      // brzeg dziury: sąsiadki świecą
      for (let i = 0; i < n; i++) {
        let m = 0;
        if (!P[i * 4]) for (let k = 0; k < ile; k++) { const j = L[k], dx = S[i * 3] - S[j * 3], dy = S[i * 3 + 1] - S[j * 3 + 1], dz = S[i * 3 + 2] - S[j * 3 + 2]; if (dx * dx + dy * dy + dz * dz < 105 * 105) { m = 1; break; } }
        P[i * 4 + 2] = m;
      }
      this.atrPlytek.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------------------------------------------------ rysowanie
  _przygotuj(w) {
    const U = this.U, o = w.o;
    this.grupa.quaternion.copy(w.q);
    this.mOkret.visible = this.mKrawedzie.visible = !!o.okret;
    this.mSzkielet.visible = this.mWnetrze.visible = !!o.okret && !o.duch;
    if (this.nPlytek) { this.mTarcza.visible = !!o.tarcza; this.mPierscien.visible = !!o.pierscien; }
    U.duch.value = o.duch ? 1 : 0; U.wsteczne.value = o.wsteczne ?? 1; U.pasmo.value = o.pasmo ?? 0; U.tryb.value = o.tryb ?? 0;
    U.jasnosc.value = w.jasnosc; U.przod.value = w.przod; U.znak.value = w.znak;
    // mały widok: krawędzie bryły i szkielet gęstnieją (przygaszone — dziura ma być ciemna), a linie pola cienieją (więcej światła)
    const maly = Math.max(0, 1 - w.px.w / 720);
    U.linie.value = (o.linie ?? 1) * (1 - 0.72 * maly); U.szkielet.value = 1 - 1.25 * maly; U.pole.value = (o.pole ?? 1) * (1 + 0.8 * maly);
  }

  /**
   * Widoki włączone (`w.wl`) → cele → kwady na kanwie. Wołać PO `Core3D.render()`; zgłoszenia do GPU wysyła wołający.
   * `cele` = false — same kwady z obrazem z poprzedniego rysunku celów (hologram nie musi się zmieniać 240 razy na sekundę).
   */
  rysuj(cele = true) {
    if (!this.gotowy) { this.stat.rysunki = 0; return; }
    const r = this.renderer, cel = r.getRenderTarget(), ac = r.autoClear, al = r.getClearAlpha();
    r.getClearColor(_kol);
    let ile = 0;
    r.setClearColor(0x000000, 0);
    r.autoClear = true;
    for (const w of this.widoki) {
      w.kwad.visible = w.wl && w.moc > 0.004;
      if (!w.kwad.visible) continue;
      w.u.moc.value = w.moc;
      ile++;
      if (!cele) continue;
      this._przygotuj(w);
      r.setRenderTarget(w.rt);
      r.render(this.scena, w.kamera);
    }
    r.setRenderTarget(null);
    r.autoClear = false;
    if (ile) r.render(this.kwadScena, this.kwadKamera);
    r.setRenderTarget(cel); r.autoClear = ac; r.setClearColor(_kol, al);
    this.stat.rysunki = ile;
  }

  zwolnij() {
    this.okret = null;
    const oddaj = o => { o.geometry?.dispose(); o.material?.dispose(); };
    for (const G of this._modele.values()) for (const g of [G.okret, G.linie, G.szkielet, G.wnetrze]) g.dispose();
    this.scena.traverse(oddaj);
    this.kwadScena.traverse(oddaj);
    for (const w of this.widoki) w.rt.dispose();
  }

  /**
   * Pipeline'y wszystkich części w obu celach — przed odsłonięciem strony (zasada żelazna 5), po PIERWSZYM renderze strony
   * (pułapka 45). Do końca kompilacji `rysuj` nic nie rysuje.
   */
  async rozgrzej() {
    const r = this.renderer, w = this.widoki[0], wid = [], U = this.U, pam = [], cel = r.getRenderTarget();
    // uniformy na czas kompilacji od zera: zero przy pierwszym rysunku nie nadpisuje wartości z kompilacji (pułapka 46)
    for (const k of Object.keys(U)) if (typeof U[k].value === 'number') { pam.push([U[k], U[k].value]); U[k].value = 0; }
    this.grupa.traverse((o) => { wid.push([o, o.visible]); o.visible = true; });
    r.setRenderTarget(w.rt);
    const p = compileAsyncNaCelu(r, this.scena, w.kamera);
    r.setRenderTarget(null);
    for (const q of this.widoki) q.kwad.visible = true;
    const k = compileAsyncNaCelu(r, this.kwadScena, this.kwadKamera);
    r.setRenderTarget(cel);
    await Promise.all([p, k]);
    for (const [o, v] of wid) o.visible = v;
    for (const [o, v] of pam) o.value = v;
    for (const q of this.widoki) q.kwad.visible = false;
    this.gotowy = true;
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _kol = new THREE.Color();
const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _e = { x: 0, y: 0 };
