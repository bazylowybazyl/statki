// Grunt Terra Novy. Plan wyznacza przebieg tras, bezpieczne miejsca podpór, skwery
// i poziomy działek. Tutaj jedna instancja nawierzchni zastępuje cały przekrój
// ulicy z cityPlan/grunt (pasy, chodniki, noc, zieleń na pasie dzielącym).
// Fragment narysuje go w metrach. Nad nawierzchnią stoją prawdziwe bryły.
export const GRUNT = Object.freeze({
  bryla: 0, drzewo: 1, fundament: 2, plac: 3, trawa: 4, szklo: 5, lampa: 6,
  boisko: 7, kolej: 8, nabrzeze: 9, dojazd: 10, ulica: 11, aleja: 12, autostrada: 13, lacznica: 14, forum: 15
});

const G = GRUNT;
const STAL = 0x526170, BETON = 0xb9bcb7, CHODNIK = 0xa39e92, ASFALT = 0x3e464f;
const BIEL = 0xe7e6da, MIEDZ = 0xb7794f, SZKLO = 0x397584, ZIELEN = 0x4b723e;
const CIEPLE = 0xffc583, ZIMNE = 0x80e4ff;
// Paleta miejska na wzór miasto/barwyKoron. Kolory obok siebie w palecie
// mają też sąsiednie grupy drzew. Igliwie i trawniki pozostają ciemne nocą.
const KORONY = [0x336248, 0x427844, 0x54863f, 0x83a44d, 0xabb643, 0xe5ac43, 0xd2753a, 0x9b4838];
const POL_PI = Math.PI * 0.5;

// Półszerokości przecznic z planu: brak, dojazd, ulica, aleja.
const zjazd = r => !r ? 0 : r < 10 ? 1 : r < 17 ? 2 : 3;

function los(s, t, sol = 0) {
  let k = Math.imul((s | 0) ^ sol, 0x85ebca6b) ^ Math.imul(t | 0, 0xc2b2ae35);
  k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
  return ((k ^ (k >>> 15)) >>> 0) / 4294967296;
}

/**
 * Jeden odbiornik dla całego planu. Lokalnie x to front (wzdłuż drogi),
 * y to głębokość działki (na lewo od osi drogi), z to wysokość nad wodą.
 * bryla otrzymuje środek podstawy, kąt, wymiary, różnicę poziomów końców,
 * materiał, sRGB, próg ekranowy, dwa skosy końców w jednostkach x / y.
 */
export function utworzGrunt({ teren, wolne, katalog, bryla, L }) {
  let s, t, kat, c, sn, dl, gl, h, dol;
  const okolica = [];
  let stolica;

  function rama(x, y, a, l, w, gora, dno) {
    s = x; t = y; kat = a; c = Math.cos(kat); sn = Math.sin(kat);
    dl = l; gl = w; h = gora; dol = dno;
  }

  function blok(x, y, z, l, w, b, typ, kol, px, dz = 0, k1 = 0, k2 = 0) {
    bryla(s + x * c - y * sn, t + x * sn + y * c, z, kat, l, w, b, dz, typ, kol, px, k1, k2);
  }

  function drzewo(x, y, z, rozmiar, px, sad = false) {
    const u = s + x * c - y * sn, v = t + x * sn + y * c;
    const n = los(u, v, 3);
    const k = los(u / 91, v / 91);
    const indeks = Math.floor((k * k * 0.78 + los(u, v, 83) * 0.22) * (sad ? 8 : 5));
    const wys = Math.min(22, Math.max(8, rozmiar * (0.85 + n * 0.31)));
    const bok = wys * (0.44 + los(u, v, 6) * 0.24);
    bryla(u, v, z - 0.4, n * Math.PI * 2, bok, bok, wys, 0, G.drzewo, KORONY[indeks], px, 0, 0);
  }

  function dojscie(o, kamien, odDomu, szer) {
    if (!(o.wjazd > odDomu)) return;
    // Front od strony ulicy, w lokalnym –y. Szeroki podjazd wiąże
    // krawędź chodnika z cokołem. Przy większym spadku widać stopnie.
    const od = gl * 0.5 + (o.wjazd + odDomu) * 0.5;
    const dz = o.hWjazdu - h;
    const grubosc = Math.max(2, h + Math.abs(dz) - dol);
    const l = o.wjazd - odDomu;
    if (Math.abs(dz) > 0.72 * l) {
      // Na wysokich tarasach krótki chodnik i winda terenowa zamiast
      // stromego podjazdu. Oba spoczniki są na rzędnych dojść.
      const dzialka = Math.min(szer, 9);
      const baza = Math.min(o.hWjazdu, h);
      blok(0, -od, baza - 0.6, dzialka, l, 0.6, G.plac, kamien, 3);
      blok(0, -od, baza, Math.min(dzialka, 4), l * 0.9, Math.abs(dz) + 2.8, G.szklo, SZKLO, 3);
      blok(0, -od, baza + Math.abs(dz) - 0.42, dzialka, l, 0.42, G.plac, BETON, 3);
      blok(0, -od, baza + Math.abs(dz) + 2.8, dzialka, l, 0.48, G.bryla, BIEL, 3);
      return;
    }
    bryla(s + od * sn, t - od * c, h + dz * 0.5 - grubosc, kat - POL_PI, l,
      szer, grubosc, dz, G.plac, kamien, 3, 0, 0);
    if (Math.abs(dz) > 1.2) {
      const n = Math.min(12, Math.ceil(Math.abs(dz) / 0.22));
      for (let i = 0; i < n; i++) {
        const q = (i + 0.5) / n;
        const poziom = h + dz * q + Math.abs(dz) / (2 * n);
        blok(0, -gl * 0.5 - odDomu - q * l, poziom - Math.abs(dz) / n,
          Math.min(szer * 0.75, 8), l / n, Math.abs(dz) / n + 0.04, G.bryla, BETON, 10);
      }
    }
    // Drzewa rosną przy bokach wejścia. Szerokość koron mieści się
    // w odległości od elewacji, pomiędzy nimi zostaje oś wejścia.
    if (o.typ === 'dom' && dl >= 23 && od - gl * 0.5 >= 3 && los(s, t, 191) < 0.72) {
      const rzad = dl > 72 ? 4 : 2;
      for (let i = 0; i < rzad; i++) {
        const x = (0.32 - (i >> 1) * 0.14) * szer * (i % 2 ? 1 : -1);
        drzewo(x, -od, h + dz * 0.5, 8, 3, true);
      }
    }
  }

  function budynek(o) {
    const m = katalog[o.model];
    rama(o.s, o.t, o.kat, m.dl, m.gl, o.h, o.dol - 3);
    const centrum = o.strefa === 'centrum' || o.strefa === 'handel';
    const kamien = centrum ? 0xb8b3a5 : o.strefa === 'osiedle' ? 0x939da0 : 0x948e80;
    // Każdy budynek ze swoim stopniem. Brzeg jest ścianą oporową od strony
    // spadku. Górna powierzchnia i zero modelu są na tym samym poziomie.
    blok(0, 0, dol, dl + 2.6, gl + 2.6, h - dol, G.fundament, kamien, 0);
    dojscie(o, kamien, 1.3, centrum ? dl : dl * 0.82);
    // Szklane markizy na głównych wejściach galerii. Wysięg pozostawia
    // wolny chodnik, a drzewa po obu stronach nie zasłaniają wejścia.
    if (centrum && dl > 31 && o.wjazd >= 5 && Math.abs(o.hWjazdu - h) < 2.5 && los(s, t, 121) < 0.53) {
      const y = -gl * 0.5, szer = Math.min(13, dl * 0.27);
      blok(0, y - 0.6, h, szer - 1.8, 1.25, 4.65, G.szklo, SZKLO, 3);
      blok(0, y - 2, h + 4.65, szer, 4.15, 0.62, G.bryla, BIEL, 10);
      blok(0, y - 4.12, h + 4.68, szer - 0.3, 0.17, 0.31, G.lampa,
        o.strefa === 'handel' ? CIEPLE : ZIMNE, 10);
    }
    if (h - o.dol > 4 && dl > 25) {
      // Na skarpie wysunięty gzyms oddziela parter od muru oporowego.
      // Między skrajnymi odcinkami zostaje wjazd.
      const bok = dl * 0.18;
      for (let k = -1; k <= 1; k += 2) {
        blok(k * dl * 0.4, -gl * 0.5 - 1.3, h - 0.65, bok, 0.9, 0.62,
          G.bryla, centrum ? MIEDZ : BETON, 10);
      }
    }
  }

  // Na końcu znamy też tyły sąsiednich parcel. Ten sam indeks prostokątów
  // co przy wytyczaniu ulic sprawdza obrys, również przez szew ringu.
  function dziedzince(indeks) {
    const obwod = x => x < 0 ? x + L : x >= L ? x - L : x;
    // Podszyt tylko w zarezerwowanym polu 8 × 8 na ziemi. Korony
    // krzewów korzystają z partii drzew, pień kryje się pod darnią.
    function krzewy() {
      const a = los(s, t, 981) * Math.PI * 2;
      const ile = los(s, t, 37) < 0.6 ? 2 : 3;
      const k = Math.floor(los(s, t, 74) * 4);
      for (let i = 0; i < ile; i++) {
        const q = a + i * 0.88;
        const x = obwod(s + 2.14 * Math.cos(q)), y = t + 2.14 * Math.sin(q);
        const z = teren(x, y), r = los(x, y, i);
        if (z < 1 || Math.abs(z - h) > 0.45 || !wolne(x, y, 1.8)) continue;
        bryla(x, y, z - 0.63, q, 2.4 + r, 2.5, 1.29 + r * 0.75, 0,
          G.drzewo, KORONY[k + (i & 1)], 4);
      }
    }
    // W każdym polu indeksu przechowujemy tylko ostatnio utworzony taras.
    const liczba = Math.max(1, Math.floor(L / 52)), skala = liczba / L;
    const tarasy = new Map();
    function polacz() {
      const a = Math.floor(s * skala), b = Math.floor(t * skala);
      let cel, od = 52;
      for (let j = b - 1; j <= b + 1; j++) for (let i = a - 1; i <= a + 1; i++) {
        const q = tarasy.get(j * liczba + (i + liczba) % liczba);
        if (!q) continue;
        const x = q.s - s - L * Math.round((q.s - s) / L), y = q.t - t;
        const dl = Math.sqrt(x * x + y * y);
        if (dl > od || dl < 21 || Math.abs(q.h - h) > 0.09 * (dl - 7)) continue;
        const u = x / dl, v = y / dl;
        const m = c * v - sn * u, n = q.sn * u - q.c * v;
        // Wyjścia prowadzą środkiem każdego z trzech wolnych boków.
        // Ukośna aleja przez narożnik trafiłaby w donice lub ławki.
        if (Math.abs(m) > 0.24 && m < 0.95 || Math.abs(n) > 0.24 && n < 0.95) continue;
        const sx = obwod(s + x / 2), ty = t + y / 2;
        if (indeks.sprawdz(sx, ty, u, v, dl / 2 - 10.3, 1.7) || !wolne(sx, ty, dl / 2)) continue;
        let ok = true;
        for (let p = 7; p <= dl - 7; p += 5) {
          const z = teren(obwod(s + p * u), t + p * v), wys = h + (q.h - h) * p / dl;
          if (z < 1 || z >= wys || wys - z > 4) { ok = false; break; }
        }
        if (ok) { cel = { sx, ty, u, v, h: q.h }; od = dl; }
      }
      tarasy.set(b * liczba + a, { s, t, c, sn, h });
      if (!cel) return;
      const { sx, ty, u, v } = cel;
      const l = od - 7;
      indeks.dodaj(sx, ty, u, v, l / 2, 1.7);
      bryla(sx, ty, 0.5 * (h + cel.h) - 4.86, Math.atan2(v, u),
        l, 2.85, 5, cel.h - h, G.plac, CHODNIK, Math.max(3, l / 4), 0, 0);
    }
    function plasko(x, y, z, p) {
      for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) {
        const w = teren(obwod(x + i * p), y + j * p);
        if (w < 0.8 || z - w > 4 || z - w < 0.3) return false;
      }
      return true;
    }
    function miejsce(x, y, p, a = 1, b = 0) {
      if (indeks.sprawdz(x, y, a, b, p, p) || !wolne(x, y, p * 1.5)) return false;
      indeks.dodaj(x, y, a, b, p, p);
      return true;
    }
    // Dwa szpalery przy czterech dojściach do Forum. Boczne placyki
    // mają ławki, donice, skierowane ku pieszym światła i dojście od osi.
    for (const o of okolica) {
      if (!o.chodnik) continue;
      const u = o.s2 - o.s1, v = o.t2 - o.t1, l = Math.sqrt(u * u + v * v);
      const n = Math.floor(l / 13);
      for (let j = 0; j < n; j++) for (let k = -1; k <= 1; k += 2) {
        const q = (j + 0.5) / n;
        const x = obwod(o.s1 + u * q - v * k * 11 / l), y = o.t1 + v * q + u * k * 11 / l;
        const g = teren(x, y), z = o.h1 + q * (o.h2 - o.h1);
        if (g < 1 || z < g || z - g > 5 || !plasko(x, y, z, 7) || !miejsce(x, y, 5)) continue;
        rama(x, y, Math.atan2(v, u), 10, 10, z, g - 4);
        blok(0, -k, dol, 10, 12, h - dol, G.plac, BETON, 3);
        blok(0, k, h, 9.2, 5.2, 0.45, G.trawa, 0x73934d, 3);
        drzewo(-1.6, k, h + 0.45, 12, 3, true);
        blok(0, -k * 2.2, h, 5.8, 0.85, 0.59, G.bryla, MIEDZ, 3);
        blok(4, -k * 4, h, 0.6, 0.6, 3.2, G.bryla, STAL, 3);
        blok(4, -k * 4, h + 3.2, 0.74, 0.74, 1.45, G.lampa, CIEPLE, 3);
      }
    }
    // Prześwit za domem decyduje o skali. Na większym podwórzu
    // zmieści się skwer, w klinie między domami pojedyncze drzewo.
    for (const o of okolica) {
      if (o.typ !== 'dom') continue;
      const m = katalog[o.model], cos = Math.cos(o.kat), sin = Math.sin(o.kat);
      const handlowy = o.strefa === 'handel', miejski = handlowy || o.strefa === 'centrum';
      const x = obwod(o.s - sin * (m.gl / 2 + 11.6)), y = o.t + cos * (m.gl / 2 + 11.6);
      const poziom = teren(x, y);
      const losowe = los(o.s, o.t, 823);
      const stol = stolica && Math.abs(o.s - stolica.s) < 730 && Math.abs(o.t - stolica.t) < 730;
      const skwer = poziom > 1 && o.h - poziom < 3.4 && o.h > poziom &&
        (stol || losowe < (miejski ? 0.63 : 0.34)) && plasko(x, y, o.h, 12) && miejsce(x, y, 9.2, cos, sin);
      if (skwer) {
        rama(x, y, o.kat, 17, 17, o.h, poziom - 4);
        const kamien = handlowy ? 0xb19178 : miejski ? BETON : CHODNIK;
        const r = handlowy ? 7.4 : 5.3 + los(s, t, 207) * 1.6;
        const polowa = miejski ? 8.6 : 7.8;
        // Jedno wejście od cokołu. Kończy się na kamiennym tarasie,
        // którego środkowe przejścia można połączyć z sąsiadem.
        // Krótkie dojście znika razem z tarasem, także w pośrednim LOD.
        const odDomu = (10.3 + r) / 2;
        bryla(s + sn * odDomu, t - c * odDomu, dol, kat, miejski ? 6.8 : 3.8, 10.3 - r + 0.15,
          h - dol + 0.04, 0, G.plac, kamien, 3, 0, 0, polowa * 2);
        blok(0, 0, dol, polowa * 2, r * 2, h - dol + 0.07, G.plac, kamien, 3);
        const strona = los(s, t, 311) > 0.5 ? 1 : -1;
        for (let k = -1; k <= 1; k += 2) {
          const u = k * (polowa - 2.75), v = k * strona * (r - 1.55);
          blok(u, v, h + 0.07, 4.7, 2.45, 0.54, G.trawa, handlowy ? 0x839d47 : 0x638d41, 3);
          drzewo(u, v, h + 0.61, 10.5, 3, true);
          if (miejski || k > 0) {
            blok(u, -v, h + 0.06, 4.1, 0.84, 0.53, G.bryla + 16, miejski ? 0x936a50 : MIEDZ, 3);
            if (stol || miejski && los(s, t, 97) < 0.29) {
              blok(u, -v - k * strona * 0.33, h + 0.58, 3.94, 0.16, 0.46, G.bryla + 16, MIEDZ, 7);
            }
          }
          if (miejski) blok(u, -v - k * strona * 0.55, h + 0.07, 4.18, 0.18, 0.54, G.lampa, handlowy ? ZIMNE : CIEPLE, 3);
        }
        polacz();
      } else if (poziom > 1 && miejsce(x, y, 4)) {
        rama(x, y, o.kat, 8, 8, poziom, poziom);
        drzewo(0, 0, poziom, 12, 3, miejski);
        if (stol || losowe > 0.64) krzewy();
      }
      if (!stol && losowe > (miejski ? 0.32 : 0.19)) continue;
      for (let i = -1; i <= 1; i += 2) {
        const u = i * (m.dl / 2 + 9), v = m.gl * 0.21;
        const xx = obwod(o.s + cos * u - sin * v), yy = o.t + sin * u + cos * v;
        const z = teren(xx, yy);
        if (z < 1 || !miejsce(xx, yy, 4)) continue;
        rama(xx, yy, o.kat, 8, 8, z, z);
        drzewo(0, 0, z, 12, 3, true);
        if (stol || losowe < 0.14) krzewy();
      }
    }
    // Naturalnie rozrzucone kępy w klinach między rondem a alejkami.
    for (let i = 0; stolica && i < 2600; i++) {
      const a = i * 2.39996323, d = Math.sqrt(i * 42);
      const x = obwod(stolica.s + Math.cos(a) * d), y = stolica.t + Math.sin(a) * d;
      if (!miejsce(x, y, 4)) continue;
      const z = teren(x, y);
      if (z < 1) continue;
      rama(x, y, a, 8, 8, z, z);
      drzewo(0, 0, z, 9 + 5 * los(x, y, 34), 3, true);
      krzewy();
    }
    okolica.length = 0;
  }

  /** Dwutorowa estakada. Tory biegną środkiem pod zadaszeniem z pasami szkła. */
  function stacja(o) {
    rama(o.s, o.t, o.kat, o.dl, o.gl, o.h, o.dol);
    const dz = o.dz || 0;
    const szer = (gl - 12) * 0.5;
    for (let k = -1; k <= 1; k += 2) {
      const y = k * (6 + szer * 0.5);
      blok(0, y, h - 1.5, dl, szer, 2.3, G.plac, BETON, 0, dz);
      blok(0, k * 6.55, h + 0.8, dl - 1, 0.6, 0.1, G.lampa, CIEPLE, 30, dz);
      const ys = k * (gl * 0.5 - 1.7);
      // Dwa szyby wind od rodzimego gruntu do poziomu peronu.
      const xw = k * dl * 0.29;
      const baza = teren(s + c * xw - sn * y, t + sn * xw + c * y) - 2;
      const wys = h + dz * xw / dl - baza;
      if (wys > 2) {
        blok(xw, y, baza, 6, 4.8, wys + 5.3, G.szklo, SZKLO, 3);
        blok(xw, y + k * 2.7, baza, 7.3, 0.8, wys + 5.9, G.bryla, BETON, 3);
        blok(xw, y + k * 3.14, baza, 0.9, 0.18, wys + 5.9, G.lampa, ZIMNE, 30);
      }
      blok(0, ys, h + 0.8, dl * 0.9, 0.7, 5, G.szklo, SZKLO, 10, dz * 0.9);
      blok(0, y, h + 6.1, dl * 0.98, szer, 1.25, G.bryla, BIEL, 0, dz * 0.98);
      blok(0, ys, h + 7.35, dl * 0.93, 1.5, 0.18, G.szklo, STAL, 10, dz * 0.93);
      blok(0, k * gl * 0.5, h + 6, dl * 0.8, 0.5, 0.6, G.lampa, ZIMNE, 10, dz * 0.8);
      for (let j = -2; j <= 2; j++) {
        blok(j * dl * 0.21, ys, h + 0.6 + j * 0.21 * dz, 1, 1.4, 5.7, G.bryla, STAL, 3);
      }
    }
    blok(0, 0, h + 6.25, dl * 0.88, 12.2, 0.7, G.szklo, SZKLO, 0, dz * 0.88);
    // Mostki poprzeczne i żebra dachu.
    for (let j = -3; j <= 3; j++) {
      blok(j * dl * 0.14, 0, h + 6.8 + j * 0.14 * dz, 1, gl, 0.75, G.bryla, BIEL, 10);
    }
  }

  // Przesunięty pas ma inną długość po wewnętrznej i zewnętrznej łuku,
  // ale te same wysokości na początkowym i końcowym przekroju.
  function pas(y, z, szer, grubosc, kol, px, dz, k1, k2) {
    blok(y * (k1 + k2) * 0.5, y, h + z, dl + 0.1 + y * (k2 - k1),
      szer, grubosc, G.bryla, kol, px, dz, k1, k2);
  }

  function promenada(o, dz, k1, k2) {
    const woda = o.woda || 1;
    pas(woda * (gl * 0.5 - 0.32), -0.07, 0.52, 1.12, STAL, 10, dz, k1, k2);
    if (!o.drzewa || dl < 12) return;
    // Ławki i drzewa po stronie lądu. Od wody ciągła balustrada
    // oraz niskie lampy na pachołkach, wolny środek dla pieszych.
    const n = Math.max(1, Math.floor(dl / 15));
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n - 0.5;
      const x = a * dl, z = h + a * dz, y = 2.9 * woda;
      const skos = k1 * (0.5 - a) + k2 * (0.5 + a);
      blok(x + y * skos, y, z - 0.25, 0.85, 0.85, 1.42, G.bryla, BETON, 3);
      blok(x + y * skos, y, z + 1.15, 0.95, 0.95, 0.34, G.lampa, CIEPLE, 3);
      if (i % 2 === 0) drzewo(x - y * skos, -y, z, 10, 3, true);
      else blok(x - y * skos, -y, z - 0.16, 3.8, 1, 0.76, G.bryla, MIEDZ, 3);
    }
  }

  function droga(o) {
    const ds = o.s2 - o.s1, dt = o.t2 - o.t1;
    const l = Math.sqrt(ds * ds + dt * dt);
    if (l < 0.15) return;
    const typ = G[o.klasa];
    const dz = o.h2 - o.h1;
    const tor = typ === G.kolej, brzeg = typ === G.nabrzeze;
    const szybka = typ === G.autostrada || typ === G.lacznica;
    const glowna = typ === G.aleja || szybka || tor;
    rama(o.s, o.t, Math.atan2(dt, ds), l, o.szer, (o.h1 + o.h2) * 0.5, o.dol);
    // Dwusieczna kąta załamania przecina oba odcinki po tej samej prostej.
    // Krótkie odcinki mają ograniczenie skosu, aby nie odwrócić trójkąta.
    const limit = Math.min(1, dl * 0.94 / gl);
    const k1 = Math.min(limit, Math.max(-limit, Math.tan(kat + POL_PI - o.a1)));
    const k2 = Math.min(limit, Math.max(-limit, Math.tan(kat + POL_PI - o.a2)));
    const most = o.most || szybka || tor;
    const grubosc = most ? (tor ? 2.4 : 1.8) : Math.max(1.6, Math.max(o.h1, o.h2) - dol + 2);
    const kod = typ + zjazd(o.skrzyzowanie1) * 16 + zjazd(o.skrzyzowanie2) * 64;
    // Zapas na zaokrąglenie położenia przekroju na długim łuku ringu.
    blok(0, 0, h - grubosc, dl + 0.19, gl, grubosc, kod,
      tor ? 0x76828b : brzeg ? CHODNIK : ASFALT, glowna ? 0 : 3, dz, k1, k2);

    if (most && o.filar) {
      const baza = Math.min(teren(s, t), h - grubosc) - 2;
      const wys = h - grubosc - baza;
      blok(0, 0, baza, 3.2, Math.max(2.6, gl * 0.23), wys + 0.25, G.bryla, BETON, 3);
      blok(0, 0, h - grubosc - 1.6, 5.4, gl * 0.81, 2, G.bryla, STAL, 10);
    }
    if (brzeg) { if (!o.chodnik) promenada(o, dz, k1, k2); return; }
    // W zbliżeniu światło łapie też pionowy brzeg krawężnika.
    if (!tor && !o.zeroBariery && !o.skrzyzowanie1 && !o.skrzyzowanie2) {
      if (most) {
        const y = gl * 0.5 - 0.48;
        pas(-y, -0.04, 0.76, 1.15, BETON, 30, dz, k1, k2);
        pas(y, -0.04, 0.76, 1.15, BETON, 30, dz, k1, k2);
      } else if (dl > 12 && (typ === G.aleja || typ === G.ulica)) {
        const y = gl * 0.5 - (typ === G.aleja ? 6.5 : 5.5);
        pas(-y, -0.03, 0.42, 0.18, BETON, 80, dz, k1, k2);
        pas(y, -0.03, 0.42, 0.18, BETON, 80, dz, k1, k2);
      }
    }
    if (!o.drzewa || most || dl < 12) return;
    // Szpaler w pasie rozdziału alei, mniejsze drzewa i latarnie na chodniku.
    const n = o.drzewa === 2 ? Math.max(1, Math.floor((dl - 40) / 14)) : 1;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) * 0.5) * 14;
      const z = h + dz * x / dl;
      const strona = (i & 1) === 0 ? 1 : -1;
      const y = strona * (gl * 0.5 - 3.5);
      const skos = k1 * (0.5 - x / dl) + k2 * (0.5 + x / dl);
      if (typ === G.aleja) drzewo(x, 0, z, 15, 3, true);
      else if (typ === G.ulica && i % 2 === 0) drzewo(x + y * skos, y, z, 9.5, 3, true);
      if (i % 3 === 0 && typ !== G.dojazd) {
        const yl = -y;
        blok(x + yl * skos, yl, z - 0.15, 0.33, 0.33, 8, G.bryla, STAL, 10);
        blok(x + yl * skos, yl + strona * 0.56, z + 7.78, 0.74, 1.65, 0.3, G.lampa, CIEPLE, 1.7);
      }
    }
  }

  // Obwód ogrodu po wysokościach ziemi. Współrzędne węzła wyjściowego
  // są wejściem kolejnego odcinka, także na łączeniu z początkiem.
  function ogrod(promien) {
    const n = 16, krok = Math.PI * 2 / n, skos = Math.tan(krok / 2);
    const bok = 2 * promien * Math.sin(krok * 0.5);
    let u = s + c * promien, v = t + sn * promien, z = teren(u, v) + 1.15;
    for (let i = 1; i <= n; i++) {
      const a = kat + i * krok;
      const x = s + Math.cos(a) * promien, y = t + Math.sin(a) * promien;
      const w = teren(x, y) + 1.15;
      const grubosc = Math.max(1.6, Math.max(z, w) - dol);
      bryla((u + x) / 2, (v + y) / 2, (z + w) / 2 - grubosc, a + POL_PI - krok / 2,
        bok + 0.05, 3.2, grubosc, w - z, G.bryla, CHODNIK, 3, skos, -skos);
      if (i % 4 === 0) {
        bryla(x, y, w - 0.25, 0, 0.6, 0.6, 1.35, 0, G.lampa, CIEPLE, 3, 0, 0);
      }
      u = x; v = y; z = w;
    }
    drzewo(0, 0, teren(s, t) - 0.6, 21, 3, true);
  }

  // Forum Aurelii. Wspólna sala obrad i trzy skrzydła z ogrodami
  // na tarasach. Skrzydła obracają się wokół dziedzińca w miarę wzrostu,
  // przeszklone mosty spinają je nad podium. Korony widać od strony dachów.
  function forum() {
    const ZLOTO = 0xe7b272, SZAFIR = 0x285574;
    blok(0, 0, dol, dl, gl, h - dol, G.plac, 0xc3bba4, 0);
    for (let k = -1; k <= 1; k += 2) {
      for (let j = -1; j <= 1; j += 2) {
        blok(37 * k, 21 * j, h, 11, 24, 0.6, G.bryla, STAL, 3);
        blok(37 * k, 21 * j, h + 0.6, 10, 23, 0.15, G.szklo, SZKLO, 3);
        blok(44 * k, 21 * j, h, 1, 25, 0.65, G.lampa, CIEPLE, 3);
        blok(25 * k, 37 * j, h, 36, 4.5, 0.53, G.trawa, 0x7d9940, 10);
        blok(25 * k, 34.6 * j, h, 36.2, 0.62, 0.68, G.bryla, MIEDZ, 10);
        for (let i = 0; i < 4; i++) drzewo(k * (10 + 10 * i), 37 * j, h + 0.53, 11, 3, true);
        // Balustrady przy lustrze wody i kamienne siedziska.
        for (let i = 0; i < 3; i++) {
          blok(30 * k, j * (13 + 7 * i), h, 1, 5.3, 0.65, G.plac, BIEL, 3);
          blok(37 * k, j * (13 + 7 * i), h + 0.74, 0.36, 3, 0.18, G.lampa, ZIMNE, 3);
        }
        // Pierwszy dach jest ogrodem publicznym nad salą obrad.
        blok(k * 23, j * 20.5, h + 14.45, 9.5, 1.8, 0.65, G.plac, BIEL, 3);
        drzewo(k * 24, j * 23, h + 14.45, 8, 3, true);
      }
      blok(0, k * 31, h, 51, 3, 0.5, G.plac, BIEL, 3);
      blok(0, k * 28, h, 47, 3, 1, G.plac, BIEL, 3);
      blok(0, k * 25, h + 1.5, 15, 5.1, 4.9, G.szklo, SZKLO, 10);
      blok(0, k * 25, h + 6.4, 17, 7.3, 0.72, G.bryla, ZLOTO, 10);
      blok(0, k * 28.7, h + 6.5, 16, 0.26, 0.43, G.lampa, CIEPLE, 10);
      for (let m = -4; m <= 4; m++) {
        if (m === 0 || Math.abs(m) === 1) continue;
        blok(m * 5.5, k * 23.8, h + 1.5, 1.3, 1.3, 10.5, G.bryla, BIEL, 10);
      }
      for (let m = 0; m < 6; m++) {
        blok(k * (27.95 + 0.9 * m), 0, h, 0.9, 15, (6 - m) * 0.23, G.plac, BIEL, 10);
      }
    }
    // Dolne tarasy mają oś zgodną z dojściami do Forum.
    blok(0, 0, h, 55, 53, 1.5, G.plac, BIEL, 0);
    blok(0, 0, h + 1.5, 50, 45, 10.5, G.forum, SZAFIR, 0);
    blok(0, 0, h + 12, 58, 52, 2, G.bryla, BIEL, 0);
    blok(0, 0, h + 14, 56, 50, 0.45, G.trawa, ZIELEN, 3);
    blok(0, 0, h + 14, 12, 12, 101, G.forum, SZKLO, 0);
    for (let i = 0; i < 3; i++) {
      const n = 12 - i * 2;
      const faza = 0.38 + i * Math.PI * 2 / 3;
      for (let j = 0; j < n; j++) {
        const a = faza + 0.091 * j, u = Math.cos(a), v = Math.sin(a);
        const z = h + 14 + j * 14;
        const r = 17 + 3 * Math.sin(j * 0.48);
        const bok = 17.8 - 3.9 * (j / n);
        const czesc = (x, y, poziom, dlug, szer, wys, typ, kol, px) =>
          bryla(s + u * x - v * y, t + v * x + u * y, z + poziom, a, dlug, szer, wys, 0, typ, kol, px, 0, 0,
            px === 0 ? 218 : 0, h);
        czesc(r, 0, 0, bok, 17, 14, G.forum, i === 1 ? SZKLO : SZAFIR, 0);
        // Pionowe lamele ceramiczne i złota krawędź szklanego narożnika.
        czesc(r + bok / 2, 5, 0, 1.6, 5.5, 14, G.bryla, BIEL, 0);
        czesc(r + bok / 2, -7, 0, 1, 2, 14, G.bryla, ZLOTO, 0);
        czesc(r + bok / 2 + 0.54, -7.5, 0, 0.36, 0.6, 14, G.lampa, CIEPLE, 3);
        // Zewnętrzne żebra, po dwóch stronach pionu komunikacyjnego,
        // oraz wysunięte wnęki sal z widokiem na plac.
        const strona = i === 1 ? -1 : 1;
        for (let k = -1; k <= 1; k += 2) {
          czesc(r - bok * 0.31, k * 8.67, 0, 1.05, 0.74, 12.6, G.bryla, ZLOTO, 10);
          czesc(r + bok * 0.34, k * 8.67, 0, 0.52, 0.78, 12.6, G.bryla, BIEL, 10);
        }
        czesc(r, strona * 9.12, 4, bok * 0.56, 1.38, 6.1, G.szklo, 0x245a70, 10);
        czesc(r, strona * 9.22, 3.42, bok * 0.59, 1.62, 0.58, G.bryla, BIEL, 10);
        czesc(r, strona * 10, 3.47, bok * 0.54, 0.22, 0.29, G.lampa, ZIMNE, 10);
        const ogrod = j % 3 === 1;
        czesc(r, 0, 12.6, bok + (ogrod ? 7 : 3.6), 20.5, 1.4, G.bryla, BIEL, 0);
        if (ogrod) {
          czesc(r + bok / 2 + 2, 0, 14, 2.7, 18, 0.55, G.trawa, ZIELEN, 3);
          czesc(r + bok / 2 + 3.6, 0, 12.9, 0.36, 19, 0.45, G.lampa, ZIMNE, 3);
          czesc(r + bok / 2 + 3.36, 0, 14, 0.25, 19, 1.4, G.szklo, SZKLO, 10);
          for (let k = -1; k <= 1; k++) {
            czesc(r + bok / 2 + 2.19, k * 5, 14.2, 2.25, 2.4,
              3.5 + los(i, j, k) * 1.6, G.drzewo, KORONY[2 + (i + k + 1) % 4], 3);
          }
          if (j < 8) czesc(8, 0, 8, 17, 8, 5, G.szklo, SZKLO, 0);
        }
        if (j === n - 1) {
          // Trzy obserwatoria. Szczyt najwyższego masztu ma 218 m.
          czesc(r, 0, 14, 12, 14, 4, G.forum, SZKLO, 0);
          czesc(r, 0, 18, 14, 16, 1, G.bryla, ZLOTO, 0);
          czesc(r, 0, 19, 6, 6, 7, G.bryla, BIEL, 0);
          czesc(r, 0, 26, 2.4, 2.4, 17, G.bryla, ZLOTO, 0);
          czesc(r, 0, 43, 1.15, 1.15, 7, G.lampa, ZIMNE, 0);
          for (let k = -1; k <= 1; k += 2) {
            czesc(r + 3.9 * k, 0, 19, 0.89, 1.6, 13, G.bryla, BIEL, 3);
            czesc(r + 3.9 * k, 0, 32, 0.86, 1.4, 2.6, G.lampa, CIEPLE, 3);
            czesc(r, k * 5, 19, 5.4, 0.94, 7.8, G.bryla, STAL, 3);
            czesc(r, k * 5, 26.8, 5.4, 0.98, 0.42, G.lampa, CIEPLE, 3);
          }
        }
      }
    }
  }

  function park(o) {
    rama(o.s, o.t, o.kat, o.dl, o.gl, o.h, o.dol - 2);
    if (o.forum) { forum(); return; }
    const las = o.typ === 'las', plac = o.typ === 'plac';
    const losowe = los(s, t);
    const aktywny = !las && !plac && dl >= 58 && gl >= 36 && losowe < 0.24;
    const okrag = !las && !plac && !aktywny && !o.wjazd && (losowe < 0.58 || h - o.dol > 5);
    const promien = Math.min(dl, gl) * 0.32;
    const rx = Math.min(12.5, dl * 0.265), ry = Math.min(10.5, gl * 0.25);
    if (!las) dojscie(o, CHODNIK, 0, plac ? dl * 0.42 : 3.2);
    // Place miejskie i dziedzińce mają stopień dopasowany do konkretnego
    // obrysu. Większe parki i lasy zachowują naturalną rzeźbę terenu.
    if (plac) {
      blok(0, 0, dol, dl, gl, h - dol, G.plac, 0xbeb9ac, 0);
      const bok = Math.min(dl * 0.26, gl * 0.5);
      if (bok > 8) {
        // Płytki basen z obwódką i ciągiem pionowych rzeźb.
        blok(0, 0, h, bok * 1.55, bok, 0.58, G.bryla, STAL, 3);
        blok(0, 0, h + 0.58, bok * 1.55 - 1, bok - 1, 0.12, G.szklo, 0x388b94, 3);
        for (let i = -1; i <= 1; i++) {
          const wys = bok * (0.32 + los(s, t, 89 + i) * 0.65);
          const x = i * bok * 0.22;
          blok(x, 0, h, bok * 0.105, bok * 0.13, wys, G.bryla, i ? BIEL : MIEDZ, 3);
          blok(x, -bok * 0.07, h + 1, 0.32, 0.3, wys - 1.2, G.lampa, ZIMNE, 10);
        }
      }
    } else if (okrag) {
      ogrod(promien);
    } else if (!las) {
      if (aktywny) {
        blok(0, -gl * 0.25 - 5, dol, 3.2, gl * 0.5 - 10, h - dol, G.plac, CHODNIK, 3);
        blok(0, 0, dol, 34, 20, h - dol, G.plac, STAL, 3);
        blok(0, 0, h, 32, 18, 0.14, G.boisko, 0x317182, 3);
        for (let k = -1; k <= 1; k += 2) {
          blok(15 * k, 0, h + 0.1, 0.5, 4, 1.7, G.bryla, BIEL, 3);
        }
      } else {
        // Alejki otaczają ogród. Od ulicy dojście na poziomie chodnika,
        // we wnętrzu kwartału zejście z tarasu na trawnik.
        for (let k = -1; k <= 1; k += 2) {
          blok(0, k * ry, dol, 2 * rx + 3.2, 3.2, h - dol, G.plac, CHODNIK, 3);
          blok(k * rx, 0, dol, 3.2, 2 * ry - 3.2, h - dol, G.plac, CHODNIK, 3);
          blok(k * rx * 0.56, k * (ry - 1), h, 3.9, 0.73, 0.53, G.bryla, 0x976e54, 3);
        }
        const l = gl * 0.5 - ry - 1.6, od = gl * 0.5 - l / 2;
        const ziemia = teren(s + gl * 0.5 * sn, t - gl * 0.5 * c);
        const dz = o.wjazd ? 0 : ziemia + 0.14 - h;
        if (l > 0) bryla(s + od * sn, t - od * c, dol + dz / 2, kat - POL_PI, l,
          3.2, h - dol, dz, G.plac, CHODNIK, 3, 0, 0, rx * 2);
        drzewo(0, 0, teren(s, t), Math.min(16, 1.32 * ry), 3, true);
      }
    }
    if (plac) {
      if (gl < 16 || dl < 20) return;
      const ile = Math.floor((dl - 6) / 12);
      for (let k = -1; k <= 1; k += 2) {
        const y = (gl * 0.5 - 3) * k;
        blok(0, y, h, dl - 6, 3, 0.35, G.trawa, ZIELEN, 10);
        for (let i = 0; i < ile; i++) drzewo((i - (ile - 1) * 0.5) * 12, y, h + 0.35, 10, 3, true);
      }
      return;
    }
    // Kępy na glebie, bez prostokątnego podestu. Prześwity między nimi
    // wynikają z tego samego pola dla sąsiednich wycinków parku.
    const n = Math.min(las ? 84 : 30, Math.floor(dl * gl / (las ? (dl < 55 ? 108 : 175) : 300)));
    for (let i = 0; i < n; i++) {
      const x = (los(s, t, i * 2 + 5) - 0.5) * (dl - 10);
      const y = (los(s, t, i * 2 + 6) - 0.5) * (gl - 10);
      if (las) {
        if (x * x / (dl * dl) + y * y / (gl * gl) > 0.28) continue;
      } else if (okrag) {
        const r = Math.sqrt(x * x + y * y);
        if (r < 7 || Math.abs(r - promien) < 4.5) continue;
      } else if (aktywny ? Math.abs(x) < 21 && Math.abs(y) < 14 :
        Math.abs(x) < rx + 5 && Math.abs(y) < ry + 5) continue;
      if (!las && !okrag && Math.abs(x) < 5 && y < 0) continue;
      const u = s + x * c - y * sn, v = t + x * sn + y * c;
      const w = teren(u, v);
      if (w < 1 || !wolne(u, v, 5) || (las && los(u / 56, v / 56) < 0.14)) continue;
      drzewo(x, y, w - 0.75, las ? 18 : 13, 3, !las);
    }
  }

  function emituj(o) {
    if (o.forum) stolica = o;
    if (o.chodnik) okolica.push(o);
    if (o.typ === 'dom') {
      const prog = o.strefa === 'centrum' ? 0.76 : o.strefa === 'handel' ? 0.51 : o.strefa === 'osiedle' ? 0.34 : 0.22;
      if (los(o.s, o.t, 271) < prog ||
          (stolica && Math.abs(o.s - stolica.s) < 730 && Math.abs(o.t - stolica.t) < 730)) okolica.push(o);
    }
    if (o.typ === 'dom') budynek(o);
    else if (o.typ === 'droga') droga(o);
    else if (o.typ === 'stacja') stacja(o);
    else if (o.typ === 'park' || o.typ === 'las' || o.typ === 'plac') park(o);
  }
  emituj.zamknij = dziedzince;
  return emituj;
}
