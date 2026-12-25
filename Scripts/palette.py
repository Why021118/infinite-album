"""Bake original sRGB LUTs at build time."""
import array
import base64
import math
import sys
from recipes import GROUPS, LOOKS

EDGE = 33


def linear(v):
    return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4


def encode(v):
    return 12.92 * v if v <= .0031308 else 1.055 * v ** (1 / 2.4) - .055


def oklab(r, g, b):
    r, g, b = linear(r), linear(g), linear(b)
    l = (.4122214708*r + .5363325363*g + .0514459929*b) ** (1/3)
    m = (.2119034982*r + .6806995451*g + .1073969566*b) ** (1/3)
    s = (.0883024619*r + .2817188376*g + .6299787005*b) ** (1/3)
    return (.2104542553*l + .793617785*m - .0040720468*s,
            1.9779984951*l - 2.428592205*m + .4505937099*s,
            .0259040371*l + .7827717662*m - .808675766*s)


def rgb(L, a, b):
    l = (L + .3963377774*a + .2158037573*b) ** 3
    m = (L - .1055613458*a - .0638541728*b) ** 3
    s = (L - .0894841775*a - 1.291485548*b) ** 3
    return (4.0767416621*l - 3.3077115913*m + .2309699292*s,
            -1.2684380046*l + 2.6097574011*m - .3413193965*s,
            -.0041960863*l - .7034186147*m + 1.707614701*s)


def gamut(L, a, b):
    triplet = rgb(L, a, b)
    if min(triplet) < -1e-7 or max(triplet) > 1.0000001:
        low, high = 0., 1.
        for _ in range(13):
            ratio = (low + high) * .5
            probe = rgb(L, ratio*a, ratio*b)
            if min(probe) >= 0 and max(probe) <= 1:
                low = ratio
            else:
                high = ratio
        triplet = rgb(L, .97*low*a, .97*low*b)
    return [encode(min(1., max(0., v))) for v in triplet]


def smooth(x, start, end):
    t = min(1., max(0., (x-start)/(end-start)))
    return t*t*(3 - 2*t)


def grade(index, red, green, blue):
    source = (red, green, blue)
    L, a, b = oklab(*source)
    C = math.hypot(a, b)
    hue = math.degrees(math.atan2(b, a)) % 360
    skin = (smooth(hue, 10, 34) * (1-smooth(hue, 62, 85)) *
            smooth(C, .012, .047) * (1-smooth(C, .15, .22)) *
            smooth(L, .15, .35) * (1-smooth(L, .91, .995)))
    mid = 4*L*(1-L)
    scale = 1.
    rotate = da = db = 0.
    if index == 0:
        return red, green, blue, 0.
    elif index == 4:
        # Amber film, lifted toe, warm midtones and restrained blues.
        da, db = .010*mid, .027*mid
        L += .047*(1-L)**3 + .022*mid
        scale = .91
    elif index == 1:
        # Natural rolloff, restrained vivid hues and clean neutrals.
        scale = 1.055 - .18*smooth(C, .09, .26)
        da, db = .002*mid, .005*mid
        L += mid*(.037 - .056*smooth(L, .49, .94))
        rotate = 2.1*smooth(hue, 95, 130)*(1-smooth(hue, 150, 190))
    elif index == 2:
        # Cooler toe and warm midtones. Keep stronger reds out of the gamut boundary.
        warm = smooth(L, .28, .71)
        da = mid*(-.005 + .018*warm)
        db = mid*(-.015 + .031*warm)
        scale = .98 + .13*math.cos(math.radians(hue-28)) - .08*smooth(C, .15, .28)
        L += mid*(L-.61)*.235
    elif index == 5:
        # Luminance emphasis with a warmer virtual filter for monochrome.
        L += mid*((L-.56)*.32 + .15*a + .095*b)
        scale = 0.
        skin = 0.
    elif index == 3:
        # Separate cyan water from blue skies, preserving near-white highlights.
        blue = smooth(hue, 152, 201)*(1-smooth(hue, 267, 300))
        rotate = 6.5*blue*(2*smooth(hue, 217, 250)-1)
        scale = 1.005 + .135*blue - .09*smooth(C, .17, .30)
        da, db = -.009*mid, -.017*mid
        L += mid*((L-.46)*.115 + .012*blue*smooth(C, .02, .08))
    elif index in LOOKS:
        recipe = LOOKS[index]
        lift, contrast, scale = recipe.tone
        ax, bx, ay, by = recipe.cast
        light = smooth(L, .24, .83)
        da = mid * (ax + light * (ay - ax)) / 1000
        db = mid * (bx + light * (by - bx)) / 1000
        for center, width, boost, turn in recipe.accents:
            diff = abs((hue - center + 180) % 360 - 180)
            weight = (1 - smooth(diff, 0, width)) * smooth(C, .008, .055)
            scale += weight * boost
            rotate += weight * turn
        scale -= max(0., scale - .95) * .75 * smooth(C, .14, .28)
        L += mid * (lift + contrast * (L - .55))
    else:
        raise ValueError(index)
    angle = math.radians(rotate)
    x = (a*math.cos(angle) - b*math.sin(angle))*scale + da
    y = (b*math.cos(angle) + a*math.sin(angle))*scale + db
    # Feather the look into the ungraded toe and shoulder. A gray baseline
    # preserves monochrome even for deeply saturated near-black originals.
    Y = .2126*source[0] + .7152*source[1] + .0722*source[2]
    # The monochrome baseline quantizes three channels to one. Keep a
    # gentle toe to separate deep shadows, while pinning absolute black.
    gray = Y + .01 * smooth(Y, 0, .055) * (1 - smooth(Y, .12, .22))
    baseline = (gray, gray, gray) if index == 5 else source
    weight = smooth(min(Y, 1-Y), .045, .22)
    output = [v + weight*(target-v) for v, target in zip(baseline, gamut(L, x, y))]
    if index > 5:
        # Taper any new channel peaks without reducing the original peak.
        for ch, (v, start) in enumerate(zip(output, source)):
            if v > .96 and v > start:
                knee = max(.96, start)
                output[ch] = knee + (v-knee) / (1 + (v-knee)/.04)
    return (*output, skin)


def compile_tables():
    tables = {}
    axis = [n/(EDGE-1) for n in range(EDGE)]
    for index in LOOKS:
        data = array.array("H")
        for blue in axis:
            for green in axis:
                for red in axis:
                    data.extend(round(65535*v) for v in grade(index, red, green, blue))
        if sys.byteorder != "little":
            data.byteswap()
        tables[index] = base64.b64encode(data).decode("ascii")
    assert len(set(tables.values())) == len(LOOKS), "duplicate LUT"
    return dict(edge=EDGE, tables=tables, folders=GROUPS,
                styles=[['原图色彩', '保留基础调整', 0]] +
                       [[v.name, v.note, v.micro] for v in LOOKS.values()])
