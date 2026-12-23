// Atmosfera Urana — JEDNO źródło danych dla generatora mapy (scripts/planety/uran.py czyta blok JSON między znacznikami)
// i żywej atmosfery w grze (src/3d/uranAtmosfera.js). Zmiana położeń = ponowne wypieczenie mapy
// (`scripts/planety/uran.py --szer 8192 --do-gry`).
//
// Układ jak u Saturna: u w STOPNIACH od lewej krawędzi tekstury (rośnie zgodnie z obrotem planety), szerokość PLANETOCENTRYCZNA,
// v = 1 to biegun północny (IAU), dziś zwrócony ku Słońcu, z jasną czapą.
//
// wind — wiatr strefowy [m/s względem wnętrza, + zgodnie z obrotem] co windStepDeg od −90° do 90°: Sromovsky i in. 2015
//   (Icarus 258, 192; arXiv:1512.05009, tabela 7, znak jak w pracy: „westward”, czyli zgodnie z obrotem Urana), przeliczone na
//   szerokość planetocentryczną. Na równiku −40 m/s, szczyt 260 m/s przy 56° N; od 62° do 83° N czapa obraca się jak ciało sztywne.
// cap — jasna czapa płn. (jasnieje od `edge`, ciemniejszy kołnierz przy `collar`), poles — czapy ruchu: cap — granica, core —
//   jądro obracane sztywnie [° od bieguna]. Płn.: silnik trzyma
//   sztywność do 0,6 jądra, więc 46° obejmuje całą czapę (27°); mniejsze jądro ścinało chmury przy jej brzegu.
// waves — fala girlandowa 4,5° S i ciemna wstęga 6° S (Sromovsky 2015).
// clouds — jasne chmury metanu w miejscach z map Hubble OPAL (rok w nazwie): a, b — półosie [° długości, ° szerokości], sila 0…1.
// vortices — wiry obracane w grze (jak SATURN_ATMOSPHERE.vortices): ciemna plama z 2006 r. i plama A z 2012 r. (27° i 24° N) oraz
//   „Berg”, wieloletnia burza półkuli południowej (35° S).
export const URAN_ATMOSFERA = Object.freeze(/*URAN_ATM*/{
  "radiusEqKm": 25559,
  "radiusPolarKm": 24973,
  "windStepDeg": 1,
  "wind": [0,18,36,54,72,86.5,99,110,119.6,127.8,134.6,140.2,145.5,150.5,154.6,157.8,159.8,160.3,160.9,164,166.5,168.5,170,171.3,178.2,185,191.8,198.5,205.2,211.8,218.3,224.7,231.1,237.4,239.3,239.9,240.2,240.1,239.7,239.1,234.3,227.4,220.2,212.5,204.5,195.6,186.1,176.5,167.2,158.2,149.5,141.1,133.1,125.5,118.2,111.1,104.1,97.4,90.7,84,77.4,70.8,64.1,57.5,50.9,44.3,37.8,31.4,25.1,19,13.2,7.5,2.2,-2.9,-7.6,-12.1,-16.2,-19.9,-23.3,-26.3,-29,-31.4,-33.4,-35.2,-36.6,-37.7,-38.7,-39.3,-39.8,-40.1,-40.2,-40.2,-40,-39.6,-39,-38.3,-37.4,-36.2,-34.9,-33.4,-31.7,-29.8,-27.7,-25.5,-23,-20.4,-17.6,-14.7,-11.5,-8,-4.2,-0.1,4.4,9.3,14.6,20.4,26.7,33.3,40.4,47.9,55.7,63.7,72,80.4,89.1,97.8,106.7,115.8,125,134.4,144,153.8,163.8,173.9,184.1,194.2,204.1,213.8,222.9,231.4,239.1,245.7,251.2,255.4,258.2,259.6,259.6,258.2,255.4,251.5,246.4,240.4,233.7,226.3,218.6,210.5,202.7,194.6,186.5,178.4,170.2,162,153.7,145.4,137.1,128.7,120.2,111.8,103.3,94.8,86.3,77.7,69.1,60.5,51.9,43.3,34.6,26,17.3,8.7,0],
  "cap": { "edge": 44.0, "collar": 38.0 },
  "poles": {
    "north": { "cap": 63.0, "core": 46.0 },
    "south": { "cap": 70.0, "core": 5.0 }
  },
  "waves": { "scallopLat": -4.5, "ribbonLat": -6.8, "count": 11, "amp": 0.9 },
  "clouds": [
    { "id": "OPAL 2022 A", "u": 218.5, "lat": 40.8, "a": 5.2, "b": 1.1, "sila": 0.85 },
    { "id": "OPAL 2022 B", "u": 185.5, "lat": 33.8, "a": 3.6, "b": 0.8, "sila": 0.5 },
    { "id": "OPAL 2021 A", "u": 334.5, "lat": 32.8, "a": 7.0, "b": 1.4, "sila": 1.0 },
    { "id": "OPAL 2021 B", "u": 309.0, "lat": 36.2, "a": 3.0, "b": 0.7, "sila": 0.45 },
    { "id": "OPAL 2023 A", "u": 43.0, "lat": 38.8, "a": 4.6, "b": 0.9, "sila": 0.75 },
    { "id": "OPAL 2023 B", "u": 64.5, "lat": 39.3, "a": 5.6, "b": 0.9, "sila": 0.6 },
    { "id": "OPAL 2023 C", "u": 114.0, "lat": 52.2, "a": 3.0, "b": 0.8, "sila": 0.45 },
    { "id": "OPAL 2023 D", "u": 135.0, "lat": 45.7, "a": 3.4, "b": 0.7, "sila": 0.4 },
    { "id": "OPAL 2024 A", "u": 280.5, "lat": 36.7, "a": 4.0, "b": 0.8, "sila": 0.5 },
    { "id": "OPAL 2024 B", "u": 10.5, "lat": 26.8, "a": 3.2, "b": 0.7, "sila": 0.4 }
  ],
  "vortices": [
    { "id": "ciemna plama 2006", "u": 156.0, "lat": 27.0, "a": 4.6, "b": 2.1, "sense": -1, "periodDays": 4.0, "core": 0.5, "drift": null, "rigid": true },
    { "id": "ciemna plama A", "u": 250.0, "lat": 24.3, "a": 3.0, "b": 1.5, "sense": -1, "periodDays": 3.5, "core": 0.5, "drift": null, "rigid": true },
    { "id": "Berg", "u": 92.0, "lat": -34.6, "a": 5.4, "b": 2.4, "sense": 1, "periodDays": 4.5, "core": 0.45, "drift": null, "rigid": true }
  ]
}/*URAN_ATM-KONIEC*/);
