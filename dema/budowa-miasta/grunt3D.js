// Budowa miasta — GRUNT W KAWAŁKACH: siatka kawałka 1 km = dane dróg (`gruntMiasta` z planu ręcznego city buildera)
// + płyty i wypełnienia stref leżących w tym kawałku (`gruntStrefy`). Po poleceniu przebudowują się tylko kawałki
// brudne (drogi zmienione w nich albo strefa dodana / usunięta); nowa geometria ma ten sam układ atrybutów — bez
// nowego pipeline'u. Jeden materiał gruntu (`gruntMiasta3D.js`).
import * as THREE from 'three/webgpu';
import { scalKawalki } from '../../src/game/cityBuilder/miastoBudowy.js';
import { krokiPolozenia, polozNaTerenie, przelozNaTerenie } from '../../src/game/cityBuilder/naTerenie.js';
import { graniceSiatki } from '../../src/game/cityBuilder/graniceSiatki.js';

/**
 * `wysokosc(x, y)` — wysokość miasta na prawdziwym terenie: płaskie kawałki kładą się na niej przy każdej przebudowie. Kawałki
 * z `bezwzgledne` (mosty) mają już swoją wysokość.
 */
export function utworzGrunt({ material, wysokosc = null }) {
  const grupa = new THREE.Group();
  grupa.name = 'budowa: grunt';
  const drogi = new Map();          // 'ix,iy' → [kawałki dróg]
  const strefy = new Map();         // klucz strefy → [kawałki]
  const strefyKawalka = new Map();  // 'ix,iy' → Set(klucz)
  const siatki = new Map();         // 'warstwa|ix,iy' → Mesh
  const liczby = { przebudowy: 0, kawalki: 0, trojkaty: 0, ostatniaMs: 0 };

  const kl = (k) => `${k.ix},${k.iy}`;
  /** Kawałki położone na terenie: płaski kawałek → gotowy. Strefa zostaje ta sama, gdy obok przybywa droga, więc liczy się raz. */
  let polozone = new WeakMap();
  /**
   * TARASY DOMÓW (`tarasyOsiedla.js`): siatki strefy leżą na gruncie sprzed ich ścięcia, a w miejscu tarasu mają dziurę; podłogi i mury tarasów to
   * osobne kawałki z gotową wysokością pod kluczem `tarasy|<strefa>`. `jakie` pamięta, z którymi tarasami kawałek położono.
   */
  const teren = wysokosc?.bezTarasow || wysokosc, tarasyStref = new Map(), czyje = new WeakMap(), jakie = new WeakMap();
  function poloz(k, T) { const g = k.bezwzgledne ? k : polozNaTerenie(k, teren, T?.kratka || null); polozone.set(k, g); jakie.set(k, T); return g; }
  const naTeren = (k) => { const T = tarasyStref.get(czyje.get(k)) || null, g = polozone.get(k); return g && (k.bezwzgledne || jakie.get(k) === T) ? g : poloz(k, T); };
  /** Płaskie kawałki strefy, które leżą teraz w mieście. */
  const kawalkiStrefy = (klucz) => strefy.get(klucz) || [];
  /** Tarasy strefy: wynik `krokiTarasow` albo null. Zwraca klucze kawałków do przebudowania. */
  function ustawTarasy(klucz, T) {
    if ((tarasyStref.get(klucz) || null) === T) return [];
    if (T) tarasyStref.set(klucz, T); else tarasyStref.delete(klucz);
    const brudne = new Set(ustawStrefe('tarasy|' + klucz, T?.kawalki.length ? T.kawalki : null));
    for (const k of kawalkiStrefy(klucz)) brudne.add(kl(k));
    return [...brudne];
  }
  /** Kawałek strefy położony na zapas z tarasami `T`, krok po kroku, zanim `ustawTarasy` wpisze je do miasta. Leży dalej po staremu, więc nic nie mruga. */
  const naZapas = new WeakMap();
  function* polozNaZapas(k, T) { const g = yield* krokiPolozenia(k, teren, T?.kratka || null); naZapas.set(k, { T, g }); }
  function wezZapas(k) { const q = naZapas.get(k); if (!q) return; naZapas.delete(k); if (q.T === (tarasyStref.get(czyje.get(k)) || null)) { polozone.set(k, q.g); jakie.set(k, q.T); } }
  /**
   * Wysokość gruntu zmieniła się w ramce { x0, y0, x1, y1 }: kawałki, które na nią zachodzą, przestawiają w niej wierzchołki.
   * Zwraca klucze kawałków do przebudowy.
   */
  function zmienionaWysokosc(r) {
    const brudne = new Set();
    if (!wysokosc || !r) return brudne;
    rewTerenu++;
    const sprawdz = (k) => {
      if (k.bezwzgledne) return;
      let ra = ramki.get(k);
      if (!ra) {
        ra = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 0; i < k.pozycje.length; i += 3) { const x = k.pozycje[i] + k.ox, y = k.pozycje[i + 1] + k.oy; if (x < ra[0]) ra[0] = x; if (y < ra[1]) ra[1] = y; if (x > ra[2]) ra[2] = x; if (y > ra[3]) ra[3] = y; }
        ramki.set(k, ra);
      }
      if (ra[2] < r.x0 || ra[0] > r.x1 || ra[3] < r.y0 || ra[1] > r.y1) return;
      const g = polozone.get(k);
      if (g) przelozNaTerenie(g, teren, r);
      brudne.add(kl(k));
    };
    for (const l of drogi.values()) l.forEach(sprawdz);
    for (const l of strefy.values()) l.forEach(sprawdz);
    const miasta = [...brudne];
    wstepne.forEach(sprawdz);
    return new Set(miasta);
  }
  const ramki = new WeakMap();
  /** Rośnie przy każdej zmianie wysokości. */
  let rewTerenu = 0;
  /** Kawałki położone na terenie, zanim weszły do miasta (`przygotuj`): zmiana wysokości musi objąć także je. */
  const wstepne = new Set();
  /** Kładzie kawałek na terenie zawczasu, krok po kroku (generator), w innych klatkach niż `ustawStrefe` i `przebuduj`. */
  function* przygotuj(k, T = null) {
    if (!wysokosc || (polozone.has(k) && jakie.get(k) === T)) return;
    const rew = rewTerenu, g = k.bezwzgledne ? k : yield* krokiPolozenia(k, teren, T?.kratka || null);
    if (rew !== rewTerenu) poloz(k, T); else { polozone.set(k, g); jakie.set(k, T); }      // grunt ruszył się w trakcie kroków: jeszcze raz
    wstepne.add(k);
  }

  /** Dane dróg dla kawałków `klucze` (pozostałe kawałki z wyniku `gruntMiasta` — pomijane: w oknie bywają niepełne). */
  function ustawDrogi(kawalki, klucze) {
    const zb = new Set(klucze);
    for (const k of klucze) drogi.set(k, []);
    for (const k of kawalki) { const key = kl(k); if (zb.has(key)) drogi.get(key).push(k); }
  }

  /** Kawałki strefy (null — usunięcie). Zwraca klucze kawałków, które trzeba przebudować. */
  function ustawStrefe(klucz, kawalki) {
    const brudne = new Set();
    const stare = strefy.get(klucz);
    // zdjęty kawałek może wrócić po cofnięciu, a zmiany wysokości już go nie obejmą, więc jego położenie przepada
    if (stare) for (const k of stare) { const key = kl(k); brudne.add(key); strefyKawalka.get(key)?.delete(klucz); if (!kawalki?.includes(k)) polozone.delete(k); }
    if (kawalki && kawalki.length) {
      strefy.set(klucz, kawalki);
      for (const k of kawalki) {
        czyje.set(k, klucz);
        const key = kl(k);
        brudne.add(key);
        wstepne.delete(k);
        if (!strefyKawalka.has(key)) strefyKawalka.set(key, new Set());
        strefyKawalka.get(key).add(klucz);
      }
    } else strefy.delete(klucz);
    return [...brudne];
  }

  /**
   * Światła nocne kawałków strefy `klucz`: false gasi je w gotowej siatce, bez jej przebudowy (`noc.w` mniejsze o 10 000 czyta materiał gruntu).
   * Kawałki niosą ten stan dalej, więc późniejsza przebudowa go nie gubi.
   */
  function swiatlaStrefy(klucz, swieci) {
    const moje = strefy.get(klucz);
    if (!moje) return;
    const ustaw = (T, od = 0, ile = T.length) => { for (let i = od + 3; i < od + ile; i += 4) if (swieci ? T[i] < -5000 : T[i] > -5000) T[i] += swieci ? 10000 : -10000; };
    for (const k of moje) { ustaw(k.noc); const g = polozone.get(k); if (g && g.noc !== k.noc) ustaw(g.noc); }
    for (const key of new Set(moje.map(kl))) {
      const m = siatki.get(`grunt|${key}`), a = m?.geometry.getAttribute('noc');
      if (!a) continue;
      // położenie w scalonej siatce: kawałki idą w tej samej kolejności co w `przebuduj`
      const lista = [...(drogi.get(key) || [])], swoje = []; let od = 0;
      for (const s of strefyKawalka.get(key) || []) for (const k of strefy.get(s) || []) if (kl(k) === key) { lista.push(k); if (s === klucz) swoje.push(k); }
      const zakresy = [];
      for (const k of lista) { const g = wysokosc ? naTeren(k) : k; if (g.warstwa !== 'grunt') continue; if (swoje.includes(k)) zakresy.push([od, g.noc.length]); od += g.noc.length; }
      if (od !== a.array.length) continue;               // siatka czeka na przebudowę i weźmie stan z kawałków
      for (const [p, n] of zakresy) { ustaw(a.array, p, n); a.addUpdateRange(p, n); }
      a.needsUpdate = true;
    }
  }

  function geometria(k) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(k.pozycje, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(k.normalne, 3));
    g.setAttribute('pow', new THREE.BufferAttribute(k.pow, 4));
    g.setAttribute('noc', new THREE.BufferAttribute(k.noc, 4));
    g.setIndex(new THREE.BufferAttribute(k.indeksy, 1));
    const q = graniceSiatki(k.pozycje);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...q.mn), new THREE.Vector3(...q.mx));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...q.srodek), q.promien);
    return g;
  }

  /** Przebudowa siatek kawałków `klucze` (obie warstwy). */
  function przebuduj(klucze) {
    const t0 = performance.now();
    for (const key of new Set(klucze)) {
      const lista = [...(drogi.get(key) || [])];
      for (const s of strefyKawalka.get(key) || []) for (const k of strefy.get(s) || []) if (kl(k) === key) { wezZapas(k); lista.push(k); }
      const scalone = scalKawalki(wysokosc ? lista.map(naTeren) : lista);
      const warstwy = new Set(['grunt', 'estakady']);
      for (const k of scalone) {
        warstwy.delete(k.warstwa);
        const sk = `${k.warstwa}|${key}`;
        let m = siatki.get(sk);
        const g = geometria(k);
        if (m) { m.geometry.dispose(); m.geometry = g; m.visible = true; }
        else {
          m = new THREE.Mesh(g, material);
          m.name = `grunt ${sk}`;
          m.position.set(k.ox, k.oy, 0);
          m.receiveShadow = true;
          m.castShadow = k.warstwa === 'estakady';
          m.matrixAutoUpdate = false;
          m.updateMatrix();
          m.updateMatrixWorld(true);
          grupa.add(m);
          siatki.set(sk, m);
        }
      }
      for (const w of warstwy) { const m = siatki.get(`${w}|${key}`); if (m) m.visible = false; }
      liczby.kawalki++;
    }
    liczby.przebudowy++;
    liczby.ostatniaMs = +(performance.now() - t0).toFixed(1);
    let tr = 0;
    for (const m of siatki.values()) if (m.visible && m.geometry.index) tr += m.geometry.index.count / 3;
    liczby.trojkaty = tr;
  }

  return {
    /** Zapomina kawałki przygotowane, które nie weszły do miasta. */
    porzucPrzygotowane() { for (const k of wstepne) polozone.delete(k); wstepne.clear(); },
    grupa, ustawDrogi, ustawStrefe, swiatlaStrefy, przygotuj, ustawTarasy, kawalkiStrefy, polozNaZapas, tarasyStrefy: (klucz) => tarasyStref.get(klucz) || null, przebuduj, zmienionaWysokosc, siatki,
    get rewizja() { return liczby.przebudowy; },
    stats: () => ({ ...liczby, siatki: siatki.size, strefy: strefy.size })
  };
}
