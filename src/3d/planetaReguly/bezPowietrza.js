// Grunt ciał bez powietrza (Merkury, Luna) dla reguł: rzeźba z pomiaru, te same fale i kratery, po których potem jedzie okręt, zalane lawą równiny, młode
// kratery z promieniami i cienie. O szczególe decyduje tylko `piksel`, więc od małej tarczy po grunt nic się nie podmienia.
//
// Do danych z `teren.js` dochodzą:
//   kostka(vec3)      bajty kostki szumu silnika (`szum3D(21)`, 64³) pod adresem całkowitym, 0…1. Z niej są kratery i fale terenu, więc układ musi być ten sam.
//   stoki(uv)         vec2: zmierzone nachylenie (tangens) na miejscu i w okolicy (`poleRegolitu`)
//   cechy(uv)         vec4: poziom zalania lawą [m], waga morza, nierówność okolicy √σ·8/255, — (`scripts/planety/morza-lawy.py`)
//   profil            profil gruntu z terenu (`profileRegolitu.js`): stamtąd idą te same tabele fal i kraterów
//   mlody(wiersz, nr) tabela młodych kraterów (`tabelaMlodych`), `ileMlodych` ich liczba
import { AMPLITUDY, SKALE, kierunek } from '../../game/planeta21/pole.js';
import { ELIPSA_KRATERU, GRZBIET_KRATERU, MISA_KRATERU, PROMIEN_KRATERU, SZCZEGOL_KRATERU, WAL_KRATERU, ZASIEG_KRATERU } from '../../game/planeta21/kratery.js';
import { udzialFali } from '../../game/planeta21/regolit.js';
import { teren } from './teren.js';

const TAU = Math.PI * 2, DNO = 0.4, NAJDROBNIEJSZA = 7;   // oktawa 65 m: drobniejszych teksel kafla nie niesie, rysuje je sam teren
/**
 * Tyle razy rzeźba w świetle jest wyższa niż naprawdę: [zmierzona od 85 m na piksel, zmierzona od 6 km, drobne kratery i fale]. Między 85 a 800 m (140–1200 km nad gruntem)
 * wartość jest STAŁA: gdy rosła z wysokością, z 400 km ten sam grunt wyglądał jak kalafior. Dalej rośnie, bo uśrednione stoki łagodnieją. Cień rzucany liczy się zawsze
 * z prawdziwej wysokości.
 */
const PRZEWYZSZENIE = [2.4, 4.5, 1.7], OD = 18, DO = 85, DALEKO = [800, 6000];
/** Nachylenia, między którymi łagodne pofałdowanie pomiaru przechodzi w ściany kraterów. Pofałdowanie dostaje mniejsze przewyższenie, więc grunt między kraterami jest spokojny. */
const SCIANA = [0.02, 0.1], SPOKOJ = 0.45;

/** Młode kratery: [długość, szerokość, promień [km], moc 0…1, zasięg promieni w promieniach, liczba długich promieni, omijany kierunek [°] albo null] → dwa wiersze po 4 liczby. */
export function tabelaMlodych(lista) {
  const w = lista.length, dane = new Float32Array(4 * w * 3), D = Math.PI / 180;
  lista.forEach(([lon, lat, km, moc, zasieg, ile, omija = null], i) => {
    const l = (lon + 180) * D, a = lat * D;
    dane.set([-Math.cos(a) * Math.cos(l), Math.sin(a), Math.cos(a) * Math.sin(l), km * 1000], 4 * i);
    dane.set([moc, zasieg, ile, i * 7 + 3], 4 * (w + i));
    dane.set(omija === null ? [0, 0, 0, 0] : [Math.cos(omija * D), Math.sin(omija * D), 1, 0], 4 * (2 * w + i));
  });
  return { dane, w, h: 3 };
}

export function bezPowietrza(T, D, t) {
  const { If, Loop, abs, atan, clamp, cos, dot, exp, float, floor, fract, length, log2, max, min, mix, pow, sign, sin, smoothstep, sqrt, step, vec2, vec3, vec4 } = T, R = D.R;
  const { wchodzi, odbij, BIAS } = t, odw = x => x.oneMinus(), { prog, fale, kratery } = D.profil.regolit;
  const [naSrednio, naDaleko, drobna] = D.przewyzszenie ?? PRZEWYZSZENIE;
  const tK = teren(T, { ...D, losowe: p => D.kostka(p.mul(vec3(13, 19, 23))) });
  const naStyczna = (m, v) => vec2(dot(v, m.E), dot(v, m.N));

  // Wiersze jednej pętli: krater oktawy i (przy pierwszym jej wierszu) fala tej samej skali, w kolejności terenu.
  const WIERSZE = kratery.filter(([i]) => i <= NAJDROBNIEJSZA).map(([i, rownina, wyzyna, zatarcie, odmiana = 0], k, w) => {
    const zFala = i >= fale.od && (k === 0 || w[k - 1][0] !== i), [a, b] = zFala ? udzialFali(fale, i).map(u => u * AMPLITUDY[i] * kierunek(i)) : [0, 0];
    return [[SKALE[i], i, rownina, wyzyna], [zatarcie, odmiana, a, b]];
  });

  /**
   * Jedna siatka kraterów: ten sam wzór co `oktawaKraterow` (fizyka) i `krateryOktawy` (wierzchołek). `f(…)` dostaje zmienne każdego krateru pod punktem.
   * Zwraca { h [m], g vec2 [m/m] }.
   */
  function siatkaKraterow(m, l, i, K, zatarcie, odmiana, f = null) {
    const q = odbij(m.P, i).div(l).toVar(), pion = odbij(m.dir, i).toVar(), start = floor(q.sub(0.5)).toVar(), h = float(0).toVar(), g3 = vec3(0).toVar();
    Loop(8, ({ i: nr }) => {
      const n = float(nr).toVar(), z4 = floor(n.div(4).add(0.01)).toVar(), y2 = floor(n.sub(z4.mul(4)).div(2).add(0.01)).toVar(), kom = start.add(vec3(n.sub(z4.mul(4)).sub(y2.mul(2)), y2, z4)).toVar();
      const los = D.kostka(kom.mul(vec3(13, 19, 23)).add(odmiana)).toVar(), b = floor(los.mul(255).add(0.5)).toVar(), mod256 = x => x.sub(floor(x.div(256).add(1e-4)).mul(256));
      const prg = mod256(dot(b, vec4(5, 11, 17, 29))).mul(0.9 / 255).toVar(), d = q.sub(kom).sub(0.3).sub(los.xyz.mul(0.4)).toVar(), w = dot(d, pion).toVar();
      const r = los.w.mul(los.w).mul(PROMIEN_KRATERU[1]).add(PROMIEN_KRATERU[0]).toVar(), wP = d.sub(pion.mul(w)).toVar(), os = los.yzx.mul(2).sub(1).toVar(), naOsi = dot(wP, os).toVar();
      const u = sqrt(dot(wP, wP).add(naOsi.mul(naOsi).mul(ELIPSA_KRATERU))).div(r).toVar();
      If(K.greaterThan(prg).and(abs(w).lessThan(0.35)).and(u.lessThan(ZASIEG_KRATERU)), () => {
        const l2 = mod256(dot(b, vec4(7, 13, 3, 19))).div(255).toVar(), wiek = pow(max(l2.mul(l2), 1e-6), max(zatarcie, 1)).toVar();
        const misa = wiek.mul(MISA_KRATERU[1]).add(MISA_KRATERU[0]).toVar(), wal = wiek.mul(WAL_KRATERU[1]).add(WAL_KRATERU[0]).toVar(), waga = smoothstep(prg, prg.add(0.1), K).mul(odw(smoothstep(0.2, 0.35, abs(w)))).toVar();
        const s = odw(u.mul(u)).toVar(), v = max(u.sub(DNO), 0).div(1 - DNO).toVar(), dno = odw(v.mul(v).mul(v.mul(-2).add(3))), dDno = v.mul(odw(v)).mul(-6 / (1 - DNO)), za = float(ZASIEG_KRATERU).sub(u).div(ZASIEG_KRATERU - 1).toVar(), wM = step(u, 1).toVar();
        const u3 = u.mul(u).mul(u).toVar(), grz = max(float(GRZBIET_KRATERU).sub(abs(u.sub(1))), 0).toVar();
        const z = mix(wal.mul(za).mul(za).mul(za), wal.mul(u3).mul(u).sub(misa.mul(mix(dno, s.mul(s), wiek))), wM).sub(wal.mul(grz).mul(grz).mul(2 / GRZBIET_KRATERU)).toVar();
        const dz = mix(wal.mul(za).mul(za).mul(-3 / (ZASIEG_KRATERU - 1)), wal.mul(4).mul(u3).sub(misa.mul(mix(dDno, u.mul(s).mul(-4), wiek))), wM).add(wal.mul(grz).mul(sign(u.sub(1))).mul(4 / GRZBIET_KRATERU)).toVar();
        const odSrodka = wP.add(os.sub(pion.mul(dot(os, pion))).mul(naOsi.mul(ELIPSA_KRATERU)));
        h.addAssign(z.mul(r).mul(waga)); g3.addAssign(odSrodka.mul(dz.div(max(u, 0.001).mul(r))).mul(waga));
        f?.({ u, r, z, wal, wiek, waga, wP, os, naOsi, los });
      });
    });
    return { h: h.mul(l), g: naStyczna(m, odbij(g3, i)) };
  }

  /** Słońce w punkcie: tangens wysokości i kierunek po ziemi (wschód, północ). */
  function slonce(m) {
    const mu = dot(D.slonce, m.dir).toVar(), k = vec2(dot(D.slonce, m.E), dot(D.slonce, m.N)).toVar(), poziomo = max(length(k), 0.02).toVar();
    return { mu, tg: mu.div(poziomo).toVar(), kier: k.div(poziomo).toVar() };
  }

  /** Cień gór: najwyższy horyzont zmierzonego terenu w stronę Słońca, od 2,6 do 90 km. Bez nieba cień jest czarny i ma ostry brzeg. */
  function cienGor(m, wys, piksel, S) {
    const wynik = float(0).toVar();
    If(S.mu.greaterThan(-0.03).and(S.tg.lessThan(0.75)).and(piksel.lessThan(9000)), () => {
      const krok = S.kier.div(vec2(m.cosLat.mul(TAU * R), Math.PI * R)).toVar(), najw = float(-1).toVar(), oczko = Math.PI * R / 4096;
      const probki = []; for (let d = 2600; d < 95000; d *= 1.3) probki.push([d, 0, Math.max(0, Math.log2(d * 0.13 / oczko)), 0]);
      t.seria(probki, (d, _, lod) => {
        const p = m.uv.add(krok.mul(d)).toVar(), z = D.poziom(vec2(fract(p.x), clamp(p.y, 0, 1)), max(lod, log2(max(piksel.div(oczko), 1)))).add(BIAS);
        najw.assign(max(najw, z.sub(wys).div(d).sub(float(d).div(2 * R))));
      });
      const miekko = max(piksel.mul(0.000004), 0.012);
      wynik.assign(smoothstep(miekko.negate(), miekko, najw.sub(S.tg)).mul(smoothstep(-0.03, 0.02, S.mu)));
    });
    return max(wynik, wNocy(S));
  }
  /** Za linią cienia jest pełny cień, także na zboczach, które przewyższona rzeźba odwraca do Słońca. Reguły nakładają go jeszcze raz na końcu, po budowlach. */
  const wNocy = S => odw(smoothstep(-0.03, 0.012, S.mu));

  /**
   * Rzeźba punktu: { h, duzy — pochylenie z pomiaru, g — fal i kraterów ponad nim [m/m], wyzyna, stara, swiezy 0…1, cien 0…1, S }. `h` zgadza się z `probkaRegolitu` co do tego, co niesie piksel (test `regolitReguly`).
   */
  function ksztalt(m, piksel) {
    const pom = t.pomiar(m, piksel).toVar(), h = float(pom.x).toVar(), duzy = vec2(pom.y, pom.z).toVar(), g = vec2(duzy).toVar(), stok = D.stoki(m.uv).toVar();
    const wyzyna = smoothstep(prog[0], prog[1], stok.x).toVar(), stara = smoothstep(prog[0], prog[1], min(stok.x, stok.y)).toVar(), swiezy = float(0).toVar();
    const S = slonce(m), cien = cienGor(m, pom.x, piksel, S).toVar(), tgS = S.tg, nisko = odw(smoothstep(0.06, 0.5, tgS)).mul(smoothstep(-0.03, 0.02, S.mu)).toVar();
    const A = WIERSZE.map(w => vec4(...w[0])), B = WIERSZE.map(w => vec4(...w[1])), tabA = T.array(A), tabB = T.array(B);
    Loop(WIERSZE.length, ({ i }) => {
      const a = tabA.element(i).toVar(), b = tabB.element(i).toVar(), l = a.x, os = T.int(a.y).toVar();
      const wFali = wchodzi(l, piksel).mul(step(1e-4, abs(b.z).add(abs(b.w)))).toVar();
      If(wFali.greaterThan(0.004), () => {
        const n = tK.szum(m.P, l, os), sila = mix(b.z, b.w, wyzyna).mul(wFali).toVar();
        h.addAssign(n.w.mul(sila)); g.addAssign(naStyczna(m, n.xyz).mul(sila));
      });
      const K = mix(a.z, a.w, stara).toVar(), w = wchodzi(l.mul(SZCZEGOL_KRATERU), piksel).toVar();
      If(w.greaterThan(0.004).and(K.greaterThan(0)), () => {
        const kS = odbij(m.E.mul(S.kier.x).add(m.N.mul(S.kier.y)), os).toVar(), nadStokiem = tgS.sub(dot(g, S.kier)).toVar();
        const k = siatkaKraterow(m, l, os, K, b.x, b.y, o => {
          // Droga ku Słońcu do grzbietu wału: wewnątrz misy zawsze jest przed nami, za wałem tylko wtedy, gdy krater leży między punktem a Słońcem.
          const sOs = dot(kS, o.os).toVar(), aa = sOs.mul(sOs).mul(ELIPSA_KRATERU).add(1).toVar(), bb = dot(o.wP, kS).add(o.naOsi.mul(sOs).mul(ELIPSA_KRATERU)).div(o.r).toVar();
          const c = bb.mul(bb).sub(o.u.mul(o.u).sub(1).mul(aa)).toVar(), p = sqrt(max(c, 0)).toVar(), wS = step(o.u, 1), przed = step(bb, 0).mul(step(0, c));
          const droga = max(mix(mix(1000, bb.add(p).negate(), przed), p.sub(bb), wS).div(aa), 0.02).toVar(), nad = o.wal.mul(1 - 2 * GRZBIET_KRATERU).sub(o.z).div(droga).toVar();
          const brzeg = nad.add(0.22).mul(piksel).div(o.r.mul(l).mul(droga)).mul(0.5).min(0.5).add(0.014).toVar();
          cien.assign(max(cien, smoothstep(brzeg.negate(), brzeg, nad.sub(nadStokiem)).mul(o.waga).mul(w).mul(smoothstep(-0.03, 0.02, S.mu))));
          swiezy.assign(max(swiezy, o.wiek.mul(o.waga).mul(w).mul(odw(smoothstep(1, 1.7, o.u)))));
        });
        h.addAssign(k.h.mul(w)); g.addAssign(k.g.mul(w));
      });
      // Kratery węższe od piksela zostawiają swoją średnią: świeże rozjaśniają grunt, a przy niskim Słońcu ich misy są w cieniu.
      const brak = odw(w).mul(K).toVar(); swiezy.addAssign(brak.mul(0.016)); cien.assign(cien.add(odw(cien).mul(brak).mul(nisko).mul(0.032)));
    });
    g.subAssign(duzy);
    return { h, g, duzy, pom, stok, wyzyna, stara, swiezy: clamp(swiezy, 0, 1).toVar(), cien, S };
  }

  /** Przewyższenie przy tym pikselu: vec2(rzeźby z pomiaru, drobnej). To samo bierze teren pod okrętem (`regolitTSL.js`), żeby przejście nie zmieniało cieniowania. */
  const przewyzszenie = piksel => { const w = smoothstep(OD, DO, piksel).toVar(); return vec2(mix(1, naSrednio, w).add(smoothstep(...DALEKO, piksel).mul(naDaleko - naSrednio)), mix(1, drobna, w)); };
  /** Pochylenie dla światła: z daleka przewyższone, przy gruncie prawdziwe, strome ściany łagodnie ścięte do zakresu zapisu. */
  const naSwiatlo = (duzy, g, piksel) => { const p = przewyzszenie(piksel).toVar(), spokojnie = mix(1, mix(SPOKOJ, 1, smoothstep(...SCIANA, length(duzy))), smoothstep(OD, DO, piksel)), s = duzy.mul(p.x).mul(spokojnie).add(g.mul(p.y)).toVar(); return s.div(length(s).mul(smoothstep(OD, DO, piksel).mul(0.7)).add(1)); };

  /** Grzbiet czy niecka: wysokość względem okolicy ok. 9 i 34 km w miarze jej nierówności, −1,5…1,5. Dna kraterów są ciemniejsze, wały i grzbiety jaśniejsze. */
  function garby(m, wys, sigma) {
    const wzgl = (lod, miara) => clamp(wys.sub(D.poziom(m.uv, lod).add(BIAS)).div(sigma.mul(miara).add(45)), -1.5, 1.5);
    return vec2(wzgl(2.3, 0.7), wzgl(4.2, 1.2)).toVar();
  }

  /** Smugi osypisk na stromych zmierzonych ścianach: jasny i ciemny gruz w dół stoku, −1…1. Na równinie zero, bo kierunek stoku jest tam przypadkowy. */
  function osypiska(m, g, piksel, kepy) {
    const wynik = float(0).toVar(), stromo = smoothstep(0.09, 0.26, length(g)).toVar();
    If(stromo.greaterThan(0.01), () => { t.seria([[2300, 4, 0.55], [980, 5, 0.45], [420, 3, 0.4]], (l, i, udzial) => { const w = wchodzi(float(l).mul(0.5), piksel).toVar(); If(w.greaterThan(0.01), () => { wynik.addAssign(t.zleby(m, l, i, g).x.mul(w).mul(udzial)); }); }); });
    return wynik.mul(stromo).mul(smoothstep(-0.25, 0.3, kepy.y.add(kepy.z.mul(0.7))));
  }

  /**
   * Lawa: { lawa 0…1, brzeg tam, gdzie poziom zalania spotyka stok; nad [m] wysokość nad tym poziomem; strefa 0…1 czy w ogóle jest tu morze }.
   * `miekko` 0…1: brzeg zawiany pyłem zamiast ostrego. `szum` [m] postrzępienie, `rwie` to samo dla granicy strefy, `stokPomiaru` pilnuje, żeby brzeg na równinie nie był rozmytą plamą. Grzbiety samej lawy bywają
   * wyższe niż poziom, ale okolica jest tam gładka (`sigma`), więc poziom się dla nich podnosi. Inaczej wychodziły jasne wyspy pośrodku morza.
   */
  function lawa(cechy, h, sigma, szum, rwie, stokPomiaru, piksel, miekko = 0) {
    const pol = clamp(stokPomiaru.mul(piksel).mul(0.8), 6, 160).add(float(miekko).mul(300)).toVar(), nad = h.sub(cechy.x).sub(odw(smoothstep(35, 105, sigma)).mul(420)).sub(szum).toVar(), strefa = smoothstep(float(0.4).sub(float(miekko).mul(0.12)), float(0.5).add(float(miekko).mul(0.12)), cechy.y.add(rwie)).toVar();
    return { lawa: odw(smoothstep(pol.negate(), pol, nad)).mul(strefa).toVar(), nad, strefa };
  }

  /**
   * Młode kratery z tabeli: wnętrze i pokrywa wyrzutu są jasne, dalej idą promienie. Długie promienie mają własny azymut, długość i szerokość, włókna między
   * nimi robi szum rozciągnięty wzdłuż promienia, a gęstość urywa się kępami, bo promień to łańcuch wtórnych uderzeń. Zwraca { jasno 0…1, topi 0…1 ciemny pierścień, pokrywa 0…1 zwarty wyrzut wokół krateru }.
   */
  function promienie(m, piksel, kepy) {
    const jasno = float(0).toVar(), topi = float(0).toVar(), pokrywaW = float(0).toVar();
    Loop(D.ileMlodych, ({ i }) => {
      const nr = float(i).toVar(), a = D.mlody(0, nr).toVar(), b = D.mlody(1, nr).toVar(), roz = m.dir.sub(a.xyz).toVar(), luk = T.asin(min(length(roz).mul(0.5), 1)).mul(2).toVar(), d = luk.mul(R).toVar(), u = d.div(a.w).toVar();
      If(u.lessThan(b.y), () => {
        const o = D.mlody(2, nr).toVar(), cl = max(length(a.xz), 0.01).toVar(), E = vec3(a.z, 0, a.x.negate()).div(cl), N = vec3(a.y.mul(a.x).negate(), a.x.mul(a.x).add(a.z.mul(a.z)), a.y.mul(a.z).negate()).div(cl);
        const p = vec2(dot(roz, E), dot(roz, N)).toVar(), k = p.div(max(length(p), 1e-6)).toVar(), kat = atan(k.y, k.x).div(TAU).add(0.5).toVar(), wPoprzek = sin(luk).mul(R).toVar();
        const dl = u.div(b.y).toVar(), gasnie = odw(smoothstep(0.45, 1, dl)).toVar(), blisko = exp(max(u.sub(1), 0).mul(-0.42)).toVar(), prom = float(0).toVar();
        // Dwie rodziny: kilka długich i kilkadziesiąt krótkich. Sąsiednie sektory też, bo promień stoi w dowolnym miejscu swojego.
        t.seria([[1, 11, 1, 0.17], [2.7, 23, 0.42, 0.1]], (razy, ziarno, zasieg, szer) => {
          const ile = floor(b.z.mul(razy)).toVar(), x = kat.add(kepy.x.mul(0.012)).add(kepy.y.mul(0.004)).mul(ile).toVar(), c = floor(x).toVar();
          Loop(3, ({ i: j }) => {
            const s = c.add(float(j)).sub(1).toVar(), id = s.sub(floor(s.div(ile)).mul(ile)).toVar(), l = D.losowe(vec3(id, b.w, float(ziarno))).toVar(), mija = l.y.sub(0.5).mul(0.1).div(u.add(0.5)), odl = abs(x.sub(s).sub(0.5).sub(l.x.sub(0.5).mul(0.9)).div(ile).add(mija)).mul(TAU).mul(wPoprzek).toVar();
            const w = a.w.mul(l.y.mul(0.9).add(0.45)).mul(szer).mul(sqrt(u).mul(0.75).add(1.1)).add(piksel.mul(0.35)).toVar(), kres = l.z.mul(l.z).mul(0.8).add(0.25).mul(zasieg).toVar();
            // Samo pole siły promienia: łagodne w poprzek i na obu końcach. Większość jest słaba i ginie w poświacie.
            const f = exp(odl.div(w).mul(odl.div(w)).negate()).mul(smoothstep(0.9, 2.6, u)).mul(odw(smoothstep(kres.mul(0.2), kres, dl))).mul(l.w.mul(l.w).mul(0.7).add(0.12)).toVar(); prom.assign(prom.add(odw(prom).mul(f)));
          });
        });
        const biegun = vec3(k.x, k.y, 0), smuga = t.stok(vec3(biegun.x.mul(7), biegun.y.mul(7), log2(u.add(1)).mul(1.1).add(b.w))).w.mul(0.6).add(t.stok(vec3(biegun.x.mul(19), biegun.y.mul(19), log2(u.add(1)).mul(2.2).add(b.w))).w.mul(0.55)).toVar();
        const kepa = smoothstep(-0.34, 0.3, kepy.x.mul(0.5).add(kepy.y.mul(0.55)).add(kepy.z.mul(0.3))).toVar();
        // Promień to łańcuch wtórnych uderzeń: włókna wzdłuż i kępy rozbijają pole na płaty. Im słabsze, tym mniej płatów, więc boki i końce się rozpraszają i nigdzie nie ma prostej krawędzi.
        const wlokna = t.stok(vec3(k.x.mul(31), k.y.mul(31), log2(u.add(1)).mul(5).add(b.w))).w.toVar(), platy = wlokna.mul(0.5).add(kepy.y.mul(0.5)).add(kepy.z.mul(0.45)).add(kepy.x.mul(0.2)).toVar();
        prom.mulAssign(smoothstep(-0.42, 0.72, platy.add(prom.mul(0.5)).sub(0.1)));
        const omija = mix(1, smoothstep(-0.62, -0.1, dot(k, o.xy).negate()), o.z).toVar();
        const pokrywa = blisko.mul(0.66).mul(smoothstep(-0.5, 0.45, smuga.mul(odw(blisko.mul(0.55))).add(blisko.mul(0.7)).add(kepy.x.mul(0.5)).add(kepy.y.mul(0.35)).sub(0.2))).toVar(), mgla = smoothstep(-0.12, 0.5, smuga).mul(exp(dl.mul(-2.6)).mul(0.62).add(exp(u.mul(-0.2)).mul(0.3))).mul(kepa.mul(0.6).add(0.4)), dalekie = odw(odw(prom.mul(0.85)).mul(odw(mgla))).mul(gasnie).toVar();
        const wnetrze = odw(smoothstep(0.96, 1.05, u)).toVar(), ile = mix(odw(odw(pokrywa).mul(odw(dalekie))).mul(omija), kepy.y.mul(0.35).add(kepy.z.mul(0.3)).add(0.42), wnetrze).mul(b.x).toVar();
        jasno.assign(jasno.add(odw(jasno).mul(ile))); topi.assign(max(topi, smoothstep(0.98, 1.12, u).mul(odw(smoothstep(1.3, 1.75, u.add(smuga.mul(0.4))))).mul(b.x))); pokrywaW.assign(max(pokrywaW, odw(smoothstep(1.3, 2.7, u.add(smuga.mul(0.9)))).mul(smoothstep(0.35, 0.8, b.x))));
      });
    });
    return { jasno, topi, pokrywa: pokrywaW };
  }

  /** Drobne świeże uderzenia poniżej pomiaru: jasna plamka z gwiazdą wyrzutu. `l` [m] odstęp siatki, promień plamki 0,17–0,4 l, `K` udział komórek. */
  function rozbryzgi(m, l, i, K, odmiana, piksel, kepy) {
    const jasno = float(0).toVar(), w = wchodzi(l * 0.5, piksel).toVar();
    If(w.greaterThan(0.004), () => {
      siatkaKraterow(m, float(l), i, float(K), float(1), float(odmiana), o => {
        const k = o.wP.div(max(length(o.wP), 1e-5)).toVar(), ramie = t.stok(k.mul(1.7).add(o.los.xyz.mul(40))).w.mul(0.5).add(t.stok(k.mul(3).add(o.los.zxy.mul(40)).add(o.u.mul(2))).w.mul(0.25)).toVar(), zas = ramie.add(kepy.y.mul(0.35)).add(0.62).max(0.3).toVar();
        const v = o.u.div(zas).toVar(), rdzen = odw(smoothstep(0.04, 0.1, o.u)).toVar(), kepa = smoothstep(-0.3, 0.25, kepy.y.mul(0.6).add(kepy.z.mul(0.5)));
        jasno.assign(max(jasno, max(exp(v.mul(v).mul(-1.8)).mul(kepa.mul(0.75).add(0.25)).mul(0.6), rdzen.mul(0.75)).mul(o.waga).mul(o.los.y.mul(o.los.y).mul(0.85).add(0.15))));
      });
    });
    return jasno.mul(w).add(odw(w).mul(K).mul(0.045));
  }

  return { ksztalt, wNocy, siatkaKraterow, przewyzszenie, naSwiatlo, garby, osypiska, lawa, promienie, rozbryzgi, slonce, tK };
}
