// LUDZIE NA POKŁADACH (TSL): 1905 pasażerów jachtu w trzech rysunkach. Stan i lot: `src/gra/ludzie/pokladnicy.js`.
//
// Postacie (Microsoft Rocketbox, MIT) przychodzą z Blendera jako gotowe wierzchołki w pozach i klatkach chodu, więc gra nie
// liczy żadnego szkieletu. Wszystkie siatki leżą w jednym buforze karty, a wierzchołek sam wybiera sobie postać, klatkę
// i trójkąt po numerze narożnika: rysunek jest jeden na poziom szczegółów, bez względu na to, ilu jest ludzi i jakich.
//  - poziom 0: pełna postać (z bliska), 1: uproszczona, 2: figurka z kilkudziesięciu trójkątów (kilka pikseli na ekranie);
//  - człowiek jedzie z częścią okrętu, na której stoi (poza płyt z tej samej puli co kadłub), więc drży i kołysze się z nią;
//  - spacer tam i z powrotem po zmierzonej wolnej drodze, kołysanie i osunięcie się liczy wierzchołek z czasu gry;
//  - porwani przez dekompresję mają miejsce i obrót z procesora (`lecacy`), z czasem pokrywa ich szron.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, attribute, cos, cross, dot, float, floor, fract, int, max, min, mix, normalLocal, normalize, positionGeometry, sin, smoothstep, step, storage,
  uint, uniform, unpackSnorm2x16, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { wartoscObiektu } from '../okretySzkielet/partia.js';
import { zUgieciem } from '../okretySzkielet/drganiaTSL.js';
import { zastosujSwiatloKadluba, klonZHakami } from '../okretySzkielet/swiatloKadluba.js';
import { widokWAtmosferze } from '../okretySzkielet/atmosfera.js';
import { POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { LECACY, MAKS_LOTOW, OSOBA } from '../../gra/ludzie/pokladnicy.js';
import { zbierzZakres, zbierzZakresy } from '../zakresyWysylki.js';

const BARW = 16;                    // pierwsze wektory puli osób to paleta
const CHOD = 1.25, CYKL = 1.45;     // [j/s], [j.] na pełny cykl kroków
/** Najwięcej osób naraz na poziomach szczegółów. */
export const POJEMNOSC_LUDZI = Object.freeze([140, 700, 2048]);
/** Ile okrętów z pasażerami naraz i ilu ludzi na okręcie. */
const MIEJSC = 3, NA_OKRECIE = 2048;

/** `postacie.bin` → { glowa, dane: Uint32Array [spis | trójkąty | wierzchołki], poziomy: [{ od, narożników }] }. */
export function czytajPostacie(ab) {
  const v = new DataView(ab);
  if (v.getUint32(0, true) !== 0x3144554c) throw new Error('postacie: to nie jest plik LUD1');
  const n = v.getUint32(4, true), glowa = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 8, n)));
  const M = glowa.modele, nI = glowa.idx[1], nW = glowa.wierz[1], sp = M.length * 4;
  const dane = new Uint32Array(sp + nI + nW * 2);
  M.forEach((m, i) => dane.set([sp + m.idx[0], m.idx[1], sp + nI + m.wierz[0] * 2, m.wierz[1]], i * 4));
  dane.set(new Uint32Array(ab, 8 + n, nI), sp);
  dane.set(new Uint32Array(ab, 8 + n + nI * 4, nW * 2), sp + nI);
  const p = glowa.postaci, naj = (a, b) => Math.max(...M.slice(a, b).map((m) => m.idx[1]));
  return { glowa, dane, poziomy: [{ od: 0, naroznikow: naj(0, p) }, { od: p, naroznikow: naj(p, 2 * p) }, { od: 2 * p, naroznikow: naj(2 * p) }] };
}

export class Ludzie3D {
  /** postacie — wynik `czytajPostacie`, zasoby — `ZasobyPlyt` (pule płyt okrętów). */
  constructor(postacie, zasoby) {
    const ile = MIEJSC * NA_OKRECIE, lotow = MIEJSC * MAKS_LOTOW;
    this.z = zasoby;
    // geometrie miejsca zostają na zawsze: dispose jednej zwolniłoby narożniki wspólne dla wszystkich
    this.miejsca = Array.from({ length: MIEJSC }, () => ({ zajete: false, geometrie: null }));
    const bufor = (T, n, naWpis, typ, nazwa) => {
      const a = new THREE.StorageBufferAttribute(T, naWpis);
      a.name = `ludzie/${nazwa}`;
      return [a, storage(a, typ, n).toReadOnly().setName(nazwa)];
    };
    [this.atrPostaci, this.postacie] = bufor(postacie.dane, postacie.dane.length, 1, 'uint', 'postacieLudzi');
    [this.atrOsob, this.osoby] = bufor(new Float32Array((BARW + ile * OSOBA / 4) * 4), BARW + ile * OSOBA / 4, 4, 'vec4', 'osobyLudzi');
    [this.atrLotu, this.lecacy] = bufor(new Float32Array(lotow * LECACY), lotow * LECACY / 4, 4, 'vec4', 'lecacyLudzi');
    // narożniki poziomów: [numer, pierwsza postać poziomu, czy figurka]
    this.narozniki = postacie.poziomy.map((p, l) => {
      const a = new Float32Array(p.naroznikow * 3);
      for (let k = 0; k < p.naroznikow; k++) { a[k * 3] = k; a[k * 3 + 1] = p.od; a[k * 3 + 2] = l === 2 ? 1 : 0; }
      return new THREE.BufferAttribute(a, 3);
    });
    const z = (k, init) => uniform(init).onObjectUpdate(wartoscObiektu(k, init));
    this.u = { bazaOsob: z('bazaOsob', 0), bazaLotow: z('bazaLotow', 0), czas: z('czasLudzi', 0), wnetrze: z('swiatloWnetrza', 0) };
    this.material = this._material(postacie.glowa.zasieg);
  }

  _material(zasieg) {
    const m = new THREE.MeshStandardNodeMaterial();
    // AGENT: bez mapy otoczenia, celowo. W zwykłym wyglądzie kadłuba zmienia ludzi średnio o 0,6–2 / 255, na oko nic (2026-12-22), w dawnym
    // o 8–16 (podłogi robią się od nich jaśniejsze). Gdyby dawny został: mapa na materiale bazowym i obrót wspólny z płytami okrętu.
    m.name = 'ludzie'; m.map = null; m.alphaMap = null; m.roughnessNode = float(0.82); m.metalnessNode = float(0.0);
    const barwa = varyingProperty('vec3', 'vCzlowiekBarwa');
    m.positionNode = this._pozycja(barwa, zasieg);
    m.colorNode = vec4(barwa, 1.0);
    m.emissiveNode = barwa.mul(vec3(1.0, 0.86, 0.68)).mul(this.u.wnetrze);     // światło lamp pokładu, których płyty nie rzucają
    m.uniforms = {};
    return widokWAtmosferze(zastosujSwiatloKadluba(m, { tag: 'ludzie' }));
  }

  _pozycja(barwa, zasieg) {
    const D = this.postacie, O = this.osoby, F = this.lecacy, P = this.z.wezelPoz, U = this.u, Z = this.z;
    const obr = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2.0));
    return Fn(() => {
      const g = vec3(positionGeometry).toVar(), io = vec2(attribute('iOsoba', 'vec2')).toVar();
      const b = int(io.x.add(0.5)).add(int(U.bazaOsob)).mul(OSOBA / 4).add(BARW).toVar();
      const a2 = vec4(O.element(b.add(2))).toVar(), a4 = vec4(O.element(b.add(4))).toVar();
      const poz = vec3(0).toVar(), nor = vec3(0, 0, 1).toVar(), kol = vec3(0).toVar();
      // postać: figurka wybiera się po pozie, prawdziwa po osobie
      const kto = int(mix(a2.x, a4.z, g.z).add(g.y).add(0.5)).mul(4).toVar(), k = int(g.x.add(0.5)).toVar();
      If(k.lessThan(int(D.element(kto.add(1)))), () => {
        const a0 = vec4(O.element(b)).toVar(), a1 = vec4(O.element(b.add(1))).toVar(), a3 = vec4(O.element(b.add(3))).toVar();
        const e = uint(D.element(int(D.element(kto)).add(k))).toVar();
        const wOd = int(D.element(kto.add(2))).toVar(), nV = int(D.element(kto.add(3))).toVar();
        const nr = int(e.bitAnd(uint(4095))).toVar(), slot = e.shiftRight(uint(12)).toVar();
        const lot = float(step(0.5, io.y)).toVar(), padl = float(step(1e-4, a4.x)).toVar(), z = float(a3.z).toVar();
        const t = float(mix(U.czas, min(U.czas, a4.x), padl)).toVar();
        // — spacer: tam i z powrotem po wolnej drodze, na końcach obrót w miejscu
        const droga = float(a3.x.add(a3.y)).toVar();
        const idzie = float(step(0.5, a4.z).mul(step(a4.z, 1.5)).mul(step(0.5, droga)).mul(lot.oneMinus())).toVar();
        const v = float(z.mul(0.35).add(0.85).mul(CHOD)).toVar(), marsz = float(droga.div(v)).toVar(), T = float(marsz.add(1.3)).toVar();
        const f = float(fract(t.div(T.mul(2.0)).add(z.mul(7.0))).mul(T).mul(2.0)).toVar(), wraca = float(step(T, f)).toVar();
        const s = float(f.sub(wraca.mul(T))).toVar(), przeszedl = float(min(s.mul(v), droga)).toVar();
        const x = float(mix(przeszedl, droga.sub(przeszedl), wraca).sub(a3.x).mul(idzie)).toVar();
        const kurs = float(wraca.add(smoothstep(0.15, 0.95, s.sub(marsz))).mul(Math.PI).mul(idzie)).toVar();
        // — klatka: krok chodu z przebytej drogi, w próżni powolne ruchy tam i z powrotem
        const ile = float(a2.z).toVar();
        const fala = float(abs(fract(U.czas.mul(z.mul(0.12).add(0.13)).add(z)).mul(2.0).sub(1.0)).mul(ile.sub(1.001))).toVar();
        const kl = float(mix(fract(przeszedl.div(CYKL)).mul(ile).mul(idzie), fala, lot)).toVar();
        const k0 = float(floor(kl)).toVar(), k1 = float(mix(k0.add(1.0).mod(max(ile, 1.0)), min(k0.add(1.0), ile.sub(1.0)), lot)).toVar(), uK = float(kl.sub(k0)).toVar();
        const baza = float(a2.y.mul(g.z.oneMinus())).toVar(), bezKl = float(g.z.oneMinus()).toVar();
        const wierz = (kk) => wOd.add(int(baza.add(kk.mul(bezKl)).add(0.5)).mul(nV).add(nr).mul(2));
        const i0 = int(wierz(k0)).toVar(), i1 = int(wierz(k1)).toVar();
        const h0 = uint(D.element(i0.add(1))).toVar(), h1 = uint(D.element(i1.add(1))).toVar();
        const p = vec3(mix(vec3(unpackSnorm2x16(D.element(i0)), unpackSnorm2x16(h0).x), vec3(unpackSnorm2x16(D.element(i1)), unpackSnorm2x16(h1).x), uK).mul(zasieg)).toVar();
        const bajt = (w, o) => float(int(w.shiftRight(uint(o)).bitAnd(uint(255)).bitXor(uint(128))).sub(128)).div(127.0);
        const osm = vec2(bajt(h0, 16), bajt(h0, 24)).toVar(), nz = float(abs(osm.x).add(abs(osm.y)).oneMinus()).toVar(), zgiety = float(max(nz.negate(), 0.0)).toVar();
        const znak = (q) => step(0.0, q).mul(2.0).sub(1.0);
        const n = vec3(normalize(vec3(osm.x.sub(znak(osm.x).mul(zgiety)), osm.y.sub(znak(osm.y).mul(zgiety)), nz))).toVar();
        // — stojący i siedzący lekko się kołyszą i rozglądają
        const zywy = float(lot.oneMinus().mul(idzie.oneMinus()).mul(padl.oneMinus()).mul(step(a4.z, 2.5))).toVar();
        const kat = float(kurs.add(sin(t.mul(z.mul(0.21).add(0.17)).add(z.mul(61.0))).mul(0.22).mul(zywy))).toVar(), c = float(cos(kat)).toVar(), sk = float(sin(kat)).toVar();
        p.x.addAssign(p.z.mul(sin(t.mul(z.mul(0.5).add(0.8)).add(z.mul(23.0))).mul(0.014)).mul(zywy));
        const wokol = (w) => vec3(w.x.mul(c).sub(w.y.mul(sk)), w.x.mul(sk).add(w.y.mul(c)), w.z);
        const q = vec3(wokol(p).mul(a2.w)).toVar(), nq = vec3(wokol(n)).toVar();
        // — osunięcie się: przewrót wokół stóp, siedzący tylko się pochylają
        const th = float(smoothstep(0.0, 0.75, U.czas.sub(a4.x)).mul(mix(1.42, 0.5, step(1.5, a4.z))).mul(step(a4.z, 2.5)).mul(padl)).toVar();
        const os = vec3(cos(a4.y), sin(a4.y), 0.0).toVar(), ct = float(cos(th)).toVar(), st = float(sin(th)).toVar();
        const przewroc = (w) => w.mul(ct).add(cross(os, w).mul(st)).add(os.mul(dot(os, w)).mul(ct.oneMinus()));
        q.assign(przewroc(q)); nq.assign(przewroc(nq));
        q.addAssign(vec3(x, 0.0, st.mul(0.14)));
        If(lot.greaterThan(0.5), () => {
          const l = int(io.y.sub(0.5)).add(int(U.bazaLotow)).mul(LECACY / 4).toVar();
          const f0 = vec4(F.element(l)).toVar(), f1 = vec4(F.element(l.add(1))).toVar();
          poz.assign(f0.xyz.add(obr(f1, q))); nor.assign(obr(f1, nq));
          kol.assign(vec3(f0.w, 0, 0));
        }).Else(() => {
          const o = int(a0.w.add(0.5)).add(int(Z.u.bazaOb)).mul(POZA_FLOAT / 4).toVar();
          const r0 = vec4(P.element(o)).toVar(), r1 = vec4(P.element(o.add(1))).toVar(), r2 = vec4(P.element(o.add(2))).toVar();
          const w = vec3(a0.xyz.add(obr(a1, q))).toVar(), nw = vec3(obr(a1, nq)).toVar();
          poz.assign(zUgieciem(vec3(dot(r0.xyz, w).add(r0.w), dot(r1.xyz, w).add(r1.w), dot(r2.xyz, w).add(r2.w)), Z.drg, float(1.0).sub(P.element(o.add(3)).w)));
          nor.assign(vec3(dot(r0.xyz, nw), dot(r1.xyz, nw), dot(r2.xyz, nw)));
        });
        // — barwa z palety; przy podłodze ciemniej, w próżni z czasem szron
        const bi = int(uint(a3.w).shiftRight(slot.mul(uint(4))).bitAnd(uint(15))).toVar();
        const szron = float(kol.x).toVar();
        const cien = mix(float(0.62), float(1.0), smoothstep(0.0, 1.0, p.z.add(lot.mul(2.0))));
        kol.assign(mix(O.element(bi).xyz.mul(cien), vec3(0.72, 0.82, 0.92), szron.mul(0.5)));
      });
      barwa.assign(kol);
      normalLocal.assign(normalize(nor));
      return poz;
    })();
  }

  /** Ludzie jednego okrętu: miejsce w pulach i trzy siatki (dzieci grupy płyt). `P` — `PartiePlyt`, `L` — `LudzieOkretu`. */
  okret(P, L) {
    const nr = this.miejsca.findIndex((m) => !m.zajete);
    if (nr < 0 || L.n > NA_OKRECIE) return null;
    const M = this.miejsca[nr];
    M.zajete = true;
    M.geometrie ||= POJEMNOSC_LUDZI.map((n, l) => this.geometria(l, n));
    return new LudzieObraz(this, P, L, M, nr * NA_OKRECIE, nr * MAKS_LOTOW);
  }

  /** Siatka do rozgrzewki materiału, zanim jakiś okręt ma pasażerów. */
  probna() {
    const s = new THREE.Mesh(this.geometria(2, 2), this.material);
    s.name = 'ludzie (próba)'; s.visible = false; s.receiveShadow = s.castShadow = true;
    return s;
  }

  geometria(poziom, ile) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', this.narozniki[poziom]);
    g.setAttribute('normal', this.narozniki[poziom]);     // tylko po to, żeby three nie ostrzegał: prawdziwą liczy wierzchołek
    g.setAttribute('iOsoba', new THREE.InstancedBufferAttribute(new Float32Array(ile * 2), 2));
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    return g;
  }
}

class LudzieObraz {
  constructor(G, P, L, M, baza, bazaLotow) {
    this.G = G; this.L = L; this.M = M; this.baza = baza; this.bazaLotow = bazaLotow;
    this.u = { ...P.u, bazaOsob: { value: baza }, bazaLotow: { value: bazaLotow }, czasLudzi: { value: 0 }, swiatloWnetrza: { value: 0.05 } };
    this.material = klonZHakami(G.material);
    this.material.uniforms = this.u;
    G.atrOsob.array.set(L.barwy.flatMap((b) => [...b, 1]), 0);
    zbierzZakres(G.atrOsob, 0, BARW * 4);
    this.siatki = M.geometrie.map((g, l) => {
      const s = new THREE.Mesh(g, this.material);
      s.name = `ludzie/poziom ${l}`;
      s.frustumCulled = false; s.castShadow = l < 2; s.receiveShadow = true; s.visible = false;     // figurka ma kilka pikseli
      s.userData.bezOdlamkow = true;
      P.grupa.add(s);
      return s;
    });
    this.listy = this.siatki.map((s) => ({ t: s.geometry.attributes.iOsoba.array, n: 0, max: s.geometry.attributes.iOsoba.count }));
    this.widac = 0;
  }

  /** Klatka: listy widocznych i zmienione rekordy na kartę. `nLotow` — zajęte miejsca lotu. */
  wyslij(czas, nLotow) {
    const G = this.G, L = this.L;
    this.u.czasLudzi.value = czas;
    this.widac = 0;
    for (let l = 0; l < 3; l++) {
      const s = this.siatki[l], n = this.listy[l].n;
      s.visible = n > 0; s.geometry.instanceCount = n; this.widac += n;
      if (n) zbierzZakres(s.geometry.attributes.iOsoba, 0, n * 2);
    }
    if (L.brudDo > L.brudOd) {
      const od = (BARW + (this.baza + L.brudOd) * OSOBA / 4) * 4;
      G.atrOsob.array.set(L.rek.subarray(L.brudOd * OSOBA, L.brudDo * OSOBA), od);
      zbierzZakres(G.atrOsob, od, (L.brudDo - L.brudOd) * OSOBA);
      L.wyslane();
    }
    if (nLotow) {
      G.atrLotu.array.set(L.dane.subarray(0, nLotow * LECACY), this.bazaLotow * LECACY);
      zbierzZakresy(G.atrLotu, this.bazaLotow * LECACY, nLotow * LECACY);
    }
  }

  schowaj() { if (!this.widac) return; for (const s of this.siatki) s.visible = false; this.widac = 0; }

  zwolnij() {
    for (const s of this.siatki) { s.removeFromParent(); s.geometry.instanceCount = 0; }
    this.material.dispose();
    this.M.zajete = false;
  }
}
