// Budowa miasta — STADIONY (umowa tn-1): widownia na trybunach i na płycie oraz ekrany, które zależą od wydarzenia.
//
// Trybuna w modelu to gładka pochylnia. Ludzi, krzesełka, stopnie, schody i wyjścia liczy piksel: promień idzie po oczkach
// (miejsce × rząd) i szuka osoby (tułów i głowa jako elipsoidy). Dlatego tłum ma głębię z każdej strony, a stadion na 200 tysięcy
// miejsc kosztuje kilkaset trójkątów. Z daleka oczka przechodzą w plamy barw o wielkości piksela, więc tłum nie migocze.
//
//  - STAN EGZEMPLARZA siedzi w rekordzie partii: `iBmC.y` (budowle osobne nie są gięte, więc pole było wolne) =
//    scena + 8 × frekwencja 0–255, `iBmB.z` = dach 0–1 (poza drukiem). Pakuje `poleStanu`, rozpakowuje `scenaTn`.
//  - SCENY (`SCENY`, numery 0–3 jak pole `wydarzenie` imprez w `rozrywkaLiczby.js`): światło widowni, barwy kibiców i treść ekranów.
//  - Pole siedzi w roli `ekran` jako rodzaj 4–9 (`par.z`): 4 trybuna (par = miejsc dookoła, rzędów), 5 widownia stojąca na płycie,
//    6 banda, 7 tablica, 8 ekran od ulicy, 9 pierścień nad sceną; kasyna: 10 biegnące żarówki, 11 bębny automatu z kolorami kart.
//    Numery ról się nie zmieniają.
//  - ŚWIATŁO widowni jest nocne: za dnia świeci słońce. Emisja zostaje pod progiem bloomu poza pojedynczymi światełkami.
import {
  Break, If, Loop, abs, atan, clamp, cos, dFdx, dFdy, dot, float, floor, fract, fwidth, length, log2, max, min, mix, normalView, positionView, sin, smoothstep, sqrt, step, vec2, vec3
} from 'three/tsl';

export const SCENY = Object.freeze(['pusty', 'mecz', 'koncert', 'gala', 'tor', 'festyn']);
/** Rodzaj pola roli `ekran` (par.z). */
export const POLE = Object.freeze({ trybuna: 4, plyta: 5, banda: 6, tablica: 7, front: 8, pierscien: 9, zarowki: 10, bebny: 11 });
export const WIDOWNIA = Object.freeze({
  // płaszczyzna pola nad stopniami [m]; te same liczby ma model (`czesci.py`: GLOWA, GLOWA_PLYTY)
  glowa: 1.5, glowaPlyty: 1.75, sektor: 24, kroki: 9,
  /** Barwy ubrań (liniowo) i ich udziały. */
  ubrania: [[0.62, 0.60, 0.55], [0.46, 0.44, 0.40], [0.07, 0.34, 0.38], [0.035, 0.09, 0.19], [0.11, 0.115, 0.14], [0.56, 0.36, 0.10], [0.48, 0.10, 0.07], [0.22, 0.27, 0.32]],
  udzialy: [0.22, 0.15, 0.16, 0.16, 0.13, 0.07, 0.05, 0.06],
  gospodarze: [0.055, 0.36, 0.40], goscie: [0.60, 0.17, 0.05], kibicow: 0.42,
  krzeslo: [0.042, 0.165, 0.185], stopien: [0.21, 0.205, 0.195], schody: [0.42, 0.405, 0.375],
  /** Światło widowni nocą według sceny (mnożnik barwy). */
  noc: { pusty: [0.012, 0.014, 0.018], mecz: [0.50, 0.53, 0.56], gala: [0.36, 0.27, 0.165], tor: [0.10, 0.17, 0.21], festyn: [0.34, 0.26, 0.17] }
});
/** Nocna moc ekranów stadionu względem ekranów handlu: duże powierzchnie, więc ciemniej. */
export const EKRANY_STADIONU = Object.freeze({ moc: 0.62, spoczynek: 0.30 });

/** Stan do rekordu partii: { scena: nazwa albo numer, frekwencja 0–1 } → liczba dla `iBmC.y`. */
export function poleStanu({ scena = 0, frekwencja = 0 } = {}) {
  const nr = typeof scena === 'string' ? Math.max(0, SCENY.indexOf(scena)) : scena | 0;
  return (nr & 7) + 8 * Math.round(Math.min(1, Math.max(0, frekwencja)) * 255);
}
/** Dach [s czasu miasta]: pełny przejazd; `ludzie` — w tyle s zapełniają się albo pustoszeją całe trybuny. */
export const DACH_STADIONU = Object.freeze({ s: 5, ludzie: 3, odczyt: 30 });
const STADION = /^stadion-/;
/**
 * Stadiony miasta: obraz idzie za rozgrywką bez przeskoków. Gdy nic się nie dzieje, dach jest zamknięty; murawa i scena zmieniają się pod
 * nim, a otwarcie dachu zapowiada imprezę. Po imprezie ludzie wychodzą, dach się zamyka i dopiero wtedy scena znika.
 *  - `stan(id)` → { wydarzenie, zapelnienie } (`stanStadionu` z `rozrywkaImprezy.js`), pytany co `odczyt` klatek,
 *  - `ustaw(id, { scena, frekwencja, dach })` — tylko przy zmianie (obiekt jest wspólny, nie zapamiętuj go),
 *  - `wBudowie(id)` — trwa druk: stadion czeka otwarty i pusty.
 */
export function utworzStadiony({ stan, ustaw, wBudowie = () => false }) {
  const M = new Map(), reczne = new Map(), W = { scena: 0, frekwencja: 0, dach: 0 }; let licznik = 0;
  const wyslij = (id, q) => {
    const f = Math.round(q.F * 255), d = Math.round(q.D * 240); if (f === q.f && d === q.d && q.S === q.s) return false;
    const ruch = d !== q.d; q.f = f; q.d = d; q.s = q.S; W.scena = q.S; W.frekwencja = f / 255; W.dach = d / 240; ustaw(id, W); return ruch;
  };
  return {
    /** Krok o `dt` s czasu miasta; zwraca true, gdy jakiś dach się ruszył (cień do odświeżenia). */
    krok(dt, budowle) {
      let ruch = false; const pytaj = --licznik <= 0; if (pytaj) licznik = DACH_STADIONU.odczyt;
      for (const b of budowle) {
        if (!STADION.test(b.rodzaj) || reczne.has(b.id)) continue;
        let q = M.get(b.id); const nowy = !q; if (nowy) { q = { S: 0, F: 0, D: 0, cel: 0, tlum: 0, s: -1, f: -1, d: -1 }; M.set(b.id, q); }
        if (wBudowie(b.id)) { q.S = q.cel = 0; q.F = q.tlum = q.D = 0; ruch = wyslij(b.id, q) || ruch; continue; }
        if (pytaj || nowy) { const g = stan(b.id); q.cel = g?.wydarzenie || 0; q.tlum = g?.zapelnienie || 0; if (nowy) { q.S = q.cel; q.F = q.tlum; } }
        const zmiana = q.S !== q.cel, dF = dt / DACH_STADIONU.ludzie, dD = dt / DACH_STADIONU.s, tlum = zmiana || !q.S ? 0 : q.tlum, dach = zmiana || !q.S ? 1 : 0;
        q.F += Math.max(-dF, Math.min(dF, tlum - q.F));
        if (dach === 0 || q.F < 0.02) q.D += Math.max(-dD, Math.min(dD, dach - q.D));   // najpierw wychodzą ludzie, potem jedzie dach
        if (zmiana && q.D >= 1) q.S = q.cel;
        ruch = wyslij(b.id, q) || ruch;
      }
      return ruch;
    },
    /** Ręczny stan jednego stadionu (zrzuty, próby); null — z powrotem za rozgrywką. */
    recznie(id, st) { M.delete(id); if (!st) { reczne.delete(id); return; } reczne.set(id, true); ustaw(id, st); }
  };
}
/** Stan z rekordu w shaderze: { scena, frekwencja } (węzły). */
export const scenaTn = (pole) => { const s = pole.sub(floor(pole.div(8.0)).mul(8.0)); return { scena: s, frekwencja: floor(pole.div(8.0)).div(255.0) }; };

// zmienna o typie ze stałej (pułapka 40): przecina rekurencję typów i ustala miejsce obliczenia
const f1 = (e) => { const v = float(0.0).toVar(); v.assign(e); return v; };
const f3 = (e) => { const v = vec3(0.0).toVar(); v.assign(e); return v; };
const hasz33 = (p) => {
  const p3 = f3(fract(p.mul(vec3(0.1031, 0.1030, 0.0973))));
  const q = f3(p3.add(dot(p3, p3.yxz.add(33.33))));
  return fract(q.xxy.add(q.yxx).mul(q.zyx));
};
const jestScena = (scena, i) => step(abs(scena.sub(i)), 0.5);
const reszta = (a, b) => a.sub(floor(a.div(b)).mul(b));

const ILE = WIDOWNIA.udzialy.reduce((a, b) => a + b, 0);
const SREDNIE = [0, 1, 2].map((k) => WIDOWNIA.ubrania.reduce((s, c, i) => s + c[k] * WIDOWNIA.udzialy[i], 0) / ILE);
/** Barwa ubrania z liczby 0–1 (udziały z tabeli). */
const ubranie = (h) => {
  let w = vec3(...WIDOWNIA.ubrania[0]), prog = 0;
  for (let i = 1; i < WIDOWNIA.ubrania.length; i++) { prog += WIDOWNIA.udzialy[i - 1] / ILE; w = mix(w, vec3(...WIDOWNIA.ubrania[i]), step(prog, h)); }
  return w;
};

/**
 * WIDOWNIA. `u`, `v` — pole 0–1 (dookoła × w górę), `W` × `H` — miejsc × rzędów, `plyta` — 1 na płycie (ludzie stoją, bez rzędów),
 * `rama` = { T, B, N, V (jednostkowe, układ widoku; V od oka do punktu), szerU, szerV (metry na jednostkę u, v), wznios (składowa
 * pionowa kierunku v w układzie budowli), mPx (metry na piksel prostopadle do spojrzenia) }, `slad` = ślad piksela w miejscach i rzędach. Pochodne liczy wołający przed gałęzią.
 * Zwraca { barwa (albedo), noc (emisja nocna) }.
 */
export function widowniaTn({ u, v, W, H, plyta, rama, slad, ziarno, scena, frekwencja, czas }) {
  const Q = WIDOWNIA, S = Q.sektor;
  const barwa = vec3(0.1).toVar(), noc = vec3(0.0).toVar(), blask = vec3(0.0).toVar();
  const X = f1(u.mul(W)), Y = f1(v.mul(H)), sm = f1(max(rama.szerU.div(W), 0.05)), rl = f1(max(rama.szerV.div(H), 0.05));
  const sa = f1(clamp(rama.wznios, 0.0, 0.97).mul(float(1.0).sub(plyta))), ca = f1(sqrt(float(1.0).sub(sa.mul(sa))));
  const D = f1(rl.mul(ca)), R = f1(rl.mul(sa));
  const m1 = f1(jestScena(scena, 1)), m2 = f1(jestScena(scena, 2)), m5 = f1(jestScena(scena, 5));
  const stoi = f1(max(plyta, m2.mul(0.999)));
  // obsada: najpierw zapełniają się środki długich boków i dolne rzędy; pełny stadion — wszystkie; płyta gęsta przy scenie
  const kat = u.mul(4.0 * Math.PI), srodek = f1(float(0.5).sub(cos(kat).mul(0.5)));
  const obsada = (cx, cy) => {
    const naTryb = frekwencja.mul(srodek.mul(0.55).add(0.82).sub(cy.div(H).mul(0.42)));
    const r = length(vec2(cx.div(W).sub(0.5).mul(W).mul(sm), cy.div(H).sub(0.5).mul(H).mul(rl)));
    const naPlycie = frekwencja.mul(1.12).mul(float(1.0).sub(smoothstep(18.0, 52.0, r).mul(0.62)));
    return clamp(mix(mix(naTryb, float(1.0), smoothstep(0.86, 1.0, frekwencja)), naPlycie, plyta), 0.0, 0.985);
  };
  const strefaGosci = (cx) => { const q = cx.div(W); return step(0.045, q).mul(step(q, 0.17)).mul(m1); };
  const lod = f1(rama.mPx.mul(2.0));                             // miejsc na piksel (miejsce ma 0,5 m)
  const dal = f1(smoothstep(0.22, 0.62, lod));
  const t0 = czas;

  // — Z BLISKA: promień przez oczka
  If(dal.lessThan(0.995), () => {
    const a = dot(rama.V, rama.T), b = f1(dot(rama.V, rama.B)), c = f1(dot(rama.V, rama.N));
    const d = f3(vec3(a, b.mul(ca).sub(c.mul(sa)), b.mul(sa).add(c.mul(ca))));
    d.x.assign(mix(step(0.0, d.x).mul(2.0).sub(1.0).mul(1e-4), d.x, step(1e-4, abs(d.x)))); d.y.assign(mix(step(0.0, d.y).mul(2.0).sub(1.0).mul(1e-4), d.y, step(1e-4, abs(d.y))));
    const p = f3(vec3(X.mul(sm), Y.mul(D), Y.mul(R).add(mix(float(Q.glowa), float(Q.glowaPlyty), plyta))));
    const cx = f1(floor(X)), cy = f1(floor(Y)), gotowe = float(0.0).toVar();
    Loop({ start: 0, end: Q.kroki, type: 'int', condition: '<', name: 'wi' }, () => {
      // poza polem: ściana za ostatnim rzędem albo banda
      If(cy.lessThan(-0.5).or(cy.greaterThan(H.sub(0.5))), () => { barwa.assign(vec3(0.30, 0.285, 0.26)); gotowe.assign(1.0); Break(); });
      const naTryb = float(1.0).sub(plyta);
      const sek = f1(reszta(cx, float(S))), sektor = f1(floor(cx.div(S)));
      const schody = f1(step(sek, 1.5).mul(naTryb));
      const rz0 = floor(H.mul(0.32)), wyj = f1(step(reszta(sektor, float(2.0)), 0.5).mul(step(10.5, sek)).mul(step(sek, 15.5)).mul(step(rz0, cy)).mul(step(cy, rz0.add(3.5))).mul(naTryb));
      const h = f3(hasz33(vec3(cx, cy, ziarno.mul(31.0).add(3.7)))), g = f3(hasz33(vec3(cy.add(7.0), cx, 11.3)));
      const jest = f1(step(h.x, obsada(cx, cy)).mul(float(1.0).sub(schody)).mul(float(1.0).sub(wyj)));
      const pusteKrzeslo = float(1.0).sub(jest).mul(float(1.0).sub(schody)).mul(float(1.0).sub(wyj)).mul(naTryb);
      // ruch: na koncercie podskoki, na meczu fala meksykańska co jakiś czas, poza tym lekkie kołysanie
      const fala = f1(clamp(float(1.0).sub(abs(fract(cx.div(W).sub(t0.div(26.0))).sub(0.5)).mul(26.0)), 0.0, 1.0).mul(step(0.35, sin(t0.div(31.0)))).mul(m1).mul(jest));
      const ruch = f1(mix(sin(t0.mul(1.7).add(h.y.mul(40.0))).mul(0.025), abs(sin(t0.mul(5.6).add(h.y.mul(2.4)))).mul(0.15).mul(step(0.25, g.z)), m2).add(fala.mul(0.34)));
      const wst = f1(max(stoi, fala));                                       // wstali w fali albo stoją na koncercie
      const tr = f1(cy.mul(R)), sk = sm.mul(2.0);
      const luz = mix(float(0.10), float(0.32), plyta);
      const xc = f1(cx.add(0.5).mul(sm).add(h.y.sub(0.5).mul(luz.mul(0.8)))), yc = f1(cy.add(0.52).mul(D).add(h.z.sub(0.5).mul(luz)));
      const elipsoida = (yy, zz, r) => {
        const o = f3(p.sub(vec3(xc, yy, zz)).div(r)), w = f3(d.div(r));
        const A = dot(w, w), B = f1(dot(o, w)), C = dot(o, o).sub(1.0), q = f1(B.mul(B).sub(A.mul(C)));
        const t = f1(mix(float(1e6), B.negate().sub(sqrt(max(q, 0.0))).div(A), step(0.0, q)));
        t.assign(mix(float(1e6), t, step(-0.35, t)));
        return { t, n: f1(o.z.add(w.z.mul(min(t, 50.0)))) };
      };
      const cialo = elipsoida(mix(cy.add(0.66).mul(D), yc, jest), tr.add(mix(float(0.40), mix(float(0.64), float(0.88), wst).add(ruch), jest)),
        vec3(mix(float(0.215), float(0.225), jest).mul(sk), mix(float(0.10), float(0.19), jest), mix(float(0.40), mix(float(0.42), float(0.62), wst), jest)));
      const glowa = elipsoida(yc.sub(0.03), tr.add(mix(float(1.18), float(1.60), wst)).add(ruch), vec3(0.118, 0.128, 0.148));
      cialo.t.assign(mix(float(1e6), cialo.t, clamp(jest.add(pusteKrzeslo), 0.0, 1.0))); glowa.t.assign(mix(float(1e6), glowa.t, jest));
      // wyjście z oczka i stopień
      const kx = cx.add(step(0.0, d.x)).mul(sm), ky = cy.add(step(0.0, d.y)).mul(D);
      const tx = f1(kx.sub(p.x).div(d.x)), ty = f1(ky.sub(p.y).div(d.y)), tw = f1(max(min(tx, ty), 0.0));
      const tp = f1(mix(float(1e6), tr.sub(p.z).div(min(d.z, -1e-5)), step(d.z, -1e-5)));
      const tn = f1(min(cialo.t, glowa.t));
      If(tn.lessThan(min(tw.add(0.06), tp)), () => {
        const naGlowie = step(glowa.t, cialo.t), n = mix(cialo.n, glowa.n, naGlowie);
        const cien = clamp(n.mul(0.5).add(0.5), 0.0, 1.0).mul(0.52).add(0.48);
        const kibic = step(g.x, float(Q.kibicow)).mul(m1);
        const klub = mix(vec3(...Q.gospodarze), vec3(...Q.goscie), strefaGosci(cx)).mul(h.y.mul(0.5).add(0.75));
        const ub = mix(ubranie(g.y), klub, kibic);
        const skora = mix(vec3(0.50, 0.33, 0.24), vec3(0.17, 0.095, 0.06), g.z), wlosy = mix(vec3(0.06, 0.042, 0.03), vec3(0.26, 0.17, 0.08), step(0.8, h.y));
        const krz = vec3(...Q.krzeslo).mul(reszta(sektor, float(2.0)).mul(0.28).add(0.86));
        barwa.assign(mix(mix(krz, ub, jest), mix(skora, wlosy, step(0.35, n)), naGlowie).mul(cien));
        // światełka w dłoniach na koncercie
        blask.assign(mix(vec3(0.85, 0.95, 1.0), mix(vec3(1.0, 0.15, 0.6), vec3(0.1, 0.7, 1.0), step(0.5, h.z)), step(0.35, g.z)).mul(step(0.94, g.x)).mul(naGlowie).mul(m2).mul(1.3));
        gotowe.assign(1.0); Break();
      });
      If(tp.lessThanEqual(tw.add(1e-4)), () => {
        const yp = p.y.add(d.y.mul(tp)), pol = step(0.14, fract(yp.div(D).mul(2.0)));
        const st = mix(vec3(...Q.stopien), vec3(...Q.schody).mul(pol.mul(0.28).add(0.72)), schody);
        barwa.assign(mix(mix(st, vec3(0.05, 0.05, 0.055), plyta), vec3(0.016, 0.017, 0.02), wyj)); gotowe.assign(1.0); Break();
      });
      const wGlab = f1(step(ty, tx));
      p.addAssign(d.mul(tw.add(1e-4)));
      // podstopnica następnego rzędu
      If(wGlab.greaterThan(0.5).and(d.y.greaterThan(0.0)).and(p.z.lessThan(cy.add(1.0).mul(R))), () => { barwa.assign(vec3(...Q.stopien).mul(mix(float(0.78), float(0.2), wyj))); gotowe.assign(1.0); Break(); });
      cy.addAssign(wGlab.mul(step(0.0, d.y).mul(2.0).sub(1.0))); cx.addAssign(float(1.0).sub(wGlab).mul(step(0.0, d.x).mul(2.0).sub(1.0)));
    });
    barwa.assign(mix(vec3(0.07, 0.07, 0.068), barwa, gotowe));
  });

  // — Z DALEKA: średnia i plamy barw wielkości piksela (dwa poziomy, płynne przejście)
  If(dal.greaterThan(0.005), () => {
    const cyS = clamp(Y, 0.0, H.sub(0.01)), pel = f1(obsada(X, cyS));
    const klub = f3(mix(vec3(...Q.gospodarze), vec3(...Q.goscie), strefaGosci(X)));
    const sredO = f3(mix(vec3(...SREDNIE), klub, m1.mul(Q.kibicow)).mul(0.62).add(vec3(0.022, 0.016, 0.012)));
    const sredP = f3(mix(vec3(...Q.krzeslo).mul(0.66).add(0.016), vec3(0.05), plyta));
    const sr = f3(mix(sredP, sredO, pel));
    const l = f1(clamp(log2(max(lod, 1e-3).mul(1.6)), 0.0, 6.0)), l0 = f1(floor(l));
    const iskry = float(0.0).toVar();
    const poziom = (L) => {
      const q = f1(sqrt(float(1.0))); q.assign(1.0); Loop({ start: 0, end: 6, type: 'int', condition: '<', name: 'wk' }, ({ wk }) => { If(float(wk).greaterThanEqual(L), () => { Break(); }); q.mulAssign(2.0); });
      const k = f3(hasz33(vec3(floor(X.div(q)), floor(Y.mul(1.7).div(q)), L.add(5.5))));
      const c = mix(ubranie(k.y), klub, step(k.x, float(Q.kibicow)).mul(m1)).mul(0.72);
      const amp = min(float(1.0), float(1.15).div(q)).mul(pel.mul(0.65).add(0.35));
      iskry.addAssign(step(0.93, k.z).div(q));
      return f3(sr.add(mix(sredP, c, pel).sub(sr).mul(amp)));
    };
    const daleki = f3(mix(poziom(l0), poziom(l0.add(1.0)), l.sub(l0)));
    const pokrycie = clamp(float(2.0).div(max(slad.x, 2.0)), 0.0, 1.0), wSchodach = clamp(float(1.0).sub(max(abs(reszta(X, float(S)).sub(1.0)).sub(1.0), 0.0).div(max(slad.x, 0.3))), 0.0, 1.0);
    daleki.assign(mix(daleki, vec3(...Q.schody).mul(0.82), wSchodach.mul(pokrycie).mul(float(1.0).sub(plyta))));
    barwa.assign(mix(barwa, daleki, dal));
    blask.assign(mix(blask, vec3(0.55, 0.62, 0.95).mul(iskry).mul(0.42).mul(pel).mul(m2), dal));
  });

  // — ŚWIATŁO NOCĄ: mecz — równe światło masztów, koncert — barwne fale wokół sceny, reszta — przygaszona widownia
  const fi = f1(mix(u, atan(v.sub(0.5).mul(H).mul(rl), u.sub(0.5).mul(W).mul(sm)).div(2.0 * Math.PI).add(0.5), plyta).mul(2.0 * Math.PI));
  const l1 = f1(sin(fi.mul(3.0).add(t0.mul(0.8))).mul(0.5).add(0.5)), l2 = f1(sin(fi.mul(2.0).sub(t0.mul(0.55)).add(2.0)).mul(0.5).add(0.5));
  const koncert = vec3(0.95, 0.07, 0.50).mul(l1.mul(l1).mul(0.62).add(0.10)).add(vec3(0.05, 0.40, 1.0).mul(l2.mul(l2).mul(0.58).add(0.09)));
  const L = f3(koncert.mul(m2));
  for (const [i, n] of SCENY.entries()) if (Q.noc[n]) L.addAssign(vec3(...Q.noc[n]).mul(jestScena(scena, i)));
  noc.assign(barwa.mul(L).add(blask));
  return { barwa, noc };
}

/** Kasyna: rozstaw żarówek [m], ile ich gaśnie w biegu, liczba znaków na bębnie. Świecą tak samo w każdej scenie. */
export const KASYNA_TN = Object.freeze({ rozstaw: 0.62, bieg: 3, znakow: 6, cykl: 7.0 });
/** Biegnące żarówki: ciepłe punkty na ciemnej listwie; `X` wzdłuż biegu. Z daleka przechodzą w równą poświatę. */
function zarowki({ X, Y, W, H, czas, s1, aa }) {
  const K = KASYNA_TN, rz = f1(max(floor(H.div(K.rozstaw).add(0.5)), 1.0)), a = f1(H.div(rz)), kol = f1(max(floor(W.div(a).add(0.5)), 1.0)), b = f1(W.div(kol));
  const qx = f1(X.div(b)), qy = f1(Y.div(a)), nr = f1(floor(qx)), d = length(vec2(fract(qx).sub(0.5), fract(qy).sub(0.5)));
  const px = f1(max(aa.x.mul(W).div(b), aa.y.mul(H).div(a))), brzeg = f1(max(px.mul(0.75), 0.03));
  const faza = f1(fract(nr.add(floor(qy)).div(K.bieg).sub(czas.mul(0.9)).add(s1))), swieci = f1(float(0.42).add(float(1.0).sub(smoothstep(0.30, 0.42, faza)).mul(0.95)));
  const bank = f1(float(1.0).sub(smoothstep(0.0, 1.0, clamp(d.sub(0.27).div(brzeg).add(0.5), 0.0, 1.0)))), rdzen = f1(float(1.0).sub(smoothstep(0.02, 0.22, d)));
  const blisko = vec3(0.050, 0.014, 0.008).add(vec3(1.0, 0.56, 0.17).mul(bank.mul(0.95).add(float(1.0).sub(smoothstep(0.15, 0.62, d)).mul(0.16)))).add(vec3(1.0, 0.85, 0.55).mul(rdzen.mul(1.1)));
  return mix(blisko.mul(swieci), vec3(0.40, 0.215, 0.066).mul(swieci.mul(0.35).add(0.52)), smoothstep(0.35, 0.95, px));
}
/** Odległość (w przybliżeniu) od znaku na bębnie w kwadracie −1…1: 0 kier, 1 karo, 2 pik, 3 trefl, 4 gwiazda, 5 żeton. */
function znakKarty(p, nr) {
  const x = f1(abs(p.x)), y = p.y, jest = (i) => step(abs(nr.sub(i)), 0.5);
  const serce = (yy) => sqrt(x.mul(x).add(yy.mul(1.18).sub(sqrt(x).mul(0.86)).add(0.12).pow2()).add(1e-5)).sub(0.80);
  const nozka = max(abs(y.add(0.66)).sub(0.24), x.sub(float(-0.42).sub(y).mul(0.62).add(0.10)));
  const karo = x.div(0.62).add(abs(y).div(0.92)).sub(1.0).mul(0.52), pik = min(serce(y.negate().add(0.10)), nozka);
  const trefl = min(min(length(vec2(x.sub(0.40), y.add(0.12))).sub(0.37), length(vec2(x, y.sub(0.44))).sub(0.37)), nozka);
  const k = f1(atan(p.x, p.y).div(2.0 * Math.PI / 5)), kk = f1(abs(fract(k.add(0.5)).sub(0.5)).mul(2.0 * Math.PI / 5)), r = length(p), gwiazda = r.mul(cos(kk).add(sin(kk).mul(1.38))).sub(0.86).mul(0.62);
  const zeton = max(r.sub(0.86), float(0.16).sub(abs(r.sub(0.46))).mul(step(0.5, fract(atan(p.x, p.y).div(2.0 * Math.PI).mul(8.0)))).sub(0.02));
  return serce(f1(y)).mul(jest(0)).add(karo.mul(jest(1))).add(pik.mul(jest(2))).add(trefl.mul(jest(3))).add(gwiazda.mul(jest(4))).add(zeton.mul(jest(5)));
}
/** Bębny automatu: kolumny ze znakami kart kręcą się, stają jedna po drugiej, a wygrana błyska. */
function bebny({ X, Y, W, H, czas, s1, aa }) {
  const K = KASYNA_TN, ile = f1(clamp(floor(W.div(H).mul(1.15).add(0.5)), 3.0, 24.0)), sz = f1(W.div(ile)), qx = f1(X.div(sz)), nr = f1(floor(qx)), rzedow = f1(max(floor(H.div(sz).add(0.6)), 1.0));
  const cykl = f1(czas.div(K.cykl).add(s1.mul(7.0))), gra = f1(floor(cykl)), t = f1(fract(cykl).mul(K.cykl)), stop = f1(float(1.6).add(reszta(nr, float(3.0)).mul(0.75))), los = f3(hasz33(vec3(nr, gra, 3.0))), dawny = f3(hasz33(vec3(nr, gra.sub(1.0), 3.0)));
  const cel = f1(floor(los.x.mul(6.0)).add(18.0)), start = f1(floor(dawny.x.mul(6.0))), u = f1(clamp(t.div(stop), 0.0, 1.0)), poz = f1(mix(start, cel, float(1.0).sub(float(1.0).sub(u).mul(float(1.0).sub(u)))));
  const qy = f1(Y.div(H).mul(rzedow).add(poz)), znak = f1(reszta(floor(qy), float(K.znakow))), p = vec2(fract(qx).sub(0.5).mul(2.25), fract(qy).sub(0.5).mul(2.25).mul(H.div(rzedow).div(sz)).div(min(H.div(rzedow).div(sz), 1.0))), brzeg = f1(max(max(aa.x.mul(ile), aa.y.mul(rzedow)).mul(2.4), 0.05));
  const d = znakKarty(p, znak), w = f1(float(1.0).sub(smoothstep(0.0, 1.0, clamp(d.div(brzeg).add(0.5), 0.0, 1.0)))), obw = f1(float(1.0).sub(smoothstep(0.0, 1.0, clamp(abs(d).sub(0.05).div(brzeg).add(0.5), 0.0, 1.0))));
  const czerw = step(znak, 1.5), zloto = step(3.5, znak), kol = mix(mix(vec3(0.10, 0.62, 0.86), vec3(1.0, 0.085, 0.05), czerw), vec3(1.0, 0.55, 0.10), zloto);
  const wygrana = f1(step(4.4, t).mul(step(0.5, fract(t.mul(2.6)))).mul(step(0.55, f3(hasz33(vec3(gra, s1.mul(9.0), 5.0))).x)));
  const krawedz = float(1.0).sub(smoothstep(0.0, 1.0, clamp(abs(fract(qx).sub(0.5)).sub(0.465).div(max(aa.x.mul(ile), 0.012)).add(0.5), 0.0, 1.0)));
  const tlo = mix(vec3(0.040, 0.010, 0.030), vec3(0.16, 0.035, 0.05), float(1.0).sub(abs(Y.div(H).sub(0.5)).mul(1.8)));
  return mix(vec3(0.75, 0.42, 0.10), tlo.add(kol.mul(w.mul(0.80).add(obw.mul(0.45)))).mul(wygrana.mul(0.55).add(1.0)), krawedz);
}
/**
 * EKRANY STADIONU (rodzaje 6–9): treść z wydarzenia, bez napisów. `X`, `Y` [m], `W`, `H` [m], `aa` — ślad piksela w u, v.
 * Zwraca barwę świecenia (przed mocą dnia / nocy ekranów handlu).
 */
export function ekranStadionuTn({ X, Y, W, H, rodzaj, scena, czas, s1, aa }) {
  const E = EKRANY_STADIONU, c = vec3(0.0).toVar();
  const TUR = vec3(0.02, 0.52, 0.72), BIEL = vec3(0.78, 0.86, 0.90), ZLO = vec3(1.0, 0.46, 0.06), KOR = vec3(0.95, 0.17, 0.05), MAG = vec3(1.0, 0.04, 0.46), CYJ = vec3(0.02, 0.60, 1.0), GR = vec3(0.004, 0.02, 0.045);
  const px = f1(X.div(H)), py = f1(Y.div(H)), dl = f1(W.div(H)), T = czas, pas = f1(step(abs(rodzaj.sub(6.0)), 0.5)), op = f1(max(aa.y, aa.x.mul(dl)).mul(1.2).add(0.004));
  const linia = (d, w) => float(1.0).sub(smoothstep(0.0, 1.0, clamp(abs(d).sub(w).div(op).add(0.5), 0.0, 1.0)));
  const szewrony = (okres, tempo, k1, k2, k3) => { const q = f1(px.div(okres).sub(T.mul(tempo)).add(abs(py.sub(0.5)).mul(-0.55))); const nr = reszta(floor(q), float(3.0)); return mix(GR, mix(mix(k1, k2, step(0.5, nr)), k3, step(1.5, nr)), smoothstep(0.0, 1.0, clamp(float(0.30).sub(abs(fract(q).sub(0.5))).div(op.div(okres)).add(0.5), 0.0, 1.0))); };
  const jest = (i) => scena.sub(i).abs().lessThan(0.5);
  If(rodzaj.greaterThan(10.5), () => { c.assign(bebny({ X, Y, W, H, czas, s1, aa })); }).ElseIf(rodzaj.greaterThan(9.5), () => { c.assign(zarowki({ X, Y, W, H, czas, s1, aa })); }).ElseIf(jest(0), () => {
    const y1 = sin(px.mul(0.55).add(T.mul(0.22)).add(s1.mul(6.28))).mul(0.24).add(0.5), y2 = sin(px.mul(0.34).sub(T.mul(0.16)).add(1.7)).mul(0.28).add(0.46);
    c.assign(GR.mul(1.6).add(TUR.mul(float(1.0).sub(smoothstep(0.0, 0.42, abs(py.sub(y1)))).mul(0.55))).add(BIEL.mul(float(1.0).sub(smoothstep(0.0, 0.10, abs(py.sub(y2)))).mul(0.30))).mul(E.spoczynek / E.moc));
  }).ElseIf(jest(1), () => {
    // mecz: banda ze szewronami w barwach gospodarzy, tablice z rysunkiem boiska i piłką na polu dwóch drużyn
    const qx = f1(px.sub(dl.mul(0.5))), qy = f1(py.sub(0.5)), b = vec2(0.70, 0.40);
    const prost = f1(max(abs(qx).sub(b.x), abs(qy).sub(b.y)));
    const linie = max(max(linia(prost, 0.012), linia(length(vec2(qx, qy)).sub(0.13), 0.012)), linia(qx, 0.010).mul(step(abs(qy), 0.40)));
    const pilka = vec2(sin(T.mul(0.61)).mul(0.60), sin(T.mul(0.93).add(1.0)).mul(0.32));
    const tlo = mix(TUR, KOR, step(sin(T.mul(0.35)).mul(0.10).mul(step(prost, 0.0)).add(0.0), qx)).mul(abs(qx).div(dl).mul(0.8).add(0.35)).mul(float(1.0).sub(smoothstep(0.35, 0.5, abs(qy)).mul(0.5)));
    const srodek = mix(vec3(0.02, 0.17, 0.045), tlo, step(0.0, prost));
    const tablica = mix(mix(srodek, BIEL, linie.mul(0.9)), vec3(1.0, 0.95, 0.8), linia(length(vec2(qx, qy).sub(pilka)), 0.035));
    c.assign(mix(tablica, szewrony(3.4, 0.22, TUR, BIEL.mul(0.8), TUR.mul(0.6)), pas));
  }).ElseIf(jest(2), () => {
    // koncert: korektor dźwięku od środka w górę i w dół, magenta przechodzi w cyjan
    const nr = f1(floor(px.div(0.16))), h = f3(hasz33(vec3(nr, s1.mul(17.0), 2.0)));
    const amp = abs(sin(T.mul(h.x.mul(2.2).add(1.2)).add(h.y.mul(6.28)))).mul(sin(T.mul(0.7).add(nr.mul(0.31))).mul(0.3).add(0.7)).mul(0.80).add(0.12);
    const slup = step(abs(py.sub(0.5)).mul(2.0), amp).mul(step(0.30, fract(px.div(0.16)))).mul(step(0.20, fract(py.mul(9.0))).mul(0.75).add(0.25));
    const kol = mix(MAG, CYJ, clamp(sin(px.mul(0.45).add(T.mul(0.4))).mul(0.5).add(abs(py.sub(0.5)).mul(1.1)).add(0.25), 0.0, 1.0));
    c.assign(kol.mul(0.10).add(kol.mul(slup)));
  }).ElseIf(jest(3), () => {
    // gala: złote promienie z kilku ognisk
    const qx = f1(fract(px.div(3.2)).sub(0.5).mul(3.2)), qy = f1(py.sub(0.5)), k = atan(qy, qx), r = length(vec2(qx, qy));
    const prom = smoothstep(0.25, 0.75, sin(k.mul(9.0).add(T.mul(0.5))).mul(0.5).add(0.5));
    c.assign(vec3(0.05, 0.012, 0.006).add(ZLO.mul(prom.mul(0.50).mul(float(1.0).sub(smoothstep(0.1, 1.7, r).mul(0.7))).add(float(1.0).sub(smoothstep(0.10, 0.30, r)).mul(0.9)))));
  }).ElseIf(jest(4), () => {
    c.assign(szewrony(1.8, 0.9, CYJ, vec3(1.0, 0.62, 0.05), CYJ.mul(0.7)));
  }).Else(() => {
    // festyn: spadające konfetti
    const q = vec2(px.div(0.30), py.div(0.30).add(T.mul(0.25))), k = f3(hasz33(vec3(floor(q.x), floor(q.y), 4.0))), m = fract(q).sub(0.5).sub(k.xy.sub(0.5).mul(0.5));
    const kol = mix(mix(TUR, ZLO, step(0.33, k.z)), KOR, step(0.70, k.z));
    c.assign(vec3(0.03, 0.05, 0.07).add(kol.mul(float(1.0).sub(smoothstep(0.16, 0.24, length(m))))));
  });
  return c.mul(E.moc);
}

/**
 * RAMA POLA: kierunki u i v pola (układ widoku), skala w metrach na jednostkę, wznios stoku (z układu budowli, więc działa także na
 * planecie, gdzie „góra” świata jest gdzie indziej) i ślad piksela. Wszystkie pochodne przypisane tutaj, przed gałęziami (pułapki 15 i 29).
 */
export function ramaPolaTn(uv, lok) {
  const v2 = (e) => { const q = vec2(0.0).toVar(); q.assign(e); return q; };
  const dUx = v2(dFdx(uv)), dUy = v2(dFdy(uv)), dPx = f3(dFdx(positionView)), dPy = f3(dFdy(positionView)), dLx = f3(dFdx(lok)), dLy = f3(dFdy(lok));
  const slad = v2(vec2(fwidth(uv.x), fwidth(uv.y)));
  const det = f1(dUx.x.mul(dUy.y).sub(dUx.y.mul(dUy.x))), detS = f1(step(0.0, det).mul(2.0).sub(1.0).mul(max(abs(det), 1e-14)));
  const kU = f3(dPx.mul(dUy.y).sub(dPy.mul(dUx.y)).div(detS)), kV = f3(dPy.mul(dUx.x).sub(dPx.mul(dUy.x)).div(detS)), kL = f3(dLy.mul(dUx.x).sub(dLx.mul(dUy.x)).div(detS));
  const szerU = f1(max(length(kU), 1e-5)), szerV = f1(max(length(kV), 1e-5)), oko = f3(positionView.normalize());
  return { T: f3(kU.div(szerU)), B: f3(kV.div(szerV)), N: f3(normalView.normalize()), V: oko, szerU, szerV, mPx: f1(length(dPx.sub(oko.mul(dot(dPx, oko))))), wznios: f1(abs(kL.z.div(max(length(kL), 1e-5)))), slad };
}
