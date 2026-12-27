// Wyrwy w ramie M. Położenie zapamiętujemy przy utracie blachy, mocowania wybieramy
// po nadejściu węzłów z CAŁEJ paczki fizyki. Zegar jest ten sam co w materiale ran.
import { fxRandom } from '../fx/fxRandom.js';
import { OprawyGrodzi } from './oprawyGrodzi.js';
import { ModulyOkretu } from './modulyOkretu.js';
import { wnetrznosciModelu } from '../../okrety-szkielet/wnetrznosci/dane.js';

export const WYRWY = Object.freeze({
  naOkret: 6, zrodla: 64, belkiNaKlatke: 1024, probyOpraw: 1, gaszenie: 3.6
});

function miejsce() {
  return { e: -1, x: 0, y: 0, z: 0, koszt: 0 };
}

function wyrwa() {
  return { x: 0, y: 0, z: 0, n: 0, pierwsza: -1, pole: 0, start: 0, czas: 0, cios: 0, faza: 0, kabel: false,
    nastepna: 0, seria: 0, przebieg: 0, komora: null, odleglosc: 0,
    szukaj: 0, ile: 0, miejsca: [miejsce(), miejsce(), miejsce()],
    ileOpraw: 0, oprawy: null, sprawdzone: null, szukajOpraw: false,
    moc: 0, wiek: -1, puls: new Float64Array(3) };
}

const d2 = (p, x, y, z) => (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2;
const gladko = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);

// Połówki całej belki stykają się w środku, gdzie leży uchwyt oprawy.
export function zywaBelka(ok, e, kol) {
  const a = ok.sz.a[e], b = ok.sz.b[e];
  return !ok.zerw[e] && !ok.sz.niewid?.[e] && !ok.czescWezla[a] && !ok.czescWezla[b]
    && Number.isFinite(ok.X[a * 3]) && Number.isFinite(ok.X[b * 3])
    && (!kol || kol[2 * e] >= 0 || kol[2 * e + 1] >= 0);
}

export function ileLamp(w) {
  if (w.n < 2 || w.pole < 45 ** 2) return 0;
  return w.pole < 90 ** 2 ? 1 : w.pole < 150 ** 2 ? 2 : 3;
}

export function zarWygasa(w, t) {
  return gladko(((t - w.start) / w.czas - 0.32) / 0.63);
}

export function odblask(stan, t) {
  if (!stan || stan.rdzenZniszczony || !(stan.rdzen > 0)) return 0;
  return 2.75 * (3.8 + (1 - stan.rdzen) * (8 + 3 * Math.sin(35 * t) + 2 * Math.sin(71 * t)));
}

export class WyrwyOkretu {
  constructor(ok, komory = wnetrznosciModelu(ok.d, ok.sz, ok.model.P0)) {
    this.komory = komory;
    this.M = ok.stan.M;
    this.skala = Math.min(1.7, Math.sqrt(ok.d.oczko || 1));
    this.plyty = new Uint8Array(this.M.n);
    this.lista = Array.from({ length: WYRWY.naOkret }, wyrwa);
    this.grodzie = ok.d.oprawy?.n ? new OprawyGrodzi(ok, this.lista) : null;
    this.moduly = ok.d.moduly?.n ? new ModulyOkretu(ok) : null;
    // Modele z widocznym rdzeniem podają jego barwę w GLB.
    const rdzen = ok.d.glb.partie.find(p => /rdzen/i.test(p.material.name) && p.material.emissiveFactor);
    const klucz = ok.d.klucz;
    this.barwa = klucz?.endsWith('-tn') || klucz === 'frachtowiec' || klucz === 'bellator'
      ? [0.1, 0.85, 0.9] : rdzen?.material.emissiveFactor ?? [0.05, 0.3, 1];
    this.reset();
  }

  reset() {
    this.moduly?.reset();
    this.plyty.fill(0);
    for (let i = 0; i < this.lista.length; i++) {
      this.lista[i].n = 0;
      this.grodzie?.zwolnij(this.lista[i]);
    }
    this.ile = 0;
    this.smierc = Infinity;
    this.prad = false;
  }

  zgas(t) {
    if (this.smierc === Infinity) this.smierc = this.prad ? t : -Infinity;
  }

  zasilanie(ok, gracz, z, t) {
    if (ok.zniszczony) {
      this.zgas(t);
      return t - this.smierc < WYRWY.gaszenie;
    }
    // Gracz ma dzialajacy = false również w locie. Wrak ustawiony ręcznie nie ma fazy dogasania.
    this.prad = (gracz || ok.dzialajacy) && z.sterowanie && z.kanaly.level > 0;
    return this.prad;
  }

  // Przez granicę funkcji przechodzi rekord, żeby V8 nie pakował każdego ułamka na stercie.
  animuj(w, z, j, t) {
    const smierc = this.smierc;
    w.moc = zarWygasa(w, t) * (smierc < Infinity || z.faza.x >= 2 ? 1 : z.mocObwodu(w.x, j));
    if (w.moc <= 0.002) return;
    // Po śmierci jedno ostatnie zwarcie. Skoki czasu nie odtwarzają zaległych błysków.
    w.wiek = -1;
    if (w.kabel) {
      if (t >= smierc) {
        if (t - smierc < 0.31) w.wiek = t - smierc;
      } else if (t >= w.nastepna + w.seria) {
        w.nastepna = t + 1 + 5 * fxRandom.next();
        w.seria = 0.24 + 0.21 * fxRandom.next();
        w.przebieg = fxRandom.next() * 6.28;
      } else if (t >= w.nastepna) w.wiek = t - w.nastepna;
    }
    const u = t - w.cios, s = t - smierc;
    for (let i = 0; i < Math.max(w.ile, w.ileOpraw); i++) {
      const f = w.faza + i * 2.4;
      // Wspólny okres utrzymuje odstęp faz także po długiej bitwie.
      let moc = 0.625 + 0.375 * Math.sin(t * 2.65 + w.faza + i * 1.4);
      if (u >= 0 && u < 0.56) moc *= u < 0.09 ? 0.04 : 0.55 + 0.45 * Math.sin(55 * u + f);
      if (s >= 0) moc *= (1 - gladko(s / WYRWY.gaszenie)) * (Math.sin(32 * s + f) + Math.sin(13 * s) < -0.3 ? 0.04 : 1);
      w.puls[i] = w.moc * moc;
    }
  }

  napraw(o) {
    this.moduly?.napraw(o);
    const j = this.plyty[o] - 1;
    if (j < 0) return;
    this.plyty[o] = 0;
    const w = this.lista[j];
    w.pole -= this.M.rozmiar[o] ** 2;
    this.grodzie?.zwolnij(w);
    if (--w.n === 0) this.ile--;
  }

  oderwanie(o, x, y, z, t) {
    // Utrata zbiornika wewnątrz nie tworzy drugiego wylotu w jego środku.
    if (this.moduly && this.moduly.poObiekcie[o] >= 0) return;
    if (this.plyty[o] || !Number.isFinite(x + y + z)) return;
    let wolne = -1, mala = -1, j = -1, min = (126 * this.skala) ** 2;
    for (let i = 0; i < this.lista.length; i++) {
      const w = this.lista[i];
      if (!w.n) { if (wolne < 0) wolne = i; continue; }
      // Pojedyncze ślady po Tempestach nie mogą zablokować kolejnej dużej wyrwy.
      if (w.n === 1 && this.plyty[w.pierwsza] === i + 1 && t - w.start > 0.3
        && (mala < 0 || w.start < this.lista[mala].start)) mala = i;
      const d = d2(w, x, y, z);
      if (d < min) { min = d; j = i; }
    }
    if (j < 0) {
      j = wolne >= 0 ? wolne : mala;
      if (j < 0) return;
      const w = this.lista[j];
      if (w.n) this.napraw(w.pierwsza);
      w.pierwsza = o;
      w.x = x; w.y = y; w.z = z; w.pole = 0;
      w.start = t; w.czas = 5.4; w.cios = -Infinity;
      w.faza = fxRandom.next() * 6.28;
      w.kabel = fxRandom.next() < 0.48;
      w.nastepna = t + 4 + fxRandom.next() * 2;
      w.seria = 0.36; w.przebieg = w.faza;
      w.komora = null; w.odleglosc = Infinity;
      w.szukaj = 0; w.ile = 0;
      this.ile++;
    }
    const w = this.lista[j];
    this.plyty[o] = j + 1;
    w.pole += this.M.rozmiar[o] ** 2;
    w.n++;
    if (this.grodzie) {
      w.szukajOpraw = true;
      w.sprawdzone.fill(0);
    }
    // Po zamocowaniu lamp dalsza utrata płyt nie przesuwa ich wzdłuż kadłuba.
    if (t - w.start < 0.3) {
      w.x += (x - w.x) / w.n; w.y += (y - w.y) / w.n; w.z += (z - w.z) / w.n;
    } else {
      w.cios = t;
      if (!w.ile) w.szukaj = 0;
    }
    if (w.n >= 8) w.kabel = true;
    for (let k = this.komory; k; k = k.druga) {
      const r = k.rdzen, d = d2(r, x, y, z);
      if (d < w.odleglosc && d < (2 * r.r + 18) ** 2) { w.odleglosc = d; w.komora = r; }
    }
  }

  trafienie(p, t, profil) {
    for (let j = 0; j < this.lista.length; j++) {
      const w = this.lista[j];
      if (!w.n || d2(w, p[0], p[1], p[2]) > (profil.r + 36) ** 2) continue;
      if (t - w.start < 0.3) w.czas = Math.max(w.czas, profil.czas);
      else w.cios = t;
    }
  }

  wybierzOprawy(ok, t, budzet) {
    if (!this.grodzie || ok.zniszczony) return budzet;
    for (let j = 0; j < this.lista.length && budzet; j++) {
      const w = this.lista[j];
      if (!w.n || t - w.start < 0.3) continue;
      budzet = this.grodzie.wybierz(w, ileLamp(w), this.skala, budzet, this.plyty, j + 1);
    }
    return budzet;
  }

  // Wspólny budżet floty. Wybór rozkładamy na klatki w trakcie stygnięcia.
  // Każda belka jest sprawdzana najwyżej raz na wyrwę, niezależnie od liczby płyt.
  wybierz(ok, kol, t, budzet) {
    if (ok.zniszczony) return budzet;
    const S = ok.sz, X = ok.X, n = S.a.length;
    const zasieg = (85 * this.skala) ** 2, odstep = (25 * this.skala) ** 2;
    for (let j = 0; j < this.lista.length && budzet; j++) {
      const w = this.lista[j];
      if (!w.n || w.szukaj >= n || t - w.start < 0.3 || (!w.kabel && !ileLamp(w))) continue;
      const koniec = Math.min(n, w.szukaj + budzet);
      budzet -= koniec - w.szukaj;
      for (let e = w.szukaj; e < koniec; e++) {
        if (!zywaBelka(ok, e, kol)) continue;
        const a = 3 * S.a[e], b = 3 * S.b[e];
        const x = (X[a] + X[b]) * 0.5, y = (X[a + 1] + X[b + 1]) * 0.5, z = (X[a + 2] + X[b + 2]) * 0.5;
        const d = d2(w, x, y, z);
        if (!(d < zasieg)) continue;
        // Wolimy grubsze wręgi tuż pod poszyciem. Nie zajmujemy obydwu stron tego samego węzła.
        const koszt = d + (S.klasa[e] === 4 ? 350 : 0);
        let slot = w.ile, najgorszy = 0;
        for (let i = 0; i < w.ile; i++) {
          const m = w.miejsca[i];
          if (d2(m, x, y, z) < odstep) { slot = koszt < m.koszt ? i : -1; break; }
          if (m.koszt > w.miejsca[najgorszy].koszt) najgorszy = i;
        }
        if (slot < 0) continue;
        if (slot === 3) {
          if (koszt >= w.miejsca[najgorszy].koszt) continue;
          slot = najgorszy;
        }
        const m = w.miejsca[slot];
        m.e = e; m.x = x; m.y = y; m.z = z; m.koszt = koszt;
        if (slot === w.ile) w.ile++;
      }
      w.szukaj = koniec;
      if (koniec === n) {
        // Najlepszy uchwyt pierwszy, także w wyrwie z jedną lampą.
        for (let i = 1; i < w.ile; i++) {
          const m = w.miejsca[i];
          let k = i;
          while (k && w.miejsca[k - 1].koszt > m.koszt) { w.miejsca[k] = w.miejsca[k - 1]; k--; }
          w.miejsca[k] = m;
        }
      }
    }
    return budzet;
  }
}
