import { rozpakujMape, ustawMapeLadu } from '../../game/ringSzeroki/mapa.js';

const ringZiemi = ctx => ctx.uklad.planets.find(p => p.ringTN)?.ringTN;
const PLIK = new URL('../../../assets/terra-nova/lad-21.bin', import.meta.url);

async function pobierzMape() {
  const r = await fetch(PLIK);
  if (!r.ok) throw new Error('lad-21.bin ' + r.status);
  const b = new Uint8Array(await r.arrayBuffer());
  // Serwer bywa, że sam rozpakuje gzip po drodze.
  return rozpakujMape(b[0] === 0x1f && b[1] === 0x8b ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.buffer);
}

export const modulSzerokiegoRingu = {
  nazwa: 'ringSzeroki',
  async start(ctx) {
    const ring = ringZiemi(ctx);
    if (!ring?.ladRingu) return;
    const [mapa, { ladKonstrukcji }, { obrazLadu }, { mapaPodloza }, { fakturaBlachy }, { fakturaSkaly }, { teksturaWody }, drzewa, { wczytajKonstrukcje }, { wepnijTarcze }] = await Promise.all([
      pobierzMape(), import('../../game/ringSzeroki/ladKonstrukcji.js'), import('../../3d/ringSzeroki/obraz.js'),
      import('../../../dema/planeta-seamless/podloze.js'), import('../../3d/ringSzeroki/faktura.js'),
      import('../../3d/ringSzeroki/skala.js'), import('../../../dema/planeta-seamless/woda.js'),
      import('../../3d/tor21/drzewaToru.js').then(q => q.obrazkiDrzew21()),
      import('../../3d/ringSzeroki/konstrukcja.js'), import('./tarcza.js')
    ]);
    ustawMapeLadu(mapa);
    // Rdzeń dostaje te same tablice: grunt pod kadłubem jest dokładnie tym, który widać.
    await ctx.F?.zdalna?.rozkaz?.('mapaLadu', mapa);
    const { srodek, orbita } = ring.plan, S = ctx.uklad.SUN;
    // Fale liczy jedna symulacja na grę: ta sama, której używają morza planet.
    const ocean = ctx.lot21?.obrazy?.find(o => o.ocean)?.ocean ?? new (await import('../../3d/ocean/ocean.js')).Ocean(ctx.Core3D);
    // Krawędź i spód obrazu chowają się za dolną ścianę, taras przed nią ma sam generator.
    this.lad = ladKonstrukcji(orbita, { obraz: true });
    this.obraz = obrazLadu(ctx.Core3D, this.lad, mapa, srodek, Math.atan2(-S.y - srodek.y, S.x - srodek.x),
      { zbocze: mapaPodloza(true), grunt: mapaPodloza(false), skala: fakturaSkaly(), nurt: teksturaWody(), blacha: fakturaBlachy() }, ocean, drzewa);
    this.tarcza = wepnijTarcze(ctx, orbita.ladRingu, srodek, (s) => this.konstrukcja?.impuls(s));
    this.konstrukcja = await wczytajKonstrukcje(ctx.Core3D, this.lad, srodek);
    this.miasto = await import('./miasto.js').then((m) => m.wepnijMiasto(ctx, this.lad, srodek, this.obraz)).catch((e) => { ctx.zglos?.('miasto wojskowe: ' + (e?.stack ?? e)); return null; });      // bez miasta zostaje sam ląd
    this.stocznia = await import('./stocznia.js').then((m) => m.wepnijStocznie(ctx, orbita, srodek)).catch((e) => { ctx.zglos?.('stocznia wojskowa: ' + (e?.stack ?? e)); return null; });
  },
  przedRenderem(ctx, t) {
    this.obraz?.ustaw(t.cam, ctx.fiz?.czas ?? 0);
    this.czas = (this.czas ?? 0) + (t.dtGry || 0);
    this.konstrukcja?.ustaw(t.cam.position, t.cam, this.czas);
    this.miasto?.klatka(t.cam, this.czas);
    this.stocznia?.klatka(t.cam);
    this.tarcza?.klatka(t);
  },
  hak() {
    if (!this.lad) return null;
    const { lad, obraz, konstrukcja } = this, self = this;
    return {
      stan: () => obraz.stan(),
      konstrukcja: () => konstrukcja?.stan ?? null,
      pokazKonstrukcje: (widac) => konstrukcja?.pokaz(widac),
      tarcza: () => ({ fale: self.tarcza?.F.siatki.filter((m) => m.visible).length ?? 0, bok: (s, z) => self.tarcza?.T.bok(s, z) }),
      miasto: () => self.miasto?.obraz.stan ?? null,
      pokazMiasto: (widac) => self.miasto?.obraz.pokaz(widac),
      stocznia: () => self.stocznia && { ...self.stocznia.obraz.stan, poziomy: [...self.stocznia.obraz.stan.poziomy], oko: { ...self.stocznia.obraz.oko }, lampyOkretu: self.stocznia.swieci },
      pokazStocznie: (widac) => self.stocznia?.obraz.pokaz(widac),
      powietrze: (ile) => obraz.powietrze(ile),      // próba do wyboru, tylko dla narzędzia zrzutów
      wysokosc: (s, g) => lad.probka(lad.przekroj(s), g * lad.szerokosc, {}).h
    };
  }
};
