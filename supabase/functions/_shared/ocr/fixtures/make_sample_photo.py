"""Builds a photo-like test image: a printed page with a heading, a paragraph and a bullet list,
then simulates a phone photo (tilt, uneven lighting, shadow, blur, sensor noise, JPEG)."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

out = sys.argv[1]
rng = np.random.default_rng(7)

W, H = 1400, 1800
page = Image.new("RGB", (W, H), (244, 241, 232))
d = ImageDraw.Draw(page)
title = ImageFont.truetype("arialbd.ttf", 84)
body = ImageFont.truetype("arial.ttf", 44)

d.text((110, 120), "Project Update", font=title, fill=(25, 25, 30))
y = 300
for line in ["The team finished the OCR service this week.",
             "Testing with real photos starts on Monday."]:
    d.text((110, y), line, font=body, fill=(30, 30, 34))
    y += 72
y += 50
for item in ["Review the pull requests", "Set the Supabase secret", "Record the demo"]:
    d.text((110, y), "•  " + item, font=body, fill=(30, 30, 34))
    y += 84

# Place the page on a darker desk with a small tilt, like a phone photo.
canvas = Image.new("RGB", (1700, 2100), (70, 62, 55))
tilted = page.rotate(3.2, resample=Image.BICUBIC, expand=True, fillcolor=(70, 62, 55))
canvas.paste(tilted, (130, 110))
arr = np.asarray(canvas).astype(np.float32)

# Uneven lighting (brighter top-left) and a soft shadow band.
yy, xx = np.mgrid[0:arr.shape[0], 0:arr.shape[1]]
light = 1.12 - 0.35 * (xx / arr.shape[1]) - 0.15 * (yy / arr.shape[0])
shadow = 1 - 0.22 * np.exp(-((xx - 1250) ** 2 + (yy - 1500) ** 2) / (2 * 380 ** 2))
arr *= (light * shadow)[..., None]
arr += rng.normal(0, 7, arr.shape)  # sensor noise
img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))
img = img.resize((1275, 1575), Image.LANCZOS)
img.save(out, "JPEG", quality=72)
print("saved", out)
