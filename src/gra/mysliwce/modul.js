// ============================================================
// NOWA GRA — MODUŁ MYŚLIWCÓW (klej strony). Słowa użytkownika (2026-12-15): „myśliwce i bombowce klawisz Z”.
// Logika w rdzeniu (`src/okrety-szkielet/mysliwce/` — mózg i pilot ze starej gry, start z wyrzutni, broń przez pulę walki);
// tu tylko: klawisz Z → rozkaz `mysliwce('z')` (start → ESKORTA → ATAK → POWRÓT → ESKORTA), cele walki (namiar T / cele
// wskazane — `ctx.celeWalki`) → rozkaz `cele` (ATAK bierze pierwszy), przełączniki w grze (F2: „Myśliwce”, „Skład hangarów
// Atlasa”, „Wróg wypuszcza myśliwce”), J — wroga eskadra (deweloperski), obraz (`obraz.js`), panel stanu eskadr (lewy
// dolny róg nad przyciskiem F2), encje interfejsu (`ctx.encjeDodatkowe` → `sw.maszyny` interfejsu: radar i kwadraty IFF
// wrogich maszyn; namiar T / Tab i skan X biorą tylko okręty).
// ============================================================
import { ObrazMysliwcow } from './obraz.js';
import { POLA_MASZYNY, ROZKAZ, WYNIK_Z, FLAGI_MASZYNY } from '../../okrety-szkielet/mysliwce/mysliwce.js';
import { fizykaNaGre } from '../uklad.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { EFEKTY_MASZYN } from '../walka/efekty.js';

export const PRZELACZNIK_MYSLIWCOW = Object.freeze({
  id: 'mysliwce', nazwa: 'Myśliwce', krotko: 'myśliwce',
  opis: 'Eskadry maszyn: Z — start z hangarów Atlasa, eskorta, atak, powrót. Wyłączone — maszyn nie ma (te w locie znikają).',
  opcje: Object.freeze([Object.freeze({ wartosc: 'wl', etykieta: 'włączone' }), Object.freeze({ wartosc: 'wyl', etykieta: 'wyłączone' })]),
  domyslna: 'wl', tryb: 'naZywo'
});
export const PRZELACZNIK_SKLADU = Object.freeze({
  id: 'mysliwceSklad', nazwa: 'Skład hangarów Atlasa', krotko: 'skład hangarów',
  opis: 'Co startuje z sześciu wyrzutni Atlasa przy następnym Z: sześć eskadr myśliwców (jak dawniej) albo cztery eskadry myśliwców i dwie bombowców.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'mysliwce', etykieta: '6 × myśliwce' }), Object.freeze({ wartosc: 'mieszany', etykieta: '4 × myśliwce + 2 × bombowce' })]),
  domyslna: 'mieszany', tryb: 'naZywo'
});
export const PRZELACZNIK_WROGA = Object.freeze({
  id: 'mysliwceWrog', nazwa: 'Wróg wypuszcza myśliwce', krotko: 'wróg bez myśliwców',
  opis: 'Okręt piratów z AI (F3) wypuszcza maszyny z burt, gdy wróg jest w zasięgu 12 km (dawny skład grupy lotniczej piratów).',
  opcje: Object.freeze([Object.freeze({ wartosc: 'tak', etykieta: 'tak' }), Object.freeze({ wartosc: 'nie', etykieta: 'nie' })]),
  domyslna: 'tak', tryb: 'naZywo'
});

const NAZWA_ROZKAZU = ['W HANGARACH', 'ESKORTA', 'ATAK', 'POWRÓT'];
const S = {
  obraz: null, panel: null, txt: '', wynikNr: 0, encje: new Map(), lista: [], numer: 0,
  listaA: [], listaB: [],                       // encje klatki na zmianę (poprzednia — przegląd zniknięć bez iteracji mapy)
  cele: new Float64Array(16), nCele: -1,        // ostatnio wysłane cele walki (porównanie liczb, bez klucza tekstowego)
  komunikat: { txt: '', do: 0 }, rozkazy: 0
};

function komunikat(ctx, txt, kolor = '') {
  S.komunikat.txt = txt; S.komunikat.do = performance.now() + 2200;
  ctx.komunikatWalki?.(txt, kolor);
}

/** Tekst wyniku Z (migawka `wynik`). */
export function tekstWynikuZ(kod) {
  switch (kod) {
    case WYNIK_Z.START: return 'MYŚLIWCE: START Z HANGARÓW — ESKORTA';
    case WYNIK_Z.ATAK: return 'MYŚLIWCE: ATAK';
    case WYNIK_Z.POWROT: return 'MYŚLIWCE: POWRÓT — LĄDOWANIE W HANGARACH';
    case WYNIK_Z.ESKORTA: return 'MYŚLIWCE: ESKORTA';
    case WYNIK_Z.START_TRWA: return 'MYŚLIWCE: START TRWA';
    case WYNIK_Z.WYLACZONE: return 'MYŚLIWCE WYŁĄCZONE (F2)';
    case WYNIK_Z.ZASILANIE: return 'HANGARY BEZ ZASILANIA';
    case WYNIK_Z.ZNISZCZONY: return 'MYŚLIWCE: NOSICIEL ZNISZCZONY — BEZ LĄDOWANIA';
    case WYNIK_Z.SKOK: return 'MYŚLIWCE: W SKOKU I NA TORZE NIE STARTUJĄ';
    case WYNIK_Z.PUSTE_HANGARY: return 'MYŚLIWCE: HANGARY PUSTE — ODBUDOWA TRWA';
    default: return 'MYŚLIWCE: BRAK HANGARÓW';
  }
}

const wyslij = (ctx, nazwa, ...a) => ctx.F.zdalna.wKrokach('mysliwce', nazwa, ...a);

/** Encja interfejsu maszyny (kształt encji `src/gra/interfejs/encje.js`; obiekt trwały na id maszyny). */
function encjaMaszyny(id) {
  return {
    id: `mysliwiec-${id}`, klucz: 'mysliwiec', nazwa: 'MYŚLIWIEC', name: 'MYŚLIWIEC', klasa: 'myśliwiec', type: 'fighter', shipFrame: '',
    strona: 'neutralny', x: 0, y: 0, z: 0, wys: 0, pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, vx: 0, vy: 0, vz: 0, angle: 0, kurs: 0,
    radius: 12, dlugosc: 26, szerokosc: 16, fighter: true,
    friendly: false, isPirate: false, wrogi: false, playerOwned: false, isCapitalShip: false, isWreck: false, dead: false,
    hp: 1, maxHp: 1, hull: { val: 1, max: 1 }, plyty: 0, plytyMax: 0, czesci: 1, dzialajacy: true, wrakPowod: null,
    rdzen: 1, silnikiZywe: -1, silniki: -1, zniszczony: false, tarcza: 0, tarczaMax: 0, tarczaStan: 0, tarczaBlokuje: false,
    sensors: null, czesc: false, okret: null, wysokosc3D: true, _sensorAwareness: 0, _sensorDist: Infinity, _nr: 0, _idM: id
  };
}
const NAZWY_RODZAJU = ['MYŚLIWIEC', 'PRZECHWYTUJĄCY', 'SZTURMOWY', 'BOMBOWIEC', 'TORPEDOWIEC', 'KANONIERKA'];
const _g = [0, 0];

/** Encje maszyn z lustra (pozy kroku + v · czas od kroku) → `ctx.encjeDodatkowe` (bez alokacji poza nową maszyną). */
function odswiezEncje(ctx, dtO) {
  const L = ctx.fiz.mysliwce?.lustro, nr = ++S.numer;
  const prev = S.lista, out = S.lista = prev === S.listaA ? S.listaB : S.listaA;
  out.length = 0;
  const n = L && L.dane ? L.n : 0, D = L ? L.dane : null, zPl = L ? L.zRef : 0;
  for (let i = 0; i < n; i++) {
    const o = i * POLA_MASZYNY, id = D[o];
    let e = S.encje.get(id);
    if (!e) { e = encjaMaszyny(id); S.encje.set(id, e); }
    e._nr = nr;
    const x = D[o + 1] + D[o + 4] * dtO, y = D[o + 2] + D[o + 5] * dtO, z = D[o + 3] + D[o + 6] * dtO;
    fizykaNaGre(ctx.u, x, y, _g);
    e.x = e.pos.x = _g[0]; e.y = e.pos.y = _g[1]; e.z = z; e.wys = z - zPl;
    e.vx = e.vel.x = D[o + 4]; e.vy = e.vel.y = -D[o + 5]; e.vz = D[o + 6]; e.angle = -D[o + 7]; e.kurs = D[o + 7];
    const swoj = (D[o + 13] & FLAGI_MASZYNY.GRACZ) !== 0 || D[o + 10] === 1 || D[o + 10] === 2;
    e.strona = swoj ? 'sojusznik' : D[o + 10] === 3 ? 'wrog' : 'neutralny';
    e.friendly = swoj; e.wrogi = e.strona === 'wrog'; e.isPirate = (D[o + 13] & FLAGI_MASZYNY.PIRAT) !== 0; e.playerOwned = (D[o + 13] & FLAGI_MASZYNY.GRACZ) !== 0;
    e.nazwa = e.name = NAZWY_RODZAJU[D[o + 9]] || 'MYŚLIWIEC';
    e.hp = D[o + 11]; e.hull.val = e.hp;
    e.dead = false;
    out.push(e);
  }
  // maszyny, których już nie ma (śmierć, lądowanie, reset) — martwe, poza mapą (namiar i ślady radaru gasną)
  for (let i = 0; i < prev.length; i++) { const e = prev[i]; if (e._nr !== nr && !e.dead) { e.dead = true; S.encje.delete(e._idM); } }
  ctx.encjeDodatkowe = out;
}

function panel() {
  const el = document.createElement('div');
  el.id = 'mysliwce-panel';
  el.style.cssText = 'position:fixed;left:14px;bottom:52px;z-index:30;pointer-events:none;font:12px/1.35 ui-monospace,Consolas,monospace;'
    + 'color:#cfe6ff;letter-spacing:.04em;text-shadow:0 0 2px #000,1px 1px 0 #000,-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000;';
  document.body.appendChild(el);
  const st = document.createElement('style');
  st.textContent = 'body.bez-hud #mysliwce-panel{display:none}';
  document.head.appendChild(st);
  return el;
}

export const modulMysliwcow = {
  nazwa: 'mysliwce',

  async start(ctx) {
    S.obraz = new ObrazMysliwcow(ctx);
    await S.obraz.start();
    S.lista = S.listaA;
    ctx.encjeDodatkowe = S.lista;
    const P = ctx.przelaczniki;
    const wl = (v) => wyslij(ctx, 'wl', v !== 'wyl');
    const sklad = (v) => wyslij(ctx, 'sklad', v);
    const wrog = (v) => wyslij(ctx, 'wrogNosiciele', v !== 'nie');
    wl(P?.dodaj ? P.dodaj({ ...PRZELACZNIK_MYSLIWCOW, przyZmianie: wl }) : PRZELACZNIK_MYSLIWCOW.domyslna);
    sklad(P?.dodaj ? P.dodaj({ ...PRZELACZNIK_SKLADU, przyZmianie: sklad }) : PRZELACZNIK_SKLADU.domyslna);
    wrog(P?.dodaj ? P.dodaj({ ...PRZELACZNIK_WROGA, przyZmianie: wrog }) : PRZELACZNIK_WROGA.domyslna);
    ctx.F.naZmianeOkretow.push((co) => { if (co === 'reset') { S.obraz?.poResecie(); S.nCele = -1; } });
    S.panel = panel();
  },

  akcja(id, ctx) {
    if (id === 'mysliwce.z') {
      if (ctx.S.pauza) { komunikat(ctx, 'PAUZA — ROZKAZ MYŚLIWCÓW NIE POSZEDŁ', 'poza'); return true; }
      wyslij(ctx, 'z'); S.rozkazy++;
      return true;
    }
    if (id === 'mysliwce.wrog') { wyslij(ctx, 'wrogaEskadra', { rola: 'multirole', ile: 9 }); komunikat(ctx, 'WROGA ESKADRA 6 KM PRZED DZIOBEM'); return true; }
    return false;
  },

  poKrokuFizyki(ctx) {
    S.obraz?.poKroku();
    const L = ctx.fiz.mysliwce?.lustro;
    if (L && L.gracz && L.gracz[6] !== S.wynikNr) {
      S.wynikNr = L.gracz[6];
      if (L.gracz[6] > 0) komunikat(ctx, tekstWynikuZ(L.gracz[7]), L.gracz[7] > 0 ? '' : 'poza');
    }
    // cele walki (namiar T pierwszy, potem wskazane) → rdzeń po zmianie
    const c = ctx.celeWalki, n = c && c.n ? Math.min(c.n, S.cele.length) : 0;
    let zmiana = n !== S.nCele;
    for (let i = 0; i < n && !zmiana; i++) zmiana = S.cele[i] !== c.ids[i];
    if (zmiana) {
      S.nCele = n;
      for (let i = 0; i < n; i++) S.cele[i] = c.ids[i];
      wyslij(ctx, 'cele', n ? Array.from(c.ids).slice(0, n) : []);
    }
  },

  poKamerze(ctx, t) {
    const dtO = t.dtGry > 0 ? -(1 - t.alpha) * DT : 0;
    odswiezEncje(ctx, dtO);
  },

  przedRenderem(ctx, t) {
    if (!S.obraz) return;
    const fiz = ctx.fiz;
    const czasObrazu = fiz.czas - (t.dtGry > 0 ? (1 - t.alpha) * DT : 0);
    S.obraz.przedRenderem(czasObrazu, t.cam);
    // panel stanu eskadr gracza (tekst tylko przy zmianie)
    const L = fiz.mysliwce?.lustro;
    let txt = 'Z — MYŚLIWCE';
    if (L && L.wl === false) txt = 'MYŚLIWCE WYŁĄCZONE (F2)';
    else if (L && L.gracz) {
      const G = L.gracz, wLocie = G[0], wKolejce = G[1], pelny = G[2], roz = G[3], wrogie = G[4], wHangarze = G[5];
      txt = `MYŚLIWCE · ${NAZWA_ROZKAZU[roz] || ''} · w locie ${wLocie + wKolejce} · w hangarach ${wHangarze}/${pelny}${wrogie ? ` · wrogie ${wrogie}` : ''} · Z`;
    }
    if (txt !== S.txt && S.panel) { S.txt = txt; S.panel.textContent = txt; }
  },

  liniaHud(ctx) {
    const kom = performance.now() < S.komunikat.do ? ` · ${S.komunikat.txt}` : '';
    return `${S.txt}${kom}`;
  },

  hak(ctx) {
    return {
      /** Jak klawisz Z. */
      z: () => { wyslij(ctx, 'z'); return true; },
      /** Rozkaz eskadr gracza wprost: 'escort' | 'attack' | 'return'. */
      rozkaz: (o) => wyslij(ctx, 'rozkaz', o),
      /** Wroga eskadra: { x, y, z (fizyka), rola, ile, strona }. */
      wrogaEskadra: (o = {}) => wyslij(ctx, 'wrogaEskadra', o),
      // `tanieEfekty` — narzędzia (A/B obrazu broni maszyn w jednym przebiegu, `EFEKTY_MASZYN` w `walka/efekty.js`)
      ustaw: (o = {}) => { if (o.wl !== undefined) wyslij(ctx, 'wl', !!o.wl); if (o.sklad) wyslij(ctx, 'sklad', o.sklad); if (o.wrog !== undefined) wyslij(ctx, 'wrogNosiciele', !!o.wrog); if (o.tanieEfekty !== undefined) EFEKTY_MASZYN.tanio = !!o.tanieEfekty; },
      /** Stan z lustra: liczby eskadr gracza, rozkaz, wynik Z, liczniki rdzenia, obraz. */
      stan: () => {
        const L = ctx.fiz.mysliwce?.lustro;
        if (!L) return null;
        const [wLocie, wKolejce, pelny, roz, wrogie, wHangarze, wynikNr, wynikKod] = L.gracz;
        return { n: L.n, wLocie, wKolejce, pelny, wHangarze, rozkaz: NAZWA_ROZKAZU[roz], wrogie, wynik: [wynikNr, wynikKod], wl: L.wl, sklad: L.sklad, wrogNosiciele: L.wrogNosiciele,
          krok: { fizMs: ctx.fiz.stat.fizMs, mysliwceMs: ctx.fiz.stat.mysliwceMs, walkaMs: ctx.fiz.stat.walkaMs }, licz: { ...L.licz }, trafieniaTarcz: ctx.fiz.walka?.licz?.trafieniaTarcz ?? null,
          obraz: S.obraz ? { ...S.obraz.stat, f3d: { ...S.obraz.f3d.stats, byKind: Array.from(S.obraz.f3d.stats.byKind), lod: Array.from(S.obraz.f3d.stats.lod) } } : null, tekst: S.txt };
      },
      /** Maszyny (fizyka): [{ id, x, y, z, vx, vy, vz, kurs, rodzaj, strona, hp, stan, flagi, nosiciel }]. */
      lista: () => {
        const L = ctx.fiz.mysliwce?.lustro, out = [];
        if (!L || !L.dane) return out;
        for (let i = 0; i < L.n; i++) {
          const D = L.dane, o = i * POLA_MASZYNY;
          out.push({ id: D[o], x: D[o + 1], y: D[o + 2], z: D[o + 3], vx: D[o + 4], vy: D[o + 5], vz: D[o + 6], kurs: D[o + 7], przechyl: D[o + 8], rodzaj: D[o + 9],
            strona: D[o + 10], hp: D[o + 11], stan: D[o + 12], flagi: D[o + 13], nosiciel: D[o + 14] });
        }
        return out;
      },
      encje: () => S.lista.length,
      /** A/B kosztu obrazu (narzędzia): { partie, kreski } — true chowa. */
      ukryj: (o = {}) => { if (S.obraz) Object.assign(S.obraz.ukryj, o); return S.obraz ? { ...S.obraz.ukryj } : null; },
      komunikat: () => (performance.now() < S.komunikat.do ? S.komunikat.txt : '')
    };
  }
};
