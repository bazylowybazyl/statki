// Kadry i ujęcia filmu dla `scripts/agenci-miasta-zrzuty.mjs`.
// Kadr: miasto, pora doby 0…1, kadr [x, y, pikseli na metr] (bez niego całe miasto), korki, czysto (bez paneli), czekaj [s], po — kod strony
// (`h` = __agenci, `S` = jej stan). Ujęcie: to samo i długość `s`, tempo czasu gry (liczba albo funkcja sekund filmu), `start` i `klatka` — kod
// strony (`u` 0…1 w ujęciu, `i` numer klatki, `st` — pamięć ujęcia, `kamera(od, do, t)` — płynny przejazd kamery).

/** Wybiera agenta najbliżej punktu: `gdzie` 0 ulica, 1 droga osiedla, 2 chodnik, 3 powietrze; `cel` — numer celu albo −1. */
const wybierz = (x, y, gdzie = 0, cel = 0) => `const K = S.klatki.at(-1); let naj = 1e9, nr = 0; for (let i = 0; i < K.n; i++) { if (!K.klasa[i] || K.ukryty[i] || K.gdzie[i] !== ${gdzie} || (${cel} >= 0 && K.cel[i] !== ${cel})) continue; const d = Math.hypot(K.teraz[i * 8] - ${x}, K.teraz[i * 8 + 1] - ${y}); if (d < naj) { naj = d; nr = K.numer[i]; } } if (nr) h.wybierz({ rodzaj: 'agent', nr }); return nr;`;

export const KADRY = {
  '5-tys-rano': { miasto: 'srednie', pora: 0.33 },
  '20-tys-rano': { miasto: 'duze', pora: 0.33 },
  'wyjazd-z-osiedla': { miasto: 'srednie', pora: 0.33, kadr: [706, 380, 6], po: wybierz(640, 330, 1) },
  skrzyzowanie: { miasto: 'srednie', pora: 0.33, kadr: [988, 0, 6], po: wybierz(988, 0) },
  'most-zamkniety': { miasto: 'mosty', pora: 0.27, korki: 1, predkosc: 10, czekaj: 2, po: 'h.droga(0, 390);', potem: 26 },
  // plac huty: Przemysłowy z kadzią po lewej, Ładowacz z paletami po prawej
  mechy: { miasto: 'srednie', pora: 0.4, kadr: [-68, 405, 11], czekaj: 4, po: wybierz(-105, 401, 1, -1) },
  noc: { miasto: 'srednie', pora: 0.95, kadr: [-520, 60, 2.2], po: wybierz(-520, 60, 0, 6) },
  loty: { miasto: 'duze', pora: 0.7, po: wybierz(700, 0, 3, -1) }
};

/** To samo w ujęciu filmu: wybór w klatce `nr`, potem kamera idzie za wybranym. Po miejscu, nie po numerze, bo numery zmieniają się z każdą zmianą ruchu. */
const sledz = (nr, x, y, gdzie, cel) => `if (i === ${nr}) { (() => { ${wybierz(x, y, gdzie, cel)} })(); } if (i > ${nr} && S.wybor?.x !== undefined) S.sledz = true;`;

export const FILM = {
  w: 1280, h: 720, naS: 30,
  ujecia: [
    { nazwa: 'karetka', miasto: 'duze', pora: 0.35, czysto: 1, s: 15, tempo: 3.4, start: "S.tytul = 'Karetka w porannym korku, 20 tys. mieszkańców'; h.kadr(2287, -26, 4.2);", klatka: sledz(6, 2287, -26, 0, 4) },
    // patrycjusze lecą z rezydencji do rezydencji nad ulicami
    { nazwa: 'lot', miasto: 'duze', pora: 0.68, czysto: 1, s: 9, tempo: 6.5, start: "S.tytul = 'Patrycjusze latają nad ulicami'; h.kadr(1567, -132, 2.4);", klatka: sledz(6, 1567, -132, 3, 7) },
    { nazwa: 'dostawa', miasto: 'srednie', pora: 0.03, czysto: 1, s: 10, tempo: 7, start: "S.tytul = 'Noc: ciężarówka wiezie towar do sklepu'; h.kadr(319, -14, 3.4);", klatka: sledz(6, 319, -14, 0, 6) }
  ]
};
