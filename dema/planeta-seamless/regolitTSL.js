// Grunt ciała bez cieczy na siatce Planety 21: kształt wspólny (Merkury, Luna, Wenus), piksel dla ciał bez powietrza.
// Grunt pod chmurami rysuje `suchyGruntTSL.js`. Kształt liczy ten sam wzór co
// `src/game/planeta21/regolit.js` (kamera i fizyka), więc zmiana tutaj to zmiana tam. Światło powstaje w pikselu.
// Nie ma nieba, które rozjaśnia cień, dlatego bryłę pokazują głównie cienie: gór z pomiaru i każdego krateru osobno.
import * as THREE from 'three/webgpu';
import { Fn, If, cross, dFdx, dFdy, dot, exp, float, floor, fract, length, log2, max, min, mix, normalize, smoothstep, sqrt, step,
  texture, texture3D, textureLoad, vec2, vec3, vec4 } from 'three/tsl';
import { AMPLITUDY, N, SKALE, kierunek } from './pole.js';
import { NACHYLENIE } from '../../src/game/planeta21/regolit.js';
import { BIAS, RAZY } from '../../src/game/planeta21/rzezbaPomiaru.js';
import { GRZBIET_KRATERU, SZCZEGOL_KRATERU } from '../../src/game/planeta21/kratery.js';
import { krateryOktawy } from './krateryTSL.js';
import { falda, jezory, ksztaltKopuly } from './lawaTSL.js';
import { rzezbaPomiaru } from './rzezbaTSL.js';
import { faktura } from './podloze.js';
import { barwaProfilu } from './profil.js';
import { zasiegRumoszu } from './roslinnosc.js';
import { adresOktawy, jedenMinus, komorkiPola, kolorSceny, lokalnaFaza, oczkaPomiaru, odbij, odstepSiatki, rzezbaStoku,
  wagaSiatki, wierzcholekNaKuli } from './planeta.js';

// Cień gór: odległości próbek w stronę Słońca [m]. Przy Słońcu 5° nad horyzontem szczyt 5 km sięga cieniem 57 km.
const CIEN_OD = 850, CIEN_DO = 78000, CIEN_KROK = 1.17;
// Faktura gruntu z bliska: bez żlebów (nie było tu wody), tylko okruchy i ziarno.
const ZIARNO = [[11, 3, 0.5], [14, 4, 0.9]];

export const zmienna = (typ, x) => { const v = typ.toVar(); v.assign(x); return v; };
export const wOsiach = (u, a) => vec3(dot(a, u.E), dot(a, u.N), dot(a, u.Z));

export function mapaStokow(p) {
  const t = new THREE.DataTexture(p.stoki ?? null, p.w, p.h, THREE.RGFormat);
  t.name = 'Regolit — nachylenie z pomiaru';
  if (p.stoki) t.needsUpdate = true;
  return t;
}

// x — nachylenie na miejscu, y — w okolicy.
function nachylenie(tex, { xy, adres }) {
  const ij = floor(xy).toVar(), f = fract(xy).toVar();
  const t = (x, y) => {
    const b = textureLoad(tex.stoki, adres(ij.add(vec2(x, y)))).rg.toVar();
    return b.mul(b);
  };
  return mix(mix(t(0, 0), t(1, 0), f.x), mix(t(0, 1), t(1, 1), f.x), f.y).mul(NACHYLENIE);
}

export const udzialKraterow = ([, rownina, wyzyna], w) => mix(float(rownina), wyzyna, w);

/** Wierzchołek: zmierzona wysokość, fale regolitu i kratery, każde do rozmiaru, który niesie siatka. */
export function gruntRegolitu(p, tex, u, v) {
  const { prog, fale, kratery, lawa } = p.profil.regolit, oczko = Math.PI * p.R / p.h / RAZY;
  return Fn(() => {
    const { odleglosc, lokalne, przes, dir } = wierzcholekNaKuli(u, p.R);
    const komorki = komorkiPola(p, u, lokalne, dir, odleglosc);
    const odstep = odstepSiatki(odleglosc, u).toVar();
    const n = nachylenie(tex, komorki).toVar(), wyzyna = smoothstep(prog[0], prog[1], n.x).toVar();
    const stara = smoothstep(prog[0], prog[1], min(n.x, n.y)).toVar();
    // Gdy trójkąty nie rozróżniają oczek pomiaru, czytamy jego uśrednione poziomy. Inaczej ślizgająca się siatka
    // przy każdym ruchu odtwarzałaby inny kształt.
    const dokladnie = jedenMinus(smoothstep(oczko * 0.34, oczko * 0.66, odstep)).toVar();
    const h = float(0).toVar();
    If(dokladnie.greaterThan(0), () => {
      const q = oczkaPomiaru(p, u, lokalne, komorki, odleglosc).toVar();
      h.assign(rzezbaPomiaru(tex.pasma, q, u.oczko.xy, p.rzezba.w, p.rzezba.h).x.add(BIAS));
    });
    If(dokladnie.lessThan(1), () => {
      const uv = floor(komorki.xy0).add(komorki.xy).add(0.5).div(vec2(p.w, p.h));
      const srednia = texture(tex.pasma, uv, log2(max(1, odstep.mul(3 / oczko)))).r.add(BIAS);
      h.assign(mix(srednia, h, dokladnie));
    });
    const falowanie = float(0).toVar(), pole = lawa ? float(0).toVar() : null;
    for (let i = fale.od; i <= fale.do; i++) {
      const waga = wagaSiatki(SKALE[i], odstep).toVar();
      If(waga.greaterThan(0), () => {
        let n = rzezbaStoku(tex.szum, lokalnaFaza(u, przes, i), u.wezel[i], true);
        const wJezorach = lawa?.wagi.find(([k]) => k === i), wFaldach = lawa?.faldy.find(([k]) => k === i);
        if (wJezorach) pole.addAssign(n.mul(waga).mul(wJezorach[1]));
        if (wFaldach) n = falda(n, wyzyna.mul(wFaldach[1]));
        falowanie.addAssign(n.mul(waga)
          .mul(mix(float(p.fale[i][0]), p.fale[i][1], wyzyna)).mul(kierunek(i) * AMPLITUDY[i]));
      });
    }
    h.addAssign(falowanie);
    if (lawa) {
      h.addAssign(jezory(lawa, pole, odstep.mul(4 / SKALE[lawa.wagi[0][0]])).x.mul(jedenMinus(wyzyna)));
      for (const [i, rownina, naWyzynie, odmiana] of lawa.kopuly) {
        const waga = wagaSiatki(SKALE[i] * SZCZEGOL_KRATERU, odstep).toVar();
        If(waga.greaterThan(0), () => {
          h.addAssign(krateryOktawy(tex.szum, lokalnaFaza(u, przes, i).toVar(), u.wezel[i], odbij(dir, i).toVar(),
            mix(float(rownina), naWyzynie, wyzyna).toVar(), { zatarcie: 1, odmiana, ksztalt: ksztaltKopuly }).w.mul(SKALE[i]).mul(waga));
        });
      }
    }
    for (const oktawa of kratery) {
      const i = oktawa[0], waga = wagaSiatki(SKALE[i] * SZCZEGOL_KRATERU, odstep).toVar();
      If(waga.greaterThan(0), () => {
        const k = krateryOktawy(tex.szum, lokalnaFaza(u, przes, i).toVar(), u.wezel[i], odbij(dir, i).toVar(),
          udzialKraterow(oktawa, stara).toVar(), { zatarcie: oktawa[3], odmiana: oktawa[4] });
        h.addAssign(k.w.mul(SKALE[i]).mul(waga));
      });
    }
    const pos = lokalne.add(lokalne.div(p.R).add(vec3(0, 0, 1)).mul(h)).sub(vec3(0, 0, u.baza)).toVar();
    if (u.ladowisko?.odksztalc) pos.assign(u.ladowisko.odksztalc(pos));
    v.delta.assign(przes);
    v.warunki.assign(vec4(h, n.x, odleglosc, min(n.x, n.y)));
    v.pos.assign(pos);
    if (u.walka) u.walka.wierzcholek(pos);
    return pos;
  })();
}

/** Zmierzony teren w pikselu, z filtrem do jego rozmiaru: wysokość, nachylenie i współrzędne mapy orbitalnej. */
export function pomiarWPikselu(p, tex, u, v, { dir, cosLat, wschod, polnoc, dx, dy, dlugi }) {
  const krok = Math.PI * p.R / p.h, oczko = krok / RAZY;
  // Zmierzona rzeźba: x wysokość − BIAS, yz przyrost [m/m] na wschód i północ.
  const lokalne = wOsiach(u, v.delta).toVar(), komorki = komorkiPola(p, u, lokalne, dir, v.warunki.z);
  const uv = floor(komorki.xy0).add(komorki.xy).add(0.5).div(vec2(p.w, p.h)).toVar();
  const pomiar = vec3(0).toVar(), dokladnie = jedenMinus(smoothstep(oczko * 0.4, oczko * 0.9, dlugi)).toVar();
  const naUv = d => vec2(dot(d, wschod).div(cosLat), dot(d, polnoc)).div(vec2(p.w, p.h).mul(krok)).toVar();
  const gx = naUv(dx), gy = naUv(dy);
  If(dokladnie.greaterThan(0), () => {
    const r = rzezbaPomiaru(tex.pasma, oczkaPomiaru(p, u, lokalne, komorki, v.warunki.z).toVar(), u.oczko.xy, p.rzezba.w, p.rzezba.h);
    pomiar.assign(vec3(r.x, r.yz.div(oczko)));
  });
  If(dokladnie.lessThan(1), () => {
    // Filtr anizotropowy karty uśrednia teren wzdłuż spłaszczonego piksela, więc rzeźba nie rozmywa się ku horyzontowi.
    const bok = max(gx.abs().add(gy.abs()).mul(0.5).mul(vec2(p.rzezba.w, p.rzezba.h)), vec2(0.5)).toVar();
    const z = (x, y) => texture(tex.pasma, uv.add(bok.mul(vec2(x, y)).div(vec2(p.rzezba.w, p.rzezba.h)))).grad(gx, gy).r;
    const srednia = vec3(z(0, 0), vec2(z(1, 0).sub(z(-1, 0)), z(0, 1).sub(z(0, -1))).div(bok.mul(2 * oczko)));
    pomiar.assign(mix(srednia, pomiar, dokladnie));
  });
  const szlif = zmienna(vec3(0), wschod.mul(pomiar.y.div(cosLat)).add(polnoc.mul(pomiar.z)));
  return { komorki, uv, naUv, gx, gy, pomiar, szlif };
}

// Z reguł kratery i fale od 65 m wzwyż ma już kafel, razem z cieniem. Teksel kafla schodzi na tych ciałach do 2–3 m, a najmniejszy z tych kraterów ma ich dwadzieścia,
// więc teren liczy je sam dopiero tuż nad gruntem (piksel [m], między tymi wartościami oba obrazy się mieszają).
const Z_KAFLI = 7, SAM = [0.6, 1.4];

/** Piksel: pełna rzeźba w świetle Słońca, cienie i barwa z mapy orbitalnej albo z kafli reguł (`tex.zestaw`). */
export function krajobrazRegolitu(p, tex, u, v, podstawa, glazy) {
  const { prog, fale, kratery } = p.profil.regolit, S = p.profil.swiatlo;
  const oczko = Math.PI * p.R / p.h / RAZY;
  return Fn(() => {
    const droga = v.pos.sub(vec3(0, 0, u.wys)).toVar(), dystans = length(droga).toVar(), ray = droga.div(dystans).toVar();
    // Pochodne przed pierwszą gałęzią. Przy horyzoncie piksel jest długi i wąski: filtr bierze ułamek długości, bo
    // z całej rzeźba w głębi kadru rozmywa się za wcześnie.
    // W mniejszym celu (`gruntWSkali.js`) pochodne liczą się jak dla piksela ekranu, żeby nie ginęły najmniejsze kratery.
    const dx = zmienna(vec3(0), dFdx(v.delta).mul(u.miaraPiksela)), dy = zmienna(vec3(0), dFdy(v.delta).mul(u.miaraPiksela));
    const dlugi = max(length(dx), length(dy)).toVar(), krotki = min(length(dx), length(dy));
    const piksel = max(krotki, dlugi.mul(0.42)).max(1e-5).toVar();
    const dir = normalize(u.Z.add(v.delta.div(p.R))).toVar(), pion = wOsiach(u, dir).toVar();
    const cosLat = max(0.06, length(dir.xz)).toVar();
    const wschod = vec3(dir.z, 0, dir.x.negate()).div(cosLat).toVar(), polnoc = cross(dir, wschod).toVar();
    // Słońce jest blisko (kilka promieni planety), więc jego kierunek zmienia się widocznie w obrębie kadru.
    const slonce = normalize(u.sun.mul(u.doSlonca).add(vec3(0, 0, u.wys)).sub(v.pos)).toVar();
    const mu = dot(pion, slonce).toVar(), poziomo = sqrt(max(1e-4, jedenMinus(mu.mul(mu)))).toVar(), tg = mu.div(poziomo).toVar();
    const kuSloncu = u.E.mul(slonce.x).add(u.N.mul(slonce.y)).add(u.Z.mul(slonce.z)).sub(dir.mul(mu)).div(poziomo).toVar();

    const { uv, naUv, gx, gy, pomiar, szlif } = pomiarWPikselu(p, tex, u, v, { dir, cosLat, wschod, polnoc, dx, dy, dlugi });
    const kafel = tex.zestaw ? tex.zestaw.kafle.czytaj(dir, dx.div(p.R), dy.div(p.R), piksel) : null, sam = kafel ? jedenMinus(smoothstep(SAM[0], SAM[1], piksel)).toVar() : null;

    // Cień gór: najwyższy horyzont zmierzonego terenu w stronę Słońca. Dalej sięgają coraz rzadsze próbki
    // coraz bardziej uśrednionego terenu.
    const cien = float(0).toVar();
    If(sam ? tg.lessThan(0.9).and(sam.greaterThan(0)) : tg.lessThan(0.9), () => {
      const naMetr = vec2(dot(kuSloncu, wschod), dot(kuSloncu, polnoc)).toVar(), horyzont = float(-1).toVar();
      const skret = dir.y.div(cosLat).div(p.R).toVar();
      for (let d = CIEN_OD; d < CIEN_DO; d *= CIEN_KROK) {
        const m = naMetr.mul(d);
        const kom = vec2(m.x.mul(m.y.mul(skret).add(1)).div(cosLat), m.y.sub(m.x.mul(m.x).mul(skret).mul(0.5))).div(vec2(p.w, p.h).mul(Math.PI * p.R / p.h));
        const z = texture(tex.pasma, uv.add(kom), float(Math.log2(Math.max(1, d * 0.11 / oczko)))).r;
        horyzont.assign(max(horyzont, z.sub(pomiar.x).div(d).sub(d / (2 * p.R))));
      }
      cien.assign(smoothstep(-S.polcien, S.polcien, horyzont.sub(tg)));
    });

    // Fale i kratery od największych. Cień krateru zależy od nachylenia form wyraźnie większych od niego: te podobnej
    // wielkości zmieniają się w obrębie misy i wycinałyby w cieniu kliny.
    const wyzyna = smoothstep(prog[0], prog[1], v.warunki.y).toVar(), stara = smoothstep(prog[0], prog[1], v.warunki.w).toVar();
    const swiezy = float(0).toVar();
    const wzdluzSlonca = [];
    for (let i = 0; i < SKALE.length; i++) {
      const l = SKALE[i], zKafla = kafel && i <= Z_KAFLI;
      if (kafel && i === Z_KAFLI + 1) {
        // Dalej idą już tylko formy drobniejsze niż w kaflu.
        szlif.assign(mix(wschod.mul(kafel.nachylenie.x).add(polnoc.mul(kafel.nachylenie.y)), szlif, sam));
        cien.assign(mix(kafel.cien, cien, sam)); swiezy.assign(0);
      }
      if (i <= kratery.at(-1)[0]) wzdluzSlonca[i] = zmienna(float(0), dot(szlif, kuSloncu));
      if (i >= fale.od) {
        const waga = (zKafla ? wagaSiatki(l, piksel).mul(step(0.001, sam)) : wagaSiatki(l, piksel)).toVar();
        If(waga.greaterThan(0.004), () => {
          const n = rzezbaStoku(tex.szum, lokalnaFaza(u, v.delta, i), u.wezel[i]);
          szlif.addAssign(odbij(n.xyz, i).mul(mix(float(p.fale[i][0]), p.fale[i][1], wyzyna)).mul(waga).mul(kierunek(i) * AMPLITUDY[i] / l));
        });
      }
      for (const oktawa of kratery) if (oktawa[0] === i) {
        const waga = (zKafla ? wagaSiatki(l * SZCZEGOL_KRATERU, piksel).mul(step(0.001, sam)) : wagaSiatki(l * SZCZEGOL_KRATERU, piksel)).toVar();
        If(waga.greaterThan(0.004), () => {
          const kier = odbij(kuSloncu, i).toVar(), nadStokiem = tg.sub(wzdluzSlonca[Math.max(0, i - 1)]).toVar();
          const k = krateryOktawy(tex.szum, lokalnaFaza(u, v.delta, i).toVar(), u.wezel[i], odbij(dir, i).toVar(),
            udzialKraterow(oktawa, stara).toVar(), { zatarcie: oktawa[3], odmiana: oktawa[4], dodatek: q => {
              // Droga w stronę Słońca do grzbietu wału, w promieniach krateru. Wewnątrz misy zawsze jest przed nami,
              // za wałem tylko wtedy, gdy krater leży między punktem a Słońcem.
              const { a, b } = q.wzdluz(kier), c = b.mul(b).sub(q.t.mul(q.t).sub(1).mul(a)).toVar();
              const pierwiastek = sqrt(max(0, c));
              const doWalu = q.t.lessThan(1).select(pierwiastek.sub(b), b.lessThan(0).and(c.greaterThan(0))
                .select(b.add(pierwiastek).negate(), 1000)).div(a).max(0.02).toVar();
              const nad = q.wal.mul(1 - 2 * GRZBIET_KRATERU).sub(q.z).div(doWalu).toVar();
              // Brzeg cienia rozmywamy na długość piksela, inaczej w głębi kadru zostają migoczące kreski.
              const brzeg = nad.add(0.22).mul(dlugi).div(q.r.mul(l).mul(doWalu)).mul(0.5).min(0.5).add(S.polcien);
              cien.assign(max(cien, smoothstep(brzeg.negate(), brzeg, nad.sub(nadStokiem)).mul(q.waga).mul(waga)));
              swiezy.assign(max(swiezy, q.wiek.mul(q.waga).mul(waga).mul(jedenMinus(smoothstep(1, 1.6, q.t)))));
            } });
          szlif.addAssign(odbij(k.xyz, i).mul(waga));
        });
      }
    }
    const spadek = wOsiach(u, szlif).toVar();
    // Wykop po wbitym kadłubie (`src/3d/osrodek/`), jak w `planeta.js`.
    if (u.ladowisko?.rzezba) spadek.addAssign(u.ladowisko.rzezba(v.pos, piksel, u));
    const { nachylenie: ziarno, ton } = faktura(u, v.delta, dir, dx, dy, dlugi, adresOktawy, odbij, ZIARNO);
    spadek.addAssign(ziarno.mul(S.ziarno));
    spadek.subAssign(pion.mul(dot(pion, spadek)));
    const normalna = normalize(pion.sub(spadek)).toVar();

    // Barwa prowincji z tej samej mapy co z kosmosu. Drobniejsze plamy, świeże wyrzuty kraterów i strome,
    // odsłonięte stoki rozjaśniają ją tak, jak na zdjęciach z orbity.
    const zMapy = vec2(fract(uv.x), uv.y).toVar();
    const plama = (i, skala, kres) => {
      const w = float(0.5).toVar();
      If(piksel.lessThan(kres), () => {
        const a = texture3D(tex.plamy, adresOktawy(u, v.delta, i + 1).div(N).mul(skala), float(0)).toVar();
        w.assign(mix(a.r.mul(0.6).add(a.a.mul(0.4)), 0.5, smoothstep(kres * 0.3, kres, piksel)));
      });
      return w.sub(0.5);
    };
    const plamy = plama(2, 2.5, 600).mul(0.5).add(plama(4, 3, 90).mul(0.5)).add(plama(8, 3, 4).mul(0.4)).add(plama(12, 9, 0.2).mul(0.35));
    const blisko = jedenMinus(smoothstep(30000, 140000, u.wys)).toVar();
    // Mapa ze zdjęć ma w najdrobniejszych szczegółach wyostrzone światło i cień. Z kosmosu to rzeźba, z bliska robaczkowaty
    // deseń, więc przy zejściu zostają z niej tylko większe plamy.
    const rozmycie = jedenMinus(smoothstep(110000, 235000, u.wys)).mul(S.rozmycie).toVar();
    const szeroko = d => naUv(d.mul(max(1, rozmycie.div(max(1e-4, length(d))))));
    const mapa = (kafel ? kafel.surowa : texture(tex.globus.dzien, zMapy).grad(szeroko(dx), szeroko(dy)).rgb).toVar();
    mapa.mulAssign(float(S.szarosc).div(max(0.02, dot(mapa, vec3(0.27, 0.62, 0.11)))).pow(blisko.mul(0.45)));
    const barwa = mapa
      .mul(plamy.mul(S.plamy).add(ton.mul(S.plamy)).add(1).clamp(0.5, 1.6))
      .mul(kafel ? swiezy.mul(S.swieze).add(1) : swiezy.mul(S.swieze).add(smoothstep(0.3, 0.75, length(spadek)).mul(S.stoki)).add(1)).toVar();

    // Pył na próżni rozprasza światło wstecz. Pod Słońce i z boku jest ciemniejszy, wokół własnego cienia jaśnieje.
    const nl = max(0, dot(normalna, slonce)).toVar(), nv = max(0.05, dot(normalna, ray).negate());
    const faza = dot(ray, slonce).negate().toVar();
    const wstecz = smoothstep(-0.5, 1, faza).mul(S.wstecz).mul(blisko);
    const odbicie = mix(nl, nl.mul(2).div(nl.add(nv)).min(1.35), wstecz).mul(exp(faza.sub(1).mul(70)).mul(S.wstecz).mul(0.55).add(1)).toVar();
    If(u.wys.lessThan(zasiegRumoszu(p)), () => { cien.assign(max(cien, podstawa.probkuj(v.pos).mul(0.95))); });
    cien.assign(max(cien, glazy.cien(v.pos).mul(0.97)));
    const wykop = u.ladowisko?.gleba?.({ lok: v.pos, piksel, barwa, normalna, pion, wysokosc: v.warunki.x, u });
    const oswietlone = odbicie.mul(jedenMinus(wykop ? wykop.slonce.oneMinus().max(cien) : cien)).mul(S.moc);
    // W cieniu zostaje tylko to, co odbije oświetlony grunt dookoła.
    const odbite = barwaProfilu(S.wypelnienie).mul(smoothstep(-0.03, 0.3, mu)).mul(jedenMinus(normalna.z.mul(0.45)));
    const ziemia = (wykop ? wykop.barwa.mul(odbite.mul(wykop.niebo).add(oswietlone)).add(wykop.zar) : barwa.mul(odbite.add(oswietlone))).toVar();
    // Światła kopalń i baz z mapy nocnej tym samym wzorem co na globie. Przy ziemi gasną, bo zabudowy tu nie ma.
    const naNoc = smoothstep(-0.1, 0.06, mu).oneMinus().mul(kafel ? smoothstep(120, 900, dystans) : smoothstep(2300, 25000, dystans)).toVar();
    const noc = (kafel ? kafel.noc : texture(tex.globus.noc, zMapy).grad(gx, gy).rgb).toVar(), jasnosc = dot(noc, vec3(0.299, 0.587, 0.114)).toVar();
    ziemia.addAssign(noc.mul(smoothstep(0.006, 0.025, jasnosc).mul(0.55).add(jasnosc.mul(jasnosc).mul(5))).mul(naNoc));
    if (u.ladowisko) ziemia.assign(u.ladowisko.barwa(v.pos, ziemia, slonce, float(0), ton, float(1)));
    // Wybuchy i strzały (`walkaTSL.js`): po cieniu okrętu, bo świecą niezależnie od Słońca.
    if (u.walka) ziemia.addAssign(u.walka.grunt({ n: normalna, barwa: wykop ? wykop.barwa : barwa, reszta: ziemia }));
    return kolorSceny(u, ziemia);
  })();
}
