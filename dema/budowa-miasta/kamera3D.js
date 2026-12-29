// Budowa miasta — SWOBODNA KAMERA 3D (drugi tryb obok kamery gry, 2026-12-08): perspektywa wokół punktu gruntu
// (cel x, y na z = 0; kurs — kierunek świata „w głąb ekranu”, jak `widok.kurs` kamery gry; kąt nad horyzontem `el`;
// odległość `d`). Moduł liczy kamerę, granice (kąt 4–85°, odległość, kamera nad gruntem i nad budynkami przy niej),
// skalę px / m w punkcie, okno kadru na gruncie (wejście budynków), bryłę cienia i PRZEJŚCIE z kamery gry (zbliżenie
// „dolly”: kąt widzenia 2° → 40° przy stałej skali w punkcie patrzenia — obraz startuje prawie jak rzut ortograficzny).
// NIEBO I MGŁA: tło sceny i mgła materiałów to węzły TSL budowane RAZ; tryb wybiera uniform (`uTryb`: 0 — kamera gry,
// tło = dawna stała barwa wprost, mgła × 0 — obraz bit w bit jak przed trybem 3D; 1 — gradient nieba z poświatą słońca
// i mgła dalekiego planu w barwie horyzontu). DALEKI GRUNT: rama wokół terenu (do 60 km) na MATERIALE GRUNTU z układem
// atrybutów kawałków (ten sam pipeline co teren; łąka z pozycji świata — bez szwu), widoczna tylko w trybie 3D.
import { wysokoscZMapy } from '../../src/game/cityBuilder/mapaDachow.js';
import * as THREE from 'three/webgpu';
import { dot, float, fog, max, mix, normalWorldGeometry, normalize, positionView, rangeFogFactor, smoothstep, uniform, vec4 } from 'three/tsl';
import { utworzPogode } from './pogoda3D.js';

const DEG = Math.PI / 180;
/** Nastawy kamery: kąt widzenia [°], kąt nad horyzontem [°], odległość od punktu patrzenia [m], przejście. */
export const KAMERA3D = Object.freeze({
  fov: 40, elMin: 4, elMax: 85, dMin: 30, dMax: 9500, el: 32, d: 1510, celStartu: -90,
  fovPrzejscia: 2, przejscieS: 0.6, elGry: 50,
  /** Najniżej nad gruntem i nad dachem budynku pod kamerą [m]. */
  nadGruntem: 4, nadDachem: 6,
  /** Cel kamery najdalej tyle od środka terenu [m] (teren ±R). */
  zapasTerenu: 400,
  /** Mgła: początek = d + mgla[0] + mgla[1]·d, długość = mgla[2] + mgla[3]·d; zasięg rysowania = koniec mgły × 1,05. */
  mgla: [900, 0.7, 7000, 1.6],
  /** Cień w trybie 3D: promień bryły = cien[0] + cien[1]·d (krok 250 m, do cien[2]). */
  cien: [200, 1.3, 3500]
});
/** Dach działa na oko także obok budynku, o tyle metrów niżej na każdy metr odległości: kamera wznosi się przed nim, nie skacze nad nim. */
export const ZBOCZE_DACHU = 3;
/** Niebo i mgła (liniowo, przed ACES): dzień / noc. */
const NIEBO = Object.freeze({
  dzien: { zenit: [0.085, 0.15, 0.32], horyzont: [0.36, 0.4, 0.44], spod: [0.3, 0.33, 0.34], slonce: [1.0, 0.86, 0.66] },
  noc: { zenit: [0.0016, 0.0022, 0.0045], horyzont: [0.011, 0.012, 0.017], spod: [0.008, 0.009, 0.012], slonce: [0.5, 0.6, 0.9] }
});
/** Wieża cytadeli: [promień, wysokość nad gruntem] — obrys z profilu `cytadela3D.js` (z zapasem), do granicy kamery. */
const WIEZA = [[140, 22], [112, 42], [60, 240], [44, 329], [16, 376], [2, 436]];

/**
 * Niebo i mgła trybu 3D. `uTlo` — uniform barwy tła kamery gry (zostaje wprost w tle przy `uTryb` = 0), `kierunekSlonca`
 * — Vector3 DO słońca (świat). Zwraca { backgroundNode, fogNode, U, ustawPore(noc) }.
 */
export function utworzNiebo({ uTlo, kierunekSlonca, zPogoda = true }) {
  const U = {
    uTryb: uniform(0), uMgla: uniform(0), uMglaOd: uniform(3000), uMglaDo: uniform(12000),
    uZenit: uniform(new THREE.Color()), uHoryzont: uniform(new THREE.Color()), uSpod: uniform(new THREE.Color()),
    uSlonce: uniform(new THREE.Color()), uKierSlonca: uniform(kierunekSlonca),
    uDzien: uniform(1), uPromienie: uniform(1)
  };
  const pogoda = zPogoda ? utworzPogode(U) : null;
  const d = normalize(normalWorldGeometry);
  function dawneNiebo() {
    const gora = smoothstep(0.0, 0.6, d.z);
    const s = max(dot(d, U.uKierSlonca), 0.0);
    const s2 = s.mul(s), s4 = s2.mul(s2), s8 = s4.mul(s4), s16 = s8.mul(s8), s64 = s16.mul(s16).mul(s16).mul(s16);
    return mix(U.uHoryzont, U.uZenit, gora.mul(gora.oneMinus().mul(0.4).add(0.6)))
      .add(U.uSlonce.mul(s8.mul(0.08).add(s64.mul(0.35)).mul(smoothstep(-0.05, 0.1, d.z))));
  }
  const niebo = pogoda ? pogoda.niebo(d) : dawneNiebo();
  const ziemia = mix(U.uHoryzont, U.uSpod, smoothstep(0.0, 0.25, d.z.negate()));
  const gradient = mix(ziemia, niebo, smoothstep(-0.004, 0.004, d.z));
  // tryb gry: dokładnie dawne tło (`select` zwraca węzeł bez rachunku)
  const backgroundNode = vec4(U.uTryb.greaterThan(0.5).select(gradient, uTlo), 1.0);
  // mgła materiałów: barwa horyzontu, czynnik z głębi widoku × uMgla (kamera gry: 0 — mix(x, h, 0) = x)
  const fogNode = fog(U.uHoryzont, rangeFogFactor(U.uMglaOd, U.uMglaDo).mul(U.uMgla));
  // krycie nakładek przezroczystych (siatka, komórki, podgląd): mgła rozjaśnia barwę, nie gasi linii — nakładki gasną
  // od 0,3 do 1 początku mgły; kamera gry: 1 − 0 = 1 (krycie bez zmian)
  const widocznosc = float(1).sub(smoothstep(U.uMglaOd.mul(0.3), U.uMglaOd, positionView.z.negate()).mul(U.uMgla));
  function ustawPore(noc) {
    U.uDzien.value = noc ? 0 : 1;
    const N = noc ? NIEBO.noc : NIEBO.dzien;
    U.uZenit.value.setRGB(...N.zenit); U.uHoryzont.value.setRGB(...N.horyzont); U.uSpod.value.setRGB(...N.spod); U.uSlonce.value.setRGB(...N.slonce);
  }
  ustawPore(false);
  return { backgroundNode, fogNode, widocznosc, U, ustawPore, pogoda };
}

/**
 * Daleki grunt: rama od ±`R` (z zakładką `zakladka` pod terenem) do ±`Rdal`, z = `z`, na `material` gruntu z atrybutami
 * kawałka (`pow`, `noc` jak teren łąki — wzór z siatki terenu). Zwraca Mesh (niewidoczny — pokazuje go tryb 3D).
 */
export function utworzDalekiGrunt({ material, R, wzor, Rdal = 60000, zakladka = 5, z = -1.5 }) {
  const a = R - zakladka, b = Rdal;
  const xy = [[-b, -b], [b, -b], [b, b], [-b, b], [-a, -a], [a, -a], [a, a], [-a, a]];
  const pos = new Float32Array(8 * 3), nor = new Float32Array(8 * 3), pow = new Float32Array(8 * 4), noc = new Float32Array(8 * 4);
  for (let i = 0; i < 8; i++) {
    pos[i * 3] = xy[i][0]; pos[i * 3 + 1] = xy[i][1]; pos[i * 3 + 2] = z;
    nor[i * 3 + 2] = 1;
    for (let k = 0; k < 4; k++) { pow[i * 4 + k] = wzor.pow[k]; noc[i * 4 + k] = wzor.noc[k]; }
  }
  // cztery trapezy ramy (przeciwnie do zegara patrząc z góry)
  const idx = new Uint16Array([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('pow', new THREE.BufferAttribute(pow, 4));
  g.setAttribute('noc', new THREE.BufferAttribute(noc, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material);
  m.name = 'budowa: daleki grunt';
  m.receiveShadow = true;           // jak kawałki terenu (ten sam klucz obiektu renderu)
  m.castShadow = false;
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  m.updateMatrixWorld(true);
  m.visible = false;
  return m;
}

/**
 * Kamera perspektywiczna wokół punktu gruntu. `R` — promień terenu [m], `wysokoscPod(x, y)` — najwyższy dach przy (x, y)
 * [m] (granica kamery; 0 — grunt). Stan: { x, y, kurs } bierze z `widok` strony (wspólny cel i kurs z kamerą gry),
 * `el`, `d`, `fov` — własne. `poziom(x, y, d)` — wysokość punktu patrzenia na prawdziwym terenie [m]; wtedy `wysokoscPod`
 * podaje wysokość bezwzględną gruntu albo dachu. Bez niej grunt jest na z = 0.
 */
export function utworzKamere3D({ R, wysokoscPod = () => 0, elMin = KAMERA3D.elMin, poziom = null }) {
  const kam = new THREE.PerspectiveCamera(KAMERA3D.fov, 1, 1, 20000);
  kam.up.set(0, 0, 1);
  kam.name = 'budowa: kamera 3D';
  const st = { el: KAMERA3D.el, d: KAMERA3D.d, fov: KAMERA3D.fov, near: 1, far: 20000, mglaOd: 0, mglaDo: 0, wysokosc: 0, z: 0, przeswit: Infinity };
  const _v = new THREE.Vector3();
  /** Odległość i kąt wybrane przez gracza oraz te, na których kamera stanęła przy przeszkodzie. */
  const chce = { d: st.d, el: st.el }, stoi = { d: st.d, el: st.el };

  /** Ogranicza cel do terenu i odległość / kąt do granic (kamera nad gruntem i dachami). Zmienia `widok` i stan. */
  function ogranicz(widok) {
    const zt = R - KAMERA3D.zapasTerenu;
    widok.x = Math.max(-zt, Math.min(zt, widok.x));
    widok.y = Math.max(-zt, Math.min(zt, widok.y));
    // za przeszkodą kamera wraca do odległości gracza; zmiana z zewnątrz (kółko, mysz, ujęcie) jest nowym wyborem
    if (!poziom || st.d !== stoi.d || st.el !== stoi.el) { chce.d = st.d; chce.el = st.el; }
    st.d = chce.d = Math.max(KAMERA3D.dMin, Math.min(KAMERA3D.dMax, chce.d));
    st.el = chce.el = Math.max(elMin, Math.min(KAMERA3D.elMax, chce.el));
    // granica wysokości: kamera nie schodzi pod `wysokoscPod` + zapas
    const f0 = Math.cos(widok.kurs), f1 = Math.sin(widok.kurs);
    if (poziom) {
      // Oko zostaje nad tym samym miejscem i tylko się unosi, dalej patrząc w ten sam punkt. Odsuwanie wzdłuż osi widzenia
      // przeskakiwałoby przy jeździe, bo cofnięte oko trafia nad następny, wyższy dach.
      st.z = poziom(widok.x, widok.y, st.d);
      const c = Math.cos(st.el * DEG) * st.d, h = Math.sin(st.el * DEG) * st.d, dach = wysokoscPod(widok.x - f0 * c, widok.y - f1 * c);
      const hOka = Math.max(h, dach + KAMERA3D.nadDachem - st.z);
      if (hOka > h + 1e-6) {
        st.el = Math.min(KAMERA3D.elMax, Math.atan2(hOka, c) / DEG);
        st.d = Math.min(KAMERA3D.dMax, hOka / Math.sin(st.el * DEG));
      }
      st.przeswit = hOka + st.z - dach;
    } else for (let i = 0; i < 6; i++) {
      // płaska strona: odsuwa się wzdłuż osi widzenia przy tym samym kącie (niski widok na zachód słońca), a kąt podnosi
      // dopiero przy granicy odległości
      const c = Math.cos(st.el * DEG) * st.d, dach = wysokoscPod(widok.x - f0 * c, widok.y - f1 * c);
      const hMin = Math.max(KAMERA3D.nadGruntem, dach > 0 ? dach + KAMERA3D.nadDachem : 0);
      if (Math.sin(st.el * DEG) * st.d >= hMin - 1e-6) break;
      const dPotrzeba = hMin / Math.sin(st.el * DEG);
      if (dPotrzeba <= KAMERA3D.dMax) st.d = dPotrzeba;
      else { st.d = KAMERA3D.dMax; st.el = Math.min(KAMERA3D.elMax, Math.asin(Math.min(1, hMin / st.d)) / DEG); }
    }
    stoi.d = st.d; stoi.el = st.el;
  }

  /** Kamera z `widok` (cel, kurs) i stanu; `szer`, `wys` — okno [px CSS]. Bez granic (przejście ustawia wprost). */
  function ustaw(widok, szer, wys) {
    const f0 = Math.cos(widok.kurs), f1 = Math.sin(widok.kurs), el = st.el * DEG;
    const c = Math.cos(el) * st.d, h = Math.sin(el) * st.d;
    kam.position.set(widok.x - f0 * c, widok.y - f1 * c, h + st.z);
    kam.lookAt(widok.x, widok.y, st.z);
    st.wysokosc = h;
    // mgła i zasięg rysowania z odległości do punktu patrzenia; bliska płaszczyzna z wysokości kamery (głębia 24 bit)
    const [m0, m1, m2, m3] = KAMERA3D.mgla;
    st.mglaOd = st.d + m0 + m1 * st.d;
    st.mglaDo = st.mglaOd + m2 + m3 * st.d;
    st.far = st.mglaDo * 1.05;
    st.near = Math.max(0.5, Math.min(h * 0.4, Math.max(st.przeswit, KAMERA3D.nadDachem) * 0.4, st.d * 0.5, 4000));
    kam.fov = st.fov;
    kam.aspect = szer / Math.max(1, wys);
    kam.near = st.near; kam.far = st.far;
    kam.updateProjectionMatrix();
    kam.updateMatrixWorld();
  }

  /** Px CSS na metr w punkcie (x, y, z) przy wysokości okna `wys` [px]. */
  function skalaW(x, y, z, wys) {
    _v.set(x, y, z).applyMatrix4(kam.matrixWorldInverse);
    const g = Math.max(st.near, -_v.z);
    return wys / (2 * g * Math.tan(st.fov * DEG / 2));
  }
  /** Odległość od kamery do punktu patrzenia dla skali `s` [px / m] i kąta `fov` [°]. */
  const odlegloscDlaSkali = (s, fov, wys) => wys / (2 * Math.tan(fov * DEG / 2) * Math.max(1e-6, s));

  /**
   * Okno kadru na gruncie (wejście budynków `ustawZoom`): prostokąt w osiach kursu (środek x, y; pół szerokości `pw`
   * w poprzek, pół długości `ph` wzdłuż) obejmujący rzut kadru na grunt do `zasieg` od punktu patrzenia i miejsce kamery.
   */
  const _r = new THREE.Raycaster(), _n = new THREE.Vector2(), _pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), _p = new THREE.Vector3();
  function oknoKadru(widok, zasieg) {
    const f0 = Math.cos(widok.kurs), f1 = Math.sin(widok.kurs), r0 = f1, r1 = -f0;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    const dodaj = (x, y) => {
      let dx = x - widok.x, dy = y - widok.y;
      const L = Math.hypot(dx, dy);
      if (L > zasieg) { dx *= zasieg / L; dy *= zasieg / L; }
      const u = dx * r0 + dy * r1, v = dx * f0 + dy * f1;
      a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v);
    };
    dodaj(kam.position.x, kam.position.y);
    _pl.constant = -st.z;
    for (const [nx, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [-1, 0], [1, 0]]) {
      _n.set(nx, ny);
      _r.setFromCamera(_n, kam);
      if (_r.ray.intersectPlane(_pl, _p)) dodaj(_p.x, _p.y);
      else { const dd = _r.ray.direction, L = Math.hypot(dd.x, dd.y) || 1; dodaj(kam.position.x + (dd.x / L) * zasieg * 2, kam.position.y + (dd.y / L) * zasieg * 2); }
    }
    const u = (a0 + a1) / 2, v = (b0 + b1) / 2;
    return { x: widok.x + r0 * u + f0 * v, y: widok.y + r1 * u + f1 * v, kurs: widok.kurs, pw: (a1 - a0) / 2, ph: (b1 - b0) / 2 };
  }

  /** Bryła cienia trybu 3D: środek (krok 250 m) i promień z odległości. */
  function brylaCienia(widok) {
    const [c0, c1, cMax] = KAMERA3D.cien;
    return { x: Math.round(widok.x / 250) * 250, y: Math.round(widok.y / 250) * 250, R: Math.min(cMax, Math.ceil((c0 + c1 * st.d) / 250) * 250) };
  }

  return { kam, st, ogranicz, ustaw, skalaW, odlegloscDlaSkali, oknoKadru, brylaCienia };
}

/**
 * Najwyższy dach przy (x, y) z list budynków (`listy` — iterowalne list rekordów zabudowy { klocek, x, y, dl, gl }),
 * wieża i cokół cytadeli `c`. Wysokość budynku: z modelu, który faktycznie stoi (`wysBudynku(b)` — szczyt geometrii
 * partii, × 1,05 na antenki i zaokrąglenie), a gdy modelu jeszcze nie ma — z katalogu `wys` (klocek → h) × 1,25 (zestaw
 * może podmienić model na wyższy). Promień budynku — pół przekątnej rzutu + 8 m, dalej granica opada o `zbocze`
 * metrów na metr (na planecie `ZBOCZE_DACHU`, domyślnie od razu).
 */
export function utworzWysokosci({ wys, cytadela, wysBudynku = null, mapaBudynku = null, zbocze = 1e6 }) {
  let rekordy = new Float64Array(0), n = 0;
  const mapy = [];      // budowle z dziedzińcem: mapa wysokości modelu i obrót (`mapaDachow.js`), reszta to koło o jednej wysokości
  function przebuduj(listyWe) {
    const listy = [...listyWe];
    let ile = 0;
    for (const l of listy) ile += l.length;
    if (rekordy.length < ile * 4) rekordy = new Float64Array(ile * 4);
    n = 0;
    for (const l of listy) for (const b of l) {
      const hm = wysBudynku ? wysBudynku(b) : null;
      const h = Number.isFinite(hm) && hm > 0 ? hm * 1.05 : (wys.get(b.klocek) ?? 40) * 1.25;
      rekordy[n * 4] = b.x; rekordy[n * 4 + 1] = b.y; rekordy[n * 4 + 2] = Math.hypot(b.dl || 20, b.gl || 20) / 2 + 8; rekordy[n * 4 + 3] = h;
      const m = mapaBudynku ? mapaBudynku(b) : null;
      mapy[n] = m ? { m, c: Math.cos(b.obrot || 0), s: Math.sin(b.obrot || 0) } : null;
      n++;
    }
  }
  function wysokoscPod(x, y) {
    let h = 0;
    const c = cytadela();
    if (c) {
      const rho = Math.hypot(x - c.x, y - c.y);
      for (const [r, hw] of WIEZA) h = Math.max(h, hw - Math.max(0, rho - r) * zbocze);
    }
    for (let i = 0; i < n; i++) {
      const hd = rekordy[i * 4 + 3];
      if (hd <= h) continue;
      const dx = x - rekordy[i * 4], dy = y - rekordy[i * 4 + 1], d2 = dx * dx + dy * dy, r = rekordy[i * 4 + 2], zasieg = r + (hd - h) / zbocze;
      if (d2 >= zasieg * zasieg) continue;
      const M = mapy[i];
      h = Math.max(h, M ? wysokoscZMapy(M.m, dx * M.c + dy * M.s, dy * M.c - dx * M.s) : hd - Math.max(0, Math.sqrt(d2) - r) * zbocze);
    }
    return h;
  }
  return { przebuduj, wysokoscPod, liczba: () => n };
}
