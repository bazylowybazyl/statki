// Celownik superbroni na kanwie nakładki. Wszystkie współrzędne rozkazu są
// w ramie celu lub fizyki. Zmiana kamery po puszczeniu LPM nie obraca rzazu.
// Opis stoi przy kursorze (kursor = centrum informacji, bez pudełek) pismem i barwami interfejsu (`src/gra/interfejs/rysik.js`).
import { emiter, odcinekCiecia, SUPERBRON } from '../../okrety-szkielet/walka/superbronie.js';
import { osDeimosa, wSektorzeDeimosa } from '../../okrety-szkielet/walka/deimos.js';
import { rzutNaEkran } from '../kamera.js';
import { B } from '../interfejs/barwy.js';
import { kmBitwy, luk, naTekst, szerTekstu, tekst } from '../interfejs/rysik.js';

/** Działo osiowe okrętu gracza: superlaser („Olimp”, klawisz 8) albo bateria Deimos / Grot (4). */
const osiowe = (g, rodzaj) => (rodzaj === 'superlaser' ? g?.superlaser : g?.deimos);
/** Stan działa `rodzaj`. Bez rodzaju: tego, które jest w użyciu (okręt z superlaserem ma dwa takie działa, reszta jeden wspólny stan). */
const stan = (fiz, rodzaj) => {
  const g = fiz.gracz, L = g?.superlaser?.stan;
  return L && (rodzaj === 'superlaser' || (!rodzaj && L.faza)) ? L : g?.deimos?.stan || fiz.superbronie?.stan;
};
const KOMUNIKATY = {
  os: 'USTAW DZIÓB NA CEL',
  zajeta: 'SUPERBROŃ W UŻYCIU', czekaj: 'PRZEŁADOWANIE', cel: 'WSKAŻ OKRĘT',
  blokada: 'SUPERBROŃ ZABLOKOWANA', utrata: 'UTRACONO CEL', zasieg: 'POZA ZASIĘGIEM', anulowano: 'ANULOWANO',
  energia: 'ZA MAŁO ENERGII'
};
const KRESKI = [6, 5], PELNA = [];
const zwykle = t => t[0] + t.slice(1).toLowerCase();
/** Miejsce opisu przy kursorze [jednostki]. */
const OPIS = Object.freeze({ odstep: 24, szer: 262, gora: 26, dol: 36 });

export function kierunekGestu(dx, dy) {
  return Math.abs(dx) >= 12 && Math.abs(dx) > Math.abs(dy);
}

function linia(k, a, b) {
  k.beginPath(); k.moveTo(a.x, a.y); k.lineTo(b.x, b.y); k.stroke();
}

function strzalka(k, a, b) {
  const kat = Math.atan2(b.y - a.y, b.x - a.x);
  k.save(); k.translate(b.x, b.y); k.rotate(kat);
  k.beginPath(); k.moveTo(5, 0); k.lineTo(-8, -6); k.lineTo(-5, 0); k.lineTo(-8, 6);
  k.closePath(); k.fill(); k.restore();
}

export class CelownikSuperbroni {
  constructor(ctx, celKursora) {
    this.ctx = ctx; this.celKursora = celKursora;
    this.p = [0,0,0]; this.c = [0,0,0]; this.od = [0,0,0]; this.doP = [0,0,0];
    this.a = {}; this.b = {}; this.q = {};
    /** Pole celownika z opisem [px] — nie wchodzą na nie napisy nakładki (`uloz`). */
    this.pole = { x0: 0, y0: 0, x1: 0, y1: 0 }; this.lewo = false;
    this.reset();
  }

  reset() {
    this.wybor = ''; this.chwyt = null; this.bok = false;
    this.oczekuje = false;
    this.nr = this.nrLasera = 0; this.faza = '';
  }

  poKroku() {
    const fiz = this.ctx.fiz, s = stan(fiz, 'deimos'), L = fiz.gracz?.superlaser?.stan;
    if (!s) return;
    if (s.nr !== this.nr) { this.nr = s.nr; this.odpowiedz(s.wynik); }
    if (L && L.nr !== this.nrLasera) { this.nrLasera = L.nr; this.odpowiedz(L.wynik); }
    this.faza = L?.faza || s.faza;
  }

  odpowiedz(wynik) {
    this.oczekuje = false;
    const txt = KOMUNIKATY[wynik];
    if (txt) this.ctx.komunikatWalki(txt, 'poza');
  }

  anuluj() {
    this.wybor = ''; this.chwyt = null; this.bok = false;
    if (this.oczekuje || stan(this.ctx.fiz)?.faza === 'ladowanie') this.ctx.F.superbron('anuluj');
    this.oczekuje = false;
  }

  wybierz(rodzaj) {
    const g = this.ctx.fiz.gracz;
    if (g?.deimos && rodzaj === 'hexlance') rodzaj = 'deimos';
    if (g?.superlaser && rodzaj === 'gungnir') rodzaj = 'superlaser';
    const ctx = this.ctx, s = stan(ctx.fiz), czeka = stan(ctx.fiz, rodzaj)?.[rodzaj] || 0;
    if (this.oczekuje || this.wybor === rodzaj || s?.faza === 'ladowanie') { this.anuluj(); return; }
    this.anuluj();
    if (ctx.S.pauza || !s || (!osiowe(g, rodzaj) && g?.d.klucz !== 'atlas')) {
      ctx.komunikatWalki(ctx.S.pauza ? 'PAUZA' : 'WYMAGANY ATLAS', 'poza'); return;
    }
    if (s.faza || czeka > 0) {
      ctx.komunikatWalki(s.faza ? KOMUNIKATY.zajeta : SUPERBRON[rodzaj].nazwa + ' · ' + Math.ceil(czeka) + ' s', 'poza');
      return;
    }
    this.wybor = rodzaj;
  }

  /** Wylot działa → `p`. */
  wylot(g, rodzaj) {
    if (rodzaj === 'superlaser' && g.superlaser) osDeimosa(g, this.p, g.superlaser.cfg); else emiter(g, this.p);
  }

  // Znak osi poprzecznej ustalamy w chwili potwierdzenia, także w wolnej kamerze.
  poziom() {
    const r = this.ctx.kam.cam.prawo;
    return this.bok ? ((this.c[0]-this.p[0])*r[1] - (this.c[1]-this.p[1])*r[0] < 0 ? -1 : 1) : 0;
  }

  ustawCel(cel) {
    const g = this.ctx.fiz.gracz;
    if (!cel || !g) return false;
    this.wylot(g, this.wybor);
    if (cel.okret != null) {
      const o = this.ctx.fiz.okrety;
      for (let i = 0; i < o.length; i++) if (o[i].id === cel.okret) {
        o[i].model.zRamyT(cel.lokalny, 0, this.c); return true;
      }
    } else if (this.wybor !== 'gungnir' && cel.punkt) {
      for (let j = 0; j < 3; j++) this.c[j] = cel.punkt[j];
      return true;
    }
    return false;
  }

  wskaznik(typ, e) {
    const ctx = this.ctx;
    // PPM przy trzymanym LPM przychodzi jako pointermove z oboma przyciskami.
    const ppm = (typ === 'down' && e.button === 2) || (typ === 'move' && this.chwyt && (e.buttons & 2));
    if (ppm && (this.wybor || this.oczekuje || this.faza === 'ladowanie')) {
      this.anuluj(); return true;
    }
    if (!this.wybor) return false;
    if (typ === 'move' && this.chwyt) {
      this.bok = this.wybor === 'gungnir' && kierunekGestu(e.clientX - this.x, e.clientY - this.y);
      return false;
    }
    if (e.button !== 0) return false;
    if (typ === 'down') {
      const cel = this.celKursora(ctx);
      if (!this.ustawCel(cel)) { ctx.komunikatWalki(KOMUNIKATY.cel, 'poza'); return true; }
      this.chwyt = cel.okret != null ? { okret: cel.okret, lokalny: [...cel.lokalny] } : { punkt: [...cel.punkt] };
      this.x = e.clientX; this.y = e.clientY; this.bok = false; this.czyj = ctx.fiz.gracz;
    }
    if (typ === 'up' && this.chwyt) {
      this.bok = this.wybor === 'gungnir' && kierunekGestu(e.clientX - this.x, e.clientY - this.y);
      // po resecie w trakcie gestu ten sam numer ma już inny okręt
      if (!ctx.S.pauza && this.czyj === ctx.fiz.gracz && this.ustawCel(this.chwyt)) {
        this.oczekuje = true;
        ctx.F.superbron(this.wybor, this.chwyt, this.poziom());
      }
      else ctx.komunikatWalki(ctx.S.pauza ? 'PAUZA' : KOMUNIKATY.utrata, 'poza');
      this.wybor = ''; this.chwyt = null; this.bok = false;
    }
    return true;
  }

  /** Miejsce opisu tej klatki: przy prawej krawędzi ekranu (szerokość W) po lewej stronie kursora. */
  uloz(mysz, W, u) {
    const p = this.pole; this.lewo = mysz.x + (OPIS.odstep + OPIS.szer) * u > W - 8 * u;
    p.x0 = mysz.x - (this.lewo ? OPIS.odstep + OPIS.szer : 26) * u; p.x1 = mysz.x + (this.lewo ? 26 : OPIS.odstep + OPIS.szer) * u;
    p.y0 = mysz.y - OPIS.gora * u; p.y1 = mysz.y + OPIS.dol * u;
    return p;
  }

  /**
   * u1 — px na jednostkę interfejsu, celownik — pole zwykłego celownika na ekranie albo null: ładowanie, które wypadłoby pod nim, zostawia
   * sam pierścień (sekundy i nazwę pokazuje wtedy celownik).
   */
  rysuj(k, cam, mysz, u1 = cam.viewH / 1080, celownik = null) {
    const ctx = this.ctx, s = stan(ctx.fiz);
    if (!s || (!ctx.fiz.gracz?.deimos && ctx.fiz.gracz?.d.klucz !== 'atlas')) return;
    const lad = s.faza === 'ladowanie', kil = (this.wybor || s.rodzaj) === 'superlaser', seria = (kil || s.rodzaj === 'deimos') && s.faza === 'strzal';
    const rodzaj = this.wybor || ((lad || seria) && s.rodzaj);
    if (!rodzaj) return;
    const laser = rodzaj === 'gungnir', u = ctx.u;
    let jest, poziom = 0;
    if (lad || seria) {
      this.p[0] = s.ax; this.p[1] = s.ay; this.p[2] = s.az;
      this.c[0] = s.cx; this.c[1] = s.cy; this.c[2] = s.cz;
      jest = true; poziom = s.poziom;
    } else {
      jest = this.ustawCel(this.chwyt || (mysz.nad && this.celKursora(ctx)));
      if (jest && laser) poziom = this.poziom();
    }
    const g = ctx.fiz.gracz, mars = kil || rodzaj === 'deimos', cfg = mars ? osiowe(g, rodzaj)?.cfg : null;
    const p = this.p, c = this.c, karta = cfg || SUPERBRON[rodzaj];
    const d = Math.sqrt((c[0]-p[0])**2 + (c[1]-p[1])**2 + (c[2]-p[2])**2);
    if (mars && !jest) this.wylot(g, rodzaj);
    const os = !mars || wSektorzeDeimosa(g, p, c, d, karta);
    const ok = jest && os && d <= karta.zasieg;
    const kolor = !ok ? '#ffb573' : mars ? '#ff6760' : laser ? '#74ffc4' : '#92deff';
    k.save(); k.lineCap = 'round'; k.shadowColor = '#020b11'; k.shadowBlur = 4;
    if (mars) {
      const R = g.model.ramaM.R, a = rzutNaEkran(cam, u.X+p[0], u.Y+p[1], p[2], this.a);
      k.strokeStyle = '#ff7466'; k.globalAlpha = 0.62; k.lineWidth = 1.4; k.setLineDash(KRESKI);
      for (let i = -1; i <= 1; i += 2) {
        const h = Math.tan(karta.kat)*i;
        const b = rzutNaEkran(cam, u.X+p[0]+R[0]+h*R[1], u.Y+p[1]+R[3]+h*R[4], p[2]+R[6]+h*R[7], this.b);
        const dx = b.x-a.x, dy = b.y-a.y, t = 2*Math.max(cam.viewW,cam.viewH)/(Math.max(Math.abs(dx),Math.abs(dy)) || 1);
        b.x = a.x + dx*t; b.y = a.y + dy*t;
        if (a.przed && b.przed) linia(k,a,b);
      }
      k.globalAlpha = 1; k.setLineDash(PELNA);
    }
    k.fillStyle = k.strokeStyle = kolor;
    if (jest) {
      if (laser) odcinekCiecia(p, c, poziom, this.od, this.doP);
      else for (let i = 0; i < 3; i++) {
        this.od[i] = p[i]; this.doP[i] = p[i] + (c[i]-p[i])*karta.zasieg / (d || 1);
      }
      const a = rzutNaEkran(cam, u.X+this.od[0], u.Y+this.od[1], this.od[2], this.a);
      const b = rzutNaEkran(cam, u.X+this.doP[0], u.Y+this.doP[1], this.doP[2], this.b);
      const q = rzutNaEkran(cam, u.X+c[0], u.Y+c[1], c[2], this.q);
      // Dalszy koniec toru Hexlance może wypaść za okiem kamery. Widoczna
      // część biegnie wtedy od wylotu przez kursor aż do krawędzi kadru.
      if (!laser && a.przed && q.przed && !b.przed) {
        const dx = q.x-a.x, dy = q.y-a.y, k = Math.max(cam.viewW,cam.viewH) / (Math.max(Math.abs(dx),Math.abs(dy)) || 1);
        b.x = q.x + k*dx; b.y = q.y + k*dy; b.przed = true;
      }
      if (a.przed && b.przed) {
        k.globalAlpha = 0.19; k.lineWidth = laser ? 10 : 4; linia(k,a,b);
        k.globalAlpha = 1; k.lineWidth = 2; k.setLineDash(KRESKI); linia(k,a,b); k.setLineDash(PELNA);
        strzalka(k,a,b); k.beginPath(); k.arc(a.x,a.y,3,0,Math.PI*2); k.fill();
      }
      if (q.przed) {
        k.lineWidth = 1.6; k.beginPath(); k.arc(q.x,q.y,13,0,Math.PI*2); k.stroke();
        k.beginPath(); k.arc(q.x,q.y,2.4,0,Math.PI*2); k.fill();
      }
    } else if (mysz.nad) {
      k.lineWidth = 1.5; k.beginPath(); k.arc(mysz.x,mysz.y,10,0,Math.PI*2); k.stroke();
    }
    k.shadowBlur = 0; k.shadowColor = 'transparent';
    const q = this.q, przy = (lad || seria) && jest && q.przed ? q : mysz.nad ? mysz : null;
    if (przy) {
      if (lad) luk(k, przy.x, przy.y, 19*u1, 19*u1, -Math.PI/2, -Math.PI/2 + 2*Math.PI*Math.max(0.01, s.u), u1, B.zar, 3.4, 1.7);
      const sposob = mars ? 'z dziobu' : laser ? (poziom ? 'tnie w poprzek' : 'tnie od dołu do góry') : 'przebija na wylot';
      const stanB = seria ? (kil ? naTekst((1-s.u)*karta.karta.superlaser.sustain, 1) + ' s' : 'salwa ' + s.pary + ' z 4') : lad ? naTekst((1-s.u)*karta.karta.chargeTime, 1) + ' s' : kil ? 'gotowy' : 'gotowa';
      const opis = !jest ? 'wskaż cel' : !os ? 'obróć okręt dziobem na cel' : ok ? sposob + ', ' + kmBitwy(d) : 'poza zasięgiem, ' + kmBitwy(d);
      const rada = seria ? 'trzymaj cel przed dziobem' : lad ? 'prawy przycisk przerywa' : !laser ? 'lewy strzela, prawy anuluje'
        : this.chwyt ? 'puść, żeby strzelić, prawy anuluje' : 'przeciągnij w bok, żeby ciąć w poprzek';
      const P = this.uloz(przy, cam.viewW, u1);
      if (celownik && P.x0 < celownik.x1 && P.x1 > celownik.x0 && P.y0 < celownik.y1 && P.y1 > celownik.y0) { k.restore(); return; }
      const nazwa = zwykle(karta.nazwa), osT = this.lewo ? 'right' : 'left', x = przy.x + (this.lewo ? -OPIS.odstep : OPIS.odstep)*u1, y = przy.y;
      const wn = szerTekstu(k, nazwa, 18*u1), ws = szerTekstu(k, stanB, 17*u1);
      tekst(k, nazwa, this.lewo ? x - ws - 9*u1 : x, y - 9*u1, 18*u1, B.kosc, 600, osT, 2.7*u1, 5*u1);
      tekst(k, stanB, this.lewo ? x : x + wn + 9*u1, y - 9*u1, 17*u1, B.plomien, 600, osT, 2.7*u1, 5*u1);
      tekst(k, opis, x, y + 9*u1, 15.5*u1, ok ? B.kosc : B.plomien, 600, osT, 2.6*u1, 5*u1);
      tekst(k, rada, x, y + 27*u1, 14.5*u1, B.drugi, 600, osT, 2.6*u1, 5*u1);
    }
    k.restore();
  }
}
