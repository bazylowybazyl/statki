// ============================================================
// PIERŚCIENIE PLANET — jeden wiersz na planetę (dane czyste; format opisuje reguła `pierscienie`).
//
// Promienie w KILOMETRACH prawdziwej planety. Gra dzieli je przez `promienKm` i mnoży przez promień planety w grze, więc
// pomniejszony olbrzym ma pierścienie w prawdziwych proporcjach. Z tego jednego wiersza powstaje profil (`profil.js`),
// a z profilu dysk, bryły, cień i zderzenia: przerwa widoczna z daleka jest pusta także z bliska.
//
//   od, dokad      zakres profilu [km]; poza nim nie ma nic
//   nachylenie     kąt między płaszczyzną pierścieni a płaszczyzną gry [°] (nachylenie osi planety do orbity)
//   poraRoku       odchylenie osi od kierunku na Słońce [°]: 0 = pełnia lata na półkuli północnej, 90 = równonoc
//   grubosc        grubość warstwy brył w grze [m] (naprawdę ok. 10 m; propozycja, do zatwierdzenia przez użytkownika)
//   strefy         [{ nazwa, od, dokad, tau: [na początku, na końcu], barwa, zmiennosc, bryly }]
//                    tau — grubość optyczna prostopadle do dysku; barwa — albedo liniowe; zmiennosc 0…1 — siła drobnych
//                    pasm; bryly 0…1 — jaka część materii leży w bryłach (reszta to pył bez zderzeń)
//   pasma          [[środek, szerokość, tau]] — wąskie pierścionki i półki dokładane do strefy
//   przerwy        [[środek, szerokość]] — puste szczeliny
//   fale           [[promień rezonansu, zasięg na zewnątrz, pierwsza długość fali, siła]] — fale gęstości od księżyców
//   luki           [[środek kąta °, szerokość °, siła]] — tylko pasma z łukami (Neptun); puste = pierścień pełny
//   przodem        0…1 — ile światła rozprasza się do przodu (pył: jasny pod słońce; lód: jasny ze Słońcem za plecami)
// ============================================================

export const PIERSCIENIE = Object.freeze({
  // Saturn: granice stref, przerwy i rezonanse z obserwacji Voyagera i Cassini (nazwy IAU, Colwell i in. 2009).
  saturn: {
    promienKm: 60268, od: 70000, dokad: 140700, nachylenie: 26.73, poraRoku: 32, grubosc: 3000, ziarno: 1610, przodem: 0.18,
    strefy: [
      { nazwa: 'D', od: 70000, dokad: 74658, tau: [0.0008, 0.004], barwa: [0.34, 0.30, 0.26], zmiennosc: 0.7, bryly: 0 },
      { nazwa: 'C', od: 74658, dokad: 91975, tau: [0.055, 0.14], barwa: [0.30, 0.255, 0.21], zmiennosc: 0.38, bryly: 0.9 },
      { nazwa: 'B1', od: 91975, dokad: 99000, tau: [1.05, 0.95], barwa: [0.60, 0.485, 0.36], zmiennosc: 0.62, bryly: 1 },
      { nazwa: 'B2', od: 99000, dokad: 104500, tau: [1.5, 2.3], barwa: [0.66, 0.54, 0.405], zmiennosc: 0.85, bryly: 1 },
      { nazwa: 'B3', od: 104500, dokad: 110000, tau: [3.4, 3.6], barwa: [0.70, 0.575, 0.435], zmiennosc: 0.45, bryly: 1 },
      { nazwa: 'B4', od: 110000, dokad: 117507, tau: [2.4, 1.9], barwa: [0.68, 0.565, 0.43], zmiennosc: 0.8, bryly: 1 },
      { nazwa: 'Cassini', od: 117507, dokad: 122340, tau: [0.06, 0.13], barwa: [0.36, 0.325, 0.28], zmiennosc: 0.45, bryly: 0.8 },
      { nazwa: 'A1', od: 122340, dokad: 126500, tau: [0.95, 0.66], barwa: [0.575, 0.495, 0.395], zmiennosc: 0.34, bryly: 1 },
      { nazwa: 'A2', od: 126500, dokad: 133589, tau: [0.52, 0.5], barwa: [0.56, 0.485, 0.39], zmiennosc: 0.2, bryly: 1 },
      { nazwa: 'A3', od: 133589, dokad: 136780, tau: [0.55, 0.6], barwa: [0.55, 0.48, 0.39], zmiennosc: 0.2, bryly: 1 },
      { nazwa: 'Roche', od: 136780, dokad: 139800, tau: [0.0012, 0.0006], barwa: [0.4, 0.38, 0.35], zmiennosc: 0.5, bryly: 0 }
    ],
    pasma: [
      // półki pierścienia C i wąskie pierścionki w jego szczelinach
      [76265, 180, 0.32], [77165, 120, 0.3], [77883, 60, 1.2], [79240, 170, 0.34], [79900, 90, 0.3], [82050, 160, 0.35], [83700, 60, 0.28],
      [84850, 260, 0.38], [86480, 330, 0.4], [87497, 58, 1.6], [88460, 270, 0.42], [88715, 24, 1.1], [89850, 260, 0.44],
      [90170, 62, 1.0], [90550, 220, 0.4],
      // pierścionki przerwy Cassiniego
      [117825, 17, 0.7], [118450, 150, 0.16], [120050, 40, 0.5], [120900, 700, 0.08],
      // pierścionek w przerwie Enckego, pierścień F
      [133580, 22, 0.09], [140180, 90, 0.16], [140180, 420, 0.02]
    ],
    przerwy: [
      [75100, 60], [77870, 160], [87491, 270], [88709, 34], [90200, 26],
      [117680, 330], [118234, 102], [118614, 33], [118950, 38], [119405, 12], [119967, 238], [120241, 14], [120312, 16], [121600, 40],
      [133589, 325], [136505, 38]
    ],
    fale: [
      [96248, 700, 60, 0.3], [116000, 500, 45, 0.18], [125270, 330, 42, 0.45], [128946, 260, 30, 0.35], [130430, 280, 30, 0.4], [131900, 420, 42, 0.5],
      [132298, 300, 26, 0.4], [134262, 380, 34, 0.55], [135640, 240, 22, 0.4]
    ],
    luki: []
  }
});

/** Pierścienie do zderzeń, brył i tras; planeta bez wiersza nie ma pierścieni. */
export const maPierscienie = (id) => Object.prototype.hasOwnProperty.call(PIERSCIENIE, id);
