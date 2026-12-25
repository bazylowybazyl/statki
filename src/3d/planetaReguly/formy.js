// Formy terenu, które da się nazwać: koryta i panwie ze spływu, uskoki, stożki wulkaniczne, wydmy, spękania. Każda ma krawędź i własne nachylenie,
// więc Słońce daje jej jasny i ciemny bok. Wspólne dla planet z reguł; o tym, gdzie leżą, decydują reguły planety.
//
// `t` to `teren(T, D)`. Forma oddaje przyrost wysokości [m] i nachylenia (wschód, północ) [m/m] oraz własną maskę 0…1.
const TAU = Math.PI * 2;

export const SIATKA_SPLYWU = { w: 4096, h: 2048 };
/** Największy przepływ (0…31) w oknie 3 × 3 komórek, z pierwszej płaszczyzny pliku spływu. Punkt, przy którym nic nie płynie, nie szuka rzek wcale. */
export function przeplywWOknie(b) {
  const { w, h } = SIATKA_SPLYWU, r = new Uint8Array(w * h), n = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0, k = y * w; x < w; x++, k++) r[k] = Math.max(b[k] >> 3, b[x ? k - 1 : k + w - 1] >> 3, b[x < w - 1 ? k + 1 : k - w + 1] >> 3);
  for (let y = 0; y < h; y++) { const g = Math.min(h - 1, y + 1) * w, d = Math.max(0, y - 1) * w; for (let x = 0, k = y * w; x < w; x++, k++) n[k] = Math.max(r[k], r[g + x], r[d + x]); }
  return n;
}


export function formy(T, D, t) {
  const { If, abs, clamp, cos, dot, exp, float, floor, fract, length, max, min, mix, sin, smoothstep, sqrt, step, vec2, vec3, vec4 } = T, R = D.R, { wchodzi, odbij, naroza, sasiedzi } = t;
  const odw = x => x.oneMinus(), naStyczna = (m, v) => vec2(dot(v, m.E), dot(v, m.N));

  /**
   * Sieć spływu z siatki D8. Każda komórka ma węzeł przesunięty losem i odcinek do węzła odbiorcy, a punkt odchylony o `wygiecie` [m] daje zakola. Linie są
   * te same na każdej odległości, `piksel` decyduje tylko o najmniejszym widocznym przepływie. Zwraca:
   *   koryto   0…1 dno koryta, pas 0…1 równina zalewowa, przeplyw 0…31, brzeg vec2 — nachylenie skarpy, bok [m] odległość od osi,
   *   zasieg   [m] tak daleko od osi sięga okno 3 × 3 komórek; szersza maska urywa się prostą krawędzią komórki,
   *   panew    [m] wysokość nad brzegiem panwi solnej (ujemna w środku, 400 poza niecką).
   */
  function splyw(m, piksel, wygiecie, gdzie = float(1)) {
    const { w, h } = SIATKA_SPLYWU, krok = Math.PI * R / h, miara = vec2(m.cosLat, 1).toVar();
    const q = m.uv.mul(vec2(w, h)).add(wygiecie.div(vec2(m.cosLat.mul(krok), krok))).toVar(), c = floor(q).toVar(), f = q.sub(c).toVar();
    const wezel = k => { const l = D.losowe(vec3(k.x, k.y, 7.0)); return l.xy.sub(0.5).mul(0.62).add(0.5); };
    const koryto = float(0).toVar(), pas = float(0).toVar(), przeplyw = float(0).toVar(), brzeg = vec2(0).toVar(), bok = float(1e6).toVar(), panew = float(0).toVar(), blisko = float(1e3).toVar();
    const zasieg = miara.x.mul(krok * 0.7).max(krok * 0.24).toVar();
    const prog = smoothstep(200, 9000, piksel).mul(15).add(5).toVar();                  // drobne ścieki tylko z bliska
    // Pole panwi mieszamy między środkami czterech najbliższych komórek.
    const s4 = f.sub(0.5).toVar(), z4 = step(0, s4).mul(2).sub(1).toVar(), g4 = abs(s4).toVar(), tu = D.splyw(c.x, c.y).toVar(), wez = (x, y) => D.splyw(c.x.add(x), c.y.add(y)).y;
    panew.assign(mix(mix(tu.y, wez(z4.x, 0), g4.x), mix(wez(0, z4.y), wez(z4.x, z4.y), g4.x), g4.y));
    If(tu.w.greaterThan(prog).and(gdzie.greaterThan(0.02)), () => { sasiedzi((i, j) => {
      const k = c.add(vec2(i, j)).toVar(), dane = D.splyw(k.x, k.y).toVar(), ile = floor(dane.x.div(8)).toVar(), kier = dane.x.sub(ile.mul(8)).toVar();
      If(ile.greaterThan(prog), () => {
        const sasiad = d8 => { const kat = d8.mul(Math.PI / 4), o = floor(clamp(vec2(cos(kat), sin(kat)).mul(1.5), -1, 1).mul(0.99).add(0.5)).toVar(); return wezel(k.add(o)).add(vec2(i, j)).add(o).sub(f).mul(miara).toVar(); };
        // Łuk od środka drogi z góry rzeki, przez węzeł, do środka drogi do odbiorcy. Dopływ dochodzi jeszcze do samego nurtu.
        const zGory = dane.z.sub(floor(dane.z.div(8)).mul(8)), jestGora = step(7.5, dane.z.sub(floor(dane.z.div(16)).mul(16))), doplyw = step(15.5, dane.z);
        const a = wezel(k).add(vec2(i, j)).sub(f).mul(miara).toVar(), b = sasiad(kier), p0 = mix(a, sasiad(zGory), jestGora.mul(0.5)).toVar(), p2 = mix(a, b, 0.5).toVar();
        const naj = vec2(1e3).toVar(), poprz = vec2(p0).toVar(), odcinek = (x, y) => { const xy = y.sub(x).toVar(), u = clamp(dot(x, xy).negate().div(max(dot(xy, xy), 1e-6)), 0, 1), v = x.add(xy.mul(u)).toVar(); If(dot(v, v).lessThan(dot(naj, naj)), () => { naj.assign(v); }); };
        for (const s of [0.25, 0.5, 0.75, 1]) { const x = p0.mul((1 - s) * (1 - s)).add(a.mul(2 * s * (1 - s))).add(p2.mul(s * s)).toVar(); odcinek(poprz, x); poprz.assign(x); }
        odcinek(p2, mix(p2, b, doplyw));
        const doOsi = naj.mul(krok).toVar(), d = length(doOsi).toVar();
        // Szerokość dna: 0,3 km przy ścieku, 6 km przy wielkiej rzece. Węższe niż piksel blednie, a nie znika.
        const pol = min(exp(ile.sub(16).mul(0.2)).mul(560), zasieg.mul(0.62)).toVar(), widac = max(pol, piksel.mul(0.75)).toVar(), sila = min(pol.div(widac).mul(1.5), 1).mul(smoothstep(prog, prog.add(3), ile)).toVar();
        const dno = odw(smoothstep(widac.mul(0.75), widac.mul(1.2), d)).mul(sila).toVar(), rownina = odw(smoothstep(min(pol.mul(3.2), zasieg.mul(0.8)), min(pol.mul(5.5), zasieg), d)).mul(smoothstep(prog, prog.add(3), ile)).toVar();
        If(d.lessThan(bok), () => { bok.assign(d); });
        pas.assign(max(pas, rownina));
        If(dno.greaterThan(koryto), () => { koryto.assign(dno); przeplyw.assign(ile); });
        // Skarpa: grunt opada ku osi w wąskim pasie przy brzegu dna. Tylko od najbliższego odcinka: końce sąsiednich odcinków leżą w korycie
        // i sumowane robiły na nim rząd kropek.
        const u = d.div(widac).toVar();
        If(u.lessThan(blisko), () => {
          blisko.assign(u);
          brzeg.assign(doOsi.div(max(d, 1)).negate().mul(smoothstep(0.7, 1, u).mul(odw(smoothstep(1.1, 1.9, u))).mul(sila).mul(min(pol.div(widac), 1))));
        });
      });
    }); });
    return { koryto, pas, przeplyw, brzeg, bok, zasieg, panew: panew.sub(64).mul(2).toVar() };
  }

  /** Uskoki: proste progi o ostrej krawędzi, łagodnym grzbiecie i skończonej długości. `l` [m] odstęp, `wys` [m] wysokość progu, `ile` 0…1 udział. */
  function uskoki(m, P, l, i, wys, ile, os, piksel) {
    const dh = float(0).toVar(), dg = vec3(0).toVar(), linia = float(0).toVar(), wPolu = float(l).mul(2).toVar(), szer = max(piksel.mul(0.7), 260).toVar(), ostro = szer.div(wPolu).toVar(), widac = min(float(420).div(szer), 1).toVar();
    naroza(odbij(P, i).div(l), (r, los) => {
      const jest = step(los.w, ile).toVar();
      // Kierunek trzyma się osi krainy z odchyłką do ±35°.
      const kier = odbij(os, i).add(los.xyz.sub(0.5).mul(1.1)).toVar(); kier.divAssign(length(kier));
      const w = max(float(0.5).sub(dot(r, r)).mul(2), 0).toVar(), s = dot(r, kier).add(los.y.sub(0.5).mul(0.5)).toVar(), okno = w.mul(w).mul(jest).mul(los.z.mul(0.8).add(0.4)).toVar();
      const x = clamp(s.div(ostro), -4, 4).toVar(), e = exp(x.negate()), sig = float(1).div(e.add(1)).toVar(), zanik = exp(abs(s).mul(-5)).toVar();
      dh.addAssign(sig.sub(0.5).mul(2).mul(zanik).mul(okno)); dg.addAssign(kier.mul(sig.mul(sig.oneMinus()).mul(2).div(ostro).mul(okno).mul(zanik)));
      linia.assign(max(linia, exp(x.mul(x).mul(-0.6)).mul(min(okno.mul(3), 1))));
    });
    // Linia poszerzona do piksela blednie, bo próg ma 260 m.
    return { h: dh.mul(wys), g: naStyczna(m, odbij(dg, i)).mul(float(wys).div(wPolu)).mul(widac), linia: linia.mul(widac) };
  }

  /** Stożki wulkaniczne z kraterem na szczycie. `l` [m] odstęp siatki, promień do 0,55 l. `nierowno` — szum brzegu, bez niego z góry widać równe koła. */
  function stozki(m, P, l, i, ile, nierowno = float(0)) {
    const dh = float(0).toVar(), dg = vec3(0).toVar(), maska = float(0).toVar(), krater = float(0).toVar();
    naroza(odbij(P, i).div(l), (r, los) => {
      const jest = step(los.w, ile), ro = los.x.mul(0.2).add(0.09).toVar(), d = length(r).toVar(), u = d.div(ro).mul(nierowno.add(1)).toVar();
      If(u.lessThan(1).and(jest.greaterThan(0.5)), () => {
        const stok = u.oneMinus().toVar(), brzegK = los.y.mul(0.12).add(0.16).toVar(), wK = smoothstep(brzegK.mul(0.6), brzegK, u).oneMinus().toVar();
        const wys = ro.mul(float(l).mul(0.32)).toVar();
        dh.addAssign(stok.mul(stok.mul(0.5).add(0.5)).mul(wys).mul(wK.mul(0.55).oneMinus()));
        const poch = mix(stok.add(0.5).negate(), 2.4, wK).mul(wys).div(ro.mul(float(l).mul(2)));
        dg.addAssign(r.div(max(d, 1e-4)).mul(poch)); maska.assign(max(maska, smoothstep(0, 0.12, stok))); krater.assign(max(krater, wK));
      });
    });
    return { h: dh, g: naStyczna(m, odbij(dg, i)), maska, krater };
  }

  /** Wydmy podłużne: ostre grzbiety wzdłuż wiatru zachodniego, z rozwidleniami. `w` maska 0…1. */
  function wydmy(m, P, l, i, wys, piksel) {
    // Wzór ściśnięty wzdłuż równoleżnika: odległość od osi i wysokość nad równikiem zmieniają się tylko z szerokością.
    const ro = max(length(P.xz), 1).toVar(), Q = vec3(ro.add(P.x.mul(0.11)), P.y, P.z.mul(0.11)), n = t.szum(Q, l, i), waga = wchodzi(float(l).mul(0.7), piksel).toVar();
    const c = 2.6, v = n.w.mul(c).toVar(), znak = step(0, v).mul(2).sub(1).toVar(), grzbiet = max(abs(v).oneMinus(), 0).toVar();
    const naP = vec3(n.x.mul(P.x.div(ro)).add(n.x.mul(0.11)), n.y, n.x.mul(P.z.div(ro)).add(n.z.mul(0.11)));
    const dg = naStyczna(m, naP).mul(znak.mul(-c)).mul(step(0.001, grzbiet)).mul(grzbiet.add(0.35)).toVar();
    return { h: grzbiet.mul(grzbiet).mul(wys).mul(waga), g: dg.mul(wys).mul(waga), grzbiet: mix(0.3, grzbiet, waga) };
  }

  /** Spękania w wielokąty: vec3(szczelina 0…1, nachylenie do szczeliny). Płaska siatka na ścianie sześcianu, bok ok. `l` [m]. */
  function spekania(m, l, piksel, ziarno = 3) {
    const o = abs(m.P).toVar(), rzut = o.y.greaterThan(max(o.x, o.z)).select(m.P.xz, o.x.greaterThan(o.z).select(m.P.yz, m.P.xy)), q = rzut.div(l).toVar(), c = floor(q).toVar(), f = q.sub(c).toVar();
    const b1 = float(9).toVar(), b2 = float(9).toVar(), los1 = float(0).toVar();
    sasiedzi((i, j) => {
      const s = D.losowe(vec3(c.x.add(i), c.y.add(j), ziarno)).toVar(), d = vec2(i, j).add(s.xy.mul(0.8).add(0.1)).sub(f).toVar(), dd = dot(d, d).toVar();
      If(dd.lessThan(b1), () => { b2.assign(b1); b1.assign(dd); los1.assign(s.z); }).Else(() => { b2.assign(min(b2, dd)); });
    });
    const brzeg = sqrt(b2).sub(sqrt(b1)).toVar(), szer = max(piksel.mul(1.1).div(l), 0.05), jest = wchodzi(float(l), piksel);
    return { szczelina: odw(smoothstep(szer.mul(0.4), szer.mul(1.5), brzeg)).mul(min(float(0.09).div(szer), 1)).mul(jest), plyta: mix(0.5, los1, jest) };
  }
  return { splyw, uskoki, stozki, wydmy, spekania };
}
