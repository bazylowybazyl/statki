// Generator statków 3D — fizyka okrętu: OKRĘT W SKALI (moduł czysty: bez three, bez DOM, bez silnika).
//
// Każdy okręt sceny ma własną skalę (`utworzCialoOkretu({ skala })`): fizyka liczy się na masce w tej skali przy TEJ
// SAMEJ komórce 15 j. (mały okręt ma mniej komórek, duży więcej — jak kadłuby gry). Obraz NIE jest przypinany drugi raz:
// geometria okrętu (≈ 0,9 mln trójkątów, przeplot 19 liczb na wierzchołek, kawałki komórek) jest jedna i przypięta do
// SIATKI OBRAZU — siatki komórek okrętu w skali 1 (`fiz.s` strony). Okręt w skali k dostaje tylko TŁUMACZA STANU
// (`StanObrazuSkali`): stan komórek fizyki (siatka w skali k) → stan w siatce obrazu, ten sam format co `StanCiala`
// (`fizyka/cialo.js`), więc obraz (`obraz/okret.js`, shader `materialy.js`) czyta go bez zmian:
//   - komórka obrazu i (środek m w układzie MODELU) ↔ punkt fizyki k·m → komórka fizyki pod nim (poza szablonem fizyki —
//     najbliższa, `kotwicaPunktu`); kod komórki (ciało / martwa), czas i pęd śmierci, poza śmierci — z tej komórki;
//   - wgniecenie żywej komórki obrazu: dwuliniowo z czterech komórek fizyki wokół k·m tego samego ciała (jak pole
//     wgnieceń shadera) ÷ k (obraz liczy w j. modelu, macierz siatki mnoży przez k);
//   - pozy ciał: (c, s) × k — punkt modelu p ciała leży w świecie w (k·c·px − k·s·py + tx, …); `skala` = k idzie do
//     macierzy siatek (oś Z) i do czwartego wiersza bufora shadera (kawałki komórek lecą w świecie — wysokość × k).
// Pamięć: na okręt w skali tablice o rozmiarze siatki obrazu (43 × 28 komórek: ~1,2 tys. × ok. 30 liczb ≈ 0,15 MB) —
// geometrii i przypięcia nie przybywa (drugi okręt dzieli je z pierwszym, `OkretObraz.zbudujZ`).
// Rozdzielczość obrazu = siatka obrazu: okręt w skali k < 1 ma komórki obrazu drobniejsze od komórek fizyki (kawałek
// komórki fizyki to ~1/k² komórek obrazu — dziura ma brzeg w schodkach komórki fizyki), w skali k > 1 — grubsze
// (komórka obrazu bierze komórkę fizyki spod swojego środka; komórka fizyki obok niego nie robi dziury w obrazie).
import { indeksNajblizszych, kotwicaPunktu } from './siatka.js';
import { tablicaRan } from './rany.js';

const CZAS_NIGDY = -1e4;

export class StanObrazuSkali {
  /**
   * @param {object} siatkaObrazu  siatka obrazu (`ukladSiatki` okrętu w skali 1 — ta, do której przypięto geometrię)
   * @param {Uint8Array} szablonObrazu  komórki obrazu z kadłubem (szablon okrętu w skali 1)
   * @param {{ siatka: object, szablon: Uint8Array, skala: number }} cialo  ciało fizyki (`utworzCialoOkretu({ skala })`)
   */
  constructor(siatkaObrazu, szablonObrazu, cialo) {
    const so = siatkaObrazu, sf = cialo.siatka, k = cialo.skala > 0 ? cialo.skala : 1;
    this.skala = k;
    this.sf = sf;
    const N = so.nx * so.ny, NF = sf.nx * sf.ny;
    this.N = N; this.NF = NF;
    const indF = indeksNajblizszych(sf, cialo.szablon, 12);
    // na komórkę obrazu: komórka fizyki pod środkiem (−1 poza szablonem obrazu) i 4 komórki dwuliniowe z wagami
    this.pod = new Int32Array(N).fill(-1);
    this.sas = new Int32Array(N * 4).fill(-1);
    this.wag = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      if (!szablonObrazu[i]) continue;
      const ix = i % so.nx, iy = (i - ix) / so.nx;
      const px = (so.X0 + (ix + 0.5) * so.cs) * k, py = (so.Y0 + (iy + 0.5) * so.cs) * k;
      this.pod[i] = kotwicaPunktu(sf, indF, px, py);
      const fx = (px - sf.X0) / sf.cs - 0.5, fy = (py - sf.Y0) / sf.cs - 0.5;
      const bx = Math.floor(fx), by = Math.floor(fy), tx = fx - bx, ty = fy - by;
      for (let j = 0; j < 2; j++) for (let q = 0; q < 2; q++) {
        const cx = bx + q, cy = by + j, o = i * 4 + j * 2 + q;
        if (cx < 0 || cy < 0 || cx >= sf.nx || cy >= sf.ny) continue;
        this.sas[o] = cx + cy * sf.nx;
        this.wag[o] = (q ? tx : 1 - tx) * (j ? ty : 1 - ty);
      }
    }
    this.st = {
      nx: so.nx, ny: so.ny, cs: so.cs, X0: so.X0, Y0: so.Y0, skala: k,
      cialo: new Int16Array(N), przesun: new Float32Array(N * 2), przesunOst: new Float32Array(N * 2),
      smierc: new Float32Array(N * 4), smiercPoza: new Float32Array(N * 4),
      ciala: [], liczbaCial: 0, wersja: 0, krok: 0, czas: 0,
      noweSmierci: new Int32Array(N), liczbaNowych: 0,
      // złom (`fizyka/zlom.js`): przyczyna śmierci, pęd węzła względem ciała i pęd broni (świat), ciało w chwili śmierci
      przyczyna: new Uint8Array(N), kop: new Float32Array(N * 3), ped: new Float32Array(N * 3), wlasciciel: new Int16Array(N).fill(-1),
    };
    for (let i = 0; i < N; i++) { this.st.cialo[i] = szablonObrazu[i] ? -1 : -2; this.st.smierc[i * 4] = CZAS_NIGDY; this.st.smiercPoza[i * 4] = k; }
    this._stare = new Int16Array(N);
    // stopnie zniszczenia (`fizyka/rany.js`): te same pola w siatce obrazu (komórka obrazu — z komórki fizyki pod środkiem)
    if (cialo.rany) {
      Object.assign(this.st, tablicaRan(N));
      for (let i = 0; i < N; i++) { this.st.zerwaniePoza[i * 4] = k; this.st.ranaPoza[i * 4] = k; }
      this._ev = new Int16Array(NF).fill(-1);
    }
  }

  /**
   * Stan fizyki (`cialo.stan()`) → stan obrazu (ten sam obiekt przy każdym wołaniu, bez alokacji poza rzadkim
   * dopisaniem rekordu ciała).
   */
  przelicz(sf) {
    const o = this.st, k = this.skala, ik = 1 / k, N = this.N;
    const pod = this.pod, sas = this.sas, wag = this.wag;
    const kodF = sf.cialo, przF = sf.przesun, ostF = sf.przesunOst, smF = sf.smierc, spF = sf.smiercPoza;
    let zmiana = false;
    for (let i = 0; i < N; i++) {
      const kf = pod[i];
      this._stare[i] = o.cialo[i];
      if (kf < 0) continue;                       // poza szablonem obrazu: −2 na stałe
      const kod = kodF[kf];
      const nowy = kod === -2 ? -1 : kod;         // komórka fizyki bez węzła pod komórką obrazu z kadłubem — martwa
      if (nowy !== o.cialo[i]) { o.cialo[i] = nowy; zmiana = true; }
      if (nowy >= 0) {
        let sx = 0, sy = 0, w = 0;
        for (let q = 0; q < 4; q++) {
          const c = sas[i * 4 + q];
          if (c < 0 || kodF[c] !== nowy) continue;
          const a = wag[i * 4 + q];
          sx += przF[c * 2] * a; sy += przF[c * 2 + 1] * a; w += a;
        }
        if (w > 1e-6) { o.przesun[i * 2] = sx / w * ik; o.przesun[i * 2 + 1] = sy / w * ik; }
        else { o.przesun[i * 2] = przF[kf * 2] * ik; o.przesun[i * 2 + 1] = przF[kf * 2 + 1] * ik; }
        o.przesunOst[i * 2] = o.przesun[i * 2]; o.przesunOst[i * 2 + 1] = o.przesun[i * 2 + 1];
      } else {
        o.przesun[i * 2] = 0; o.przesun[i * 2 + 1] = 0;
        if (this._stare[i] >= 0 || kod === -1) { o.przesunOst[i * 2] = ostF[kf * 2] * ik; o.przesunOst[i * 2 + 1] = ostF[kf * 2 + 1] * ik; }
      }
      const s4 = i * 4, f4 = kf * 4;
      o.smierc[s4] = smF[f4]; o.smierc[s4 + 1] = smF[f4 + 1]; o.smierc[s4 + 2] = smF[f4 + 2]; o.smierc[s4 + 3] = smF[f4 + 3];
      if (sf.przyczyna) {
        o.przyczyna[i] = sf.przyczyna[kf]; o.wlasciciel[i] = nowy >= 0 ? -1 : sf.wlasciciel[kf];
        const s3 = i * 3, f3 = kf * 3;
        o.kop[s3] = sf.kop[f3]; o.kop[s3 + 1] = sf.kop[f3 + 1]; o.kop[s3 + 2] = sf.kop[f3 + 2];
        o.ped[s3] = sf.ped[f3]; o.ped[s3 + 1] = sf.ped[f3 + 1]; o.ped[s3 + 2] = sf.ped[f3 + 2];
      }
      o.smiercPoza[s4] = spF[f4] * k; o.smiercPoza[s4 + 1] = spF[f4 + 1] * k;
      o.smiercPoza[s4 + 2] = spF[f4 + 2]; o.smiercPoza[s4 + 3] = spF[f4 + 3];
    }
    // ciała: pozy ze skalą (c, s) × k
    while (o.ciala.length < sf.ciala.length) o.ciala.push({ nr: o.ciala.length, zywe: 0, wrak: false, c: 1, s: 0, tx: 0, ty: 0, x: 0, y: 0, kat: 0, vx: 0, vy: 0, w: 0 });
    for (let n = 0; n < sf.liczbaCial; n++) {
      const a = sf.ciala[n], b = o.ciala[n];
      b.nr = a.nr; b.zywe = a.zywe; b.wrak = a.wrak;
      b.c = a.c * k; b.s = a.s * k; b.tx = a.tx; b.ty = a.ty;
      b.x = a.x; b.y = a.y; b.kat = a.kat; b.vx = a.vx; b.vy = a.vy; b.w = a.w;
    }
    o.liczbaCial = sf.liczbaCial;
    o.krok = sf.krok; o.czas = sf.czas;
    if (this._ev && sf.stopien) this._przeliczRany(sf);
    o.liczbaNowych = 0;
    if (zmiana) {
      o.wersja++;
      for (let i = 0; i < N; i++) if (this._stare[i] >= 0 && o.cialo[i] === -1) o.noweSmierci[o.liczbaNowych++] = i;
    }
    return o;
  }

  /** Stopnie zniszczenia fizyki → siatka obrazu (komórka fizyki pod środkiem komórki obrazu; pozy × skala). */
  _przeliczRany(sf) {
    const o = this.st, k = this.skala, N = this.N, pod = this.pod, ev = this._ev;
    for (let j = 0; j < sf.liczbaNowychRan; j++) ev[sf.noweRany[j]] = sf.ranyStare[j];
    o.liczbaNowychRan = 0;
    for (let i = 0; i < N; i++) {
      const kf = pod[i];
      if (kf < 0) continue;
      o.rana[i] = sf.rana[kf]; o.stopien[i] = sf.stopien[kf]; o.tStopnia[i] = sf.tStopnia[kf];
      const s4 = i * 4, f4 = kf * 4;
      for (let q = 0; q < 4; q++) o.zerwanie[s4 + q] = sf.zerwanie[f4 + q];
      o.zerwaniePoza[s4] = sf.zerwaniePoza[f4] * k; o.zerwaniePoza[s4 + 1] = sf.zerwaniePoza[f4 + 1] * k;
      o.zerwaniePoza[s4 + 2] = sf.zerwaniePoza[f4 + 2]; o.zerwaniePoza[s4 + 3] = sf.zerwaniePoza[f4 + 3];
      o.ranaPoza[s4] = sf.ranaPoza[f4] * k; o.ranaPoza[s4 + 1] = sf.ranaPoza[f4 + 1] * k;
      o.ranaPoza[s4 + 2] = sf.ranaPoza[f4 + 2]; o.ranaPoza[s4 + 3] = sf.ranaPoza[f4 + 3];
      o.ranaV[i * 3] = sf.ranaV[kf * 3]; o.ranaV[i * 3 + 1] = sf.ranaV[kf * 3 + 1]; o.ranaV[i * 3 + 2] = sf.ranaV[kf * 3 + 2];
      if (ev[kf] >= 0) { o.noweRany[o.liczbaNowychRan] = i; o.ranyStare[o.liczbaNowychRan] = ev[kf]; o.liczbaNowychRan++; }
    }
    for (let j = 0; j < sf.liczbaNowychRan; j++) ev[sf.noweRany[j]] = -1;
    o.wersjaRan = sf.wersjaRan;
  }
}
