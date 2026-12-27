// Wspólny kontekst napędu i uzbrojenia. Ten sam dźwięk utraty pola i rozpadu
// może wystąpić w obu zestawach. Dekodujemy go raz na kontekst.
const banki = new WeakMap();

async function pobierz(audio, okno, url) {
  const r = await okno.fetch(url, { priority: 'low' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return audio.decodeAudioData(await r.arrayBuffer());
}

export function torWalki(ctx, okno, wpis, folder, pliki, mikser) {
  let audio, miks, glosnosc, gra = false, wstrzymany = false;
  const bufory = Object.create(null);

  async function wczytaj(plik) {
    const url = '/sounds/' + (plik.includes('/') ? plik : folder + '/' + plik) + (plik.endsWith('.mp3') ? '' : '.flac');
    let bank = banki.get(audio);
    if (!bank) banki.set(audio, bank = new Map());
    try {
      if (!bank.has(url)) bank.set(url, pobierz(audio, okno, url));
      bufory[plik] = await bank.get(url);
      miks.stat.wczytano++;
    } catch (e) {
      bank.delete(url);
      console.warn('[Walka] Brak nagrania', url, e);
    }
  }
  function stop(pauza = false) {
    if (!gra && !(wstrzymany && !pauza)) return;
    miks.stop(pauza);
    wstrzymany = pauza;
    gra = false;
  }
  function ustaw(v) {
    glosnosc = v;
    if (v && !miks) {
      audio = ctx.kontekstAudio();
      if (!audio) return;
      miks = mikser(audio, bufory);
      for (const id of pliki) wczytaj(id);
    }
    miks?.glosnosc(v);
    if (!v) stop();
  }
  if (!wpis) ustaw(1);
  else ustaw(ctx.przelaczniki.dodaj({
    ...wpis,
    opcje: [{ wartosc: 0, etykieta: 'wyłączone' }, { wartosc: .55, etykieta: 'ciszej' }, { wartosc: 1, etykieta: 'pełna' }],
    domyslna: 1, tryb: 'naZywo', przyZmianie: ustaw
  }));
  okno.document.addEventListener('visibilitychange', () => { if (okno.document.hidden) stop(); });

  function aktywny() {
    const n = ctx.fiz.napedStan;
    if (!glosnosc || !miks || audio.state !== 'running' || okno.document.hidden || n?.tryb === 'warp' || (n?.duch && !n.hiper?.reczny3D)) {
      stop();
      return false;
    }
    if (ctx.S.pauza) { stop(true); return false; }
    wstrzymany = false;
    gra = true;
    return true;
  }
  return { aktywny, stop, get miks() { return miks; } };
}
