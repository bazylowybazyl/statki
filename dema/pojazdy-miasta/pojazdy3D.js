// dema/pojazdy-miasta/pojazdy3D.js
//
// POJAZDY MIASTA — tysiące jeżdżących i latających egzemplarzy partiami: jedna siatka na model i poziom szczegółu, jeden
// wspólny materiał, dane egzemplarzy w jednym buforze storage wysyłanym raz na klatkę. Wołający wpisuje położenia do
// rekordów (`rek`, układ pól `R` z dane.js), moduł dobiera poziom, odrzuca egzemplarze poza kadrem i układa partie.
//
//   const modele = await wczytajModele();
//   const poj = utworzPojazdy({ modele, pojemnosc: 5000 });  scena.add(poj.grupa);
//   const s = poj.dodaj('rodzinny', { x, y, z, kurs, lakier });  poj.rek[s * REKORD + R.x] += v * dt;
//   poj.aktualizuj({ kamera, wysokosc: pikseleKadru, czas });    // raz na klatkę, przed rysunkiem
//   poj.usun(s);
//
// Położenia są w metrach miasta w układzie GRUPY, więc grupa może wisieć pod dowolnym rodzicem (planeta pod okiem kamery):
// żaden wzór nie bierze położenia świata. Moduł nie czyta window ani DOM.
import * as THREE from 'three/webgpu';
import { DACHY, KROK_MODELU, LAKIERY, MAKS_CZESCI, MAKS_RUCHOW, R, REKORD, SW } from './dane.js';
import { utworzMaterialPojazdow } from './material.js';
import { utworzPodloze } from './podloze.js';
import { utworzCienRobotow } from './cienRobotow.js';

/** Od ilu pikseli długości na ekranie: poziom 0, poziom 1, poziom 2; niżej egzemplarz się nie rysuje. */
export const PROGI = Object.freeze([150, 30, 1.6]);
const HISTEREZA = 0.86;
/** Na nogach (robot chodzący, mech): wielkość na ekranie liczy się ze wzrostu, na stoku stoi prosto, a cienia i świateł nie bierze po autach. */
const naNogach = (m) => m.rodzaj === 'chodzacy' || m.rodzaj === 'mech';

// adres modułu przez zmienną: wzorzec `new URL('…', import.meta.url)` Vite przepisuje i gubi ukośnik katalogu
const TEN = import.meta.url;

/** Wczytuje zestaw (`pojazdy.json` + `pojazdy.bin`) i oddaje tablice gotowe dla `utworzPojazdy`. */
export async function wczytajModele(adres = new URL('modele/', TEN), nazwa = 'pojazdy') {
  const [j, b] = await Promise.all([fetch(new URL(nazwa + '.json', adres)).then((r) => r.json()), fetch(new URL(nazwa + '.bin', adres)).then((r) => r.arrayBuffer())]);
  return rozlozModele(j, b);
}

/** Kilka zestawów w jeden: numery modeli idą po kolei, więc pierwszy zestaw zachowuje swoje. */
export function polaczZestawy(...zestawy) {
  const modele = zestawy.flatMap((z) => z.modele ?? z).map((m, numer) => ({ ...m, numer })); return { ...zestawy[0], modele, nr: Object.fromEntries(modele.map((m) => [m.nazwa, m.numer])) };
}

/** Manifest i bajty → modele z tablicami poziomów (kopie, żeby plik nie został w pamięci). */
export function rozlozModele(manifest, bajty) {
  const modele = manifest.modele.map((m, numer) => ({
    ...m, numer, czesci: m.czesci ?? m.kosci.map((nazwa) => ({ nazwa, ruch: 6, os: [0, 0, 0] })), klatki: m.klatki && new Float32Array(bajty.slice(m.klatki.od, m.klatki.od + m.klatki.ile * 4)), poziomy: m.poziomy.map((p) => ({
      ...p, tab: {
        poz: new Float32Array(bajty.slice(p.poz, p.poz + p.wierzcholki * 12)), norm: p.norm16 ? new Int16Array(bajty.slice(p.norm, p.norm + p.wierzcholki * 8)) : Int16Array.from(new Int8Array(bajty, p.norm, p.wierzcholki * 4), (v, i) => ((i & 3) === 3 ? Math.max(0, v) * 256 : Math.round((v * 32767) / 127))), dane: new Uint8Array(bajty.slice(p.dane, p.dane + p.wierzcholki * 4)),
        idx: p.idx32 ? new Uint32Array(bajty.slice(p.idx, p.idx + p.indeksy * 4)) : new Uint16Array(bajty.slice(p.idx, p.idx + p.indeksy * 2))
      }
    }))
  }));
  return { umowa: manifest.umowa, materialy: manifest.materialy, swiatla: manifest.swiatla, modele, nr: Object.fromEntries(modele.map((m) => [m.nazwa, m.numer])) };
}

/**
 * Tabela modeli: dla każdej części oś i rodzaj ruchu, potem (1 / promień koła albo kierunek wirnika, udział pochylenia gondoli, 1 / promień; kość: numer
 * w klatce, zabrudzenie ciężkiej maszyny (1 magazyn, 2 budowa, 3 huta), skala maszyny i ile wektorów ma klatka); za częściami ruchy robota
 * (pierwszy wektor klatki 0, ile klatek, 1 / długość, 0 — z czasu, 1 — z drogi, 2 — z fazy podanej przez stronę), a w ostatnim wpisie lampy
 * robocze ciężkiej maszyny (x, y, z od ziemi pod nią, moc).
 */
export function tabelaCzesci(modele) {
  const t = new Float32Array(modele.length * KROK_MODELU * 4); let od = 0;
  modele.forEach((m, i) => {
    if (m.czesci.length > MAKS_CZESCI || (m.ruchy?.length ?? 0) > MAKS_RUCHOW) throw new Error(`Za dużo części albo ruchów modelu ${m.nazwa}: ${m.czesci.length}`);
    const kosci = m.czesci.filter((c) => c.ruch === 6).length; let nr = 0;
    // kość nie ma osi: pierwsza liczba niesie mnożnik brudu części ciężkiej maszyny
    m.czesci.forEach((c, k) => t.set([...(c.ruch === 6 ? [m.brudne?.[c.nazwa] ?? m.brudne?.[c.nazwa.replace(/[LP]$/, '')] ?? 1, 0, 0] : c.os), c.ruch, c.ruch === 6 ? 2 * nr++ : c.ruch === 1 || c.ruch === 2 ? 1 / c.r : c.kier || 1, c.wychyl ?? (c.ruch === 6 ? m.zuzycie ?? 0 : 0), c.r ? 1 / c.r : naNogach(m) ? m.skala ?? 1 : 0, 2 * kosci], (i * KROK_MODELU + k * 2) * 4));
    if (m.lampa) { if ((m.ruchy?.length ?? 0) >= MAKS_RUCHOW) throw new Error(`Lampy ${m.nazwa} zajmują ostatni wpis ruchów`); t.set(m.lampa, (i * KROK_MODELU + MAKS_CZESCI * 2 + MAKS_RUCHOW - 1) * 4); }
    (m.ruchy || []).forEach(([, klatek, dlugosc, zDrogi], k) => { t.set([od, klatek, 1 / dlugosc, zDrogi], (i * KROK_MODELU + MAKS_CZESCI * 2 + k) * 4); od += klatek * kosci * 2; });
  });
  return t;
}
/** Klatki wszystkich robotów po kolei: na kość (miejsce, skala) i kwaternion. */
export function tabelaKlatek(modele) {
  const l = modele.filter((m) => m.klatki), t = new Float32Array(Math.max(8, l.reduce((s, m) => s + m.klatki.length, 0))); let o = 0; for (const m of l) { t.set(m.klatki, o); o += m.klatki.length; } return t;
}

/**
 * @param {{ modele: ReturnType<typeof rozlozModele>, pojemnosc?: number, progi?: number[], cien?: 'wzor' | 'mapa' | 'brak' }} o
 *   cien: 'wzor' — cień od słońca liczony na jezdni (mapa cienia miasta może stać), 'mapa' — siatki rzucają cień do mapy.
 */
export function utworzPojazdy({ modele: zestaw, pojemnosc = 5000, progi = PROGI, cien = 'wzor' }) {
  const M = zestaw.modele, nM = M.length, POZ = 3;
  const rek = new Float32Array(pojemnosc * REKORD), zywe = new Uint8Array(pojemnosc), poziom = new Uint8Array(pojemnosc).fill(2), staly = new Int8Array(pojemnosc).fill(-1), wolne = []; let koniec = 0, ile = 0;
  const gpu = new THREE.StorageBufferAttribute(new Float32Array(pojemnosc * REKORD), 4), czesci = new THREE.StorageBufferAttribute(tabelaCzesci(M), 4), klatki = new THREE.StorageBufferAttribute(tabelaKlatek(M), 4);
  const { material, U } = utworzMaterialPojazdow({ rekordy: gpu, czesci, klatki, pojemnosc, ileModeli: nM });
  // model z gęstą siatką ma własne progi w manifeście
  const dl = new Float32Array(nM), prom = new Float32Array(nM), sz = new Float32Array(nM), prog0 = Float32Array.from(M, (m) => (m.progi ?? progi)[0]), prog1 = Float32Array.from(M, (m) => (m.progi ?? progi)[1]);
  const chodzi = Uint8Array.from(M, (m) => (m.rodzaj === 'chodzacy' ? 1 : 0));
  const wymiary = M.map((m, i) => { const [a, b] = m.pudlo; dl[i] = naNogach(m) ? b[2] - a[2] : b[0] - a[0]; prom[i] = 0.5 * Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2); sz[i] = (a[2] + b[2]) / 2; return [(b[0] - a[0]) / 2, m.szerCienia ?? (b[1] - a[1]) / 2, b[2], m.rodzaj === 'latajacy' ? 1 : 0]; });
  const podloze = utworzPodloze({ rekordy: gpu, pojemnosc, wymiary, srodek: M.map((m) => [(m.pudlo[0][0] + m.pudlo[1][0]) / 2, naNogach(m) ? 1 : 0, m.lampa ? m.lampa[2] : 0]), kabiny: M.map((m) => m.kabina ?? [0.6, 0.60, 0.72, -0.2]),
    gondole: M.flatMap((m) => { const g = m.czesci.filter((c) => c.ruch === 3 && c.os[1] > 0).slice(0, 3).map((c) => [c.os[0] - (m.pudlo[0][0] + m.pudlo[1][0]) / 2, c.os[1], c.os[2] / m.pudlo[1][2] + 10 * Math.round((c.r ?? 0.6) * 100), (c.r ?? 0.6) * (c.cien ?? 1.09)]); while (g.length < 3) g.push([0, 0, 0, 0]); return g; }),
    osie: M.map((m) => { const k = m.czesci.filter((c) => c.ruch === 1 || c.ruch === 2), s = (m.pudlo[0][0] + m.pudlo[1][0]) / 2; if (!k.length) return [0, 0, 0, 1]; const x = k.map((c) => c.os[0] - s); return [Math.max(...x), Math.min(...x), Math.abs(k[0].os[1]), k[0].r]; }), U });

  const grupa = new THREE.Group(); grupa.name = 'pojazdy miasta';
  const partie = [];
  for (const m of M) for (let l = 0; l < POZ; l++) {
    const p = m.poziomy[l], g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.tab.poz, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.tab.norm, 4, true)); g.setAttribute('dane', new THREE.BufferAttribute(p.tab.dane, 4, false)); g.setIndex(new THREE.BufferAttribute(p.tab.idx, 1));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    const s = new THREE.Mesh(g, material); s.name = `pojazd ${m.nazwa} ${l}`; s.frustumCulled = false; s.receiveShadow = true; s.castShadow = cien === 'mapa'; s.visible = false; s.userData.baza = 0; s.renderOrder = -20; s.matrixAutoUpdate = false;
    grupa.add(s); partie.push(s);
  }
  const kwad = new THREE.InstancedBufferGeometry(); kwad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); kwad.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); kwad.setIndex([0, 1, 2, 0, 2, 3]); kwad.instanceCount = 0; kwad.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const cienR = M.some((m) => m.rodzaj === 'chodzacy' && m.klatki) ? utworzCienRobotow({ rekordy: gpu, czesci, klatki, pojemnosc, modele: M, U, P: podloze.U }) : null;
  const swiatla = new THREE.Mesh(kwad, podloze.swiatla), slad = new THREE.Mesh(kwad, podloze.material), sladR = cienR && new THREE.Mesh(kwad, cienR.material); swiatla.name = 'pojazdy: światła na jezdni'; slad.name = 'pojazdy: cień na jezdni'; slad.receiveShadow = true;
  if (sladR) { sladR.name = 'roboty: cień na chodniku'; sladR.receiveShadow = true; }
  const naZiemi = sladR ? [swiatla, slad, sladR] : [swiatla, slad];
  naZiemi.forEach((q, i) => { q.frustumCulled = false; q.renderOrder = -31 + Math.min(i, 1); q.visible = false; q.matrixAutoUpdate = false; grupa.add(q); });
  podloze.U.uCienSlonca.value = cien === 'wzor' ? 1 : 0;

  // robocze: bez alokacji w klatce
  const licz = new Uint32Array(nM * POZ), start = new Uint32Array(nM * POZ), lista = new Uint32Array(pojemnosc), klucz = new Uint16Array(pojemnosc), glebia = new Float32Array(pojemnosc), blisko = [];
  const pl = new Float64Array(24), mvp = new THREE.Matrix4(), wId = new THREE.Matrix4(), oko = new THREE.Vector3();
  const odNajdalszego = (a, b) => glebia[b] - glebia[a], wpisz = (i) => { const G = gpu.array, c = start[klucz[i]]++ * REKORD, o = lista[i] * REKORD; for (let k = 0; k < REKORD; k++) G[c + k] = rek[o + k]; };
  const st = { egzemplarze: 0, wKadrze: 0, rysunki: 0, trojkaty: 0, poziomy: [0, 0, 0], ms: 0 };
  let wymuszony = -1;

  const api = {
    grupa, material, U: { ...U, ...podloze.U }, rek, gpu: gpu.array, M, nr: zestaw.nr, zywe, poziom, slad, swiatla, sladR, partie,
    get ile() { return ile; }, get koniec() { return koniec; },
    /** Nowy egzemplarz; `pola` według `R`. Zwraca numer miejsca. */
    dodaj(model, pola = {}) {
      const n = typeof model === 'number' ? model : zestaw.nr[model]; if (n === undefined) throw new Error('Nieznany model pojazdu: ' + model);
      const s = wolne.length ? wolne.pop() : koniec < pojemnosc ? koniec++ : -1; if (s < 0) return -1;
      const o = s * REKORD; rek.fill(0, o, o + REKORD); rek[o + R.lakier] = LAKIERY[0].barwa; rek[o + R.dach] = DACHY.bialy; rek[o + R.swiatla] = SW.pozycyjne; rek[o + R.ciag] = 0.5;
      for (const k in pola) if (R[k] !== undefined) rek[o + R[k]] = pola[k]; rek[o + R.model] = n; zywe[s] = 1; poziom[s] = 2; staly[s] = -1; ile++; return s;
    },
    usun(s) { if (zywe[s]) { zywe[s] = 0; wolne.push(s); ile--; } },
    wyczysc() { zywe.fill(0); wolne.length = 0; koniec = 0; ile = 0; },
    /** Wymuszony poziom szczegółu (0…2) albo null — dobór z wielkości na ekranie. */
    wymusPoziom(p) { wymuszony = p === null || p === undefined ? -1 : p; },
    /** Stały poziom jednego egzemplarza (plansza poziomów); −1 — z wielkości na ekranie. */
    ustawPoziom(s, p) { staly[s] = p; },
    /** Kierunek DO słońca w układzie grupy i zielona składowa jego światła (barwa × moc): cień liczony wzorem. */
    ustawSlonce(x, y, z, moc = 2.7) { const l = Math.sqrt(x * x + y * y + z * z) || 1; podloze.U.uSlonce.value.set(x / l, y / l, z / l); podloze.U.uSwiatloSlonca.value = Math.max(0.02, moc * (z / l) / Math.PI * 0.94); },
    /** Dobór poziomów i kadru, ułożenie partii, wysyłka. `wysokosc` — wysokość kadru w pikselach, `tylko` — jeden egzemplarz (plansze). */
    aktualizuj({ kamera, wysokosc, czas = 0, zapas = 6, tylko = -1 }) {
      const t0 = performance.now(); U.uCzas.value = czas % 3600; grupa.updateMatrixWorld();
      wId.copy(grupa.matrixWorld).invert(); oko.setFromMatrixPosition(kamera.matrixWorld).applyMatrix4(wId);
      mvp.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse).multiply(grupa.matrixWorld); const e = mvp.elements;
      for (let i = 0; i < 6; i++) { const a = i >> 1, zn = i & 1 ? -1 : 1; let l = 0; for (let k = 0; k < 4; k++) { const v = e[k * 4 + 3] + zn * e[k * 4 + a]; pl[i * 4 + k] = v; if (k < 3) l += v * v; } l = Math.sqrt(l) || 1; for (let k = 0; k < 4; k++) pl[i * 4 + k] /= l; }
      const orto = kamera.isOrthographicCamera === true, sk = orto ? wysokosc * kamera.zoom / (kamera.top - kamera.bottom) : wysokosc * 0.5 * kamera.projectionMatrix.elements[5];
      licz.fill(0); let n = 0, ob = 0, pieszo = 0;
      for (let s = 0; s < koniec; s++) {
        if (!zywe[s] || (tylko >= 0 && s !== tylko)) continue; const o = s * REKORD, m = rek[o + R.model] | 0, r = prom[m] + zapas, x = rek[o], y = rek[o + 1], z = rek[o + 2] + sz[m]; let w = true;
        for (let i = 0; i < 24 && w; i += 4) w = pl[i] * x + pl[i + 1] * y + pl[i + 2] * z + pl[i + 3] > -r; if (!w) continue;
        const dx = x - oko.x, dy = y - oko.y, dz = z - oko.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), px = dl[m] * (orto ? sk : sk / Math.max(d - prom[m] * 0.6, 0.3)); if (px < progi[2]) continue;
        let l = poziom[s]; if (staly[s] >= 0) l = staly[s]; else if (wymuszony >= 0) l = wymuszony; else { const q0 = l === 0 ? prog0[m] * HISTEREZA : prog0[m], q1 = l <= 1 ? prog1[m] * HISTEREZA : prog1[m]; l = px >= q0 ? 0 : px >= q1 ? 1 : 2; } poziom[s] = l;
        const k = m * POZ + l; licz[k]++; lista[n] = s; klucz[n] = k; glebia[n] = d; n++; ob++; if (chodzi[m]) pieszo++;
      }
      let q = 0; for (let k = 0; k < licz.length; k++) { start[k] = q; q += licz[k]; }
      blisko.length = 0;
      for (let i = 0; i < n; i++) if (klucz[i] % POZ === 0) blisko.push(i);
      // z bliska kolejność od najdalszego: szyby mieszają się poprawnie z autami za nimi
      if (blisko.length > 1) blisko.sort(odNajdalszego);
      for (let i = 0; i < blisko.length; i++) wpisz(blisko[i]); for (let i = 0; i < n; i++) if (klucz[i] % POZ) wpisz(i);
      if (n) { gpu.clearUpdateRanges(); gpu.addUpdateRange(0, n * REKORD); gpu.needsUpdate = true; }
      st.poziomy[0] = st.poziomy[1] = st.poziomy[2] = 0; st.rysunki = 0; st.trojkaty = 0;
      for (let k = 0; k < partie.length; k++) { const c = licz[k], p = partie[k]; p.visible = c > 0; if (!c) continue; p.geometry.instanceCount = c; p.userData.baza = start[k] - c; st.poziomy[k % POZ] += c; st.rysunki++; st.trojkaty += c * p.geometry.index.count / 3; }
      slad.visible = swiatla.visible = n > 0; kwad.instanceCount = n; if (n) st.rysunki += 2; if (sladR) { sladR.visible = pieszo > 0; if (pieszo) st.rysunki++; }
      st.egzemplarze = ile; st.wKadrze = ob; st.ms = performance.now() - t0; return st;
    },
    stats: st,
    /** Siatki do rozgrzewki: po jednej na potok — wszystkie partie dzielą materiał i układ atrybutów. */
    siatkiRozgrzewki() { return [partie[0], ...naZiemi]; },
    zwolnij() { for (const p of partie) p.geometry.dispose(); kwad.dispose(); material.dispose(); podloze.material.dispose(); podloze.swiatla.dispose(); cienR?.material.dispose(); }
  };
  return api;
}
