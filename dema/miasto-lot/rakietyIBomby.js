// Lot Bellatorem nad miastem — RAKIETY I BOMBY: moduł klejący (sesja bomb 2026-12-06). Tworzy pod kurtyną prymitywy
// obrazu (`efektyDymu.js`), obraz wybuchów (`bombyObraz.js`: kule, ślad, światło, post), przewroty bez solvera
// (`przewrotyDalekie.js`), rakiety (`rakiety.js`) i bomby (`bomby.js`) i dopisuje trzy grupy do broni w ręku
// (`bronWReku.js`): 3 — rakiety (LPM trzymany: salwy z gotowych wyrzutni), 4 — bomba atomowa, 5 — bomba plazmowa
// (LPM — zrzut w punkt pod kursorem). Strona woła tylko utworzenie (w bloku zniszczeń, przed kompilacją — światło
// wybuchu musi być w scenie przed pierwszą kompilacją) i węzły postu (`post.uvPostu`, `post.blyskPostu`).
import * as THREE from 'three/webgpu';
import { utworzEfektyDymu } from './efektyDymu.js';
import { utworzObrazBomb } from './bombyObraz.js';
import { utworzPrzewrotyDalekie } from './przewrotyDalekie.js';
import { utworzRakiety } from './rakiety.js';
import { utworzBomby, PRZELADOWANIE_BOMBY } from './bomby.js';
import { BOMBY } from './bombyFala.js';

/**
 * o: { scena, renderer, miasto, zn (zniszczenia albo null), wyb (`wybuchyTrafien.js` albo null), U (uniformy materiałów
 * miasta), okret (`zbudujBellatora`), kratery (`krateryGruntu.js` albo null), bron (`bronWReku.js`), slonce () →
 * kierunek ku słońcu (świat) }. Wynik: { efekty, obraz, dalekie, rakiety, bomby, post, zrzuc(rodzaj, cel), odbuduj(),
 * stats() }.
 */
export function utworzRakietyIBomby({ scena, renderer, miasto, zn = null, wyb = null, U, okret, kratery = null, bron = null, slonce = null }) {
  const efekty = utworzEfektyDymu({ scena, U, slonce });
  // `?swiatloBomb=0` — pomiar: bez światła wybuchu w scenie (stały koszt światła punktowego w materiałach miasta)
  const swiatloWScenie = typeof location === 'undefined' || new URLSearchParams(location.search).get('swiatloBomb') !== '0';
  const obraz = utworzObrazBomb({ scena, efekty, U, slonce, swiatloWScenie });
  const pliki = zn ? [...new Set(zn.katalog.map((b) => b.plik))].sort() : [];
  const dalekie = zn && miasto ? utworzPrzewrotyDalekie({ scena, miasto, zn, pliki }) : null;
  const rakiety = utworzRakiety({ okret, zn, efekty, wybuchy: wyb, kratery });
  const bomby = utworzBomby({ zn, efekty, obraz, dalekie, kratery });

  let lotStan = null;
  const _cel = [0, 0, 0];
  /** Zrzut bomby w punkt (THREE.Vector3 albo [x, y, z]) z okrętu w stanie lotu `lotStan`. */
  function zrzuc(rodzaj, cel, stan = lotStan) {
    if (!cel || !stan) return null;
    if (Array.isArray(cel)) { _cel[0] = cel[0]; _cel[1] = cel[1]; _cel[2] = cel[2] ?? 0; } else { _cel[0] = cel.x; _cel[1] = cel.y; _cel[2] = cel.z; }
    return bomby.zrzuc(rodzaj, _cel, stan);
  }

  if (bron) {
    bron.dodaj({
      id: 'rakiety', cyfra: 3, nazwa: 'Rakiety',
      opis: `salwy wyrzutni: ${rakiety.wyrzutnie.map((w) => `${w.par.rodzaj === 'grad' ? 'Grad' : 'Cruise'} ×${w.par.salwa}`).join(', ')} — LPM trzymany`,
      klatka(k) { if (k.ogien && k.cel) rakiety.ogien(k.cel, k.budynek); },
      stan() { const g = rakiety.gotowe(); return { gotowa: g > 0, tekst: `${g}/${rakiety.wyrzutnie.length}` }; },
    });
    for (const [id, cyfra] of [['atom', 4], ['plazma', 5]]) {
      bron.dodaj({
        id, cyfra, nazwa: id === 'atom' ? 'Bomba A' : 'Bomba P',
        opis: `${BOMBY[id].nazwa}: zrzut spod kadłuba w punkt pod kursorem (LPM), przeładowanie ${PRZELADOWANIE_BOMBY} s`,
        klatka(k) { if (k.klik && k.cel) zrzuc(id, k.cel, k.stan); },
        stan() { const s = bomby.gotowaZa(id); return { gotowa: s <= 0, tekst: s > 0 ? `${s.toFixed(1)} s` : '' }; },
      });
    }
    // symulacja i obraz co klatkę (po spustach wszystkich grup): rakiety, bomby, przewroty bez solvera, efekty
    bron.kazdaKlatka((k) => {
      lotStan = k.stan;
      rakiety.klatka(k.dt, k.stan);
      bomby.klatka(k.dt, k.kamera, renderer);
      if (dalekie) dalekie.klatka(k.dt);
      efekty.klatka(k.dt, k.kamera);
    });
    bron.dodajRozgrzewke(() => {
      const a = efekty.rozgrzewka(), b = obraz.rozgrzewka(), c = dalekie ? dalekie.rozgrzewka() : null;
      return () => { a(); b(); if (c) c(); };
    });
    bron.naOdbudowe(() => { odbuduj(); });
  }

  function odbuduj() {
    bomby.odbuduj();
    rakiety.wyczysc();
    efekty.wyczysc();
  }

  return {
    efekty, obraz, dalekie, rakiety, bomby, post: obraz.post, zrzuc, odbuduj,
    /** Klatka bez rejestru broni (narzędzia): dt [s], kamera, stan lotu. */
    klatka(dt, kamera, stan) {
      lotStan = stan;
      rakiety.klatka(dt, stan);
      bomby.klatka(dt, kamera, renderer);
      if (dalekie) dalekie.klatka(dt);
      efekty.klatka(dt, kamera);
    },
    stats: () => ({ rakiety: rakiety.stats(), bomby: bomby.stats(), dalekie: dalekie ? dalekie.stats() : null, efekty: efekty.stats(), swiatlo: +obraz.swiatlo.intensity.toExponential(2) }),
  };
}

/** Kierunek ku słońcu z API sceny dema (`scenaApi.kierunek` — { x, y, z }). */
export const kierunekSlonca = (scenaApi) => { const v = new THREE.Vector3(); return () => v.set(scenaApi.kierunek.x, scenaApi.kierunek.y, scenaApi.kierunek.z); };
