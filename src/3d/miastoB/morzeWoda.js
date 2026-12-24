// PALMA NOVA: WODA. Laguna, lustra palmy i czarna woda dna Zapadliska jako funkcje TSL (`woda`, `wodaDna`), które woła materiał gruntu
// (`grunt.js`). Całość morza składa `laguna.js`. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Morze”.
//
// WODA. Niebo nad ringiem jest czarne, więc zwykła woda byłaby czarna. Barwę daje jasne dno i toń (`toń`), a odbicie ma sufit 40%:
//   · dno czyta się w miejscu, w które trafia promień załamany w głębokości toni, więc z bliska widać, że leży niżej niż lustro;
//   · fale to trzy skale jednego wzoru; to, czego piksel nie rozróżnia, przechodzi z nachyleń w chropowatość, więc z 6 km nic nie migocze;
//   · w lustrze są: planeta, Słońce, wzgórza (krótki marsz po mapie wysokości), słupy świateł dominant i Welonu.
import { If, Loop, clamp, dot, exp, float, floor, int, ivec2, length, max, min, mix, normalize, pow, select, sin, sqrt, step, texture, uniformArray, vec2, vec3 } from 'three/tsl';
import { Vector4 } from 'three/webgpu';
import { planetaWOdbiciu } from '../tor21/materialToru.js';
import { OCZEK, SKALA_KWADRATU, SKALA_NACHYLENIA } from './morzeTekstury.js';
import { doSceny } from './ramaB.js';
import { gladko, trzy, z1, z2, z3 } from './morzeSwiatlo.js';

/** Strojenie wody: nachylenie fal trzech skal, okres wzoru [m], prędkość [m/s], sufit odbicia, moc nocnych płycizn. */
export const WODA = Object.freeze({ fale: [[430, .020, 6.5], [101, .034, 3.4], [23, .050, 1.7]], sufit: .40, blask: 5, noc: [.10, .55, .12], dzien: .05 });
/** Barwy toni w miarę odległości od brzegu (`d` przeliczone jak w projekcie): koral, turkus, szafir, granat. */
const TON = [[.50, .74, .60], [.105, .58, .53], [.020, .33, .395], [.008, .150, .270], [.005, .078, .180]];

const _obrot = (a) => [Math.cos(a), Math.sin(a)];
/** Szum o ziarnie `okres` metrów, średnia 0,5: dwie próbki tego samego wzoru pod różnym kątem, więc okres tekstury nie rzuca się w oczy. */
export function szumPlanu(T, kanal, q, qx, qy, okres) {
  const b = okres * OCZEK, [c, s] = _obrot(.71), t = texture(T.szum, vec2(0)), pr = (v, d, e) => t.sample(v).grad(d, e)[kanal];
  const o = (v) => vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c))).mul(.79);
  return pr(q.div(b), qx.div(b), qy.div(b)).add(pr(o(q).div(b).add(.37), o(qx).div(b), o(qy).div(b))).sub(1).mul(.72).add(.5);
}
/** Nachylenia fal w planie (x, g), ich nierozróżniona wariancja i wysokość drobnej fali. */
export function fale(T, q, qx, qy, czas, sila) {
  const s = vec2(0).toVar(), v = float(.0005).toVar(), drobne = float(.5).toVar(), t = texture(T.fale, vec2(0));
  WODA.fale.forEach(([P, sig, pred], i) => {
    for (const [kat, sk, zn] of [[.35 + i * 1.1, 1, 1], [2.05 + i * .9, .83, -1]]) {
      const [c, d] = _obrot(kat), o = (a) => vec2(a.x.mul(c).add(a.y.mul(d)), a.y.mul(c).sub(a.x.mul(d))).mul(sk / P), u = o(q).add(vec2(czas.mul(pred * zn / P), czas.mul(pred * .21 / P)));
      const w = t.sample(u).grad(o(qx), o(qy)).toVar(), n = w.xy.sub(.5).div(SKALA_NACHYLENIA).toVar();
      s.addAssign(vec2(n.x.mul(c).sub(n.y.mul(d)), n.x.mul(d).add(n.y.mul(c))).mul(sig * .7071)); v.addAssign(max(w.b.mul(SKALA_KWADRATU).sub(dot(n, n)), 0).mul(sig * sig * .25)); if (i === 2) drobne.addAssign(w.a.sub(.5).mul(.7));
    }
  });
  return { s: s.mul(sila), v: v.mul(sila.mul(sila)).add(.0004), drobne };
}

/** Kolumny, które widać w lustrze: [x, g, promień, h od, h do, barwa dnia, barwa nocy]. Wymiary brył ze stylu, miejsca z `uklad.json`. */
const BRYLY = { manta: [330, 30, 420, 0], lodzik: [120, 14, 540, 0], perla: [170, 30, 560, 0], wir: [190, 40, 910, 0], zagiel: [150, 662, 1830, 0], cien: [55, 22, 760, 1], meduza: [130, 40, 340, 2], wachlarz: [260, 40, 1500, 0], grzywacz: [200, 30, 390, 0] };
const RODZAJE = [[[.62, .58, .50], [.60, .40, .20]], [[.022, .020, .022], [.05, .02, .02]], [[.30, .62, .62], [.10, .55, .55]], [[.78, .86, .90], [.10, .16, .20]]];
export function slupyOdbic(uklad) {
  const w = []; for (const q of uklad.dane.jedyne) { const b = BRYLY[q.id]; if (b) w.push([q.x, q.g, b[0], b[1], b[2], b[3]]); }
  const [px, pg] = uklad.dane.palma.szczyt; w.push([px + 700, pg + 3720, 300, 1400, 7100, 3]);      // Welon: nad wzgórzami za palmą
  return w;
}
export function utworzOdbicia(uklad) {
  const S = slupyOdbic(uklad), a = [], b = []; for (const [x, g, r, h0, h1, k] of S) { a.push(new Vector4(x - uklad.X0, g, r, k)); b.push(new Vector4(h0, h1, 0, 0)); }
  return { ile: S.length, a: uniformArray(a).setName('mbSlupyA'), b: uniformArray(b).setName('mbSlupyB') };
}

/**
 * Barwa wody w pikselu. `q` — miejsce w planie (x − X0, g), `qx`, `qy` — jego pochodne, `h` — wysokość lustra, `V` — do oka (rama), `odl` [m],
 * `d` — metry od brzegu w głąb wody, `bas` 0…1 — płytkie lustro palmy albo basenu, `E` — światło na płaskiej powierzchni, `sl` — samo Słońce
 * (widoczność × cień), `noc` 0…1, `n1`, `n2`, `n3` — szumy miejsca, `mapaWys` — mapa wysokości gruntu { t, x0, g0, krok, nx, ny }.
 */
export function woda({ W, T, O, q, qx, qy, w, h, V, relS, odl, d, bas, E, sl, noc, mapaWys, slad = null }) {
  const f = fale(T, q, qx, qy, W.czas, gladko(2, 160, d).mul(.7).add(.3)), s = z2(f.s), wariancja = z1(f.v), N = z3(normalize(vec3(s.x.negate(), s.y, 1))), nv = z1(clamp(dot(N, V), .02, 1));
  // ── Toń ──
  // promień po załamaniu schodzi w głąb: dno widać przesunięte, a fala je marszczy
  const glebia = z1(float(1).add(exp(d.div(-140)).oneMinus().mul(24)).mul(bas.mul(-.72).add(1))), Vh = V.xy.div(max(length(V), .001)), zal = z2(vec2(Vh.x.negate(), Vh.y).mul(glebia).div(sqrt(max(float(1.777).sub(dot(Vh, Vh)), .3))).add(s.mul(glebia).mul(.9)));
  const p = z2(q.add(zal)), n1 = z1(szumPlanu(T, 'x', p, qx, qy, 640)), n2 = z1(szumPlanu(T, 'y', p, qx, qy, 110)), n3 = z1(szumPlanu(T, 'z', p, qx, qy, 26));
  const dd0 = z1(d.mul(n1.mul(.7).add(.62)).add(n2.sub(.5).mul(30))), dd = z1(max(mix(dd0, min(dd0.mul(1.5), 118).add(n1.sub(.4).mul(46)), bas), 0));
  const ton = z3(mix(trzy(TON[0]), trzy(TON[1]), gladko(2, 34, dd))); ton.assign(mix(ton, trzy(TON[2]), gladko(40, 210, dd))); ton.assign(mix(ton, trzy(TON[3]), gladko(180, 620, dd))); ton.assign(mix(ton, trzy(TON[4]), gladko(700, 1900, dd)));
  const rafa = gladko(.545, .70, szumPlanu(T, 'x', p.mul(1.52).add(vec2(70, 20)), qx.mul(1.52), qy.mul(1.52), 640)).mul(gladko(90, 260, dd)).mul(bas.oneMinus()); ton.assign(mix(ton, vec3(.030, .34, .40), rafa.mul(.27)));
  const trawy = gladko(.56, .68, n2).mul(gladko(14, 60, dd)).mul(gladko(700, 300, dd)); ton.assign(mix(ton, vec3(.016, .150, .170), trawy.mul(.42))); ton.mulAssign(n2.mul(.18).add(.92));
  // na płyciźnie dno jest z piasku i ma ruchomą siatkę światła
  const plytko = z1(gladko(70, 6, dd).mul(gladko(9, 1.2, w))), siatka = z1(texture(T.fale, vec2(0)).sample(p.div(31).add(W.czas.mul(.021))).grad(qx.div(31), qy.div(31)).a.add(texture(T.fale, vec2(0)).sample(p.yx.div(37).sub(W.czas.mul(.017))).grad(qx.yx.div(37), qy.yx.div(37)).a).sub(1).abs());
  ton.mulAssign(gladko(.16, .0, siatka).mul(.55).mul(plytko).mul(noc.oneMinus().mul(.8).add(.2)).add(n3.sub(.5).mul(.35).mul(plytko)).add(1));
  // ── Piana przy brzegu: ruchoma krawędź i dwie linie, które idą do brzegu ──
  const faza = z1(W.czas.mul(.55).add(n1.mul(23))), przyboj = z1(d.add(n3.sub(.5).mul(9)).add(sin(faza).mul(1.7)).add(1)), linia = z1(d.div(19).add(W.czas.mul(.075)).add(n2.mul(2.4))), pasmo = z1(gladko(.0, .10, linia.fract()).mul(gladko(.34, .10, linia.fract())).mul(gladko(44, 9, d)).mul(gladko(.42, .60, n3)));
  const piana = z1(max(gladko(7.5, 1.2, przyboj).mul(.88), pasmo.mul(.5)).mul(gladko(.3, .1, bas).mul(.75).add(.25)).mul(gladko(60, 14, w.mul(2)))); if (slad) piana.assign(max(piana, slad));
  const swiatlo = z3(E.add(WODA.dzien).add(bas.mul(.06))), kolor = z3(mix(ton, vec3(.80, .84, .82), piana).mul(swiatlo));
  // nocą płycizny świecą od dna: z góry widać linię brzegu, liście i wyspy
  kolor.addAssign(ton.mul(noc).mul(gladko(420, 20, dd).mul(bas.mul(-.8).add(1)).mul(WODA.noc[1]).add(WODA.noc[0]).add(bas.mul(WODA.noc[2]))));
  // ── Odbicie ──
  const F = z1(min(pow(nv.oneMinus(), 5).mul(.98).div(wariancja.mul(26).add(1)).add(.02), WODA.sufit).mul(piana.oneMinus())), R = z3(N.mul(nv.mul(2)).sub(V)); R.z.assign(max(R.z, .015));
  const odb = z3(vec3(.0035, .0045, .007).add(planetaWOdbiciu(relS, normalize(doSceny(W, R)), sqrt(wariancja).mul(1.6).add(.03))));
  If(F.greaterThan(.03), () => {
    const Rh = z1(max(length(R.xy), .02)), kier = z2(vec2(R.x, R.y.negate()).div(Rh)), wznos = z1(R.z.div(Rh)), rozmycie = z1(sqrt(wariancja).mul(2).add(.02)), zaslona = float(0).toVar();
    const M = mapaWys, wys = texture(M.t);
    Loop(int(6), ({ i }) => {      // wzgórza i wyspy: sześć kroków, każdy dwa razy dalej
      const krok = z1(pow(2.15, float(i)).mul(130)), m = z2(q.add(kier.mul(krok))), ij = ivec2(clamp(floor(vec2(m.x.sub(M.x0), m.y.sub(M.g0)).div(M.krok).add(.5)), vec2(0), vec2(M.nx - 1, M.ny - 1)));
      const nad = wys.load(ij).r.sub(h).sub(krok.mul(wznos)); zaslona.assign(max(zaslona, gladko(-.5, .5, nad.div(krok.mul(rozmycie).add(4)))));
    });
    odb.assign(mix(odb, vec3(.040, .075, .030).mul(E.mul(.9)).add(vec3(.010, .008, .005).mul(noc)), zaslona));
    Loop(O.ile, ({ i }) => {      // budowle: smuga pod każdą dominantą, tym dłuższa, im większa fala
      const A = O.a.element(i).toVar(), B = O.b.element(i).toVar(), c = z2(A.xy.sub(q)), wzdluz = z1(dot(c, kier)), bok = z1(c.x.mul(kier.y).sub(c.y.mul(kier.x)).abs());
      If(wzdluz.greaterThan(20).and(bok.lessThan(A.z.mul(2).add(wzdluz.mul(.35)))), () => {
        const hr = h.add(wzdluz.mul(wznos)), szer = A.z.add(wzdluz.mul(rozmycie).mul(.55)), m = wzdluz.mul(rozmycie).mul(1.7).add(20), moc = gladko(1.0, .35, bok.div(szer)).mul(min(A.z.div(szer).mul(1.25), 1)).mul(clamp(hr.sub(B.x).div(m).add(.5), 0, 1)).mul(clamp(B.y.sub(hr).div(m).add(.5), 0, 1));
        const k = A.w, wybor = (n) => { const r = RODZAJE.map((v) => trzy(v[n])); return select(k.lessThan(.5), r[0], select(k.lessThan(1.5), r[1], select(k.lessThan(2.5), r[2], r[3]))); };
        odb.assign(mix(odb, wybor(0).mul(E).mul(.85).add(wybor(1).mul(noc.mul(.8).add(.05))), moc.mul(.85)));
      });
    });
  });
  kolor.assign(kolor.mul(F.oneMinus()).add(odb.mul(F)));
  // Słońce na wodzie: rozkład nachyleń Gaussa; z daleka wariancja rośnie i zostaje szeroka, spokojna ścieżka
  const H = z3(normalize(V.add(W.slonce))), sh = vec2(H.x.negate(), H.y).div(max(H.z, .08)), dh = z2(sh.sub(s)), var2 = z1(wariancja.mul(2).add(.0006)), D = exp(dot(dh, dh).div(var2).negate()).div(var2.mul(Math.PI)), Fs = pow(clamp(dot(V, H), 0, 1).oneMinus(), 5).mul(.98).add(.02);
  kolor.addAssign(sl.mul(min(D.mul(Fs).mul(.84 * Math.PI / 4).div(nv.mul(.8).add(.2)), WODA.blask)).mul(step(.02, W.slonce.z)).mul(piana.oneMinus()));
  return kolor;
}
/** Czarna woda na dnie Zapadliska: olejista, prawie bez toni, w lustrze mury z rzędami świateł w barwie swojego piętra. */
export function wodaDna({ W, T, q, qx, qy, V, E, sl, zapad, X0 }) {
  const f = fale(T, q, qx, qy, W.czas.mul(.6), float(.55)), s = z2(f.s), wariancja = z1(f.v.add(.0004)), N = z3(normalize(vec3(s.x.negate(), s.y, 1))), nv = z1(clamp(dot(N, V), .02, 1)), R = z3(N.mul(nv.mul(2)).sub(V)); R.z.assign(max(R.z, .02));
  const olej = z1(szumPlanu(T, 'x', q, qx, qy, 210)), kolor = z3(vec3(.010, .022, .030).mul(E.mul(.8).add(.35)).add(vec3(.012, .009, .014).mul(gladko(.52, .66, olej))));
  // promień odbity trafia w eliptyczny mur: q0 — promień względny lustra, dalej półki w stałych odstępach
  const Rh = z1(max(length(R.xy), .02)), k = z2(vec2(R.x, R.y.negate()).div(Rh)), [zx, zg, a, b] = zapad, P = z2(vec2(q.x.add(X0 - zx).div(a), q.y.sub(zg).div(b))), K = z2(vec2(k.x.div(a), k.y.div(b))), A = z1(dot(K, K)), B = z1(dot(P, K)), odb = z3(vec3(.004, .005, .008)), rozm = z1(sqrt(wariancja).mul(1.8).add(.015)), wzn = z1(R.z.div(Rh)), juz = float(1).toVar();
  [[.505, -2151, -1640, [1, .10, .42], .30], [.67, -1640, -1100, [1, .40, .12], .24], [.83, -1100, -560, [1, .60, .26], .20], [1.0, -560, 26, [1, .72, .40], .16]].forEach(([r, h0, h1, c, moc]) => {
    const t = z1(B.negate().add(sqrt(max(B.mul(B).sub(A.mul(dot(P, P).sub(r * r))), 0))).div(A)), hh = z1(wzn.mul(t).sub(2151)), m = z1(t.mul(rozm).add(6)), jest = z1(clamp(hh.sub(h0).div(m).add(.5), 0, 1).mul(clamp(float(h1).sub(hh).div(m).add(.5), 0, 1)).mul(juz).mul(gladko(-420, -120, q.y.add(k.y.mul(t)))));
    const rzad = z1(pasMiekki(hh, 33, m)), lina = gladko(1, 0, hh.sub(h1 - 9).abs().div(m.add(9))).mul(9).div(m.add(9)); odb.addAssign(trzy(c).mul(rzad.mul(moc).add(lina.mul(1.6))).mul(jest)); juz.mulAssign(jest.mul(.9).oneMinus());
  });
  const F = z1(min(pow(nv.oneMinus(), 5).mul(.9).add(.05), .62)); kolor.assign(kolor.mul(F.oneMinus()).add(odb.mul(F)));
  const H = z3(normalize(V.add(W.slonce))), dh = z2(vec2(H.x.negate(), H.y).div(max(H.z, .08)).sub(s)), v2 = z1(wariancja.mul(2).add(.0006)); kolor.addAssign(sl.mul(min(exp(dot(dh, dh).div(v2).negate()).div(v2.mul(Math.PI)).mul(.03), 3)));
  return kolor;
}
const pasMiekki = (x, okres, m) => mix(gladko(.18, .42, x.div(okres).fract().sub(.5).abs()), float(.42), gladko(.25, .9, m.div(okres)));
