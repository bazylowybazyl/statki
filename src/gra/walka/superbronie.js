// Celownik superbroni na kanwie nakładki. Wszystkie współrzędne rozkazu są
// w ramie celu lub fizyki. Zmiana kamery po puszczeniu LPM nie obraca rzazu.
// Przy kursorze jest tylko krzyżyk z pierścieniem jak w zwykłym celowniku, bez napisów (decyzja użytkownika 2026-12-27): zielony — strzeli,
// cienki szary — nie doleci albo dziób patrzy obok, błękitny napełnia się z ładowaniem, zielony ubywa z trwającym strzałem.
// Jak strzelać, mówi wiersz nad taśmą broni po wybraniu działa; sekundy i nazwa są na jego kaflu.
import { emiter, odcinekCiecia, odcinekLinii, SUPERBRON } from '../../okrety-szkielet/walka/superbronie.js';
import { osDeimosa, wSektorzeDeimosa } from '../../okrety-szkielet/walka/deimos.js';
import { celKursora as wKadlub } from '../../okrety-szkielet/walka/celowanie.js';
import { rzutNaEkran } from '../kamera.js';
import { BARWA_KOLA, KURSOR, kursorPelny } from '../interfejs/celownik.js';
import { luk } from '../interfejs/rysik.js';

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
const JAK_STRZELAC = {
  hexlance: 'lewy przycisk strzela', gungnir: 'lewy przycisk strzela, z przeciągnięciem w bok tnie w poprzek',
  deimos: 'ustaw dziób na cel, lewy przycisk strzela', superlaser: 'ustaw dziób na cel, lewy przycisk strzela'
};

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
    // hologram celu: kliknięty punkt (`pusty` — obok okrętu), kierunek i środek narysowanej linii cięcia (rama M celu)
    this.celH = { okret: -1, lokalny: [0,0,0] }; this.pusty = false; this.A = [0,0,0]; this.kier = [0,0,0]; this.srodek = [0,0,0]; this.k = [0,0,0]; this.zHolo = this.linia = false; this._jeden = [null];
    /** Pole celownika [px] — nie wchodzą na nie napisy nakładki (`uloz`). */
    this.pole = { x0: 0, y0: 0, x1: 0, y1: 0 };
    this.reset();
  }

  reset() {
    this.wybor = ''; this.chwyt = null; this.bok = this.zHolo = this.linia = false;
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
    this.wybor = ''; this.chwyt = null; this.bok = this.zHolo = this.linia = false;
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
    const jak = rodzaj === 'gungnir' && ctx.hologramCelu?.widac ? 'narysuj linię cięcia na hologramie celu albo kliknij okręt' : JAK_STRZELAC[rodzaj];
    ctx.komunikat?.(`${zwykle((osiowe(g, rodzaj)?.cfg || SUPERBRON[rodzaj]).nazwa)}: ${jak}, prawy anuluje`, 'info', 5);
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
    // nad hologramem celu prawy przycisk obraca okręt, a anuluje dopiero sam klik (moduł interfejsu)
    if (ppm && this.wybor && !this.chwyt && ctx.hologramCelu?.nadHologramem(e.clientX, e.clientY)) return false;
    if (ppm && (this.wybor || this.oczekuje || this.faza === 'ladowanie')) {
      this.anuluj(); return true;
    }
    if (!this.wybor) return false;
    if (typ === 'move' && this.chwyt && this.zHolo) { this.rysujLinie(e); return false; }
    if (typ === 'move' && this.chwyt) {
      this.bok = this.wybor === 'gungnir' && kierunekGestu(e.clientX - this.x, e.clientY - this.y);
      return false;
    }
    if (e.button !== 0) return false;
    if (typ === 'down') {
      this.zHolo = !!ctx.hologramCelu?.nadHologramem(e.clientX, e.clientY); this.linia = false;
      let cel = this.podKursorem();
      // Gungnir tnie przez cały kadłub, więc linię na hologramie wolno zacząć obok okrętu
      this.pusty = this.zHolo && !cel && this.wybor === 'gungnir';
      if (this.pusty) { cel = this.celH; cel.okret = ctx.hologramCelu.ok.id; cel.lokalny.fill(0); }
      if (!this.ustawCel(cel)) { ctx.komunikatWalki(KOMUNIKATY.cel, 'poza'); return true; }
      this.chwyt = cel.okret != null ? { okret: cel.okret, lokalny: [...cel.lokalny] } : { punkt: [...cel.punkt] };
      this.x = e.clientX; this.y = e.clientY; this.bok = false; this.czyj = ctx.fiz.gracz;
      if (this.zHolo) for (let i = 0; i < 3; i++) this.A[i] = cel.lokalny[i];
    }
    if (typ === 'up' && this.chwyt) {
      if (this.zHolo) this.rysujLinie(e);
      else this.bok = this.wybor === 'gungnir' && kierunekGestu(e.clientX - this.x, e.clientY - this.y);
      if (this.pusty && !this.linia) { ctx.komunikatWalki(KOMUNIKATY.cel, 'poza'); this.chwyt = null; this.zHolo = this.pusty = false; return true; }
      // po resecie w trakcie gestu ten sam numer ma już inny okręt
      if (!ctx.S.pauza && this.czyj === ctx.fiz.gracz && this.ustawCel(this.chwyt)) {
        this.oczekuje = true;
        ctx.F.superbron(this.wybor, this.chwyt, this.linia ? [...this.kier] : this.poziom());
      }
      else ctx.komunikatWalki(ctx.S.pauza ? 'PAUZA' : KOMUNIKATY.utrata, 'poza');
      this.wybor = ''; this.chwyt = null; this.bok = this.zHolo = this.linia = false;
    }
    return true;
  }

  /** Cel spod kursora. Nad hologramem tylko to, co kursor naprawdę wskazuje: obok okrętu — null, nie ostatni punkt dział. */
  podKursorem() { const H = this.ctx.hologramCelu; return H?.nad ? H.cel(this.celH) : this.celKursora(this.ctx); }

  /** Gungnir nad hologramem celu: linia od wciśnięcia do kursora wyznacza kierunek cięcia, jej środek — miejsce. Krótkie drgnięcie to zwykły klik. */
  rysujLinie(e) {
    const H = this.ctx.hologramCelu;
    this.linia = this.wybor === 'gungnir' && !!H?.widac && H.ok.id === this.chwyt.okret && H.linia(this.x, this.y, e.clientX, e.clientY, this.kier, this.srodek);
    for (let i = 0; i < 3; i++) this.chwyt.lokalny[i] = this.linia ? this.srodek[i] : this.A[i];
  }

  /** Końce cięcia Gungnira → `od`, `doP` (świat). `s` — stan z rdzenia w czasie ładowania, bez niego to, co gracz teraz rysuje. */
  konce(s, poziom) {
    const k = this.k;
    if (s) { k[0] = s.kx; k[1] = s.ky; k[2] = s.kz; }
    else if (this.linia && this.chwyt) {
      const ok = this.ctx.fiz.okrety.find(o => o.id === this.chwyt.okret), R = ok?.model.ramaM.R, w = this.kier;
      for (let i = 0; i < 3; i++) k[i] = R ? R[i*3]*w[0] + R[i*3+1]*w[1] + R[i*3+2]*w[2] : 0;
    } else k[0] = k[1] = k[2] = 0;
    if (k[0] || k[1] || k[2]) odcinekLinii(this.p, this.c, k, this.od, this.doP); else odcinekCiecia(this.p, this.c, poziom, this.od, this.doP);
  }

  /** Znaki na hologramie celu: linia cięcia, wybrany punkt i miejsce, w które patrzy dziób okrętu z działem osiowym. */
  naHologram(H, jest, laser, mars, ok, g, karta) {
    const Z = H.znaki, m = H.ok.model;
    if (jest) {
      m.doRamy(this.c[0], this.c[1], this.c[2], Z.c); Z.cel = true; Z.celOk = ok;
      if (laser) {
        const a = m.doRamy(this.od[0], this.od[1], this.od[2], this.k); Z.ax = a[0]; Z.ay = a[1]; Z.az = a[2];
        const b = m.doRamy(this.doP[0], this.doP[1], this.doP[2], this.k); Z.bx = b[0]; Z.by = b[1]; Z.bz = b[2]; Z.linia = true;
      }
    }
    if (!mars) return;
    const R = g.model.ramaM.R, p = this.p; this._jeden[0] = H.ok;
    const t = wKadlub(this._jeden, p[0], p[1], p[2], R[0], R[3], R[6], null, karta.zasieg);
    if (t) { Z.o[0] = t.lokalny[0]; Z.o[1] = t.lokalny[1]; Z.o[2] = t.lokalny[2]; Z.os = true; }
  }

  /** Id okrętu, w który teraz celuje superbroń: strzelającej z rdzenia, wybieranej spod kursora. */
  celId(s, wToku, mysz) { return wToku ? s.celId : this.chwyt?.okret ?? (mysz.nad ? this.podKursorem()?.okret ?? -1 : -1); }

  /** Miejsce celownika tej klatki [px]. */
  uloz(mysz, W, u) {
    const p = this.pole, r = (KURSOR.r + KURSOR.gr / 2 + 4) * u;
    p.x0 = mysz.x - r; p.x1 = mysz.x + r; p.y0 = mysz.y - r; p.y1 = mysz.y + r;
    return p;
  }

  /** u1 — px na jednostkę interfejsu, celownik — pole zwykłego celownika na ekranie albo null: ładowanie, które wypadłoby pod nim, mieści się w jego środku. */
  rysuj(k, cam, mysz, u1 = cam.viewH / 1080, celownik = null) {
    const ctx = this.ctx, s = stan(ctx.fiz), H = ctx.hologramCelu;
    if (H) H.znaki.linia = H.znaki.cel = H.znaki.os = false;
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
      jest = !(this.pusty && this.chwyt && !this.linia) && this.ustawCel(this.chwyt || (mysz.nad && this.podKursorem()));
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
      if (laser) this.konce(lad ? s : null, poziom);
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
    }
    k.shadowBlur = 0; k.shadowColor = 'transparent';
    if (H?.widac) this.naHologram(H, jest && this.celId(s, lad || seria, mysz) === H.ok.id, laser, mars, ok, g, karta);
    // punkt celu, a bez niego kursor: ten sam krzyżyk i pierścień, co przy zwykłej broni
    const q = this.q, przy = H?.nadMenu && this.wybor && !this.chwyt ? null : H?.nad && this.wybor ? mysz : jest && q.przed ? q : !lad && !seria && mysz.nad ? mysz : null;
    if (przy) {
      const postep = lad ? s.u : !seria ? 1 : kil ? 1 - s.u : 1 - (s.pary - 1) / 4, barwa = !ok && !lad ? BARWA_KOLA.szara : lad ? BARWA_KOLA.ladunek : BARWA_KOLA.gotowa;
      const P = celownik && this.uloz(przy, cam.viewW, u1);
      if (P && P.x0 < celownik.x1 && P.x1 > celownik.x0 && P.y0 < celownik.y1 && P.y1 > celownik.y0) luk(k, przy.x, przy.y, 19*u1, 19*u1, -Math.PI/2, -Math.PI/2 + 2*Math.PI*Math.max(0.01, postep), u1, barwa, 3.4, 1.7);
      else kursorPelny(k, przy.x, przy.y, u1, barwa, postep, !ok && !lad);
    }
    k.restore();
  }
}
