// Oprawy eksportera w P0. Wybór przez otwór odbywa się po zmianie poszycia.
// W zwykłej klatce wystarczy poza już wybranej grodzi.
import { MAX_MOC, wagiSkory } from '../../okrety-szkielet/plyty/mocowania.js';
import { LOT_FLOAT, POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { promienWObiekty } from '../../okrety-szkielet/plyty/bron.js';

const modele = new WeakMap();
const ZASIEG = 96;
// Jeden wynik roboczy. Odczyt przed następnym promieniem, także przy wczytywaniu.
const traf = {};

// Pierwsza przeszkoda na osi każdego klosza w P0. Raz przy wczytaniu modelu,
// razem z przygotowaniem pamięci podręcznej promienia. Przy utracie tej płyty
// znamy punkt otwarcia nawet w bardzo rozległej wyrwie.
export function osloniecieOpraw(d, M = d.M) {
  const A = d.oprawy, T = d.glb.trafienia;
  if (!A?.n || !T) return null;
  if (modele.has(A)) return modele.get(A);
  // AGENT: bez „zagiete”, bo włączyłoby w lustrze wielomegabajtową pamięć zgięć fizyki.
  const siatka = { pos: T.pos, tri: T.tri, triStart: T.triStart, aabb: T.aabb, bloki: T.bloki, blokStart: T.blokStart };
  const n = M.n, poza = new Float32Array(n * POZA_FLOAT);
  for (let b = 0; b < poza.length; b += POZA_FLOAT) poza[b] = poza[b + 5] = poza[b + 10] = 1;
  const st = { n, poza, zapasPozy: new Float32Array(n) };
  const o = new Int32Array(A.n).fill(-1), punkt = new Float32Array(3 * A.n);
  const P = A.punkt, K = A.kierunek, B = T.aabb, blisko = [];
  const kandydaci = new Int32Array(n), r = (ZASIEG + 18) * Math.max(1, Math.sqrt(d.oczko || 1));
  for (let i = 0; i < A.n; i++) {
    const a = i * 3, x = P[a], y = P[a + 1], z = P[a + 2];
    let m = 0;
    for (let j = 0; j < n; j++) {
      const b = j * 6;
      const dx = Math.max(0, B[b] - x, x - B[b + 3]), dy = Math.max(0, B[b + 1] - y, y - B[b + 4]);
      const dz = Math.max(0, B[b + 2] - z, z - B[b + 5]);
      if (dx * dx + dy * dy + dz * dz < r * r) kandydaci[m++] = j;
    }
    blisko.push(kandydaci.slice(0, m));
    if (!promienWObiekty(st, siatka, x, y, z, K[a], K[a + 1], K[a + 2], null, ZASIEG, blisko[i], m, traf)) continue;
    o[i] = traf.o;
    punkt[a] = traf.x; punkt[a + 1] = traf.y; punkt[a + 2] = traf.z;
  }
  const wynik = { siatka, o, punkt, blisko };
  modele.set(A, wynik);
  return wynik;
}

function przypieta(st, o) {
  const b = o * POZA_FLOAT, P = st.poza;
  // W lustrze zerowa poza ukrywa część, a reszta 0.w oznacza osobną bryłę.
  return !st.stan[o] && !st.lot[o * LOT_FLOAT + 7] && !P[b + 15]
    && P[b] * P[b] + P[b + 1] * P[b + 1] + P[b + 2] * P[b + 2] > 0.5;
}

export class OprawyGrodzi {
  constructor(ok, lista) {
    this.st = ok.stan;
    const A = this.A = ok.d.oprawy;
    this.oslony = osloniecieOpraw(ok.d, this.st.M);
    this.trafienia = this.oslony?.siatka;
    this.geometria = { n: this.st.M.n, poza: this.st.poza, zapasPozy: this.st.zapasPozy };
    this.lista = new Int32Array(this.st.M.n);
    this.p = new Float64Array(7);
    this.wagi = new Float32Array(A.n * MAX_MOC);
    this.zajete = new Uint8Array(A.n);
    for (let i = 0; i < A.n; i++) {
      const o = A.obiekt[i], a = 3 * i;
      if (this.st.M.nMoc?.[o]) wagiSkory(this.st.M, o, A.punkt[a], A.punkt[a + 1], A.punkt[a + 2], this.wagi.subarray(i * MAX_MOC));
    }
    for (const w of lista) {
      w.oprawy = new Int32Array(3).fill(-1);
      w.sprawdzone = new Uint8Array(A.n);
    }
  }

  zwolnij(w) {
    for (let i = 0; i < w.ileOpraw; i++) this.zajete[w.oprawy[i]] = 0;
    w.ileOpraw = 0;
    w.oprawy.fill(-1);
    w.szukajOpraw = true;
    w.sprawdzone.fill(0);
  }

  poza(i, p) {
    const A = this.A, o = A.obiekt[i], st = this.st;
    if (!przypieta(st, o)) return false;
    const P = st.poza, b = o * POZA_FLOAT, a = 3 * i;
    let x = A.punkt[a], y = A.punkt[a + 1], z = A.punkt[a + 2];
    for (let k = 0; k < MAX_MOC; k++) {
      const w = this.wagi[MAX_MOC * i + k], q = b + 12 + 4 * k;
      x += w * P[q]; y += w * P[q + 1]; z += w * P[q + 2];
    }
    const u = A.kierunek[a], v = A.kierunek[a + 1], h = A.kierunek[a + 2];
    for (let k = 0; k < 3; k++) {
      const q = b + 4 * k;
      p[k] = P[q] * x + P[q + 1] * y + P[q + 2] * z + P[q + 3];
      p[k + 4] = P[q] * u + P[q + 1] * v + P[q + 2] * h;
    }
    return true;
  }

  // Pudła w P0 z zapasem na odkształcenie zawężają dokładny test
  // trójkątów w bieżącej pozie do otoczenia krótkiego odcinka.
  widac(i, x, y, z, skala) {
    if (!this.trafienia) return true;
    const p = this.p, blisko = this.oslony.blisko[i];
    const dx = x - p[0], dy = y - p[1], dz = z - p[2];
    const d = Math.max(0.01, Math.sqrt(dx * dx + dy * dy + dz * dz));
    let n = 0;
    for (let j = 0; j < blisko.length; j++) if (przypieta(this.st, blisko[j])) this.lista[n++] = blisko[j];
    return !promienWObiekty(this.geometria, this.trafienia, p[0], p[1], p[2],
      dx / d, dy / d, dz / d, null, d + 8 * skala, this.lista, n, traf);
  }

  wybierz(w, ile, skala, budzet, plyty, nr) {
    if (!w.szukajOpraw || !ile) return budzet;
    const p = this.p;
    while (budzet && w.ileOpraw < ile) {
      let najlepsza = -1, min = (ZASIEG * skala) ** 2;
      const P0 = this.A.punkt, zasieg = ((ZASIEG + 18) * skala) ** 2;
      for (let i = 0; i < this.A.n; i++) {
        if (w.sprawdzone[i] >= 4 || this.zajete[i]) continue;
        const q = 3 * i;
        if ((w.x - P0[q]) ** 2 + (w.y - P0[q + 1]) ** 2 + (w.z - P0[q + 2]) ** 2 > zasieg || !this.poza(i, p)) continue;
        const d = (w.x - p[0]) ** 2 + (w.y - p[1]) ** 2 + (w.z - p[2]) ** 2;
        if (d < min) { najlepsza = i; min = d; }
      }
      budzet--;
      if (najlepsza < 0) { w.szukajOpraw = false; break; }
      this.poza(najlepsza, p);
      // Środek grupy ubytków może wypaść za ocalałą płytą. Próbujemy też
      // wzdłuż osi oprawy i przez dwie najbliższe wyrwane płyty.
      const proba = w.sprawdzone[najlepsza]++, C = this.st.M.srodek;
      if (!proba) {
        if (!this.widac(najlepsza, w.x, w.y, w.z, skala)) continue;
      } else if (proba === 1 && plyty[this.oslony.o[najlepsza]] === nr) {
        const q = 3 * najlepsza, P = this.oslony.punkt;
        if (!this.widac(najlepsza, P[q], P[q + 1], P[q + 2], skala)) continue;
      } else {
        if (proba === 1) w.sprawdzone[najlepsza]++;
        let a = -1, b = -1, da = (ZASIEG * skala) ** 2, db = da;
        const blisko = this.oslony.blisko[najlepsza];
        for (let l = 0; l < blisko.length; l++) {
          const k = blisko[l];
          if (plyty[k] !== nr) continue;
          const j = 3 * k;
          const d = (C[j] - p[0]) ** 2 + (C[j + 1] - p[1]) ** 2 + (C[j + 2] - p[2]) ** 2;
          if (d < da) { b = a; db = da; a = j; da = d; }
          else if (d < db) { b = j; db = d; }
        }
        const q = proba === 3 ? b : a;
        if (q < 0 || !this.widac(najlepsza, C[q], C[q + 1], C[q + 2], skala)) continue;
      }
      this.zajete[najlepsza] = 1;
      w.oprawy[w.ileOpraw++] = najlepsza;
    }
    return budzet;
  }
}
