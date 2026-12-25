// PALMA NOVA: PODŁOGI ŚWIETLNE. Jedenaście posadzek wokół kasyn i landmarków, dziesięć ruchomych obrazów, jeden materiał i jeden rysunek.
// Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki.md, „Podłogi świetlne”; wzory barwy: `swiatla.py` projektu (test porównuje je liczba w liczbę).
//
//   · Siatka to sam obrys (`podlogi_dane.py`), obraz liczy piksel z miejsca i czasu. Każda podłoga to jeden ekran złożony z pól 24–60 m.
//   · Dzień: ciemne, przydymione szkło z obrazem w masie, płyty 3 m, mosiężne listwy między polami. Noc: to samo światło, tylko bez Słońca.
//   · Zegar jest jeden: takt 2 s. Które pole błyska w takcie, liczy procesor raz na takt (`pola`), żaden piksel nie losuje sam.
//   · Z daleka piksel obejmuje kilka pasów wzoru, więc bierze do pięciu próbek wzdłuż swojego śladu, a cienkie linie bledną zamiast migotać.
//   · Podłoga „Łodzika” leży trzy metry pod lustrem laguny: obraz marszczy się na fali i ciągnie ku turkusowi.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, abs, attribute, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, int, length, log, max, min, mix, mod, normalize, pow, renderGroup, round, select, sin, sqrt, step, storage, uint, uniform, uniformArray, varyingProperty, vec2, vec3, vec4, atan } from 'three/tsl';
import { planetaWOdbiciu } from '../tor21/materialToru.js';
import { swiatloRingu } from '../ringStocznia/swiatloRingu.js';
import { cienMiasta } from './cienMiastaB.js';
import { doSceny, wzgledemOka, zagnij } from './ramaB.js';
import { SWIATLO, dzienZ, gladko, natezenie, trzy, widocznosc, z1, z2, z3 } from './morzeSwiatlo.js';
import { fale } from './morzeWoda.js';
import { daneMorza } from './laguna.js';

/** Najjaśniejsza barwa podłogi w dzień: biel przy operze przepalała się w Słońcu, nasycone barwy zostają bez zmian. */
const BIEL_DNIA = .74;
const TAU = 2 * Math.PI, FIOLET = [.25, .025, .86], ZLOTO = [1, .52, .15], KREM = [1, .84, .60], KORAL = [1, .20, .10], TURKUS = [.03, .72, .70], BLEKIT = [.04, .26, .95], KARMIN = [.85, .03, .07];
const x3 = (c, s = 1) => vec3(c[0] * s, c[1] * s, c[2] * s);
/** Jasny grzbiet fali: `f` — faza (całkowita = szczyt), `w` — pół szerokości w ułamku okresu; `px` — ślad piksela w fazie poszerza go i przygasza. */
const grzbiet = (f, w, px) => { const s = sqrt(px.mul(px).mul(.35).add(w * w)), d = f.sub(floor(f.add(.5))).div(s); return exp(d.mul(d).negate()).mul(float(w).div(s)); };
/** 1, gdy a < b; brzeg szerokości `px` (ta sama jednostka co a i b). */
const mniej = (a, b, px) => clamp(float(b).sub(a).div(max(px, 1e-5)).add(.5), 0, 1);
/** Linia |a| < b, która cieńsza od piksela blednie zamiast grubieć. */
const linia = (a, b, px) => { const s = max(px, 1e-5), g = max(float(b), s.mul(.5)); return clamp(g.sub(abs(a)).div(s).add(.5), 0, 1).mul(float(b).div(g)); };

// ── Obrazy: te same wzory co `_obraz_*` w swiatla.py. K = { X, Y, r, a, u, R (metry na jednostkę u), t, w — ślad piksela [m], los } ──
const OBRAZY = [
  function wir({ r, a, u, R, t, w }) {
    const v = z1(u.mul(575 / 385)), m = z1(w.div(R).mul(575 / 385)), k = z3(mix(vec3(.018, .004, .085), vec3(.045, .006, .20), clamp(v, 0, 1))), f = z1(a.mul(3 / TAU).add(v.mul(1.55)).sub(t.div(14))), pf = z1(w.mul(3 / TAU).div(max(r, 1)).add(m.mul(1.55))), q = z1(fract(f));
    const wst = z1(gladko(.05, .22, q).mul(gladko(.50, .68, q).oneMinus())); k.assign(mix(k, mix(x3(FIOLET, .95), vec3(.38, .03, .80), gladko(.1, .6, q)), wst.mul(.95)));
    k.addAssign(x3(ZLOTO, 1.5).mul(grzbiet(f.sub(.60), .024, pf)).add(x3(KREM, .6).mul(grzbiet(f.sub(.05), .010, pf))).add(vec3(.22, .05, .9).mul(grzbiet(f.add(.84).mul(4), .22, pf.mul(4)).mul(wst.oneMinus()).mul(.42))));
    const kiesz = z1(a.sub(t.mul(TAU / 48)).div(TAU).mul(36)), nr = z1(mod(floor(kiesz), 36)), pk = z1(w.div(max(r, 1)).mul(36 / TAU)), c = z3(mix(vec3(.030, .012, .045), x3(KARMIN, 1.15), step(mod(nr, 2), .5))); c.assign(mix(c, x3(TURKUS, 1.2), step(nr, .5))); c.assign(mix(c, x3(ZLOTO, 1.5), linia(kiesz.sub(round(kiesz)), .055, pk)));
    k.assign(mix(k, c, mniej(.035, v, m).mul(mniej(v, .235, m)))); k.assign(mix(k, x3(ZLOTO, 1.9), max(linia(v.sub(.035), .012, m), linia(v.sub(.240), .014, m))));
    const kula = a.add(t.mul(.55)).add(Math.PI), dk = abs(kula.sub(floor(kula.div(TAU)).mul(TAU)).sub(Math.PI)).mul(r); return mix(k, vec3(2.4, 2.3, 2.1), mniej(dk, 13, w).mul(mniej(abs(v.sub(.165)).mul(350), 13, w)));
  },
  function wachlarz({ r, a, t, w, los }) {
    const S = 118, rz = r.div(S), n0 = z1(floor(rz)), kol = z3(vec3(.050, .006, .010)), p = z1(w.div(S));
    for (const dn of [1, 0]) {      // rząd niżej zachodzi na wyższy
      const n = z1(max(n0.add(dn - 1), 1)), il = z1(max(round(n.add(1).mul(TAU * .72)), 6)), f = z1(a.div(TAU).mul(il).add(mod(n, 2).mul(.5))), i = z1(round(f)), da = f.sub(i).div(il).mul(TAU).mul(n.add(.2)).mul(S), dr = z1(r.sub(n.add(.15).mul(S))), d = z1(sqrt(da.mul(da).add(dr.mul(dr))).div(S));
      const ja = grzbiet(t.div(4).sub(n.div(9)).add(los(i.add(n.mul(31))).mul(.06)), .20, float(0)).mul(.65).add(.35), c = z3(mix(x3(ZLOTO, .85), mix(x3(KORAL), vec3(.32, .015, .04), gladko(.35, .95, d)), gladko(.04, .36, d)).mul(ja));
      c.assign(mix(c, x3(ZLOTO, 1.7), linia(d.sub(.95), .05, p))); c.assign(mix(c, x3(KREM), linia(d.sub(.58), .042, p))); kol.assign(mix(kol, c, mniej(d, 1, p).mul(mniej(-9, dr, w))));
    }
    return kol;
  },
  function meduza({ r, a, u, t, w }) {
    const k = z3(mix(vec3(.004, .060, .110), vec3(.003, .022, .060), u)), f = r.div(92).sub(t.div(4)), pf = w.div(92); k.addAssign(x3(TURKUS, 1.1).mul(grzbiet(f, .10, pf).mul(u.mul(-.5).add(1))).add(vec3(.7, 1, .95).mul(grzbiet(f, .025, pf).mul(.9))));
    const g = z1(a.add(sin(r.div(52).sub(t.mul(1.1))).mul(.16)).div(TAU).mul(12)), d = z1(g.sub(round(g))), pg = z1(w.div(max(r, 1)).mul(12 / TAU).add(w.mul(.16 / 52 * 12 / TAU))), g1 = u.mul(-.05).add(.13), ram = exp(d.div(g1).pow2().negate()).mul(gladko(0, .12, u)); k.assign(mix(k, mix(x3(TURKUS, 1.5), x3(KORAL, 1.7), gladko(.35, .95, u)), ram.mul(.92)));
    const g2 = z1(sqrt(pg.mul(pg).mul(.35).add(.022 * .022))); return k.add(x3(KREM).mul(exp(d.div(g2).pow2().negate()).mul(float(.022).div(g2))));
  },
  function lodzik({ r, a, t, w }) {
    const f = z1(log(max(r, 30).div(150)).div(.185).sub(a).div(TAU)), fl = z1(floor(f)), q = z1(f.sub(fl)), pf = z1(w.div(max(r, 30)).mul(1 / (.185 * TAU))), kom = z1(a.add(fl.mul(TAU)).mul(3.2).add(q.sub(.5).mul(1.1))), i = z1(floor(kom)), d = min(kom.sub(i), i.add(1).sub(kom)), puls = z1(grzbiet(i.div(14).sub(t.div(8)), .16, float(0)).mul(.55).add(.45));
    const k = z3(mix(vec3(.004, .11, .17), x3(TURKUS, 1.5), gladko(0, .75, q).mul(puls))); k.assign(mix(k, x3(KORAL, 1.5), gladko(.72, .96, q).mul(puls).mul(.9))); k.assign(mix(k, vec3(.75, 1, .92), linia(d, .055, w.div(max(r, 30)).mul(3.2)))); return mix(k, vec3(1.8, 1.656, 1.296), max(mniej(q, .035, pf), mniej(.965, q, pf)));
  },
  function pas({ X, Y, t, w }) {
    const x = X.add(100), s = z1(abs(x.sub(floor(x.div(200)).mul(200)).sub(100))), f = z1(Y.sub(s.mul(.75)).div(72).sub(t.div(2))), pf = w.mul(1.25 / 72), k = z3(mix(vec3(.003, .030, .060), x3(TURKUS, 1.2), grzbiet(f, .24, pf))); k.addAssign(x3(KREM, 1.3).mul(grzbiet(f.sub(.12), .055, pf))); return mix(k, x3(KREM, 1.2), linia(s.sub(98.5), 2.6, w));
  },
  function fala({ X, Y, t, w }) {
    const S = 112, n0 = z1(floor(Y.div(S * .5))), kol = z3(vec3(.003, .016, .070)), p = z1(w.div(S));
    for (const dn of [2, 1, 0]) {
      const n = z1(n0.sub(dn).add(1)), cy = n.mul(S * .5), nm = z1(n.sub(floor(n.div(2)).mul(2)).mul(S)), cx = round(X.sub(nm).div(2 * S)).mul(2 * S).add(nm), dy = z1(Y.sub(cy)), d = z1(length(vec2(X.sub(cx), dy)).div(S)), ja = grzbiet(t.div(6).sub(n.div(11)), .22, float(0)).mul(.7).add(.3);
      const c = z3(mix(vec3(.825, 1.045, 1.10), x3(BLEKIT, .9), gladko(.05, .55, d))); c.assign(mix(c, vec3(.004, .045, .22), gladko(.55, .98, d)).mul(ja)); c.assign(mix(c, vec3(1.275, 1.455, 1.5), linia(d.sub(.96), .045, p))); c.assign(mix(c, x3(TURKUS, 1.3), linia(d.sub(.62), .035, p))); kol.assign(mix(kol, c, mniej(d, 1, p).mul(mniej(-1, dy, w))));
    }
    return kol;
  },
  function kolo({ X, Y, t, w }) {
    const e = z1(Y.div(3500 * .05)), f = z1(X.div(168).sub(t.div(4))), i = z1(floor(f)), pd = z1(w.mul(2 / 168)), d = z1(abs(f.sub(i).sub(.5)).mul(2).add(abs(e.sub(.5)).mul(2.5))), ja = z1(grzbiet(i.div(6).sub(t.div(4)), .24, float(0)).mul(.55).add(.45)), k = z3(vec3(.060, .020, .008)), parz = step(abs(i.sub(floor(i.div(2)).mul(2))), .5);
    k.assign(mix(k, mix(x3(ZLOTO), x3(KARMIN, 1.1), parz).mul(ja), mniej(d, 1, pd))); k.assign(mix(k, x3(KREM, 1.5), linia(d.sub(1), .07, pd))); k.assign(mix(k, x3(KREM, 1.3), mniej(d, .30, pd)));
    // żarówki na obu brzegach: z trzech świeci jedna, potem następna; z daleka zostaje równa ciepła linia
    const s = z1(X.div(42)), q = z1(s.sub(t.div(2)).div(3)), z = step(fract(q).mul(3), 1), sz = z1(w.div(42)), zar = z1(mniej(abs(fract(s).sub(.5)), .33, sz)), ostre = z1(gladko(1.3, .5, sz)), swiatlo = mix(vec3(.09, .035, .010), vec3(2.2, 1.76, 1.012), mix(float(.22), z.mul(zar), ostre)); return mix(k, swiatlo, max(mniej(e, .10, w.div(175)), mniej(.90, e, w.div(175))));
  },
  function przystan({ a, u, R, t, w }) {
    const f = z1(a.sub(.3).div(TAU).mul(10)), i = z1(round(f)), d = abs(f.sub(i)), ja = grzbiet(i.div(10).sub(t.div(20)), .10, float(0)).mul(.65).add(.35), p = w.div(R), k = z3(mix(vec3(.004, .050, .075), vec3(1.04, 1.235, 1.3), mniej(.30, d, w.div(320).mul(10 / TAU)).mul(grzbiet(u.mul(2).sub(t.div(2)), .22, p.mul(2))).mul(ja))); return k.add(x3(TURKUS, 1.6).mul(linia(u.sub(.94), .06, p)));
  },
  function park({ X, Y, t, w }) {
    const f = z1(X.add(Y.mul(1.4)).div(96).sub(t.div(4))), i0 = z1(floor(f)), i = i0.sub(floor(i0.div(4)).mul(4)), p = w.mul(1.2 / 96), k = z3(mix(vec3(.035, .015, .03), x3(ZLOTO, 1.15), step(i, .5))); k.assign(mix(k, x3(TURKUS, 1.25), step(abs(i.sub(2)), .5))); k.assign(mix(k, x3(KREM, 1.5), linia(f.sub(round(f)), .05, p))); return mix(k, x3(KREM, 1.3), linia(abs(Y).sub(24.5), 2.2, w));
  },
  function cichy({ a, u, R, t, w }) {
    const p = w.div(R), k = z3(mix(vec3(.055, .036, .028), vec3(.62, .4588, .3224), grzbiet(u.mul(1.5).sub(t.div(24)).add(sin(a.mul(5)).mul(.08)), .20, p.mul(1.5)))); return k.add(vec3(.85, .60, .62).mul(grzbiet(u.mul(3).add(a.div(TAU).mul(8)), .08, p.mul(3)).mul(.16)));
  }
];

export const OBRAZOW = OBRAZY.length;
const los = (i, z) => { const q = Math.sin(i * 127.1 + z * 311.7) * 43758.5453; return q - Math.floor(q); };
/** Najwięcej łusek w tablicy losów „Wachlarza” (numer łuski + 31 · rząd). */
const LOSOW = 512;

/** Liczby podłóg dla materiału i tablica pól: wspólne dla siatki i testu. `P` — `morze.json: podlogi`, `X0` — początek ramy w planie. */
export function danePodlog(P, X0) {
  const v = (a, b, c, d) => new THREE.Vector4(a, b, c, d), A = [], B = [], C = [], D = [], E = []; let od = 0;
  for (const q of P) {
    q.od = od; const s = q.s ?? [0, 0], k = q.kat ?? 0, c = q.c ?? [0, 0];
    A.push(v(s[0] - X0, s[1], Math.cos(k), Math.sin(k))); E.push(v(q.obraz, q.cicha ? 1 : 0, q.woda ? 1 : 0, ['kolo', 'prostokat', 'luk', 'aleja'].indexOf(q.rodzaj)));
    if (q.rodzaj === 'kolo') { B.push(v(c[0], c[1], q.r0[0], q.r0[1])); C.push(v(q.r1, q.fala, q.skret, q.pierscienie)); D.push(v(q.sektory, q.prog, od, q.id === 'wir' ? 1 : 0)); }
    else if (q.rodzaj === 'prostokat') { B.push(v(c[0], c[1], q.a[0], q.a[1])); C.push(v(q.pol[0], q.pol[1], q.nx, q.ny)); D.push(v(0, 0, od, 0)); }
    else if (q.rodzaj === 'luk') { B.push(v(q.f0, q.f1, q.q0, q.q1)); C.push(v(q.ile, q.pas, 0, 0)); D.push(v(0, 0, od, 0)); }
    else { A.at(-1).set(s[0] - X0, s[1], q.wieza[0] - X0, q.wieza[1]); B.push(v(q.r, q.sz, q.rz, q.ile)); C.push(v(0, 0, 0, 0)); D.push(v(0, 0, od, 0)); }
    od += q.pola;
  }
  // pole: [jasność, czy błyska ciepłą bielą, błysk w tym takcie, błysk w następnym]; za polami tablica losów łusek
  const pola = new Float32Array((od + LOSOW) * 4); for (const q of P) for (let i = 0; i < q.pola; i++) { const o = (q.od + i) * 4; pola[o] = q.cicha ? 1 : .80 + .34 * ((i + Math.floor(i / 7)) % 2) * los(i, 3) + .10 * los(i, 8); pola[o + 1] = los(i, 6) > .62 ? 1 : 0; } for (let i = 0; i < LOSOW; i++) pola[(od + i) * 4] = los(i, 0);
  let takt = null;
  /** Nowy takt: które pola biorą światło teraz i w następnym takcie. → czy coś się zmieniło. */
  function ustawTakt(nr) { if (nr === takt) return false; takt = nr; for (const q of P) if (!q.cicha) for (let i = 0; i < q.pola; i++) { const o = (q.od + i) * 4; pola[o + 2] = los(i + nr * 17.3, 5) > .945 ? 1 : 0; pola[o + 3] = los(i + (nr + 1) * 17.3, 5) > .945 ? 1 : 0; } return true; }
  ustawTakt(0); return { A, B, C, D, E, pola, ile: od, ustawTakt };
}
/** Węzły liczb podłóg, jeden komplet na materiał. `zapad`, `X0` — do łuku promenady na koronie zapory. */
export function wezlyPodlog(D, zapad, X0) {
  const t = (a, n) => uniformArray(a).setName('mbPodloga' + n), pola = new THREE.StorageBufferAttribute(D.pola, 4);
  return { A: t(D.A, 'A'), B: t(D.B, 'B'), C: t(D.C, 'C'), D: t(D.D, 'D'), E: t(D.E, 'E'), bufor: pola, pola: storage(pola, 'vec4', pola.count).toReadOnly().setName('mbPodlogaPola'), ile: D.ile, zapad, X0 };
}

/**
 * Światło podłogi `nr` w miejscu planu `q` (x − X0, g) w chwili `t`: to samo co `swiatla.barwy`. `w` — ślad piksela [m].
 * Zwraca { barwa, brzeg — metry do najbliższej listwy, uv — metry w polu (do płyt 3 m), los — ziarno pola }.
 */
export function barwaPodlogi(U, nr, q, t, w, { fala = float(0), alarm = float(0) } = {}) {
  const i = int(nr), A = vec4(0).toVar(), B = vec4(0).toVar(), C = vec4(0).toVar(), D = vec4(0).toVar(), E = vec4(0).toVar(); A.assign(U.A.element(i)); B.assign(U.B.element(i)); C.assign(U.C.element(i)); D.assign(U.D.element(i)); E.assign(U.E.element(i));
  const X = float(0).toVar(), Y = float(0).toVar(), r = float(1).toVar(), a = float(0).toVar(), u = float(0).toVar(), R = float(100).toVar(), pole = float(0).toVar(), du = float(99).toVar(), dv = float(99).toVar(), uv = vec2(0).toVar(), odl = float(0).toVar(), rodz = E.w;
  const doBrzegu = (f, dl) => min(f, f.oneMinus()).mul(dl);
  If(rodz.lessThan(.5), () => {      // wieniec wokół budowli: pierścienie i sektory, na „Wirze” skręcone
    const d = z2(q.sub(A.xy)); X.assign(d.x.mul(A.z).add(d.y.mul(A.w)).sub(B.x)); Y.assign(d.x.mul(A.w).sub(d.y.mul(A.z)).sub(B.y)); r.assign(max(length(vec2(X, Y)), .01)); a.assign(atan(Y, X));
    const r0 = z1(B.z.mul(B.w).div(length(vec2(B.w.mul(cos(a)), B.z.mul(sin(a)))))), r1 = z1(C.x.mul(sin(a.mul(3).add(1)).mul(.035).add(sin(a.mul(5)).mul(.02)).mul(C.y).add(1))), v = z1(r.sub(r0).div(r1.sub(r0))); R.assign(C.x.sub(r0)); u.assign(clamp(r.sub(r0).div(R), 0, 1.1));
    const pj = z1(clamp(v, 0, .99999).mul(C.w)), j = z1(floor(pj)), ile = z1(D.x.mul(step(D.y, j).add(1))), ap = a.sub(C.z.mul(max(v.sub(.25), 0))).div(TAU), s = z1(fract(ap).mul(ile)), k = z1(min(floor(s), ile.sub(1))); pole.assign(D.x.mul(j.add(max(j.sub(D.y), 0))).add(k));
    const dl = z1(r.mul(TAU).div(ile)), sz = z1(r1.sub(r0).div(C.w)); du.assign(doBrzegu(s.sub(k), dl)); dv.assign(doBrzegu(pj.sub(j), sz)); uv.assign(vec2(s.sub(k).mul(dl), pj.sub(j).mul(sz))); odl.assign(u.mul(5));
  }).ElseIf(rodz.lessThan(1.5), () => {      // pas odlotów „Manty”
    const d = z2(q.sub(A.xy)); X.assign(d.x.mul(A.z).add(d.y.mul(A.w))); Y.assign(d.x.mul(A.w).sub(d.y.mul(A.z))); const p = z2(vec2(X.sub(B.x).add(B.z), Y.sub(B.y).add(B.w)).div(C.xy)), k = z2(clamp(floor(p), vec2(0), C.zw.sub(1)));
    pole.assign(k.x.mul(C.w).add(k.y)); du.assign(doBrzegu(p.x.sub(k.x), C.x)); dv.assign(doBrzegu(p.y.sub(k.y), C.y)); uv.assign(p.sub(k).mul(C.xy)); odl.assign(abs(Y).div(40));
  }).ElseIf(rodz.lessThan(2.5), () => {      // promenada na koronie zapory
    const [zx, zg, za, zb] = U.zapad, p = z2(vec2(q.x.add(U.X0 - zx).div(za), q.y.sub(zg).div(zb))), f = z1(atan(p.y, p.x)); X.assign(f.sub(B.x).mul(3680)); Y.assign(length(vec2(p.x, max(p.y, 0))).sub(B.z).mul(3500));
    const s = z1(f.sub(B.x).div(B.y.sub(B.x)).mul(C.x)), v = z1(Y.div(B.w.sub(B.z).mul(3500)).mul(C.y)), k = z1(clamp(floor(s), 0, C.x.sub(1))), j = z1(clamp(floor(v), 0, C.y.sub(1))), dl = z1(B.y.sub(B.x).mul(3680).div(C.x)), sz = z1(B.w.sub(B.z).mul(3500).div(C.y));
    pole.assign(k.mul(C.y).add(j)); du.assign(doBrzegu(s.sub(k), dl)); dv.assign(doBrzegu(v.sub(j), sz)); uv.assign(vec2(s.sub(k).mul(dl), v.sub(j).mul(sz))); odl.assign(abs(Y).div(40));
  }).Else(() => {      // aleja parku i plac wieży
    const d = z2(q.sub(A.xy)), e = z2(q.sub(A.zw)), rw = z1(length(e)); a.assign(atan(d.y, d.x)); r.assign(length(d)); X.assign(a.mul(B.x)); Y.assign(r.sub(B.x)); const plac = step(rw, 137), s = z1(mix(fract(a.div(TAU)).mul(B.w), fract(atan(e.y, e.x).div(TAU)).mul(24), plac)), v = z1(mix(Y.add(B.y).div(B.y.mul(2).div(B.z)), rw.sub(63).div(24), plac)), k = z1(floor(s)), j = z1(clamp(floor(v), 0, mix(B.z.sub(1), 2, plac)));
    pole.assign(mix(k.mul(B.z).add(j), B.w.mul(B.z).add(k.mul(3)).add(j), plac)); const dl = z1(mix(r.mul(TAU).div(B.w), rw.mul(TAU / 24), plac)), sz = z1(mix(B.y.mul(2).div(B.z), 24, plac)); du.assign(doBrzegu(s.sub(k), dl)); dv.assign(doBrzegu(v.sub(j), sz)); uv.assign(vec2(s.sub(k).mul(dl), v.sub(j).mul(sz))); odl.assign(abs(Y).div(40));
  });
  const K = { X, Y, r, a, u, R, t, w, los: (n) => U.pola.element(uint(clamp(n, 0, LOSOW - 1).add(U.ile + .5))).x }, k = vec3(0).toVar(), ob = E.x; let g = null;
  OBRAZY.forEach((f, n) => { const cialo = () => { k.assign(f(K)); }; g = n ? n < OBRAZY.length - 1 ? g.ElseIf(ob.lessThan(n + .5), cialo) : g.Else(cialo) : If(ob.lessThan(.5), cialo); });
  // parkiet: pola mają własną jasność, a co takt inne pojedyncze pola biorą światło
  const P = vec4(0).toVar(); P.assign(U.pola.element(uint(pole.add(D.z).add(.5)))); const takt = t.div(2), fr = z1(fract(takt)), g7 = z1(gladko(.7, 1, fr)), bl = P.z.mul(g7.oneMinus()).add(P.w.mul(g7)).mul(E.y.oneMinus()).mul(mix(float(1), step(.18, u), D.w));
  k.mulAssign(P.x); k.assign(mix(k, mix(k.mul(2).add(.12), vec3(1.5, 1.2, .78), P.y), bl.mul(.72)));
  const zywa = E.y.oneMinus(), falaT = grzbiet(odl.div(3).sub(takt), .07, float(0)).mul(1.5); k.assign(mix(k, k.mul(.75).add(vec3(1, .90, .72).mul(falaT)), fala.mul(zywa)));
  const fa = fract(odl.sub(takt)); k.assign(mix(k, vec3(1, .42, .06).mul(gladko(0, .12, fa).mul(gladko(.30, .42, fa).oneMinus()).mul(1.5).add(.10)), alarm));
  return { barwa: z3(clamp(k, 0, 2.4)), brzeg: min(du, dv), uv, los: P.x, woda: E.z, cicha: E.y };
}

export function materialPodlog({ W, T, U, S, X0, tryby }) {
  const mat = new THREE.MeshBasicNodeMaterial(), wspolne = swiatloRingu(), cienB = cienMiasta(W), vP = varyingProperty('vec4', 'vPodlP'), vR = varyingProperty('vec4', 'vPodlR'), vS = varyingProperty('vec3', 'vPodlS'); mat.name = 'Palma Nova / podłogi świetlne'; void X0;
  mat.positionNode = Fn(() => {
    const a = attribute('podlP', 'vec4'), n = attribute('podlN', 'float'), P = z3(zagnij(W, vec3(a.x, a.y.negate().sub(2160), a.z.sub(419)))), ku = z3(W.oko.sub(P)), d = z1(length(ku)); vP.assign(vec4(a.xyz, a.w)); vR.assign(vec4(P.sub(W.oko), n)); vS.assign(widocznosc(wzgledemOka(W, P)));
    // podłoga leży pół metra nad gruntem: z daleka wysuwa się ku oku, żeby dalsze poziomy gruntu jej nie przebiły
    return P.add(ku.div(d).mul(d.mul(.0011).add(.3)));
  })();
  mat.colorNode = Fn(() => {
    const q = z2(vP.xy), qx = vec2(0).toVar(), qy = vec2(0).toVar(); qx.assign(dFdx(q)); qy.assign(dFdy(q));
    const rel = z3(vR.xyz), odl = z1(max(length(rel), 1)), V = z3(rel.div(odl).negate()), relS = z3(doSceny(W, rel)), wid = z3(clamp(vS, 0, 1)), dzien = z1(dzienZ(wid)), noc = z1(max(dzien.oneMinus(), W.noc)), nr = z1(floor(vR.w.add(.5))), N0 = vec3(0, 0, 1), cien = z1(cienB(rel.add(W.oko), N0)), sl = z3(wid.mul(cien).mul(trzy(SWIATLO.barwa)));
    // ślad piksela: dłuższa i krótsza oś; próbki rozkładają się wzdłuż dłuższej
    const lx = z1(length(qx)), ly = z1(length(qy)), os = z2(select(lx.greaterThan(ly), qx, qy)), dl = z1(max(lx, ly)), kr = z1(max(min(lx, ly), .05)), ile = z1(clamp(floor(dl.div(max(kr, 2.2)).add(.6)), 1, 5)), w = z1(max(kr, dl.div(ile)).mul(.75).add(.01));
    const pod = z1(U.E.element(int(nr)).z), f = fale(T, q, qx, qy, W.czas, float(.55)), sf = z2(f.s.mul(pod)), wz = z1(f.v), p = z2(q.add(sf.mul(9)).add(vec2(V.x.negate(), V.y).mul(2.3).mul(pod)));
    const suma = vec3(0).toVar(), brzeg = float(99).toVar(), uv = vec2(0).toVar(), losP = float(0).toVar(), opcje = { fala: tryby.fala.element(int(nr)).x, alarm: tryby.alarm };
    Loop(int(ile.add(.5)), ({ i }) => { const o = float(i).add(.5).div(ile).sub(.5), b = barwaPodlogi(U, nr, p.add(os.mul(o)), W.czas, w, opcje); suma.addAssign(b.barwa); brzeg.assign(min(brzeg, b.brzeg)); uv.assign(b.uv); losP.assign(b.los); });
    const sw = z3(suma.div(ile)), blisko = z1(gladko(2.4, .5, w)), fuga = z1(clamp(float(S.fuga).sub(brzeg).div(w).add(.5), 0, 1).mul(clamp(float(S.fuga * 2).div(w), 0, 1)));
    // szklane płyty 3 m nad diodami; z daleka zostaje ich średnie ściemnienie
    const pl = uv.div(S.plyta), sp = min(fract(pl), fract(pl).oneMinus()).mul(S.plyta), plyta = z1(mix(float(.05), clamp(float(.05).sub(min(sp.x, sp.y)).div(max(w, .02)).add(.5), 0, 1), blisko)), n = z1(mix(float(.5), fract(sin(dot(floor(pl), vec2(127.1, 311.7)).add(losP.mul(91))).mul(43758.5453)), blisko));
    const m = max(max(sw.x, max(sw.y, sw.z)), 1e-4), szklo = z3(clamp(sw.div(max(m, .85)).mul(.20).add(.014), 0, .4).mul(n.mul(.12).add(.92)).mul(plyta.mul(-.20).add(1)));
    const moc = mix(float(S.mocDnia), S.mocNocy, noc), ekran = z3(mix(sw.mul(min(float(BIEL_DNIA).div(m), 1)), sw, noc)), swieci = z3(ekran.mul(fuga.oneMinus()).mul(plyta.mul(-.45).add(1)).mul(n.mul(.20).add(.88)).mul(mix(float(.96), gladko(S.fuga, S.fuga + 2.2, brzeg).mul(.45).add(.55), blisko)).mul(moc));
    const N = z3(normalize(vec3(sf.x.negate(), sf.y, 1))), NS = z3(doSceny(W, N)), nv = z1(clamp(dot(N, V), .02, 1)), F = z1(pow(nv.oneMinus(), 5)), E = z3(natezenie({ W, N: N0, NS: vec3(0, 0, 1), relS, wid, dzien, cien, ao: float(1) })); E.addAssign(wspolne.walka(NS, relS));
    const Rk = z3(N.mul(nv.mul(2)).sub(V)), odb = z3(planetaWOdbiciu(relS, doSceny(W, Rk), float(.10)).add(vec3(.004, .005, .008))), H = normalize(V.add(W.slonce)), nh = max(dot(N, H), 0), blask = z1(pow(nh, mix(float(90), 700, blisko)).mul(mix(float(.5), 2.2, blisko)));
    // listwa z mosiądzu: ciepłe odbicie Słońca i otoczenia
    const mos = z3(vec3(.50, .34, .12).mul(E.mul(.75).add(odb.mul(1.6)).add(vec3(.10, .07, .04).mul(noc))).add(vec3(1, .72, .34).mul(sl).mul(pow(nh, 60)).mul(1.4)));
    const kolor = z3(mix(szklo.mul(E), mos, fuga).add(swieci).add(odb.mul(F.mul(.55).add(.035))).add(sl.mul(blask).mul(.05)));
    If(pod.greaterThan(.5), () => {      // trzy metry wody nad ekranem: barwy ciągną ku turkusowi, pola nie mają ostrych brzegów
      const ek = ekran.mul(gladko(0, 10, brzeg).mul(.35).add(.65)).mul(vec3(.42, .80, .86)).mul(moc), dno = mix(szklo, vec3(.02, .24, .30), .55), Fw = min(F.mul(.98).add(.02), .40), kaust = z1(f.drobne.sub(.5).abs().oneMinus().mul(.25).add(.80));
      const v2 = wz.mul(2).add(.0006), hs = vec2(H.x.negate(), H.y).div(max(H.z, .08)).sub(sf); kolor.assign(dno.mul(E).add(ek.mul(kaust)).mul(Fw.oneMinus()).add(odb.mul(Fw)).add(sl.mul(min(exp(dot(hs, hs).div(v2).negate()).div(v2.mul(Math.PI)).mul(.02 * .84 * Math.PI / 4).div(nv.mul(.8).add(.2)), 4))));
    });
    // rant: jasny kamień i cienka ciepła linia na samym brzegu
    const kraw = vP.w, rant = z1(clamp(float(1.7).sub(kraw).div(w).add(.5), 0, 1).mul(clamp(float(3.4).div(w), 0, 1)).mul(pod.oneMinus())), lin = z1(clamp(float(.45).sub(abs(kraw.sub(2.3))).div(w).add(.5), 0, 1).mul(clamp(float(.9).div(w), 0, 1)));
    kolor.assign(mix(kolor, vec3(.70, .64, .53).mul(E), rant)); kolor.addAssign(vec3(1, .62, .27).mul(lin.mul(noc.mul(1.5).add(.7)))); return vec4(max(kolor, vec3(0)), 1);
  })();
  mat.map = mat.alphaMap = null; mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -4; return mat;
}

/** Zapowiedź idzie wzdłuż kanału z prędkością okrętu: tylko jedna scena naraz ma jasną falę [m/s, m okna, s przerwy na końcu]. */
const SZTAFETA = Object.freeze({ v: 500, od: -2000, dl: 34000, okno: 1300 });

export async function wczytajPodlogi({ uklad, W }) {
  const { D, wzory } = await daneMorza(), X0 = uklad.X0, S = D.opis.stale, L = D.podlogi, dane = danePodlog(L, X0), U = wezlyPodlog(dane, S.zapad, X0), P = [], N = [], ix = []; let o = 0;
  L.forEach((q, nr) => { for (let i = 0; i < q.V.length; i += 4) { P.push(q.V[i] - X0, q.V[i + 1], q.V[i + 2], q.V[i + 3]); N.push(nr); } for (let i = 0; i < q.T.length; i += 3) ix.push(q.T[i] + o, q.T[i + 2] + o, q.T[i + 1] + o); o += q.V.length / 4; });
  const g = new THREE.BufferGeometry(), poz = Float32Array.from(P.filter((_, i) => i % 4 < 3)); g.setAttribute('position', new THREE.BufferAttribute(poz, 3)); g.setAttribute('podlP', new THREE.BufferAttribute(Float32Array.from(P), 4)); g.setAttribute('podlN', new THREE.BufferAttribute(Float32Array.from(N), 1)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(ix), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const falaT = L.map(() => new THREE.Vector4(0, 0, 0, 0)), tryby = { fala: uniformArray(falaT).setName('mbPodlogaFala'), alarm: uniform(0).setName('mbPodlogaAlarm').setGroup(renderGroup) };
  const m = new THREE.Mesh(g, materialPodlog({ W, T: wzory, U, S, X0, tryby })); m.name = 'RingStocznia:B:podlogi:ekrany'; m.renderOrder = 1.3; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false;
  const stan = { trojkaty: ix.length / 3, rysunki: 0, instancje: 1, alarm: 0 }; let alarm = 0, alarmCel = 0, poprz = NaN; const srodki = L.map((q) => (q.rodzaj === 'luk' ? 9900 : q.s[0]));
  return {
    siatki: [m], ekrany: [], kroki: [], stan, zasieg: 160000,
    /** Alarm w mieście: wszystkie podłogi przechodzą w bursztynowe strzałki do wyjść. */
    alarm(wl) { alarmCel = wl ? 1 : 0; },
    klatka(oko, czas, widok) {
      m.visible = !!widok.gotowe; stan.rysunki = m.visible ? 1 : 0; if (!m.visible) return;
      const t = czas % 3600, dt = Math.min(.1, Math.max(0, czas - poprz)) || 0; poprz = czas; alarm += Math.sign(alarmCel - alarm) * Math.min(Math.abs(alarmCel - alarm), dt / 1.5); tryby.alarm.value = stan.alarm = alarm;
      if (dane.ustawTakt(Math.floor(t / S.takt))) U.bufor.needsUpdate = true;
      const s = SZTAFETA.od + (czas * SZTAFETA.v) % SZTAFETA.dl; for (let i = 0; i < falaT.length; i++) { const d = Math.abs(srodki[i] - s) / (SZTAFETA.okno + (L[i].rodzaj === 'luk' ? 2600 : 0)); falaT[i].x = d < 1 ? 1 - d * d * (3 - 2 * d) : 0; }
    },
    dispose() { g.dispose(); m.material.dispose(); }
  };
}
