// ============================================================
// NOWA GRA — OBRAZ „WNĘTRZNOŚCI” OKRĘTU (strona): zdarzenia kroku rdzenia (`src/okrety-szkielet/wnetrznosci/` — migawka,
// lustro `fiz.wnetrznosci.zdKroku`) → wybuchy na GAZIE gry (`src/3d/explosions/` + `src/3d/gas/`: kula ognia, strumienie
// gazu z miejsca wybuchu, żar, odłamki, DYM, który się rozchodzi i znika — „dym, co był wcześniej, jak statek ginął”).
//
//  - RDZEŃ (wybuch reaktora): nowy efekt według wzoru z Nexusa (`wybuchReaktora.js`, przełącznik F2 „Wybuch reaktora”);
//    wariant dawny — na gazie: duży wybuch w komorze (profil `capital`, rozmiar z długości kadłuba), po chwili drugi wzdłuż
//    osi kadłuba (`cut` — strumienie gazu z rozerwanego środka) i dwa mniejsze wtórne w płytach obok;
//  - ŚMIERĆ przez rozpad konstrukcji: wybuch w środku (`capital`, mniejszy niż reaktor; dym z niego) i 3–4
//    mniejsze wybuchy wtórne w różnych miejscach kadłuba przez ~2 s.
// Punkty wtórnych są w RAMIE M okrętu (płyty modelu) i jadą z nim (wrak dryfuje) — świat liczony w chwili wybuchu z lustra.
// Wysokość: opcja `z` fabryki (kamery 3D — domena gazu, źródła, żar, błysk na prawdziwym z). Czas: kroki fizyki (`fiz.czas`
// — pauza = sekwencja stoi), losowość `fxRandom`. Obraz nie zmienia wyniku gry.
// WeaponFx: fabryka podpina hak `muzzleGas` (gaz z lufy armat i Yamato) — gra go nie miała, zdejmujemy go (wygląd i koszt
// walki bez zmian; włączenie gazu z luf to osobna decyzja).
// ============================================================
import { Core3D } from '../../3d/core3d.js';
import { WeaponFx } from '../../3d/weapons/weaponFx.js';
import { createExplosionFactory } from '../../3d/explosions/explosionFx.js';
import { fxRandom } from '../../3d/fx/fxRandom.js';
import { TYP_WN, ZD_WN } from '../../okrety-szkielet/wnetrznosci/wnetrznosci.js';
import { POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { POWROT } from '../../okrety-szkielet/plyty/powrotFali.js';
import { fizykaNaGre, predkoscNaGre } from '../uklad.js';
import { DamageFx, DAMAGE_STYLE, HP_KIND } from '../../3d/damageFx/damageFx.js';
import { KolejkaWybuchow } from './kolejkaWybuchow.js';
import { ObrazWybuchuReaktora } from './wybuchReaktora.js';
import { Dekompresja } from './dekompresja.js';
import { SmugaWyrw } from './smugaWyrw.js';

/** Rodzaj stanowiska z rekordu rdzenia (`rodzajStanowiska`: 0 naboje, 1 ogniwa, 2 rakiety) → odmiana efektu. */
const RODZAJ_HP = [HP_KIND.KINETIC, HP_KIND.ENERGY, HP_KIND.ROCKET];
/** Wysokość warstwy receptur zniszczeń (`.z(22…32)`) — odejmowana od wysokości zdarzenia (obraz na prawdziwym z). */
const WARSTWA_ZNISZCZEN = 24;

/** Strojenie sekwencji (rozmiar = ułamek długości kadłuba; jednostka `size` fabryki — kula ognia R = size × profil.fire). */
export const OBRAZ_WNETRZNOSCI = {
  rdzen: { size: POWROT.reaktor.size, sizeMax: POWROT.reaktor.sizeMax, cut: 0.1, cutPo: 0.28, wtorne: 2, wtorneSize: 0.05, wtorneOd: 0.5, wtorneDo: 1.6 },
  smierc: { size0: 0.13, size0Max: 180, wtorne: [3, 4], size: [0.05, 0.085], od: 0.25, do: 2.2 },
  upadek: { max: 260, wtorne: 3, size: [0.32, 0.5], od: 0.15, do: 1.1 },   // wrak uderza w planetę
  maksKolejki: 64,
  // A/B kosztu (hak narzędzi `strojenie`): wybuchy na gazie i efekty zniszczeń z dema osobno
  wybuchy: true, zniszczenia: true
};

/**
 * Hamowanie kłębu gazu [1/s] przy wraku `s` (`zbierzSpadki`): w próżni leci z wrakiem, w gęstym powietrzu staje w ułamku sekundy
 * i zostaje z tyłu. Gęstość wychodzi z naporu i prędkości; wolny wrak jest już przy ziemi.
 */
export function oporGazu(s) {
  if (s.lezy || s.v < 30) return s.h < 20000 ? 5 : 0;
  const ro = 2 * s.q / (s.v * s.v);
  return 5 * ro / (ro + 0.01);
}

export class ObrazWnetrznosci {
  constructor(ctx) {
    this.ctx = ctx;
    this.wybuch = null;
    // kolejka wybuchów opóźnionych: OBIEKT okrętu lustra, punkt w ramie M, chwila fizyki (reset — `poResecie`)
    this.kolejka = new KolejkaWybuchow(OBRAZ_WNETRZNOSCI.maksKolejki);
    this._odpal = (ok, lx, ly, lz, profil, size, os) => this._wybuchM(ok, lx, ly, lz, profil, size, os);
    this._g = [0, 0]; this._v = [0, 0]; this._p = [0, 0, 0]; this._o = { x: 0, y: 0, size: 1, profile: 'capital', vx: 0, vy: 0, vz: 0, opor: 0, z: 0, axisX: 0, axisY: 0 };
    this._m = [0, 0, 0];
    this.stat = { zdarzenia: 0, rdzen: 0, smierc: 0, silnik: 0, wyrwa: 0, otwor: 0, stanowisko: 0, pekniecie: 0, wybuchy: 0, odrzucone: 0, blad: null, damageFx: false };
    // ETAP 2 — efekty zniszczeń z dema (styl „Gaz”, fasada `DamageFx`): pośrednik encji okrętu w układzie GRY (pos, kąt,
    // prędkość, obrót, wysokość z) — fasada przypina emiter do niego i co klatkę bierze jego pozę (wrak dryfuje, emiter z nim)
    this.encje = new Map();
    this._d = [0, 0];
    this.reaktor = new ObrazWybuchuReaktora(ctx);
    this.dekompresja = new Dekompresja(ctx);
    this.smuga = new SmugaWyrw(ctx);      // para i dym z rozdarć w powietrzu planety
  }

  /**
   * Reset świata (F9): kolejka wybuchów precz, emitery efektów zniszczeń starych okrętów gasną (pośrednik `removed` — fasada
   * zwalnia slot w swoim kroku). Inaczej czas fizyki od 0 i id od 1 odpalały stare wybuchy na nowych okrętach.
   */
  poResecie() {
    this.kolejka.wyczysc();
    this.reaktor.poResecie();
    this.dekompresja.poResecie();
    this.smuga.poResecie();
    for (const e of this.encje.values()) { e.removed = true; e.dead = true; e.ok = null; }
    this.encje.clear();
  }

  /** Pośrednik encji okrętu `ok` (klucz — obiekt lustra) dla fasady zniszczeń (obiekt trwały, poza odświeżana co klatkę). */
  _encja(ok) {
    let e = this.encje.get(ok);
    if (!e) {
      e = { pos: { x: 0, y: 0 }, x: 0, y: 0, z: 0, angle: 0, vx: 0, vy: 0, angVel: 0, removed: false, dead: false, __cloakLook: null, ok };
      this.encje.set(ok, e);
      this._poza(e, ok, null);
    }
    return e;
  }

  /** Poza pośrednika: rama obrazu tej klatki (interpolowana; bez niej — rama kroku). */
  _poza(e, ok, rama) {
    const r = rama || ok.model.ramaM, g = fizykaNaGre(this.ctx.u, r.pos[0], r.pos[1], this._g);
    e.pos.x = e.x = g[0]; e.pos.y = e.y = g[1]; e.z = r.pos[2];
    e.angle = -Math.atan2(r.R[3], r.R[0]);       // gra: y w dół — kąt przeciwnie
    const b = ok.model.bodies[0];
    e.vx = b.vel.x; e.vy = -b.vel.y; e.angVel = -b.angVel.z;
  }

  /** Punkt i kierunek zdarzenia (świat fizyki) → gra: (gx, gy), kierunek poziomy jednostkowy (dx, dy), pion dz / |xy|. */
  _kierunek(Z, o, out) {
    let dx = Z[o + 9], dy = -Z[o + 10];
    const h = Math.sqrt(dx * dx + dy * dy);
    if (h < 0.08) {       // prawie pionowo: poziom z położenia punktu względem okrętu (wyrwa na środku pokładu)
      out.dx = 1; out.dy = 0; out.dz = Math.sign(Z[o + 11]) * 8;
      return out;
    }
    out.dx = dx / h; out.dy = dy / h; out.dz = Math.max(-8, Math.min(8, Z[o + 11] / h));
    return out;
  }

  /** Klatka obrazu: pozy pośredników (fasada zniszczeń czyta je w swoim kroku `Core3D.fx`). */
  przedRenderem() {
    if (!this.encje.size) return;
    const L = this.ctx.fiz.okrety, okr = this.ctx.okr3d;
    for (const [ok, e] of this.encje) {
      if (L.indexOf(ok) < 0) { e.removed = true; e.dead = true; e.ok = null; this.encje.delete(ok); continue; }
      const ob = okr?.obrazOkretu?.(ok);
      this._poza(e, ok, ob && ob.rama && ob.okret === ok ? ob.rama : null);
    }
  }

  start() {
    try { this.stat.damageFx = !!DamageFx.ensure(); DamageFx.style = DAMAGE_STYLE.GAZ; }   // styl „Gaz” (decyzja użytkownika 12-14)
    catch (e) { this.stat.blad = String(e?.stack || e); this.ctx.zglos?.(`wnętrzności: efekty zniszczeń — ${this.stat.blad}`); }
    try {
      const pierwotny = WeaponFx.muzzleGas;
      this.wybuch = createExplosionFactory(Core3D, { weaponFx: WeaponFx.available ? WeaponFx : null });
      WeaponFx.muzzleGas = pierwotny ?? null;
    } catch (e) { this.stat.blad = String(e?.stack || e); this.ctx.zglos?.(`wnętrzności: wybuchy — ${this.stat.blad}`); }
    return !!this.wybuch;
  }

  /** Wybuch w punkcie ramy M okrętu `ok` (lustro): świat z ramy tej chwili, nośnik = prędkość ciała głównego. */
  _wybuchM(ok, lx, ly, lz, profil, size, os = false) {
    if (!this.wybuch || !OBRAZ_WNETRZNOSCI.wybuchy) return false;
    const m = ok.model, p = m.zRamy(lx, ly, lz, this._p), g = fizykaNaGre(this.ctx.u, p[0], p[1], this._g);
    const b = ok.model.bodies[0], v = predkoscNaGre(b.vel.x, b.vel.y, this._v), o = this._o;
    o.x = g[0]; o.y = g[1]; o.size = size; o.profile = profil; o.vx = v[0]; o.vy = v[1];
    o.z = p[2]; o.axisX = 0; o.axisY = 0; o.vz = o.opor = 0;
    const s = this._spadek(ok.id);
    if (s) { o.vz = b.vel.z; o.opor = oporGazu(s); if (profil !== 'upadek') o.profile = 'powietrze'; }
    if (os) { const R = m.ramaM.R; o.axisX = R[0]; o.axisY = -R[3]; }   // oś kadłuba w układzie gry (y w dół)
    let ok2 = false;
    try { ok2 = this.wybuch(o); } catch (e) { this.stat.blad = String(e?.stack || e); }
    this.stat.wybuchy++;
    return ok2;
  }

  /** Rekord spadającego okrętu z migawki albo null. */
  _spadek(id) { const L = this.ctx.fiz.spadki; if (L) for (let i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }

  _kolejka(ok, t, lx, ly, lz, profil, size, os = false) {
    if (!this.kolejka.dodaj(ok, t, lx, ly, lz, profil, size, os)) this.stat.odrzucone++;
  }

  /** Losowa przypięta płyta okrętu (środek w ramie M — z pozy płyty) → out; false — brak. */
  _punktKadluba(ok, out) {
    const st = ok.stan, M = st.M, P = st.poza;
    for (let k = 0; k < 12; k++) {
      const o = Math.floor(fxRandom.next() * st.n);
      if (st.stan[o] !== 0) continue;
      const b = o * POZA_FLOAT, sx = M.srodek[o * 3], sy = M.srodek[o * 3 + 1], sz = M.srodek[o * 3 + 2];
      out[0] = P[b] * sx + P[b + 1] * sy + P[b + 2] * sz + P[b + 3];
      out[1] = P[b + 4] * sx + P[b + 5] * sy + P[b + 6] * sz + P[b + 7];
      out[2] = P[b + 8] * sx + P[b + 9] * sy + P[b + 10] * sz + P[b + 11];
      return true;
    }
    return false;
  }

  /** Po kroku fizyki: zdarzenia rdzenia tego kroku → sekwencje; kolejka wybuchów do chwili kroku. */
  poKroku() {
    const fiz = this.ctx.fiz, W = fiz.wnetrznosci, Z = W?.zdKroku;
    const t = fiz.czas;
    if (Z && Z.length) {
      for (let k = 0; k + ZD_WN <= Z.length; k += ZD_WN) this._zdarzenie(Z, k, t);
    }
    if (W) W.zdKroku = null;
    // opóźnione wybuchy (okręt usunięty — wpis przepada)
    if (this.kolejka.n) this.kolejka.odpal(t, fiz.okrety, this._odpal);
  }

  _okret(id) { const L = this.ctx.fiz.okrety; for (let i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }

  _zdarzenie(Z, o, t) {
    const typ = Z[o], ok = this._okret(Z[o + 1]);
    this.stat.zdarzenia++;
    if (!ok) return;
    this.smuga.zdarzenie(ok, Z, o, t);
    const ob = ok.d.obrys, L = Math.max(100, ob.x1 - ob.x0), C = OBRAZ_WNETRZNOSCI;
    if (typ === TYP_WN.RDZEN) {
      this.stat.rdzen++;
      // punkt zdarzenia (świat) → rama M lustra
      const p = ok.model.doRamy(Z[o + 2], Z[o + 3], Z[o + 4], this._m);
      this.wybuchReaktora(ok, p[0], p[1], p[2], L, t);
    } else if (typ === TYP_WN.SMIERC) {
      this.stat.smierc++;
      const S = C.smierc;
      // wybuch śmierci w środku (ciało główne; profil okrętu liniowego, mniejszy niż reaktor — jak dawny wybuch zbiornika
      // przy śmierci okrętu): kula ognia, strumienie gazu i dym, który się rozchodzi
      const b = ok.model.bodies[0], p = ok.model.doRamy(b.pos.x, b.pos.y, b.pos.z, this._m);
      this._wybuchM(ok, p[0], p[1], p[2], 'capital', Math.min(S.size0Max, S.size0 * L));
      // AGENT: bez drugiego kłębu `crush` w tym samym miejscu — wpadał do domeny gazu wybuchu głównego, dokładał paliwa
      // i ogień świecił białą kulą przez ~8 s (zrzut `31-4`, przebieg 12-14); dym niesie sam profil `capital`
      const n = S.wtorne[0] + Math.floor(fxRandom.next() * (S.wtorne[1] - S.wtorne[0] + 1)), q = this._p;
      for (let k = 0; k < n; k++) {
        if (!this._punktKadluba(ok, q)) break;
        const s = (S.size[0] + fxRandom.next() * (S.size[1] - S.size[0])) * L;
        this._kolejka(ok, t + S.od + (k + fxRandom.next()) / n * (S.do - S.od), q[0], q[1], q[2], k === 0 ? 'cruiser' : 'escort', s);
      }
    } else if (typ === TYP_WN.SILNIK) {
      // UTRATA KONTENCJI silnika: lanca i wyciek plazmy z dema w miejscu dyszy (wydech wzdłuż −X okrętu)
      this.stat.silnik++;
      this._zniszczenie(ok, Z, o, 'engine', { radius: Math.max(10, Z[o + 8] * 1.4) });
    } else if (typ === TYP_WN.WYRWA) {
      // ROZSZCZELNIENIE: upust powietrza z wyrwy (normalna na zewnątrz)
      this.stat.wyrwa++;
      this._zniszczenie(ok, Z, o, 'breach', { radius: Z[o + 8] });
    } else if (typ === TYP_WN.OTWOR) {
      // pomieszczenie z własnym powietrzem straciło szybę albo blachę
      this.stat.otwor++;
      this.dekompresja.otwor(ok, Z, o, t);
    } else if (typ === TYP_WN.PEKNIECIE) {
      // kadłub pęka albo wybucha w środku podczas spadania na planetę (`okrety-szkielet/spadanie.js`)
      this.stat.pekniecie++;
      const nx = Z[o + 9], ny = Z[o + 10], nz = Z[o + 11], U = C.upadek, upadek = nx * nx + ny * ny + nz * nz > 0.5;
      let p = ok.model.doRamy(Z[o + 2], Z[o + 3], Z[o + 4], this._m);
      const r = Math.min(upadek ? U.max : C.smierc.size0Max, Z[o + 8]);
      this._wybuchM(ok, p[0], p[1], p[2], upadek ? 'upadek' : r > 60 ? 'cruiser' : 'escort', r);
      // kadłub uderzył w ziemię: parę mniejszych wybuchów obok, nad gruntem (rekord niesie pion)
      if (upadek && r > 80) for (let k = 0; k < U.wtorne; k++) {
        const w = 0.35 * r, los = () => (fxRandom.next() * 2 - 1) * 1.3 * r;
        p = ok.model.doRamy(Z[o + 2] + los() + w * nx, Z[o + 3] + los() + w * ny, Z[o + 4] + los() + w * nz, this._m);
        this._kolejka(ok, t + U.od + (k + fxRandom.next()) / U.wtorne * (U.do - U.od), p[0], p[1], p[2], 'cruiser', (U.size[0] + fxRandom.next() * (U.size[1] - U.size[0])) * r);
      }
    } else if (typ === TYP_WN.STANOWISKO) {
      // URWANE STANOWISKO: wtórny wybuch zawartości — naboje, ogniwa, rakiety (zerwane rakiety — sam obraz)
      this.stat.stanowisko++;
      const kod = Z[o + 8], rodzaj = Math.floor(kod / 1000);
      this._zniszczenie(ok, Z, o, 'hardpoint', { radius: kod - rodzaj * 1000, kind: RODZAJ_HP[rodzaj] ?? HP_KIND.KINETIC });
    }
  }

  /**
   * WYBUCH REAKTORA — JEDNO MIEJSCE PODMIANY OBRAZU: okręt lustra `ok`, środek komory w jego ramie M (lx, ly, lz), długość
   * kadłuba L [j.], chwila fizyki t. Nowy efekt „jak w Nexus: The Jupiter Incident” — `wybuchReaktora.js` (autorzy
   * w przełączniku); wariant „dawny” — sekwencja na gazie gry niżej (chwile kolejki względem t). Symulacja (fala
   * rozrywająca kadłub) jest w rdzeniu i od obrazu nie zależy.
   */
  wybuchReaktora(ok, lx, ly, lz, L, t) {
    const R = OBRAZ_WNETRZNOSCI.rdzen;
    const rozmiar = Math.min(R.sizeMax, R.size * L);
    if (this.reaktor.aktywny) { if (OBRAZ_WNETRZNOSCI.wybuchy) this.reaktor.detonacja(ok, lx, ly, lz, L, t, rozmiar); return; }
    if (OBRAZ_WNETRZNOSCI.wybuchy) this.ctx.impulsReaktora?.(ok.model.zRamy(lx, ly, lz, this._p), t, rozmiar, ok.id);
    this._wybuchM(ok, lx, ly, lz, 'capital', rozmiar);
    this._kolejka(ok, t + R.cutPo, lx, ly, lz, 'cut', R.cut * L, true);
    const q = this._p;
    for (let k = 0; k < R.wtorne; k++) {
      if (!this._punktKadluba(ok, q)) break;
      this._kolejka(ok, t + R.wtorneOd + fxRandom.next() * (R.wtorneDo - R.wtorneOd), q[0], q[1], q[2], 'escort', R.wtorneSize * L);
    }
  }

  /** Zdarzenie efektu zniszczeń (fasada `DamageFx`, styl „Gaz”) w punkcie rekordu, z wysokością i pionem. */
  _zniszczenie(ok, Z, o, rodzaj, opts) {
    if (!this.stat.damageFx || !OBRAZ_WNETRZNOSCI.zniszczenia) return;
    const e = this._encja(ok), g = fizykaNaGre(this.ctx.u, Z[o + 2], Z[o + 3], this._d), k = this._kierunek(Z, o, this._k || (this._k = { dx: 0, dy: 0, dz: 0 }));
    opts.lz = Z[o + 4] - e.z - WARSTWA_ZNISZCZEN; opts.dz = k.dz; opts.style = DAMAGE_STYLE.GAZ;
    try { DamageFx[rodzaj](e, g[0], g[1], k.dx, k.dy, opts); } catch (err) { this.stat.blad = String(err?.stack || err); }
  }

  /** Statystyki (hak narzędzi): liczniki zdarzeń, kolejka, stan reżysera wybuchów. */
  stats() {
    const s = this.wybuch?.system?.stats;
    const d = DamageFx.stats || {};
    return { ...this.stat, dekompresja: this.dekompresja.stats(), smuga: this.smuga.stats(), reaktor: this.reaktor.stats(), kolejka: this.kolejka.n, wybuchyGaz: s ? { domeny: s.domains ?? null, spawnMs: s.spawnMs ?? null } : null,
      zniszczenia: { upusty: d.vents ?? 0, silniki: d.engines ?? 0, stanowiska: d.hardpoints ?? 0, rakiety: d.rockets ?? 0, porcje: d.spawned ?? 0, odrzucone: d.dropped ?? 0 } };
  }
}
