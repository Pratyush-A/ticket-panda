"""Draws the demo event's thumbnail: flat shapes in the TicketPanda palette, no text, no gradients. Run: python3 make-thumbnail.py"""
from PIL import Image, ImageDraw

W, H, S = 800, 1000, 2
im = Image.new('RGB', (W * S, H * S), '#191713')
d = ImageDraw.Draw(im)
R = lambda x0, y0, x1, y1, c: d.rectangle([x0 * S, y0 * S, x1 * S, y1 * S], fill=c)
E = lambda x0, y0, x1, y1, c: d.ellipse([x0 * S, y0 * S, x1 * S, y1 * S], fill=c)
P = lambda pts, c: d.polygon([(x * S, y * S) for x, y in pts], fill=c)
INK, CARD, LEAF, TAN, SKY, RAISED, LEAF2 = '#191713', '#fefdfb', '#9bd94a', '#f88a3d', '#0891c9', '#ece9e1', '#8ccb3e'

R(0, 0, W, H, SKY)
E(540, 90, 720, 270, TAN)
for x, y, r in [(110, 170, 48), (250, 120, 34), (300, 200, 52)]:
    E(x - r, y - r * 0.6, x + r * 1.6, y + r * 0.6, CARD)
P([(40, 470), (760, 470), (840, 900), (-40, 900)], INK)
P([(90, 470), (710, 470), (780, 640), (20, 640)], RAISED)
for i in range(7):
    x = 100 + i * 88
    R(x, 500, x + 62, 540, [TAN, LEAF, CARD][i % 3])
    R(x + 10, 556, x + 72, 596, [LEAF, CARD, TAN][i % 3])
for x in (70, 730):
    R(x - 8, 250, x + 8, 470, INK)
    R(x - 52, 205, x + 52, 262, INK)
    for k in range(4):
        E(x - 44 + k * 24, 214, x - 24 + k * 24, 246, CARD)
R(0, 640, W, H, LEAF)
for i in range(6):
    R(0, 660 + i * 56, W, 660 + i * 56 + 28, LEAF2)
d.rectangle([140 * S, 700 * S, 660 * S, 960 * S], outline=CARD, width=8)
d.line([140 * S, 830 * S, 660 * S, 830 * S], fill=CARD, width=8)
d.ellipse([340 * S, 770 * S, 460 * S, 890 * S], outline=CARD, width=8)
E(380, 810, 420, 850, CARD)
im.resize((W, H), Image.LANCZOS).save('demo-event-thumbnail.png', optimize=True)
