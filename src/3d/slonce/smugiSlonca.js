// ============================================================
// SMUGI SŁOŃCA („god rays”, crepuscular rays) — nowa gra (`Core3D.jedenSwiat`), Słońce nowe.
//
// Słowa użytkownika 2026-12-14: „patrzę na słońce, przed kamerą jest statek — chcę mieć piękne shafty”.
//
// Technika: rozmycie promieniowe ZASŁONIĘCIA tarczy w obniżonej rozdzielczości, 4 kernele compute dopięte do listy
// `extra` passa compute bloomu (bez passów renderu i celów — reguła `core3d`):
//   0 MASKA — R: O = G · (1 − widoczność): ile tarczy w tym tekselu zasłania coś ze sceny (G — pokrycie teksela przez
//     tarczę z KĄTA od kierunku Słońca, dokładnie także dla tarczy daleko od osi; widoczność — jasność sceny wobec
//     oczekiwanej jasności tarczy, cztery odczyty sceny na teksel, próg jak sonda); G, widoczność — w G, B (narzędzia).
//     Poza tarczą O = 0, poza kadrem nic nie wiemy — zasłon brak (Słońce tuż za krawędzią daje pełny snop w kadr).
//   1..3 ROZMYCIE PROMIENIOWE w skali LOGARYTMICZNEJ odległości od środka tarczy: próbki w s + (p − s) · e^(−t),
//     przebieg 1: t = Λ · i / 8, przebieg 2: Λ · i / 64, przebieg 3: Λ · i / 512 (i = 0..7) — złożenie daje 512 próbek
//     równo rozłożonych w t ∈ [0, Λ) (bez pasów i bez szumu), każdy przebieg tylko 8 odczytów.
// Ta sama suma dla tarczy BEZ zasłon jest analityczna: Gb(D) = clamp(1 − ln(D / r) / Λ) (1 w tarczy) — w „uber”
// (`smugiWUber`) bez tekstury; promień od tarczy do piksela widoczny w N = 1 − Ob / Gb (Ob — rozmyte O): okręt przed
// tarczą daje ciemne kliny w poświacie blasku (`blaskSlonca.js` mnoży poświatę, drobne promienie i welon przez N),
// a jasne snopy to Rb = Gb − Ob (× barwa Słońca, zanik od brzegu). Bez zasłon N = 1 dokładnie — zwykły widok Słońca
// bez zmian poza słabą poświatą snopów.
// Koszt i liczby: `docs/nowa-gra/SMUGI-slonca-2026-12-14.md`.
// ============================================================
import { StorageTexture, HalfFloatType, RGBAFormat, LinearFilter, ClampToEdgeWrapping, Vector2, Vector4 } from 'three/webgpu';
import {
  Fn, If, Loop, Return, atan, clamp, cross, dot, exp, float, length, log, max, min, mix, normalize, smoothstep, sqrt,
  texture, textureStore, uint, uniform, uv, uvec2, vec2, vec3, vec4, instanceIndex
} from 'three/tsl';
import { SMUGI_TUNE } from './slonceWybory.js';

const LUM = vec3(0.2126, 0.7152, 0.0722);
/** Próg widoczności tarczy w masce (jasność sceny / oczekiwana) — jak sonda, nieco niżej (plamy na tarczy to nie zasłona). */
// Górny próg: rzecz kilka razy JAŚNIEJSZA od tarczy (okna i lampy kadłuba, dysze, wybuchy) to nie tarcza, tylko coś przed nią —
// duża tarcza ma jasność ~1,1 HDR, a oświetlone okna nadbudówek świeciły jak „widoczne Słońce” i rzucały jasne snopy.
export const SMUGI_PROG = Object.freeze({ od: 0.12, do: 0.4, goraOd: 1.7, goraDo: 2.6 });
const widocznoscTarczy = (st) => smoothstep(SMUGI_PROG.od, SMUGI_PROG.do, st).mul(float(1.0).sub(smoothstep(SMUGI_PROG.goraOd, SMUGI_PROG.goraDo, st)));
const PROBKI = 8;

function celSmug(nazwa) {
  const t = new StorageTexture(1, 1);
  t.type = HalfFloatType;
  t.format = RGBAFormat;
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.wrapS = ClampToEdgeWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.mipmapsAutoUpdate = false;
  t.name = nazwa;
  return t;
}

// piksel wątku w celu `size` (jak bloomCompute.js): wątki poza celem wychodzą; UV środka piksela, v od góry
function pikselWatku(size) {
  const w = uint(size.x);
  const h = uint(size.y);
  If(instanceIndex.greaterThanEqual(w.mul(h)), () => { Return(); });
  const x = instanceIndex.mod(w).toVar();
  const y = instanceIndex.div(w).toVar();
  const uvNode = vec2(float(x).add(0.5), float(y).add(0.5)).div(size).toVar();
  return { x, y, uvNode };
}

// kąt między kierunkiem piksela `p` (pół wysokości kadru, y w górę) a środkiem Słońca (atan2 — dokładny także dla tarczy
// 0,004 rad i dla tarczy daleko od osi, gdzie rzut koła się rozjeżdża)
function katOdSlonca(S, p) {
  const d = normalize(vec3(p.x.mul(S.uPar.x), p.y.mul(S.uPar.x), 1.0));
  return atan(length(cross(d, S.uKier.xyz)), dot(d, S.uKier.xyz));
}

// pociemnienie brzegowe wzorca (jak sonda): oczekiwana jasność tarczy w punkcie kąta `a` od środka
function oczekiwanaJasnosc(B, a, kat) {
  const r = clamp(a.div(max(kat, 1e-7)), 0.0, 1.0);
  const mu = sqrt(max(float(1.0).sub(r.mul(r)), 0.0));
  const mu08 = exp(log(max(mu, 1e-5)).mul(0.8));
  const limb = vec3(1.0).sub(vec3(0.5, 0.62, 0.78).mul(float(1.0).sub(mu08)));
  return max(dot(B.uSondaRad.xyz.mul(limb), LUM), 1e-4);
}

/**
 * Smugi przy blasku `B` (`utworzBlaskSlonca`): tekstury, uniformy i 4 kernele. `sceneTexture` — bufor sceny (po
 * rozwiązaniu MSAA), `bezpieczny` — siatka NaN / Inf (`hdrBezpieczny`, podana przez Core3D). Wynik w `B.smugi`.
 * Uniformy (wektory od zer — pułapka 46): `uKier` (xyz — kierunek do środka Słońca w osiach kamery: prawo, góra, przód;
 * w — promień kątowy rysowanej tarczy), `uPar` (x — tg pół FOV, y — szer. / wys., z — Λ, w — kąt teksela maski),
 * `uSila` (x — jasne, y — ciemne, z — 1 = smugi w tym renderze), `uRozmiar` (rozmiar tekstur).
 */
export function zbudujSmugiSlonca(B, sceneTexture, bezpieczny) {
  const S = {
    uKier: uniform(new Vector4(0, 0, 0, 0)),
    uPar: uniform(new Vector4(0, 0, 0, 0)),
    uSila: uniform(new Vector4(0, 0, 0, 0)),
    // x — ρ0: wewnętrzny promień pierścienia tarczy (część promienia), w którym liczą się zasłony (`pierscienSmug`)
    uPier: uniform(new Vector4(0, 0, 0, 0)),
    uRozmiar: uniform(new Vector2(1, 1)),
    maska: celSmug('slonceSmugi.a'),
    druga: celSmug('slonceSmugi.b'),
    kernele: [],
    odczyt: null,
    _w: 0, _h: 0
  };
  const { uKier, uPar, uRozmiar, uPier } = S;
  const katOd = (p) => katOdSlonca(S, p);
  const sUv = () => vec2(B.uBlask.x.div(uPar.y).mul(0.5).add(0.5), float(0.5).sub(B.uBlask.y.mul(0.5)));
  const pZUv = (u) => vec2(u.x.mul(2.0).sub(1.0).mul(uPar.y), float(1.0).sub(u.y.mul(2.0)));
  const uvZP = (q) => vec2(q.x.div(uPar.y).mul(0.5).add(0.5), float(0.5).sub(q.y.mul(0.5)));

  // 0) MASKA zasłonięcia
  {
    const out = S.maska;
    const node = Fn(() => {
      const { x, y, uvNode } = pikselWatku(uRozmiar);
      const kat = uKier.w;
      const px = uPar.w;
      const a = katOd(pZUv(uvNode)).toVar();
      const o = vec4(0.0).toVar();
      If(a.lessThan(kat.add(px.mul(2.0))), () => {
        const G = clamp(kat.sub(a).div(max(px, 1e-7)).add(0.5), 0.0, 1.0).toVar();
        const s = sUv().toVar();
        // pas brzegu: próbka przesunięta w głąb tarczy (krawędź rysowanej tarczy jest wygładzona i ciemnieje — to nie zasłona)
        const brzeg = max(kat.sub(px.mul(0.75).add(kat.mul(0.04))), kat.mul(0.2)).toVar();
        const vis = float(0.0).toVar();
        for (const [ox, oy] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
          const uvS = uvNode.add(vec2(ox, oy).div(uRozmiar)).toVar();
          const aS = katOd(pZUv(uvS)).toVar();
          If(aS.greaterThan(brzeg), () => { uvS.assign(s.add(uvS.sub(s).mul(brzeg.div(max(aS, 1e-7))))); aS.assign(brzeg); });
          const c = bezpieczny(texture(sceneTexture, uvS)).rgb;
          const oczek = oczekiwanaJasnosc(B, aS, kat);
          vis.addAssign(widocznoscTarczy(max(dot(max(c, vec3(0.0)), LUM), 0.0).div(oczek)));
        }
        vis.mulAssign(0.25);
        // pierścień tarczy (ρ ≥ ρ0, krawędź wygładzona jak brzeg tarczy)
        const wP = clamp(a.sub(uPier.x.mul(kat)).div(max(px, 1e-7)).add(0.5), 0.0, 1.0);
        o.assign(vec4(G.mul(wP).mul(float(1.0).sub(vis)), G, vis, 0.0));
      });
      textureStore(out, uvec2(x, y), o);
    })().compute(1).setName('slonceSmugiMaska');
    S.kernele.push(node);
  }

  // 1..3) ROZMYCIE PROMIENIOWE (log): maska → druga → maska → druga
  const przebieg = (wej, wyj, krok, nazwa, zMaski) => {
    const zrodlo = texture(wej, vec2(0));
    return Fn(() => {
      const { x, y, uvNode } = pikselWatku(uRozmiar);
      const s = vec2(B.uBlask.x, B.uBlask.y).toVar();
      const v = pZUv(uvNode).sub(s).toVar();
      const D = length(v).toVar();
      // przebieg z maski: O = 0 poza tarczą (z zapasem na elipsę tarczy daleko od osi) — odczyty tylko w jej pobliżu
      const zasieg = B.uBlask.z.mul(1.6).add(uPar.w.div(max(uPar.x, 1e-6)).mul(4.0)).toVar();
      const suma = float(0.0).toVar();
      Loop(PROBKI, ({ i }) => {
        const m = exp(float(i).mul(uPar.z).mul(-krok)).toVar();
        if (zMaski) {
          If(D.mul(m).lessThan(zasieg), () => {
            suma.addAssign(texture(zrodlo, uvZP(s.add(v.mul(m)))).r);
          });
        } else {
          suma.addAssign(texture(zrodlo, uvZP(s.add(v.mul(m)))).r);
        }
      });
      textureStore(wyj, uvec2(x, y), vec4(suma.mul(1 / PROBKI), 0.0, 0.0, 0.0));
    })().compute(1).setName(nazwa);
  };
  S.kernele.push(przebieg(S.maska, S.druga, 1 / 8, 'slonceSmugi1', true));
  S.kernele.push(przebieg(S.druga, S.maska, 1 / 64, 'slonceSmugi2', false));
  S.kernele.push(przebieg(S.maska, S.druga, 1 / 512, 'slonceSmugi3', false));
  // wynik dla „uber”: baza z jawnym UV (klony texture(baza, uv, poziom))
  S.odczyt = texture(S.druga, uv());

  /** Rozmiar tekstur i liczba wątków za buforem sceny (`W` × `H` px) × `SMUGI_TUNE.skala`; zwraca listę kerneli. */
  S.przygotuj = (W, H) => {
    const w = Math.max(1, Math.round(W * SMUGI_TUNE.skala)), h = Math.max(1, Math.round(H * SMUGI_TUNE.skala));
    if (w !== S._w || h !== S._h) {
      S._w = w; S._h = h;
      S.maska.setSize(w, h);
      S.druga.setSize(w, h);
      S.uRozmiar.value.set(w, h);
      for (const k of S.kernele) k.count = w * h;
    }
    return S.kernele;
  };
  S.dispose = () => { S.maska.dispose(); S.druga.dispose(); for (const k of S.kernele) k.dispose?.(); };
  B.smugi = S;
  return S;
}

/**
 * Smugi w „uber” (wklejane w gałąź blasku): `p` — piksel w pół wysokości kadru (y w górę), `uvTex` — UV kwadu (v od
 * góry), `sceneColor` — kolor sceny piksela PRZED blaskiem. Zwraca { wynik — vec3 var (x — N: widoczność promienia piksel →
 * tarcza 0–1, 1 bez smug; y — Rb: jasne snopy 0–1; z — Z: piksel zasłania tarczę 0–1), podglad — vec3 var (narzędzia; x < 0 — bez podglądu) }.
 */
export function smugiWUber(B, p, uvTex, sceneColor) {
  const S = B.smugi;
  const wynik = vec3(1.0, 0.0, 0.0).toVar();
  const podglad = vec3(-1.0).toVar();
  If(S.uSila.z.greaterThan(0.5), () => {
    const r = max(B.uBlask.z, 1e-5);
    const D = length(p.sub(B.uBlask.xy));
    // suma bez zasłon (lustro CPU `sumaSmugBezZaslon`): próbki t ∈ [0, Λ) trafiające w pierścień [ρ0 · r, r]
    const L = max(S.uPar.z, 0.5);
    const u = log(max(D.div(r), 1e-6));
    const Gb = clamp(min(L, u.sub(log(max(S.uPier.x, 1e-6)))).sub(max(u, 0.0)).div(L), 0.0, 1.0).toVar();
    const Ob = clamp(texture(S.odczyt, uvTex, float(0)).r, 0.0, Gb).toVar();
    const Rb = Gb.sub(Ob).toVar();
    const N = mix(float(1.0), Rb.div(max(Gb, 1e-4)), smoothstep(0.0, 0.04, Gb));
    // ZASŁONA PIKSELA: piksel w tarczy (bez pasa brzegu), a scena ciemna wobec oczekiwanej jasności tarczy — to okręt,
    // ring albo planeta przed Słońcem (pełna rozdzielczość: ostra sylwetka bez poświaty na sobie)
    const kat = S.uKier.w;
    const a = katOdSlonca(S, p);
    const wn = clamp(kat.mul(0.96).sub(S.uPar.w).sub(a).div(max(S.uPar.w, 1e-7)), 0.0, 1.0);
    const st = max(dot(max(sceneColor.rgb, vec3(0.0)), LUM), 0.0).div(oczekiwanaJasnosc(B, a, kat));
    const Z = wn.mul(float(1.0).sub(widocznoscTarczy(st)));
    wynik.assign(vec3(N, Rb, Z));
    // podgląd narzędzi (uSila.w = 1 — `Core3D.smugiPodglad`): R — rozmyte zasłonięcie × 4, G — jasne snopy, B — Gb
    If(S.uSila.w.greaterThan(0.5), () => { podglad.assign(vec3(Ob.mul(4.0), Rb, Gb)); });
    // podgląd 2: jasność sceny wobec jasności środka tarczy (/ 2) — próg maski
    If(S.uSila.w.greaterThan(1.5), () => { podglad.assign(vec3(-2.0)); });
  });
  return { wynik, podglad };
}
