// Kształty budowli przemysłu Merkurego i Luny widziane z góry: hale, dzielnice, odkrywki, zagony, zwały. Każdy ma ostrą krawędź liczoną w metrach i średnią,
// do której blednie, gdy jest węższy od piksela. Odległości są w metrach, w osiach obiektu (`siecObiektow.js`).
const TAU = Math.PI * 2;

export function budowle(T, D, t, G) {
  const { If, abs, atan, clamp, cos, dot, exp, float, floor, fract, length, max, min, mix, sin, smoothstep, sqrt, step, vec2, vec3 } = T, odw = x => x.oneMinus();
  const { pokrycie, rytm } = G, { wchodzi } = t;

  /** Prostokątne hale w komórkach `bok` × `bok2` [m] (liczby albo węzły). { dach: pokrycie 0…1, los vec4 hali, x, y [m] od jej środka }. `ile` 0…1 udział zabudowanych komórek. */
  function hale(p, bok, bok2, ziarno, ile, piksel) {
    const q = vec2(p.x.div(bok), p.y.div(bok2)).toVar(), c = floor(q).toVar(), l = D.losowe(vec3(c.x, c.y, ziarno)).toVar(), f = q.sub(c).sub(0.5).mul(vec2(bok, bok2)).toVar();
    const a = l.x.mul(0.2).add(0.26).mul(bok).toVar(), b = l.y.mul(0.2).add(0.24).mul(bok2).toVar(), x = f.x.sub(l.z.sub(0.5).mul(0.08).mul(bok)).toVar(), y = f.y.sub(l.w.sub(0.5).mul(0.08).mul(bok2)).toVar();
    const dach = pokrycie(x, a.negate(), a, piksel).mul(pokrycie(y, b.negate(), b, piksel)).mul(step(fract(l.x.mul(7.3).add(l.w)), ile)).toVar();
    return { dach, los: l, x, y, a, b };
  }

  /** Punkty lamp w siatce `krok` [m] o promieniu `prom` [m]; z daleka zostaje ich średnia `srednia`. */
  function lampy(p, krok, prom, ziarno, ile, piksel, srednia = 0.14) {
    const q = p.div(krok).toVar(), c = floor(q).toVar(), l = D.losowe(vec3(c.x, c.y, ziarno)).toVar(), d = q.sub(c).sub(l.xy.mul(0.6).add(0.2)).mul(krok).toVar(), r = max(float(prom), piksel.mul(0.55)).toVar(), sila = min(float(prom).div(r), 1);
    return mix(float(ile).mul(srednia), exp(dot(d, d).div(r.mul(r)).negate()).mul(step(l.z, ile)).mul(l.w.mul(0.7).add(0.3)).mul(sila.mul(sila).mul(0.6).add(sila.mul(0.4))), wchodzi(krok * 1.4, piksel));
  }

  /** Dzielnice: komórki ok. `bok` [m] o własnym kierunku. { id vec2, brzeg [m] do granicy, srodek vec2 [m], los vec4, lok vec2 [m] w osiach dzielnicy }. */
  function dzielnice(p, bok, ziarno) {
    const q = p.div(bok).toVar(), c = floor(q).toVar(), f = q.sub(c).toVar(), b1 = float(9).toVar(), b2 = float(9).toVar(), id = vec2(0).toVar(), sr = vec2(0).toVar();
    t.sasiedzi((i, j) => {
      const k = c.add(vec2(i, j)).toVar(), v = vec2(i, j).add(D.losowe(vec3(k.x, k.y, ziarno)).xy.mul(0.74).add(0.13)).toVar(), w = v.sub(f).toVar(), dd = dot(w, w).toVar();
      If(dd.lessThan(b1), () => { b2.assign(b1); b1.assign(dd); id.assign(k); sr.assign(c.add(v)); }).Else(() => { b2.assign(min(b2, dd)); });
    });
    const los = D.losowe(vec3(id.x, id.y, float(ziarno).add(31))).toVar(), a = floor(los.x.mul(6)).mul(Math.PI / 6).toVar(), cs = cos(a).toVar(), sn = sin(a).toVar(), w = p.sub(sr.mul(bok)).toVar();
    return { id, brzeg: sqrt(b2).sub(sqrt(b1)).mul(bok * 0.5).toVar(), srodek: sr.mul(bok).toVar(), los, lok: vec2(w.x.mul(cs).add(w.y.mul(sn)), w.y.mul(cs).sub(w.x.mul(sn))).toVar(), cs, sn };
  }

  /**
   * Kwartały zakładu: prostokąty różnej wielkości. Oczka `bok` × `bok2` [m] rozdzielają szerokie aleje, a każde dzieli się na 2–4 działki losowymi cięciami, jak prawdziwy
   * plan przemysłowy. { id vec2, glowna i brzeg [m] do osi alei i do granicy działki, srodek vec2 oczka [m], lok i pol vec2 [m] działki, los vec4 }.
   */
  function kwartaly(p, bok, bok2, ziarno) {
    const c = floor(p.div(vec2(bok, bok2))).toVar(), l = D.losowe(vec3(c.x, c.y, ziarno)).toVar(), f = p.sub(c.mul(vec2(bok, bok2))).toVar();
    const cx = l.x.mul(0.34).add(0.33).mul(bok).toVar(), st = step(cx, f.x).toVar(), x0 = mix(0, cx, st).toVar(), x1 = mix(cx, float(bok), st).toVar(), l2 = D.losowe(vec3(c.x.mul(2).add(st), c.y, float(ziarno).add(5))).toVar();
    // Druga połowa oczka bywa niepodzielona: wielka hala na całą głębokość.
    const cy = l2.x.mul(0.4).add(0.3).mul(bok2).toVar(), dzieli = step(0.28, l2.y).toVar(), g = step(cy, f.y).mul(dzieli).toVar(), y0 = cy.mul(g).toVar(), y1 = mix(float(bok2), mix(cy, float(bok2), g), dzieli).toVar();
    const lok = f.sub(vec2(x0.add(x1), y0.add(y1)).mul(0.5)).toVar(), pol = vec2(x1.sub(x0), y1.sub(y0)).mul(0.5).toVar(), id = vec2(c.x.mul(2).add(st), c.y.mul(2).add(g)).toVar();
    return { id, glowna: min(min(f.x, float(bok).sub(f.x)), min(f.y, float(bok2).sub(f.y))).toVar(), brzeg: min(pol.x.sub(abs(lok.x)), pol.y.sub(abs(lok.y))).toVar(), srodek: c.add(0.5).mul(vec2(bok, bok2)).toVar(), lok, pol, los: D.losowe(vec3(id.x, id.y, float(ziarno).add(31))).toVar() };
  }

  /** Fronty robót na dnie misy: równoległe zabierki tej samej długości, każda z własnym czołem, za nim pasy po urobku, między nimi drogi. { pasy −1…1, droga, czolo, przed } */
  function fronty(p, zasieg, ziarno, piksel) {
    const szer = 5200, nr = floor(p.y.div(szer)).toVar(), l = D.losowe(vec3(nr, ziarno, 61)).toVar(), wp = p.y.sub(nr.add(0.5).mul(szer)).toVar(), czoloX = l.x.sub(0.45).mul(zasieg).mul(1.3).toVar(), za = pokrycie(p.x, zasieg.mul(-2), czoloX, piksel).toVar();
    const pasy = rytm(p.x.add(l.y.mul(900)), 940, 0.5, piksel).mul(2).sub(1).mul(za).toVar(), droga = pokrycie(abs(wp).sub(szer / 2), float(-190), float(190), piksel).toVar();
    return { pasy, droga, czolo: pokrycie(p.x, czoloX, czoloX.add(620), piksel).mul(odw(droga)).toVar(), za };
  }

  /**
   * Odkrywka: nieregularna misa w tarasach, ciemne dno, zjazd spiralą, zwałowiska sektorami i obwodnica. `kier` — kierunek ku Słońcu w osiach obiektu, `tg` jego wysokość.
   * { maska misy, zwal, sciana, zjazd, dno, obwod, aureola, g vec2 (w osiach obiektu), cien, kat, u }.
   */
  function odkrywka(o, piksel, szum, kier, tg) {
    const ex = o.losA.mul(0.42).add(1).toVar(), p = vec2(o.lok.x.div(ex), o.lok.y).div(o.r).toVar(), kat = atan(p.y, p.x).toVar(), dl = max(length(p), 1e-4).toVar(), os = piksel.div(o.r).toVar(), k = p.div(dl).toVar();
    // Szum ma stałą długość w metrach, więc w wielkiej misie musi być słabszy względem promienia, inaczej tarasy falują jak słoje drewna.
    const drga = clamp(float(13000).div(o.r), 0.1, 1).toVar(), garby = sin(kat.mul(3).add(o.losA.mul(6))).mul(0.08).add(sin(kat.mul(5).add(o.losB.mul(9))).mul(0.05)).add(szum.x.mul(0.09).add(szum.y.mul(0.05)).add(szum.z.mul(0.02)).mul(drga)).add(0.97).toVar(), u = dl.div(garby).toVar();
    const maska = clamp(odw(u).div(max(os, 0.004)).add(0.5), 0, 1).toVar();
    // Tarasy: ściana zajmuje trzecią część stopnia. Pochylenie idzie z pokrycia ściany, więc z daleka zostaje dokładnie średni spadek misy.
    const GLEB = 0.062, pas = 0.7, nT = clamp(o.r.div(1300), 4, 20).toVar(), x = clamp(odw(u).div(pas), 0, 1).toVar(), st = x.mul(nT).add(sin(kat.mul(2).add(o.losB.mul(11))).mul(0.4)).add(szum.y.mul(drga).mul(0.35)).toVar();
    const wPasie = step(1e-3, x).mul(step(x, 0.999)).toVar(), sciana = rytm(st, 1, 0.34, os.mul(nT).div(pas)).mul(wPasie).toVar();
    const obrot = fract(kat.div(TAU).add(x.mul(1.35)).add(o.losB)).sub(0.5).toVar(), zjazd = pokrycie(obrot.mul(TAU).mul(u).mul(o.r), max(o.r.mul(0.011), 260).negate(), max(o.r.mul(0.011), 260), max(piksel, 1)).mul(wPasie).toVar();
    const poziomo = sciana.mul(odw(zjazd)).mul(GLEB / pas / 0.34).toVar();
    // Cień misy: droga do krawędzi w stronę Słońca na okręgu, głębokość liczona z tego samego profilu.
    const b = dot(p, kier).div(garby).toVar(), droga = sqrt(max(b.mul(b).sub(u.mul(u)).add(1), 0)).sub(b).toVar(), cien = smoothstep(-0.006, 0.006, x.mul(GLEB * 1.25).sub(tg.mul(droga))).mul(maska).toVar();
    // Zwałowiska: płaskie wierzchy w dwóch piętrach, strome boki, w co drugim sektorze.
    const sekt = kat.div(TAU).add(0.5).mul(7).add(o.losA).toVar(), nr = floor(sekt).toVar(), ls = D.losowe(vec3(nr.sub(floor(nr.div(7)).mul(7)), floor(o.losA.mul(997)), 3)).toVar(), wS = abs(sekt.sub(nr).sub(0.5)).toVar();
    // Obrys zwału to wycinek pierścienia o zaokrąglonych rogach: `naroze` jest odległością od niego po promieniu i w bok, `odBrzegu` rośnie do środka.
    const RB = 0.13, zasieg = ls.y.mul(0.5).add(1.42).toVar(), srodek = zasieg.add(1.13).mul(0.5).toVar(), naroze = vec2(abs(u.sub(srodek)).sub(zasieg.sub(srodek)).add(RB), wS.sub(0.43).mul(u).mul(0.86).add(RB)).toVar();
    const odBrzegu = float(RB).sub(length(max(naroze, 0))).sub(min(max(naroze.x, naroze.y), 0)).add(szum.y.mul(0.05)).add(szum.z.mul(0.03)).toVar();
    const jest = step(0.45, ls.x), wys2 = ls.z.mul(0.06).add(0.1).toVar(), zwal = smoothstep(float(0).sub(os), max(os, 0.035), odBrzegu).mul(jest).toVar(), pietro = smoothstep(wys2.sub(max(os, 0.03)), wys2.add(max(os, 0.03)), odBrzegu).mul(jest).toVar();
    // Skarpa to miękki wał nachylenia szeroki na dziesiątą część promienia misy, a nie obwódka: w górę, prostopadle do obrysu zwału.
    const skarpa = d => { const x = d.div(max(os, 0.045)); return exp(x.mul(x).negate()); }, styczna = vec2(k.y.negate(), k.x), os2 = max(naroze, 0).add(vec2(step(naroze.y, naroze.x), step(naroze.x, naroze.y)).mul(1e-3)).toVar(), wBok = os2.div(length(os2)).toVar();
    const wGore = k.mul(step(srodek, u).mul(-2).add(1)).mul(wBok.x).add(styczna.mul(step(0.5, sekt.sub(nr)).mul(-2).add(1)).mul(wBok.y)).toVar(), boki = skarpa(odBrzegu.sub(0.05)).add(skarpa(odBrzegu.sub(wys2)).mul(0.6)).mul(jest).toVar();
    const obwod = pokrycie(abs(u.sub(1.065)).mul(o.r), float(-1), max(o.r.mul(0.012), 170), piksel).mul(odw(zwal)).toVar();
    // Ciemny rozrzut po strzałach: smugi promieniste, nie równa plama.
    const smugi = t.stok(vec3(k.x.mul(4.5), k.y.mul(4.5), u.mul(0.7).add(o.losA.mul(50)))).w.mul(0.65).add(t.stok(vec3(k.x.mul(13), k.y.mul(13), u.mul(1.3).add(o.losB.mul(50)))).w.mul(0.5)).toVar();
    const aureola = odw(smoothstep(1, smugi.mul(1.7).add(2.05).max(1.15), u)).mul(smoothstep(-0.4, 0.25, smugi).mul(0.6).add(0.4)).mul(odw(maska)).toVar();
    const g = k.mul(poziomo.mul(maska)).add(wGore.mul(boki).mul(0.17)).toVar();
    return { maska, zwal, pietro, sciana, zjazd: zjazd.mul(maska).toVar(), dno: smoothstep(0.9, 1, x).toVar(), obwod, aureola, g: vec2(g.x.div(ex), g.y).toVar(), cien, kat, u, x, los: ls };
  }

  /** Pole odkrywkowe: front koparek schodkami, przed nim rów, za nim równoległe zwały nadkładu. { maska, zwaly −1…1, row, g, droga, front [m] }. */
  function zagony(o, piksel, szum) {
    const pol = o.dane.xy.mul(0.5).toVar(), p = vec2(o.lok.x.add(o.lok.y.mul(o.lok.y).div(pol.y).mul(o.losA.sub(0.5).mul(0.5))), o.lok.y).toVar(), okres = o.losB.mul(700).add(1250).toVar(), wys = pol.y.mul(2).div(max(floor(pol.y.div(9000)), 2)).toVar();
    const pasmo = floor(p.y.add(pol.y).div(wys)).toVar(), l = D.losowe(vec3(pasmo, floor(o.losA.mul(997)), 11)).toVar(), front = pol.x.mul(o.dane.z.mul(2).sub(1)).add(l.x.sub(0.5).mul(pol.x).mul(0.45)).toVar(), tyl = pol.x.negate().add(l.y.mul(pol.x).mul(0.5)).toVar();
    const wPasmie = abs(p.y.add(pol.y).sub(pasmo.add(0.5).mul(wys))).toVar(), jest = step(0, pasmo).mul(step(pasmo.add(0.5).mul(wys), pol.y.mul(2))).toVar();
    const boki = pokrycie(wPasmie, float(-1e5), wys.mul(0.5).sub(210), piksel).mul(jest).toVar(), x = p.x.add(szum.y.mul(420)).add(szum.z.mul(200)).toVar();
    const maska = pokrycie(x, tyl, front, piksel).mul(boki).toVar(), row = pokrycie(x, front, front.add(1900), piksel).mul(boki).toVar();
    const f = x.div(okres).sub(floor(x.div(okres))).toVar(), widac = wchodzi(okres.mul(0.8), piksel).toVar(), grzb = abs(f.sub(0.62)).toVar(), stoki = step(f, 0.62).mul(1 / 0.62).sub(step(0.62, f).mul(1 / 0.38)).toVar(), wysZ = mix(0, f.lessThan(0.62).select(f.div(0.62), odw(f).div(0.38)).sub(0.5), widac).toVar();
    const droga = pokrycie(wPasmie.sub(wys.mul(0.5)), float(-210), float(210), piksel).mul(step(tyl.sub(400), x)).mul(step(x, front.add(1900))).mul(jest).toVar();
    // Ściana rowu od strony calizny jest stroma, od strony zwałów łagodna.
    const scianaR = pokrycie(x, front.add(1500), front.add(1900), piksel).sub(pokrycie(x, front, front.add(500), piksel).mul(0.7)).mul(boki).toVar();
    return { maska, zwaly: wysZ.mul(2).toVar(), row, droga, grzb, g: vec2(stoki.mul(widac).mul(150).div(okres).mul(maska).add(scianaR.mul(0.45)), 0).toVar(), x, front, wPasmie };
  }
  return { hale, lampy, dzielnice, kwartaly, fronty, odkrywka, zagony };
}
