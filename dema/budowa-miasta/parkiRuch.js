// Budowa miasta — DWA RUCHY WESOŁEGO MIASTECZKA dla wspólnego mechanizmu części ruchomych (`ruchTn.js`): kabiny koła i wagony kolejki.
// Liczy je karta w funkcji wierzchołków, z zegara miasta: pauza zatrzymuje, każdy egzemplarz ma własną fazę, procesor nic nie robi.
//
//  - GONDOLA: kabina krąży po obręczy i wisi pionowo, więc jej wierzchołki tylko się przesuwają. Jeden wpis na całe koło: kabinę poznaje
//    się po kącie wierzchołka wokół osi, zaokrąglonym do 360° / n (między kabinami jest pusto). Fazę bierze z wpisu obręczy, inaczej
//    kabiny rozjechałyby się ze szprychami.
//  - TOR: wierzchołek wagonu jest zapisany w układzie wagonu (x — jazda, y — lewo, z nad torem), a numer wagonu siedzi w y, co
//    `rozstaw` m. Poza pochodzi z dwóch tablic modelu (`tablica_przejazdu` w `lunapark.py`): droga w równych chwilach i tor w równych
//    odcinkach. Wagon stoi na dwóch osiach, dlatego w pętli przechyla się tak jak prawdziwy, nie ślizga się po stycznej.
//    Tablice leżą w jednym buforze karty, wspólnym dla wszystkich egzemplarzy i partii. Bufor ma stały rozmiar i powstaje z materiałem,
//    a model wypełnia go przy wczytaniu, więc wesołe miasteczko nie zmienia pipeline'u.
import * as THREE from 'three/webgpu';
import { atan, cos, cross, float, floor, fract, int, mix, normalize, round, sin, storage, vec3 } from 'three/tsl';

const TAU = Math.PI * 2;
/** Próbek drogi w czasie i odcinków toru w tablicy (te same liczby co w `lunapark.py`). */
export const TABLICA_TORU = Object.freeze({ M: 256, N: 384 });
const { M, N } = TABLICA_TORU, GLOWA = 2, OD_TORU = GLOWA + M / 4 + 1, OD_GORY = OD_TORU + N, WIERSZY = OD_GORY + N;
const bufor = new THREE.StorageBufferAttribute(new Float32Array(WIERSZY * 4), 4);
bufor.name = 'torKolejki';
const tablica = storage(bufor, 'vec4', WIERSZY).toReadOnly().setName('torKolejki');

/** Wpisuje tor modelu (opis ruchu `typ: 'tor'` z JSON-u) do wspólnej tablicy. */
export function wpiszTor(r) {
  if (r.droga.length !== M || r.tor.length !== 3 * N || r.gora.length !== 3 * N) throw new Error(`tor kolejki: ${r.droga.length} i ${r.tor.length / 3} próbek zamiast ${M} i ${N}`);
  const d = bufor.array;
  d.set([r.dlugosc, r.co, r.rozstaw, r.co * 0.32, r.skladow, r.wagonow, 0, 0]);
  d.set(r.droga, GLOWA * 4); d[GLOWA * 4 + M] = r.droga[0] + r.dlugosc;       // ostatnia próbka domyka okrążenie
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { d[(OD_TORU + i) * 4 + k] = r.tor[3 * i + k]; d[(OD_GORY + i) * 4 + k] = r.gora[3 * i + k]; }
  bufor.needsUpdate = true;
}

/** Przesunięcie kabiny: `p` — wierzchołek, `srodek` — oś koła (koło w płaszczyźnie x–z), `n` — ile kabin, `obieg` — 0…1 obrotu. */
export function ruchGondoli(p, { srodek, promien, n, obieg }) {
  const q = p.sub(srodek), krok = float(TAU).div(n), kat = round(atan(q.z, q.x).div(krok)).mul(krok).toVar(), po = kat.add(obieg.mul(TAU)).toVar();
  return vec3(cos(po).sub(cos(kat)).mul(promien), 0, sin(po).sub(sin(kat)).mul(promien));
}

/** Wierzchołek wagonu na torze: zmienia `p` i `n` (zmienne vec3 w układzie budowli). `obieg` — 0…1 okrążenia pierwszego składu. */
export function ruchPoTorze(p, n, obieg) {
  const czytaj = (i) => tablica.element(int(i.add(0.5)));
  const g0 = czytaj(float(0)).toVar(), g1 = czytaj(float(1)).toVar(), L = g0.x, co = g0.y, rozstaw = g0.z, os = g0.w, skladow = g1.x, wagonow = g1.y;
  const ile = skladow.mul(wagonow).toVar(), nr = floor(p.y.div(rozstaw).add(ile.mul(0.5))).toVar(), y = p.y.sub(nr.sub(ile.sub(1).mul(0.5)).mul(rozstaw)).toVar();
  const sklad = floor(nr.div(wagonow)).toVar(), wagon = nr.sub(sklad.mul(wagonow)).toVar();
  // droga składu w tej chwili: cztery próbki w wierszu tablicy
  const probka = (i) => { const r = floor(i.div(4)).toVar(), k = i.sub(r.mul(4)).toVar(), w = czytaj(r.add(GLOWA)).toVar(); return k.lessThan(0.5).select(w.x, k.lessThan(1.5).select(w.y, k.lessThan(2.5).select(w.z, w.w))); };
  const u = fract(obieg.add(sklad.div(skladow))).mul(M).toVar(), i0 = floor(u).toVar();
  const s = mix(probka(i0), probka(i0.add(1)), fract(u)).sub(wagon.mul(co)).toVar();
  const naTorze = (droga, od) => { const a = fract(droga.div(L)).mul(N).toVar(), i = floor(a).toVar(), j = i.add(1), k = j.sub(floor(j.div(N)).mul(N)); return mix(czytaj(i.add(od)).xyz, czytaj(k.add(od)).xyz, fract(a)); };
  const A = naTorze(s.add(os), OD_TORU).toVar(), B = naTorze(s.sub(os), OD_TORU).toVar();
  const t = normalize(A.sub(B)).toVar(), l = normalize(cross(naTorze(s, OD_GORY), t)).toVar(), g = cross(t, l).toVar();
  const x = p.x.toVar(), z = p.z.toVar(), m = n.toVar();
  p.assign(A.add(B).mul(0.5).add(t.mul(x)).add(l.mul(y)).add(g.mul(z)));
  n.assign(t.mul(m.x).add(l.mul(m.y)).add(g.mul(m.z)));
}
