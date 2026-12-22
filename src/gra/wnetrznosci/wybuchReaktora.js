// ============================================================
// NOWA GRA — WYBUCH REAKTORA (klej strony): zdarzenie rdzenia → nowy efekt według wzoru z Nexusa
// (`docs/BRIEF-wybuch-reaktora.md`, kontrakt modułu; opis i pomiar wzoru `docs/nowa-gra/WZOR-wybuch-nexus-2026-12-16.md`).
// KOLEJNY AUTOR = jeden wpis w `AUTORZY` (klasa z kontraktu, czas życia, promień pierścienia błysku dla kulistej fali
// refrakcji; opcjonalnie `blysk(L)` — ile s po detonacji jest błysk, `zapasc(L)` — ile s trwa ściąganie obrazu do środka) — przełącznik, pula,
// reset i haki narzędzi są wspólne. Moduły wszystkich autorów wstają i rozgrzewają się przy starcie gry, więc zmiana w F2
// działa na żywo bez nowych pipeline'ów; trwające wybuchy przechodzą do wybranego autora z tym samym czasem i ziarnem.
// Wybuch dryfuje z prędkością okrętu z chwili detonacji, a w powietrzu planety szybko ją wytraca. Czas — czas fizyki obrazu (pauza stoi, F9 czyści).
// FALA REFRAKCJI (kulista, pula bomb): `ctx.impulsReaktora` z danymi pierścienia — front biegnie razem z nim.
// ============================================================
import { Core3D } from '../../3d/core3d.js';
import { WybuchReaktora as WybuchFable, promienPierscienia as pierscienFable, czasZycia as zycieFable, czasDoBlysku as blyskFable, czasZapasci as zapascFable } from '../../3d/wybuchReaktora/fable/index.js';
import { ustawSwiatloWybuchu } from '../../3d/okretySzkielet/swiatloKadluba.js';
import { scenaNaFizyke } from '../uklad.js';

export const AUTORZY = Object.freeze([
  Object.freeze({ wartosc: 'fable', etykieta: 'nowy — Fable', Klasa: WybuchFable, pierscien: pierscienFable, zycie: zycieFable, blysk: blyskFable, zapasc: zapascFable })
]);
export const PRZELACZNIK_WYBUCHU_REAKTORA = Object.freeze({
  id: 'wybuchReaktora',
  nazwa: 'Wybuch reaktora',
  krotko: 'wybuch reaktora',
  opis: 'Obraz wybuchu, od którego ginie okręt z przebitym rdzeniem: nowy — dysk fali i kula plazmy rozrywająca okręt, potem błysk, trzy sekundy zalania światłem, stygnąca chmura i smugi dymu; dawny — krótka kula ognia na gazie gry. Skutki w walce są te same.',
  opcje: Object.freeze([...AUTORZY.map((a) => Object.freeze({ wartosc: a.wartosc, etykieta: a.etykieta })), Object.freeze({ wartosc: 'dawny', etykieta: 'dawny' })]),
  domyslna: 'fable',
  tryb: 'naZywo'
});
export const PRZELACZNIK_BARWY_REAKTORA = Object.freeze({
  id: 'barwaReaktora',
  nazwa: 'Barwa wybuchu reaktora',
  krotko: 'barwa reaktora',
  opis: 'Barwa nowego wybuchu reaktora (środek zalania zawsze biały).',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'pomaranczowy', etykieta: 'pomarańczowa' }),
    Object.freeze({ wartosc: 'zielony', etykieta: 'zielona' }),
    Object.freeze({ wartosc: 'blekitny', etykieta: 'błękitna' })
  ]),
  domyslna: 'pomaranczowy',
  tryb: 'naZywo'
});
export const PRZELACZNIK_PROMIENI_WYBUCHU = Object.freeze({
  id: 'promienieWybuchu',
  nazwa: 'Promienie wybuchu',
  krotko: 'promienie wybuchu',
  opis: 'Snopy światła nowego wybuchu reaktora: wrak, lecące płyty i okręty przed wybuchem rzucają cienie w jego mgiełce, jak przy Słońcu.',
  opcje: Object.freeze([
    Object.freeze({ wartosc: 'wylaczone', etykieta: 'wyłączone' }),
    Object.freeze({ wartosc: 'zwykle', etykieta: 'zwykłe' }),
    Object.freeze({ wartosc: 'mocne', etykieta: 'mocne' })
  ]),
  domyslna: 'zwykle',
  tryb: 'naZywo'
});

const POJEMNOSC = 8, OPOR_POWIETRZA = 0.9;      // [1/s]
const gladko = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const rekord = () => ({ zyje: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, opor: 0, L: 0, t0: 0, ziarno: 0, paleta: '', pierscien: null, zapasc: 0, blysk: 0 });

export class ObrazWybuchuReaktora {
  constructor(ctx, { core = Core3D, autorzy = AUTORZY } = {}) {
    this.ctx = ctx;
    this.autorzy = autorzy;
    this.obrazy = new Map(autorzy.map((a) => [a.wartosc, new a.Klasa({ Core3D: core, rodzic: ctx.okr3d.grupa })]));
    this.core = core;
    this.wariant = 'dawny';
    this.barwa = PRZELACZNIK_BARWY_REAKTORA.domyslna;
    this.trwa = Array.from({ length: POJEMNOSC }, rekord);
    this.poczatek = [0, 0, 0];
    this._k = { t: 0, kamera: null, poczatek: this.poczatek, grunt: null };
    this._grunt = new Float64Array(7);
    this._p = [0, 0, 0]; this._pk = [0, 0, 0];
    this.zamrozony = null;       // narzędzia: chwila od detonacji [s] zamiast czasu gry
    this.bezKadlubow = false;    // narzędzia (A/B): bez światła wybuchu wprost na kadłubach
    this.ukryty = false;         // narzędzia (koszt A/B): wybuch trwa, ale nic nie rysuje
    this.stat = { odpalone: 0 };
  }
  get obraz() { return this.obrazy.get(this.wariant) || null; }
  /** Czy zdarzenie rdzenia idzie do nowego efektu (false — dawna sekwencja na gazie gry). */
  get aktywny() { return !!this.obraz; }

  async start() { for (const o of this.obrazy.values()) await o.przygotuj(); }

  ustawWariant(v) {
    if (v === this.wariant) return;
    this.obraz?.wyczysc();
    this.wariant = v;
    if (this.obraz) for (const w of this.trwa) if (w.zyje) { w.paleta = this.barwa; this.obraz.start(w); }
  }

  /** Poziom promieni (przełącznik) — wszyscy autorzy, którzy je mają. */
  ustawPromienie(v) { for (const o of this.obrazy.values()) o.ustawPromienie?.(v); }

  ustawBarwe(v) {
    this.barwa = v;
    const o = this.obraz;
    for (const w of this.trwa) w.paleta = v;
    if (o?.ustawPalete) o.ustawPalete(v);
    else if (o) { o.wyczysc(); for (const w of this.trwa) if (w.zyje) o.start(w); }
  }

  /** Detonacja rdzenia okrętu lustra `ok` w punkcie jego ramy M, w chwili fizyki t; `rozmiar` — miara fali powrotnej (rdzeń). */
  detonacja(ok, lx, ly, lz, L, t, rozmiar) {
    const p = ok.model.zRamy(lx, ly, lz, this._p), v = ok.model.bodies[0].vel;
    // W razie rozbicia gracz jest tuż nad wrakiem. Gaz zatrzymuje
    // atmosfera, a rozmiar świetlnej kuli określa komora, nie cały Atlas.
    // Zasięg fizycznej fali powrotnej (rozmiar) pozostaje wspólny z rdzeniem.
    const zderzenie = ok === this.ctx.fiz?.gracz && this.ctx.fiz.atmosfera?.rozbity;
    if (zderzenie) L = Math.min(L, Math.max(130, rozmiar * 1.06));
    let w = this.trwa[0];
    for (const q of this.trwa) { if (!q.zyje) { w = q; break; } if (q.t0 < w.t0) w = q; }
    const a = this.autorzy.find((q) => q.wartosc === this.wariant);
    w.zyje = true; w.x = p[0]; w.y = p[1]; w.z = p[2]; w.vx = v.x; w.vy = v.y; w.vz = v.z; w.L = L; w.t0 = t;
    // Przy planecie kula ognia nie leci z wrakiem pod ziemię: gaz staje po ok. 2 s, a środek trzyma się nad gruntem.
    const G = this._gruntPod(w.x, w.y, w.z);
    w.opor = G ? OPOR_POWIETRZA : 0;
    if (G) {
      const vn = w.vx * G[0] + w.vy * G[1] + w.vz * G[2], dol = Math.min(0, vn), wys = -(G[0] * G[3] + G[1] * G[4] + G[2] * G[5]);
      w.vx = 0.55 * (w.vx - dol * G[0]); w.vy = 0.55 * (w.vy - dol * G[1]); w.vz = 0.55 * (w.vz - dol * G[2]);
      const wGore = Math.max(0, 0.3 * L - wys);
      p[0] = w.x += wGore * G[0]; p[1] = w.y += wGore * G[1]; p[2] = w.z += wGore * G[2];      // fala refrakcji z tego samego środka
    } else if (zderzenie) { w.vx *= 0.38; w.vy *= 0.38; w.vz *= 0.38; }
    w.ziarno = (ok.id * 0.618034 + t * 0.37) % 1; w.paleta = this.barwa; w.pierscien = a.pierscien; w.zycie = a.zycie(L); w.zapasc = a.zapasc ? a.zapasc(L) : 0; w.blysk = a.blysk ? a.blysk(L) : 0;
    this.obraz.start(w);
    this.ctx.impulsReaktora?.(p, t, rozmiar, ok.id, w);
    this.stat.odpalone++;
  }

  poResecie() { for (const w of this.trwa) w.zyje = false; for (const o of this.obrazy.values()) o.wyczysc(); this.zamrozony = null; ustawSwiatloWybuchu(null, 0, null); }

  /** Klatka: `czas` — czas fizyki obrazu, `cam` — kamera klatki gry (cel kadru = początek małych liczb). */
  przedRenderem(czas, cam) {
    let n = 0, t = czas;
    for (const w of this.trwa) {
      if (!w.zyje) continue;
      if (czas - w.t0 > w.zycie) w.zyje = false; else n++;
      if (this.zamrozony !== null) { w.zyje = true; n++; t = w.t0 + this.zamrozony; }
    }
    const o = this.obraz;
    if (!o || (!n && !o.stats().aktywne)) { ustawSwiatloWybuchu(null, 0, null); return; }
    if (this.ukryty) { o.wyczysc(); this._wroci = true; ustawSwiatloWybuchu(null, 0, null); return; }
    if (this._wroci) { this._wroci = false; for (const w of this.trwa) if (w.zyje) o.start(w); }
    scenaNaFizyke(this.ctx.u, cam.cel[0], cam.cel[1], cam.cel[2], this.poczatek);
    const K = this._k;
    K.t = t; K.kamera = this.core.cameraPersp;
    K.grunt = this._gruntPod(this.poczatek[0], this.poczatek[1], this.poczatek[2]);
    o.klatka(K);
    // światło wprost na kadłubach (moduł wybuchu nie zna okrętów); oko — kamera tego samego renderu
    ustawSwiatloWybuchu(o.kadluby, this.bezKadlubow ? 0 : o.nKadlubow || 0, K.kamera);
  }

  /**
   * Planeta pod punktem fizyki: pion, punkt naturalnego gruntu (bez wykopu) względem niego i jasność dnia 0…1; bez niej null.
   * Blask nie ucina się wtedy na ziemi równą kreską, a w dzień nie gasi nieba wokół siebie.
   */
  _gruntPod(Px, Py, Pz) {
    const a = this.ctx.fiz?.atmosfera, uk = this.ctx.uklad, G = this._grunt;
    if (!a || !uk || !(a.nad < 20000)) return null;
    let blad = 20000, byl = false;
    for (let i = uk.duzy ? uk.planets.length - 1 : 0; i >= 0; i--) {
      const k = uk.duzy ? uk.planets[i].ladowanie : uk.ladowanie ?? uk.planeta21;
      if (!k) continue;
      scenaNaFizyke(this.ctx.u, k.x, -k.y, 0, this._pk);
      const x = Px - this._pk[0], y = Py - this._pk[1], z = Pz - this._pk[2], r = Math.sqrt(x * x + y * y + z * z), b = Math.abs(r - k.R - a.h);
      if (!(b < blad)) continue;
      const d = (k.R + a.teren) / r - 1;
      blad = b; byl = true;
      G[0] = x / r; G[1] = y / r; G[2] = z / r; G[3] = x * d; G[4] = y * d; G[5] = z * d;
      const sx = (uk.SUN?.x ?? k.x) - k.x, sy = k.y - (uk.SUN?.y ?? k.y), s = (G[0] * sx + G[1] * sy) / Math.max(1, Math.sqrt(sx * sx + sy * sy));
      G[6] = gladko((s + 0.12) / 0.32) * (1 - gladko((a.nad - 8000) / 12000));
    }
    return byl ? G : null;
  }

  /** Narzędzia: zatrzymany obraz w chwili `s` od detonacji (ostatniej, gdy trwa kilka) — null wraca do czasu gry. */
  zamroz(s = null) { this.zamrozony = s === null ? null : Number(s); return this.zamrozony; }
  stan() { return this.trwa.filter((w) => w.zyje).map((w) => ({ x: w.x, y: w.y, z: w.z, v: [w.vx, w.vy, w.vz], L: w.L, t0: w.t0, ziarno: w.ziarno, paleta: w.paleta, blysk: w.blysk })); }
  stats() { const s = this.obraz?.stats(); return { wariant: this.wariant, barwa: this.barwa, odpalone: this.stat.odpalone, aktywne: s?.aktywne ?? 0, bloom: s?.bloom ?? 0 }; }
}
