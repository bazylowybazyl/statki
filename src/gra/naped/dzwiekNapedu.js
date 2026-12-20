import { odtwarzaczSkoku, WYBOR_SKOKU, FAZY_SKOKU } from './dzwiekSkoku.js';
import { odtwarzaczSilnikow, PLIKI_SILNIKOW } from '../../audio/silnikiAtlasa.js';
import { wnetrznosciModelu } from '../../okrety-szkielet/wnetrznosci/dane.js';

/** Jeden kontekst strony. Pobieranie i dekodowanie nie blokują startu gry. */
export function utworzDzwiekNapedu(ctx, okno) {
  if (!okno?.AudioContext) return null;
  const rejestr = ctx.przelaczniki;
  let audio, skok, silniki, wybor, glosnosc, silnikiGraja = false, ladowanie = false;
  const skoki = new Map();
  async function wczytaj(prefiks, pliki) {
    const bufory = {};
    await Promise.all(pliki.map(async (plik) => {
      const url = `/sounds/${prefiks}${plik}.flac`;
      const r = await okno.fetch(url);
      if (!r.ok) throw new Error(`${url} (HTTP ${r.status})`);
      bufory[plik] = await audio.decodeAudioData(await r.arrayBuffer());
    }));
    return bufory;
  }
  async function wybierz(id) {
    skok?.stop();
    skok = null;
    wybor = id;
    if (id === 'cisza' || !kontekst()) return;
    try {
      if (!skoki.has(id)) skoki.set(id, wczytaj(`warp/${id}-`, FAZY_SKOKU).then(b => odtwarzaczSkoku(audio, b)));
      const odtwarzacz = await skoki.get(id);
      if (id === wybor) skok = odtwarzacz;
    } catch (e) {
      skoki.delete(id);
      console.warn('[Warp] Nie udało się wczytać dźwięku', e);
    }
  }
  function zatrzymajSilniki() {
    if (silnikiGraja) silniki.stop();
    silnikiGraja = false;
  }
  async function ustawGlosnosc(v) {
    glosnosc = v;
    if (!v) { zatrzymajSilniki(); return; }
    if (ladowanie || !kontekst()) return;
    if (!silniki) {
      ladowanie = true;
      try {
        silniki = odtwarzaczSilnikow(audio, await wczytaj('silniki/', PLIKI_SILNIKOW));
      } catch (e) {
        console.warn('[Silniki] Nie udało się wczytać dźwięku', e);
        return;
      } finally { ladowanie = false; }
    }
    silniki.glosnosc(glosnosc);
  }
  wybor = rejestr.dodaj({ ...WYBOR_SKOKU, przyZmianie: wybierz });
  glosnosc = rejestr.dodaj({
    id: 'glosnoscSilnikow', nazwa: 'Głośność silników', krotko: 'silniki',
    opis: 'Silniki, reaktor i rozruch cichną z odległością od kamery. Skok warp ma osobne ustawienie.',
    opcje: [{ wartosc: 0, etykieta: 'wyłączone' }, { wartosc: 0.55, etykieta: 'ciszej' }, { wartosc: 1, etykieta: 'pełna' }],
    domyslna: 1, tryb: 'naZywo', przyZmianie: ustawGlosnosc
  });
  function kontekst() {
    if (audio) return audio;
    try {
      audio = new okno.AudioContext();
    } catch (e) {
      console.warn('[Napęd] Nie udało się uruchomić dźwięku', e);
    }
    return audio;
  }
  function odblokuj() {
    if (!audio) return;
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    if (audio.state === 'running') {
      okno.removeEventListener('keydown', odblokuj, true);
      okno.removeEventListener('pointerdown', odblokuj, true);
    }
  }
  ctx.kontekstAudio = kontekst;
  okno.addEventListener('keydown', odblokuj, true);
  okno.addEventListener('pointerdown', odblokuj, true);
  // Tam, gdzie autoodtwarzanie jest dozwolone, słychać jałowy już po załadowaniu świata.
  // W przeglądarce z blokadą pierwszy gest wznawia gotowy kontekst.
  ustawGlosnosc(glosnosc);
  wybierz(wybor);
  function zatrzymaj() {
    skok?.stop();
    zatrzymajSilniki();
  }
  okno.document.addEventListener('visibilitychange', () => { if (okno.document.hidden) zatrzymaj(); });
  let pauza = false;
  const widok = { okret: null, silniki: null, rdzen: null, cam: null, rama: null, u: ctx.u };
  function podepnij(ok) {
    widok.okret = ok;
    const w = wnetrznosciModelu(ok.d, ok.sz, ok.model.P0);
    widok.silniki = w.silniki;
    widok.rdzen = w.rdzen;
  }
  // Tabelę części przygotowujemy podczas ładowania, przed pierwszym zapłonem.
  if (ctx.fiz.gracz) podepnij(ctx.fiz.gracz);
  return (stan, cam) => {
    const zatrzymana = ctx.S.pauza, fiz = ctx.fiz;
    if (zatrzymana !== pauza) {
      pauza = zatrzymana;
      if (pauza) zatrzymaj();
    }
    if (pauza || okno.document.hidden || audio?.state !== 'running') return;
    skok?.klatka(stan?.warp);
    if (silniki && glosnosc && fiz.sterDysz && fiz.gracz && !fiz.gracz.zniszczony && stan?.tryb !== 'warp' && !stan?.duch) {
      const ok = fiz.gracz, rama = ctx.okr3d.obrazGracza()?.rama;
      if (!rama) { zatrzymajSilniki(); return; }
      if (widok.okret !== ok) podepnij(ok);
      widok.cam = cam; widok.rama = rama;
      silniki.klatka(fiz.sterDysz, ctx.okr3d.dyszeGracza, widok);
      silnikiGraja = true;
    } else zatrzymajSilniki();
  };
}
