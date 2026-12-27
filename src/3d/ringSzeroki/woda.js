// WODA LĄDU: rzeki, jeziora i morza ringu na falach z `src/3d/ocean` (jedna symulacja na grę). Nad ringiem nie ma jasnego
// nieba: tafla odbija Ziemię nad głową, tarczę Słońca i czerń, a własną barwę bierze ze światła, które do niej dochodzi.
import { If, clamp, dot, float, max, min, mix, normalize, saturate, smoothstep, sqrt, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CASCADE_SIZES, CASCADES, FFT_SIZE } from '../ocean/params.js';
import { cienCialUniforms } from '../slonce/cienCial.js';
import { lf, l2 } from './terenTSL.js';

/** Każde pasmo fal ma inny kierunek, żeby powtórki nie układały się w rzędy. */
export const OBROTY_FAL = [.42, 1.93, 3.31];

/**
 * m [m] — miejsce względem oka po obwodzie i w poprzek, `stojaca` 0 rzeka … 1 morze, `piksel` [m].
 * Zwraca { stok: vec2 nachylenia, piana, szorstkosc }.
 */
export function faleLadu(ocean, tekstury, m, faza, stojaca, brzeg, piksel, dx, dy) {
  const stok = vec2(0).toVar(), piana = float(0).toVar(), kres = [32, 3.2, .63];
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
      const sila = lf(waga.mul(smoothstep(.35 * kres[i], kres[i], piksel).oneMinus()).mul(mix([.10, .34, .8][i], 1, stojaca)));
      stok.addAssign(vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c))).mul(sila));
      piana.addAssign(p.w.mul(sila).mul([1, .35, .1][i]));
    });
  }
  // Pasma wiatru: szkliste i zmarszczone połacie po kilka kilometrów, widoczne z góry także tam, gdzie fal już nie ma.
  const q = texture(tekstury.grunt, faza(13)).grad(dx.div(8192), dy.div(8192)).b.add(texture(tekstury.grunt, faza(11).yx).grad(dx.yx.div(2048), dy.yx.div(2048)).b.mul(.6));
  const wiatr = lf(saturate(q.sub(.5).mul(1.6).add(.1)));
  // Przybój: dwa poszarpane pasy piany przy brzegu morza i jeziora. Okno zna odległość od brzegu tylko do 20 m (cztery oczka po 5 m),
  // dalej stoi na tej liczbie, więc piana musi zgasnąć wcześniej.
  const szarp = texture(tekstury.grunt, faza(6)).grad(dx.div(64), dy.div(64)).b;
  const pasy = smoothstep(7, 1, brzeg.sub(szarp.mul(6))).max(smoothstep(3.5, 0, brzeg.sub(10).sub(szarp.sub(.5).mul(9)).abs()).mul(.6)).mul(smoothstep(18, 14, brzeg));
  piana.addAssign(pasy.mul(stojaca).mul(smoothstep(12, 3, piksel)).mul(smoothstep(.42, .62, szarp)));
  return { stok, piana: lf(saturate(piana)), wiatr, szorstkosc: lf(mix(.045, .16, wiatr).mul(mix(.45, 1, stojaca)).add(smoothstep(1, 60, piksel).mul(.09))) };
}

/** Tarcza Ziemi widziana w kierunku R z punktu P (względem oka): światło odbite od dziennej strony, w nocy nic. */
export function ziemiaWLustrze(P, R, rozmycie) {
  const C = cienCialUniforms, r = C.poswiata.w.max(1), c = C.poswiata.xyz.sub(P).div(r).toVar(), b = lf(dot(R, c));
  const h = lf(sqrt(max(dot(c, c).sub(b.mul(b)), 0))), tarcza = lf(smoothstep(rozmycie.add(1.012), rozmycie.mul(-1).add(.996), h).mul(b.greaterThan(0).select(float(1), float(0))));
  const n = R.mul(b.sub(sqrt(max(float(1).sub(h.mul(h)), 0)))).sub(c).toVar(), S = normalize(C.slonce.xyz.sub(C.poswiata.xyz).add(vec3(0, 0, 1e-3))), dzien = lf(dot(n, S));
  const brzeg = lf(smoothstep(.90, 1, h));
  // Pas powietrza na skraju tarczy jest jaśniejszy i niebieski.
  const barwa = C.poswiataBarwa.mul(1.15 / Math.PI).mul(max(dzien.add(.04), 0)).mul(mix(vec3(1), vec3(.62, 1.05, 1.9), brzeg.mul(.75)));
  return barwa.mul(tarcza).mul(C.poswiata.w.greaterThan(1).select(float(1), float(0)));
}

/** Składa światło tafli. `glab` — barwa słupa wody (albedo), `pada` — Słońce na poziomej tafli, `mocSlonca` — z cieniem gór i planet. */
export function swiatloWody({ P, V, N, pion, slonce, glab, oswietlenie, mocSlonca, fale }) {
  const c = lf(clamp(dot(N, V), .02, 1)), a = fale.szorstkosc, F = lf(float(1).sub(c).pow(5).mul(float(1).sub(a.mul(1.6))).mul(.98).add(.02));
  const R = normalize(V.negate().add(N.mul(dot(N, V).mul(2)))).toVar();
  R.addAssign(pion.mul(max(dot(R, pion).negate(), 0).mul(2)));      // odbicie pod horyzont wraca od sąsiedniej fali
  const ziemia = ziemiaWLustrze(P, R, a.mul(.5));
  const h = normalize(slonce.add(V).add(pion.mul(1e-5))), nh = lf(saturate(dot(N, h))), hv = lf(saturate(dot(h, V))), nl = lf(saturate(dot(N, slonce)));
  const a2 = lf(a.mul(a)), m = nh.mul(nh).mul(a2.sub(1)).add(1), D = a2.div(m.mul(m).mul(Math.PI).max(1e-6)), Fs = float(1).sub(hv).pow(5).mul(.98).add(.02);
  const blask = min(D.mul(Fs).mul(nl).div(max(c, .12).mul(4)).mul(9), 14).mul(mocSlonca);
  const biel = vec3(.72, .76, .78).mul(oswietlenie);
  return mix(glab.mul(oswietlenie).mul(float(1).sub(F)).add(ziemia.mul(F)).add(vec3(1, .95, .86).mul(blask)), biel, fale.piana.mul(.85));
}
