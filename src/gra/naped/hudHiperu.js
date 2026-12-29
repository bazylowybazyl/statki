// Ręczny hipercruise. Pas podaje wysokość i pion, tu są nastawa napędu i droga hamowania.
// Przewidywany koniec hamowania pochodzi z tego samego kroku fizyki.
import { fizykaNaScene } from '../uklad.js';
import { B, ZLOTO } from '../interfejs/barwy.js';
import { granice, klocki, luk, naTekst, odcinek, szerTekstu, tekst } from '../interfejs/rysik.js';
import { punktKrawedzi } from '../interfejs/namiarCial.js';

// Poniżej 1 km jednostką jest metr. Powyżej 100 km wystarczą całe kilometry.
function miara(pam, m, predkosc = false) {
  const krok = m < 1000 ? 1 : m < 100000 ? 100 : 1000, v = Math.round(m / krok);
  if (pam.krok !== krok || pam.v !== v) {
    pam.krok = krok; pam.v = v;
    pam.txt = naTekst(v * krok / (krok === 1 ? 1 : 1000), krok === 100 ? 1 : 0)
      + (krok === 1 ? ' m' : ' km') + (predkosc ? '/s' : '');
  }
  return pam.txt;
}

function pole(g, u, x, y, nazwa, wartosc, kolor) {
  tekst(g, nazwa, x, y - 25 * u, 15 * u, B.drugi, 600, 'center', 2 * u);
  tekst(g, wartosc, x, y, 22 * u, kolor, 600, 'center', 2.4 * u);
}

function grot(g, x, y, r, kat, u, kolor) {
  const a = Math.cos(kat) * r, b = Math.sin(kat) * r;
  odcinek(g, x - a * 0.6 - b * 0.65, y - b * 0.6 + a * 0.65, x + a, y + b, u, kolor, 2.5);
  odcinek(g, x - a * 0.6 + b * 0.65, y - b * 0.6 - a * 0.65, x + a, y + b, u, kolor, 2.5);
}

export function utworzHudHiperu() {
  const pos = [0, 0, 0], ekran = { x: 0, y: 0, depth: 0 }, brzeg = { x: 0, y: 0, a: 0 };
  const aktualna = {}, zadana = {}, hamowanie = {}, limit = {}, pamHamulec = { k: 0 };
  let prog = '', powod = '', opis = '';

  function koniecHamowania(g, E, U, s, p, poleHud, szer) {
    const u = E.u, napis = 'Koniec hamowania', kolor = ZLOTO;
    fizykaNaScene(s.poczatek, p.x, p.y, s.zStartu + p.z, pos);
    s.widok.projectScene(pos[0], pos[1], pos[2], ekran);
    const marg = 52 * u, poza = ekran.depth <= 0 || ekran.x < marg || ekran.x > E.W - marg
      || ekran.y < marg || ekran.y > E.H - s.hud - marg;
    if (poza) punktKrawedzi(ekran.x, ekran.y, ekran.depth, E.W, E.H, marg, s.hud, brzeg);
    const x = poza ? brzeg.x : ekran.x, y = poza ? brzeg.y : ekran.y, r = 11 * u;
    // W pościgu rzut często wypada pod odczytem. Sam grot poniżej zostawia
    // widoczny kierunek, odległość już podaje przyrząd. Pierwszeństwo ma cel.
    if (poleHud && x + r > poleHud.x && x - r < poleHud.x + szer && Math.abs(y - poleHud.y) < 42 * u + r) {
      const pod = poleHud.y + 60 * u;
      if (U.wolne(x - r, pod - r, x + r, pod + r)) {
        U.zajmij(x - r, pod - r, x + r, pod + r, napis);
        grot(g, x, pod, 8 * u, -Math.PI / 2, u, kolor);
      }
      return;
    }
    if (!U.wolne(x - r, y - r, x + r, y + r)) return;
    U.zajmij(x - r, y - r, x + r, y + r, napis);
    if (poza) grot(g, x, y, r, brzeg.a, u, kolor);
    else {
      luk(g, x, y, r, r, 0.5, Math.PI - 0.5, u, kolor, 2);
      luk(g, x, y, r, r, Math.PI + 0.5, 2 * Math.PI - 0.5, u, kolor, 2);
      odcinek(g, x - 2 * u, y, x + 2 * u, y, u, kolor, 2);
    }
    const kier = y > E.H / 2 ? -1 : 1, px = 17 * u;
    const q = U.umiesc(szerTekstu(g, napis, px) + 8 * u, 22 * u, x, y + 26 * u * kier, 'center', kier, 2, pamHamulec, napis);
    if (q) tekst(g, napis, q.x + 4 * u, q.y + 6 * u, px, kolor, 600, 'left', 2.2 * u);
  }

  return function rysujHiper(g, E, U, s) {
    const h = s.hiper;
    if (!h?.reczny3D) return;
    const u = E.u, cx = E.W / 2, w = 432 * u, px = 16 * u;
    const dostepna = miara(limit, h.limit, true);
    if (dostepna !== prog || powod !== h.powod) {
      prog = dostepna; powod = h.powod;
      opis = powod ? `Limit ${prog} · ${powod}` : `Limit ${prog}`;
    }
    // Półkule skanu zaczynają się na 96 u. Przy wskazywaniu czegoś pod tym
    // odczytem celownik zachowuje pierwszeństwo, przyrząd przesuwa się w bok.
    const szer = Math.max(w, szerTekstu(g, opis, px)) + 18 * u;
    const x = U.wolne(cx - szer / 2, 8 * u, cx + szer / 2, 92 * u) ? cx : cx - szer * 0.65;
    const poleHud = U.umiesc(szer, 84 * u, x, 50 * u, 'center', 1, 1, null, 'Hipercruise');
    if (poleHud) {
      const a = poleHud.x + szer / 2, y = poleHud.y - 3 * u, max = Math.max(1, h.vmax);
      const tryb = h.state === 'drop' ? 'Wyjście' : h.orbita ? 'Prędkość oblotu' : 'Prędkość lotu';
      pole(g, u, a - w / 3, y, tryb, miara(aktualna, h.speed, true), B.kosc);
      pole(g, u, a, y, 'Zadana · W/S', miara(zadana, h.zadana, true), B.plomien);
      pole(g, u, a + w / 3, y, 'Droga hamowania', miara(hamowanie, h.drogaHamowania), ZLOTO);
      klocki(g, a - w / 2, y + 9 * u, w, 5 * u, h.speed / max, 40, B.zar, 0.3, 1.6 * u, 2 * u);
      const z = a + w * (granice(h.zadana / max, 0, 1) - 0.5);
      odcinek(g, z, y + 7 * u, z, y + 18 * u, u, B.kosc, 2.5);
      tekst(g, opis, a, y + 39 * u, px, h.zadana > h.limit ? ZLOTO : B.drugi, 600, 'center', 2 * u);
    }
    if (s.orbita?.czujka) return;
    if (h.koniecHamowania && h.drogaHamowania > s.swiat.gracz.dlugosc)
      koniecHamowania(g, E, U, s, h.koniecHamowania, poleHud, szer);
  };
}
