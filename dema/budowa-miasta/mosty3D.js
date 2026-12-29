// Budowa miasta — MOSTY I TUNELE w obrazie strony: kawałki składowych poziomów dróg (`obrazPoziomow.js`: nawierzchnia
// podniesiona z `gruntMiasta`, lico, nasyp, bariery, spód płyty, filary, przyczółki, mury wykopów, portale, strop
// wylotu) idą do siatek gruntu (`grunt3D.js`) pod kluczem `poziomy|<podpis składowej>` — ten sam materiał i układ
// atrybutów co grunt, warstwa „estakady” rzuca cień (bez nowych pipeline'ów). Składowa przebudowuje się tylko po zmianie
// podpisu. Dziury wykopów w terenie — `wytnijWykopy` na kawałkach dróg w gruncie (strona woła przy każdej przebudowie
// kawałków).
import { skladowePoziomow, obrazSkladowej, wykopyStanu, wytnijWykopy } from '../../src/game/cityBuilder/obrazPoziomow.js';
import { zPoziomu } from '../../src/game/cityBuilder/poziomyDrog.js';

/** `teren()` — `TerenPlanety` miasta albo null (płaska strona), `wysokosc(x, y)` — grunt miasta po robotach. */
export function utworzMosty({ grunt, R, teren = () => null, wysokosc = null }) {
  const obecne = new Set();
  const liczby = { skladowe: 0, przebudowy: 0, ostatniaMs: 0, trojkaty: 0, filary: 0, portale: 0 };
  const trojkaty = new Map();

  /** Przebudowa składowych stanu, których podpis się zmienił. Zwraca klucze kawałków gruntu do przebudowy. */
  function przebuduj(stan) {
    const t0 = performance.now();
    const lista = skladowePoziomow(stan);
    const nowe = new Set(lista.map((s) => s.podpis));
    const brudne = new Set();
    for (const p of obecne) {
      if (nowe.has(p)) continue;
      for (const k of grunt.ustawStrefe(`poziomy|${p}`, null)) brudne.add(k);
      obecne.delete(p); trojkaty.delete(p);
    }
    for (const s of lista) {
      if (obecne.has(s.podpis)) continue;
      const o = obrazSkladowej(stan, s, { R, teren: teren(), wysokosc });
      if (teren()) for (const k of o.kawalki) k.bezwzgledne = true;
      for (const k of grunt.ustawStrefe(`poziomy|${s.podpis}`, o.kawalki)) brudne.add(k);
      obecne.add(s.podpis);
      trojkaty.set(s.podpis, o.liczby);
      liczby.przebudowy++;
    }
    liczby.skladowe = obecne.size;
    let tr = 0, f = 0, po = 0;
    for (const l of trojkaty.values()) { tr += l.trojkaty; f += l.filary; po += l.portale; }
    liczby.trojkaty = tr; liczby.filary = f; liczby.portale = po;
    liczby.ostatniaMs = +(performance.now() - t0).toFixed(1);
    return [...brudne];
  }

  /** Kawałki dróg w gruncie z dziurami wykopów stanu. */
  const zWykopami = (kawalki, stan) => wytnijWykopy(kawalki, wykopyStanu(stan));

  /**
   * ROZGRZEWKA (pod kurtyną): próbna składowa w (x, y) — most z pochylniami na nasypie i płycie, filary, wykop
   * z portalem — w warstwach „grunt” i „estakady” (pass cienia materiału gruntu). Zwraca przywrócenie (klucze kawałków).
   */
  function rozgrzewka(x, y) {
    const k = zPoziomu(1), t = zPoziomu(-1);
    const stan = {
      cytadela: null, ronda: [],
      wezly: [{ x, y, typ: 'koniec' }, { x: x + 120, y, typ: 'punkt', z: k }, { x: x + 200, y, typ: 'punkt', z: k }, { x: x + 320, y, typ: 'koniec' },
        { x, y: y + 200, typ: 'koniec' }, { x: x + 120, y: y + 200, typ: 'punkt', z: t }, { x: x + 200, y: y + 200, typ: 'koniec', z: t }],
      krawedzie: [{ a: 0, b: 1, klasa: 'ulica' }, { a: 1, b: 2, klasa: 'ulica' }, { a: 2, b: 3, klasa: 'ulica' }, { a: 4, b: 5, klasa: 'ulica' }, { a: 5, b: 6, klasa: 'ulica' }]
    };
    const kawalki = [];
    for (const s of skladowePoziomow(stan)) kawalki.push(...obrazSkladowej(stan, s, { R }).kawalki);
    const brudne = grunt.ustawStrefe('poziomy|rozgrzewka', kawalki);
    grunt.przebuduj(brudne);
    return () => { const b = grunt.ustawStrefe('poziomy|rozgrzewka', null); grunt.przebuduj(b); };
  }

  return { przebuduj, zWykopami, rozgrzewka, stats: () => ({ ...liczby }) };
}
