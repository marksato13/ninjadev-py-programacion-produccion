"""Pasa los renders a WebP. python arte/webp.py <renders> <public>

La sombra del suelo llega al borde de la imagen y allí se notaría el corte: se desvanece antes de llegar.
"""

import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

source, public = Path(sys.argv[1]), Path(sys.argv[2])


def fade(image):
    red, green, blue, alpha = image.split()
    w, h = image.size
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rectangle((w * 0.09, h * 0.09, w * 0.91, h * 0.91), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(w * 0.04))
    shadow = ImageChops.multiply(alpha, mask)
    solid = alpha.point(lambda a: 255 if a > 225 else 0)
    return Image.merge("RGBA", (red, green, blue, Image.composite(alpha, shadow, solid)))


def save(image, path, width, quality):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.resize((width, round(image.height * width / image.width)), Image.LANCZOS).save(path, quality=quality, method=4)


def convert(file):
    image = Image.open(file)
    if file.stem.startswith("via-"):
        for width in (2400, 1200):
            save(image.convert("RGB"), public / "portada" / f"{file.stem}-{width}.webp", width, 80)
    elif file.stem == "mascota":
        box = image.getbbox()
        side = max(box[2] - box[0], box[3] - box[1]) + 24
        x, y = (box[0] + box[2] - side) // 2, (box[1] + box[3] - side) // 2
        save(image.crop((x, y, x + side, y + side)), public / "mascota" / "robot.webp", 480, 86)
        # El busto, para el botón del asistente mientras carga el 3D.
        half = round((box[3] - box[1]) * 0.62)
        left = (box[0] + box[2] - half) // 2
        save(image.crop((left, box[1] - 12, left + half, box[1] - 12 + half)), public / "mascota" / "busto.webp", 200, 86)
        shutil.copyfile(source / "mascota.glb", public / "mascota" / "robot.glb")
    else:
        for width in (1000, 420):
            save(fade(image.convert("RGBA")), public / "dibujos" / f"{file.stem}-{width}.webp", width, 84)


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(convert, sorted(source.glob("*.png"))))
