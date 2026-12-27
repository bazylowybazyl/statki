// Tarasy nad lądem Terra Novy. Łuk s od R01, głębokość t od brzegu planu (bok = −2160 m), dodatnia ku Ziemi.
// Przebieg krawędzi czytają zarówno wyspy zabudowy jak i grunt, który pod nie wchodzi. Nie powtarzamy wysp
// co okres planu. Współrzędne na końcu okrążenia odpowiadają ujemnym kilometrom przy R01.
// Środki dworców miejskich na dużej Ziemi, w metrach. Ich zgodności z dworce21 pilnuje test.
const TN_M1 = 238810, PN_M1 = 1970726, LINIA_EKSPRESU = 15292.7;
const lukOdPortu = (o, luk) => {
  const obwod = o.obwod ?? 2 * Math.PI * o.r;
  return luk - Math.round(luk / obwod) * obwod;
};
const gladko = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const los = i => {
  const h = Math.imul(i ^ (i >>> 13) ^ 0x5bc47f43, 0x6bb9837b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function brzeg(x) {
  const i = Math.floor(x), a = los(i);
  return a + (los(i + 1) - a) * gladko(x - i);
}
function wyspa(s, s0, polowa, glab) {
  const q = (s - s0) / polowa;
  return glab * Math.max(0, 1 - q * q);
}

/** Głębokość wyspy [m]. Przy stoczni i za halą C musi się zmieścić cokół (3900 m).
 * Druga wyspa obejmuje M03 i przystanek ekspresu (ujęcia „Dworzec”, „Aleja” i „Ulice”),
 * szósta przesiadkę TN-M1. */
export function glebiaWyspy21(o, luk) {
  return glebia(lukOdPortu(o, luk));
}
function glebia(s) {
  if (s < -60000 || s > 300000) return 0;
  const g = s < 26000 ? Math.max(wyspa(s, -28600, 31000, 11900), wyspa(s, 1000, 23000, 16000))
    : s < 83000 ? Math.max(wyspa(s, 33000, 6400, 18700), wyspa(s, 55700, 21700, 13100))
    : s < 121000 ? wyspa(s, 98200, 13400, 7250)
    : s < 170000 ? wyspa(s, 142300, 20300, 14800)
    : s < 202000 ? wyspa(s, 185600, 12900, 8350)
    : s < 258000 ? Math.max(wyspa(s, 221500, 17700, 9600), wyspa(s, 237200, 19700, 18900))
    : wyspa(s, 279800, 20100, 13100);
  if (!g) return 0;
  const nierownosc = 2400 * (brzeg(s / 5100) - .5) + 850 * (brzeg(s / 1650) - .5);
  const podDworcem = 17900 * gladko((9500 - Math.abs(s - TN_M1)) / 8000);
  return Math.min(18432, Math.max(podDworcem, g + nierownosc * Math.min(1, g / 4000)));
}

/** Odsiew dla wPorcie21. Pasaż z koleją i ogrody na burcie (t ≤ 0) należą do kanału.
 * Na ostatnich 2 km zostają luźne kwartały. Ujemny promień to pytanie o CAŁĄ komórkę listy,
 * z zapasem na zmianę głębokości wyspy na jej szerokości. */
export function pozaWyspa21(o, luk, t, r) {
  if (t <= 0) return false;
  const s = lukOdPortu(o, luk);
  // Poza odcinkiem startowym zostaje tylko dojazd do PN-M1. W pasie mieszczą się
  // oba portale kolejki alejowej, estakada ekspresu i chodniki przy dworcu.
  if (s - r < -60000 || s + r > 300000) {
    return Math.abs(s - PN_M1) + r > 1800 || Math.abs(t - LINIA_EKSPRESU) + r > 270;
  }
  const g = glebia(s);
  if (r < 0) return t + r * 8 > g;
  if (t + r >= g) return true;
  if (t + r < g - 2000) return false;
  const kwartal = Math.floor(s / 195) + Math.imul(Math.floor(t / 145), 193);
  return t + r + los(kwartal) * Math.min(2000, .66 * g) > g;
}

// Miejsce pod podstawę dworca, port lub Palmę.
export function cofniecieLadu21(o, luk) {
  const s = lukOdPortu(o, luk);
  if (s < -20000 || s > 2000000) return 0;
  const obwod = o.obwod ?? 2 * Math.PI * o.r;
  const K = o.krok ?? obwod / Math.round(obwod / 1892);
  if (s < 80000) {
    const d = Math.min(Math.abs(s - 2.5 * K) - 7.5 * K, Math.abs(s - 26 * K) - 5 * K);
    return 4020 * gladko((5800 - d) / 4200);
  }
  if (s < 1750000) return 0;
  const palma = o.miastoB ? 15000 * gladko((40000 - Math.abs(s - 1014 * K)) / 11200) : 0;
  return Math.max(palma, 15700 * gladko((9600 - Math.abs(s - PN_M1)) / 7300));
}

// Zostawiamy całe wnętrze tunelu oraz kil pod kanałem. Dawny nawis 22,1 km zostaje
// pod Palmą i na obu grodziach zamykających przerwę. Pomiędzy wyspami lico jest na 6,4 km.
// Zmiana szerokości jest liniowa pomiędzy wspólnymi przekrojami obrazu i pola odległości.
export const KROK_TARASU = 400;
function szerokosc(o, s) {
  const przyGrodzi = o.przerwa && (Math.abs(s - o.krok * o.przerwa.od) < 2800 || Math.abs(s - o.krok * o.przerwa.do) < 2800);
  if (przyGrodzi || (s > 1850000 && s < 1990000)) return 22100;
  return Math.min(22100, Math.max(6400, 3100 + glebia(s)));
}
export function szerokoscTarasu(o, luk, wynik) {
  const s = lukOdPortu(o, luk);
  if (s < -61000 || s > 2000000) {
    if (wynik) wynik.stok = 0;
    return 6400;
  }
  const i = Math.floor(s / KROK_TARASU) * KROK_TARASU;
  const a = szerokosc(o, i), stok = (szerokosc(o, i + KROK_TARASU) - a) / KROK_TARASU;
  if (wynik) wynik.stok = stok;
  return a + (s - i) * stok;
}
