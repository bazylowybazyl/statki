// Barwy powietrza, światła i gruntu Marsa. Znaczenie pól: `dema/planeta-seamless/profil.js`.
// W powietrzu wisi drobny rdzawy pył: horyzont jest kremowy jak brzeg tarczy z orbity, zenit przygaszony i chłodny,
// a cienie wypełnia ciepłe światło. O zachodzie poświata przy Słońcu jest niebieskawa, jak na zdjęciach z łazików.
export const PROFIL_MARSA = {
  pustynia: 1,
  // Maska przy kaniony[2] = 0,45 dochodzi do 0,212. Odsłonięte
  // ławice na grzbietach wyrastają zatem do ok. 340 m nad piarg.
  stoliwa: 3.8,
  // Siła małych kraterów (0…1) i ułamek drobnej rzeźby zdejmowany z równin, żeby kratery były na nich czytelne.
  kratery: 1,
  rowniny: 0.42,
  brzegi: 1,
  // Rzadkie powietrze: ściany kanionów widać z kilkudziesięciu kilometrów.
  przejrzystosc: 1.9,
  wyzyny: [1300, 2700],
  // Skarpy wzdłuż izolinii szumu pasują do ścian kanionów. Na równinach wyglądały jak robaki.
  kaniony: [0.5, 0.95, 0.45],
  // Barwy liniowe z palety mapy orbitalnej (`scripts/planety/mars.py`), przy gruncie spokojniejsze niż z orbity.
  lad: {
    skala: [0.46, 0.11, 0.05],
    mech: [0.16, 0.13, 0.05],
    // Krzywa tonów przesuwa jasne pomarańcze w żółć, dlatego grunt jest czerwieńszy niż na ekranie.
    nasycenie: 0.80,
    pyl: [1.28, 0.87, 0.78],
    osad: [0.80, 0.46, 0.70],
    laka: [[0.205, 0.108, 0.052], [0.128, 0.122, 0.042]],
    korona: [[0.056, 0.078, 0.027], [0.030, 0.050, 0.021]],
    step: [0.33, 0.138, 0.070],
    przyWodzie: [0.078, 0.112, 0.036],
    kamien: [[0.070, 0.047, 0.040], [0.290, 0.150, 0.095]],
    gleba: [[0.205, 0.092, 0.048], [0.082, 0.042, 0.026]],
    plaza: [0.270, 0.142, 0.082],
    pasPlazy: 7
  },
  woda: {
    plytka: [0.028, 0.112, 0.118],
    glebia: [0.005, 0.030, 0.058],
    dno: [0.84, 0.58, 0.48],
    odbicie: [0.60, 0.82, 1.12],
    fala: 0.55,
    rzeka: [[0.034, 0.118, 0.104], [0.016, 0.050, 0.058]],
    glob: [[0.030, 0.150, 0.200], [0.0103, 0.0722, 0.1878], [0.004, 0.0275, 0.0780]]
  },
  grunt: [0.80, 0.66, 0.74],
  kurz: [0.62, 0.44, 0.29],
  zamglenie: [0.047, 0.036, 0.026],
  dal: [0.033, 0.031, 0.030],
  mgla: [0.80, 0.80, 0.80],
  niebo: {
    horyzont: [0.93, 0.68, 0.45],
    zenit: [0.31, 0.258, 0.228],
    zachod: [0.60, 0.40, 0.27],
    blask: [0.58, 0.72, 0.92],
    rozproszone: [0.13, 0.105, 0.075],
    aureola: [1, 0.92, 0.80],
    noc: [[0.021, 0.020, 0.024], [0.002, 0.003, 0.006]]
  },
  brzask: [[0.085, 0.066, 0.048], [0.66, 0.50, 0.35]],
  limb: { cienki: [0.36, 0.25, 0.17], gesty: [0.80, 0.63, 0.45], zachod: [0.52, 0.46, 0.47] },
  promien: [[1.14, 0.99, 0.82], [1.28, 0.90, 0.67]],
  wypelnienie: [0.198, 0.172, 0.150],
  wypelnienieDali: [0.84, 0.80, 0.76],
  wypelnienieLodu: [0.176, 0.176, 0.182],
  chmury: {
    spod: [0.072, 0.063, 0.056], wierzch: [0.285, 0.246, 0.205],
    powietrze: [0.55, 0.405, 0.270], zmierzch: [0.40, 0.29, 0.23],
    zOrbity: [0.19, 0.165, 0.138], pierzaste: [1.36, 1.31, 1.22],
    smugi: [0.052, 0.045, 0.037], podSmugami: [1.06, 0.99, 0.90]
  },
  okrety: {
    powietrze: [0.70, 0.515, 0.340], zGory: [0.98, 0.90, 0.79], zDolu: [0.50, 0.34, 0.24],
    odPlanetyZGory: [0.20, 0.165, 0.13], odPlanetyZDolu: [0.42, 0.32, 0.24]
  },
  rosliny: { otoczenie: [0.262, 0.240, 0.205], mgla: [0.70, 0.515, 0.340], barwa: [1.28, 0.90, 0.92], rzadko: 0.11 },
  // Kamienie leżą po szczyty wulkanów i widać je od stojącego Atlasa (kamera 160–190 m nad gruntem).
  kamienie: {
    otoczenie: [0.214, 0.184, 0.158],
    mgla: [0.70, 0.515, 0.340],
    odGruntu: [0.150, 0.064, 0.036],
    bazalt: [[0.074, 0.052, 0.045], [0.250, 0.142, 0.098]],
    piaskowiec: [[0.115, 0.046, 0.029], [0.360, 0.152, 0.086]],
    glaz: [[0.096, 0.052, 0.040], [0.330, 0.152, 0.092]],
    pyl: [0.400, 0.156, 0.084],
    zakurzenie: 0.55,
    zasieg: 300,
    skala: [0.20, 2.1],
    pulap: 30000,
    rownina: { glazy: 0.6, pustka: 0.2 }
  }
};

// Drugie niebo do wyboru w F2: gęstsze powietrze po terraformacji. Grunt, zieleń i widok z orbity zostają te same.
const mglaBlekitu = [0.66, 0.60, 0.52];
export const PROFIL_MARSA_BLEKIT = {
  ...PROFIL_MARSA,
  kurz: [0.62, 0.50, 0.38],
  niebo: { ...PROFIL_MARSA.niebo, horyzont: [0.82, 0.75, 0.66], zenit: [0.115, 0.205, 0.365], rozproszone: [0.085, 0.105, 0.125] },
  wypelnienie: [0.166, 0.178, 0.204],
  woda: { ...PROFIL_MARSA.woda, odbicie: [0.86, 0.95, 1.04] },
  chmury: { ...PROFIL_MARSA.chmury, spod: [0.063, 0.068, 0.078], powietrze: [0.50, 0.475, 0.44] },
  okrety: { ...PROFIL_MARSA.okrety, powietrze: mglaBlekitu },
  rosliny: { ...PROFIL_MARSA.rosliny, otoczenie: [0.232, 0.250, 0.272], mgla: mglaBlekitu },
  kamienie: { ...PROFIL_MARSA.kamienie, otoczenie: [0.184, 0.192, 0.212], mgla: mglaBlekitu }
};
