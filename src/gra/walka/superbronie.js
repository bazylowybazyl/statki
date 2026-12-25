// Celownik superbroni na kanwie nakładki. Wszystkie współrzędne rozkazu są
// w ramie celu lub fizyki. Zmiana kamery po puszczeniu LPM nie obraca rzazu.
import { emiter, odcinekCiecia, SUPERBRON } from '../../okrety-szkielet/walka/superbronie.js';
import { DEIMOS, wSektorzeDeimosa } from '../../okrety-szkielet/walka/deimos.js';
import { rzutNaEkran } from '../kamera.js';

const stan = fiz => fiz.gracz?.deimos?.stan || fiz.superbronie?.stan;
const KOMUNIKATY = {
  os: 'USTAW DZIÓB NA CEL  ±8°',
  zajeta: 'SUPERBROŃ W UŻYCIU', czekaj: 'PRZEŁADOWANIE', cel: 'WSKAŻ OKRĘT',
  blokada: 'SUPERBROŃ ZABLOKOWANA', utrata: 'UTRACONO CEL', zasieg: 'POZA ZASIĘGIEM', anulowano: 'ANULOWANO',
  energia: 'ZA MAŁO ENERGII'
};
const KRESKI = [6, 5], PELNA = [];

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
    this.reset();
  }

  reset() {
    this.wybor = ''; this.chwyt = null; this.bok = false;
    this.oczekuje = false;
    this.nr = 0; this.faza = '';
  }

  poKroku() {
    const s = stan(this.ctx.fiz);
    if (!s) return;
    if (s.nr !== this.nr) {
      this.oczekuje = false;
      this.nr = s.nr;
      const txt = KOMUNIKATY[s.wynik];
      if (txt) this.ctx.komunikatWalki(txt, 'poza');
    }
    this.faza = s.faza;
  }

  anuluj() {
    this.wybor = ''; this.chwyt = null; this.bok = false;
    if (this.oczekuje || stan(this.ctx.fiz).faza === 'ladowanie') this.ctx.F.superbron('anuluj');
    this.oczekuje = false;
  }

  wybierz(rodzaj) {
    if (this.ctx.fiz.gracz?.deimos && rodzaj === 'hexlance') rodzaj = 'deimos';
    const ctx = this.ctx, s = stan(ctx.fiz);
    if (this.oczekuje || this.wybor === rodzaj || s?.faza === 'ladowanie') { this.anuluj(); return; }
    this.anuluj();
    if (ctx.S.pauza || !s || (rodzaj !== 'deimos' && ctx.fiz.gracz?.d.klucz !== 'atlas')) {
      ctx.komunikatWalki(ctx.S.pauza ? 'PAUZA' : 'WYMAGANY ATLAS', 'poza'); return;
    }
    if (s.faza || s[rodzaj] > 0) {
      ctx.komunikatWalki(s.faza ? KOMUNIKATY.zajeta : SUPERBRON[rodzaj].nazwa + ' · ' + Math.ceil(s[rodzaj]) + ' s', 'poza');
      return;
    }
    this.wybor = rodzaj;
  }

  // Znak osi poprzecznej ustalamy w chwili potwierdzenia, także w wolnej kamerze.
  poziom() {
    const r = this.ctx.kam.cam.prawo;
    return this.bok ? ((this.c[0]-this.p[0])*r[1] - (this.c[1]-this.p[1])*r[0] < 0 ? -1 : 1) : 0;
  }

  ustawCel(cel) {
    const g = this.ctx.fiz.gracz;
    if (!cel || !g) return false;
    emiter(g, this.p);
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
      this.x = e.clientX; this.y = e.clientY; this.bok = false;
    }
    if (typ === 'up' && this.chwyt) {
      this.bok = this.wybor === 'gungnir' && kierunekGestu(e.clientX - this.x, e.clientY - this.y);
      if (!ctx.S.pauza && this.ustawCel(this.chwyt)) {
        this.oczekuje = true;
        ctx.F.superbron(this.wybor, this.chwyt, this.poziom());
      }
      else ctx.komunikatWalki(ctx.S.pauza ? 'PAUZA' : KOMUNIKATY.utrata, 'poza');
      this.wybor = ''; this.chwyt = null; this.bok = false;
    }
    return true;
  }

  rysuj(k, cam, mysz) {
    const ctx = this.ctx, s = stan(ctx.fiz);
    if (!s || (!ctx.fiz.gracz?.deimos && ctx.fiz.gracz?.d.klucz !== 'atlas')) return;
    const lad = s.faza === 'ladowanie', seria = s.rodzaj === 'deimos' && s.faza === 'strzal';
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
    const p = this.p, c = this.c, karta = SUPERBRON[rodzaj];
    const d = Math.sqrt((c[0]-p[0])**2 + (c[1]-p[1])**2 + (c[2]-p[2])**2);
    const mars = rodzaj === 'deimos', g = ctx.fiz.gracz;
    if (mars && !jest) emiter(g, p);
    const os = !mars || wSektorzeDeimosa(g, p, c, d);
    const ok = jest && os && d <= karta.zasieg;
    const kolor = !ok ? '#ffb573' : mars ? '#ff6760' : laser ? '#74ffc4' : '#92deff';
    k.save(); k.lineCap = 'round'; k.shadowColor = '#020b11'; k.shadowBlur = 4;
    if (mars) {
      const R = g.model.ramaM.R, a = rzutNaEkran(cam, u.X+p[0], u.Y+p[1], p[2], this.a);
      k.strokeStyle = '#ff7466'; k.globalAlpha = 0.62; k.lineWidth = 1.4; k.setLineDash(KRESKI);
      for (let i = -1; i <= 1; i += 2) {
        const h = Math.tan(DEIMOS.kat)*i;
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
    const x = cam.viewW*0.5, y = 71, w = Math.min(232, x-10);
    k.fillStyle = 'rgba(5,15,23,0.93)'; k.fillRect(x-w,y-22,2*w,52);
    k.fillStyle = kolor; k.fillRect(x-w,y+28,2*w*(lad ? s.u : 1),2);
    k.textAlign = 'center'; k.font = 'bold 13px monospace';
    const tryb = mars ? 'DZIÓB ±8°' : laser ? (poziom ? 'POZIOMO  →' : 'PIONOWO  ↑') : 'PRZEBICIE';
    const opis = seria ? 'SALWA ' + s.pary + '/4' : lad ? 'ŁADOWANIE  ' + ((1-s.u)*karta.karta.chargeTime).toFixed(1) + ' s'
      : !jest ? 'WSKAŻ CEL' : !os ? 'OBRÓĆ OKRĘT' : ok ? Math.round(d) + ' j.' : 'POZA ZASIĘGIEM';
    k.fillText(karta.nazwa + '   /   ' + tryb + '   /   ' + opis, x,y-3,2*w-12);
    k.fillStyle = '#d1e4ed'; k.font = '12px sans-serif';
    k.fillText(seria ? 'Utrzymaj cel w sektorze' : lad ? 'PPM  Anuluj ładowanie' : !laser ? 'LPM  Strzel   ·   PPM  Anuluj'
      : this.chwyt ? 'Przeciągnij, by zmienić kierunek   ·   Puść LPM, by strzelić   ·   PPM  Anuluj'
      : 'Kliknij, by ciąć w pionie   ·   Przeciągnij w bok, by ciąć w poziomie   ·   PPM  Anuluj', x,y+17,2*w-12);
    k.restore();
  }
}
