// ============================================================
// NOWA GRA — OBRAZ TARCZ NA STRONIE: lustro rdzenia (`ok.tarcza`, zdarzenia `fiz.walka.zd.tarcze`) → pula slotów
// `ShieldPool3D` (`src/3d/shield/shieldPool3D.js`) w Core3D: warstwa tarcz (7), siatki w grupie okrętów.
//
// Slot dostaje tarcza OBUDZONA: trafienie w ostatnich `TARCZE_OBRAZ.budzenie` s, rozruch, gaszenie, pęknięcie (dopóki
// trwa animacja); reszta pól nic nie kosztuje (tarcza w spoczynku niewidoczna). Pełna pula — wypierana tarcza obudzona
// najdawniej. Na slot co klatkę: poza ramy obrazu okrętu (`okr3d.obrazOkretu(ok).rama` — ta sama interpolacja co
// płyty) względem początku siatek (rama gracza), barwa z HP, stan pola (rozruch / gaszenie / słabe), pęknięcie,
// 16 ostatnich trafień (punkt ramy M, chwila, promień klasy, energia), bity dziur przebicia (po zmianie).
// Trafienie: iskry ślizgające się po polu (pierścień puli) i światło trafienia (`Core3D.fx.lights.flash`).
// Czas obrazu = czas gry strony (stoi w pauzie). Losowość obrazu — `prng` (`src/okrety-szkielet/stale.js`).
// ============================================================
import { Core3D } from '../../3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import {
  ShieldPool3D, SLOTY_3D, SLOT_3D, TRAFIEN_SLOTU, TARCZE_3D_STROJENIE, BARWA_TARCZY, POJEMNOSC_3D
} from '../../3d/shield/shieldPool3D.js';
import { PLYTKA_FLOAT } from '../../3d/shield/plytkiTarczy3D.js';
import { STAN_TARCZY, TARCZE, tarczaModelu } from '../../okrety-szkielet/tarcze/tarcza.js';
import { ksztaltTarczy } from '../../okrety-szkielet/tarcze/ksztalt.js';
import { ZD_TARCZA } from '../../okrety-szkielet/walka/walka.js';
import { prng } from '../../okrety-szkielet/stale.js';
import { fizykaNaGre } from '../uklad.js';

const S = STAN_TARCZY;
/** Warstwa tarcz Core3D (pass tarcz po passie gry, wspólna głębia). */
const WARSTWA_TARCZ = 7;

export const TARCZE_OBRAZ = {
  budzenie: 4.5,          // s — slot trzyma tarczę po ostatnim trafieniu (żar, fala, iskry gasną)
  // trafienie: promień klasy [j.] — połowa `SHIELD_HIT_CLASS` dawnej puli (okręty nowej gry są ~2× mniejsze niż sprite'y
  // gry 2D: Bellator 624 j. zamiast 1200), energia żaru jak dawne zdarzenie: (energia klasy + na obrażenia) × `zarNaEnergie`
  promienKlasy: [10, 22, 55],
  zarNaEnergie: 2.2,
  // iskry na klasę: liczba, życie [s], prędkość × promień klasy [1/s], udział lotu od pola, żar
  iskry: [
    { n: [3, 6], zycie: [0.10, 0.22], v: [5, 11], lot: 0.35, zar: 0.8 },
    { n: [10, 16], zycie: [0.26, 0.52], v: [4, 9], lot: 0.25, zar: 1.0 },
    { n: [30, 50], zycie: [0.65, 1.35], v: [3, 7], lot: 0.2, zar: 1.35 }
  ],
  pylPekniecia: 90,       // iskier-pyłu przy pęknięciu (przy czole)
  // światła trafień (dawne HIT_LIGHT): życie [s], moc, zasięg [j.]
  swiatla: [{ zycie: 0.12, moc: 2.4, zasieg: 300 }, { zycie: 0.32, moc: 4.5, zasieg: 520 }, { zycie: 0.85, moc: 9.0, zasieg: 1050 }],
  swiatloPekniecia: { zycie: 0.45, moc: 6.5, zasieg: 1500 }
};

const _g = [0, 0];

/** Rekord tarczy okrętu po stronie obrazu (pamięć trafień i slotu). */
function nowyRekord(ok) {
  return { ok, slot: -1, epoka: 0, ostTraf: -1e9, ostPunkt: [0, 0, 0], maPunkt: false, traf: new Float64Array(TRAFIEN_SLOTU * 6), glowa: 0,
    stanPoprz: -1, pekT: -1, pekP: [0, 0, 0], pekKoniec: -1, werDziur: -1, budzonyT: -1e9 };
}

export class ObrazTarcz {
  constructor(ctx) {
    this.ctx = ctx;
    this.pula = new ShieldPool3D();
    this.czas = 0;
    this.rek = new Map();          // okręt lustra → rekord
    this.slotRek = new Array(SLOTY_3D).fill(null);
    this._akt = new Int32Array(SLOTY_3D);
    this._epoka = new Int32Array(SLOTY_3D);
    this.los = prng(0x7a3c1);
    this.pokaz = true;
    this.stres = 0;
    this._ostZd = null;
    this.stat = { aktywne: 0, trafienia: 0, iskry: 0, pekniecia: 0, wyparte: 0, modele: 0, plytki: {}, klatkiZPassem: 0, klatkiBezPassu: 0 };
    for (const m of this.pula.siatki()) { Core3D.enableShield3D(m); ctx.okr3d.grupa.add(m); }
    this._t = [0, 0, 0]; this._n = [0, 0, 0];
  }

  /** Geometria płytek modeli z tarczą (raz, przed rozgrzewką) i wpis rozgrzewki (warstwa tarcz, kamera perspektywy). */
  start() {
    const fiz = this.ctx.fiz;
    for (const ok of fiz.okrety) this._model(ok);
    // modele z rejestru, których okrętów jeszcze nie ma (F6 dodaje w biegu) — przed rozgrzewką, żeby wgrać bufor raz
    for (const k of Object.keys(fiz.modele || {})) {
      if (!tarczaModelu(k)) continue;
      const K = ksztaltTarczy(fiz.modele[k]);
      if (K) this._modelK(K, k);
    }
    Core3D.warmup.add({ name: 'tarcze 3D (płytki, iskry)', objects: () => this.pula.siatki(), phase: 'loading', layer: WARSTWA_TARCZ, ortho: false, variant: WARIANT_INSTANCJI });
  }
  _modelK(K, klucz) {
    const w = this.pula.zarejestrujModel(K);
    if (w) { this.stat.plytki[klucz] = { plytek: w.n, odstep: +w.h.toFixed(1) }; this.stat.modele = this.pula.nModeli; }
    return w;
  }
  _model(ok) {
    // kształt z danych modelu (ten sam obiekt co `T.K` — pamięć po mapie), BEZ budowy tarczy w lustrze: tarczę lustra
    // tworzy migawka, gdy worker ją ma (rdzeń buduje pola dopiero przy włączonych tarczach sceny)
    return tarczaModelu(ok.d.klucz) ? this._modelK(ksztaltTarczy(ok.d), ok.d.klucz) : null;
  }
  _rekord(ok) {
    let r = this.rek.get(ok);
    if (!r) { r = nowyRekord(ok); this.rek.set(ok, r); }
    return r;
  }

  /**
   * Po kroku fizyki: zdarzenia trafień pola (lustro `walka.zd.tarcze`) → rekordy, iskry, światła. Każdy pakiet walki raz
   * (`zd` to nowy obiekt na pakiet) — `klatka` łapie też pakiety z wyników rozkazów (strzał testowy), po których hak kroku
   * nie idzie.
   */
  poKroku() {
    const W = this.ctx.fiz.walka, zd = W && W.zd;
    if (!zd || zd === this._ostZd) return;
    this._ostZd = zd;
    if (!zd.nTarcz) return;
    const Z = zd.tarcze;
    for (let k = 0; k < zd.nTarcz; k++) {
      const o = k * ZD_TARCZA;
      const ok = W.okretId(Z[o]);
      if (!ok || !ok.tarcza) continue;
      this._trafienie(ok, Z, o);
    }
  }

  _trafienie(ok, Z, o) {
    const r = this._rekord(ok), x = Z[o + 1], y = Z[o + 2], z = Z[o + 3], obr = Z[o + 7], kl = Math.max(0, Math.min(2, Z[o + 8] | 0));
    const K = TARCZE.klasy[kl];
    const E = Math.min(2.0, Math.max(0.05, (K.e + K.eNaObr * obr) * TARCZE_OBRAZ.zarNaEnergie));
    const t = r.traf, i = r.glowa * 6;
    t[i] = x; t[i + 1] = y; t[i + 2] = z; t[i + 3] = this.czas; t[i + 4] = TARCZE_OBRAZ.promienKlasy[kl]; t[i + 5] = E;
    r.glowa = (r.glowa + 1) % TRAFIEN_SLOTU;
    r.ostTraf = this.czas; r.ostPunkt[0] = x; r.ostPunkt[1] = y; r.ostPunkt[2] = z; r.maPunkt = true;
    this.stat.trafienia++;
    if (this._przydziel(r) < 0) return;
    // iskry ślizgające się po polu: kierunki styczne do normalnej, rozrzut z klasy
    const I = TARCZE_OBRAZ.iskry[kl], L = this.los, nx = Z[o + 4], ny = Z[o + 5], nz = Z[o + 6];
    const n = Math.round((I.n[0] + (I.n[1] - I.n[0]) * L()) * TARCZE_3D_STROJENIE.iskry);
    const R = TARCZE_OBRAZ.promienKlasy[kl];
    for (let s = 0; s < n; s++) {
      let dx = L() * 2 - 1, dy = L() * 2 - 1, dz = L() * 2 - 1;
      const dn = dx * nx + dy * ny + dz * nz; dx -= dn * nx; dy -= dn * ny; dz -= dn * nz;
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const v = R * (I.v[0] + (I.v[1] - I.v[0]) * L());
      const vl = v * I.lot * L();
      this.pula.dodajIskre(x, y, z, dx / l * v + nx * vl, dy / l * v + ny * vl, dz / l * v + nz * vl, this.czas,
        I.zycie[0] + (I.zycie[1] - I.zycie[0]) * L() * L(), r.slot, r.epoka, I.zar * (0.8 + 0.4 * L()), 0.7 + 0.7 * L());
      this.stat.iskry++;
    }
    // światło trafienia w punkcie świata (barwa pola z HP)
    const S3 = TARCZE_OBRAZ.swiatla[kl];
    this._swiatlo(Z[o + 11], Z[o + 12], Z[o + 13], Z[o + 14], S3.moc * (0.8 + 0.2 * Math.min(2, obr / 150)), S3.zasieg, S3.zycie);
  }

  _swiatlo(wx, wy, wz, hp, moc, zasieg, zycie) {
    const fl = Core3D.fx?.lights;
    if (!fl) return;
    const h = Math.max(0, Math.min(1, hp)), c = BARWA_TARCZY;
    const rr = 1.0 + (c.r - 1.0) * h, gg = 0.08 + (c.g - 0.08) * h, bb = 0.04 + (c.b - 0.04) * h;
    fizykaNaGre(this.ctx.u, wx, wy, _g);
    fl.flash(_g[0], _g[1], rr * 0.6 + 0.4, gg * 0.6 + 0.4, bb * 0.6 + 0.4, moc, zasieg, zycie, 2, 0, wz);
  }

  /** Slot dla rekordu (wolny albo wyparty najdawniej obudzony) → numer albo −1. */
  _przydziel(r) {
    r.budzonyT = this.czas;
    if (r.slot >= 0) return r.slot;
    let s = this.slotRek.indexOf(null);
    if (s < 0) {
      let best = -1, tb = Infinity;
      for (let q = 0; q < SLOTY_3D; q++) { const o = this.slotRek[q]; if (o && o.budzonyT < tb) { tb = o.budzonyT; best = q; } }
      if (best < 0) return -1;
      this._zwolnij(this.slotRek[best]);
      this.stat.wyparte++;
      s = best;
    }
    this.slotRek[s] = r; r.slot = s;
    r.epoka = ++this._epoka[s];
    r.werDziur = -1;
    return s;
  }
  _zwolnij(r) {
    if (r.slot < 0) return;
    this.slotRek[r.slot] = null;
    r.slot = -1;
  }

  /** Klatka obrazu: czas, obudzenie i zwolnienie slotów, bloki slotów, iskry; dtGry — czas gry klatki (0 w pauzie). */
  klatka(dtGry) {
    this.czas += Math.max(0, dtGry || 0);
    const ctx = this.ctx, fiz = ctx.fiz, pula = this.pula, U = pula.U;
    this.poKroku();       // pakiet z wyniku rozkazu (strzał testowy) — bez haka kroku
    U.czas.value = this.czas;
    pula.przepiszStrojenie();
    // początek siatek = rama obrazu gracza (małe liczby przy graczu)
    const og = fiz.gracz ? ctx.okr3d.obrazOkretu(fiz.gracz) : null;
    const P0 = og && og.okret ? og.rama.pos : null;
    const px = P0 ? P0[0] : 0, py = P0 ? P0[1] : 0, pz = P0 ? P0[2] : 0;
    for (const m of pula.siatki()) m.position.set(px, py, pz);
    // stan tarcz z lustra: przejścia stanów (pęknięcie, rozruch) i budzenie
    for (const ok of fiz.okrety) {
      const T = ok.tarcza;
      if (!T) continue;
      const r = this._rekord(ok);
      if (T.stan !== r.stanPoprz) {
        if (T.stan === S.PEKANIE) this._pekniecie(ok, T, r);
        if (T.stan === S.ROZRUCH) { r.budzonyT = this.czas; r.pekT = -1; }
        if (T.stan === S.GASZENIE) r.budzonyT = this.czas;
        r.stanPoprz = T.stan;
      }
      const przejscie = T.stan === S.ROZRUCH || T.stan === S.GASZENIE || T.stan === S.PEKANIE;
      const pekanie = r.pekT >= 0 && this.czas < r.pekKoniec;
      const obudzona = przejscie || pekanie || this.czas - r.ostTraf < TARCZE_OBRAZ.budzenie;
      if (obudzona && r.slot < 0) this._przydziel(r);
      else if (!obudzona && r.slot >= 0) this._zwolnij(r);
    }
    // bloki slotów
    let n = 0;
    for (let s = 0; s < SLOTY_3D; s++) {
      const r = this.slotRek[s];
      if (!r) continue;
      const ok = r.ok, T = ok.tarcza, ob = ctx.okr3d.obrazOkretu(ok), w = pula.modele.get(T.K);
      if (!ob || !ob.okret || !w) { this._zwolnij(r); continue; }
      this._akt[n++] = s;
      this._blokSlotu(s, r, ok, T, ob.rama, w, px, py, pz);
    }
    if (!this.pokaz) n = 0;    // A/B kosztu obrazu (narzędzia: `__gra.tarcze.widoczne(false)`) — rdzeń bez zmian
    pula.ustawAktywne(this._akt, n);
    pula.wyslijIskry(this.pokaz, this.czas);
    this.stat.aktywne = n;
    // pass tarcz tylko z zawartością (płytki obudzonych tarcz albo żywe iskry); w spoczynku Core3D go pomija
    const pass = n > 0 || pula.iskryMesh.visible;
    Core3D.setShieldLayerActive(pass);
    if (pass) this.stat.klatkiZPassem++; else this.stat.klatkiBezPassu++;
    if (this.stres > 0) this._stres(dtGry);
  }

  /**
   * STRES (narzędzia — pomiar GPU przy pełnej puli): sztuczne trafienia TYLKO W OBRAZIE (rdzeń nic nie wie) w `n` okrętów
   * z tarczą, co ~0,12 s w losową płytkę — tarcze stale obudzone, płytki z energią, iskry. 0 — wyłączone.
   */
  _stres(dt) {
    this._stresT = (this._stresT || 0) - Math.max(0, dt || 0);
    if (this._stresT > 0) return;
    this._stresT = 0.12;
    const Z = this._stresZ || (this._stresZ = new Float64Array(16)), L = this.los, fiz = this.ctx.fiz;
    let k = 0;
    for (const ok of fiz.okrety) {
      if (k >= this.stres) break;
      const T = ok.tarcza, w = T ? this.pula.modele.get(T.K) : null, ob = this.ctx.okr3d.obrazOkretu(ok);
      if (!w || !ob || !ob.okret) continue;
      k++;
      const D = this.pula.tilesB.value.array, o = (w.indeks * POJEMNOSC_3D + Math.floor(L() * w.n)) * PLYTKA_FLOAT;
      const R = ob.rama.R, P = ob.rama.pos, x = D[o], y = D[o + 1], z = D[o + 2];
      Z[0] = ok.id; Z[1] = x; Z[2] = y; Z[3] = z; Z[4] = D[o + 4]; Z[5] = D[o + 5]; Z[6] = D[o + 6];
      Z[7] = L() < 0.15 ? 450 : 10; Z[8] = Z[7] > 150 ? 2 : 1; Z[9] = 0; Z[10] = -1;
      Z[11] = P[0] + R[0] * x + R[1] * y + R[2] * z; Z[12] = P[1] + R[3] * x + R[4] * y + R[5] * z; Z[13] = P[2] + R[6] * x + R[7] * y + R[8] * z;
      Z[14] = T.max > 0 ? T.val / T.max : 1; Z[15] = -1;
      this._trafienie(ok, Z, 0);
    }
  }

  _blokSlotu(s, r, ok, T, rama, w, px, py, pz) {
    const p = this.pula, R = rama.R;
    p.slotVec(s, SLOT_3D.POS).set(rama.pos[0] - px, rama.pos[1] - py, rama.pos[2] - pz, w.indeks);
    p.slotVec(s, SLOT_3D.R0).set(R[0], R[1], R[2], 0);
    p.slotVec(s, SLOT_3D.R1).set(R[3], R[4], R[5], 0);
    p.slotVec(s, SLOT_3D.R2).set(R[6], R[7], R[8], 0);
    const hp = T.max > 0 ? Math.max(0, Math.min(1, T.val / T.max)) : 0;
    p.slotVec(s, SLOT_3D.LOOK).set(BARWA_TARCZY.r, BARWA_TARCZY.g, BARWA_TARCZY.b, hp);
    const tryb = T.stan === S.ROZRUCH ? 1 : T.stan === S.GASZENIE ? 2 : T.stan === S.WYL && r.pekT < 0 ? 2 : 0;
    const postep = T.stan === S.WYL ? 0 : T.postep;
    const slabe = hp < TARCZE.slabe && T.stan === S.AKTYWNA ? (TARCZE.slabe - hp) / TARCZE.slabe : 0;
    p.slotVec(s, SLOT_3D.STAN).set(postep, tryb, slabe, r.epoka);
    p.slotVec(s, SLOT_3D.SHAT).set(r.pekP[0], r.pekP[1], r.pekP[2], r.pekT >= 0 ? r.pekT : -1);
    p.slotVec(s, SLOT_3D.MISC).set(w.h, T.K.odstep, w.n, 0);
    p.slotVec(s, SLOT_3D.CEN).set(T.K.c[0], T.K.c[1], T.K.c[2], 0);
    // trafienia (pierścień rekordu; puste — energia 0)
    const t = r.traf;
    for (let i = 0; i < TRAFIEN_SLOTU; i++) {
      const o = i * 6;
      p.trafVec(s, i, 0).set(t[o], t[o + 1], t[o + 2], t[o + 3]);
      p.trafVec(s, i, 1).set(t[o + 4], t[o + 5], 0, 0);
    }
    if (r.werDziur !== T.wersjaDziur) { r.werDziur = T.wersjaDziur; p.ustawDziury(s, T.nDziur ? T.dziury : null); }
  }

  /** Pęknięcie: czoło od ostatniego trafienia, pył przy czole, światło. */
  _pekniecie(ok, T, r) {
    const K = T.K;
    if (r.maPunkt) { r.pekP[0] = r.ostPunkt[0]; r.pekP[1] = r.ostPunkt[1]; r.pekP[2] = r.ostPunkt[2]; }
    else { r.pekP[0] = K.c[0]; r.pekP[1] = K.c[1]; r.pekP[2] = K.c[2] + K.e[2] * K.maxR; }
    r.pekT = this.czas;
    const sh = TARCZE_3D_STROJENIE.pekanie;
    const dMax = 2 * Math.sqrt(K.e[0] * K.e[0] + K.e[1] * K.e[1] + K.e[2] * K.e[2]) * K.maxR;
    r.pekKoniec = this.czas + dMax / sh.predkosc + sh.zycieOdl[1] + 0.2;
    this.stat.pekniecia++;
    const s = this._przydziel(r);
    if (s < 0) return;
    // pył: losowe płytki modelu, narodziny przy dojściu czoła
    const w = this.pula.modele.get(K);
    if (w) {
      const D = this.pula.tilesB.value.array, base = w.indeks * POJEMNOSC_3D * PLYTKA_FLOAT, L = this.los;
      for (let q = 0; q < TARCZE_OBRAZ.pylPekniecia; q++) {
        const i = Math.floor(L() * w.n), o = base + i * PLYTKA_FLOAT;
        const x = D[o], y = D[o + 1], z = D[o + 2], nx = D[o + 4], ny = D[o + 5], nz = D[o + 6];
        const dS = Math.sqrt((x - r.pekP[0]) ** 2 + (y - r.pekP[1]) ** 2 + (z - r.pekP[2]) ** 2);
        const v = 20 + 60 * L();
        let dx = L() * 2 - 1, dy = L() * 2 - 1, dz = L() * 2 - 1;
        const dn = dx * nx + dy * ny + dz * nz; dx -= dn * nx; dy -= dn * ny; dz -= dn * nz;
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        this.pula.dodajIskre(x, y, z, dx / l * v + nx * 15, dy / l * v + ny * 15, dz / l * v + nz * 15, this.czas + dS / sh.predkosc,
          0.25 + 0.35 * L(), s, r.epoka, 0.7 + 0.3 * L(), 0.6 + 0.5 * L());
      }
    }
    const ob = this.ctx.okr3d.obrazOkretu(ok);
    if (ob && ob.okret) {
      const Rm = ob.rama.R, P = ob.rama.pos, q = r.pekP;
      const wx = P[0] + Rm[0] * q[0] + Rm[1] * q[1] + Rm[2] * q[2], wy = P[1] + Rm[3] * q[0] + Rm[4] * q[1] + Rm[5] * q[2], wz = P[2] + Rm[6] * q[0] + Rm[7] * q[1] + Rm[8] * q[2];
      const SL = TARCZE_OBRAZ.swiatloPekniecia;
      this._swiatlo(wx, wy, wz, 0, SL.moc, SL.zasieg, SL.zycie);
    }
  }

  /** Po zmianie listy okrętów lustra (F6, F10, reset): rekordy okrętów, których już nie ma, zwalniają sloty. */
  synchronizuj() {
    const L = this.ctx.fiz.okrety;
    for (const [ok, r] of [...this.rek]) if (!L.includes(ok)) { this._zwolnij(r); this.rek.delete(ok); }
    for (const ok of L) this._model(ok);
  }

  /** Stan dla narzędzi: tarcze okrętów lustra i pula. */
  stan() {
    const fiz = this.ctx.fiz;
    return {
      wl: !!fiz.tarczeWl,
      okrety: fiz.okrety.filter((ok) => ok.tarcza).map((ok) => {
        const T = ok.tarcza, r = this.rek.get(ok);
        return { id: ok.id, model: ok.d.klucz, val: Math.round(T.val), max: T.max, stan: T.stan, postep: +T.postep.toFixed(3), dziury: T.nDziur,
          blokuje: T.blokuje(), slot: r ? r.slot : -1 };
      }),
      obraz: { ...this.stat, iskryUzyte: this.pula.iskryUzyte, czas: +this.czas.toFixed(2) }
    };
  }
}
