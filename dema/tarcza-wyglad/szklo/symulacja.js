// PŁYNNE SZKŁO — symulacja powierzchni cieczy na polu tarczy (compute, TSL). Stan komórki: wysokość i prędkość powierzchni,
// ODCISK pocisku (kształt, do którego ciecz jest wciskana i który powoli odpuszcza), żar, zasięg poruszenia, dziura.
//
// RUCH: v̇ = c²·∇²q − σ·∇⁴q − k·(h − odcisk) − γ·v, q = h + τ·v. Człon σ (napięcie powierzchniowe) daje rozszczepienie fal —
// krótkie zmarszczki uciekają przodem, jak na wodzie; c² sam dawałby gładkie okręgi. W odcisku sprężyna jest sztywna
// i tłumiona nadkrytycznie, więc lej zapada się i zalewa, a nie kołysze (kołysanie = galareta).
// PRZEBIEG KLATKI: zdarzenia → podkroki (laplasjan, ruch) → stan (stygnięcie, dziury, czoła) → tekstury dla rysunku.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, abs, acos, clamp, cos, dot, exp, float, floor, fract, instancedArray, instanceIndex, int, length, max, min, mix, normalize, select, sin, smoothstep,
  sqrt, step, texture3D, textureStore, uint, uniform, uniformArray, uvec2, vec2, vec3, vec4 } from 'three/tsl';
import { fxNoise } from '../../../src/3d/fx/noise.js';
import { KAFEL } from './siatka.js';

export const MAKS_ZDARZEN = 24, PODKROK = 1 / 360, MAKS_PODKROKOW = 10;
const NK = KAFEL * KAFEL;
/** Zmienna o jawnym typie przypisana w miejscu (pułapka 40: `.toVar()` wyrażenia pyta o typ przy każdym użyciu). */
export const zf = (e) => { const v = float(0).toVar(); v.assign(e); return v; };
export const z2 = (e) => { const v = vec2(0).toVar(); v.assign(e); return v; };
export const z3 = (e) => { const v = vec3(0).toVar(); v.assign(e); return v; };
export const z4 = (e) => { const v = vec4(0).toVar(); v.assign(e); return v; };
const zi = (e) => { const v = int(0).toVar(); v.assign(e); return v; };

function teksturaStanu(nazwa, W, H) {
  const t = new THREE.StorageTexture(W, H);
  t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false; t.mipmapsAutoUpdate = false; t.name = nazwa;
  return t;
}

export class SymulacjaSzkla {
  constructor(G) {
    const { K } = G, n = G.nKomorek;
    this.G = G;
    this.lista = instancedArray(new Int32Array(G.kafle.length * 4), 'ivec4');   // kafle klatki: komórka 0, szerokość ściany, spakowane (ściana, i0, j0), nr | zeruj << 16 | bez fal << 17
    this.maska = instancedArray(new Float32Array(6 * (K.N + 2) * (K.N + 2)), 'float');
    const KOM = instancedArray(G.komorki, 'vec4');
    const HV = instancedArray(n, 'vec4');   // wysokość, prędkość, odcisk, żar
    const ST = instancedArray(n, 'vec4');   // dziura 0…1, poruszenie 0…1, —, poziom błony (> 0 — jest ciecz)
    const LB = instancedArray(n, 'float');  // laplasjan podkroku, potem wysokość do rysunku
    this.texA = teksturaStanu('szkło: wysokość, żar, poruszenie, błona', G.atlas.W, G.atlas.H);
    this.texB = teksturaStanu('szkło: gradient, krzywizna', G.atlas.W, G.atlas.H);
    const v4 = () => new THREE.Vector4(0, 0, 0, 0);
    const U = this.U = {
      nZd: uniform(0, 'int'), dt: uniform(0), h: uniform(PODKROK), czas: uniform(0),
      c2: uniform(180 * 180), sigma: uniform(420 * 420), tau: uniform(0.0006), k0: uniform(26), kOdc: uniform(30 * 30), gam: uniform(1.0), gamPoza: uniform(16),
      glebia: uniform(40),                       // największe wgniecenie [j.]
      pokaz: uniform(0), slabe: uniform(0),
      roz: uniform(v4()),                        // rozruch: postęp czoła, włączone, —, —
      pek: uniform(v4()),                        // pęknięcie: punkt, droga czoła (< 0 — brak)
      dziury: uniform(0)                         // 1 — są dziury albo się jeszcze zabliźniają
    };
    this.zdA = Array.from({ length: MAKS_ZDARZEN }, v4); this.zdB = Array.from({ length: MAKS_ZDARZEN }, v4); this.zdC = Array.from({ length: MAKS_ZDARZEN }, v4);
    const EA = uniformArray(this.zdA, 'vec4').setName('szkloZdA');   // punkt, promień
    const EB = uniformArray(this.zdB, 'vec4').setName('szkloZdB');   // głębokość, rozbryzg (prędkość), żar, promień poruszenia
    const EC = uniformArray(this.zdC, 'vec4').setName('szkloZdC');   // kierunek poślizgu × skośność, ziarno
    // stałe ścian: [off, nb, nc, na], [sąsiedzi: +i, −i, +j, −j], [atlas x, y, znak, —], [atlas ±i], [atlas ±j]
    const S = G.sciany, tab = [];
    for (const s of S) {
      const R = S[2 * s.b], L = S[2 * s.b + 1], U_ = S[2 * s.c], D = S[2 * s.c + 1];
      tab.push(new THREE.Vector4(s.off, s.nb, s.nc, s.na), new THREE.Vector4(R.off, L.off, U_.off, D.off), new THREE.Vector4(s.x, s.y, s.s, 0),
        new THREE.Vector4(R.x, R.y, L.x, L.y), new THREE.Vector4(U_.x, U_.y, D.x, D.y));
    }
    const FT = uniformArray(tab, 'vec4').setName('szkloSciany');
    const szum = texture3D(fxNoise.noise3D(), vec3(0));
    const szum3 = (p) => szum.sample(p).level(0);
    /** Szum bez najdrobniejszych oktaw (4 próbki o pół ich fali od siebie): brzeg cieczy ma języki, nie postrzępiony papier. */
    const gladki3 = (p) => { const g = z3(p), o = 1 / 100; return szum3(g.add(vec3(o, o, o))).add(szum3(g.add(vec3(o, -o, -o)))).add(szum3(g.add(vec3(-o, o, -o)))).add(szum3(g.add(vec3(-o, -o, o)))).mul(0.25); };
    const LISTA = this.lista, ENC = new THREE.Vector3(1 / K.e[0], 1 / K.e[1], 1 / K.e[2]), C = new THREE.Vector3(...K.c);

    /** Wątek → komórka: { idx, gi, gj, f, zeruj, nb, nc, na, znak }. */
    const adres = () => {
      const ii = zi(int(instanceIndex)), t = zi(ii.div(NK)), q = zi(ii.sub(t.mul(NK))), lj = zi(q.div(KAFEL)), li = zi(q.sub(lj.mul(KAFEL)));
      const L = LISTA.element(t), o = zi(L.x), nb = zi(L.y), pak = zi(L.z), fl = zi(L.w);
      const f = zi(pak.bitAnd(int(7))), gi = zi(pak.shiftRight(uint(3)).bitAnd(int(1023)).add(li)), gj = zi(pak.shiftRight(uint(13)).add(lj));
      return { idx: zi(o.add(lj.mul(nb)).add(li)), gi, gj, f, nb, zeruj: fl.bitAnd(int(65536)).notEqual(int(0)), spokojny: fl.bitAnd(int(131072)).notEqual(int(0)) };
    };
    const sasiedzi = (A) => {
      const b = zi(A.f.mul(5)), t0 = z4(FT.element(b)), t1 = z4(FT.element(b.add(1))), zn = zf(FT.element(b.add(2)).z);
      const nc = zi(int(t0.z)), na = zi(int(t0.w)), e = zi(select(zn.greaterThan(0), na.sub(1), int(0)));
      const { idx, gi, gj, nb } = A;
      return { nc, na, zn, b,
        r: zi(select(gi.add(1).lessThan(nb), idx.add(1), int(t1.x).add(e.mul(nc)).add(gj))), l: zi(select(gi.greaterThan(0), idx.sub(1), int(t1.y).add(e.mul(nc)).add(gj))),
        u: zi(select(gj.add(1).lessThan(nc), idx.add(nb), int(t1.z).add(gi.mul(na)).add(e))), d: zi(select(gj.greaterThan(0), idx.sub(nb), int(t1.w).add(gi.mul(na)).add(e))) };
    };
    /** 1/du², 1/dv² komórki (rozstawy spakowane w w punktu). */
    const metryka = (w) => { const a = floor(w.div(4096)), b = w.sub(a.mul(4096)); const du = a.div(32), dv = b.div(32); return [zf(float(1).div(du.mul(du))), zf(float(1).div(dv.mul(dv)))]; };

    // ── zdarzenia klatki: lej z poszarpanym wałem, drobny rozbryzg, żar, zasięg poruszenia ─────────────────────────────
    this.kZdarzenia = Fn(() => {
      const A = adres();
      If(A.zeruj, () => {
        HV.element(A.idx).assign(vec4(0)); ST.element(A.idx).assign(vec4(0));
      }).ElseIf(A.spokojny, () => {
        const hv = z4(HV.element(A.idx)); HV.element(A.idx).assign(vec4(hv.xyz.mul(0.8), hv.w));   // reszta fali cichnie, dalej płynie tylko szum
      }).Else(() => {
        const p = z3(KOM.element(A.idx).xyz), hv = z4(HV.element(A.idx)), st = z4(ST.element(A.idx));
        Loop({ start: int(0), end: U.nZd, type: 'int', condition: '<', name: 'ev' }, ({ ev }) => {
          const a = z4(EA.element(ev)), b = z4(EB.element(ev)), d = z3(p.sub(a.xyz)), dl = zf(sqrt(max(dot(d, d), 1e-4)));
          If(dl.lessThan(max(a.w.mul(4), b.w.mul(2.2))), () => {
            const c = z4(EC.element(ev)), u = z3(d.div(dl)), wzdl = zf(dot(u, c.xyz));
            // brzeg leja z szumu po kierunku, dłuższy z biegiem pocisku — nigdy równe koło
            const nk = z4(szum3(u.mul(0.31).add(vec3(c.w, c.w.mul(1.7), c.w.mul(0.6)))));
            const R = zf(a.w.mul(float(1).add(nk.x.sub(0.5).mul(0.9)).add(wzdl.mul(0.38)))), r = zf(dl.div(max(R, 1e-3)));
            const misa = exp(r.mul(r).mul(-1.3));
            const w1 = r.sub(1.38).div(0.36), wal = exp(w1.mul(w1).negate()).mul(max(float(0.55).add(nk.y.sub(0.5).mul(2.6)).add(wzdl.mul(0.5)), 0.0));
            const glebiej = clamp(float(1).add(hv.z.div(U.glebia)), 0.0, 1.0);
            hv.z.assign(clamp(hv.z.sub(b.x.mul(misa).mul(glebiej)).add(b.x.mul(0.42).mul(wal)), U.glebia.negate(), U.glebia.mul(0.42)));
            const drobne = z4(gladki3(p.div(a.w.mul(1.15).add(36)).add(c.w))), wolne = z4(szum3(p.mul(1 / 150).add(vec3(c.w.mul(2), c.w, 0.2))));
            // grzbiety wyrzucone z brzegu: powyginane szumem i porwane na łuki, więc fala nigdy nie jest równym okręgiem
            const lam = zf(a.w.mul(0.65).add(16)), g = zf(r.sub(1.75)), faza = dl.sub(R).mul(Math.PI * 2).div(lam).add(wolne.x.sub(0.5).mul(24)).add(drobne.x.sub(0.5).mul(3));
            const grzbiety = cos(faza).mul(exp(g.mul(g).mul(-1.6))).mul(clamp(wolne.y.sub(0.42).mul(5).add(wzdl), 0.0, 1.4)).mul(float(43).div(lam));
            hv.y.addAssign(b.y.mul(drobne.y.sub(0.5).mul(2.5).mul(clamp(wolne.y.sub(0.36).mul(4.5).add(wzdl.mul(0.5)), 0.15, 1.2)).mul(exp(r.mul(r).mul(-0.42))).add(grzbiety)));
            hv.w.assign(min(hv.w.add(b.z.mul(exp(r.mul(r).mul(-1.9))).mul(float(0.55).add(drobne.x.mul(0.9)))), 2.6));
            const ra = dl.div(max(b.w, 1e-3));
            st.y.assign(max(st.y, exp(ra.mul(ra).mul(-1.6))));
          });
        });
        HV.element(A.idx).assign(hv); ST.element(A.idx).assign(st);
      });
    })().compute(NK);

    /**
     * Współczynniki ruchu przycięte do rozmiaru komórki. Komórki mają od ~1 do ~20 j. (pole przylega do kadłuba, siatka jest
     * równokątna), a jawny krok jest stabilny, dopóki A·h² + 2·τ·A·h < 4, gdzie A = c²k² + σk⁴ przy k² = 4(1/du² + 1/dv²).
     * Bez przycięcia ~38% komórek Atlasa rozbiegało się w szum co komórkę.
     */
    const ruch = (iu, iv) => {
      const k2 = zf(iu.add(iv).mul(4)), hh = U.h.mul(U.h), c2 = zf(min(U.c2, float(0.55).div(hh.mul(k2)))), sg = zf(min(U.sigma, float(0.65).div(hh.mul(k2).mul(k2))));
      return { c2, sg, tau: zf(min(U.tau, float(0.6).div(U.h.mul(k2).mul(c2.add(sg.mul(k2)))))) };
    };

    // ── podkrok: (1) laplasjan q, (2) ruch ────────────────────────────────────────────────────────────────────────────
    const kLap = Fn(() => {
      const A = adres(), N = sasiedzi(A), [iu, iv] = metryka(KOM.element(A.idx).w);
      const { tau } = ruch(iu, iv), q = (i) => { const e = HV.element(i); return e.x.add(e.y.mul(tau)); };
      const q0 = zf(q(A.idx)), dwa = q0.mul(2);
      LB.element(A.idx).assign(q(N.r).add(q(N.l)).sub(dwa).mul(iu).add(q(N.u).add(q(N.d)).sub(dwa).mul(iv)));
    })().compute(NK);
    const kRuch = Fn(() => {
      const A = adres(), N = sasiedzi(A), [iu, iv] = metryka(KOM.element(A.idx).w);
      const L0 = zf(LB.element(A.idx)), dwa = L0.mul(2), LL = LB.element(N.r).add(LB.element(N.l)).sub(dwa).mul(iu).add(LB.element(N.u).add(LB.element(N.d)).sub(dwa).mul(iv));
      const hv = z4(HV.element(A.idx)), st = ST.element(A.idx), { c2, sg } = ruch(iu, iv);
      const w = zf(clamp(abs(hv.z).div(7), 0.0, 1.0));
      const kk = mix(U.k0, U.kOdc, w), gam = U.gam.add(U.gamPoza.mul(smoothstep(0.0, 0.25, st.y).oneMinus())).add(sqrt(U.kOdc).mul(1.7).mul(w));
      const a = c2.mul(L0).sub(sg.mul(LL)).sub(kk.mul(hv.x.sub(hv.z)));
      const v = zf(clamp(hv.y.add(a.mul(U.h)).div(gam.mul(U.h).add(1)), -1400.0, 1400.0));
      HV.element(A.idx).assign(vec4(clamp(hv.x.add(v.mul(U.h)), U.glebia.mul(-1.1), U.glebia), v, hv.z, hv.w));
    })().compute(NK);
    this.kLap = kLap; this.kRuch = kRuch;

    // ── stan: odcisk odpuszcza, żar stygnie, dziury rozstępują się i zalewają, czoła rozruchu i pęknięcia ─────────────
    const M = K.N + 2;
    const kStan = Fn(() => {
      const A = adres();
      If(A.zeruj, () => { LB.element(A.idx).assign(0); }).Else(() => {
        const p = z3(KOM.element(A.idx).xyz), hv = z4(HV.element(A.idx)), st = z4(ST.element(A.idx)), t = U.czas;
        const n1 = z4(szum3(p.mul(1 / 330).add(vec3(t.mul(0.045), t.mul(-0.02), 0.0)))), n2 = z4(szum3(p.mul(1 / 118).add(vec3(t.mul(0.09), 0.0, t.mul(0.05)))));
        hv.z.mulAssign(exp(U.dt.mul(select(hv.z.greaterThan(0), float(-5.2), float(-3.4)))));
        hv.w.assign(max(hv.w.div(float(1).add(U.dt.mul(hv.w.mul(2.4).add(1.2)))).sub(U.dt.mul(0.04)), 0.0));
        st.y.mulAssign(exp(U.dt.mul(-1.25)));
        // dziura: maska binów rdzenia (dwuliniowo) z poszarpanym brzegiem
        const cel = zf(0);
        If(U.dziury.greaterThan(0.5), () => {
          const b = A.f.mul(5), t0 = z4(FT.element(b)), kat = (g, nn) => { const x = float(g).add(0.5).div(nn).mul(Math.PI / 2).sub(Math.PI / 4); return sin(x).div(sin(x.add(Math.PI / 2))); };
          const fx = zf(kat(A.gi, t0.y).add(1).mul(0.5 * K.N).add(0.5)), fy = zf(kat(A.gj, t0.z).add(1).mul(0.5 * K.N).add(0.5));
          const i0 = zi(int(floor(fx))), j0 = zi(int(floor(fy))), tx = zf(smoothstep(0.0, 1.0, fx.sub(float(i0)))), ty = zf(smoothstep(0.0, 1.0, fy.sub(float(j0))));
          const o = zi(A.f.mul(M).add(j0).mul(M).add(i0)), m = (k) => this.maska.element(o.add(k));
          cel.assign(clamp(mix(mix(m(0), m(1), tx), mix(m(M), m(M + 1), tx), ty).mul(1.25).add(n2.y.sub(0.5).mul(0.70).add(z4(gladki3(p.mul(1 / 62))).x.sub(0.5).mul(0.55)).mul(step(0.02, m(0).add(m(1)).add(m(M)).add(m(M + 1))))), 0.0, 1.0));
        });
        const otwiera = zf(clamp(cel.sub(st.x).mul(5), 0.0, 1.0));   // brzeg żarzy się tylko, gdy otwór rośnie; potem to zimne, grube szkło
        st.x.assign(clamp(st.x.add(clamp(cel.sub(st.x), U.dt.mul(-1.15), U.dt.mul(6.0))), 0.0, 1.0));
        st.y.assign(max(st.y, smoothstep(0.01, 0.14, st.x).mul(0.9)));   // brzeg otworu widać, dopóki ciecz go nie zaleje
        // poziom błony: > 0 ciecz, 0 — brzeg; najmniejszy z dziury, rozlewania i rozrywania
        const q = z3(normalize(p.sub(C).mul(ENC)));
        const fi = zf(1);
        fi.assign(min(fi, float(0.46).sub(st.x).mul(1.75)));
        const rusza = zf(smoothstep(0.02, 0.2, st.x));
        If(U.roz.y.greaterThan(0.5), () => {
          const jez = z4(gladki3(vec3(q.x.mul(0.85).add(q.y.mul(0.22)), q.y.mul(0.62), q.z.mul(0.22).add(0.4)))), dr = z4(gladki3(q.mul(1.1).add(0.7)));
          const droga = acos(clamp(q.z, -1.0, 1.0)).div(Math.PI).add(jez.x.sub(0.5).mul(0.62)).add(dr.y.sub(0.5).mul(0.12));
          const fr = zf(U.roz.x.mul(1.5).sub(0.16).sub(droga).mul(6.5));
          fi.assign(min(fi, fr)); rusza.assign(max(rusza, smoothstep(0.6, 1.6, fr).oneMinus()));
        });
        If(U.pek.w.greaterThanEqual(0.0), () => {
          const d = z3(p.sub(U.pek.xyz)), dl = zf(sqrt(max(dot(d, d), 1e-3))), u = d.div(dl);
          // struny: szum wzdłuż promienia rozciągnięty ~8×, więc błona rwie się na strugi, nie na oczka
          const s1 = z4(gladki3(u.mul(1.15).add(dl.mul(1 / 2600)))), s2 = z4(gladki3(u.mul(2.9).add(dl.mul(1 / 900)).add(0.3)));
          const fr = zf(dl.sub(U.pek.w).div(150).add(s1.x.sub(0.42).mul(7.5)).add(s2.y.sub(0.5).mul(3.4)));
          fi.assign(min(fi, fr)); rusza.assign(max(rusza, smoothstep(0.4, 1.8, fr).oneMinus()));
        });
        fi.assign(clamp(fi, -1.0, 1.0));
        // świeży brzeg jest rozgrzany; wokół otwartej dziury zostają płaty żaru (tylko tam — przy rozruchu cała powłoka byłaby lawą)
        hv.w.assign(max(hv.w, rusza.mul(smoothstep(0.05, 0.75, abs(fi.sub(0.12))).oneMinus()).mul(mix(float(0.11).add(smoothstep(0.44, 0.68, n2.x).mul(smoothstep(0.02, 0.2, st.x)).mul(0.46)), float(0.85).add(n2.x.sub(0.5).mul(0.6)), max(otwiera, step(0.0, U.pek.w).mul(exp(length(p.sub(U.pek.xyz)).mul(-1 / 260)).mul(0.62).add(0.11)))))));
        // warga brzegu: łagodny wał przez całą szerokość przejścia (stromy na jednej komórce dawał kolce)
        const wal = max(fi.mul(fi.oneMinus()), 0.0).mul(4).mul(rusza).mul(float(5).add(n2.x.mul(10)));
        // spokojny przepływ (tryb TARCZE) i wrzenie słabego pola
        const plynie = n1.x.sub(0.5).mul(16).add(n2.x.sub(0.5).mul(3)).mul(U.pokaz);
        // bąble: komórka 3D ma jeden pęcherz, który rośnie, dochodzi do powierzchni i pęka (kopuła opada w ~1/10 życia)
        const pech = zf(0);
        If(U.slabe.greaterThan(0.01), () => {
          const g = z3(p.mul(1 / 58)), g0 = z3(floor(g.sub(0.5)));
          Loop({ start: int(0), end: int(8), type: 'int', condition: '<', name: 'kb' }, ({ kb }) => {
            const kom = z3(g0.add(vec3(float(kb.bitAnd(int(1))), float(kb.shiftRight(uint(1)).bitAnd(int(1))), float(kb.shiftRight(uint(2))))));
            const f1 = zf(t.mul(0.75).add(fract(sin(dot(kom, vec3(12.99, 78.23, 37.72))).mul(4375.85)).mul(7))), nr = zf(floor(f1)), faza = zf(f1.sub(nr));
            const h3 = z3(fract(sin(vec3(dot(kom, vec3(27.17, 61.69, 11.31)), dot(kom, vec3(69.53, 23.41, 45.17)), dot(kom, vec3(13.73, 39.35, 83.55))).add(nr.mul(5.31))).mul(9371.31)));
            const R = zf(float(0.16).add(h3.x.mul(0.30)).mul(smoothstep(0.0, 0.80, faza))), d = z3(g.sub(kom).sub(h3.mul(0.6).add(0.2))), r2 = zf(dot(d, d).div(max(R.mul(R), 1e-5)));
            const kop = max(r2.oneMinus(), 0.0);
            pech.assign(max(pech, kop.mul(kop.mul(-0.4).add(1.4)).mul(R).mul(1.9).mul(smoothstep(0.88, 0.99, faza).oneMinus())));
          });
        });
        const wrze = pech.mul(46).add(n2.y.sub(0.5).mul(6)).mul(U.slabe);
        ST.element(A.idx).assign(vec4(st.x, st.y, 0.0, fi));
        HV.element(A.idx).assign(hv);
        LB.element(A.idx).assign(hv.x.add(plynie).add(wrze).mul(smoothstep(0.0, 1.0, fi)).add(wal));
      });
    })().compute(NK);

    // ── tekstury rysunku z pasem sąsiadów: A = (wysokość, żar, poruszenie, błona), B = (gradient 3D, krzywizna) ───────
    const kObraz = Fn(() => {
      const A = adres(), N = sasiedzi(A), w0 = z4(KOM.element(A.idx)), [iu, iv] = metryka(w0.w);
      const h0 = zf(LB.element(A.idx)), hr = zf(LB.element(N.r)), hl = zf(LB.element(N.l)), hu = zf(LB.element(N.u)), hd = zf(LB.element(N.d));
      const e1 = z3(KOM.element(N.r).xyz.sub(KOM.element(N.l).xyz)), e2 = z3(KOM.element(N.u).xyz.sub(KOM.element(N.d).xyz));
      const g11 = zf(dot(e1, e1)), g12 = zf(dot(e1, e2)), g22 = zf(dot(e2, e2)), wyz = max(g11.mul(g22).sub(g12.mul(g12)), 1e-3), d1 = hr.sub(hl), d2 = hu.sub(hd);
      const grad = e1.mul(d1.mul(g22).sub(d2.mul(g12)).div(wyz)).add(e2.mul(d2.mul(g11).sub(d1.mul(g12)).div(wyz)));
      const lap = hr.add(hl).sub(h0.mul(2)).mul(iu).add(hu.add(hd).sub(h0.mul(2)).mul(iv));
      const st = z4(ST.element(A.idx)), vA = z4(vec4(h0, HV.element(A.idx).w, st.y, st.w)), vB = z4(vec4(grad, lap));
      If(A.zeruj, () => { vA.assign(vec4(0)); vB.assign(vec4(0)); });
      const pisz = (x, y) => { const c = uvec2(uint(x), uint(y)); textureStore(this.texA, c, vA); textureStore(this.texB, c, vB); };
      const t2 = z4(FT.element(N.b.add(2))), t3 = z4(FT.element(N.b.add(3))), t4 = z4(FT.element(N.b.add(4)));
      const x0 = zi(int(t2.x).add(1)), y0 = zi(int(t2.y).add(1)), { gi, gj, nb } = A, { nc, na } = N;
      pisz(x0.add(gi), y0.add(gj));
      const pas = zi(select(N.zn.greaterThan(0), na.add(1), int(0)));   // wiersz albo kolumna pasa ściany obok
      const lewy = gi.equal(int(0)), prawy = gi.equal(nb.sub(1)), dol = gj.equal(int(0)), gora = gj.equal(nc.sub(1));
      If(prawy, () => pisz(int(t3.x).add(1).add(gj), int(t3.y).add(pas)));
      If(lewy, () => pisz(int(t3.z).add(1).add(gj), int(t3.w).add(pas)));
      If(gora, () => pisz(int(t4.x).add(pas), int(t4.y).add(1).add(gi)));
      If(dol, () => pisz(int(t4.z).add(pas), int(t4.w).add(1).add(gi)));
      If(lewy.or(prawy).and(dol.or(gora)), () => pisz(x0.add(gi).add(select(lewy, int(-1), int(1))), y0.add(gj).add(select(dol, int(-1), int(1)))));
    })().compute(NK);
    this.kStan = kStan; this.kObraz = kObraz;
    this.kernele = [this.kZdarzenia, kLap, kRuch, kStan, kObraz];
    this._listy = Array.from({ length: MAKS_PODKROKOW + 1 }, (_, n) => { const L = [this.kZdarzenia]; for (let i = 0; i < n; i++) L.push(kLap, kRuch); L.push(kStan, kObraz); return L; });
    this._zaleglosc = 0;
  }

  /** Klatka symulacji: `nKafli` kafli z listy, z czego pierwsze `nFal` liczy podkroki fal; dt czasu gry. */
  krok(renderer, dt, nKafli, nFal = nKafli) {
    this.U.dt.value = dt;
    this._zaleglosc += dt;
    let n = Math.floor(this._zaleglosc / PODKROK);
    if (n > MAKS_PODKROKOW) { n = MAKS_PODKROKOW; this._zaleglosc = 0; } else this._zaleglosc -= n * PODKROK;
    if (nFal === 0) n = 0;
    for (const k of this.kernele) k.count = nKafli * NK;
    this.kLap.count = this.kRuch.count = Math.max(1, nFal) * NK;
    renderer.compute(this._listy[n]);
  }
}
