// DŹWIĘK DOKU OKRĘTU: zaciski, serwa ramion, spawanie, drony i przepływ paliwa. Nagrania są te same co w obsłudze hal K-7 (`public/sounds/ai`), więc oba
// miejsca brzmią jak jeden port. Pętle chodzą tylko wtedy, gdy coś naprawdę pracuje; głośność maleje z odległością kamery od okrętu.
export const PRZELACZNIK_DZWIEKU_DOKU = Object.freeze({ id: 'glosnoscDoku', nazwa: 'Głośność doku', krotko: 'dok', tryb: 'naZywo', domyslna: 1,
  opis: 'Uchwyty, ramiona, spawanie, drony i tankowanie w doku okrętu.', opcje: [{ wartosc: 0, etykieta: 'wyłączone' }, { wartosc: .55, etykieta: 'ciszej' }, { wartosc: 1, etykieta: 'pełna' }] });
const trzy = (n) => [1, 2, 3].map((i) => `${n}_${i}`), dwa = (n) => [1, 2].map((i) => `${n}_${i}`);
const STRZALY = Object.freeze({ zacisk: [trzy('zaciskiZalaczenie'), .9], pusc: [trzy('zaciskiZwolnienie'), .85], zlacze: [trzy('zlaczeZapiecie'), .7], syk: [dwa('syk'), .5], wylot: [trzy('dronWylot'), .32], siada: [trzy('dronDok'), .42] });
const PETLE = Object.freeze({ serwo: ['serwo_1', .30], paliwo: ['przeplyw_1', .38], spaw: ['dronSpaw_1', .40], drony: ['dronLata_1', .26] });

export function utworzDzwiekDoku(ctx, okno) {
  const R = ctx.przelaczniki; if (!ctx.kontekstAudio || !okno?.fetch) return null;
  let audio = null, wyj = null, glosnosc = 0, odl = 0, nr = 0, ostatni = 0; const bufory = new Map(), petle = {}, stat = { wczytane: 0, zagrane: 0 };
  async function wczytaj(n) { try { const r = await okno.fetch(`/sounds/ai/${n}.mp3`, { priority: 'low' }); if (!r.ok) throw new Error('HTTP ' + r.status); bufory.set(n, await audio.decodeAudioData(await r.arrayBuffer())); stat.wczytane++; } catch (e) { console.warn('[Dok] Brak nagrania', n, e); } }
  /** Nagrania wczytują się dopiero w pobliżu doku, nie przy starcie gry. */
  function przygotuj() {
    if (audio || !glosnosc) return !!audio;
    audio = ctx.kontekstAudio(); if (!audio) return false;
    wyj = audio.createGain(); wyj.gain.value = 0; wyj.connect(audio.destination);
    for (const [L] of Object.values(STRZALY)) for (const n of L) wczytaj(n); for (const [n] of Object.values(PETLE)) wczytaj(n);
    return true;
  }
  const ustaw = (v) => { glosnosc = v; }; ustaw(R.dodaj({ ...PRZELACZNIK_DZWIEKU_DOKU, przyZmianie: ustaw }));
  const gra = () => !!audio && audio.state === 'running' && glosnosc > 0 && !ctx.S.pauza && !okno.document.hidden;
  function strzal(rodzaj, moc = 1) {
    const [L, g] = STRZALY[rodzaj], b = bufory.get(L[nr++ % L.length]); if (!b || !gra()) return;
    const s = audio.createBufferSource(), k = audio.createGain(); s.buffer = b; s.playbackRate.value = .94 + .12 * ((nr * .618) % 1); k.gain.value = g * moc; s.connect(k).connect(wyj); s.start(); stat.zagrane++;
  }
  function petla(n, moc) {
    const [plik, g] = PETLE[n]; let P = petle[n];
    if (!P) { if (!(moc > 0) || !bufory.has(plik)) return; const s = audio.createBufferSource(), k = audio.createGain(); s.buffer = bufory.get(plik); s.loop = true; k.gain.value = 0; s.connect(k).connect(wyj); s.start(); P = petle[n] = { s, k, cisza: 0 }; }
    P.k.gain.setTargetAtTime(g * moc, audio.currentTime, .18);
    // pętla bez pracy przez trzy sekundy znika
    P.cisza = moc > 0 ? 0 : P.cisza + 1 / 60; if (P.cisza > 3) { P.s.stop(); P.s.disconnect(); P.k.disconnect(); delete petle[n]; }
  }
  return {
    stat, strzal, przygotuj,
    /** Osadzona płyta: przy szybkiej naprawie najwyżej pięć na sekundę. */
    plyta(rodzaj, czas) { if (czas - ostatni > .2 || czas < ostatni) { ostatni = czas; strzal(rodzaj, rodzaj === 'siada' ? 1 : .8); } },
    /** Co klatkę: `praca` { serwo, paliwo, spaw, drony } 0…1, `odleglosc` kamery od okrętu [m]. */
    klatka(praca, odleglosc) {
      if (!audio) return; odl = odleglosc; const g = gra() ? glosnosc / (1 + (odl / 2400) ** 2) : 0; wyj.gain.setTargetAtTime(g, audio.currentTime, .12);
      for (const n in PETLE) petla(n, g > 0 ? praca[n] ?? 0 : 0);
    }
  };
}
