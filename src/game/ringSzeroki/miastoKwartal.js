// ZABUDOWA JEDNEGO KWARTAŁU Z ZIARNA (czysta). Kwartał niesie tylko obrys, rodzaj, liczbę tarasów i ziarno (`miastoWojsko.js`), a stąd wychodzą stopnie
// tarasów i lista domów. Ten sam kwartał daje zawsze te same domy, więc gra może je liczyć dopiero przy oku i wyrzucać za plecami.
// Metry: x wzdłuż obwodu, z w poprzek ringu, h nad zerem lądu. `kat` to kierunek, w który patrzy front domu (0 = +x, π/2 = +z).
import { cofnij, losy, odObrysu, poleWielokata, prostokatWielokata, wSrodku, zaokraglij } from './miastoGeometria.js';

export const KOMORKA = 26, PIETRO_TARASU = 70, STOPIEN_G = 132, COKOL_H = 14;
/** Modele: [nazwa, front (szerokość), głębokość, wysokość] w metrach. Kolejność jest numerem modelu na liście domów. */
export const MODELE = Object.freeze([
  ['tn-bn-117x155-w-z1', 117, 155, 240], ['tn-bn-117x155-w-z2', 117, 155, 240], ['tn-bx-117x104-w-z1', 117, 104, 193], ['tn-bx-117x104-w-z2', 117, 104, 193], ['tn-bw-52x52-h-z1', 52, 52, 157], ['tn-bw-52x52-h-z2', 52, 52, 153],
  ['tn-bs-52x52-h-z1', 52, 52, 140], ['tn-bs-52x52-h-z2', 52, 52, 121], ['tn-bl-52x52-h-z1', 52, 52, 111], ['tn-bl-52x52-h-z2', 52, 52, 139], ['tn-ba-78x26-h-z1', 78, 26, 83], ['tn-ba-78x26-h-z2', 78, 26, 102], ['tn-br-52x26-h-z1', 52, 26, 81], ['tn-br-52x26-h-z2', 52, 26, 105],
  ['tn-bg-26x26-h-z1', 26, 26, 94], ['tn-bg-26x26-h-z2', 26, 26, 113], ['tn-ba-78x26-n-z1', 78, 26, 44], ['tn-ba-78x26-n-z2', 78, 26, 39], ['tn-bd-78x78-n-z1', 78, 78, 36], ['tn-bd-78x78-n-z2', 78, 78, 32], ['tn-br-52x26-n-z1', 52, 26, 37], ['tn-br-52x26-n-z2', 52, 26, 45],
  ['tn-bg-26x26-n-z1', 26, 26, 47], ['tn-bg-26x26-n-z3', 26, 26, 51], ['tn-bk-52x52-d-z1', 52, 52, 19],
  ['tn-dw-78x52-h-z1', 78, 52, 81], ['tn-dw-78x52-h-z2', 78, 52, 81], ['tn-dw-78x52-h-z3', 78, 52, 81], ['tn-wp-52x52-h-z1', 52, 52, 74], ['tn-wp-52x52-h-z2', 52, 52, 74], ['tn-os-104x104-h-z1', 104, 104, 66], ['tn-os-104x104-w-z1', 104, 104, 66], ['tn-os-104x104-w-z2', 104, 104, 66],
  ['tn-kw-104x104-n-z1', 104, 104, 28], ['tn-kw-104x104-n-z2', 104, 104, 28], ['tn-kw-78x78-w-z1', 78, 78, 35], ['tn-kw-78x78-n-z1', 78, 78, 28],
  ['tn-hc-104x104-h-z1', 104, 104, 90], ['tn-hc-104x104-w-z1', 104, 104, 42], ['tn-hc-104x104-w-z3', 104, 104, 42], ['tn-hg-104x78-n-z1', 104, 78, 54], ['tn-hg-104x78-n-z2', 104, 78, 54], ['tn-hw-52x52-h-z1', 52, 52, 59], ['tn-hw-52x52-h-z2', 52, 52, 59], ['tn-hm-78x52-d-z1', 78, 52, 17],
  ['tn-fk-156x156-w-z1', 156, 156, 105], ['tn-fk-156x156-w-z2', 156, 156, 105], ['tn-fk-156x156-w-z3', 156, 156, 105], ['tn-fh-104x104-n-z1', 104, 104, 58], ['tn-fh-104x104-n-z2', 104, 104, 58], ['tn-fh-104x104-n-z3', 104, 104, 57], ['tn-fz-78x54-d-z1', 78, 54, 30], ['tn-fz-78x54-d-z2', 78, 54, 30], ['tn-fo-52x54-d-z1', 52, 54, 47],
  ['tn-bo-elektrownia', 156, 156, 73], ['tn-bo-mala-elektrownia', 52, 52, 57], ['tn-bo-magazyn', 104, 104, 23], ['tn-bo-magazyn-energii', 52, 52, 10], ['tn-bo-oczyszczalnia', 104, 104, 26], ['tn-bo-baza-robotow', 104, 104, 35], ['tn-bo-stacja-mediow', 52, 52, 27], ['tn-bo-szpital', 104, 104, 60], ['tn-bo-przychodnia', 52, 52, 16],
  ['tn-bo-uczelnia', 156, 104, 34], ['tn-bo-szkola', 104, 78, 16], ['tn-bo-stadion-duzy', 234, 208, 63], ['tn-bo-stadion-maly', 156, 130, 45], ['tn-bo-ratusz', 104, 104, 87], ['tn-bo-komisariat', 52, 52, 35], ['tn-bo-straz-pozarna', 78, 52, 35], ['tn-bo-hotel-luksusowy', 104, 104, 169], ['tn-bo-hotel-miejski', 78, 78, 90],
  ['baza-terra-01', 684, 970, 86], ['bateria-terra-01', 512, 526, 340], ['oslona-terra-01', 672, 674, 378], ['zespol-terra-01', 360, 500, 435], ['zespol-terra-03', 360, 500, 412], ['zespol-terra-05', 360, 500, 423], ['zespol-terra-07', 360, 500, 367], ['zespol-terra-08', 360, 500, 318],
  ['wieza-terra-01', 124, 124, 516], ['wieza-terra-05', 124, 124, 472], ['wieza-terra-06', 136, 136, 595], ['wieza-terra-02', 132, 134, 430], ['wieza-terra-07', 124, 124, 382], ['fala_0', 156, 139, 304], ['fala_1', 167, 155, 435], ['fala_2', 173, 172, 536], ['fala_3', 180, 165, 654],
  // Bryły z warsztatu miasta wojskowego (`scripts/blender/miasto_wojskowe/budowle.py`).
  ['mw-hala', 420, 196, 78], ['mw-sekcja', 440, 300, 190], ['mw-kopiec', 150, 116, 22], ['mw-kontenery', 230, 150, 44], ['mw-zbiornik', 200, 200, 176], ['mw-koszary', 208, 92, 34], ['mw-ladowisko', 260, 260, 10]
].map(Object.freeze));
const NR = new Map(MODELE.map((m, i) => [m[0], i])), G = (...p) => MODELE.map((m, i) => i).filter((i) => p.some((q) => MODELE[i][0].startsWith(q)));
const Z = { korony: G('tn-bn', 'tn-bx'), wieze: G('tn-bw', 'tn-bs', 'tn-bl'), front: G('tn-ba-78x26-h', 'tn-br-52x26-h'), slup: G('tn-bg-26x26-h'), niskie: G('tn-ba-78x26-n', 'tn-br-52x26-n', 'tn-bd'), male: G('tn-bg-26x26-n'), dom: G('tn-dw', 'tn-wp'), osiedle: G('tn-os', 'tn-kw-104'), kwartalik: G('tn-kw-78'), handel: G('tn-hc', 'tn-hg'), sklepik: G('tn-hw', 'tn-hm'),
  fabryka: G('tn-fk'), hala: G('tn-fh', 'tn-bo-magazyn'), warsztat: G('tn-fz', 'tn-fo'), zespol: G('zespol-terra'), drapacz: G('wieza-terra'), fala: G('fala_'), biuro1: G('tn-bk', 'tn-bd') };
const jeden = (n) => [NR.get(n)];

/** Co rośnie na dachu kwartału: [grupa, waga], od największych. `ulice` — co ile komórek biegnie ulica, `gesto` — ile wolnych miejsc wolno zostawić zieleni. */
const PRZEPIS = {
  centrum: { ulice: 9, duze: [[Z.fala, 3], [Z.drapacz, 1]], srednie: [[Z.korony, 5], [Z.wieze, 6], [Z.handel, 1.4]], male: [[Z.wieze, 4], [Z.front, 3], [Z.sklepik, 1]], drobne: [[Z.slup, 1]], ileDuzych: .10 },
  dowodztwo: { ulice: 9, duze: [], srednie: [[Z.korony, 6], [Z.wieze, 3]], male: [[Z.wieze, 3], [Z.front, 3]], drobne: [[Z.slup, 1]], ileDuzych: .3 },
  biura: { ulice: 9, duze: [], srednie: [[Z.korony, 4], [Z.wieze, 5], [Z.biuro1, 1.5], [Z.handel, .7]], male: [[Z.wieze, 3], [Z.front, 4], [Z.niskie, 2]], drobne: [[Z.slup, 1], [Z.male, 1]], ileDuzych: .16 },
  sklepy: { ulice: 8, duze: [], srednie: [[Z.handel, 6], [Z.osiedle, 2], [jeden('tn-bo-hotel-luksusowy'), .5], [Z.wieze, 1.5]], male: [[Z.sklepik, 4], [Z.dom, 3], [Z.niskie, 1.5], [jeden('tn-bo-hotel-miejski'), .5]], drobne: [[Z.male, 1]], ileDuzych: .10 },
  mieszkania: { ulice: 9, duze: [[Z.zespol, 3], [Z.fala, 1]], srednie: [[Z.osiedle, 6], [Z.kwartalik, 2], [Z.dom, 4]], male: [[Z.dom, 5], [Z.kwartalik, 2], [Z.sklepik, .7]], drobne: [[Z.male, 1]], ileDuzych: .16 },
  szkoly: { ulice: 9, duze: [[jeden('tn-bo-stadion-duzy'), 1]], srednie: [[jeden('tn-bo-uczelnia'), 4], [jeden('tn-bo-szkola'), 4], [Z.osiedle, 3], [jeden('tn-bo-stadion-maly'), .8]], male: [[Z.kwartalik, 3], [Z.dom, 2], [Z.biuro1, 2]], drobne: [[Z.male, 1]], ileDuzych: .10 },
  szpital: { ulice: 8, duze: [], srednie: [[jeden('tn-bo-szpital'), 6], [jeden('tn-bo-uczelnia'), 1], [Z.osiedle, 1.5]], male: [[jeden('tn-bo-przychodnia'), 3], [Z.dom, 1], [jeden('tn-bo-straz-pozarna'), 1]], drobne: [[Z.male, 1]], ileDuzych: 0 },
  koszary: { ulice: 9, duze: [[jeden('baza-terra-01'), 2], [jeden('oslona-terra-01'), .6], [jeden('bateria-terra-01'), .8], [jeden('mw-ladowisko'), 3]], srednie: [[jeden('mw-koszary'), 9], [Z.osiedle, 1.2], [jeden('tn-bo-baza-robotow'), 1.4], [jeden('tn-bo-ratusz'), .2]], male: [[Z.kwartalik, 2], [Z.niskie, 3], [jeden('tn-bo-komisariat'), .5]], drobne: [[Z.male, 1]], ileDuzych: .34 },
  magazyny: { ulice: 17, duze: [[jeden('mw-hala'), 6], [jeden('mw-kontenery'), 4]], srednie: [[Z.hala, 5], [jeden('mw-kontenery'), 4]], male: [[Z.warsztat, 3], [jeden('tn-bo-stacja-mediow'), 1]], drobne: [], ileDuzych: .9 },
  stocznia: { ulice: 18, duze: [[jeden('mw-sekcja'), 6], [jeden('mw-hala'), 2.4]], srednie: [[Z.fabryka, 4], [jeden('mw-kontenery'), 2], [Z.hala, 2]], male: [[Z.warsztat, 4], [jeden('tn-bo-mala-elektrownia'), .6]], drobne: [], ileDuzych: .85 },
  zaklady: { ulice: 13, duze: [[jeden('mw-hala'), 3], [jeden('mw-zbiornik'), .5]], srednie: [[Z.fabryka, 9], [Z.hala, 4]], male: [[Z.warsztat, 5], [jeden('tn-bo-stacja-mediow'), 1]], drobne: [], ileDuzych: .38 },
  energia: { ulice: 12, duze: [[jeden('mw-zbiornik'), 5]], srednie: [[jeden('tn-bo-elektrownia'), 7], [jeden('tn-bo-oczyszczalnia'), 2], [Z.fabryka, 1.4]], male: [[jeden('tn-bo-mala-elektrownia'), 3], [jeden('tn-bo-magazyn-energii'), 4], [jeden('tn-bo-stacja-mediow'), 1]], drobne: [], ileDuzych: .45 },
  amunicja: { ulice: 9, duze: [], srednie: [[jeden('mw-kopiec'), 1]], male: [], drobne: [], ileDuzych: 0, odstep: 3 },
  rozrzad: { ulice: 20, duze: [[jeden('mw-kontenery'), 5], [jeden('mw-hala'), 1.5]], srednie: [[jeden('mw-kontenery'), 4], [Z.hala, 1]], male: [[Z.warsztat, 1]], drobne: [], ileDuzych: .6 },
  sortownia: { ulice: 14, duze: [[jeden('mw-hala'), 6], [jeden('mw-kontenery'), 4]], srednie: [[Z.hala, 3], [jeden('mw-kontenery'), 4]], male: [[Z.warsztat, 1]], drobne: [], ileDuzych: .9 },
  uslugi: { ulice: 11, duze: [[jeden('mw-hala'), 3], [jeden('mw-zbiornik'), 2.6], [jeden('mw-ladowisko'), 1]], srednie: [[Z.fabryka, 4], [Z.hala, 3], [jeden('tn-bo-baza-robotow'), 2]], male: [[Z.warsztat, 3], [Z.niskie, 2]], drobne: [[Z.male, 1]], ileDuzych: .6 },
  terminal: { ulice: 9, duze: [[jeden('mw-ladowisko'), 1.4], [Z.fala, .6]], srednie: [[Z.handel, 4], [jeden('tn-bo-hotel-luksusowy'), 1.5], [Z.osiedle, 2]], male: [[jeden('tn-bo-hotel-miejski'), 2], [Z.sklepik, 3], [Z.niskie, 2]], drobne: [[Z.male, 1]], ileDuzych: .28 }
};
// Na tarasach stoją obok siebie domy o różnych rzutach i wysokościach, od pawilonu po smukły punktowiec. Jeden rodzaj w rzędzie wyglądał jak pudełka.
const NA_TARASIE = { centrum: [[Z.wieze, 4], [Z.front, 4], [Z.slup, 3], [Z.dom, 2], [Z.sklepik, 2], [Z.niskie, 2]], dowodztwo: [[Z.wieze, 4], [Z.front, 5], [Z.slup, 2], [Z.niskie, 2]], biura: [[Z.wieze, 3], [Z.front, 4], [Z.slup, 3], [Z.niskie, 3], [Z.dom, 2], [Z.sklepik, 1.5], [Z.male, 1.5]], sklepy: [[Z.sklepik, 4], [Z.dom, 4], [Z.niskie, 2], [Z.male, 2]], mieszkania: [[Z.dom, 6], [Z.kwartalik, 1], [Z.male, 2], [Z.niskie, 1]] };

/** Najwyższy zwykły dom w kwartale [m]: opada z odległością od placu, żeby centrum było jedną sylwetką, a nie lasem iglic. */
export const wysokoscDomow = (c) => { const r = Math.sqrt(c[0] ** 2 + (c[1] + 75000) ** 2) / 1000; return 110 + 540 * Math.exp(-((r / 11) ** 2)) + 200 * Math.exp(-((r / 34) ** 2)); };
function wybierz(grupy, los) { let s = 0; for (const [, w] of grupy) s += w; let t = los() * s; for (const [g, w] of grupy) if ((t -= w) <= 0) return g[Math.floor(los() * g.length)]; return grupy[0][0][0]; }

/** Co ile komórek biegnie ulica na dachu i od której się zaczyna. Własny ciąg losowy, więc rysunek dachu nie czeka na ułożenie domów. */
const fazaUlic = (k) => { const l = losy(k.ziarno ^ 0x2f6b13), U = (PRZEPIS[k.rodzaj]?.ulice ?? 11) + 1; return { U, pu: Math.floor(l() * U), pv: Math.floor(l() * U) }; };
const kratkaUlic = (k, O) => { const { U, pu, pv } = fazaUlic(k), c = Math.cos(O.kat), s = Math.sin(O.kat), a = -(Math.floor(O.dl / KOMORKA) / 2 + pu) * KOMORKA, b = -(Math.floor(O.sz / KOMORKA) / 2 + pv) * KOMORKA; return { kat: O.kat, x: O.c[0] + a * c - b * s, z: O.c[1] + a * s + b * c, co: U }; };
/** Kratka ulic na dachu kwartału bez liczenia domów: to samo, co `ulice` z `zabudowaKwartalu`. */
export function uliceKwartalu(k, stopnie = k.stopnie ?? stopnieKwartalu(k)) { const O = prostokatWielokata(stopnie[stopnie.length - 1].p); return O ? kratkaUlic(k, O) : { kat: 0, x: k.c[0], z: k.c[1], co: 12 }; }

/** Stopnie tarasów od dołu: [{ p — obrys ściany, h0, h1 }] nad podstawą kwartału. Ostatni stopień niesie płaski dach z ulicami. */
export function stopnieKwartalu(k) {
  const wy = [], T = k.tarasy ?? 0, r = k.wieza !== undefined ? 260 : 150; let p = k.p, h = 0;
  if (!T) return [{ p: zaokraglij(p, r * .7), h0: 0, h1: COKOL_H }];
  for (let t = 0; t < T; t += 2) {
    const ile = Math.min(2, T - t), q = zaokraglij(p, r); wy.push({ p: q, h0: h, h1: h + ile * PIETRO_TARASU }); h += ile * PIETRO_TARASU;
    if (t + ile < T) { const n = cofnij(p, STOPIEN_G); if (n.length < 3 || poleWielokata(n) < 5e5) break; p = n; }
  }
  return wy;
}

/**
 * Domy kwartału: { stopnie, domy: Float64Array [model, x, z, h, kat] × n, zielen: Float64Array [x, z, h, r] × m, ulice }. `h` liczy się od podstawy kwartału.
 * `ulice` { kat, x, z, co }: kratka dachu. W jej osiach, liczonych w komórkach od punktu (x, z), ulica zajmuje pierwszą komórkę z każdych `co`.
 */
export function zabudowaKwartalu(k) {
  const los = losy(k.ziarno ^ 0x51ed27), stopnie = stopnieKwartalu(k), domy = [], zielen = [], P0 = PRZEPIS[k.rodzaj];
  if (!P0) return { stopnie, domy: new Float64Array(0), zielen: new Float64Array(0), ulice: null };
  const najw = wysokoscDomow(k.c), niskie = (l) => l.map(([g, w]) => [g.filter((m) => MODELE[m][3] <= najw || MODELE[m][0].startsWith('mw-') || MODELE[m][3] < 90), w]).filter(([g]) => g.length), R = { ...P0, duze: niskie(P0.duze), srednie: niskie(P0.srednie), male: niskie(P0.male), drobne: niskie(P0.drobne) };
  // Tarasy: rząd domów wzdłuż każdej ściany, frontem na ulicę pod spodem.
  const T = NA_TARASIE[k.rodzaj];
  if (T) for (let s = 0; s + 1 < stopnie.length; s++) {
    const p = stopnie[s].p, wew = stopnie[s + 1].p, h = stopnie[s].h1;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz); if (l < 60) continue;
      const ux = dx / l, uz = dz / l, nx = -uz, nz = ux; let t = 20 + los() * 14;
      while (t < l - 26) {
        const m = wybierz(T, los), [, w, g] = MODELE[m]; if (t + w > l - 8) { t += 26; if (l - t < 60) break; continue; }
        const od = 34 + g / 2, x = a[0] + ux * (t + w / 2) + nx * od, z = a[1] + uz * (t + w / 2) + nz * od;
        if (g < 90 && !wSrodku(wew, x + nx * (g / 2 + 6), z + nz * (g / 2 + 6))) domy.push(m, x, z, h, Math.atan2(-nz, -nx)); else zielen.push(x, z, h, 16);
        // Między domami skwery: trzy, cztery drzewa w przerwie i pojedyncze przy barierce.
        const przerwa = los() < .38 ? 58 + 40 * los() : 14, drzewko = (s, wglab) => zielen.push(a[0] + ux * s + nx * wglab, a[1] + uz * s + nz * wglab, h, 11); if (przerwa > 30) for (let s = 14; s < przerwa - 6; s += 17 + 9 * los()) if (t + w + s < l - 6) drzewko(t + w + s, 18 + 34 * los()); if (los() < .55) drzewko(t + w * los(), 13); t += w + przerwa;
      }
    }
  }
  // Dach albo grunt kwartału: komórki 26 m w osi dłuższego boku.
  const szczyt = stopnie[stopnie.length - 1], p = szczyt.p, h = szczyt.h1, O = prostokatWielokata(p); if (!O) return { stopnie, domy: Float64Array.from(domy), zielen: Float64Array.from(zielen), ulice: null };
  const c = Math.cos(O.kat), sn = Math.sin(O.kat), nu = Math.floor(O.dl / KOMORKA), nv = Math.floor(O.sz / KOMORKA), wolne = new Uint8Array(nu * nv), u0 = -nu * KOMORKA / 2, v0 = -nv * KOMORKA / 2, brzeg = T ? 34 : 24;
  const W = (u, v) => [O.c[0] + u * c - v * sn, O.c[1] + u * sn + v * c], kX = k.wieza !== undefined ? k.c : null, kR = k.rWiezy ?? 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const [x, z] = W(u0 + (i + .5) * KOMORKA, v0 + (j + .5) * KOMORKA); wolne[j * nu + i] = odObrysu(p, x, z) > brzeg && !(kX && (x - kX[0]) ** 2 + (z - kX[1]) ** 2 < (kR + 60) ** 2) ? 1 : 0; }
  const zajmij = (i, j, w, g) => { for (let b = j; b < j + g; b++) for (let a = i; a < i + w; a++) wolne[b * nu + a] = 0; }, jest = (i, j, w, g) => { if (i < 0 || j < 0 || i + w > nu || j + g > nv) return false; for (let b = j; b < j + g; b++) for (let a = i; a < i + w; a++) if (!wolne[b * nu + a]) return false; return true; };
  const postaw = (m, i, j, w, g, obrot) => { const [x, z] = W(u0 + (i + w / 2) * KOMORKA, v0 + (j + g / 2) * KOMORKA); domy.push(m, x, z, h, O.kat + obrot); zajmij(i, j, w, g); };
  const kom = (x) => Math.max(1, Math.round(x / KOMORKA + .2)), wym = (m, obrocony) => { const [, w, g] = MODELE[m]; return obrocony ? [kom(g), kom(w)] : [kom(w), kom(g)]; };
  // Największe bryły najpierw, w losowych miejscach, z odstępem jednej komórki.
  if (R.duze.length && R.ileDuzych) {
    const cel = R.ileDuzych * nu * nv; let zajete = 0;
    for (let proba = 0; proba < 260 && zajete < cel; proba++) {
      const m = wybierz(R.duze, los), ob = los() < .5, [w, g] = wym(m, ob), i = Math.floor(los() * (nu - w + 1)), j = Math.floor(los() * (nv - g + 1)); if (nu < w || nv < g) continue;
      if (!jest(Math.max(0, i - 1), Math.max(0, j - 1), Math.min(nu, i + w + 1) - Math.max(0, i - 1), Math.min(nv, j + g + 1) - Math.max(0, j - 1))) continue;
      postaw(m, i, j, w, g, (ob ? 0 : Math.PI / 2) + (los() < .5 ? Math.PI : 0)); zajmij(Math.max(0, i - 1), Math.max(0, j - 1), Math.min(nu, i + w + 1) - Math.max(0, i - 1), Math.min(nv, j + g + 1) - Math.max(0, j - 1)); zajete += (w + 1) * (g + 1);
    }
  }
  const { U, pu, pv } = fazaUlic(k);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if ((i + pu) % U === 0 || (j + pv) % U === 0) wolne[j * nu + i] = 0;
  for (const [grupa, krok] of [[R.srednie, 1], [R.male, 1], [R.drobne, 1]]) {
    if (!grupa.length) continue;
    for (let j = 0; j < nv; j += krok) for (let i = 0; i < nu; i += krok) {
      if (!wolne[j * nu + i]) continue;
      for (let proba = 0; proba < 3; proba++) {
        const m = wybierz(grupa, los), ob = los() < .5, [w, g] = wym(m, ob), od = R.odstep ?? 0; if (!jest(i, j, w + od, g + od)) continue;
        // Front patrzy na bliższą ulicę.
        const plus = ob ? (i + w / 2 + pu) % U > U / 2 : (j + g / 2 + pv) % U > U / 2; postaw(m, i, j, w, g, ob ? (plus ? 0 : Math.PI) : (plus ? Math.PI / 2 : -Math.PI / 2)); if (od) zajmij(i, j, w + od, g + od); break;
      }
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (wolne[j * nu + i] && los() < .8) { const [x, z] = W(u0 + (i + .3 + .4 * los()) * KOMORKA, v0 + (j + .3 + .4 * los()) * KOMORKA); zielen.push(x, z, h, 9 + 5 * los()); }
  return { stopnie, domy: Float64Array.from(domy), zielen: Float64Array.from(zielen), ulice: kratkaUlic(k, O) };
}
