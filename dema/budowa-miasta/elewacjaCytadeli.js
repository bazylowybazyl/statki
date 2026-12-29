// Iglica B. Wymiary w metrach, Z w górę. Pasy galerii mają własne współrzędne
// liczone w pokojach, dzięki czemu światło nie ślizga się przy obrocie okrętu.
import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute } from 'three/webgpu';

const PI = Math.PI;

/** Przekrój po torze. Rozdzielamy wierzchołki na kantach przekroju, na łukach
 * normalne są wspólne. Ostatnie pole punktu wybiera materiał do kolejnego punktu. */
function warsztat() {
  const xyz = [], role = [], okna = [], indeks = [];
  function pas(n, tor, profil, pokoje = 0, pietro = 0, odwroc = false) {
    for (let j = 0; j < profil.length - 1; j++) {
      const rola = profil[j][2], start = role.length;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        for (let k = 0; k < 2; k++) {
          const [a, b] = profil[j + k];
          xyz.push(...tor(t, a, b));
          role.push(rola);
          // 256 jednostek na szerokość pokoju. Dwa piętra za jednym okapem.
          okna.push(Math.round(t * pokoje * 256), (pietro + 2 * k) * 256);
        }
        if (i === 0) continue;
        const v = start + i * 2;
        if (odwroc) indeks.push(v - 2, v - 1, v, v, v - 1, v + 1);
        else indeks.push(v - 2, v, v - 1, v, v + 1, v - 1);
      }
    }
  }
  function geometria() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(xyz, 3));
    g.setAttribute('rolaTn', new Float32BufferAttribute(role, 1));
    g.setAttribute('oknaTn', new Uint16BufferAttribute(okna, 2, true));
    g.setIndex(indeks);
    g.computeVertexNormals();
    return g;
  }
  return { pas, geometria };
}

// U wzdłuż ściany, D od osi wieży. Cztery identyczne ćwiartki.
function bok(kat) {
  const c = Math.cos(kat), s = Math.sin(kat);
  return (u, d, z) => [c * d - s * u, s * d + c * u, z];
}

/** Piętra jak w Palma Novie. Podwinięty spód, cofnięta szyba, mosiężny rant.
 * Z daleka zostają przekrój okapu, szyba i mocniejszy gzyms co kilka pięter. */
function galeria(pas, K, daleko, n, tor, z, h, szer, id, glowna) {
  const p = glowna ? 5.2 : 3.35;
  const a = z + h * 0.61;
  const profil = [
    [z, 0, K.tn_atrium], [a, 0, K.tn_grafit],
    [a + 0.44, p - 0.6, glowna ? K.tn_zloto : K.tn_biel_cien],
    [a + 1.15, p, K.tn_biel], [z + h - 0.85, p - 0.3, glowna ? K.tn_zloto : K.tn_biel],
    [z + h, p - 1.5, K.tn_biel_cien], [z + h, -2]
  ];
  if (!daleko && glowna) profil.splice(2, 0,
    [a + 0.15, p - 1.55, K.tn_listwa], [a + 0.35, p - 1.25, K.tn_grafit]);
  if (daleko) profil.splice(4, 1);
  pas(n, tor, profil, szer, id);
}

// Ćwiartka obrysu od osi bramy do osi następnej. Zaokrąglony kwadrat
// przechodzi płynnie przez naroża, a stopień schodzi w kierunku doku.
function obwod(b, promien, potega) {
  return (t, z, d) => {
    const a = t * PI / 2, x = Math.cos(a), y = Math.sin(a);
    const r = (promien(z) + d) / (x ** potega + y ** potega) ** (1 / potega);
    return b(y * r, x * r, z);
  };
}

function tarasy(pas, K, daleko, strona) {
  const b = bok(strona * PI / 2), n = daleko ? 8 : 24;
  const dol = obwod(b, z => 115 - (z - 46) * 0.275, 5);
  const talia = obwod(b, z => 96.85 - (z - 112) * 0.47, 5);
  const korona = obwod(b, z => 45.4 - (z - 272) * 0.13, 7);
  // Przelot do obu doków strony na Z = 79 m (światło 9,4 m).
  pas(n, dol, [[47, -10, K.tn_grafit], [48.5, 2, K.tn_zloto], [49.5, 2, K.tn_biel], [51, 0]]);
  for (const [i, z] of [51, 61.5, 88, 100].entries()) {
    galeria(pas, K, daleko, n, dol, z, i < 2 ? 10.5 : 12, 49 - i * 2, strona * 48 + i * 2, i % 2);
  }
  pas(n, dol, [[72, -2, K.tn_grafit], [72, -14]]);
  pas(n, dol, [[85, -12, K.tn_grafit], [86, 2, K.tn_blekit], [86.6, 2, K.tn_biel], [88, 0]]);
  for (let i = 0; i < 3; i++) {
    galeria(pas, K, daleko, n, talia, 112 + i * 10, 10, 40 - i * 2, strona * 48 + 8 + i * 2, i === 2);
  }
  pas(n, talia, [[142, 0, K.tn_zloto], [142.6, -0.5, K.tn_biel], [145, -8]]);

  // Mostek otacza szyb działa. Pod nim składają się cztery klapy.
  pas(n, korona, [[270.5, -6, K.tn_grafit], [272, 0]]);
  for (let i = 0; i < 2; i++) {
    galeria(pas, K, daleko, n, korona, 272 + i * 9, 9, 24, 40 + strona * 48 + i * 2, i === 1);
  }
  pas(n, korona, [[290, 0, K.tn_grafit], [290.6, 0, K.tn_zloto], [291.3, 0, K.tn_biel], [292.3, -4.4]]);
}

/** Cztery wysokie, wypukłe wykusze. Środek lica cofa się pod koronę.
 * Po bokach dwie ciągłe, ostro zakończone płetwy z krawędzią jak na Aquili. */
function naroznik(pas, K, daleko, strona) {
  const b = bok((strona + 0.5) * PI / 2);
  const szer = z => 21.5 - (z - 154) * 0.081;
  const lico = z => 89.2 - (z - 154) * 0.264 + 4.5 * Math.sin((z - 154) * PI / 118);
  const luk = (t, z, d) => {
    const u = 2 * t - 1;
    return b(szer(z) * u, lico(z) - u * u * 5 + d, z);
  };
  const n = daleko ? 4 : 12;
  pas(n, luk, [[152.4, -10, K.tn_grafit], [154, 0]]);
  for (let i = 0; i < 10; i++) {
    galeria(pas, K, daleko, n, luk, 154 + 11.8 * i, 11.8, 13 - Math.floor(i * 0.55), strona * 48 + 16 + i * 2, i % 4 === 1);
  }
  pas(n, luk, [[272, 0, K.tn_biel], [274, -8]]);
  for (const s of [-1, 1]) {
    const zebro = (t, u, d) => {
      const z = 140 + 143 * t, wybrzuszenie = Math.sin(PI * t);
      const w = 0.4 + (1 - t) * 3.6 + 2.8 * wybrzuszenie;
      return b(s * (szer(z) + (u + 0.42) * w), lico(z) - 7 + d * (0.32 + wybrzuszenie * 0.68), z);
    };
    // Po zewnętrznej stronie płytszy powrót blachy. Tuż po odejściu
    // od kadłuba krawędź ruchomego płata przechodzi za tym żebrem.
    const profil = [
      [-1, -14, K.tn_grafit], [-1, 5, K.tn_zloto], [-0.68, 9, K.tn_biel],
      [0.06, 11, K.tn_biel], [0.87, 7, K.tn_zloto], [1, 4, K.tn_grafit], [1, -7.4]
    ];
    if (!daleko) profil.splice(-1, 0,
      [1, 2.6, K.tn_listwa], [1, 1.92, K.tn_grafit], [1, 0.6, K.tn_biel_cien],
      [1.16, -1.6, K.tn_biel], [1.1, -6.5, K.tn_grafit]);
    pas(daleko ? 5 : 18, zebro, profil, 0, 0, s > 0);

    // Dolne przypory biegną od cokołu do nasady wykusza. Ich rozstaw zostawia
    // wolny wylot doku pomiędzy przyporą a osią każdej bramy.
    const przypora = (t, u, d) => {
      const z = 46 + t * 94, luk = Math.sin(t * PI);
      const os = 28 - 5 * t - 5.2 * luk;
      const r = Math.min(115 - (z - 46) * 0.275, 96.85 - (z - 112) * 0.47) * 2 ** 0.3;
      const szerokosc = 0.36 + 4.7 * (1 - t) + 1.9 * luk;
      const przod = r - 2 * os * os / r + 8.6 * luk - 3.2 * t;
      return b(s * (os + u * szerokosc), przod + d * (1 - 0.76 * t), z);
    };
    pas(daleko ? 5 : 16, przypora, [
      [-1, -12, K.tn_grafit], [-1, 5, K.tn_biel], [-0.31, 7.8, K.tn_zloto],
      [0.03, 7.5, K.tn_biel], [1, 1.6, K.tn_biel_cien], [1, -14]
    ], 0, 0, s > 0);
  }
}

// Boczne kasety serwisowe cokołu. Skos lica jest równoległy do pancerza
// podstawy, a zimne znaczniki po wewnętrznej stronie wskazują wjazd.
function cokol(pas, K, daleko, strona) {
  const b = bok(strona * PI / 2);
  for (const s of [-1, 1]) {
    const kaseta = (t, z, d) => {
      const skos = (z - 29) * 0.6;
      return b(s * (53 + skos + t * (41 - skos)), 139.6 - (z - 21) * 0.25 + d, z);
    };
    pas(1, kaseta, [
      [29.3, 0.3, K.tn_zloto], [30.2, 1.65, K.tn_grafit], [34.8, 1.65, K.tn_biel], [36, -0.5]
    ], 0, 0, s < 0);
    pas(1, (t, z) => kaseta(0.035 + t * 0.23, z, 1.75),
      [[32.2, 0, K.tn_swiatlo], [33.3, 0]], 0, 0, s < 0);
    if (daleko) continue;
    for (let i = 0; i < 10; i++) {
      pas(1, (t, z) => kaseta(0.33 + (i + t * 0.52) * 0.065, z, 1.8),
        [[30.45, 0, K.tn_biel_cien], [34.58, 0]], 0, 0, s < 0);
    }
  }
}

export function elewacjaCytadeli(K, daleko) {
  const w = warsztat();
  for (let i = 0; i < 4; i++) {
    cokol(w.pas, K, daleko, i);
    tarasy(w.pas, K, daleko, i);
    naroznik(w.pas, K, daleko, i);
  }
  return w.geometria();
}

// Lico płata Iglicy w układzie zawiasu klapy. Oś X biegnie wzdłuż
// zawiasu, +Y w głąb kasety. Detal kończy się przed krawędzią spływu.
const naKlape = (x, z, d) => [x, 0.221 * z - 5.34 - d, z];

/** Orzeł z płetwy Augusty (scripts/blender/supercapital_tn/detal.py).
 * Pióra z ukośnym rozcięciem, trzy części trzonu, głowa i ogon. */
function orzel(pas, K) {
  const skala = 23 / 630;
  const polacz = (x0, x1, y0, y1, y2, y3, rola) => {
    const tor = (t, v) => {
      const x = x0 + t * (x1 - x0);
      const a = y0 + (y2 - y0) * t, b = y1 + (y3 - y1) * t;
      return naKlape((x - 350) * skala, 99 + (350 - (a + v * (b - a))) * skala, 2.67);
    };
    pas(1, tor, [[1, 0, rola], [0, 0]]);
  };
  for (const [j, [y, x, h]] of [[216, 651, 104], [264, 621, 187], [311, 588, 263],
    [357, 551, 333], [403, 513, 395], [450, 472, 451]].entries()) {
    const p = j < 4 ? [390, 498 + 5 * j, 510 + 5 * j, x] : [390, x];
    const v = u => y + (h - y) * (u - 390) / (x - 390);
    for (let i = 0; i < p.length; i += 2) {
      const a = p[i], b = p[i + 1];
      polacz(a, b, v(a), v(a) + 32, v(b), v(b) + 32, K.tn_grafit);
      polacz(700 - b, 700 - a, v(b), v(b) + 32, v(a), v(a) + 32, K.tn_grafit);
    }
  }
  for (const [a, b] of [[111, 280], [297, 462], [479, 588]]) polacz(327, 373, a, b, a, b, K.tn_grafit);
  polacz(318, 350, 73, 75, 35, 101, K.tn_zloto);
  polacz(350, 382, 35, 101, 73, 75, K.tn_zloto);
  polacz(327, 350, 598, 600, 598, 665, K.tn_grafit);
  polacz(350, 373, 598, 665, 598, 600, K.tn_grafit);
}

export function pancerzKlapy(K, daleko) {
  const { pas, geometria } = warsztat();
  // Grzbiet o dwóch zbiegających się ostrzach, granatowa wnęka pod złotym kantem.
  const ostrze = (t, u, d) => {
    const z = 42 + t * 80;
    const szer = 1.4 + 16 * (1 - (1 - t) ** 3) - 2.5 * t;
    return naKlape(u * szer, z, d);
  };
  const profil = [
    [-1.17, -0.5, K.tn_grafit], [-1.14, 1, K.tn_grafit], [-0.99, 1, K.tn_zloto],
    [-0.93, 2, K.tn_biel_cien], [-0.82, 2.46, K.tn_biel], [0.82, 2.46, K.tn_biel_cien],
    [0.93, 2, K.tn_zloto], [0.99, 1, K.tn_grafit], [1.14, 1, K.tn_grafit], [1.17, -0.5]
  ];
  pas(daleko ? 4 : 15, ostrze, profil, 0, 0, true);
  for (const koniec of [0, 1]) {
    pas(1, (t, u, d) => ostrze(koniec, u, -0.8 + (d + 0.8) * t), profil, 0, 0, !koniec);
  }
  for (const s of [-1, 1]) {
    const pasBoczny = (t, u, d) => naKlape(s * (20.6 - t * 2.65 + u), 60 + t * 61, d);
    pas(1, pasBoczny, [[-1.6, 0.6, K.tn_grafit], [-0.35, 0.6, K.tn_zloto],
      [0.35, 0.6, K.tn_grafit], [1.5, 0.6]], 0, 0, s > 0);
  }
  pas(1, (t, u, d) => naKlape(u * (0.32 + t), 51 + t * 27, d),
    [[-2.2, 2.62, K.tn_grafit], [-0.52, 2.62, K.tn_blekit], [0.52, 2.62, K.tn_grafit], [2.2, 2.62]], 0, 0, true);
  if (!daleko) {
    orzel(pas, K);
    for (let i = 0; i < 5; i++) {
      const z = 114 + i * 1.26;
      pas(1, (t, h) => naKlape((2 * t - 1) * (5.5 - i * 0.45), h, 2.62),
        [[z, 0, K.tn_grafit], [z + 0.68, 0]]);
    }
  }
  return geometria();
}

/** Po zamknięciu cztery sektory dają jeden pierścień nad szybem działa.
 * Podczas lotu każdy składa się razem z własną pokrywą. */
export function sektorKorony(K, daleko) {
  const { pas, geometria } = warsztat();
  const luk = (t, r, h) => {
    const k = Math.asin(0.52 / r), a = k + (PI / 2 - 2 * k) * t;
    return [-Math.cos(a) * r, Math.sin(a) * r - 36.55, h];
  };
  pas(daleko ? 7 : 20, luk, [
    [1, 0.21, K.tn_zloto], [5, 0.38, K.tn_grafit], [8, 0.39, K.tn_blekit],
    [9, 0.42, K.tn_grafit], [10, 0.48, K.tn_zloto], [11.4, 0.74, K.tn_biel],
    [18, 0.7, K.tn_biel_cien], [19, 0.28, K.tn_grafit], [24, 0.22, K.tn_zloto],
    [25, 0.64, K.tn_biel], [29.5, 0.55, K.tn_grafit], [30.5, 0.18, K.tn_zloto], [31, 0.21]
  ]);
  if (!daleko) {
    // Nawiewy w narożnikach poza pierścieniem.
    for (let i = 0; i < 5; i++) {
      pas(1, (t, r) => {
        const x = (2 * t - 1) * (6 - i * 0.6);
        return [(-r + x) * Math.SQRT1_2, (r + x) * Math.SQRT1_2 - 36.55, 0.24];
      }, [[35 + i * 1.6, 0, K.tn_grafit], [35.84 + i * 1.6, 0]]);
    }
    for (let i = 0; i < 9; i++) {
      pas(2, (t, r, h) => luk((i + 0.14 + t * 0.72) / 9, r, h), [
        [19.9, 0.38, K.tn_biel_cien], [22.1, 0.43, i % 3 === 1 ? K.tn_swiatlo : K.tn_dysza], [23.1, 0.39]
      ]);
    }
  }
  return geometria();
}
