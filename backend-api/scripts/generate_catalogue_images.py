"""Generate original colourful AutoWave nightwear catalogue images.

These are studio-style product illustrations for the storefront. They are not
copied from any third-party shop.
"""

from __future__ import annotations

import math
import os
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parents[1] / "resources" / "catalogue"
OUT.mkdir(parents=True, exist_ok=True)

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\segoeui.ttf",
    r"C:\Windows\Fonts\arial.ttf",
]


def font(size: int):
    for path in FONT_CANDIDATES:
        if os.path.isfile(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def hex_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def studio(width: int, height: int, tint=(246, 246, 246)) -> Image.Image:
    ys, xs = np.mgrid[0:height, 0:width]
    cx, cy = width / 2, height / 2.15
    max_d = math.hypot(cx, cy)
    dist = np.hypot(xs - cx, ys - cy) / max_d
    shade = (18 * dist * dist).astype(np.int16)
    arr = np.zeros((height, width, 3), dtype=np.int16)
    arr[:, :, 0] = tint[0]
    arr[:, :, 1] = tint[1]
    arr[:, :, 2] = tint[2]
    arr -= shade[:, :, None]
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")
    noise = Image.effect_noise((width, height), 8).convert("L")
    img = Image.blend(img, Image.merge("RGB", (noise, noise, noise)), 0.035)
    return img


def pattern_layer(size, kind: str, base, accent, scale=18) -> Image.Image:
    w, h = size
    layer = Image.new("RGB", size, base)
    draw = ImageDraw.Draw(layer)
    if kind == "stripe":
        for x in range(-h, w + h, scale):
            draw.rectangle([x, 0, x + scale // 2, h], fill=accent)
    elif kind == "check":
        for y in range(0, h, scale):
            for x in range(0, w, scale):
                if ((x // scale) + (y // scale)) % 2 == 0:
                    draw.rectangle([x, y, x + scale, y + scale], fill=accent)
        line = mix(base, (40, 40, 40), 0.18)
        for x in range(0, w, scale):
            draw.line([(x, 0), (x, h)], fill=line, width=1)
        for y in range(0, h, scale):
            draw.line([(0, y), (w, y)], fill=line, width=1)
    elif kind == "floral":
        rng = random.Random(hash((base, accent, scale)) & 0xFFFF)
        for _ in range((w * h) // 900):
            x, y = rng.randint(0, w), rng.randint(0, h)
            r = rng.randint(5, 11)
            petal = accent
            draw.ellipse([x - r, y - r, x + r, y + r], fill=petal)
            draw.ellipse([x - r // 2, y - r - 2, x + r // 2, y], fill=mix(accent, (255, 230, 120), 0.45))
            draw.ellipse([x - 2, y - 2, x + 2, y + 2], fill=(255, 236, 170))
    elif kind == "dot":
        for y in range(scale // 2, h, scale):
            offset = scale // 2 if (y // scale) % 2 else 0
            for x in range(offset, w, scale):
                draw.ellipse([x, y, x + 5, y + 5], fill=accent)
    elif kind == "lemon":
        rng = random.Random(21)
        for _ in range((w * h) // 1400):
            x, y = rng.randint(8, w - 8), rng.randint(8, h - 8)
            draw.ellipse([x, y, x + 14, y + 10], fill=accent)
            draw.ellipse([x + 10, y - 4, x + 16, y + 2], fill=(90, 150, 70))
    else:
        pass
    return layer


def paste_masked(base: Image.Image, fill: Image.Image, mask: Image.Image, xy=(0, 0)):
    base.paste(fill, xy, mask)


def garment_mask(size, drawer) -> Image.Image:
    mask = Image.new("L", size, 0)
    drawer(ImageDraw.Draw(mask), 255)
    return mask.filter(ImageFilter.GaussianBlur(0.6))


def shadow_from_mask(canvas: Image.Image, mask: Image.Image, offset=(10, 16), blur=18, opacity=70):
    shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shade = Image.new("RGBA", canvas.size, (20, 16, 18, opacity))
    shifted = Image.new("L", canvas.size, 0)
    shifted.paste(mask, offset)
    shifted = shifted.filter(ImageFilter.GaussianBlur(blur))
    shadow.paste(shade, (0, 0), shifted)
    out = canvas.convert("RGBA")
    out.alpha_composite(shadow)
    return out.convert("RGB")


def draw_pajama(kind: str, palette: dict, audience: str) -> tuple[Image.Image, Image.Image]:
    w, h = 800, 1000
    canvas = studio(w, h)
    fill = pattern_layer((w, h), palette["pattern"], palette["base"], palette["accent"], palette.get("scale", 18))
    trim = palette.get("trim", mix(palette["base"], (30, 30, 30), 0.35))

    def body(draw, colour):
        if kind == "nightie":
            draw.polygon([(250, 210), (550, 210), (610, 820), (190, 820)], fill=colour)
            draw.polygon([(250, 230), (160, 430), (210, 450), (275, 280)], fill=colour)
            draw.polygon([(550, 230), (640, 430), (590, 450), (525, 280)], fill=colour)
            draw.ellipse([330, 175, 470, 250], fill=colour)
        elif kind == "baby":
            draw.rounded_rectangle([250, 250, 550, 620], radius=80, fill=colour)
            draw.ellipse([175, 250, 300, 430], fill=colour)
            draw.ellipse([500, 250, 625, 430], fill=colour)
            draw.rounded_rectangle([275, 560, 390, 820], radius=50, fill=colour)
            draw.rounded_rectangle([410, 560, 525, 820], radius=50, fill=colour)
            draw.ellipse([330, 190, 470, 290], fill=colour)
        elif kind == "shorts":
            draw.rounded_rectangle([245, 200, 555, 470], radius=36, fill=colour)
            draw.polygon([(245, 230), (150, 360), (205, 390), (270, 280)], fill=colour)
            draw.polygon([(555, 230), (650, 360), (595, 390), (530, 280)], fill=colour)
            draw.ellipse([325, 165, 475, 235], fill=colour)
            draw.rounded_rectangle([250, 500, 545, 545], radius=12, fill=colour)
            draw.rounded_rectangle([255, 530, 385, 780], radius=28, fill=colour)
            draw.rounded_rectangle([415, 530, 545, 780], radius=28, fill=colour)
        else:
            top = 190 if audience == "women" else 220
            draw.rounded_rectangle([240, top, 560, top + 300], radius=34, fill=colour)
            draw.polygon([(240, top + 30), (140, top + 180), (195, top + 215), (265, top + 80)], fill=colour)
            draw.polygon([(560, top + 30), (660, top + 180), (605, top + 215), (535, top + 80)], fill=colour)
            draw.ellipse([325, top - 35, 475, top + 45], fill=colour)
            waist = top + 340
            draw.rounded_rectangle([250, waist, 550, waist + 42], radius=10, fill=colour)
            draw.rounded_rectangle([255, waist + 28, 390, 860], radius=30, fill=colour)
            draw.rounded_rectangle([410, waist + 28, 545, 860], radius=30, fill=colour)

    mask = garment_mask((w, h), body)
    canvas = shadow_from_mask(canvas, mask)
    paste_masked(canvas, fill, mask)

    detail = ImageDraw.Draw(canvas)
    if kind == "nightie":
        detail.arc([330, 175, 470, 255], 20, 160, fill=trim, width=4)
        detail.line([(400, 250), (400, 520)], fill=trim, width=2)
        for y in range(280, 500, 36):
            detail.ellipse([393, y, 407, y + 14], fill=trim)
    elif kind == "baby":
        detail.arc([330, 195, 470, 290], 10, 170, fill=trim, width=4)
        for y in range(320, 560, 40):
            detail.ellipse([392, y, 408, y + 16], outline=trim, width=2)
    elif kind == "shorts":
        detail.arc([325, 168, 475, 238], 15, 165, fill=trim, width=4)
        detail.line([(250, 500), (545, 500)], fill=trim, width=3)
    else:
        top = 190 if audience == "women" else 220
        detail.polygon([(355, top - 8), (400, top + 42), (445, top - 8)], outline=trim)
        detail.line([(400, top + 42), (400, top + 250)], fill=trim, width=2)
        for y in range(top + 70, top + 250, 38):
            detail.ellipse([393, y, 407, y + 14], fill=trim)
        detail.rectangle([140, top + 188, 198, top + 214], outline=trim, width=3)
        detail.rectangle([602, top + 188, 660, top + 214], outline=trim, width=3)
        detail.rectangle([255, 838, 390, 862], outline=trim, width=3)
        detail.rectangle([410, 838, 545, 862], outline=trim, width=3)

    # subtle fabric lighting
    light = Image.new("L", (w, h), 0)
    ImageDraw.Draw(light).ellipse([180, 140, 620, 900], fill=50)
    light = light.filter(ImageFilter.GaussianBlur(40))
    overlay = Image.new("RGB", (w, h), (255, 255, 255))
    canvas = Image.composite(Image.blend(canvas, overlay, 0.08), canvas, light)

    hover = canvas.crop((170, 150, 630, 620)).resize((800, 1000), Image.Resampling.LANCZOS)
    hover = ImageEnhance.Contrast(hover).enhance(1.06)
    hover = ImageEnhance.Color(hover).enhance(1.08)
    return canvas, hover


def hero_scene(title_unused: str, colours: list[tuple]) -> Image.Image:
    w, h = 1600, 900
    img = Image.new("RGB", (w, h), (255, 244, 236))
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 0, w, h], fill=(255, 241, 232))
    draw.rectangle([0, 620, w, h], fill=(232, 214, 198))
    draw.ellipse([-80, -40, 520, 420], fill=(255, 228, 214))
    draw.ellipse([1100, 40, 1700, 520], fill=(232, 239, 226))
    # bed
    draw.rounded_rectangle([180, 280, 1420, 760], radius=28, fill=(255, 252, 248))
    draw.rounded_rectangle([180, 250, 1420, 360], radius=24, fill=(245, 232, 226))
    x = 260
    for base, accent, pattern in colours:
        tile, _ = draw_pajama("pajama", {"base": base, "accent": accent, "pattern": pattern, "trim": mix(base, (20, 20, 20), 0.3)}, "women")
        tile = tile.resize((280, 350), Image.Resampling.LANCZOS)
        img.paste(tile, (x, 340))
        x += 300
    return img.filter(ImageFilter.SMOOTH)


def category_tile(label: str, palette: dict, kind: str, audience: str) -> Image.Image:
    front, _ = draw_pajama(kind, palette, audience)
    tile = studio(900, 1200, (250, 247, 244))
    garment = front.resize((720, 900), Image.Resampling.LANCZOS)
    tile.paste(garment, (90, 80))
    return tile


PRODUCTS = [
    ("NW1001", "pajama", "women", {"base": (92, 142, 196), "accent": (232, 240, 248), "pattern": "check", "scale": 28, "trim": (48, 78, 118)}),
    ("NW1002", "nightie", "women", {"base": (236, 168, 184), "accent": (196, 78, 112), "pattern": "floral", "trim": (150, 70, 96)}),
    ("NW1003", "pajama", "women", {"base": (132, 46, 68), "accent": (236, 214, 206), "pattern": "check", "scale": 26, "trim": (84, 28, 44)}),
    ("NW1004", "shorts", "women", {"base": (88, 156, 168), "accent": (255, 255, 255), "pattern": "stripe", "scale": 16, "trim": (42, 96, 108)}),
    ("NW1005", "pajama", "women", {"base": (113, 59, 89), "accent": (232, 196, 140), "pattern": "dot", "scale": 22, "trim": (72, 36, 56)}),
    ("NW1006", "pajama", "women", {"base": (244, 226, 214), "accent": (232, 143, 145), "pattern": "solid", "trim": (176, 112, 118)}),
    ("NG2001", "pajama", "girls", {"base": (156, 118, 186), "accent": (244, 232, 248), "pattern": "check", "scale": 24, "trim": (96, 68, 124)}),
    ("NG2002", "nightie", "girls", {"base": (244, 214, 92), "accent": (232, 168, 48), "pattern": "lemon", "trim": (168, 124, 36)}),
    ("NG2003", "pajama", "girls", {"base": (232, 143, 145), "accent": (255, 236, 236), "pattern": "stripe", "scale": 14, "trim": (168, 88, 96)}),
    ("NG2004", "shorts", "girls", {"base": (168, 184, 160), "accent": (232, 143, 145), "pattern": "solid", "trim": (96, 116, 92)}),
    ("NK3001", "pajama", "kids", {"base": (86, 132, 186), "accent": (226, 236, 246), "pattern": "check", "scale": 22, "trim": (44, 78, 122)}),
    ("NK3002", "baby", "kids", {"base": (255, 244, 236), "accent": (232, 168, 176), "pattern": "dot", "scale": 20, "trim": (176, 124, 132)}),
    ("NK3003", "pajama", "kids", {"base": (92, 150, 112), "accent": (226, 240, 226), "pattern": "check", "scale": 22, "trim": (48, 96, 68)}),
    ("NK3004", "pajama", "kids", {"base": (236, 176, 196), "accent": (168, 78, 112), "pattern": "floral", "trim": (140, 70, 96)}),
]


def save_jpg(image: Image.Image, name: str):
    path = OUT / name
    image.convert("RGB").save(path, "JPEG", quality=90, optimize=True)
    print(path)


def main():
    for sku, kind, audience, palette in PRODUCTS:
        front, hover = draw_pajama(kind, palette, audience)
        save_jpg(front, f"{sku}-front.jpg")
        save_jpg(hover, f"{sku}-hover.jpg")

    save_jpg(hero_scene("women", [
        ((92, 142, 196), (232, 240, 248), "check"),
        ((236, 168, 184), (196, 78, 112), "floral"),
        ((132, 46, 68), (236, 214, 206), "check"),
        ((88, 156, 168), (255, 255, 255), "stripe"),
    ]), "hero-1.jpg")
    save_jpg(hero_scene("girls", [
        ((156, 118, 186), (244, 232, 248), "check"),
        ((244, 214, 92), (232, 168, 48), "lemon"),
        ((232, 143, 145), (255, 236, 236), "stripe"),
        ((168, 184, 160), (232, 143, 145), "solid"),
    ]), "hero-2.jpg")
    save_jpg(hero_scene("kids", [
        ((86, 132, 186), (226, 236, 246), "check"),
        ((255, 244, 236), (232, 168, 176), "dot"),
        ((92, 150, 112), (226, 240, 226), "check"),
        ((236, 176, 196), (168, 78, 112), "floral"),
    ]), "hero-3.jpg")
    save_jpg(hero_scene("home", [
        ((113, 59, 89), (232, 196, 140), "dot"),
        ((244, 226, 214), (232, 143, 145), "solid"),
        ((92, 142, 196), (232, 240, 248), "check"),
        ((236, 168, 184), (196, 78, 112), "floral"),
    ]), "hero-4.jpg")

    save_jpg(category_tile("Women", PRODUCTS[0][3], "pajama", "women"), "category-women.jpg")
    save_jpg(category_tile("Girls", PRODUCTS[6][3], "pajama", "girls"), "category-girls.jpg")
    save_jpg(category_tile("Kids", PRODUCTS[10][3], "pajama", "kids"), "category-kids.jpg")


if __name__ == "__main__":
    main()
