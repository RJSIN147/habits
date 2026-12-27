"""Draws Biscuit the capybara and the app icons.

Run `python3 scripts/draw-biscuit.py` after changing a shape. It writes the SVGs the app uses, then
uses Chrome to turn them into the images Android needs (set CHROME if yours lives elsewhere).
WebP files need `cwebp` (brew install webp).
"""
import os, subprocess, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SVGS = ROOT / 'assets/biscuit'
IMAGES = ROOT / 'assets/images'
NATIVE = ROOT / 'modules/habits-blocker/android/src/main/res/drawable-nodpi'
CHROME = os.environ.get('CHROME', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')

INK, SUN = '#1B1440', '#FFCB2E'
FUR, DARK, BELLY, ARM = '#C4854F', '#955A33', '#D9A26E', '#AE7241'
MOODS = ('ready', 'focus', 'rest', 'done', 'stop', 'sad')
VIEW = '0 -24 200 224'


def ellipse(x, y, rx, ry, fill): return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}"/>'
def rect(x, y, w, h, r, fill): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"/>'
def line(d, color, width): return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>'


def eyes(mood, blink):
    gap, y, r, out = 37, 58, 7.5, ''
    for side in (-1, 1):
        x = 100 + side * gap
        if mood == 'done':
            out += line(f'M{x - r} {y + 3}q{r} {-r * 1.5} {2 * r} 0', INK, 5)
            continue
        if mood == 'focus' or blink:
            out += line(f'M{x - r} {y - 1}q{r} {r} {2 * r} 0', INK, 4.5)
        else:
            dx, dy = {'ready': (1.5, -1.5), 'rest': (2, 2), 'stop': (0, 1), 'sad': (-side * 1.5, -2)}[mood]
            out += f'<circle cx="{x}" cy="{y}" r="{r + 1.5}" fill="#fff"/><circle cx="{x + dx}" cy="{y + dy}" r="5" fill="{INK}"/>'
            out += f'<circle cx="{x + dx + 1.9}" cy="{y + dy - 2.1}" r="1.7" fill="#fff"/>'
            if mood in ('rest', 'stop'):
                out += f'<path d="M{x - 10} {y}a10 10 0 0 1 20 0z" fill="{FUR}"/>' + line(f'M{x - 9} {y}h18', INK, 3)
        if mood == 'sad':
            out += line(f'M{x - side * (r - 1)} {y - r - 9}L{x + side * (r + 3)} {y - r - 3}', INK, 4)
    if mood == 'sad':
        out += f'<path d="M139 {y + r + 3}q8 11 0 15q-8-4 0-15z" fill="#39A5FF"/>'
    return out


def mouth(mood):
    c = '#2A1408'
    if mood in ('ready', 'done'):
        w = 8 if mood == 'ready' else 12
        return (f'<path d="M{100 - w} 96h{2 * w}q-1 {w * 1.35:.1f} -{w} {w * 1.35:.1f}t-{w}-{w * 1.35:.1f}z" fill="{c}" stroke="{c}" '
                f'stroke-width="3" stroke-linejoin="round"/>' + ellipse(100, 99 + w * .62, w * .5, w * .28, '#FF7B86'))
    if mood in ('focus', 'rest'): return line('M94 99q6 5.4 12 0', c, 4)
    if mood == 'stop': return line('M92 101h16', c, 4.5)
    return line('M92 104q8-8 16 0', c, 4.5)


def arms(mood):
    def pose(kind, k):
        x = 100 + k * 44
        return {
            'up': (f'M{x} 132Q{100 + k * 78} 136 {100 + k * 71} 86', 100 + k * 71, 84, 0),
            'down': (f'M{x} 132Q{100 + k * 64} 150 {100 + k * 57} 174', 100 + k * 57, 176, 180),
            'lap': (f'M{x} 132Q{100 + k * 62} 168 {100 + k * 17} 168', 100 + k * 15, 168, -k * 90),
            'out': (f'M{x} 132Q{100 + k * 60} 140 {100 + k * 80} 118', 100 + k * 82, 116, k * 50),
            'hold': (f'M{x} 132Q{100 + k * 60} 162 {100 + k * 18} 152', 100 + k * 17, 152, -k * 90),
        }[kind]
    kinds = {'ready': ('down', 'up'), 'focus': ('lap',) * 2, 'rest': ('hold',) * 2, 'done': ('up',) * 2,
             'stop': ('out',) * 2, 'sad': ('down',) * 2}[mood]
    out = ''
    for k, kind in zip((-1, 1), kinds):
        d, x, y, turn = pose(kind, k)
        out += line(d, ARM, 18) + f'<g transform="translate({x} {y}) rotate({turn})">' + line('M-5 0v-4M0 0v-6M5 0v-4', DARK, 5) + '</g>'
    if mood == 'rest':
        out += '<path d="M116 138h8a7 7 0 0 1 0 15h-8" fill="none" stroke="#fff" stroke-width="5"/>'
        out += rect(82, 131, 36, 31, 8, '#fff') + rect(82, 140, 36, 9, 0, '#FF5A4E')
        out += line('M92 122q-4-6 0-11M106 122q-4-6 0-11', '#fff', 3.5)
    return out


def head(mood, blink=False):
    return (ellipse(56, 40, 13, 12, DARK) + ellipse(144, 40, 13, 12, DARK) + rect(46, 32, 108, 88, 38, FUR)
            + rect(61, 66, 78, 54, 26, DARK) + ellipse(88, 79, 5, 4, INK) + ellipse(112, 79, 5, 4, INK) + eyes(mood, blink) + mouth(mood))


def orange(dx=0, dy=0):
    return (f'<g transform="translate({dx} {dy})">' + ellipse(100, 18, 18, 17, '#FF9A2E') + ellipse(94, 12, 5, 4, '#FFC27A')
            + line('M100 3q3-6 9-6', '#2C7A3F', 5) + '</g>')


def body():
    return ellipse(72, 188, 19, 11, DARK) + ellipse(128, 188, 19, 11, DARK) + rect(46, 92, 108, 98, 46, FUR) + ellipse(100, 154, 34, 30, BELLY)


def headphones():
    return line('M44 64C44 4 156 4 156 64', INK, 8) + rect(34, 50, 19, 32, 9, SUN) + rect(147, 50, 19, 32, 9, SUN)


def biscuit(mood, blink=False):
    parts = [head(mood, blink), arms(mood)]
    if mood not in ('rest', 'focus'): parts.reverse()
    place = {'sad': (76, 160), 'done': (0, -14)}.get(mood, (0, 0))
    return body() + ''.join(parts) + (headphones() if mood == 'focus' else '') + orange(*place)


def svg(content, view=VIEW, size=''): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}"{size}>{content}</svg>'


def png(content, view, width, height, out):
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / 'page.html'
        page.write_text(f'<body style="margin:0">{svg(content, view, f" width={width} height={height} style=display:block")}</body>')
        subprocess.run([CHROME, '--headless=new', f'--user-data-dir={tmp}/chrome', '--hide-scrollbars', '--default-background-color=00000000',
                        f'--window-size={width},{height}', f'--screenshot={out}', page.as_uri()], check=True, capture_output=True)


SVGS.mkdir(parents=True, exist_ok=True)
NATIVE.mkdir(parents=True, exist_ok=True)
for mood in MOODS:
    (SVGS / f'{mood}.svg').write_text(svg(biscuit(mood)))
    if mood not in ('focus', 'done'):
        (SVGS / f'{mood}-blink.svg').write_text(svg(biscuit(mood, True)))

with tempfile.TemporaryDirectory() as tmp:
    for mood in ('ready', 'focus', 'rest', 'stop'):
        png(biscuit(mood), VIEW, 600, 672, f'{tmp}/{mood}.png')
        subprocess.run(['cwebp', '-quiet', '-q', '88', f'{tmp}/{mood}.png', '-o', str(NATIVE / f'habits_biscuit_{mood}.webp')], check=True)

# Android shows the middle two thirds of the adaptive icon, so its drawing sits in a wider frame.
portrait = body() + head('ready') + orange()
png(f'<rect x="0" y="-40" width="300" height="300" fill="{SUN}"/>' + portrait, '20 -18 160 160', 1024, 1024, IMAGES / 'icon.png')
png(portrait, '-20 -58 240 240', 1024, 1024, IMAGES / 'android-icon-foreground.png')
png(biscuit('ready'), '-22 -32 244 244', 1024, 1024, IMAGES / 'splash-icon.png')
shape = (rect(46, 92, 108, 160, 46, '#fff') + ellipse(56, 40, 13, 12, '#fff') + ellipse(144, 40, 13, 12, '#fff')
         + rect(46, 32, 108, 88, 38, '#fff') + ellipse(100, 16, 18, 15, '#fff'))
holes = (ellipse(63, 58, 7, 7, '#000') + ellipse(137, 58, 7, 7, '#000') + '<rect x="64" y="70" width="72" height="44" rx="22" fill="none" stroke="#000" stroke-width="5"/>'
         + ellipse(88, 82, 5, 4, '#000') + ellipse(112, 82, 5, 4, '#000') + line('M84 31q16-6 32 0', '#000', 4))
png(f'<mask id="m" maskUnits="userSpaceOnUse" x="-40" y="-80" width="300" height="340">{shape}{holes}</mask><rect x="-40" y="-80" width="300" height="340" fill="#fff" mask="url(#m)"/>',
    '-20 -58 240 240', 1024, 1024, IMAGES / 'android-icon-monochrome.png')
