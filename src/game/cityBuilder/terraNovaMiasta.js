// City builder — STYL TERRA NOVA W MIEŚCIE Z PLANU (strona złożona `dema/miasto-razem.html`, przycisk „Styl miasta”,
// 2026-12-09). Przekład gotowego układu miasta (`ukladMiasta` z planem, tryb `lz` — budowle kupionego generatora) na
// budowle Terra Novy z naszego generatora (umowa `tn-1`, `dema/budynki-miasta/tn2/`). Plan, drogi, grunt i dzielnice
// zostają; zmienia się to, CO stoi na ziemi zabudowy. Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.
//
//  - PEŁNE OCZKA (kwartały z elementów poziomów 1–2, kwartały wieżowe, landmarki, megabudynki, centra, kwartały pierzei
//    planu) zabudowuje TA SAMA logika stref co strona budowy (`zabudujStrefeBudowy`, style `terranova-nowe` /
//    `terranova-handel`) na prostokącie rzutu oczka, z frontem na całym obwodzie: rząd przy ulicy + elementy głębokie
//    w środku. Wynik liczy się RAZ na wzorzec (typ strefy, poziom, rozmiar, odmiana z haszu oczka) i stawia z obrotem
//    oczka; wzorce idą do wypełnień (`wypelnienia.szablony` — place, chodniki, trawa liczą się z nich jak dotąd).
//    Dobór typu strefy: oczko przy alei albo arterii (ULICA HANDLOWA) i centrum `lz` — handlowa (bloki handlowe,
//    sklepiki, pawilony, supermarkety, galerie, wieże z galerią, centra), MEGA — także część oczek z haszu (centra
//    handlowe obok wież i osiedli), reszta — mieszkaniowa wg poziomu: 1 skraj — szeregowce i niskie bloki, 2 — bloki,
//    kwartały, osiedla, pierzeje głębokie, 3 i 4 — wieże na podium, dwie wieże, osiedla wysokie, żagle.
//  - ELEMENTY PIERZEI STREF NIEREGULARNYCH (zabudowa łukami — ronda, kliny, koła) zostają w miejscu i z gięciem: element
//    `lz-pz-<L>-<n|w>` → blok Terra Novy tego samego rzutu (na poziomie 1 do 44 m — część szeregowców), klasa h → żagiel,
//    element przy alei / arterii → blok handlowy (poziom 1 — sklepiki), megaramię `lz-pz-96-m` (112 × 48 m) → dwa rzędy po
//    trzy budowle 32 m po tym samym łuku (żagle od ulicy, bloki za nimi).
//  - WIEŻE KLINÓW (`ccg`) → największy typ głęboki Terra Novy, który mieści się w rzucie wieży (najbliższy mniejszy; gdy
//    żaden — prosty blok przy ulicy); resztę rzutu dopełniają wypełnienia.
//  - Wariant budowli na miejscu — `wariantBudynku` (sąsiedzi w oczku / strefie różni), tylko budowle ze spisu (`dostepne`).
//  - Nabrzeża i cele oblężenia zostają (osobne modele strony).
// Wynik: kopia układu z nowymi `pozycje` (rodzaj `tn`: model, klocek, rzut, luk…), `wypelnienia` (kwartały z wzorców,
// strefy bez zmian), `terraNova` (liczby, użyte modele, czas) i `zrodlo` (układ wejścia — kadry strony liczą się z niego,
// więc oba style pokazują te same miejsca).
import { zabudujStrefeBudowy } from './zabudowaBudowy.js';
import { ZESTAWY_STREF, GLEBOKIE_TN, GLEBOKIE_HANDLU_TN, PIERZEJE_TN, PIERZEJE_HANDLU_TN, wariantBudynku } from './katalogBudowy.js';
import { prostokat } from '../cityPlan/ksztalty.js';
import { poziomMiejsca } from '../cityPlan/poziomyZabudowy.js';
import { najblizszaDroga } from '../cityPlan/zapytaniaPlanu.js';
import { wygnijPunkt, wygnijDoSwiata } from '../cityPlan/giecieBudynkow.js';
import { KLASY_DROG } from '../cityPlan/grafDrog.js';
import { KATALOG_STREF } from '../cityPlan/zabudowaStrefy.js';

const z = Object.freeze;

/**
 * Parametry przekładu: `odmiany` — wzorców na (typ, poziom, rozmiar), `handelMega` — udział oczek handlowych na poziomie
 * MEGA (poza ulicami handlowymi), `szeregowce` — udział szeregowców wśród elementów do 44 m na poziomie 1 (strefy łuków),
 * `ulica` — zasięg ulicy handlowej od krawędzi jezdni [m] (oczko: środek boku, element: sonda 8 m przed frontem),
 * `klasyHandlu` — klasy dróg ulic handlowych, `aleje` — udział odcinków alei handlowych (arteria — zawsze), `tolWiezy` —
 * zapas rzutu wieży klina [m].
 */
export const TN_MIASTO = z({ odmiany: 6, handelMega: 0.4, szeregowce: 0.6, ulica: z({ oczko: 30, element: 12, sonda: 8 }), klasyHandlu: z(['aleja', 'arteria']), aleje: 0.5, tolWiezy: 1 });

/** Hasz 0…1 (bez Math.random). */
function h01(a, b = 0, c = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h ^ (b | 0), 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h ^ (c | 0), 0x27d4eb2f);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Rzut elementu rzędu Terra Novy [dl, gl, yF, xMin, xMax] po klocku katalogu (miejsca `lz-pz`, szeregowce, pierzeje głębokie, sklepiki). */
function rzutRzedu(klocek) {
  const e = [...PIERZEJE_TN, ...PIERZEJE_HANDLU_TN].find((q) => q.klocek === klocek);
  if (e) return [e.dl, e.gl, e.yF, e.xMin, e.xMax];
  const m = /^lz-pz-(\d+)-([nwh])$/.exec(klocek);
  if (m) { const dl = Number(m[1]) + 5.2; return [dl, 23.2, -11.6, -dl / 2, dl / 2]; }
  return null;
}

/**
 * Przekład układu. Opcje: `plan` (ulice handlowe; bez planu — tylko MEGA z haszu), `ziarno` (liczba całkowita),
 * `dostepne` (Set nazw budowli ze spisu `tn2/spis.json`; null — wszystkie z katalogu), `P` — parametry.
 */
export function ukladTerraNovy(uklad, { plan = null, ziarno = 0, dostepne = null, P = TN_MIASTO } = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const zs = ziarno | 0;
  const elM = ZESTAWY_STREF.mieszkaniowa['terranova-nowe'].elementy, elH = ZESTAWY_STREF.handlowa['terranova-handel'].elementy;
  const lista = (mapa, klocek) => (mapa[klocek] || []).filter((n) => !dostepne || dostepne.has(n));
  const liczby = { oczka: 0, oczkaHandlowe: 0, wzorce: 0, elementyStref: 0, elementyHandlowe: 0, megaramiona: 0, wiezeKlinow: 0, bezModelu: 0, typy: {}, poziomy: {} };
  const modele = new Set();
  const pozycje = [];
  const W = uklad.wypelnienia || {};
  const poziomStrefy = new Map((W.strefy || []).map((s) => [s.id, s.poziom || 0]));
  const dzielnice = uklad.dzielnice || [];
  const lvPunktu = (x, y, dz) => {
    const d = dzielnice[dz];
    if (!d) return 3;
    if (uklad.poziomy) return poziomMiejsca(d, x, y, { centrum: uklad.poziomy.centrum, rhoSrednia: uklad.poziomy.rhoSrednia });
    return d.typ === 'mieszkaniowa' ? 3 : d.typ === 'obrzeza' ? (d.rho <= 0.87 ? 2 : 1) : 4;
  };
  // ULICA HANDLOWA: punkt nie dalej niż `zapas` od krawędzi jezdni arterii albo alei planu; aleja handlowa — odcinek drogi
  // (krawędź grafu) z haszu, udział `P.aleje` (cały odcinek handlowy albo nie — ciągłe ulice sklepów)
  const przyHandlu = (x, y, zapas) => {
    if (!plan) return false;
    const d = najblizszaDroga(plan, x, y, { klasy: P.klasyHandlu, maks: 45 + zapas });
    if (!d) return false;
    const kl = plan.drogi.krawedzie[d.krawedz].klasa;
    if (d.d > (KLASY_DROG[kl]?.szer ?? 60) / 2 + zapas) return false;
    return kl !== 'aleja' || h01(zs, 919, d.krawedz) < P.aleje;
  };
  /** Pozycja budowli `tn` (model wybrany z listy wariantów — id miejsca dla `wariantBudynku`). */
  const postaw = (warianty, id, b, extra) => {
    if (!warianty.length) { liczby.bezModelu++; return null; }
    const model = warianty[wariantBudynku(id, warianty.length)];
    modele.add(model);
    const typ = /^tn-([a-z]+)-/.exec(model)?.[1] || '?';
    liczby.typy[typ] = (liczby.typy[typ] || 0) + 1;
    const p = {
      rodzaj: 'tn', model, klocek: b.klocek, x: +b.x.toFixed(2), y: +b.y.toFixed(2), obrot: +b.obrot.toFixed(5), ziarno: b.ziarno, r: Math.round(0.5 * Math.hypot(b.dl, b.gl)),
      dzielnica: b.dzielnica, k: 1, rzut: [b.dl, b.gl], oczka: [0, 0], rola: b.rola, poziom: b.poziom, typStrefy: b.typStrefy, ...extra
    };
    if (b.luk) { p.luk = b.luk; p.lz = 'pierzeja'; }
    pozycje.push(p);
    return p;
  };

  // — 1. WZORCE OCZEK: (typ, poziom, rozmiar, odmiana) → elementy w układzie oczka (`zabudujStrefeBudowy`, front na obwodzie)
  const wzorce = new Map();
  const wzorzec = (typ, lv, dl, gl, k) => {
    const klucz = `tn|${typ}|${lv}|${Math.round(dl)}x${Math.round(gl)}|${k}`;
    let w = wzorce.get(klucz);
    if (!w) {
      const styl = typ === 'handlowa' ? 'terranova-handel' : 'terranova-nowe';
      w = zabudujStrefeBudowy({ klucz, typ, poziom: lv, ksztalt: prostokat(0, 0, 0, dl, gl), front: null, os: [1, 0] }, { ziarno: zs, styl })
        .map((b) => ({ klocek: b.klocek, x: b.x, y: b.y, obrot: b.obrot, dl: b.dl, gl: b.gl, rola: b.rola, ...(b.luk ? { luk: b.luk } : {}) }));
      wzorce.set(klucz, w);
      liczby.wzorce++;
    }
    return { klucz, w };
  };
  const kwartaly = [], szablony = {};
  /** Oczko (środek, obrót, rzut, poziom, dzielnica) → budowle wzorca Terra Novy. */
  const zabudujOczko = (o) => {
    const hx = Math.round(o.x), hy = Math.round(o.y);
    const c = Math.cos(o.obrot), s = Math.sin(o.obrot);
    let handel = o.handel === true;
    if (!handel) for (const [u, v] of [[o.dl / 2, 0], [-o.dl / 2, 0], [0, o.gl / 2], [0, -o.gl / 2]]) if (przyHandlu(o.x + u * c - v * s, o.y + u * s + v * c, P.ulica.oczko)) { handel = true; break; }
    if (!handel && o.lv >= 4 && h01(zs, 911, hx, hy) < P.handelMega) handel = true;
    const typ = handel ? 'handlowa' : 'mieszkaniowa';
    const lvW = Math.min(3, Math.max(1, o.lv));
    const k = Math.floor(h01(zs, 913, hx, hy) * P.odmiany) % P.odmiany;
    const { klucz, w } = wzorzec(typ, lvW, o.dl, o.gl, k);
    if (!szablony[klucz]) szablony[klucz] = w;
    kwartaly.push({ x: +o.x.toFixed(2), y: +o.y.toFixed(2), obrot: +o.obrot.toFixed(5), poziom: o.lv, szablon: klucz, dl: o.dl, gl: o.gl });
    liczby.oczka++; if (handel) liczby.oczkaHandlowe++;
    liczby.poziomy[o.lv] = (liczby.poziomy[o.lv] || 0) + 1;
    const mapa = handel ? elH : elM;
    const id0 = `o${hx},${hy}`;
    w.forEach((q, i) => {
      const x = o.x + q.x * c - q.y * s, y = o.y + q.x * s + q.y * c;
      const war = lista(mapa, q.klocek);
      postaw(war.length ? war : lista(elM, q.klocek), `${id0}/${i}`, {
        klocek: q.klocek, x, y, obrot: q.obrot + o.obrot, dl: q.dl, gl: q.gl, rola: q.rola, luk: q.luk ? { ...q.luk } : null,
        ziarno: +h01(zs, 37, Math.round(x), Math.round(y)).toFixed(5), dzielnica: o.dz, poziom: o.lv, typStrefy: typ
      }, { oczko: klucz });
    });
  };
  // kwartały z elementów (poziomy 1–2): oczka z listy wypełnień; ich elementy (pozycje pierzei bez strefy) — do zastąpienia
  const dzOczka = (x, y) => {
    let best = 0, bd = Infinity;
    for (const d of dzielnice) { const dd = (d.x - x) ** 2 + (d.y - y) ** 2; if (dd < bd) { bd = dd; best = d.id; } }
    return best;
  };
  for (const kw of W.kwartaly || []) {
    if (kw.strefa !== undefined) continue;
    zabudujOczko({ x: kw.x, y: kw.y, obrot: kw.obrot, dl: kw.dl || 224, gl: kw.gl || 154, lv: kw.poziom || 1, dz: dzOczka(kw.x, kw.y) });
  }

  // — 2. reszta pozycji układu
  const nrStrefy = new Map();
  const WIEZE = KATALOG_STREF.filter((q) => !q.siatka);
  for (const p of uklad.pozycje) {
    // element kwartału z elementów (bez strefy) — zastąpiony przez wzorzec oczka wyżej
    if (p.rodzaj === 'lz' && p.lz === 'pierzeja' && p.strefa === undefined) continue;
    // budowle wielkie i kwartały → oczko (rzut budowli, poziom miejsca)
    if ((p.rodzaj === 'lz' && ['kwartal', 'landmark', 'megabudynek', 'centrum'].includes(p.lz)) || p.rodzaj === 'kwartal') {
      const rz = p.rzut || [224, 154];
      zabudujOczko({ x: p.x, y: p.y, obrot: p.obrot, dl: rz[0], gl: rz[1], lv: lvPunktu(p.x, p.y, p.dzielnica), dz: p.dzielnica, handel: p.lz === 'centrum' });
      continue;
    }
    // element pierzei strefy nieregularnej — w miejscu, z gięciem
    if (p.rodzaj === 'lz' && p.lz === 'pierzeja' && p.luk) {
      const nr = (nrStrefy.get(p.strefa) || 0); nrStrefy.set(p.strefa, nr + 1);
      const lv = poziomStrefy.get(p.strefa) || lvPunktu(p.x, p.y, p.dzielnica);
      const m = /^lz-pz-(\d+)-([nwhm])$/.exec(p.model);
      if (!m) { liczby.bezModelu++; continue; }
      const L = Number(m[1]), kl = m[2];
      liczby.elementyStref++;
      const baza = { x: p.x, y: p.y, obrot: p.obrot, dzielnica: p.dzielnica, poziom: lv, rola: p.rola, ziarno: p.ziarno };
      if (kl === 'm') {
        // MEGARAMIĘ 112,1 × 48,1 m: dwa rzędy po trzy elementy 37,2 m po łuku rodzica (żagle przy ulicy, bloki za nimi)
        liczby.megaramiona++;
        const { kappa, yF } = p.luk;
        const DL = 37.2, GL = 23.2, YF = -11.6, krok = DL + 0.3;
        let j = 0;
        for (const [klocek, dyb] of [['lz-pz-32-h', 0], ['lz-pz-32-w', GL + 1.7]]) {
          for (const dx of [-krok, 0, krok]) {
            const q = podElement(p, kappa, yF, dx, dyb, YF);
            postaw(lista(elM, klocek), `${p.strefa}#m${nr}/${j++}`, { ...baza, klocek, x: q.x, y: q.y, obrot: q.obrot, dl: DL, gl: GL, luk: { kappa: q.kappa, yF: YF, xMin: -DL / 2, xMax: DL / 2 }, typStrefy: 'mieszkaniowa' }, { strefa: p.strefa });
          }
        }
        continue;
      }
      // ulica handlowa: sonda przed środkiem frontu (rząd przy ulicy; elementy wnętrza strefy — bez)
      let handel = false;
      if (p.rola !== 'wnetrze' && kl !== 'h') {
        const xm = (p.luk.xMin + p.luk.xMax) / 2, b = { x: p.x, y: p.y, obrot: p.obrot, kappa: p.luk.kappa, yF: p.luk.yF };
        const F = wygnijDoSwiata(xm, p.luk.yF, b), F2 = wygnijDoSwiata(xm, p.luk.yF - P.ulica.sonda, b);
        handel = przyHandlu(F2[0], F2[1], P.ulica.element) || przyHandlu(F[0], F[1], P.ulica.element);
      }
      let klocek = p.model, mapa = elM;
      if (handel) {
        mapa = elH;
        if (lv <= 1 && L <= 44) klocek = `tn-hs-${L}-d`;
        liczby.elementyHandlowe++;
      } else if (lv <= 1 && kl === 'n' && L <= 44 && h01(zs, 917, Math.round(p.x), Math.round(p.y)) < P.szeregowce) klocek = `tn-sz-${L}-d`;
      const rz = rzutRzedu(klocek) || [p.rzut[0], p.rzut[1], p.luk.yF, p.luk.xMin, p.luk.xMax];
      let war = lista(mapa, klocek);
      if (!war.length && mapa === elH) war = lista(elM, p.model);
      postaw(war, `${p.strefa}/${nr}`, { ...baza, klocek, dl: rz[0], gl: rz[1], luk: { kappa: p.luk.kappa, yF: rz[2], xMin: rz[3], xMax: rz[4] }, typStrefy: handel ? 'handlowa' : 'mieszkaniowa' }, { strefa: p.strefa });
      continue;
    }
    // wieża klina → największy typ głęboki w rzucie wieży (najbliższy mniejszy), w ostateczności prosty blok przy ulicy
    if (p.rodzaj === 'ccg') {
      const w = WIEZE.find((q) => q.klocek === `ccg-wieza-${String(p.odmiana).padStart(2, '0')}`) || WIEZE[WIEZE.length - 1];
      const lv = lvPunktu(p.x, p.y, p.dzielnica);
      const kand = [...Object.values(GLEBOKIE_TN), ...(lv >= 4 ? Object.values(GLEBOKIE_HANDLU_TN) : [])]
        .map((e) => ({ klocek: e.klocek, dl: e.dl, gl: e.gl, mapa: GLEBOKIE_TN[e.klocek] ? elM : elH, typ: GLEBOKIE_TN[e.klocek] ? 'mieszkaniowa' : 'handlowa' }))
        .concat([80, 60, 44, 32, 24].map((L) => ({ klocek: `lz-pz-${L}-w`, dl: L + 5.2, gl: 23.2, mapa: elM, typ: 'mieszkaniowa', rzad: true })));
      let wyb = null;
      for (const e of kand.sort((a, b) => b.dl * b.gl - a.dl * a.gl || a.klocek.localeCompare(b.klocek))) {
        const t = P.tolWiezy;
        if (e.dl <= w.dl + t && e.gl <= w.gl + t) { wyb = { ...e, obr: 0 }; break; }
        if (e.gl <= w.dl + t && e.dl <= w.gl + t) { wyb = { ...e, obr: Math.PI / 2 }; break; }
      }
      liczby.wiezeKlinow++;
      if (!wyb) { liczby.bezModelu++; continue; }
      postaw(lista(wyb.mapa, wyb.klocek), `ccg${Math.round(p.x)},${Math.round(p.y)}/0`, {
        klocek: wyb.klocek, x: p.x, y: p.y, obrot: p.obrot + wyb.obr, dl: wyb.dl, gl: wyb.gl, rola: 'wnetrze', ziarno: p.ziarno, dzielnica: p.dzielnica, poziom: lv,
        luk: wyb.rzad ? { kappa: 0, yF: -11.6, xMin: -wyb.dl / 2, xMax: wyb.dl / 2 } : null, typStrefy: wyb.typ
      }, {});
      continue;
    }
    // nabrzeża i inne — bez zmian
    pozycje.push(p);
  }
  // wypełnienia: kwartały ze wzorców Terra Novy (place i trawa między budowlami), strefy łuków bez zmian
  const wypelnienia = { ...W, kwartaly, szablony };
  const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  return {
    ...uklad, pozycje, wypelnienia, zrodlo: uklad,
    terraNova: { liczby: { ...liczby, budowle: pozycje.filter((p) => p.rodzaj === 'tn').length }, modele: [...modele].sort(), czasMs: Math.round(ms) }
  };
}

/**
 * ELEMENT POD ŁUKIEM RODZICA (megaramię dzielone na kilka budowli): rodzic `p` (x, y, obrot) gięty krzywizną κ z frontem yF;
 * element o środku frontu w x = dx rodzica i froncie dyb [m] w głąb za frontem rodzica, z frontem modelu `yFm`. Ten sam
 * środek łuku: obrót θ = κ·dx, krzywizna frontu elementu κ' = κ / (1 − κ·dyb) (promień 1/κ − dyb), początek elementu
 * O' = g(dx, yF + dyb) − R(θ)·(0, yFm). Zwraca { x, y, obrot, kappa } w świecie.
 */
export function podElement(p, kappa, yF, dx, dyb, yFm) {
  const k = Math.abs(kappa || 0) < 1e-9 ? 0 : kappa, th = k * dx;
  // prosto (κ = 0) — bez wzoru łuku (`wygnijPunkt` liczy wtedy z κ = 1e-6: front odchylony o ~1 mm)
  const P = k ? wygnijPunkt(dx, yF + dyb, k, yF) : [dx, yF + dyb];
  const st = Math.sin(th), ct = Math.cos(th);
  const ox = P[0] + st * yFm, oy = P[1] - ct * yFm;          // O' = P − R(θ)·(0, yFm)
  const c = Math.cos(p.obrot), s = Math.sin(p.obrot);
  return { x: p.x + ox * c - oy * s, y: p.y + ox * s + oy * c, obrot: p.obrot + th, kappa: Math.abs(k) < 1e-9 ? 0 : k / (1 - k * dyb) };
}
