// PRAWDZIWE MODELE MASZYN CIĄGU: Dźwigowy, rozkładany kontener, wóz z niską ramą i Pierścienie z bębnem, z zestawu pojazdów miasta (`pojazdy-miasta/`).
// Miejsca i chwile daje plan (`ciagBudowy.js`), a układ nóg i ramion ruch modelu (`planRuchu.js`), przeliczony na czas planu. Gdy zestaw ich nie ma,
// `klatka` zwraca false i maszyny rysują się z brył (`ciagBryly.js`).
import { CIAG, PLATFORMA, autoCiagu, dzwigCiagu, gladko, kontenerCiagu, nosnyCiagu, robotCiagu } from '../../src/game/cityBuilder/ciagBudowy.js';
import { R, REKORD, SW, ruchIFaza } from '../pojazdy-miasta/dane.js';
import { BARWY_ROBOTOW } from '../pojazdy-miasta/roboty.js';

const MODELE = ['dzwigowy', 'kontenerRama', 'kontenerBok', 'kontenerowiec', 'pierscien'], PLYTY = 0xd2d5d3;
/** Ruchy Dźwigowego w czasie planu: [odcinek `utworzPlan`, początek, koniec, chwila połowy ruchu albo nic]. */
export function ruchyDzwigu(C) {
  const T = C.t, D = CIAG.dzwig, k = C.postoj.kier, tyl = (C.czeka - C.kontener.x) * k < 0, y = C.kontener.y, zloz = T.rusza + 5.6;
  return [
    [{ ruch: 'rozstawia' }, T.naMiejscu - D.nogi, T.naMiejscu], [{ czekaj: 1 }, T.naMiejscu, T.chwyt - 2],
    [{ ruch: 'laduje-z-paki' }, T.chwyt - 2, T.odjazd - 0.3, T.chwyt], [{ czekaj: 1 }, T.odjazd - 0.3, T.opuszcza],
    [{ ruch: 'stawiaSzeroko' }, T.opuszcza, T.odchodzi - D.nogi, T.postawiony], [{ ruch: 'rozstawia', wstecz: true }, T.odchodzi - D.nogi, T.odchodzi],
    [{ idz: [C.czeka, y], tylem: tyl, v: 3.2, a: 2 }, T.odchodzi, T.odchodzi + D.przejscie], [{ czekaj: 1 }, T.odchodzi + D.przejscie, T.wrocil - D.przejscie],
    [{ idz: [C.kontener.x, y], tylem: !tyl, v: 3.2, a: 2 }, T.wrocil - D.przejscie, T.wrocil], [{ ruch: 'rozstawia' }, T.wrocil, T.wrocil + D.nogi],
    [{ ruch: 'stawiaSzeroko', wstecz: true }, T.wrocil + D.nogi, T.podniesiony, T.chwyt2], [{ czekaj: 1 }, T.podniesiony, T.podjechal],
    [{ ruch: 'laduje-z-paki', wstecz: true }, T.podjechal, T.rusza + 1.6, T.zabrany], [{ czekaj: 1 }, T.rusza + 1.6, zloz], [{ ruch: 'rozstawia', wstecz: true }, zloz, zloz + D.nogi]
  ];
}
/** Zegar planu modelu dla chwili `t` ciągu: odcinki obu list mają te same numery. */
export function zegarDzwigu(ruchy, plan) {
  const od = [], doo = [];
  for (const q of plan.odcinki) { od[q.z] ??= q.od; doo[q.z] = q.doo; }
  return (t) => {
    let i = 0;
    while (i < ruchy.length - 1 && t >= ruchy[i][2]) i++;
    const [, a, b, pol] = ruchy[i], u = pol === undefined ? (t - a) / (b - a) : t < pol ? 0.5 * (t - a) / (pol - a) : 0.5 + 0.5 * (t - pol) / (b - pol);
    return od[i] + (doo[i] - od[i]) * Math.max(0, Math.min(1, u));
  };
}

/** `pojazdy()` — zestaw strony (`utworzPojazdy`) albo null. Zwraca { wczytaj, start(C, b, z0), klatka(t) → czy rysuje, koniec }. */
export function utworzMaszyny3D({ pojazdy, uwaga = console.warn, planRuchu = null }) {
  let R3 = planRuchu, czeka = null, S = null;
  const _w = [0, 0, 0], _h = [0, 0, 0, 0, 0, 0], _k = {}, _a = {}, _d = {}, _n = {}, _r = { p: [0, 0, 0] };
  const jest = () => { const P = pojazdy(); return !!R3 && !!P && MODELE.every((n) => P.nr[n] !== undefined); };
  /** Ruchy modeli doczytują się tylko wtedy, gdy zestaw ma nowe maszyny. AGENT: gdy `planRuchu.js` jest już w plikach gry, zamień to na zwykły import. */
  function wczytaj() {
    const P = pojazdy();
    if (R3 || czeka || !P || !MODELE.every((n) => P.nr[n] !== undefined)) return czeka;
    const adres = new URL('../pojazdy-miasta/planRuchu.js', import.meta.url).href;
    return czeka = import(/* @vite-ignore */ adres).then((m) => { R3 = m; }).catch((e) => uwaga(`ruchy maszyn budowy: ${e?.message || e}`));
  }
  function start(C, b, z0) {
    koniec();
    if (!jest()) return;
    const P = pojazdy(), barwa = BARWY_ROBOTOW.dzwigowy ?? 0xe0a012, plyty = { lakier: barwa, dach: PLYTY }, ruchy = ruchyDzwigu(C), kurs = C.postoj.kier > 0 ? 0 : Math.PI;
    const plan = R3.utworzPlan(P.M[P.nr.dzwigowy], { x: C.kontener.x, y: C.kontener.y, kurs }, ruchy.map((q) => q[0]));
    const s = { mech: P.dodaj('dzwigowy', { ...plyty, swiatla: SW.pozycyjne | SW.bezLadunku }), kont: [P.dodaj('kontenerRama', plyty), P.dodaj('kontenerBok', plyty), P.dodaj('kontenerBok', plyty)], auto: P.dodaj('kontenerowiec', { swiatla: SW.pozycyjne | SW.glowne }),
      roboty: [0, 1].map((i) => P.dodaj('pierscien', { lakier: BARWY_ROBOTOW.pierscien, dach: PLYTY, swiatla: SW.pozycyjne | SW.zPlanu | (i ? 0 : SW.beben) })) };
    S = { P, C, b, z0, kurs, plan, zegar: zegarDzwigu(ruchy, plan), s, wszystkie: [s.mech, ...s.kont, s.auto, ...s.roboty] };
    if (S.wszystkie.some((q) => q < 0)) { koniec(); uwaga('ciąg budowy: brak miejsca w partii pojazdów'); }
  }
  /** Punkt i kurs z układu domu do świata (także na łuku). */
  function swiat(x, y, kurs, o) {
    const { b } = S, k = b.luk?.kappa ?? 0, yF = b.luk?.yF ?? 0, a = k * x, c = Math.cos(b.obrot), s = Math.sin(b.obrot);
    let X = x, Y = y;
    if (Math.abs(k) > 1e-7) { const h = Math.sin(a / 2); X = Math.sin(a) / k - Math.sin(a) * (y - yF); Y = yF + 2 * h * h / k + Math.cos(a) * (y - yF); }
    o[0] = b.x + X * c - Y * s; o[1] = b.y + X * s + Y * c; o[2] = kurs + b.obrot + a;
    return o;
  }
  const ustaw = (slot, x, y, z, kurs) => { const e = slot * REKORD, r = S.P.rek; swiat(x, y, kurs, _w); r[e + R.x] = _w[0]; r[e + R.y] = _w[1]; r[e + R.z] = z + S.z0; r[e + R.kurs] = _w[2]; return e; };
  const pokaz = (slot, tak) => { S.P.zywe[slot] = tak ? 1 : 0; };
  function klatka(t) {
    if (!S) return false;
    const { P, C, plan, s } = S, r = P.rek, k = kontenerCiagu(C, t, _k), A = autoCiagu(C, t, _a), D = dzwigCiagu(C, t, _d), N = nosnyCiagu(C, t, _n), q = S.zegar(t);
    // Dźwigowy: ruch z planu modelu, a miejsce z planu ciągu (także gdy wisi pod dronem nośnym)
    pokaz(s.mech, D.widac);
    plan.ustaw(r, s.mech, q);
    // krok idzie z drogi naprawdę przebytej, inaczej stopy by się ślizgały
    if (!N.trzyma) r[s.mech * REKORD + R.obrot] += C.postoj.kier * (D.x - r[s.mech * REKORD + R.x]);
    ustaw(s.mech, D.x, D.y, D.z, S.kurs);
    // kontener: na wozie, na chwytakach albo na ziemi
    for (const i of s.kont) pokaz(i, k.widac);
    const lewyDom = S.kurs === 0, o = k.otwarcie, dom = R3.BOK.dachPionowo * gladko(o / 0.5);
    if (k.wDzwigu) { plan.haczyk(r, s.mech, q, _h); R3.ustawKontener(r, s.kont, _h, 0, 0, _h[2] - S.z0 - C.dz); } else {
      const naZiemi = t >= C.t.postawiony && t < C.t.chwyt2; swiat(k.x, k.y, naZiemi ? S.kurs : k.kurs, _w);
      _h[0] = _w[0]; _h[1] = _w[1]; _h[2] = k.z + S.z0; _h[3] = _w[2]; _h[4] = _h[5] = 0;
      R3.ustawKontener(r, s.kont, _h, lewyDom ? dom : o, lewyDom ? o : dom, naZiemi ? 0 : PLATFORMA.z);
    }
    // wóz: jego model trzyma kontener w innym miejscu niż wóz agentów, więc przesuwa się o różnicę
    pokaz(s.auto, A.widac);
    const dx = C.postoj.naWozie - R3.RAMA[0], e = ustaw(s.auto, A.x + Math.cos(A.kurs) * dx, A.y + Math.sin(A.kurs) * dx, A.z, A.kurs);
    r[e + R.obrot] = (A.x - C.kontener.x) * C.postoj.kier; r[e + R.swiatla] = SW.pozycyjne | SW.glowne | (t >= C.t.wraca && t < C.t.podjechal ? SW.cofania | SW.awaryjne : t > C.t.postoj - 6 && t < C.t.odjazd ? SW.awaryjne : 0);
    // Pierścienie: idą z drogi, po podłączeniu pracują
    for (const i of [0, 1]) {
      const v = robotCiagu(C, i, t, _r), slot = s.roboty[i], Z = C.przewod; pokaz(slot, v.widac);
      const f = ustaw(slot, v.p[0], v.p[1], C.dz, v.kurs), idzie = (t > Z.t0 && t < Z.t1) || t > Z.t1 + 1;
      r[f + R.skret] = idzie ? 1 : 3; r[f + R.obrot] = idzie ? v.droga : t; r[f + R.wychyl] = ruchIFaza(r[f + R.skret], 0); r[f + R.ciag] = 1;
    }
    return true;
  }
  function koniec() { if (!S) return; for (const i of S.wszystkie) if (i >= 0) { S.P.zywe[i] = 1; S.P.usun(i); } S = null; }
  return { wczytaj, jest, start, klatka, koniec, stan: () => S };
}
