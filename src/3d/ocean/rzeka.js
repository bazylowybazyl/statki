// Adaptacja flow.wgsl, solver.wgsl (packet) i water.wgsl z Salmon Run, 47a7e346.
// Peter (petergpt) i współtwórcy, MIT, public/licencje/salmon-run.txt.
import { If, abs, clamp, cross, dot, float, fract, inverseSqrt, length, max, min, mix, saturate,
  smoothstep, texture, vec2, vec3, vec4 } from 'three/tsl';

const odw = x => float(1).sub(x);
const SRODEK = vec4(128 / 255, 128 / 255, 128 / 255, 0.46);
const STOK = -2 * Math.PI * 2.45 / 0.38; // RG widma to pochodne B pomnożone przez -0,38 / (2π · 2,45)

// Dwa okna adwekcji. W chwili zawinięcia jednego cały obraz niesie drugie.
// Kiedy próbki się rozchodzą, mieszanie obniża wariancję i rzeka pulsuje.
export function okna(faza) {
  const a = fract(faza).sub(0.5).toVar(), b = fract(a).sub(0.5).toVar();
  const w = smoothstep(0, 0.5, abs(a)).toVar();
  return { a, b, w, wspolna: w.mul(odw(w)).mul(2).toVar() };
}

export function pakiet(mapa, uv, ds, o, lod, skala) {
  const czytaj = t => texture(mapa, uv.sub(ds.mul(t))).level(lod);
  const luka = length(ds).mul(0.5).toVar();
  const rozdzial = luka.div(luka.add(skala)).toVar();
  const korekta = inverseSqrt(odw(o.wspolna.mul(rozdzial))).sub(rozdzial.mul(0.126));
  return mix(czytaj(o.a), czytaj(o.b), o.w).sub(SRODEK).mul(korekta).toVar();
}

// Mapa kamieni ma rozdzielczość ok. 30 cm. Patrząc pod prąd szukamy
// przeszkody, za którą prędkość spada i strugi z obu stron zbiegają się.
function sladGlazu(u, v, os, bok, kamienie) {
  const slad = vec2(0).toVar();
  if (!kamienie) return slad;
  const d = length(v.pos.sub(vec3(0, 0, u.wys))).toVar();
  const R = kamienie.promien;
  If(d.lessThan(R).and(kamienie.aktywne.greaterThan(0)), () => {
    const glaz = kamienie.przeszkody(v.pos, os, bok);
    const a = glaz(0.6, 0.41).toVar(), b = glaz(0.6, -0.41).toVar();
    const ogon = max(glaz(0.45), max(glaz(1.13).mul(0.81), glaz(1.93).mul(0.43)));
    const wir = max(ogon, a.add(b).mul(0.53)).add(glaz(-0.25).mul(0.48));
    slad.assign(vec2(saturate(wir), b.sub(a)).mul(odw(smoothstep(R * 0.55, R, d))));
  });
  return slad;
}

// Płycizny w osiach planety, niezależne od przebiegu odcinków D8. Większa
// prędkość nad ławicą podnosi grzbiet. Fr² ≈ 1 wyznacza początek odskoku.
// Ten sam profil trafia do siatki, głębi i normalnej, również na szwie globu.
export function bystrza(u, v, mapa, delta, os, dir, predkosc, brzeg, krok, detal = null) {
  const p = u.fale.punkt.add(delta).toVar();
  const bok = cross(dir, os).toVar();
  const rzut = (q, a, b) => vec2(dot(q, a), dot(q, b));
  const A = vec3(1, -1, 2), B = vec3(1, 2, 1), C = vec3(1, 2, 0), D = vec3(0, 0, 2);
  const dno = texture(mapa, rzut(p, C, D).div(512)).level(0).sub(SRODEK).toVar();
  // Dwie projekcje zapobiegają równoległym pasom na zboczach globu,
  // gdzie jedna z osi widma jest niemal prostopadła do płaszczyzny rzeki.
  const garb = texture(mapa, rzut(p, A, B).div(128)).level(0).sub(SRODEK).toVar();
  const lawica = smoothstep(-0.15, 0.34, dno.b.add(dno.g.mul(0.42)).add(garb.g.mul(0.56))).toVar();
  const spad = smoothstep(0.0006, 0.022, v.nurt.z).toVar();
  const glebia = min(max(brzeg, 0).mul(0.124), v.nurt.w.mul(500).add(1.3));
  const glebokosc = max(0.068, glebia.mul(odw(lawica.mul(0.87)))).toVar();
  const bieg = predkosc.mul(lawica.mul(0.41).add(0.94)).add(bok.mul(dno.r.mul(0.83))).toVar();
  const fr2 = dot(bieg, bieg).div(glebokosc.mul(u.ladowisko.rzeka.g));
  const prog = smoothstep(0.46, 1.12, fr2).mul(spad.sqrt().mul(0.72).add(0.28)).toVar();
  const wir = saturate(prog.mul(0.64).add(lawica.mul(0.21)).add(spad.mul(0.54))).toVar();
  const fala = (a, b, f, L) => vec4(a.mul(f.x).add(b.mul(f.y)).mul(STOK / L), f.z);
  const o = okna(u.czas.mul(0.37).add(dno.b.mul(0.32)));
  const ruch = pakiet(mapa, rzut(p, C, D).div(64), rzut(bieg, C, D).mul(2.7 / 64), o, 0, 0.03);
  const wys = fala(A, B, garb, 128).mul(wir.mul(0.56).add(0.045))
    .add(fala(C, D, ruch, 64).mul(wir.mul(0.26).add(0.09)))
    .mul(odw(smoothstep(0.38, 1.7, krok))).toVar();
  if (detal) {
    // Stały dryf wzdłuż zakola. Tylko różnicę między nim i miejscowym
    // prądem cofamy w oknach. Bąble i pasma piany zachowują wspólną drogę.
    const k = v.koryto, tempo = clamp(k.z, 0.25, 4);
    const slad = sladGlazu(u, v, os, bok, detal.podstawa);
    const film = okna(u.czas.mul(0.83).add(dno.r.mul(0.34)));
    const q = k.xy.sub(vec2(0, fract(u.czas.mul(1.25 / 128)).mul(128)))
      .add(garb.rg.mul(0.87)).add(ruch.rg.mul(0.39)).add(dno.rg.mul(2.4)).toVar();
    const ds = vec2(dot(bieg, bok).add(slad.y.mul(0.76)),
      dot(bieg, os).mul(tempo).mul(odw(slad.x.mul(0.64))).sub(1.25)).div(0.83).toVar();
    const pas = (x, y, skala) => {
      const inv = vec2(1 / x, 1 / y);
      return pakiet(mapa, q.mul(inv), ds.mul(inv), film, max(1, detal.skala.mul(256 / Math.min(x, y))).log2(), skala);
    };
    const smugi = pas(32, 64, 0.027), drobne = pas(16, 8, 0.012), puch = pas(3, 2, 0.004);
    const stok = smugi.rg.mul(0.13).add(drobne.rg.mul(0.23)).add(puch.rg.mul(0.155));
    const moc = wir.mul(0.33).add(0.58).add(slad.x.mul(0.87)).mul(k.w).mul(odw(smoothstep(0.4, 3.8, krok)));
    detal.drobne.assign(vec4(bok.mul(stok.x).add(os.mul(stok.y)), drobne.b.mul(0.18)).mul(moc));
    // Osobno powietrze w wodzie i cienka, porwana warstwa na powierzchni.
    const piana = smugi.b.mul(0.49).add(drobne.b.mul(0.45)).add(puch.r.mul(0.26));
    const babel = drobne.a.mul(0.61).add(puch.a.mul(0.57));
    const czolo = smoothstep(0.015, 0.24, wys.w.add(ruch.b.mul(0.16)));
    const brzegowa = odw(smoothstep(0, 2.6, glebokosc)).mul(0.11);
    const gestosc = wir.mul(0.27).add(czolo.mul(wir.mul(0.28).add(0.12))).add(brzegowa)
      .add(slad.x.mul(0.54)).add(0.075).toVar();
    const nitki = smoothstep(0.356, 0.752, gestosc.add(piana).add(babel.mul(0.24)));
    const pory = smoothstep(0.358, 0.67, gestosc.add(piana.mul(0.91)).add(babel.mul(0.58)));
    const biel = saturate(nitki.mul(0.473).add(pory.mul(0.55))).mul(smoothstep(0.052, 0.301, gestosc));
    const powietrze = saturate(gestosc.add(piana.mul(0.78))).mul(smoothstep(0.06, 0.52, gestosc));
    const rozpad = clamp(puch.g.mul(0.93).add(drobne.r.mul(0.45)).add(0.63), 0.18, 0.97);
    detal.piana.assign(vec2(biel.mul(rozpad), powietrze).mul(mix(0.36, 1, k.w)));
  }
  return wys;
}

// Odbicie od granicy powietrze–woda (n = 1,333), obie polaryzacje.
export function fresnelRzeki(c) {
  const k = c.pow2().mul(0.5625).add(0.4375).sqrt().toVar();
  const r = (x, y) => x.sub(y).div(x.add(y)).pow2();
  return r(c.mul(0.75), k).add(r(c, k.mul(0.75))).mul(0.5);
}
