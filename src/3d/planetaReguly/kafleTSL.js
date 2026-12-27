// Pamięć kafli gruntu na karcie: kernel liczy reguły planety do dwóch atlasów, a materiał kuli odczytuje z nich barwę, wodę, pochylenie i światła nocy.
// Wybór kafli i zasada działania: `kafle.js`.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { BRAK, ILE, KAFEL, NAJWYZSZY, OSTROSC, PAS, PELNY, RAMKA, ROZMIARY, mnoznikRzedu, teksel0, utworzKafle } from './kafle.js';

const { Break, Fn, If, ceil, Loop, abs, atan, clamp, cross, dot, float, floor, instanceIndex, int, length, log2, max, min, mix, normalize, screenUV, sign, smoothstep, sqrt, step, storage, tan, texture, textureStore, uint, uniform, uvec2, vec2, vec3, vec4 } = TSL;
const GRUPA = 64, NA_RAZ = 128, KAT_SLONCA = Math.cos(0.4 * Math.PI / 180), WEJSCIE = 260;
const POCHYL = 0.62, JASNOC = 2.5;                         // zakresy zapisu: największe pochylenie i najmocniejsze światło nocy
const PUNKTY = [[-0.125, -0.375], [0.375, -0.125], [0.125, 0.375], [-0.375, 0.125]];

// Opcjonalny skrót do kafla żądanego poziomu w tym samym buforze co drzewo.
// 3 bity ściany, 1 znacznik i po L bitów obu współrzędnych (L ≤ 13). Zero oznacza puste miejsce.
const MIEJSC = 4096, MNOZNIK = 0x9e3779b1;
function wypelnijIndeks(cpu, tab) {
  const { wezly, zajety, poziom, sciana, kx, ky, uzyty, rodzic } = cpu;
  tab.set(wezly); tab.fill(0, 4 * ILE);
  for (let nr = 0; nr < cpu.stan.pojemnosc; nr++) {
    if (!zajety[nr]) continue;
    const L = poziom[nr], klucz = (sciana[nr] << 27) | (((1 << L) | kx[nr]) << L) | ky[nr];
    const i = 4 * (ILE + (Math.imul(klucz, MNOZNIK) >>> 20));
    if (tab[i]) {
      const inny = tab[i + 1];
      if (uzyty[inny] > uzyty[nr] || (uzyty[inny] === uzyty[nr] && poziom[inny] >= L)) continue;
    }
    tab[i] = klucz; tab[i + 1] = nr; tab[i + 2] = L ? rodzic[nr] : nr; tab[i + 3] = wezly[4 * nr + 2];
  }
}

/** Miejsce na ścianie sześcianu z kierunku: { sciana, st }. Odwrotność `kierunekKafla`. */
function naScianie(dir) {
  const a = abs(dir).toVar(), sciana = uint(0).toVar(), q = vec2(0).toVar();
  If(a.x.greaterThanEqual(a.y).and(a.x.greaterThanEqual(a.z)), () => { sciana.assign(dir.x.lessThan(0).select(uint(1), uint(0))); q.assign(dir.yz.div(a.x)); })
    .ElseIf(a.y.greaterThanEqual(a.z), () => { sciana.assign(dir.y.lessThan(0).select(uint(3), uint(2))); q.assign(dir.xz.div(a.y)); })
    .Else(() => { sciana.assign(dir.z.lessThan(0).select(uint(5), uint(4))); q.assign(dir.xy.div(a.z)); });
  return { sciana, st: clamp(vec2(atan(q.x), atan(q.y)).mul(2 / Math.PI).add(0.5), 0, 0.9999999).toVar() };
}
function kierunekKafla(sciana, st) {
  const q = tan(st.mul(2).sub(1).mul(Math.PI / 4)).toVar(), z = float(1).sub(float(sciana.bitAnd(uint(1))).mul(2)), os = sciana.shiftRight(uint(1)).toVar(), v = vec3(q.x, q.y, z).toVar();
  If(os.equal(uint(0)), () => { v.assign(vec3(z, q.x, q.y)); }).ElseIf(os.equal(uint(1)), () => { v.assign(vec3(q.x, z, q.y)); });
  return normalize(v).toVar();
}

/** `zestaw` — reguły planety na karcie ({ grunt, noc, dane }), `R` [m]. */
export function kafleKuli(nazwa, zestaw, R) {
  // Atlas rośnie i maleje z odległością (`dopasuj` w `kafle.js`), więc rząd i bok są zmiennymi shadera.
  const wRzedzie = uniform(ROZMIARY[0], 'uint'), bok = uniform(ROZMIARY[0] * PELNY);
  const atlas = ['barwa i woda', 'pochylenie i noc'].map(n => { const t = new THREE.StorageTexture(bok.value, bok.value); t.name = `${nazwa} — kafle: ${n}`; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; });
  const maxPoziom = zestaw.maxPoziom ?? NAJWYZSZY;
  const cpu = utworzKafle(ILE, maxPoziom); cpu.stan.rozmiar = 0; cpu.stan.pojemnosc = ROZMIARY[0] ** 2;
  const indeks = !!zestaw.dane.indeksKafli, tab = indeks ? new Uint32Array(4 * (ILE + MIEJSC)) : cpu.wezly;
  if (indeks) cpu.indeks = tab;
  const dane = new THREE.StorageBufferAttribute(tab, 4), lista = new THREE.StorageBufferAttribute(cpu.lista, 4);
  dane.name = nazwa + ' — drzewo kafli'; lista.name = nazwa + ' — kafle do wypieku';
  const wezly = storage(dane, 'uvec4', dane.count).toReadOnly(), prosby = storage(lista, 'uvec4', NA_RAZ).toReadOnly(), teraz = uniform(0, 'uint'), zapas = uniform(0), T0 = teksel0(R);

  // Współrzędne w obu atlasach. Dzielenie całkowite przez zmienną szerokość
  // zastępuje jeden mnożnik obliczany przy zmianie rozmiaru.
  const mnoznik = uniform(mnoznikRzedu(wRzedzie.value), 'uint');
  function miejsce(nr) {
    const y = nr.mul(mnoznik).shiftRight(uint(16)).toVar();
    return uvec2(nr.sub(y.mul(wRzedzie)), y).mul(uint(PELNY));
  }

  // ── Wypiek ──
  const kernel = Fn(() => {
    const p = prosby.element(instanceIndex.div(uint(PELNY * PELNY))).toVar(), reszta = instanceIndex.mod(uint(PELNY * PELNY)).toVar(), x = reszta.mod(uint(PELNY)).toVar(), y = reszta.div(uint(PELNY)).toVar();
    const sciana = p.x.bitAnd(uint(255)).toVar(), poziom = p.x.shiftRight(uint(8)).toVar(), dzieli = float(uint(1).shiftLeft(poziom)).toVar(), teksel = float(T0).div(dzieli).toVar();
    // Grube kafle (z daleka) liczą się w czterech punktach teksela, inaczej brzegi mórz i miasta rwą się na schodki.
    const ile = teksel.greaterThan(4000).select(int(4), int(1)).toVar(), barwa = vec3(0).toVar(), woda = float(0).toVar(), cien = float(0).toVar(), g = vec2(0).toVar(), noc = vec3(0).toVar(), waga = float(1).div(float(ile)).toVar();
    Loop({ start: int(0), end: ile, type: 'int', condition: '<' }, ({ i }) => {
      const o = vec2(0).toVar(), nr = float(i).toVar();
      PUNKTY.forEach((q, k) => { If(ile.greaterThan(int(1)).and(nr.greaterThan(k - 0.5)), () => { o.assign(vec2(...q)); }); });
      const st = vec2(p.yz).add(vec2(float(x), float(y)).add(0.5 - RAMKA).add(o).div(KAFEL)).div(dzieli), w = zestaw.grunt(kierunekKafla(sciana, st), teksel.mul(0.8).toVar());
      barwa.addAssign(w.barwa.mul(waga)); woda.addAssign(w.woda.mul(waga)); if (w.cien) cien.addAssign(w.cien.mul(waga)); g.addAssign(w.nachylenie.mul(waga));
      if (zestaw.noc) noc.addAssign(zestaw.noc(w).mul(waga));
    });
    // Ośmiobitowy zapis z pierwiastkiem: ciemne barwy, łagodne stoki i słabe światła dostają drobniejszy krok.
    const jas = max(noc.x, max(noc.y, noc.z)).toVar(), cieplo = zestaw.chlodneLampy
      ? noc.z.sub(noc.x).div(max(jas, 1e-5)).mul(0.5).add(0.5)
      : clamp(noc.z.div(max(jas, 1e-5)), 0, 1);
    const gdzie = miejsce(p.w).add(uvec2(x, y)).toVar();
    const s = clamp(g.div(POCHYL), -1, 1).toVar();
    // Jeden kanał na wodę i cień gór: na wodzie cienia nie ma. Środek (128) to suchy grunt w słońcu, w górę woda, w dół cień.
    textureStore(atlas[0], gdzie, vec4(sqrt(clamp(barwa, 0, 1)), woda.mul(127).sub(cien.mul(128)).add(128).div(255)));
    textureStore(atlas[1], gdzie, vec4(sign(s).mul(sqrt(abs(s))).mul(0.5).add(0.5), sqrt(clamp(jas.div(JASNOC), 0, 1)), cieplo));
  })().compute(NA_RAZ * PELNY * PELNY, [GRUPA]).setName('kafleGruntu_' + nazwa);
  const ileGrup = [0, 1, 1]; kernel.count = ileGrup;

  // ── Odczyt ──
  const zMiejsca = (nr, w) => miejsce(nr).toVec2().add(RAMKA).add(w.mul(KAFEL)).div(bok);
  // Barwa świateł z jednej liczby: od żaru huty przez sód do bieli śródmieścia. Zestaw z własną paletą lamp podaje `zielenNocy`.
  function nocKafla(b) {
    const c = b.w, jas = b.z.mul(b.z).mul(JASNOC);
    if (zestaw.chlodneLampy) {
      // c = 1/2 + (B − R) / (2 · jasność). Biały środek skali, jeden z kanałów zawsze pełny.
      const d = c.mul(2).sub(1).toVar();
      return vec3(min(d.oneMinus(), 1), abs(d).mul(-0.49).add(1), min(d.add(1), 1)).mul(jas);
    }
    return vec3(1, zestaw.zielenNocy ? zestaw.zielenNocy(c) : mix(0.12, 1, sqrt(c)).min(1), c).mul(jas);
  }
  // Łuna odległych skupisk lamp na spodzie pokrywy i w gazie. Pierwsze sześć miejsc to zawsze całe
  // ściany kuli (na Wenus ok. 60 km na teksel), więc marsz chmur nie potrzebuje drzewa ani współrzędnych ekranu.
  function luna(dir) {
    const { sciana, st } = naScianie(dir), b = texture(atlas[1], zMiejsca(sciana, st), float(0)).toVar();
    return nocKafla(b);
  }
  /** Jeden punkt: cztery liczby z obu atlasów, zmieszane między poziomami. */
  function punkt(dir, poziomow, A, B, waga, widacLampy = null) {
    const { sciana, st } = naScianie(dir), nr = sciana.toVar(), od = sciana.toVar(), L = uint(0).toVar(), cel = clamp(ceil(poziomow), 0, maxPoziom).toUint().toVar(), kom = st.mul(2).toVar();
    function zejdz() {
      Loop({ start: uint(0), end: uint(maxPoziom), type: 'uint', condition: '<' }, () => {
        If(L.greaterThanEqual(cel), () => { Break(); });
        const c = uvec2(kom).bitAnd(uvec2(1)).toVar(), w = wezly.element(nr).toVar(), slowo = c.y.equal(uint(0)).select(w.x, w.y), d = c.x.equal(uint(0)).select(slowo.bitAnd(uint(0xffff)), slowo.shiftRight(uint(16))).toVar();
        If(d.equal(uint(BRAK)), () => { Break(); });
        od.assign(nr); nr.assign(d); L.addAssign(uint(1)); kom.mulAssign(2);
      });
    }
    let czas;
    if (indeks) {
      // naScianie ogranicza st do [0, 0.9999999], więc nawet na krawędzi xy < 2^cel.
      const dzieli = uint(1).shiftLeft(cel).toVar(), xy = uvec2(st.mul(float(dzieli))).toVar();
      const klucz = sciana.shiftLeft(uint(27)).bitOr(dzieli.bitOr(xy.x).shiftLeft(cel)).bitOr(xy.y).toVar();
      const wpis = wezly.element(klucz.mul(uint(MNOZNIK)).shiftRight(uint(20)).add(uint(ILE))).toVar();
      czas = uint(0).toVar();
      If(wpis.x.equal(klucz), () => {
        nr.assign(wpis.y); od.assign(wpis.z); L.assign(cel); kom.mulAssign(float(dzieli)); czas.assign(wpis.w);
      }).Else(() => {
        zejdz(); czas.assign(wezly.element(nr).z);
      });
    } else zejdz();
    // `kom` to miejsce w siatce poziomu L + 1, więc połowa daje miejsce w kaflu, ćwierć w jego rodzicu.
    const tu = kom.mul(0.5).fract().toVar(), wyzej = kom.mul(0.25).fract(), wiek = float(teraz.sub(czas ?? wezly.element(nr).z)).div(WEJSCIE);
    const m = min(clamp(wiek, 0, 1), L.equal(cel).select(smoothstep(0, PAS, poziomow.sub(float(cel)).add(1)), float(1))).toVar(), a = zMiejsca(nr, tu).toVar();
    const x = texture(atlas[0], a, float(0)).toVar();
    // Teren ma własne normalne, więc drugiego atlasu potrzebuje tylko po zmroku.
    // Glob czyta oba atlasy zawsze. Obie drogi mieszają rodzica przed dekodowaniem.
    const y = widacLampy ? vec4(0).toVar() : texture(atlas[1], a, float(0)).toVar();
    if (widacLampy) If(widacLampy, () => { y.assign(texture(atlas[1], a, float(0))); });
    If(m.lessThan(0.999).and(L.greaterThan(uint(0))), () => {
      const b = zMiejsca(od, wyzej).toVar();
      x.assign(mix(texture(atlas[0], b, float(0)), x, m));
      const zmieszaj = () => { y.assign(mix(texture(atlas[1], b, float(0)), y, m)); };
      if (widacLampy) If(widacLampy, zmieszaj); else zmieszaj();
    });
    A.addAssign(vec4(x.rgb.mul(x.rgb), x.a).mul(waga)); B.addAssign(vec4(y.xy.mul(2).sub(1), y.zw).mul(waga));
  }
  /** Zamiast reguł w pikselu. `dx`, `dy` — przesunięcie punktu kuli o piksel w prawo i w dół, `piksel` [m] jak w \`globZRegul.js\`. Zwraca { barwa, woda, nachylenie, noc }, a dla terenu, który sam nakłada cień, także `surowa` (barwa bez cienia) i `cien`. */
  function czytaj(dir, dx, dy, piksel, widac = null) {
    const e = screenUV.x.mul(2).sub(1).div(1.04), poziomow = log2(float(T0).div(piksel.mul(OSTROSC))).sub(zapas.mul(e.mul(e))).toVar(), A = vec4(0).toVar(), B = vec4(0).toVar();
    // Przy widnokręgu piksel jest wydłużony: kilka odczytów wzdłuż niego zamiast rozmycia w obie strony.
    const dl = length(dx).toVar(), dp = length(dy).toVar(), wzdluz = dl.greaterThan(dp).select(dx, dy).toVar(), ile = clamp(ceil(max(dl, dp).mul(R).div(piksel.mul(1.7))), 1, 4).toInt().toVar(), waga = float(1).div(float(ile)).toVar();
    if (widac) If(widac.lessThan(0.012), () => { ile.assign(int(0)); });
    Loop({ start: int(0), end: ile, type: 'int', condition: '<' }, ({ i }) => { punkt(normalize(dir.add(wzdluz.mul(float(i).add(0.5).mul(waga).sub(0.5)))).toVar(), poziomow, A, B, waga); });
    const wc = A.a.mul(255).sub(128).toVar(), cien = max(0, wc.div(-128)).mul(zestaw.dane.ileCienia ?? 1);
    const s = B.xy;
    return { barwa: A.rgb.mul(cien.oneMinus()), surowa: A.rgb, cien, woda: clamp(wc.div(127), 0, 1), nachylenie: s.mul(abs(s)).mul(POCHYL), noc: nocKafla(B) };
  }

  /** Teren z własnym oświetleniem. Jedna próbka na wierzchołek, w skali oczka siatki.
   * Tu nie ma pochodnych ani screenUV. Cień gór i normalną wyznacza sam teren. */
  function czytajWierzcholek(dir, odstep, widacLampy = null) {
    const poziomow = log2(float(T0).div(max(odstep, 1))).toVar(), A = vec4(0).toVar(), B = vec4(0).toVar();
    punkt(dir, poziomow, A, B, float(1), widacLampy);
    return { barwa: A.rgb, noc: nocKafla(B) };
  }

  // ── Klatka ──
  const kam = { x: 0, y: 0, z: 3, fx: 0, fy: 0, fz: -1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, tx: 1, ty: 1, px: 1e-3, teraz: 1, najwyzej: 48 }, slonce = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), rozmiar = new THREE.Vector2();
  const stan = { dane: false, czynne: true, ekran: false, kafli: 0, wypiekow: 0, mb: Math.round(bok.value * bok.value * 8 / 1e6) };
  function krok(renderer, teraz_ms) {
    if (!stan.dane || !stan.czynne) return 0;
    // Cienie gór leżą w kaflach razem z barwą, więc po zmianie kierunku Słońca liczą się od nowa.
    const s = zestaw.dane.slonce?.value;
    if (s && s.dot(slonce) < KAT_SLONCA) { slonce.copy(s); cpu.wyczysc(); }
    kam.teraz = Math.max(1, teraz_ms) >>> 0;
    if (cpu.dopasuj(kam, stan.ekran)) {
      wRzedzie.value = ROZMIARY[cpu.stan.rozmiar]; mnoznik.value = mnoznikRzedu(wRzedzie.value);
      bok.value = wRzedzie.value * PELNY; stan.mb = Math.round(bok.value * bok.value * 8 / 1e6);
      // Sam nowy rozmiar zwalnia teksturę karty. Bez `needsUpdate` grupy wiązań trzymałyby zwolnioną.
      for (const t of atlas) { t.setSize(bok.value, bok.value); t.needsUpdate = true; }
    }
    // Zanim kadr się ułoży, idzie pełna porcja (ok. 1 ms karty). Potem mniej, bo w locie dochodzi po kilka kafli na klatkę.
    kam.najwyzej = cpu.stan.gotowe ? 40 : NA_RAZ;
    const n = cpu.krok(kam);
    teraz.value = kam.teraz; zapas.value = cpu.stan.zapas; stan.kafli = cpu.stan.zajetych;
    if (!n) return 0;
    if (indeks) wypelnijIndeks(cpu, tab);
    dane.needsUpdate = lista.needsUpdate = true; stan.wypiekow += n;
    ileGrup[0] = Math.ceil(n * PELNY * PELNY / GRUPA); renderer.compute(kernel);
    return n;
  }
  return { atlas, czytaj, czytajWierzcholek, luna, krok, kernel, stan, cpu, kam,
    /** Kamera w osiach planety: `oko` [m] od jej środka, `obrot` — obrót kamery względem planety, `rzut` — macierz rzutu, `wysokoscPx` bufora.
     * `ekran` — tę samą kulę pokazuje ekran na całym oknie (mapa układu) własną kamerą. Dopóki trwa (`stan.ekran`), kamera gry czeka, a pamięć nie maleje: po zamknięciu grunt pod okrętem jest od razu. */
    widok(oko, obrot, rzut, wysokoscPx, ekran = false) {
      if (stan.ekran !== ekran) return;
      kam.x = oko.x / R; kam.y = oko.y / R; kam.z = oko.z / R; q.copy(obrot);
      v.set(0, 0, -1).applyQuaternion(q); kam.fx = v.x; kam.fy = v.y; kam.fz = v.z; v.set(1, 0, 0).applyQuaternion(q); kam.rx = v.x; kam.ry = v.y; kam.rz = v.z; v.set(0, 1, 0).applyQuaternion(q); kam.ux = v.x; kam.uy = v.y; kam.uz = v.z;
      // Zapas na obrót kamery: kafle tuż za brzegiem kadru są gotowe, zanim wejdą.
      kam.tx = (1.04 + Math.abs(rzut.elements[8])) / rzut.elements[0]; kam.ty = (1.04 + Math.abs(rzut.elements[9])) / rzut.elements[5]; kam.px = 2 / rzut.elements[5] / Math.max(1, wysokoscPx);
    },
    warm(renderer) { ileGrup[0] = 0; renderer.compute(kernel); },
    dispose() { atlas.forEach(t => t.dispose()); } };
}
