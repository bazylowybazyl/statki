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
    const [mapa, { utworzLad }, { obrazLadu }, { mapaPodloza }, { fakturaBlachy }, { fakturaSkaly }, { teksturaWody }, drzewa] = await Promise.all([
      pobierzMape(), import('../../game/ringSzeroki/teren.js'), import('../../3d/ringSzeroki/obraz.js'),
      import('../../../dema/planeta-seamless/podloze.js'), import('../../3d/ringSzeroki/faktura.js'),
      import('../../3d/ringSzeroki/skala.js'), import('../../../dema/planeta-seamless/woda.js'),
      import('../../3d/tor21/drzewaToru.js').then(q => q.obrazkiDrzew21())
    ]);
    ustawMapeLadu(mapa);
    // Rdzeń dostaje te same tablice: grunt pod kadłubem jest dokładnie tym, który widać.
    await ctx.F?.zdalna?.rozkaz?.('mapaLadu', mapa);
    const { srodek, orbita } = ring.plan, S = ctx.uklad.SUN;
    // Fale liczy jedna symulacja na grę: ta sama, której używają morza planet.
    const ocean = ctx.lot21?.obrazy?.find(o => o.ocean)?.ocean ?? new (await import('../../3d/ocean/ocean.js')).Ocean(ctx.Core3D);
    this.lad = utworzLad(orbita);
    this.obraz = obrazLadu(ctx.Core3D, this.lad, mapa, srodek, Math.atan2(-S.y - srodek.y, S.x - srodek.x),
      { zbocze: mapaPodloza(true), grunt: mapaPodloza(false), skala: fakturaSkaly(), nurt: teksturaWody(), blacha: fakturaBlachy() }, ocean, drzewa);
  },
  przedRenderem(ctx, t) {
    this.obraz?.ustaw(t.cam, ctx.fiz?.czas ?? 0);
  },
  hak() {
    if (!this.lad) return null;
    const { lad, obraz } = this;
    return {
      stan: () => obraz.stan(),
      powietrze: (ile) => obraz.powietrze(ile),      // próba do wyboru, tylko dla narzędzia zrzutów
      wysokosc: (s, g) => lad.probka(lad.przekroj(s), g * lad.szerokosc, {}).h
    };
  }
};
