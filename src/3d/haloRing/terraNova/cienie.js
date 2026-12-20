// Horyzonty zabudowy z rzutu rzeczywistych dachów. Jedna próbka co ok.
// 6,5 m, R8, osiem warstw pierścienia. Nie zależy od kamery ani pozy Słońca.
const PASY = 8, SZER = 5120, WYS = 1280, BOK = 32;
export function dachyTN(modele, poczatek, liczba, katalog) {
  // Eksporter zapisuje pary trójkątów na ścianę, dodatnia oś Z to dach.
  const dachy = new Uint8Array(BOK * BOK * katalog.length);
  for (let i = 0; i < katalog.length; i++) {
    const m = katalog[i], start = (poczatek + i * liczba) * 4;
    for (let j = start; j < start + liczba * 4; j += 24) {
      if (modele[j + 3] <= 8388608) continue;
      const x0 = Math.round((modele[j] / m.dl + 0.5) * BOK);
      const y0 = Math.round((modele[j + 1] / m.gl + 0.5) * BOK);
      const x1 = Math.round((modele[j + 8] / m.dl + 0.5) * BOK);
      const y1 = Math.round((modele[j + 9] / m.gl + 0.5) * BOK);
      const z = Math.min(255, Math.round(modele[j + 2] * 1.5));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const k = (i * BOK + y) * BOK + x;
        dachy[k] = Math.max(dachy[k], z);
      }
    }
  }
  return dachy;
}

export function poleCieni(L, W, dachy) {
  const w = SZER * PASY, h = WYS;
  const dane = new Uint8Array(w * h);
  function dodaj(s, t, kat, dl, gl, wys, model = -1) {
    const c = Math.cos(kat), sn = Math.sin(kat), x = s * w / L - 0.5, y = t * h / W - 0.5;
    const a = (dl * Math.abs(c) + gl * Math.abs(sn)) * w / (2 * L);
    const b = (dl * Math.abs(sn) + gl * Math.abs(c)) * h / (2 * W);
    const poziom = Math.min(255, Math.round(wys * 1.5));
    for (let j = Math.max(0, Math.ceil(y - b)); j <= Math.min(h - 1, y + b); j++) {
      const dy = (j - y) * W / h;
      for (let i = Math.ceil(x - a); i <= x + a; i++) {
        const dx = (i - x) * L / w;
        const u = (dx * c + dy * sn) / dl + 0.5;
        const v = (dy * c - dx * sn) / gl + 0.5;
        if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
        const sx = (i % w + w) % w;
        const k = (Math.floor(sx / SZER) * WYS + j) * SZER + sx % SZER;
        const z = model < 0 ? poziom : dachy[(model * BOK + Math.floor(v * BOK)) * BOK + Math.floor(u * BOK)];
        if (z > dane[k]) dane[k] = z;
      }
    }
  }
  return { dodaj, wynik: { dane, szer: SZER, wys: WYS, pasy: PASY } };
}
