// MARSZ PROMIENIA PRZEZ CHMURY OLBRZYMA. Jeden graf dla wszystkich planet: różnice siedzą w profilu (`uniformyProfilu`) i w oknie
// pokrywy. Odległości w km, układ lokalny pod kamerą (x wschód, y północ, z pion), środek planety w (0, 0, −(R + oko)).
//
// Trzy piętra to pola wysokości z kłębami 3D: pokrywa z okna (`okno.js`), dwa niższe z szumu. W pustce promień skacze o część
// odległości do najbliższego piętra (jak w śledzeniu kul), w chmurze idzie krokiem zależnym od odległości, więc horyzont odległy
// o tysiąc kilometrów i strzęp przy dziobie kosztują tyle samo kroków. Gaz między próbkami całkuje wzór na słup o stałej skali.
import { Matrix4, Vector2, Vector3, Vector4 } from 'three/webgpu';
import {
  Break, If, Loop, clamp, dot, exp, float, max, min, mix, normalize, pow, select, smoothstep, sqrt, texture3D, uniform, vec3
} from 'three/tsl';
import { DNO, STROP } from '../../game/olbrzymy/profil.js';
import { odw, zm } from './pomoc.tsl.js';

const KROKI = 176;
/** Okres najdrobniejszego szumu [km], widocznego tylko blisko oka. */
export const DROBNY = 6.3;

/** Uniformy oka i światła wspólne dla marszu, mgły na okrętach i kwadratu w kadrze. */
export function uniformyOka() {
  const w3 = () => uniform(new Vector3());
  return { R: uniform(14157.5), oko: uniform(100), E: w3(), N: w3(), Z: w3(), slonce: w3(), rzut: uniform(new Matrix4()), widok: uniform(new Matrix4()),
    ekranPx: uniform(new Vector2(1, 1)), buforPx: uniform(new Vector2(1, 1)), piksel: uniform(0.001),
    // Przesunięcia szumu w pełnej precyzji z procesora: duże, małe, drobne, piętro 2, piętro 3.
    fazy: Array.from({ length: 5 }, w3),
    zachod: w3(), jasnosc: uniform(0.85), zmierzchGazu: w3(), blyski: Array.from({ length: 3 }, () => uniform(new Vector4(0, 0, 0, 0))), blyskMoc: w3() };
}

/** Funkcje próbkowania pola chmur i światła, wspólne dla obu jąder. */
export function poleChmur({ P, u, okno, szum }) {
  const { R } = u;
  /** Kierunek z układu lokalnego do osi generatora map. */
  const naOsie = k => zm('vec3', u.E.mul(k.x).add(u.N.mul(k.y)).add(u.Z.mul(k.z)));
  const okresy = [P.skale.x, P.skale.y, float(DROBNY), P.skala2, P.skala3];
  const szumW = (i, dG, t) => texture3D(szum, u.fazy[i].add(dG.mul(t).div(okresy[i]))).level(0);

  /**
   * Odległości (ze znakiem, ujemna w środku) trzech pięter w punkcie: `K` barwa i wierzch z okna, `C` cechy, `h` wysokość,
   * `n1` duży szum, `drobne` przesunięcie z małych skal.
   */
  function pietra(K, C, h, n1, drobne, nizsze, t) {
    const wzb = zm('float', mix(P.spokoj, 1, C.g));
    const poziom = zm('float', clamp(K.a.sub(P.wierzch.x).div(max(P.wierzch.y.sub(P.wierzch.x), 0.5)), 0, 1));
    const grubosc = zm('float', mix(P.grubosc.x, P.grubosc.y, poziom)), spod = zm('float', K.a.sub(grubosc));
    const kryte = zm('float', smoothstep(0.1, 0.75, C.r.add(n1.a.sub(0.5).mul(0.55))));
    // Doliny kłębów spłycają się w cienkiej pokrywie (najwyżej 0,7 grubości), inaczej nad pasami robi się ona dziurawa jak gąbka.
    const pelne = zm('float', n1.r.sub(0.42).mul(2).mul(P.kleby.x).add(drobne.mul(P.kleby.y).mul(n1.a.mul(1.7).add(0.15))).mul(wzb));
    const kleby = zm('float', pelne.div(max(pelne.negate(), 0).div(grubosc.mul(0.7)).add(1)));
    const wierzch = zm('float', mix(spod.sub(1), K.a.add(kleby), kryte));
    const s1 = zm('float', max(h.sub(wierzch), spod.sub(h)));
    const s2 = float(60).toVar(), s3 = float(60).toVar();
    nizsze?.(s2, s3, drobne);
    // Wysokie chmury z mapy krycia. Planeta bez nich nie płaci: gałąź po uniformie.
    const s4 = float(500).toVar();
    If(P.krycie4.greaterThan(0), () => {
      // Warstwa ma stałą grubość, a włókna i prześwity są w gęstości. Gdy cieniała razem z kryciem, daleki marsz przeskakiwał ją co kilka
      // kroków i na horyzoncie stały prążki. Tam, gdzie mapa nie ma chmur, promień przechodzi ją jednym krokiem.
      const pusto = odw(smoothstep(0.012, 0.022, C.b.mul(P.krycie4)));
      const plyta = zm('float', max(h.sub(P.wierzch4.add(drobne.mul(0.25))), P.spod4.sub(h)));
      // Chmura może zacząć się tuż obok, więc blisko oka pusty kawałek warstwy przechodzi się krótkim krokiem.
      const wloknista = mix(plyta, max(plyta, t.mul(0.02).add(4)), pusto);
      // Chmura kłębiasta (`klebiaste` 1, Uran) cienieje razem z kryciem i ma wypukły wierzch. Bez krycia piętro znika: samo „wierzch pod
      // spodem” zostawia w pustce pół kilometra i daleki promień dostawał część barwy chmury, której nie ma.
      const k = zm('float', smoothstep(0.05, 0.55, C.b.mul(P.krycie4).mul(n1.g.sub(0.5).mul(1.6).add(1))));
      const klab = max(h.sub(mix(P.spod4.sub(1), P.wierzch4.add(drobne.mul(0.8)), k)), P.spod4.sub(h)).add(odw(smoothstep(0, 0.12, k)).mul(8));
      s4.assign(mix(wloknista, klab, P.klebiaste));
    });
    return { s1, s2, s3, s4, spod, wierzch, kryte };
  }

  /**
   * Gęstość wysokich chmur 0…1 z krycia mapy. Pod płaskim kątem promień idzie w warstwie dziesiątki kilometrów, więc śladowe krycie
   * dawało szybę z ostrym brzegiem: gęstość rośnie od zera dopiero tam, gdzie warstwa już na pewno jest (`pusto` niżej).
   */
  const rzadkieChmury = c => zm('float', mix(c.mul(P.krycie4).mul(smoothstep(0.022, 0.32, c.mul(P.krycie4))), c, P.klebiaste));

  /** Niższe piętra. Z daleka wystarcza górna granica, szum czytamy dopiero przy nich. */
  const nizszePietra = (h, dG, t, n1) => (s2, s3, drobne) => {
    const jedno = (i, s, wierzch, spod, faluje, krycie) => {
      const gora = zm('float', h.sub(wierzch.add(faluje.mul(1.15)).add(P.kleby.y)));
      If(krycie.lessThanEqual(0), () => { s.assign(500); }).ElseIf(gora.greaterThan(6), () => { s.assign(gora); }).Else(() => {
        const n = zm('vec4', szumW(i, dG, t));
        const k = zm('float', smoothstep(odw(krycie).sub(0.16), odw(krycie).add(0.16), n.a.mul(0.7).add(n1.a.mul(0.3))));
        const W = mix(spod.sub(1), wierzch.add(n.r.sub(0.42).mul(2).mul(faluje)).add(drobne.mul(P.kleby.y).mul(0.8)), k);
        s.assign(max(h.sub(W), spod.sub(h)));
      });
    };
    jedno(3, s2, P.wierzch2, P.spod2, P.faluje2, P.krycie2);
    jedno(4, s3, P.wierzch3, P.spod3, P.faluje3, P.krycie3);
  };

  /** Przesunięcie wierzchu z małych skal: bąble, z bliska strzępy. Znika, zanim piksel przestanie je rozdzielać. */
  function drobneKleby(dG, t, przes = vec3(0)) {
    const w = float(0).toVar(), f2 = zm('float', odw(smoothstep(110, 420, t)));
    If(f2.greaterThan(0), () => {
      const n = zm('vec4', texture3D(szum, u.fazy[1].add(dG.mul(t).add(przes).div(P.skale.y))).level(0));
      w.assign(n.g.sub(0.52).mul(2).add(n.b.sub(0.52).mul(0.8).mul(odw(smoothstep(50, 180, t)))).mul(f2));
    });
    const f3 = zm('float', odw(smoothstep(24, 90, t)));
    If(f3.greaterThan(0), () => {
      const n = zm('vec4', texture3D(szum, u.fazy[2].add(dG.mul(t).add(przes).div(DROBNY))).level(0));
      w.addAssign(n.g.add(n.b.mul(0.6)).sub(0.84).mul(0.62).mul(f3));
    });
    return w;
  }

  /** Barwa światła słonecznego, które doszło na wysokość `h` [km] przy sinusie wysokości Słońca `sz`. */
  function sloneczne(h, sz) {
    const m = max(sz.add(sqrt(max(h.add(14), 0).mul(2).div(R)).mul(0.6)), 0);
    const masa = float(1).div(m.add(exp(m.mul(-11)).mul(0.025)));
    const rzadkosc = clamp(exp(h.sub(12).div(P.skalaGazu).negate()), 0.12, 4);
    return zm('vec3', exp(u.zachod.mul(max(masa.sub(1.8), 0)).mul(rzadkosc).negate()));
  }
  /** Dzień w gazie nad punktem: miękki, trwa chwilę za linią cienia. */
  const dzienGazu = (h, sz) => zm('float', smoothstep(-0.075, 0.24, sz.add(sqrt(max(h.add(6), 0).mul(2).div(R)).mul(0.55))));
  /** Ile światła dziennego zostaje pod pokrywą: przez samą pokrywę i przez gaz pod nią. */
  const wGlebi = (h, spod, wierzch, kryte) => {
    const przez = mix(1, P.podPokrywa, kryte.mul(smoothstep(0, 1, wierzch.sub(h).div(max(wierzch.sub(spod), 1)))));
    return zm('vec3', exp(max(0, spod.sub(h)).negate().div(P.wglab)).mul(przez));
  };

  /** Gaz i mgła na odcinku `ds` między wysokościami h0 i h1: grubość optyczna rozpraszania i pochłaniania. */
  function gaz(h0, h1, ds) {
    const H = P.skalaGazu, e0 = exp(h0.div(H).negate()), e1 = exp(h1.div(H).negate()), dh = zm('float', h1.sub(h0));
    const slup = zm('float', select(dh.abs().greaterThan(0.05), e0.sub(e1).mul(H).div(select(dh.abs().greaterThan(0.05), dh, float(1))), e0.add(e1).mul(0.5)).mul(ds));
    const hs = h0.add(h1).mul(0.5), m = smoothstep(P.mglaOd.sub(14), P.mglaOd.add(4), hs).mul(odw(smoothstep(P.mglaDo.sub(12), P.mglaDo.add(12), hs)));
    const mgla = zm('float', m.mul(P.mglaGestosc).mul(ds));
    return { rozp: zm('vec3', P.rozpraszanie.mul(slup).add(mgla)), poch: zm('vec3', P.pochlanianie.mul(slup)), mgla };
  }
  return { szum, naOsie, szumW, rzadkieChmury, pietra, nizszePietra, drobneKleby, sloneczne, dzienGazu, wGlebi, gaz };
}

/**
 * Jeden promień. `kier` jednostkowy (lokalny), `koniec` [km] albo null, `naKroku(od, ds, swiatlo, T)` po każdym kroku (mgła na okrętach).
 * Zwraca { kolor vec3, T vec3 } jako zmienne.
 */
export function promienChmur(pola, { P, u, okno }, kier, { koniec = null, kroki = KROKI, naKroku = null, pikselKm }) {
  const { naOsie, szumW, rzadkieChmury, pietra, nizszePietra, drobneKleby, sloneczne, dzienGazu, wGlebi, gaz } = pola, { R } = u;
  const kolor = vec3(0).toVar(), T = vec3(1).toVar();
  const a = zm('float', u.oko.add(R)), b = zm('float', a.mul(kier.z)), dG = naOsie(kier), sG = naOsie(u.slonce);
  const c = h => u.oko.sub(h).mul(a.add(R).add(h));                  // a² − (R + h)², bez odejmowania wielkich liczb
  const cG = zm('float', c(float(STROP))), cD = zm('float', c(float(DNO)));
  const delta = zm('float', b.mul(b).sub(cG)), t = float(0).toVar(), kres = float(0).toVar();
  If(cG.greaterThan(0), () => {
    If(delta.greaterThan(0).and(b.lessThan(0)), () => { t.assign(cG.div(b.negate().add(sqrt(delta)))); kres.assign(b.negate().add(sqrt(delta))); });
  }).Else(() => { kres.assign(b.negate().add(sqrt(max(delta, 0)))); });
  const dD = zm('float', b.mul(b).sub(cD));
  If(cD.greaterThan(0).and(dD.greaterThan(0)).and(b.lessThan(0)), () => { kres.assign(min(kres, cD.div(b.negate().add(sqrt(max(dD, 0)))))); });
  if (koniec) kres.assign(min(kres, koniec));
  const wysokosc = x => { const q = x.mul(b.mul(2).add(x)); return u.oko.add(q.div(sqrt(max(a.mul(a).add(q), 1)).add(a))); };

  const cosS = zm('float', dot(kier, u.slonce));
  // Mgła świeci mocno pod Słońce, gaz prawie równo we wszystkie strony.
  const g = 0.72, faza = zm('float', float((1 - g * g) * 0.32).div(pow(max(float(1 + g * g).sub(cosS.mul(2 * g)), 0.001), 1.5)).add(0.62));
  const fazaGazu = zm('float', cosS.mul(cosS).mul(0.34).add(0.78));
  const h = float(0).toVar(), etap = float(0).toVar(), tA = float(0).toVar(), mA = float(-1).toVar(), tB = float(0).toVar(), mB = float(-1).toVar(), proby = float(0).toVar(), brzeg = float(0).toVar(), poswiata = vec3(0).toVar(), daleka = vec3(0).toVar(), podDachem = float(0).toVar(), odChmury = float(0).toVar();
  h.assign(wysokosc(t));

  Loop(kroki, () => {
    If(t.greaterThanEqual(kres).or(max(T.x, max(T.y, T.z)).lessThan(0.004)), () => { Break(); });
    // Daleko krok rośnie szybciej: płaski promień ma do przejścia ponad tysiąc kilometrów, a powierzchnię i tak znajduje cofnięciem.
    // W pionie nigdy więcej niż 3 km, bo najcieńsza pokrywa ma kilka.
    const krokMin = zm('float', max(0.09, min(t.mul(pikselKm).mul(3.2).add(t.mul(0.006)).add(t.mul(t).mul(0.00002)), float(3).div(max(b.add(t).div(a).abs(), 0.004)))));
    const Q = zm('vec3', u.Z.mul(a).add(dG.mul(t))), czytaj = okno.odczyt(Q);
    const K = czytaj(okno.barwa), C = czytaj(okno.cechy), n1 = zm('vec4', szumW(0, dG, t));
    // Kłęby liczymy dopiero, gdy promień jest przy którymś wierzchu.
    const wstep = pietra(K, C, h, n1, float(0), nizszePietra(h, dG, t, n1), t);
    const s0 = zm('float', min(min(wstep.s1, wstep.s4), min(wstep.s2, wstep.s3))), zapas = zm('float', P.kleby.y.mul(2.4).add(0.6));
    const s = zm('float', s0.sub(zapas)), ds = float(0).toVar(), ro = float(0).toVar(), ktore = float(1).toVar(), wglab = float(0).toVar(), zbite = float(0).toVar(), muska = float(0).toVar();
    const spod = zm('float', wstep.spod), wierzch = zm('float', wstep.wierzch), kryte = zm('float', wstep.kryte), dr = float(0).toVar();
    If(s0.greaterThan(zapas), () => {
      ds.assign(clamp(max(s.mul(1.1), s0.mul(0.5)), krokMin, float(26).add(t.mul(0.09))));
      etap.assign(0); mA.assign(s0); tA.assign(t);
    }).Else(() => {
      dr.assign(drobneKleby(dG, t));
      const f = pietra(K, C, h, n1, dr, nizszePietra(h, dG, t, n1), t);
      const m = zm('float', min(min(f.s1, f.s4), min(f.s2, f.s3)));
      ktore.assign(select(f.s1.lessThanEqual(m), float(1), select(f.s2.lessThanEqual(m), float(2), select(f.s3.lessThanEqual(m), float(3), float(4)))));
      spod.assign(f.spod); wierzch.assign(f.wierzch); kryte.assign(f.kryte);
      const krokWew = zm('float', max(0.3, t.mul(0.0011)));
      // `etap`: 0 nad powierzchnią, 1 szukanie jej między ostatnią próbką nad nią (tA, mA) i pierwszą w środku (tB, mB), 2 w chmurze.
      If(etap.greaterThan(1.5).and(m.greaterThan(0.4)).or(etap.lessThan(0.5).and(mA.lessThanEqual(0)).and(m.greaterThan(0))), () => { etap.assign(0); mA.assign(m); tA.assign(t); });
      If(etap.lessThan(0.5).and(mA.lessThanEqual(0)), () => { etap.assign(2); });          // oko zaczyna w chmurze
      const szukaj = () => { ds.assign(tA.add(tB.sub(tA).mul(clamp(mA.div(max(mA.sub(mB), 0.001)), 0.06, 0.94))).sub(t)); proby.addAssign(1); };
      If(etap.lessThan(0.5).and(m.greaterThan(0)), () => {
        ds.assign(max(krokMin, m.mul(1.15))); mA.assign(m); tA.assign(t);
        // Płaski promień, który mija daleki wierzch o mniej niż piksel, dostaje część barwy chmury. Bez tego prawie poziomy horyzont
        // idzie schodkami wielkości piksela marszu. Na bliskich zboczach robiło to jasne kropki.
        const plasko = odw(smoothstep(0.05, 0.14, b.add(t).div(a).abs())).mul(smoothstep(220, 420, t));
        const c = zm('float', odw(m.div(max(t.mul(pikselKm), 0.001))).clamp(0, 1).mul(plasko));
        // Wysoka chmura jest przy brzegu przezroczysta, więc muśnięcie daje jej barwę tylko w miarę krycia.
        muska.assign(max(c.sub(brzeg), 0).div(max(odw(brzeg), 0.001)).mul(select(ktore.greaterThan(3.5), mix(rzadkieChmury(C.b), 1, P.klebiaste), float(1)))); brzeg.assign(max(brzeg, c));
        wglab.assign(0.8);
      }).ElseIf(etap.lessThan(0.5), () => {
        // Pierwsza próbka w środku: cofnięcie na powierzchnię. Dalsze kroki liczą się od niej, więc głębokość próbek nie zależy
        // od długości skoku i na chmurach nie ma poziomic. Ujemny krok oddaje też policzony dwa razy gaz.
        etap.assign(1); proby.assign(0); tB.assign(t); mB.assign(m);
        szukaj();
      }).ElseIf(etap.lessThan(1.5).and(m.abs().greaterThan(max(0.12, t.mul(0.0004)))).and(proby.lessThan(3)), () => {
        If(m.greaterThan(0), () => { tA.assign(t); mA.assign(m); }).Else(() => { tB.assign(t); mB.assign(m); });
        szukaj();
      }).Else(() => {
        etap.assign(2);
        const rzadkie = rzadkieChmury(C.b), gest = select(ktore.lessThan(1.5), P.gestosc, select(ktore.lessThan(2.5), P.gestosc2, select(ktore.lessThan(3.5), P.gestosc3, P.gestosc4.mul(rzadkie))));
        const wzor = zm('float', clamp(n1.r.mul(2.1).add(dr.mul(0.5)).sub(0.25), mix(0.05, 0.6, smoothstep(60, 260, t)), 1.7)), wsrodku = smoothstep(2.5, 11, m.negate());
        // Pokrywa cieńsza niż krok promienia jest trafiana co drugi raz i rysuje kreski. Gdy tam rzednie (`rzednie`), nie ma czego rysować.
        const cienka = zm('float', select(ktore.lessThan(1.5), mix(1, smoothstep(1.2, 4.5, wierzch.sub(spod)), P.rzednie), float(1)));
        ro.assign(gest.mul(cienka).mul(smoothstep(0, krokWew.add(0.9), m.negate())).mul(mix(1, wzor, wsrodku)));
        // We wnętrzu widać kłęby tylko dzięki temu, że w gęstszych miejscach jest ciemniej.
        zbite.assign(smoothstep(0.15, 1.25, wzor).sub(0.45).mul(wsrodku));
        wglab.assign(max(m.negate(), 0));
        // Pierwszy kilometr drobno: tam powstaje cały rysunek światła.
        ds.assign(select(m.greaterThan(-1.2), krokWew, clamp(float(0.32).div(max(ro, 0.02)), krokWew, krokWew.mul(2.5).add(0.6))));
        // Wysoka warstwa jest cienka i rzadka: krok to 1/16 jej grubości wzdłuż promienia, daleko 1/8.
        If(ktore.greaterThan(3.5).and(P.klebiaste.lessThan(0.5)), () => { ds.assign(max(ds, min(P.wierzch4.sub(P.spod4).mul(mix(0.06, 0.125, smoothstep(120, 500, t))).div(max(b.add(t).div(a).abs(), 0.004)), t.mul(0.05).add(0.6)))); });
      });
    });
    ds.assign(min(ds, kres.sub(t)));
    const h1 = zm('float', wysokosc(t.add(ds))), hs = zm('float', h.add(h1).mul(0.5));
    const sz = zm('float', dot(normalize(Q), sG)), barwaSlonca = sloneczne(hs, sz), dz = dzienGazu(hs, sz);
    const glab = wGlebi(hs, spod, wierzch, kryte);

    // Gaz.
    const G = gaz(h, h1, ds), Tg = zm('vec3', exp(G.rozp.add(G.poch).negate()));
    const swieci = zm('vec3', P.barwaGazu.mul(fazaGazu).add(P.mglaBarwa.mul(faza).sub(P.barwaGazu.mul(fazaGazu)).mul(clamp(G.mgla.div(max(G.rozp.y, 1e-9)), 0, 1))));
    const L = zm('vec3', swieci.mul(barwaSlonca).mul(dz).mul(glab).mul(P.slonce).mul(u.jasnosc));
    poswiata.assign(L);
    // Pod pokrywą dalekie chmury mają jasność jej wnętrza, a nie wierzchu w słońcu.
    podDachem.assign(odw(smoothstep(spod, max(mix(spod, wierzch, 0.7), spod.add(0.5)), h)));
    odChmury.assign(s0);
    daleka.assign(K.rgb.mul(barwaSlonca).mul(mix(max(sz, 0), max(sz.add(0.05), 0).mul(0.35).add(0.05).mul(glab), podDachem)).mul(P.slonce).mul(u.jasnosc));
    const przyrost = zm('vec3', L.mul(odw(exp(G.rozp.negate()))));
    const tau = zm('float', ro.mul(ds)), Tc = zm('float', exp(tau.negate()).mul(odw(muska)));

    If(ro.greaterThan(0).or(muska.greaterThan(0)), () => {
      const S = czytaj(okno.cien), gora = zm('vec3', normalize(Q)), wsch = zm('vec3', normalize(okno.osie[1].E.sub(gora.mul(dot(okno.osie[1].E, gora)))));
      const pln = zm('vec3', gora.cross(wsch)), pokrywa = zm('float', ktore.lessThan(1.5).select(1, 0));
      const n = zm('vec3', normalize(gora.sub(wsch.mul(S.g).add(pln.mul(S.b)).mul(1.15).mul(pokrywa))));
      // Słońce: duży cień z okna, własny cień kłębów z dwóch próbek ku Słońcu.
      const bok = zm('float', dot(n, sG)), widac = float(1).toVar();
      // Okno zna wierzch bez kłębów, więc ich doliny nie są jeszcze cieniem.
      widac.assign(smoothstep(-2.5, 2, h.add(wglab).add(P.kleby.x.mul(mix(P.spokoj, 1, C.g))).sub(S.r)));
      // Prosto z góry i z daleka widać też dna szczelin, a obraz ma się zgadzać z kulą, w którą zaraz przejdzie.
      const zGory = zm('float', smoothstep(150, 650, t).mul(smoothstep(0.2, 0.75, b.add(t).div(a).abs())));
      const cien = float(0).toVar();
      for (const [krok, waga] of [[1.2, 0.9], [4, 1.2], [11, 1.1]]) {
        const przes = zm('vec3', sG.mul(krok)), nS = zm('vec4', texture3D(pola.szum, u.fazy[0].add(dG.mul(t).add(przes).div(P.skale.x))).level(0));
        const dS = krok > 6 ? dr : drobneKleby(dG, t, przes), roznica = nS.r.sub(n1.r).mul(2).mul(P.kleby.x).add(dS.sub(dr).mul(P.kleby.y)).mul(mix(P.spokoj, 1, C.g));
        cien.addAssign(max(0, wglab.add(roznica).sub(sz.mul(krok))).mul(waga));
      }
      const gest = zm('float', P.gestosc.mul(cien).mul(odw(zGory.mul(0.5)))), wlasny = zm('float', exp(gest.mul(-0.85)).mul(0.7).add(exp(gest.mul(-0.16)).mul(0.3)));
      // Połowa światła wychodzi z chmury po wielu odbiciach: nie zna kierunku ścianki i słabnie powoli, więc wnętrze jest jasne.
      const wiele = zm('float', max(sz.add(0.05), 0).mul(0.33).div(max(wierzch.sub(h), 0).mul(0.02).add(1)).mul(mix(0.4, 1, widac)).mul(odw(zbite.mul(0.85))));
      const wprost = zm('float', max(bok, 0));
      // Średnia jasność kłębów ma równać się gładkiej kuli z tą samą mapą (pomiar: `olbrzym-gra.mjs --para`). Przy niskim Słońcu
      // kłęby zasłaniają się nawzajem, w południe nie, więc wyrównanie maleje z jego wysokością.
      const wPoludnie = zm('float', smoothstep(0.35, 0.95, sz));
      // Prosto z góry chmury ciemnieją z odległością, bo pierwsza próbka trafia głębiej. Wyrównanie rośnie razem z nią.
      const zysk = zm('float', mix(mix(1.36, 0.93, wPoludnie), mix(1, 1.3, wPoludnie).mul(mix(1, 1.5, smoothstep(800, 1900, t))), zGory));
      // Szczeliny między kłębami są ciemniejsze także w południe, inaczej morze chmur robi się płaskie i białe.
      const szczelina = zm('float', mix(clamp(n1.r.sub(0.42).mul(0.5).add(dr.mul(0.17)).add(0.9), 0.55, 1.12), 0.97, zGory.mul(0.85)));
      const podSlonce = zm('float', faza.sub(0.62).mul(exp(wglab.mul(-1.1))).mul(0.3));
      // Barwa: pokrywa z mapy, niżej z profilu z domieszką mapy, żeby prześwity pasowały do widoku z orbity.
      const albedo = vec3(0).toVar();
      // Światło odbite wiele razy w tej samej chmurze nabiera jej barwy.
      albedo.assign(max(mix(vec3(dot(K.rgb, vec3(0.2126, 0.7152, 0.0722))), K.rgb, 1.2), 0));
      If(ktore.greaterThan(1.5), () => {
        const B = select(ktore.lessThan(2.5), P.barwa2, select(ktore.lessThan(3.5), P.barwa3, P.barwa4)), z = select(ktore.lessThan(2.5), P.zMapy2, select(ktore.lessThan(3.5), P.zMapy3, float(0)));
        albedo.assign(mix(B, K.rgb, z));
        widac.assign(mix(widac, 1, 0.55));
      });
      const dostep = zm('float', S.a.mul(mix(0.55, 1, exp(wglab.mul(-0.22)))));
      const swiatlo = zm('vec3', barwaSlonca.mul(wprost.mul(wlasny).mul(widac).mul(0.72).add(wiele).mul(zysk).mul(szczelina).add(podSlonce.mul(widac).mul(max(sz, 0)))).add(P.niebo.mul(dz).mul(dostep).mul(barwaSlonca.mul(0.5).add(0.5))));
      const Lc = zm('vec3', albedo.mul(swiatlo).mul(glab).mul(P.slonce).mul(u.jasnosc));
      przyrost.addAssign(Lc.mul(odw(Tc)));
    });
    kolor.addAssign(T.mul(przyrost));
    const Tk = zm('vec3', Tg.mul(Tc));
    T.mulAssign(Tk);
    naKroku?.(t, ds, kolor, T);
    t.addAssign(ds);
    h.assign(h1);
  });
  // Promień, któremu zabrakło kroków między piętrami albo doszedł na dno, kończy się w poświacie gazu, a nie na gwiazdach.
  // Nad pokrywą zostaje niebo, a między nimi waga zmienia się płynnie, bo próg wysokości rysował na horyzoncie szary pas.
  // Nie dotyczy to mgły na okrętach: ona kończy się przy okręcie i zero wycinało z kadłuba wszystko poniżej linii dna.
  if (!koniec) {
    const naDno = cD.greaterThan(0).and(dD.greaterThan(0)).and(b.lessThan(0)), bezKrokow = t.lessThan(kres.mul(0.995));
    // Promień, który ślizgał się po spodzie albo wierzchu piętra do ostatniego kroku, kończy w tej chmurze, a nie w jasnym gazie obok niej.
    const przy = odw(smoothstep(3, 12, odChmury)), nad = zm('float', mix(max(smoothstep(P.wierzch.x.sub(4), P.wierzch.y.sub(6), h), przy), przy, podDachem));
    const w = zm('float', select(naDno, float(1), select(bezKrokow, odw(smoothstep(P.wierzch.y.add(P.kleby.x), P.wierzch.y.add(P.kleby.x).add(12), h)), float(0))));
    // Gęsty gaz dochodzi do własnej poświaty, tak samo jak u sąsiada, któremu kroków starczyło (inaczej na styku jest kreska).
    // Nad pokrywą w tym miejscu są jej dalekie chmury.
    kolor.addAssign(T.mul(mix(poswiata, daleka, nad)).mul(w)); T.mulAssign(odw(w));
  }
  return { kolor, T };
}
