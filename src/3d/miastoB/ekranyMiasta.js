// PALMA NOVA: REKLAMY NA EKRANACH BUDOWLI (Koło, Most Złudzeń, „Wir”, korona zapory, „Manta”, dworzec, „Perła”, „Wachlarz”, opera, Brama Fal).
// Przejmuje arkusze z zestawu (`zestaw.ekrany`) i daje im prawdziwą treść w stylu propagandy ringu: plansza, godło, hasło krojem Terra Novy, szkło z diodami
// (`szybaEkranu`). Bez filmów. Jeden rysunek na wszystkie ekrany; treść: `PROGRAMY` i `PLANSZE` w src/data/reklamyMiastaB.js.
//
//   · Ekran nie ma własnej planszy, tylko metry `U` w stronę czytania. Plansze stoją jedna za drugą na taśmie i jadą przez wszystkie moduły budowli naraz.
//   · Szerokości liczą się w wysokościach ekranu (H), więc ta sama plansza jest na Kole (115 m) i na „Wachlarzu” (10 m).
//   · Wysokie ekrany (opera, Brama Fal) pokazują jedną planszę na raz i zmieniają ją ukośną zasłoną.
import * as THREE from 'three/webgpu';
import { Break, Fn, If, Loop, abs, atan, attribute, clamp, dot, exp, float, floor, fract, int, length, log2, max, min, mix, normalize, renderGroup, select, sin, step, texture, uniform, uniformArray, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { szybaEkranu } from '../propaganda/materialy.js';
import { loadTexture, zwolnijPoWyslaniu } from '../canvas2d.js';
import { doSceny } from './ramaB.js';
import { FARBY, PASY_OBRAZOW, PLANSZE, PROGRAMY, TLA } from '../../data/reklamyMiastaB.js';
import { IKONY, MARGINES, ZASIEG } from './hologramyNapisy.js';

const TAU = Math.PI * 2, z1 = (x) => { const v = float(0).toVar(); v.assign(x); return v; }, z2 = (x) => { const v = vec2(0).toVar(); v.assign(x); return v; }, z3 = (x) => { const v = vec3(0).toVar(); v.assign(x); return v; }, z4 = (x) => { const v = vec4(0).toVar(); v.assign(x); return v; };
const gladko = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(t.mul(-2).add(3)); }, los = (x) => fract(sin(float(x).mul(91.35)).mul(47453.5));
const linia = (a, g, px) => { const s = max(px, 1e-5), w = max(float(g), s.mul(.6)); return clamp(w.sub(abs(a)).div(s).add(.5), 0, 1).mul(clamp(float(g).div(w), .12, 1)); }, mniej = (a, b, px) => clamp(float(b).sub(a).div(max(px, 1e-5)).add(.5), 0, 1);
/** Układ planszy w wysokościach ekranu: ikona, odstęp, wersalik, oddech na końcu, długość kadru miasta (5:1 z planszy obrazów). */
export const UKLAD = Object.freeze({ ikona: .74, lewo: .34, odstep: .24, wersalik: .42, prawo: .62, kadr: 5, kadrObok: 4.3 });
/** Jasność szkła: jak ekrany ringu (`Propaganda3D`), w dzień o włos mocniej, bo laguna odbija więcej światła. */
const JASNOSC = Object.freeze({ noc: .80, dzien: 1.02 });
const NAZWY_FARB = Object.keys(FARBY), NAZWY_IKON = Object.keys(IKONY);

/** Wysokość arkusza: ile metrów przypada na całe V (mediana po trójkątach, także na wygiętych muszlach). */
export function wysokoscEkranu({ pos, uv, n }) {
  const L = []; for (let t = 0; t < n; t += 3) { const p = t * 3, q = t * 2, u1 = uv[q + 2] - uv[q], v1 = uv[q + 3] - uv[q + 1], u2 = uv[q + 4] - uv[q], v2 = uv[q + 5] - uv[q + 1], d = u1 * v2 - u2 * v1; if (Math.abs(d) < 1e-9) continue; let s = 0; for (let k = 0; k < 3; k++) s += (((pos[p + 6 + k] - pos[p + k]) * u1 - (pos[p + 3 + k] - pos[p + k]) * u2) / d) ** 2; L.push(Math.sqrt(s)); }
  return L.sort((a, b) => a - b)[L.length >> 1] || 60;
}

/** Tablica programów i plansz dla shadera: vec4 po kolei — programy (2 na program), plansze (3 na planszę), ikony, farby. `atlas` — z `zlozAtlasMiasta`. */
export function tabelaReklam(atlas) {
  const T = [], programy = PROGRAMY.map((p) => ({ ...p })), U = UKLAD, P = []; for (const p of programy) { p.od = P.length; let x = 0; for (const n of p.plansze) { const q = PLANSZE[n], N = atlas.napisy.get(q.t), blok = U.lewo + U.ikona + U.odstep + N.szer * U.wersalik + U.prawo, szer = blok + (q.tlo === 'obraz' ? U.kadrObok : 0); P.push({ q, N, x, szer, blok }); x += szer; } p.dl = x; p.ile = P.length - p.od; }
  const nP = programy.length * 2, nI = nP + P.length * 3, nF = nI + NAZWY_IKON.length; for (const p of programy) T.push([nP + p.od * 3, p.ile, p.dl, p.tryb === 'strony' ? 1 : 0], [p.co ?? 1, 0, 0, 0]);
  for (const { q, N, x, szer, blok } of P) T.push([x, szer, TLA[q.tlo], q.o ? PASY_OBRAZOW.indexOf(q.o) : 0], [N.u0, N.u1, N.v0, N.v1], [nI + NAZWY_IKON.indexOf(q.i), nF + NAZWY_FARB.indexOf(q.a), nF + NAZWY_FARB.indexOf(q.b), blok]);
  for (const n of NAZWY_IKON) { const o = atlas.ikony[n]; T.push([o.u0, o.u1, o.v0, o.v1]); } for (const n of NAZWY_FARB) T.push([...FARBY[n], 0]);
  return { dane: T.map((v) => new THREE.Vector4(...v)), programy };
}
/** Jedna siatka ze wszystkich arkuszy. `ekA` = [program, H, przesunięcie taśmy w H albo początek U, szerokość w H]. */
export function sklejReklamy(ekrany, programy) {
  const n = ekrany.reduce((s, e) => s + e.siatka.n, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), ek = new Float32Array(n * 4), licz = new Map(), opis = []; let o = 0;
  for (const e of ekrany) {
    const nr = programy.findIndex((p) => e.id.startsWith(p.wzor)), p = programy[Math.max(0, nr)], H = wysokoscEkranu(e.siatka), k = licz.get(p) ?? 0, wspolna = p.wzor === 'zapora'; licz.set(p, k + 1); p.H ??= H; const strony = p.tryb === 'strony', dl = e.u[1] - e.u[0];
    pos.set(e.siatka.pos, o * 3); nor.set(e.siatka.nor, o * 3); uv.set(e.siatka.uv, o * 2); for (let i = o; i < o + e.siatka.n; i++) { ek[i * 4] = Math.max(0, nr); ek[i * 4 + 1] = H; ek[i * 4 + 2] = strony ? e.u[0] : wspolna ? 0 : k * .381966 % 1 * p.dl; ek[i * 4 + 3] = strony ? dl / H : k; } opis.push({ id: e.id, nazwa: e.nazwa, program: nr, H }); o += e.siatka.n;
  }
  return { pos, nor, uv, ek, n, opis };
}

export function materialReklam({ W, U, atlas, rozmiar, obrazy, slonce }) {
  const mat = new THREE.MeshBasicNodeMaterial(); mat.name = 'Palma Nova / reklamy na ekranach'; const vE = varyingProperty('vec4', 'vReE'), vU = varyingProperty('vec2', 'vReU'), vP = varyingProperty('vec3', 'vReP'), vN = varyingProperty('vec3', 'vReN'), T = U.tab, t = U.czas, wiersz = (i) => T.element(int(i.add(.5)));
  mat.positionNode = Fn(() => { const p = z3(attribute('position', 'vec3')); vE.assign(attribute('ekA', 'vec4')); vU.assign(attribute('uv', 'vec2')); vP.assign(p.sub(W.oko)); vN.assign(attribute('normal', 'vec3')); return p; })();
  const znaki = texture(atlas, vec2(0)), kadry = obrazy ? texture(obrazy, vec2(0)) : null;
  /** Pole odległości okna `o` (u0, u1, v0, v1) w miejscu q (0…1, y w górę), w wysokościach wersalika; `s` — ślad piksela w tej samej mierze. */
  const pole = (o, q, s) => { const teksel = o.w.sub(o.z).mul(rozmiar.H).div(1 + MARGINES.dol + MARGINES.gora), lod = clamp(log2(max(teksel.mul(s), 1e-3)).sub(.3), 0, 5), w = step(0, q.x).mul(step(q.x, 1)).mul(step(0, q.y)).mul(step(q.y, 1)); return mix(float(ZASIEG), znaki.sample(vec2(mix(o.x, o.y, clamp(q.x, .002, .998)), mix(o.w, o.z, clamp(q.y, .004, .996)))).level(lod).r.oneMinus().sub(.5).mul(2 * ZASIEG), w); };
  const okH = 1 + MARGINES.dol + MARGINES.gora, farba = (d, s) => clamp(float(.5).sub(d.div(max(s, .012))), 0, 1);

  /** Tło planszy: `typ` z `TLA`, (x, y) w wysokościach ekranu, `os` — środek ikony, `px` — ślad piksela. */
  function tlo(typ, x, y, os, a, b, px, X0, szer, kadr) {
    const c = z3(a), jasny = z1(step(.30, a.y)), dod = z3(mix(b.mul(.16), b.mul(-.10), jasny)), cichnie = z1(gladko(.30, .06, px));      // na jasnej planszy wzór jest ciemniejszy, z daleka znika
    If(typ.lessThan(.5), () => {}).ElseIf(typ.lessThan(1.5), () => { const r = z1(length(vec2(x.sub(os.x), y.sub(os.y)))), k = z1(atan(y.sub(os.y), x.sub(os.x)).div(TAU).mul(20).add(t.mul(.035))), f = z1(fract(k).sub(.5).abs().sub(.25)), m = clamp(f.mul(r).mul(TAU / 20).div(max(px, .004)).add(.5), 0, 1); c.addAssign(dod.mul(1.5).mul(m).mul(exp(r.mul(-.42))).mul(cichnie));
    }).ElseIf(typ.lessThan(2.5), () => { const f = z1(fract(x.sub(y.sub(.5).abs().mul(.9)).div(.74).sub(t.mul(.12))).sub(.5).abs().sub(.25).mul(.74)); c.addAssign(dod.mul(clamp(f.div(max(px, .004)).add(.5), 0, 1)).mul(cichnie));
    }).ElseIf(typ.lessThan(3.5), () => { for (let i = 0; i < 4; i++) { const h = z1(sin(x.mul(1.7 + i * .55).add(t.mul(.35 + i * .10)).add(i * 1.9)).mul(.055).add(sin(x.mul(4.1 - i * .6).sub(t.mul(.28))).mul(.020)).add(.80 - i * .21)); c.assign(mix(c, mix(c, b, .055).add(vec3(0, .006, .010)), mniej(y, h, px))); c.addAssign(b.mul(linia(y.sub(h), .010, px)).mul(.34).mul(jasny.mul(-.8).add(1))); }
    }).ElseIf(typ.lessThan(4.5), () => { const f = z2(fract(vec2(x, y).div(vec2(.42, .5)).add(vec2(t.mul(.02), 0))).sub(.5).abs()), d = z1(f.x.add(f.y).sub(.5).abs().mul(.33)); c.addAssign(dod.mul(1.3).mul(linia(d, .016, px).add(mniej(f.x.add(f.y), .17, px.mul(3)).mul(.9))).mul(cichnie));
    }).ElseIf(typ.lessThan(5.5), () => { koncert(c, x, y, a, b, px);
    }).Else(() => { if (!kadry) return; const od = X0.add(szer).sub(UKLAD.kadr), q = z1(clamp(x.sub(od).div(UKLAD.kadr), 0, 1)), kol = z1(kadr.sub(floor(kadr.div(2)).mul(2))), rz = floor(kadr.div(2)), lod = z1(clamp(log2(max(px.mul(256), 1e-3)).sub(.35), 0, 5)), mar = z1(exp(lod.mul(.693)).div(1280).mul(.7).add(.03)), mx = z1(mix(mar, mar.oneMinus(), q)), my = z1(mix(mar.mul(5).min(.2), mar.mul(5).min(.2).oneMinus(), y.oneMinus())), z = kadry.sample(vec2(mx.add(sin(t.mul(.09).add(kadr)).mul(.018)).add(kol).mul(.5), my.add(rz).mul(.25))).level(lod).rgb; c.assign(mix(c, z.mul(1.06), gladko(X0.sub(.55), X0.add(.85), x)));
    });
    return c;
  }
  /** Scena koncertu: grzbiety dźwięku jeden za drugim na dole (tę część widać z kanału i z promenady), nad nimi tytuł, z podniebienia reflektory. x 0…1, y w szerokościach ekranu. */
  function koncert(c, x, y, a, b, px) {
    c.assign(mix(a.mul(.5), a.mul(1.9).add(b.mul(.07)), gladko(1.7, .3, y))); for (let i = 0; i < 4; i++) { const sr = .16 + i * .226, k = z1(x.sub(sr).sub(sin(t.mul(.23 + i * .05).add(i * 1.7)).mul(.30).mul(float(1.70).sub(y))).div(float(1.76).sub(y).mul(.085).add(.004))); c.addAssign(mix(b, vec3(1, .86, .62), .35).mul(exp(k.mul(k).negate())).mul(gladko(.10, 1.3, y)).mul(.40)); }
    Loop(11, ({ i }) => { const n = float(10).sub(float(i)), env = z1(exp(x.sub(.5).div(.25).mul(x.sub(.5).div(.25)).negate())), gl = z1(sin(x.mul(19).add(n.mul(2.1)).add(t.mul(1.05))).abs().mul(.55).add(sin(x.mul(43).sub(t.mul(1.6)).add(n.mul(3.7))).abs().mul(.30)).add(sin(x.mul(83).add(t.mul(2.1)).add(n)).abs().mul(.13))), h = z1(n.mul(.029).add(.035).add(env.mul(gl).mul(sin(t.mul(.8).sub(n.mul(.55))).mul(.030).add(.095)))), w = mniej(y, h, px); c.assign(mix(c, mix(a.mul(.35), a.mul(1.1).add(b.mul(.03)), n.div(10)), w)); c.addAssign(mix(b, vec3(1, .86, .62), n.div(12).oneMinus().mul(.6)).mul(linia(y.sub(h), .0036, px).mul(1.25).add(exp(y.sub(h).abs().mul(-60)).mul(.16)))); });
  }

  mat.colorNode = Fn(() => {
    const nr = z1(floor(vE.x.add(.5))), H = vE.y, rel = z3(vP), odl = z1(max(length(rel), 1)), Nm = z3(normalize(vN)), nv = z1(max(dot(Nm, rel).div(odl).negate(), .08)), mpp = z1(odl.mul(U.px).div(max(nv, .25))), px = z1(mpp.div(H)), p0 = z4(wiersz(nr.mul(2))), p1 = z4(wiersz(nr.mul(2).add(1))), c = vec3(0).toVar(), y = z1(clamp(vU.y, 0, 1));
    If(p0.w.lessThan(.5), () => {      // ── taśma plansz ──
      const L = p0.z, s = z1(vU.x.div(H).add(vE.z).add(U.fazy.element(int(nr.add(.5))).x)), x = z1(s.sub(floor(s.div(L)).mul(L))), i0 = z1(p0.x), ile = int(p0.y.add(.5)).toVar(); Loop({ start: int(1), end: ile, type: 'int', condition: '<' }, ({ i }) => { If(wiersz(p0.x.add(float(i).mul(3))).x.greaterThan(x), () => { Break(); }); i0.assign(p0.x.add(float(i).mul(3))); });
      const A = z4(wiersz(i0)), B = z4(wiersz(i0.add(1))), C = z4(wiersz(i0.add(2))), lx = z1(x.sub(A.x)), a = z3(wiersz(C.y).rgb), b = z3(wiersz(C.z).rgb), os = z2(vec2(UKLAD.lewo + UKLAD.ikona / 2, .5)), jasna = z1(step(.30, a.y));
      c.assign(tlo(A.z, lx, y, os, a, b, px, C.w, A.y.sub(C.w), A.w));
      const cap = UKLAD.wersalik, texW = B.y.sub(B.x).mul(rozmiar.W).div(B.w.sub(B.z).mul(rozmiar.H)).mul(okH), q = z2(vec2(lx.sub(UKLAD.lewo + UKLAD.ikona + UKLAD.odstep).div(cap).add(MARGINES.bok).div(texW), y.sub(.5 - cap / 2).div(cap).add(MARGINES.dol).div(okH))), st = z1(px.div(cap)), d = z1(pole(B, q, st)), zi = z4(wiersz(C.x)), qi = z2(vec2(lx.sub(os.x), y.sub(os.y)).div(UKLAD.ikona * 1.24).add(.5)), di = z1(pole(zi, qi, st)), tusz = vec3(.016, .040, .075), pismo = z3(mix(vec3(1, .90, .72), tusz, jasna));
      c.mulAssign(gladko(.0, .2, d).mul(.35).add(.65)); c.assign(mix(c, pismo, farba(d, st.mul(.9)))); c.assign(mix(c, mix(b.mul(1.15), mix(b.mul(.75), tusz, .35), jasna), farba(di, st.mul(.9))));
      const brzeg = min(lx, A.y.sub(lx)); c.assign(mix(c, vec3(1, .60, .18), max(linia(brzeg.sub(.030), .012, px), linia(min(y, y.oneMinus()).sub(.045), .011, px).mul(step(.03, brzeg)))));
    }).Else(() => {      // ── jedna plansza na cały wysoki ekran ──
      const A0 = vE.w, X = z1(vU.x.sub(vE.z).div(H).div(A0)), Y = z1(y.div(A0)), pxW = z1(px.div(A0)), cz = z1(t.div(p1.x)), k = z1(floor(cz)), f = z1(fract(cz).mul(p1.x)), zas = z1(gladko(0, 1.3, f)), prog = z1(X.mul(.55).add(y.mul(.45))), nowa = step(prog, zas), kt = z1(k.sub(nowa.oneMinus())), idx = z1(kt.sub(floor(kt.div(p0.y)).mul(p0.y))), i0 = z1(p0.x.add(floor(idx.add(.5)).mul(3)));
      const A = z4(wiersz(i0)), B = z4(wiersz(i0.add(1))), C = z4(wiersz(i0.add(2))), a = z3(wiersz(C.y).rgb), b = z3(wiersz(C.z).rgb), konc = z1(step(4.5, A.z).mul(step(A.z, 5.5))), wysE = z1(float(1).div(A0)), yT = z1(mix(wysE.mul(.40), .415, konc)), os = z2(vec2(.5, yT.add(.42))), sk = z1(mix(float(2.2), 1, konc)); c.assign(tlo(A.z, X.mul(sk), Y.mul(sk), os.mul(sk), a, b, pxW.mul(sk), float(9), float(9), A.w));
      const texW = B.y.sub(B.x).mul(rozmiar.W).div(B.w.sub(B.z).mul(rozmiar.H)).mul(okH), cap = z1(min(mix(float(.84), .74, konc).div(texW.sub(2 * MARGINES.bok)), .15)), q = z2(vec2(X.sub(.5).div(cap).div(texW).add(.5), Y.sub(yT).div(cap).add(MARGINES.dol).div(okH))), st = z1(pxW.div(cap)), d = z1(pole(B, q, st)), bokI = z1(mix(float(.46), .001, konc)), qi = z2(vec2(X.sub(.5), Y.sub(os.y)).div(bokI.mul(1.24)).add(.5)), di = z1(pole(z4(wiersz(C.x)), qi, pxW.div(bokI)));
      c.mulAssign(gladko(.0, .2, d).mul(.35).add(.65)); c.assign(mix(c, vec3(1, .90, .72), farba(d, st.mul(.9)))); c.assign(mix(c, b.mul(1.1), farba(di, pxW.div(bokI)).mul(konc.oneMinus()))); c.assign(mix(c, b, linia(Y.sub(yT.sub(cap.mul(.55))), .005, pxW).mul(mniej(abs(X.sub(.5)), .30, pxW))));
      c.addAssign(vec3(1, .80, .45).mul(exp(prog.sub(zas).abs().mul(-60))).mul(gladko(1.4, .9, f)));
    });
    const Ns = z3(doSceny(W, Nm)), V = z3(doSceny(W, rel.div(odl).negate())), raster = clamp(H.mul(.011), .12, 1.05), panel = z1(select(H.greaterThan(200), 36, H.div(3))), { barwa } = szybaEkranu({ c, metry: z2(vec2(vU.x, vU.y.mul(H))), mpp, raster, panel, N: Ns, V, U: { noc: U.moc.x, dzien: U.moc.y, slonce } }); void los; return vec4(barwa, 1);
  })();
  Object.assign(mat, { toneMapped: false, fog: false, lights: false, map: null, alphaMap: null }); return mat;
}

/** Plansza kadrów miasta; bez pliku (testy, brak sieci) ekrany mają same plansze malowane. */
export const wczytajKadry = (anizotropia = 4) => new Promise((ok) => { if (typeof createImageBitmap !== 'function') return ok(null); const t = loadTexture(new URL('../../../assets/terra-nova/miasto-b/reklamy.webp', import.meta.url).href, () => { Object.assign(t, { name: 'Palma Nova reklamy', colorSpace: THREE.SRGBColorSpace, flipY: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: anizotropia, needsUpdate: true }); zwolnijPoWyslaniu?.(t); ok(t); }, () => ok(null)); });

/** `ekrany` — z zestawu, `atlas` i `tekstura` — napisy wspólne z hologramami. Bez ekranów → null. */
export async function utworzReklamy({ ekrany, atlas, tekstura, W, slonce, obrazy = null }) {
  if (!ekrany?.length) return null; const { dane, programy } = tabelaReklam(atlas), S = sklejReklamy(ekrany, programy), fazyV = programy.map(() => new THREE.Vector4(0, 0, 0, 0)), u = (v, n) => uniform(v).setName('mbReklama' + n).setGroup(renderGroup);
  const U = { tab: uniformArray(dane, 'vec4').setName('mbReklamaTab'), fazy: uniformArray(fazyV, 'vec4').setName('mbReklamaFazy'), czas: u(0, 'Czas'), px: u(.00086, 'Px'), moc: u(new THREE.Vector2(JASNOSC.noc, JASNOSC.dzien), 'Moc') };
  const g = new THREE.BufferGeometry(); for (const [k, a, w] of [['position', S.pos, 3], ['normal', S.nor, 3], ['uv', S.uv, 2], ['ekA', S.ek, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, w)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const m = new THREE.Mesh(g, materialReklam({ W, U, atlas: tekstura, rozmiar: { W: atlas.W, H: atlas.H }, obrazy, slonce })); m.name = 'RingStocznia:B:hologramy:ekrany'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = .05;
  return { siatka: m, uniformy: U, programy, opis: S.opis, trojkaty: S.n / 3, pamiec: S.pos.byteLength * 2 + S.uv.byteLength + S.ek.byteLength,
    klatka(t, px) { U.czas.value = t; U.px.value = px; for (let i = 0; i < programy.length; i++) { const p = programy[i]; fazyV[i].x = p.tempo && p.H ? t * p.tempo / p.H % p.dl : 0; } },
    dispose() { g.dispose(); m.material.dispose(); obrazy?.dispose?.(); } };
}
