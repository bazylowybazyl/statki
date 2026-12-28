const ringZiemi = ctx => ctx.uklad.planets.find(p => p.ringTN)?.ringTN;

export const modulSzerokiegoRingu = {
  nazwa: 'ringSzeroki',
  async start(ctx) {
    const ring = ringZiemi(ctx);
    if (!ring?.ladRingu) return;
    const [{ ladKonstrukcji }, { obrazLadu }, siec, { mapaPodloza }, { osadyLadu }, { wczytajKonstrukcje }] = await Promise.all([
      import('../../game/ringSzeroki/ladKonstrukcji.js'), import('../../3d/ringSzeroki/obraz.js'),
      import('../../game/ringSzeroki/siatka.js'), import('../../../dema/planeta-seamless/podloze.js'),
      import('../../game/ringSzeroki/osady.js'), import('../../3d/ringSzeroki/konstrukcja.js')
    ]);
    this.lad = ladKonstrukcji(ring.plan.orbita, { obraz: true });
    this.obraz = obrazLadu(ctx.Core3D, this.lad, ring.plan.srodek, siec, mapaPodloza(true), osadyLadu(this.lad));
    this.konstrukcja = await wczytajKonstrukcje(ctx.Core3D, this.lad, ring.plan.srodek);
  },
  przedRenderem(ctx, t) {
    this.obraz?.ustaw(t.cam.position);
    this.czas = (this.czas ?? 0) + (t.dtGry || 0);
    this.konstrukcja?.ustaw(t.cam.position, t.cam, this.czas);
  },
  hak() {
    if (!this.lad) return null;
    const { lad, obraz, konstrukcja } = this;
    return {
      stan: () => obraz.stan(),
      konstrukcja: () => konstrukcja?.stan ?? null,
      pokazKonstrukcje: (widac) => konstrukcja?.pokaz(widac),
      wysokosc: (s, g) => lad.probka(lad.przekroj(s), g * lad.szerokosc, {}).h
    };
  }
};
