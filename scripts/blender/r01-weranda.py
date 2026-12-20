# Terra Nova • Zielone aleje przy kanale. Współrzędne w metrach, ulica od +Y.
# Zestaw ładowany w słowniku r01-orbita.py, jak pozostałe wieżowce.
def wr21_tasma(a, b, m, zamknij=False):
    """Łączy dwa kontury. Widziana z góry krawędź zewnętrzna biegnie w lewo."""
    n = len(a)
    k = n if zamknij else n - 1
    emit(a + b, [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(k)], m)


def wr21_lustro(p, m):
    emit(p, [tuple(range(len(p)))], m)


def wr21_wkladka(x, y, z, w, h, m):
    a = w * .5
    wr21_lustro([(x-a, y, z), (x-a, y, z+h), (x+a, y, z+h), (x+a, y, z)], m)


def wr21_portal(x, y, skala=1):
    """Dwuskrzydłowy wiatrołap na poziomie ulicy i świetlny klin nad drzwiami."""
    a = 6.6 * skala
    block(x, y, 2, 2*a, 2.4, 8.5, patina)
    for s in (-1, 1):
        wr21_wkladka(x+s*a*.43, y+1.28, 2, .8*a, 6.9, glazing)
        wr21_wkladka(x+s*a*.93, y+1.28, 2.28, .4, 7.6, soft)
    block(x, y+.55, 10.1, 2*a+5, 5, 1.18, porcelain, 1.8)
    wr21_wkladka(x, y+3.13, 10.36, 1.88*a, .48, strip)


def wr21_pasaz(lod):
    # Pod kolebką pozostaje otwarta brama o szerokości 18 m.
    n = 4 if lod else 9
    def luk(x, r):
        return [(x, 57.4+r*cos(pi*i/n), 16.8+.95*r*sin(pi*i/n)) for i in range(n+1)]

    a, b = luk(-85, 19.1 if lod else 18.3), luk(85, 19.1 if lod else 18.3)
    wr21_tasma(a, b, szklo_ogrodu)
    wr21_lustro(a[::-1], szklo_ogrodu)
    wr21_lustro(b, szklo_ogrodu)
    for s in (-1, 1):
        x = s*47.5
        if lod:
            obrys = [(x+38.5, 39), (x+38.5, 73), (x-38.5, 73), (x-38.5, 39)]
            wr21_tasma([(u, v, -4) for u, v in obrys],
                       [(u, v, 16.8) for u, v in obrys], glazing)
        else:
            block(x, 56, 2, 77, 34, 12.45, glazing, 6)
            block(x, 56, -4, 78, 35, 6, champagne, 6.5)
            wr21_portal(x, 73.1)
            for dx in (-29, -17, 17, 29):
                wr21_wkladka(x+dx, 73.13, 2, 1.65, 12.42, champagne)
    if not lod:
        block(0, 57.4, 14.22, 174, 38.2, 2.58, porcelain, 2)
        block(0, 75.7, 13.57, 169, 1.45, .68, soft)
        for i in range(-5, 6):
            w = .82 if i % 2 else .53
            wr21_tasma(luk(i*16.85-w, 19.1), luk(i*16.85+w, 19.1),
                       brass if i % 2 else champagne)
        for y in (38.72, 76.08):
            block(0, y, 16.8, 170, .84, 1.36, patina)
        block(0, 57.4, 33.72, 170, 2, 1.26, champagne)


def wr21_owale(lod):
    # Dwa cofnięcia odsłaniają od ulicy zwieszone nad przejściem ogrody.
    def skos(t):
        return math.copysign(abs(t)**.73, t)
    p = ([(1, 0), (.57, 1), (-.57, 1), (-1, 0), (-.57, -1), (.57, -1)]
         if lod else [(skos(cos(i*pi/8)), skos(sin(i*pi/8))) for i in range(16)])

    for s, z1, z2, szczyt in ((-1, 67, 140.5, 243.6), (1, 56.5, 112.5, 181.6)):
        x = s * 50.5
        def pietro(z, rx, ry, y):
            return [(x+rx*u, y+ry*v, z) for u, v in p]

        niski = (41.7, 60.5, -12.5)
        okap1 = (44.25, 64, -12.5)
        srodek = (35.25, 50, -21.8)
        okap2 = (39.5, 54, -21.8)
        gorny = (29, 39.5, -30.4)
        kopula = (32.6, 43, -30.4)
        if lod:
            poziomy = [
                (-4, okap1, None), (z1, okap1, glazing), (z1, srodek, foliage),
                (z2, srodek, glazing), (z2, gorny, foliage), (szczyt, gorny, glazing)]
        else:
            poziomy = [
                (-4, niski, None), (2, niski, bone),
                (z1-6, niski, glazing), (z1-3.8, okap1, champagne),
                (z1-2.95, okap1, soft), (z1, okap1, porcelain), (z1, srodek, foliage),
                (z2-6, srodek, glazing), (z2-3.8, okap2, champagne),
                (z2-2.95, okap2, soft), (z2, okap2, porcelain), (z2, gorny, foliage),
                (szczyt-16, gorny, glazing), (szczyt-13.2, kopula, champagne),
                (szczyt-12.4, kopula, strip), (szczyt-9.8, kopula, porcelain),
                (szczyt-9.8, gorny, brass), (szczyt-4.1, gorny, glazing),
                (szczyt, (25, 34, -30.4), porcelain)]
        prev = pietro(-4, *poziomy[0][1])
        for z, profil, m in poziomy[1:]:
            cur = pietro(z, *profil)
            wr21_tasma(prev, cur, m, True)
            if m == foliage and not lod:
                for j in range(1, 7):
                    # Środek każdego płata frontowej części wieńca.
                    rogi = prev[j:j+2] + cur[j:j+2]
                    tx, ty = [sum(a[k] for a in rogi)*.25 for k in (0, 1)]
                    seed = 8100 + (s+1)*20 + 10*(z == z2) + j
                    nasadzenie(tx, ty, z, 7.8-(j%3)*.95, 10+seed%5, seed)
            prev = cur
        wr21_lustro(prev, champagne)
        if not lod:
            # Złote piony wind i cofnięte ceramiczne skarpy przy wyższych tarasach.
            for lo, hi, profil in ((2, z1-3, niski), (z1, z2-3, srodek),
                                    (z2, szczyt-13, gorny)):
                rx, ry, y = profil
                block(x, y-ry, lo, 12, 3, hi-lo, porcelain)
                block(x, y-ry-1.6, lo+2, 3.4, .55, hi-lo-4, brass)
                for k in (-1, 1):
                    block(x+k*rx*.50, y+ry*.936, lo, 2.7, 3.52, hi-lo, champagne)

    if lod:
        # Zamknięty z góry i od spodu łącznik nad dziedzińcem.
        p = [(-12, 87), (12, 87), (12, 102), (-12, 102)]
        wr21_tasma([(-24, y-15, z) for y, z in p], [(24, y-15, z) for y, z in p], glazing, True)
    else:
        block(0, -15, 87, 47, 24, 2.3, porcelain)
        block(0, -15, 89.3, 47, 22, 10.7, glazing)
        block(0, -15, 100, 47, 24, 2, champagne)
        for x in (-12, -4, 4, 12):
            block(x, -15, 89.3, 1.15, 23.12, 10.7, brass)
        wr21_wkladka(0, -2.91, 87.6, 45, .61, soft)
    wr21_pasaz(lod)


def wr21_antresola(lod):
    # Otwarty parter pod łukiem łączącym oba krańce półksiężyca.
    n = 4 if lod else 10
    def os(x):
        return 34 + 20*(1 - (x/54)**2)

    def luk(dy, z):
        return [(x, os(x)+dy, z) for x in (108*i/n-54 for i in range(n+1))]

    if lod:
        obrys = [(-10, 52, glazing), (10, 52, champagne), (10, 70, glazing),
                 (-10, 70, foliage), (-10, 52, glazing)]
    else:
        obrys = [(-9, 52, glazing), (9, 52, champagne),
                 (10.4, 53.8, porcelain), (10.4, 54.45, soft), (8, 54.45, patina),
                 (8, 64.5, glazing), (9.5, 66.8, szklo_ogrodu),
                 (10.4, 67.7, brass), (10.4, 70, porcelain), (-10.4, 70, foliage),
                 (-10.4, 67.7, porcelain), (-8, 66.8, patina),
                 (-8, 54.45, glazing), (-10.4, 54.45, brass), (-9, 52, champagne)]
        for i in range(1, n):
            x = 108*i/n-54
            block(x, os(x), 54.44, 1.1, 17.45, 12.68, champagne)
            tx = x*.93 if i in (1, n-1) else x
            nasadzenie(tx, os(tx), 70, 5.5+i%3, 8.5+i%4, 9300+i)
    # Pierwsza para łuków wyznacza spód, ostatnia zamyka przekrój.
    p = luk(*obrys[0][:2])
    for y, z, m in obrys[1:]:
        q = luk(y, z)
        wr21_tasma(q, p, m)
        p = q


def wr21_luneta(lod):
    # Po każdej poziomej działce następuje stromy, obsadzony łącznik.
    # Oś i wspólne próbki obu LOD gwarantują identyczny zarys rzutu.
    indeksy = list(range(-10, 11, 2 if lod else 1))

    def punkt(i, r, z):
        return (94.4*r*sin(i*pi/16), 33.9-110.4*r*cos(i*pi/16), z)

    def profil(i):
        t = 25.5 + 17.5*((i+10)//2)
        h = 76.45 + 10.3*(i+10)
        if lod:
            return [(.85, -4, None), (1, t, glazing), (.79, h, glazing),
                    (.50, h, champagne), (.365, t+15, glazing), (.46, -4, glazing)]
        return [
            (.85, -4, None), (.85, 2, bone), (.85, t-8, glazing),
            (.985, t-4.9, champagne), (.985, t-4.05, soft),
            (1, t-3.5, brass), (1, t, porcelain), (.818, t, foliage),
            (.818, h-20.4, glazing), (.872, h-17.8, champagne),
            (.872, h-17, soft), (.872, h-13.2, porcelain),
            (.773, h-13.2, brass), (.773, h-5.7, glazing),
            (.73, h, champagne), (.57, h, patina),
            (.482, h-4.8, porcelain), (.482, h-5.7, strip),
            (.49, h-6.1, brass), (.49, t+15, glazing),
            (.345, t+15, foliage), (.345, t+12.4, porcelain),
            (.345, t+11.6, soft), (.46, t+7.5, champagne),
            (.46, 2, glazing), (.46, -4, bone)]

    warstwy = [profil(i) for i in indeksy]
    luk = []
    for j, (_, _, m) in enumerate(warstwy[0]):
        q = [punkt(i, *p[j][:2]) for i, p in zip(indeksy, warstwy)]
        if luk:
            wr21_tasma(luk[-1], q, m)
        if m == foliage and not lod:
            for k in range(0, len(indeksy)-1, 2):
                rogi = luk[-1][k:k+2] + q[k:k+2]
                x, y = [sum(a[d] for a in rogi)*.25 for d in (0, 1)]
                w, h = 6.4+k%3, 9.2+k%4
                if j == 20 and k == 2:
                    # W cieniu antresoli niższa korona, z dala od jej okapu.
                    y -= 1.65
                    w, h = 5.8, 8.5
                nasadzenie(x, y, q[k][2], w, h, 9000+j*10+k)
        luk.append(q)

    # Szklane czoła obu skrzydeł z okuciami pierwszego i ostatniego filaru.
    wr21_lustro([p[0] for p in luk], glazing)
    wr21_lustro([p[-1] for p in luk[::-1]], glazing)
    if not lod:
        # Żebra rozchylają się pod okapami coraz wyżej położonych ogrodów.
        for i in (-7, -4, -1, 2, 5, 8):
            t = profil(i)[7][1]
            for r, s, poziom in ((.85, 1, t-6), (.46, -1, t+9)):
                def zebro(z, w, ods):
                    return [punkt(i+u*w*s, r+v*ods*s, z)
                            for u, v in ((-.23, -.008), (-.132, .023), (-.038, .029),
                                         (.038, .029), (.132, .023), (.23, -.008))]
                a = zebro(-2, .85, .85)
                b = zebro(poziom-10, .85, .85)
                c = zebro(poziom, 1.56, 1.23)
                for j, m in enumerate((brass, porcelain, soft, porcelain, brass)):
                    wr21_tasma(a[j:j+2], b[j:j+2], m)
                    wr21_tasma(b[j:j+2], c[j:j+2], m)

        # Ciągły gzyms wiąże oba portale u podstawy dziedzińca.
        gzyms = [[punkt(i, r, z) for i in range(-9, 10)]
                 for r, z in ((.462, 29), (.417, 29), (.417, 26.65), (.462, 25.8))]
        for a, b, m in zip(gzyms, gzyms[1:], (brass, porcelain, champagne)):
            wr21_tasma(a, b, m)
        wr21_lustro([p[0] for p in gzyms], champagne)
        wr21_lustro([p[-1] for p in gzyms[::-1]], champagne)

        for i in (-10, 10):
            h = 76.45 + 10.3*(i+10)
            for r in (.545, .709):
                u, v, _ = punkt(i, r, 2)
                block(u, v, 2, 5.1, 4.65, h-7.5, champagne)
                block(u, v+2.32, 6, 1.35, .36, h-14, soft)
            # Wiatrołapy wychodzą na ulicę, przed skośne fasady skrzydeł.
            u, v, _ = punkt(i, .632, 2)
            block(u, v-1, 1, 23, 12.5, 11.6, glazing, 4)
            wr21_portal(u, v+5.33, .85)
        wr21_portal(0, 33.9-110.4*.46, 1.3)
    wr21_antresola(lod)


def zestaw_werand_tn():
    for i, nazwa, buduj in ((8, 'Bliźnięta', wr21_owale), (9, 'Luneta', wr21_luneta)):
        for lod in (False, True):
            station(f'Wieza-{i}' + ('-LOD' if lod else ''), nazwa)
            buduj(lod)
            section('TN  /  ' + nazwa + (' z daleka' if lod else ''), 'wieza', 'wieza')
