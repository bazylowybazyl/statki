// Lot Bellatorem nad miastem — BROŃ W RĘKU (jak w grze: jedna grupa broni „w ręku”, LPM strzela tylko nią).
//
// Rejestr grup broni: każda grupa ma cyfrę (klawisz 1–9, także klawiatura numeryczna), nazwę i opis; wybór klawiszem
// albo przyciskiem w liczniku lotu (`#lot-hud`), LPM — spust grupy w ręku. Moduły broni (strzelanie wież — Tempest,
// Yamato L, Helios PD; rakiety i bomby — sesja `miasto-bomby`) dopisują swoje grupy (`dodaj`) i dostają co klatkę obrazu
// kontekst (`klatka(k)`): cel pod kursorem, stan spustu (tylko grupa w ręku ma `ogien` / `klik`), okręt i stan lotu.
// Pociski w locie lecą dalej po zmianie broni: `klatka` grupy idzie co klatkę dla KAŻDEJ grupy (`wReku` mówi, czy ta jest
// w ręku); wspólna symulacja modułu z kilkoma grupami (jedna pula pocisków) — `kazdaKlatka(fn)`, po spustach grup.
//
// Moduł czysty (bez three i DOM) poza `zbudujWierszBroni` (przyciski w liczniku lotu). Bez alokacji w klatce.
//
// Klawisze (decyzja zlecenia 2026-12-06): 1 — Tempest, 2 — Yamato L, 3 — rakiety, 4 — bomba atomowa, 5 — bomba plazmowa,
// 6 — Helios PD (wieże pomocnicze), dalsze cyfry — kolejne grupy. W locie cyfry wybierają broń; kadry miasta zostają
// przyciskami panelu (bez okrętu cyfry dalej przenoszą kamerę do kadrów).

/** Cyfra klawisza (1–9) z `KeyboardEvent.code` ('Digit3', 'Numpad3') albo 0. */
export function cyfraKlawisza(code) {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(code || '');
  return m ? Number(m[1]) : 0;
}

/**
 * Rejestr broni w ręku. Wynik:
 *  - `dodaj(grupa)` → grupa. Grupa: { id, cyfra (1–9), nazwa, opis?, klatka?(k), stan?() → { gotowa, tekst? } }.
 *    To samo id podmienia grupę (ponowne wczytanie modułu); cyfra zajęta przez inną grupę → błąd. Pierwsza dodana
 *    grupa (albo `domyslna`) trafia do ręki.
 *  - `usun(id)`, `wybierz(idAlboCyfra)` → bool, `wybrana` (id grupy w ręku albo null), `klawisz(code)` → bool (cyfra
 *    z grupą → wybór).
 *  - `spust(wcisniety)`: LPM wciśnięty (true — także „klik” dla najbliższej klatki) / puszczony (false); `ogien` — stan.
 *  - `kazdaKlatka(fn)` → odpięcie: fn(o) co klatkę po `klatka` wszystkich grup (wspólna symulacja modułu).
 *  - `klatka(o)`: strona, raz na klatkę obrazu, po celowaniu wież. o: { dt [s], kamera, cel (Vector3 | null — punkt
 *    pod kursorem: budynek, woksele albo grunt), budynek (śpiący budynek z promienia kursora | null), stan (stan lotu:
 *    x, y, z, vx, vy, vz, kurs, predkosc…), okret (model Bellatora: wieze, grupa…) } — grupa dostaje TEN SAM obiekt
 *    z polami `wReku`, `ogien` (LPM trzymany i grupa w ręku), `klik` (LPM wciśnięty od poprzedniej klatki i grupa
 *    w ręku) — nie trzymaj go po powrocie z `klatka`.
 *  - `lista()` → [{ id, cyfra, nazwa, opis, wReku, gotowa, tekst }] (licznik, przyciski), `naZmiane(cb)` → odpięcie
 *    (wybór, dodanie, usunięcie), `stats()`.
 *  - `dodajRozgrzewke(fn)`: fn() → przywrócenie — siatki modułu z licznikiem instancji ≥ 2 na czas kompilacji pod
 *    kurtyną; strona woła raz `rozgrzewka()` → jedno przywrócenie wszystkich.
 *  - `naOdbudowe(fn)`: O — odbudowa miasta (strona woła `odbuduj()` razem z odbudową zniszczeń).
 * @param {{ domyslna?: string }} [o]
 */
export function utworzBronWReku({ domyslna = null } = {}) {
  /** Grupy posortowane po cyfrze. */
  const grupy = [];
  const kroki = [];
  const sluchacze = [];
  let wReku = null;
  let ogien = false;
  let klik = false;
  const stat = { kliki: 0, zmiany: 0 };

  const zmiana = () => { for (const cb of sluchacze) cb(); };
  const znajdz = (x) => (typeof x === 'number' ? grupy.find((g) => g.cyfra === x) : grupy.find((g) => g.id === x)) || null;

  function dodaj(g) {
    if (!g || typeof g.id !== 'string' || !g.id) throw new Error('broń w ręku: grupa bez id');
    const cyfra = Number(g.cyfra);
    if (!Number.isInteger(cyfra) || cyfra < 1 || cyfra > 9) throw new Error(`broń w ręku: ${g.id} — cyfra ${g.cyfra} poza 1–9`);
    const zajeta = grupy.find((q) => q.cyfra === cyfra && q.id !== g.id);
    if (zajeta) throw new Error(`broń w ręku: cyfra ${cyfra} zajęta przez ${zajeta.id}`);
    const k = grupy.findIndex((q) => q.id === g.id);
    if (k >= 0) grupy.splice(k, 1);
    grupy.push(g);
    grupy.sort((a, b) => a.cyfra - b.cyfra);
    // ręka: pusta → pierwsza grupa; domyślna przejmuje ją przy dodaniu, póki gracz sam nic nie wybrał
    const poprz = wReku;
    if (!wReku || !znajdz(wReku) || (g.id === domyslna && stat.zmiany === 0)) wReku = g.id;
    if (poprz !== wReku) powiadom(poprz, wReku);
    zmiana();
    return g;
  }

  function powiadom(stara, nowa) {
    if (stara) znajdz(stara)?.wybrana?.(false);
    if (nowa) znajdz(nowa)?.wybrana?.(true);
  }

  function usun(id) {
    const k = grupy.findIndex((q) => q.id === id);
    if (k < 0) return false;
    grupy.splice(k, 1);
    if (wReku === id) { wReku = grupy[0]?.id ?? null; powiadom(null, wReku); }
    zmiana();
    return true;
  }

  function wybierz(x) {
    const g = znajdz(x);
    if (!g) return false;
    if (g.id !== wReku) {
      const poprz = wReku;
      wReku = g.id;
      stat.zmiany++;
      powiadom(poprz, wReku);
      zmiana();
    }
    return true;
  }

  const klawisz = (code) => { const c = cyfraKlawisza(code); return c > 0 && wybierz(c); };

  function spust(wcisniety) {
    if (wcisniety) { ogien = true; klik = true; stat.kliki++; } else ogien = false;
  }

  function kazdaKlatka(fn) {
    kroki.push(fn);
    return () => { const k = kroki.indexOf(fn); if (k >= 0) kroki.splice(k, 1); };
  }

  /** Rozgrzewka siatek modułów broni pod kurtyną: fn() → przywrócenie (liczniki instancji ≥ 2 na czas kompilacji). */
  const rozgrzewki = [];
  const dodajRozgrzewke = (fn) => { rozgrzewki.push(fn); };
  /** Strona pod kurtyną: wszystkie rozgrzewki naraz → jedno przywrócenie. */
  function rozgrzewka() {
    const przywroc = rozgrzewki.map((fn) => fn());
    return () => { for (const p of przywroc) if (typeof p === 'function') p(); };
  }
  /** O — odbudowa miasta: moduły broni czyszczą swoje ślady (kratery w gruncie, pożary, pociski w locie). */
  const odbudowy = [];
  const naOdbudowe = (fn) => { odbudowy.push(fn); };
  const odbuduj = () => { for (const fn of odbudowy) fn(); };

  function klatka(o) {
    for (let i = 0; i < grupy.length; i++) {
      const g = grupy[i];
      if (!g.klatka) continue;
      const reka = g.id === wReku;
      o.wReku = reka;
      o.ogien = reka && ogien;
      o.klik = reka && klik;
      g.klatka(o);
    }
    o.wReku = false; o.ogien = false; o.klik = false;
    klik = false;
    for (let i = 0; i < kroki.length; i++) kroki[i](o);
  }

  function lista() {
    return grupy.map((g) => {
      const s = g.stan ? g.stan() : null;
      return { id: g.id, cyfra: g.cyfra, nazwa: g.nazwa || g.id, opis: g.opis || '', wReku: g.id === wReku, gotowa: s ? s.gotowa !== false : true, tekst: s?.tekst || '' };
    });
  }

  function naZmiane(cb) {
    sluchacze.push(cb);
    return () => { const k = sluchacze.indexOf(cb); if (k >= 0) sluchacze.splice(k, 1); };
  }

  return {
    dodaj, usun, wybierz, klawisz, spust, kazdaKlatka, klatka, lista, naZmiane, dodajRozgrzewke, rozgrzewka, naOdbudowe, odbuduj,
    get wybrana() { return wReku; },
    get ogien() { return ogien; },
    grupa: (x) => znajdz(x),
    stats: () => ({ wReku, ogien, ...stat, grupy: lista() }),
  };
}

/**
 * Wiersz broni w liczniku lotu: przycisk na grupę („cyfra nazwa”, grupa w ręku podświetlona, stan gotowości obok).
 * `rodzic` — element licznika (`#lot-hud`), który ma `pointer-events: none` — wiersz włącza je dla siebie. Zwraca
 * odświeżenie (stan gotowości; licznik woła je ~10 razy na sekundę) — przyciski przebudowuje sam przy zmianie rejestru.
 */
export function zbudujWierszBroni(bron, rodzic) {
  const doc = rodzic.ownerDocument;
  if (!doc.getElementById('lot-bron-styl')) {
    const styl = doc.createElement('style');
    styl.id = 'lot-bron-styl';
    styl.textContent = `
      #lot-hud .bron { display: flex; justify-content: center; gap: 5px; margin: 4px 0 2px; pointer-events: auto; }
      #lot-hud .bron button { background: #10161f; color: #dde4ea; border: 1px solid #2c3d4d; border-radius: 4px; padding: 2px 8px; font: 600 12px/1.4 ui-monospace, Consolas, monospace; cursor: pointer; }
      #lot-hud .bron button:hover { border-color: #ffb070; }
      #lot-hud .bron button.wl { border-color: #ffb070; background: #2a1d10; color: #ffd9b0; }
      #lot-hud .bron button .st { margin-left: 6px; color: #8fa3b3; font-weight: 400; }
      #lot-hud .bron button.wl .st { color: #ffb070; }
      #lot-hud .bron button.nie .st { color: #e07a6a; }
    `;
    doc.head.appendChild(styl);
  }
  const wiersz = doc.createElement('div');
  wiersz.className = 'bron';
  rodzic.insertBefore(wiersz, rodzic.firstChild);
  let przyciski = new Map();
  function przebuduj() {
    wiersz.textContent = '';
    przyciski = new Map();
    for (const g of bron.lista()) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.title = `${g.cyfra} — ${g.nazwa}${g.opis ? `: ${g.opis}` : ''}`;
      const n = doc.createElement('span'); n.textContent = `${g.cyfra} ${g.nazwa}`;
      const s = doc.createElement('span'); s.className = 'st';
      b.append(n, s);
      // klik przycisku wybiera broń, a nie strzela (przycisk leży poza kanwą); fokus oddany, żeby klawisze lotu działały
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', () => { bron.wybierz(g.id); b.blur(); });
      wiersz.appendChild(b);
      przyciski.set(g.id, { b, s });
    }
    odswiez();
  }
  function odswiez() {
    for (const g of bron.lista()) {
      const p = przyciski.get(g.id);
      if (!p) continue;
      p.b.classList.toggle('wl', g.wReku);
      p.b.classList.toggle('nie', !g.gotowa);
      if (p.s.textContent !== g.tekst) p.s.textContent = g.tekst;
    }
  }
  bron.naZmiane(przebuduj);
  przebuduj();
  return odswiez;
}
