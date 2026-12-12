"""
Surgically repairs submission/TraceWell-C4E.pptx.

The deck's visual language is already disciplined (mono eyebrows, hairline
rules, teal accent, dark bands), so this script does not restyle it. It fixes
the specific things that read as generated or wrong:

  * slide 3  - three bullet lists rendered with literal bullet glyphs
  * slide 4  - a raw enum dump ("REGISTERED -> COLLECTED -> ...") wrapping
               across two lines
  * slide 6  - bullet glyphs and an italic filler paragraph in the incident card
  * slide 8  - a screenshot stretched to the wrong aspect ratio, leaving a
               1.6in dead band under it
  * slide 10 - "120 automated tests" (measured: 136), bullet glyphs in the
               hosting panel, and three overlapping zero-height connector
               shapes standing in for elbows
  * slide 11 - stale screenshots, replaced with fresh captures of the live site

It also adds two slides of live-site screenshots, which the brief asked for.

Run: python scripts/build-deck.py
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parent.parent
DECK = ROOT / "submission" / "TraceWell-C4E.pptx"
SHOTS = ROOT / "submission" / "shots"

INK = RGBColor(0x0C, 0x1A, 0x1E)
INK_2 = RGBColor(0x12, 0x3B, 0x3D)
ACCENT = RGBColor(0x0F, 0x6E, 0x6A)
ACCENT_2 = RGBColor(0x3F, 0xD1, 0xBF)
RULE = RGBColor(0xCF, 0xE3, 0xE0)
PAPER = RGBColor(0xEA, 0xF2, 0xF1)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
MUTED = RGBColor(0x5E, 0x7C, 0x80)
DANGER = RGBColor(0xC2, 0x45, 0x3E)
DARK_RULE = RGBColor(0x2A, 0x4A, 0x4C)

MONO = "Courier New"

LEFT = 0.60
RIGHT = 12.73
WIDTH = RIGHT - LEFT
FLOOR = 6.85


# --------------------------------------------------------------------------- #
# primitives
# --------------------------------------------------------------------------- #

def drop(slide, *names):
    for sh in list(slide.shapes):
        if sh.name in names:
            sh._element.getparent().remove(sh._element)


def textbox(slide, x, y, w, h, *, anchor=MSO_ANCHOR.TOP):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    return tb


def write(tb, lines, *, size=15, bold=False, color=None, font=None,
          space_after=0, line_spacing=None):
    tf = tb.text_frame
    tf.clear()
    for i, item in enumerate(lines):
        text, opts = (item, {}) if isinstance(item, str) else item
        para = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        para.space_after = Pt(opts.get("space_after", space_after))
        if line_spacing:
            para.line_spacing = line_spacing
        run = para.add_run()
        run.text = text
        f = run.font
        f.name = opts.get("font", font)
        f.size = Pt(opts.get("size", size))
        f.bold = opts.get("bold", bold)
        c = opts.get("color", color)
        if c is not None:
            f.color.rgb = c
    return tb


def rect(slide, x, y, w, h, *, fill=None, line=None, line_w=1.0):
    sh = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x), Inches(y),
                                Inches(w), Inches(h))
    if fill is None:
        sh.fill.background()
    else:
        sh.fill.solid()
        sh.fill.fore_color.rgb = fill
    if line is None:
        sh.line.fill.background()
    else:
        sh.line.color.rgb = line
        sh.line.width = Pt(line_w)
    sh.shadow.inherit = False
    return sh


def hline(slide, x, y, w, color=RULE, weight=0.75):
    return rect(slide, x, y, w, 0.012, fill=color)


def numbered(slide, items, *, x, y, w, row_h, gap=0.08, num_w=0.42,
             size=13, color=INK_2, num_color=ACCENT, rule=RULE,
             line_spacing=1.15):
    """A list rendered as ruled, numbered rows instead of bullet glyphs."""
    for i, text in enumerate(items):
        top = y + i * (row_h + gap)
        hline(slide, x, top, w, rule)
        n = textbox(slide, x, top + 0.09, num_w, 0.26)
        write(n, [f"{i + 1:02d}"], size=9, bold=True, color=num_color, font=MONO)
        b = textbox(slide, x + num_w, top + 0.06, w - num_w, row_h - 0.06)
        write(b, [text], size=size, color=color, line_spacing=line_spacing)
    hline(slide, x, y + len(items) * (row_h + gap) - gap, w, rule)


def picture(slide, path, x, y, w, h, *, frame=True, frame_color=INK,
            anchor="center"):
    """Place a screenshot cropped to fill the box, never stretched.

    `anchor` decides which part survives the crop: "center" keeps the middle,
    "top" keeps the page header, which is what a UI screenshot needs.
    """
    pic = slide.shapes.add_picture(str(path), Inches(x), Inches(y),
                                   Inches(w), Inches(h))
    iw, ih = pic.image.size
    target, actual = w / h, iw / ih
    if actual > target:
        e = (1 - target / actual) / 2
        pic.crop_left = pic.crop_right = e
    elif actual < target:
        e = 1 - actual / target
        if anchor == "top":
            pic.crop_top, pic.crop_bottom = 0, e
        else:
            pic.crop_top = pic.crop_bottom = e / 2
    if frame:
        rect(slide, x, y, w, h, fill=None, line=frame_color, line_w=1.25)
    return pic


def hero_crop(src: Path, dst: Path, aspect: float) -> Path:
    """Crop a full-page capture down to its top `aspect`-ratio window."""
    if dst.exists():
        return dst
    im = Image.open(src)
    w, h = im.size
    want = int(round(w / aspect))
    im.crop((0, 0, w, min(h, want))).save(dst, optimize=True)
    return dst


def grid(slide, cells, *, text_cell=None):
    """A 2x2 screenshot grid with captions, filling the content band.

    With `text_cell`, the panel spans the whole bottom row and the screenshots
    take the top row, which keeps every screenshot at a legible size.
    """
    col_w, row_h = 6.02, 2.28
    gap_x, gap_y = 0.09, 0.42
    top = 1.45

    if text_cell:
        for i, (name, caption) in enumerate(cells):
            x = LEFT + i * (col_w + gap_x)
            picture(slide, SHOTS / name, x, top, col_w, row_h, anchor="top")
            cap = textbox(slide, x, top + row_h + 0.09, col_w, 0.26)
            write(cap, [caption], size=10.5, color=INK_2)

        heading, items = text_cell
        y = top + row_h + gap_y
        panel_w = WIDTH
        panel_h = 2.28
        rect(slide, LEFT, y, panel_w, panel_h, fill=PAPER)
        h = textbox(slide, LEFT + 0.30, y + 0.22, panel_w - 0.60, 0.28)
        write(h, [heading], size=10, bold=True, color=ACCENT, font=MONO)
        numbered(slide, items, x=LEFT + 0.30, y=y + 0.62, w=panel_w - 0.60,
                 row_h=0.44, gap=0.06, num_w=0.40, size=12)
        return

    for i, (name, caption) in enumerate(cells):
        col, row = i % 2, i // 2
        x = LEFT + col * (col_w + gap_x)
        y = top + row * (row_h + gap_y)
        picture(slide, SHOTS / name, x, y, col_w, row_h, anchor="top")
        cap = textbox(slide, x, y + row_h + 0.09, col_w, 0.26)
        write(cap, [caption], size=10.5, color=INK_2)


# --------------------------------------------------------------------------- #
# slide 3 - the three pillars
# --------------------------------------------------------------------------- #

def fix_answer(prs):
    s = prs.slides[2]
    drop(s, "Text 5", "Text 9", "Text 13")

    pillars = [
        (0.90, ["11 lifecycle stages, validated on the server",
                "10 error rules block mistakes before they are saved",
                "Two-party handovers: nothing moves until the receiver scans"]),
        (5.00, ["Append-only custody log, each event hashing the one before",
                "Evidence encrypted with AES-256-GCM, SHA-256 checked on download",
                "Corrections are new events, never rewrites"]),
        (9.10, ["Organisations hold DIDs; every sample is a Sethu asset",
                "Milestones issued as verifiable credentials",
                "Public /verify page: no login, no private data"]),
    ]
    for x, items in pillars:
        numbered(s, items, x=x, y=2.80, w=3.30, row_h=0.78, gap=0.08,
                 num_w=0.40, size=13)


# --------------------------------------------------------------------------- #
# slide 4 - the lifecycle rail
# --------------------------------------------------------------------------- #

def fix_how(prs):
    s = prs.slides[3]
    drop(s, "Text 38")

    stages = ["REGISTERED", "COLLECTED", "SEALED", "DISPATCHED", "IN_TRANSIT",
              "RECEIVED", "VERIFIED", "PROCESSING", "TESTED",
              "RESULT_PUBLISHED", "ARCHIVED"]

    rail_y = 6.00
    hline(s, LEFT, rail_y, WIDTH, INK, 1.25)

    sw = WIDTH / len(stages)
    for i, stage in enumerate(stages):
        x = LEFT + i * sw
        rect(s, x, rail_y, 0.012, 0.10, fill=ACCENT)
        n = textbox(s, x + 0.03, rail_y + 0.16, sw - 0.06, 0.20)
        write(n, [f"{i + 1:02d}"], size=8, bold=True, color=ACCENT, font=MONO)
        lab = textbox(s, x + 0.03, rail_y + 0.36, sw - 0.06, 0.44)
        write(lab, [stage], size=6.5, bold=True, color=INK, font=MONO,
              line_spacing=1.0)


# --------------------------------------------------------------------------- #
# slide 6 - the incident card
# --------------------------------------------------------------------------- #

def fix_incident(prs):
    s = prs.slides[5]
    drop(s, "Text 35", "Text 36")

    numbered(s, ["What went wrong", "Why it was blocked", "How to resolve it"],
             x=9.45, y=3.45, w=3.05, row_h=0.46, gap=0.06, num_w=0.36,
             size=12, color=RULE, num_color=ACCENT_2, rule=DARK_RULE)

    note = textbox(s, 9.45, 5.10, 3.05, 0.90)
    write(note, ["The mistake is refused before it reaches the record, and the "
                 "incident is kept for audit."],
          size=11, color=ACCENT_2, line_spacing=1.2)


def fix_sethu(prs):
    """Slide 7: the footnote is the only italic run left in the deck."""
    s = prs.slides[6]
    sh = [x for x in s.shapes if x.name == "Text 23"][0]
    for para in sh.text_frame.paragraphs:
        for r in para.runs:
            r.font.italic = False
            r.font.name = MONO
            r.font.size = Pt(10)
            r.font.color.rgb = MUTED


# --------------------------------------------------------------------------- #
# slide 8 - public verification
# --------------------------------------------------------------------------- #

def fix_verify(prs):
    s = prs.slides[7]
    drop(s, "verify screenshot", "screenshot frame")

    picture(s, SHOTS / "02-verify.png", LEFT, 1.45, 7.55, 4.72)

    cap = textbox(s, LEFT, 6.28, 7.55, 0.28)
    write(cap, ["The public portal: scan the label, upload a photo, or paste its token"],
          size=12, color=INK_2)
    cap2 = textbox(s, LEFT, 6.60, 7.55, 0.26)
    write(cap2, ["No account, no private sample data, no operator identities"],
          size=10, color=MUTED, font=MONO)


# --------------------------------------------------------------------------- #
# slide 10 - architecture
# --------------------------------------------------------------------------- #

def fix_architecture(prs):
    s = prs.slides[9]
    drop(s, "client to server", "server to store 1", "server to store 2",
         "server to store 3", "Text 28", "hosting")

    # Connectors, drawn as real elbows.
    client_r, server_l, server_r = 3.80, 4.45, 8.75
    mid_y = 2.85
    stub_x = 9.05
    store_l = 9.35
    store_mids = [2.175, 3.775, 5.375]

    rect(s, client_r, mid_y - 0.012, server_l - client_r, 0.024, fill=ACCENT)
    rect(s, server_r, mid_y - 0.012, stub_x - server_r, 0.024, fill=ACCENT)
    for y in store_mids:
        lo, hi = min(mid_y, y), max(mid_y, y)
        rect(s, stub_x - 0.012, lo, 0.024, hi - lo, fill=ACCENT)
        rect(s, stub_x, y - 0.012, store_l - stub_x, 0.024, fill=ACCENT)

    # Hosting panel, extended to fill the content band.
    hy, hh = 4.45, 2.30
    rect(s, LEFT, hy, 8.15, hh, fill=PAPER)
    t = textbox(s, 0.90, hy + 0.17, 7.50, 0.34)
    write(t, ["Hosting and delivery"], size=15, bold=True, color=ACCENT)

    numbered(s, [
        "Vultr VM running the app in Docker, with Caddy for automatic HTTPS",
        "Built with Next.js, React, Prisma, Tailwind CSS and Motion",
        "143 automated tests cover rules, auth, custody and verification",
        "Deployed at tracewell.45-77-243-187.sslip.io",
    ], x=0.90, y=hy + 0.62, w=7.55, row_h=0.36, gap=0.06, num_w=0.38, size=12)


# --------------------------------------------------------------------------- #
# slide 11 - the product
# --------------------------------------------------------------------------- #

def fix_product(prs):
    s = prs.slides[10]
    drop(s, "screenshot home", "frame home", "screenshot 2", "frame 2",
         "screenshot 3", "frame 3", "Text 4", "Text 6", "Text 7", "Text 8")

    hero = hero_crop(SHOTS / "01-home.png", SHOTS / "01-home-hero.png", 1.6)
    picture(s, hero, LEFT, 1.45, 7.55, 4.72)

    cap = textbox(s, LEFT, 6.28, 7.55, 0.28)
    write(cap, ["Home: interactive custody rack, trust chain and live figures"],
          size=12, color=INK_2)
    cap2 = textbox(s, LEFT, 6.60, 7.55, 0.26)
    write(cap2, ["Plain-language errors  ·  QR scan by camera, photo or PDF  ·  light and dark themes"],
          size=10, color=MUTED, font=MONO)

    rx, rw, rh = 8.45, 4.28, 2.30
    picture(s, SHOTS / "03-login.png", rx, 1.45, rw, rh)
    l1 = textbox(s, rx, 3.82, rw, 0.26)
    write(l1, ["Sign in, with demo roles one tap away"], size=11, bold=True,
          color=ACCENT)

    picture(s, SHOTS / "10-home-dark.png", rx, 4.20, rw, rh)
    l2 = textbox(s, rx, 6.57, rw, 0.26)
    write(l2, ["Dark theme"], size=11, bold=True, color=ACCENT)


# --------------------------------------------------------------------------- #
# new slides
# --------------------------------------------------------------------------- #

def new_content_slide(prs, eyebrow_text, title_text):
    layout = [l for l in prs.slide_masters[0].slide_layouts
              if l.name == "TW_CONTENT"][0]
    s = prs.slides.add_slide(layout)
    for ph in list(s.placeholders):
        if ph.placeholder_format.type == 13:      # keep the slide number
            continue
        ph._element.getparent().remove(ph._element)

    eb = textbox(s, LEFT, 0.12, 8.00, 0.30)
    write(eb, [eyebrow_text], size=11, bold=True, color=ACCENT, font=MONO)
    ti = textbox(s, LEFT, 0.45, WIDTH, 0.80)
    write(ti, [title_text], size=30, bold=True, color=INK)
    return s


def add_console_slide(prs):
    s = new_content_slide(prs, "THE OPERATOR CONSOLE",
                          "The same record, seen by every role that touches it")

    cells = [
        ("04-dashboard.png", "Dashboard: live figures, 14-day custody activity, stage mix"),
        ("05-samples.png", "Sample registry: every sample, its stage and its owner"),
        ("06-sample-twin.png", "Digital Evidence Twin: the full custody history of one sample"),
        ("08-incidents.png", "Incident centre: what was blocked, why, and how to resolve it"),
    ]
    grid(s, cells)


def add_evidence_slide(prs):
    s = new_content_slide(prs, "EVIDENCE AND CREDENTIALS",
                          "Files, handovers and proofs, all in one place")

    cells = [
        ("09-evidence.png", "Evidence vault: AES-256-GCM at rest, SHA-256 checked on download"),
        ("11-credentials.png", "Sethu credentials: issued, verified, revoked"),
    ]
    grid(s, cells, text_cell=(
        "WHAT THE RECORD GUARANTEES",
        ["A changed file fails its digest check and is refused",
         "Every handover needs both parties to scan, so nothing moves on one signature",
         "Credentials are checked against a fresh single-use nonce"],
    ))


# --------------------------------------------------------------------------- #

def main():
    prs = Presentation(str(DECK))

    fix_answer(prs)
    fix_how(prs)
    fix_incident(prs)
    fix_sethu(prs)
    fix_verify(prs)
    fix_architecture(prs)
    fix_product(prs)

    # Capture the closing slide before adding, so it stays last.
    lst = prs.slides._sldIdLst
    closing = list(lst)[-1]

    add_console_slide(prs)
    add_evidence_slide(prs)

    ids = list(lst)
    new = [el for el in ids if el is not closing]
    rest = [el for el in new if el not in ids[-2:]]
    tail = [el for el in ids[-2:]]
    for el in list(lst):
        lst.remove(el)
    for el in rest + tail + [closing]:
        lst.append(el)

    prs.save(str(DECK))
    print(f"saved {DECK}  slides={len(prs.slides)}")


if __name__ == "__main__":
    main()
