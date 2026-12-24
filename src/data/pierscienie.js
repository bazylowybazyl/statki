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
//   luki           [[środek kąta °, szerokość °, siła]] — łuki, w których tau rośnie (1 + siła) razy, tylko między promieniami `lukiPas`
//                    [od, dokad] (Neptun, pierścień Adamsa); puste = pierścień pełny. Łuki krążą razem z planetą na mapie dysku.
//   pyl            true: pierścienie z samego pyłu, bez brył i zderzeń; podróż do planety kończy się przy chmurach, a nie nad dyskiem
//   przodem        0…1 — ile światła rozprasza się do przodu (pył: jasny pod słońce; lód: jasny ze Słońcem za plecami)
// ============================================================

import { OSIE_PLANET } from './osiePlanet.js';

/** Oś pierścieni to oś obrotu planety: jedno źródło w `osiePlanet.js`, `poraRoku` ma ten sam zwrot co `odSlonca`. */
const os = (id) => ({ nachylenie: OSIE_PLANET[id].nachylenie, poraRoku: OSIE_PLANET[id].odSlonca });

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
  },
  // Uran: półosie prawdziwe (Voyager 2, zakrycia gwiazd; French i in. 1991), epsilon 51 149 km = 2,001 promienia równikowego.
  // SZEROKOŚCI SĄ POWIĘKSZONE: naprawdę 2–10 km, a epsilon 20–96 km, czyli z orbity mniej niż ułamek piksela. Barwa też jest jaśniejsza
  // (naprawdę to materia czarna jak węgiel, albedo ok. 0,04). Kolejność szerokości i jasności zostaje prawdziwa.
  // Bryły leżą w wąskich pierścieniach (`pasma`). Ślad brył w strefach mówi napędowi, od jakiego promienia ma uważać (`odBryl`).
  uranus: {
    promienKm: 25559, od: 37600, dokad: 51700, ...os('uranus'), grubosc: 1500, ziarno: 1781, przodem: 0.1,
    strefy: [
      { nazwa: 'dzeta', od: 37850, dokad: 41350, tau: [0.0012, 0.0022], barwa: [0.17, 0.18, 0.19], zmiennosc: 0.5, bryly: 0 },
      { nazwa: 'pyl', od: 41350, dokad: 50700, tau: [0.0010, 0.0014], barwa: [0.20, 0.205, 0.21], zmiennosc: 0.4, bryly: 0.01 },
      { nazwa: 'epsilon', od: 50700, dokad: 51600, tau: [0.0008, 0.0008], barwa: [0.50, 0.515, 0.53], zmiennosc: 0.15, bryly: 0.01 }
    ],
    pasma: [
      // 6, 5, 4 | alfa, beta | eta z szerokim pyłem | gamma, delta z towarzyszem | lambda | epsilon
      [41837, 20, 0.42], [42234, 22, 0.55], [42570, 22, 0.45], [44718, 42, 0.62], [45661, 46, 0.55], [47175, 20, 0.5], [47205, 70, 0.05],
      [47627, 26, 1.1], [48300, 34, 0.85], [48255, 60, 0.05], [50023, 18, 0.12], [51149, 150, 2.2]
    ],
    przerwy: [], fale: [], luki: []
  },
  // Neptun: promienie prawdziwe (Voyager 2; Porco 1991, Showalter i in. 2013): Galle 41 900, Le Verrier 53 200, Lassell do 57 200, Arago,
  // Adams 62 932 km = 2,541 R. SZEROKOŚCI I JASNOŚĆ SĄ POWIĘKSZONE jak u Urana (Le Verrier ma naprawdę 110 km, Adams 15–50 km, a oba
  // przepuszczają 99% światła). Łuki Adamsa mają prawdziwe miejsca i długości: Fraternité, Égalité 2 i 1, Liberté, Courage.
  neptune: {
    promienKm: 24764, od: 40700, dokad: 63400, ...os('neptune'), grubosc: 1200, ziarno: 1989, przodem: 0.45, pyl: true,
    strefy: [
      { nazwa: 'Galle', od: 40900, dokad: 42900, tau: [0.004, 0.006], barwa: [0.30, 0.27, 0.25], zmiennosc: 0.35, bryly: 0 },
      { nazwa: 'pyl', od: 42900, dokad: 53000, tau: [0.0006, 0.0008], barwa: [0.28, 0.26, 0.25], zmiennosc: 0.4, bryly: 0 },
      { nazwa: 'Lassell', od: 53000, dokad: 57300, tau: [0.0035, 0.0025], barwa: [0.40, 0.36, 0.33], zmiennosc: 0.3, bryly: 0 },
      { nazwa: 'Adams', od: 57300, dokad: 63300, tau: [0.0005, 0.0006], barwa: [0.50, 0.45, 0.41], zmiennosc: 0.3, bryly: 0 }
    ],
    // Galle ma jaśniejszy środek, Arago to brzeg Lassella
    pasma: [[41900, 900, 0.014], [53200, 130, 0.42], [57200, 70, 0.05], [62932, 110, 0.34]],
    przerwy: [], fale: [],
    lukiPas: [62700, 63160], luki: [[252, 9.6, 3.2], [241.5, 3, 2.6], [237, 1.6, 2.4], [226, 4.1, 2.2], [218, 1.4, 1.5]]
  }
});

/** Pierścienie do zderzeń, brył i tras; planeta bez wiersza nie ma pierścieni. */
export const maPierscienie = (id) => Object.prototype.hasOwnProperty.call(PIERSCIENIE, id);
