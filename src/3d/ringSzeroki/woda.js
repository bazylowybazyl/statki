// WODA LĄDU: rzeki, jeziora i morza ringu na falach z `src/3d/ocean` (jedna symulacja na grę). Nad ringiem nie ma jasnego
// nieba: tafla odbija Ziemię nad głową, tarczę Słońca i czerń, a własną barwę bierze ze światła, które do niej dochodzi.
import { If, atan, clamp, dot, float, length, max, min, mix, normalize, saturate, smoothstep, sqrt, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CASCADE_SIZES, CASCADES, FFT_SIZE } from '../ocean/params.js';
import { cienCialUniforms } from '../slonce/cienCial.js';
import { okna, pakiet } from '../ocean/rzeka.js';
import { lf, l2 } from './terenTSL.js';
import { smugaListew } from './lampyToru.js';

/** Każde pasmo fal ma inny kierunek, żeby powtórki nie układały się w rzędy. */
export const OBROTY_FAL = [.42, 1.93, 3.31];
/** Wariancja nachylenia każdego pasma na jedną oś, zmierzona na widmie gry (`scripts/ring-teren/fale-cpu.mjs`). */
const WARIANCJA = [.0051, .0039, .0080];

/**
 * m [m] — miejsce względem oka po obwodzie i w poprzek, `stojaca` 0 rzeka … 1 morze, `piksel` [m].
 * Zwraca { stok: vec2 nachylenia, piana, reszta: wariancja nachylenia fal mniejszych od piksela, na jedną oś }.
 */
export function faleLadu(ocean, tekstury, m, faza, stojaca, brzeg, piksel, dx, dy) {
  const stok = vec2(0).toVar(), piana = float(0).toVar(), kres = [32, 3.2, .63], widoczne = float(0).toVar(), rzeczne = [.10, .34, .8];
  if (ocean) for (let i = 0; i < CASCADES; i++) {
    const L = CASCADE_SIZES[i], c = Math.cos(OBROTY_FAL[i]), s = Math.sin(OBROTY_FAL[i]), w = ocean.ring.wagi, waga = [w.x, w.y, w.z][i];
    If(waga.greaterThan(0).and(piksel.lessThan(kres[i])), () => {
      const uv = l2(vec2(m.x.mul(c).add(m.y.mul(s)), m.y.mul(c).sub(m.x.mul(s))).div(L).add(ocean.ring.fazy[i]).add(.5 / FFT_SIZE));
      const p = vec4(0).toVar(), t = lf(smoothstep(1.3, 5.5, piksel.mul(FFT_SIZE / L)));
      If(t.lessThan(1), () => { p.assign(texture(ocean.kod.mapa, uv).depth(i + CASCADES).level(0)); });
      If(t.greaterThan(0), () => {
        const pole = uv.sub(.5 / 32).fract().mul(32).add(vec2(i * 33 + .5, 33.5));
        p.assign(mix(p, texture(ocean.kod.mapa, pole.div(FFT_SIZE)).depth(2 * CASCADES).level(0), t));
      });
      const sila = lf(waga.mul(smoothstep(.35 * kres[i], kres[i], piksel).oneMinus()).mul(mix(rzeczne[i], 1, stojaca)));
      stok.addAssign(vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c))).mul(sila));
      piana.addAssign(p.w.mul(sila).mul([1, .35, .1][i])); widoczne.addAssign(sila.mul(sila).mul(WARIANCJA[i]));
    });
  }
  // Pasma wiatru: szkliste i zmarszczone połacie po kilka kilometrów, wyciągnięte z wiatrem. Próbka z mocno rozmytego poziomu, bo ostra
  // faktura gruntu rysowałaby na wodzie żyłki.
  // Cztery skale: od 160 km do kilkuset metrów. Każda gaśnie, zanim jej kafel zmaleje na ekranie do kilkudziesięciu pikseli, bo powtórki ułożyłyby się w kratę.
  const X = faza(14).x, Y = faza(12).y, uvW = vec2(X.add(faza(12).y.mul(2 * Math.PI).sin().mul(.02)), Y), sz = 1 / 24;
  const pole = (uv, skX, skY, dol) => texture(tekstury.grunt, uv).grad(max(dx.div(vec2(skX, skY)).abs(), vec2(dol, 0)), max(dy.div(vec2(skX, skY)).abs(), vec2(0, dol))).b.sub(.5);
  const q0 = pole(vec2(faza(17).x, faza(15).y.add(faza(17).x.mul(2 * Math.PI).sin().mul(.06))), 131072, 32768, sz * .5), q = pole(uvW.add(q0.mul(.5)), 16384, 4096, sz), q2 = pole(vec2(faza(12).x, faza(10).y).add(q.mul(.35)), 4096, 1024, sz * .7), q3 = pole(vec2(faza(10).x, faza(8).y).add(q2.mul(.3)), 1024, 256, sz * .7);
  const wiatr = lf(saturate(q0.mul(smoothstep(20, 160, piksel).mul(2.2).add(.6)).mul(smoothstep(1500, 350, piksel)).add(q.mul(2.7).mul(smoothstep(170, 60, piksel))).add(q2.mul(2.1).mul(smoothstep(44, 15, piksel))).add(q3.mul(1.3).mul(smoothstep(11, 4, piksel))).add(.45)));
  // Grzywacze tylko tam, gdzie wieje, i tylko z bliska: z daleka pojedyncze płatki piany wyglądały jak śnieg.
  piana.assign(smoothstep(.18, .85, piana).mul(smoothstep(.45, .85, wiatr)).mul(smoothstep(6, 1.2, piksel)).mul(.7));
  // Przybój: dwa poszarpane pasy piany przy brzegu morza i jeziora. Okno zna odległość od brzegu tylko do 20 m (cztery oczka po 5 m),
  // dalej stoi na tej liczbie, więc piana musi zgasnąć wcześniej.
  const szarp = texture(tekstury.grunt, faza(6)).grad(dx.div(64), dy.div(64)).b;
  const pasy = smoothstep(7, 1, brzeg.sub(szarp.mul(6))).max(smoothstep(3.5, 0, brzeg.sub(10).sub(szarp.sub(.5).mul(9)).abs()).mul(.6)).mul(smoothstep(18, 14, brzeg));
  piana.addAssign(pasy.mul(stojaca).mul(smoothstep(12, 3, piksel)).mul(smoothstep(.42, .62, szarp)));
  const cala = mix(WARIANCJA.reduce((s, w, i) => s + w * rzeczne[i] ** 2, 0), WARIANCJA[0] + WARIANCJA[1] + WARIANCJA[2], stojaca).add(.0035);
  return { stok, piana, reszta: lf(max(cala.sub(widoczne), .0035).mul(mix(.16, 1.55, wiatr.mul(wiatr).mul(.5).add(wiatr.mul(.5))))) };
}

/**
 * Nurt z bliska: zmarszczki i piana jadą z prądem rzeki (dwa okna adwekcji z `src/3d/ocean/rzeka.js`). `kier` — kierunek 0…1 i szerokość z okna.
 * Dokłada się do wyniku `faleLadu`. Płytko, przy łachach i w zwężeniach, woda się burzy, głębia płynie gładko.
 */
export function nurtRzeki(f, { mapa, kier, stojaca, glebia, faza, piksel, brzeg, czas }) {
  if (mapa) If(stojaca.lessThan(.5).and(piksel.lessThan(7)), () => {
    const d = l2(kier.xy.sub(.5).mul(2)), dir = l2(d.div(max(d.length(), .05))), plytko = lf(smoothstep(.16, .05, glebia)), bieg = lf(mix(1.5, 3.4, plytko)), moc = lf(smoothstep(7, 2.2, piksel).mul(stojaca.oneMinus()));
    const o = okna(czas.mul(.31).add(texture(mapa, faza(9)).level(3).b.mul(.7)));
    // Boki 40, 10 i 2,5 m. Wzór jest ciągnięty wzdłuż prądu, bo okno przesuwa się o całą drogę wody.
    for (const [bit, sila, pian] of [[5, .10, .55], [3, .16, .40], [1, .15, .22]]) {
      const bok = 1.2585 * (1 << bit), p = pakiet(mapa, faza(bit), dir.mul(bieg.mul(1 / (.31 * bok))), o, lf(max(piksel.mul(256 / bok), 1).log2()), .03), w = lf(smoothstep(bok / 3, bok / 10, piksel).mul(moc));
      f.stok.addAssign(p.rg.mul(sila * 2.6).mul(w).mul(plytko.mul(.9).add(.45)));
      f.piana.addAssign(smoothstep(.02, .16, p.b.mul(pian).add(plytko.mul(.05)).add(smoothstep(5, 0, brzeg).mul(.015)).sub(.05)).mul(w).mul(plytko.mul(.38).add(.06)));
    }
  });
  f.piana.assign(saturate(f.piana));
}

/**
 * Światło Ziemi w kierunku R z punktu P (względem oka). `miekko` — rozmycie brzegu tarczy, `ziemia.a` mówi, ile kierunku zasłania.
 * `chmury` 0…1 — pokrywa chmur w miejscu, które to odbicie pokazuje: bez niej tafla pod Ziemią miałaby jeden równy odcień.
 */
function ziemiaWKierunku(P, R, miekko, chmury) {
  const C = cienCialUniforms, c = C.poswiata.xyz.sub(P).div(C.poswiata.w.max(1)).toVar(), b = lf(dot(R, c)), h = lf(sqrt(max(dot(c, c).sub(b.mul(b)), 0)));
  const tarcza = lf(smoothstep(miekko.add(1.004), miekko.negate().add(.996), h).mul(smoothstep(0, .02, b)).mul(C.poswiata.w.greaterThan(1).select(float(1), float(0))));
  const n = R.mul(b.sub(sqrt(max(float(1).sub(h.mul(h)), 0)))).sub(c).toVar(), dzien = lf(dot(n, normalize(C.slonce.xyz.sub(C.poswiata.xyz).add(vec3(0, 0, 1e-3)))));
  // Miarą jest barwa Ziemi na niebie, bez dzielenia przez π: tak samo liczy się w grze ląd. Skraj tarczy ma niebieskie powietrze.
  const barwa = C.poswiataBarwa.mul(smoothstep(-.10, .16, dzien).mul(max(dzien, .05))).mul(mix(mix(vec3(.42, .66, 1.12), vec3(1.72, 1.74, 1.76), chmury), vec3(.80, 1.06, 1.42), smoothstep(.90, 1, h).mul(.75)));
  return vec4(barwa, tarcza);
}
/** Pokrywa chmur Ziemi tam, gdzie patrzy odbicie: łuki frontów z faktury gruntu, rozmyte tak samo jak sama tafla. */
function chmuryWOdbiciu(P, R, sigma, faktura) {
  const C = cienCialUniforms, c = C.poswiata.xyz.sub(P).div(C.poswiata.w.max(1)).toVar(), b = lf(dot(R, c)), h2 = lf(max(dot(c, c).sub(b.mul(b)), 0)), n = R.mul(b.sub(sqrt(max(float(1).sub(h2), 0)))).sub(c).toVar();
  // Kafel faktury na 2600 km. Odbicie w falach rozmywa się tym mocniej, im wyżej tafla pokazuje Ziemię.
  const kat = atan(n.y, n.x), uv = vec2(kat.mul(15 / (2 * Math.PI)), n.z.mul(15 / (2 * Math.PI))), lod = lf(clamp(sigma.mul(44).log2(), 0, 5.5));
  const q = texture(faktura, uv.mul(vec2(1, .72)).add(vec2(n.z.mul(3.1).sin().mul(.12), 0))).level(lod).b.sub(.5), w = texture(faktura, uv.mul(2.63).add(.37)).level(lod.add(1)).b.sub(.5);
  // Przy samym skraju tarczy wzór zbiegałby się w linię, więc tam przechodzi w równy odcień.
  return lf(mix(float(.30), smoothstep(-.12, .22, q.add(w.mul(.5))), smoothstep(.999, .972, h2)));
}
/** Druga strona obręczy unosi się nad horyzontem jako świetlisty łuk i kładzie na wodzie smugę. `w` — osie, d punktu [m], promień i szerokość lądu. */
function lukWKierunku(R, w, rozrzut) {
  const gora = lf(max(dot(R, w.pion), 0)), wzd = lf(dot(R, w.wzdluz)), bok = lf(dot(R, w.wGlab)), plaski = lf(max(sqrt(gora.mul(gora).add(wzd.mul(wzd))), 1e-3)), se = lf(gora.div(plaski)), ce = lf(wzd.div(plaski));
  const cieciwa = lf(se.mul(2 * w.r)), d = lf(w.d.add(bok.div(plaski).mul(cieciwa))), s = lf(cieciwa.mul(rozrzut.mul(2).mul(gora).add(.012)).add(1500));
  const wPasie = lf(smoothstep(s.negate(), s, d).mul(smoothstep(s.negate(), s, d.negate().add(w.szer))));
  // Miejsce trafienia leży pod dwukrotnym kątem wzniesienia. Świeci tam, gdzie Słońce stoi nad lądem, a nie za Ziemią.
  const st = lf(se.mul(ce).mul(2)), ct = lf(ce.mul(ce).sub(se.mul(se)).mul(1)), slonce = lf(dot(w.slonce, w.pion).mul(ct).sub(dot(w.slonce, w.wzdluz).mul(st)));
  return vec4(vec3(.160, .185, .110).mul(max(slonce, 0).mul(1.48).mul(smoothstep(.34, .31, slonce))).add(vec3(.0022, .0028, .0038)), wPasie.mul(smoothstep(0, .004, se)));
}

const WEZLY = [-2, -1.25, -.6, 0, .6, 1.25, 2], WAGI = WEZLY.map((x) => Math.exp(-x * x / 2)), SUMA = WAGI.reduce((a, b) => a + b);

/**
 * Składa światło tafli. `fale.stok` — fale, które widać, `fale.reszta` — wariancja nachylenia fal mniejszych od piksela. Te drugie rozciągają
 * odbicie Ziemi w pas i robią ze Słońca ścieżkę blasku, więc odbicie liczy się dla siedmiu nachyleń w stronę oka i od oka.
 * `glab` — barwa słupa wody (albedo), `oswietlenie` — światło na poziomej tafli, `mocSlonca` — z cieniem gór i planet.
 */
export function swiatloWody({ P, V, osie, glab, oswietlenie, mocSlonca, fale, faktura, listwy, podTorem }) {
  const { pion, wzdluz, wGlab, slonce } = osie, sigma = lf(sqrt(fale.reszta)), N = normalize(pion.sub(wzdluz.mul(fale.stok.x)).sub(wGlab.mul(fale.stok.y))).toVar();
  const vh = V.sub(pion.mul(dot(V, pion))).toVar(), ku = vh.div(max(length(vh), 1e-3)).toVar(), miekko = lf(sigma.mul(.23).add(.004));
  const srodek = N.mul(max(dot(N, V), .02).mul(2)).sub(V).toVar(); srodek.addAssign(pion.mul(max(dot(srodek, pion).negate(), 0).mul(2)));
  const chmury = chmuryWOdbiciu(P, normalize(srodek), sigma, faktura);
  const odbicie = vec3(0).toVar(), odbija = float(0).toVar(), suma = float(1e-4).toVar();
  WEZLY.forEach((x, i) => {
    const n = normalize(N.add(ku.mul(sigma.mul(x)))).toVar(), c = lf(dot(n, V));
    If(c.greaterThan(.004), () => {
      const F = lf(float(1).sub(c).pow(5).mul(.98).add(.02)), waga = lf(c.mul(WAGI[i] / SUMA)), R = n.mul(c.mul(2)).sub(V).toVar();
      R.addAssign(pion.mul(max(dot(R, pion).negate(), 0).mul(2)));      // odbicie pod horyzont wraca od sąsiedniej fali
      const Z = ziemiaWKierunku(P, R, miekko, chmury).toVar(), L = lukWKierunku(R, osie, sigma).toVar();
      odbicie.addAssign(mix(L.rgb.mul(L.a), Z.rgb, Z.a).mul(F.mul(waga))); odbija.addAssign(F.mul(waga)); suma.addAssign(waga);
    });
  });
  odbicie.divAssign(suma); odbija.divAssign(suma);
  // Listwy mostu kładą na falach dwie długie smugi.
  If(podTorem.greaterThan(0), () => {
    const c = lf(max(dot(N, V), .02)), R = N.mul(c.mul(2)).sub(V); odbicie.addAssign(smugaListew(listwy, vec2(dot(R, wGlab), dot(R, pion)), sigma).mul(float(1).sub(c).pow(5).mul(.98).add(.02)).mul(podTorem));
  });
  // Słońce: rozkład nachyleń fal niewidocznych (Beckmann) z zasłanianiem fal przez fale. Nisko nad horyzontem to on robi ścieżkę blasku.
  const a2 = lf(clamp(fale.reszta.mul(2), .004, .12)), h = normalize(slonce.add(V).add(pion.mul(1e-5))).toVar(), nh = lf(clamp(dot(N, h), .02, 1)), hv = lf(clamp(dot(h, V), 0, 1)), nl = lf(clamp(dot(N, slonce), .01, 1)), nv = lf(clamp(dot(N, V), .03, 1));
  const n2 = lf(nh.mul(nh)), D = n2.sub(1).div(n2.mul(a2)).exp().div(a2.mul(n2).mul(n2).mul(Math.PI)), F = float(1).sub(hv).pow(5).mul(.98).add(.02);
  const zakryte = (q) => sqrt(a2.mul(float(1).div(q.mul(q)).sub(1)).add(1)).sub(1).mul(.5), widac = float(1).div(zakryte(nl).add(zakryte(nv)).add(1));
  const surowy = lf(D.mul(F).mul(widac).div(nv.mul(4)).mul(Math.PI).mul(smoothstep(-.02, .03, dot(pion, slonce))));
  // Ścieżka Słońca nasyca się tuż nad bielą, więc widać na niej fale i pasma wiatru, a poświata nie zalewa kadru.
  const blask = float(1).sub(surowy.div(-3.4).exp()).mul(.95).mul(mocSlonca);
  const biel = vec3(.72, .76, .78).mul(oswietlenie.add(vec3(1, .95, .86).mul(mocSlonca.mul(.10))));
  return mix(glab.mul(oswietlenie).mul(float(1).sub(odbija)).add(odbicie).add(vec3(1, .95, .86).mul(blask)), biel, saturate(fale.piana).mul(.85));
}
