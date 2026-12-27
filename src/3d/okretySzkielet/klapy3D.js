// KLAPY OKRĘTU — obraz (układ: `okrety-szkielet/klapy.js`). PANELE to prawdziwe płyty: obraca je shader kadłuba (`partia.js`),
// więc mają swój lakier, detale, cień i przebieg głębi. HAMULCE to osobne siatki: płyta ze szczelinami i wnęka w barwie
// poszycia pod nią; zamknięte siedzą pod pancerzem i się nie rysują. Siłowniki mają jedne i drugie.
import * as THREE from 'three/webgpu';
import { Fn, float, mix, positionGeometry, smoothstep, uniform, vec3 } from 'three/tsl';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { createShipMaterial } from '../ships3d/shipMaterials3D.tsl.js';
import { SHIP3D_MAT as M } from '../ships3d/meshBuilder3D.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { KLAPY, klapyModelu, otwarcieKlapy, spodPrzyGruncie } from '../../okrety-szkielet/klapy.js';
import { zastosujSwiatloKadluba } from './swiatloKadluba.js';
import { widokWAtmosferze } from './atmosfera.js';
import { krokZaru, ogienZLotu } from './ogienWejscia/stygniecie.js';
import { emisjaZaru, farbaZaru } from './ogienWejscia/zarPoszycia.js';
import { HAMULEC, barwyPoszycia, plytaHamulca, tloczysko, tuleja, wnekaHamulca } from './brylyMechanizacji.js';

const SILOWNIKOW = 224;
const zbliz = (x, cel, d) => (x < cel ? Math.min(cel, x + d) : Math.max(cel, x - d));
const gladko = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
/** Hamulec najpierw wysuwa się spod poszycia (pierwsze 20% otwarcia), potem się wychyla. */
export const wysunHamulca = o => gladko(o / 0.2);

/** Siłowniki: podstawa `b` w układzie płyt, punkt klapy: `l` od zawiasu, `pod` w głąb, `w` w poprzek, promień `r`. */
export function silownikiKlap({ panele, hamulce }) {
  const wynik = [];
  const dodaj = (k, w, r, l, pod, wzdluz, glab) => { if (wynik.length < SILOWNIKOW) wynik.push({ k, w, r, l, pod, b: [0, 1, 2].map(i => k.h[i] - k.m[i] * wzdluz - k.n[i] * glab + k.os[i] * w) }); };
  for (const k of panele) {
    if (k.glab < 0.24 * k.dl) continue;      // cienkie miejsce: siłownik wystawałby po drugiej stronie
    for (const y of k.szer > 0.7 * k.dl ? [-0.27, 0.27] : [0]) { const r = Math.min(2.4, Math.max(0.35, 0.024 * k.dl)); dodaj(k, y * k.szer, r, 0.58 * k.dl, -1.2 * r, 0.22 * k.dl, k.glab); }
  }
  const H = HAMULEC, S = H.silownik;
  for (const k of hamulce) for (const z of [-1, 1]) { const f = k.dl / H.dl; dodaj(k, z * S.y * k.szer / H.szer, 1.5 * f, -S.klapa[0] * f, S.klapa[1] * f, -S.dol[0] * f, -S.dol[1] * f); }
  return wynik;
}

/** `okrety` — `SwiatOkretow3D`, `d` — model gracza, `stal` — materiał podwozia. → { ustaw(s, czas, obraz), zar } */
export function klapyOkretu(core, grupa, okrety, d, stal) {
  const uklad = klapyModelu(d), { panele, hamulce, klapy } = uklad, S = silownikiKlap(uklad), N = hamulce.length, H = HAMULEC;
  /** Temperatura hamulców 0…1: ten sam przebieg i te same barwy co na płytach kadłuba (`ogienWejscia/`). */
  const zar = uniform(0);
  const mars = !!MODELE_SZKIELETU[d.klucz]?.mars;
  // Żarzy się sama klapa: wnęka leży w cieniu opływu, za nią.
  const poszycie = (nazwa, goraca) => {
    const farba = createShipMaterial({ panelW: 26, panelH: 15, name: nazwa, palette: { [M.PAINT]: { color: '#ffffff', rough: 0.5, metal: 0.2 },
      [M.PANEL]: { color: '#c4c8cc', rough: 0.55, metal: 0.25 }, [M.TRIM]: { color: mars ? '#b8321f' : '#e0a83a', rough: 0.45 } } });
    if (goraca) {
      const cieplo = zar.mul(mix(float(0.3), float(0.7), smoothstep(float(0.35), float(1), positionGeometry.x.div(-H.dl))));
      farba.emissiveNode = (farba.emissiveNode ?? vec3(0)).add(Fn(() => emisjaZaru(cieplo))());
      farba.colorNode = farba.colorNode.mul(farbaZaru(cieplo));
    }
    const m = widokWAtmosferze(zastosujSwiatloKadluba(farba, { tag: goraca ? 'hamulce' : 'wneki' }));
    m.envMap = okrety.envMapNowy || okrety.envMap;
    m.envMapRotation = okrety.obrotOtoczenia;
    return m;
  };

  const partia = (bryla, mat, n) => {
    const m = new THREE.InstancedMesh(bryla.toGeometry(THREE), mat, Math.max(1, n));
    m.frustumCulled = false; m.visible = false; m.receiveShadow = true;
    grupa.add(m);
    return m;
  };
  const siatki = [partia(tuleja(), stal, S.length), partia(tloczysko(), stal, S.length)], [tul, tlo] = siatki;
  let plyty = null, wneki = null;
  if (N) {
    const barwy = barwyPoszycia(d, hamulce), c = new THREE.Color();
    plyty = partia(plytaHamulca(), poszycie('okręt — klapy hamulcowe', true), N); wneki = partia(wnekaHamulca(), poszycie('okręt — wnęki klap', false), N);
    plyty.name = 'klapy hamulcowe'; wneki.name = 'wnęki klap hamulcowych';
    plyty.castShadow = true;
    barwy.forEach((b, i) => { c.setRGB(b[0], b[1], b[2]); plyty.setColorAt(i, c); wneki.setColorAt(i, c); });
    siatki.push(plyty, wneki);
    core.warmup.add({ name: 'okręt — cień klap hamulcowych', objects: () => [plyty], phase: 'loading', shadow: true, variant: WARIANT_INSTANCJI });
  }
  core.warmup.add({ name: 'okręt — klapy i siłowniki', objects: () => siatki, layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });

  let temp = 0, k = 0, spod = 0, t = NaN, bylo = -1, byloSpod = -1, oderwane = -1;
  const otwarcie = z => otwarcieKlapy(z.spod ? spod : k, z.faza);
  function pozy(stan) {
    for (let i = 0; i < N; i++) {
      const z = hamulce[i], o = stan[z.o] !== 0 ? 0 : otwarcie(z), A = plyty.instanceMatrix.array, B = wneki.instanceMatrix.array, j = i * 16;
      if (o <= 0) { zero(A, j); zero(B, j); continue; }
      const f = z.dl / H.dl, g = z.szer / H.szer, w = z.wys - (1 - wysunHamulca(o)) * (H.schowek * f + z.wys), kat = z.kat * o;
      os(B, j, z, 0, f, g, z.h, w);
      os(A, j, z, kat, f, g, z.h, w + H.zawias * f);
    }
    for (let i = 0; i < S.length; i++) {
      const q = S[i], z = q.k, o = stan[z.o] !== 0 ? 0 : otwarcie(z), kat = z.kat * o, c = Math.cos(kat), s = Math.sin(kat);
      // hamulec ma zawias nad poszyciem i jedzie z całą wnęką, panel ma go w swojej krawędzi
      const w0 = z.panel ? 0 : z.wys - (1 - wysunHamulca(o)) * (H.schowek * z.dl / H.dl + z.wys), hz = z.panel ? 0 : H.zawias * z.dl / H.dl;
      const u = q.pod * s - q.l * c, w = q.l * s + q.pod * c + hz;       // punkt klapy: wzdłuż m i n
      const x = z.h[0] + z.m[0] * u + z.n[0] * w + z.os[0] * q.w - q.b[0], y = z.h[1] + z.m[1] * u + z.n[1] * w + z.os[1] * q.w - q.b[1], v = z.h[2] + z.m[2] * u + z.n[2] * w + z.os[2] * q.w - q.b[2];
      const l = kat < 0.02 ? 0 : Math.sqrt(x * x + y * y + v * v);
      walec(tul.instanceMatrix.array, i, q, z, w0, x, y, v, l, 0.62, 1.75);
      walec(tlo.instanceMatrix.array, i, q, z, w0, x, y, v, l, 1, 1);
    }
    for (const m of siatki) m.instanceMatrix.needsUpdate = true;
  }
  /** Klatka: `s` — migawka lotu, `czas` — sekundy obrazu, `obraz` — `ObrazOkretu` gracza, `zarzy` — czy klapy się żarzą (F2). */
  function ustaw(s, czas, obraz, zarzy = true) {
    const dt = Number.isFinite(t) ? Math.min(0.25, Math.max(0, czas - t)) : 0, P = obraz.partie;
    t = czas;
    P.przygotujKlapy(d);
    // migawka ma krok 60 Hz, obraz bywa szybszy: ta sama prędkość ruchu, bez skoków
    k = zbliz(k, s.klapy, dt * 1.15 / KLAPY.czas);
    spod = zbliz(spod, Math.min(k, spodPrzyGruncie(s.zapas)), dt * 1.6 / KLAPY.czas);
    P.ustawKlapy(k, spod);
    temp = krokZaru(temp, ogienZLotu(s), dt);
    zar.value = zarzy ? temp : 0;
    const jest = k > 0.001;
    for (const m of siatki) m.visible = jest;
    if (!jest) { bylo = -1; return; }
    obraz.odslonPodKlapami(panele);
    const st = obraz.okret.stan;
    if (k === bylo && spod === byloSpod && st.wolne.length === oderwane) return;
    bylo = k; byloSpod = spod; oderwane = st.wolne.length;
    pozy(st.stan);
  }
  return { ustaw, zar, klapy };
}

function zero(A, o) { A.fill(0, o, o + 16); A[o + 15] = 1; }
/** Macierz klapy: X — ku dziobowi po obrocie o `kat`, Y — oś zawiasu, Z — na zewnątrz; środek w punkcie `h` + n · `w`. */
function os(A, o, z, kat, f, g, h, w) {
  const c = Math.cos(kat), s = Math.sin(kat);
  // wolny brzeg (−X) unosi się ku +n, więc X obraca się od m ku −n; Y = n × m, a układ ma być prawoskrętny: X × Y = Z
  for (let i = 0; i < 3; i++) {
    A[o + i] = (z.m[i] * c - z.n[i] * s) * f;
    A[o + 4 + i] = z.os[i] * g;
    A[o + 8 + i] = (z.n[i] * c + z.m[i] * s) * f;
    A[o + 12 + i] = h[i] + z.n[i] * w;
  }
  A[o + 3] = A[o + 7] = A[o + 11] = 0; A[o + 15] = 1;
}
// Walec wzdłuż (x, y, z): oś × długość · f, promień · g. Druga oś z osi zawiasu, więc bez osobliwości.
function walec(A, i, q, k, w0, x, y, z, l, f, g) {
  const o = i * 16, e = k.os;
  if (!l) { zero(A, o); return; }
  const ax = x / l, ay = y / l, az = z / l, r = q.r * g, n = e[0] * ax + e[1] * ay + e[2] * az;
  let bx = e[0] - n * ax, by = e[1] - n * ay, bz = e[2] - n * az;
  const bl = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
  bx /= bl; by /= bl; bz /= bl;
  A[o] = ax * l * f; A[o + 1] = ay * l * f; A[o + 2] = az * l * f; A[o + 3] = 0;
  A[o + 4] = bx * r; A[o + 5] = by * r; A[o + 6] = bz * r; A[o + 7] = 0;
  A[o + 8] = (ay * bz - az * by) * r; A[o + 9] = (az * bx - ax * bz) * r; A[o + 10] = (ax * by - ay * bx) * r; A[o + 11] = 0;
  A[o + 12] = q.b[0] + k.n[0] * w0; A[o + 13] = q.b[1] + k.n[1] * w0; A[o + 14] = q.b[2] + k.n[2] * w0; A[o + 15] = 1;
}
