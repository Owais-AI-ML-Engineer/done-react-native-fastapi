"""Draws the pictures of the README, each for a dark and a light page: python docs/pictures.py

In the two pictures of the architecture, each feature of the backend has its own colour.
"""

from pathlib import Path

OUT = Path(__file__).parent / "images"
THEMES = {
    "dark": dict(ink="#f0f3f6", soft="#b3bcc6", line="#6e7883", frame="#151a21", grey="#21262d", users="#3b2a4d",
                 tasks="#1d3b53", reminders="#1d4438", ai="#4c3a1c", data="#4d2830", mark="#ffb454"),
    "light": dict(ink="#14181d", soft="#4b545e", line="#8a939d", frame="#f4f6f8", grey="#e3e7eb", users="#ead9f7",
                  tasks="#d3e6f8", reminders="#d2efdf", ai="#f8e6bd", data="#fbd9dc", mark="#b35300"),
}
SANS = '-apple-system,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif'
MONO = 'ui-monospace,SFMono-Regular,Consolas,"DejaVu Sans Mono",monospace'


def rect(x, y, w, h, fill, r=8, more=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" class="{fill}" {more}/>'


def text(x, y, words, kind="b", anchor="middle"):
    return f'<text x="{x}" y="{y}" class="{kind}" text-anchor="{anchor}">{words}</text>'


def block(x, y, w, h, fill, name, *lines):
    """A box with a name and small lines, in its middle."""
    top = y + h / 2 - 10 * len(lines) + 6
    small = "".join(text(x + w / 2, top + 21 * i, line, "s") for i, line in enumerate(lines, 1))
    return rect(x, y, w, h, fill) + text(x + w / 2, top, name) + small


def arrow(path, both=False, kind="go"):
    start = 'marker-start="url(#tip)"' if both else ""
    return f'<path d="{path}" class="{kind}" marker-end="url(#tip)" {start}/>'


def hero():
    say = [(0, 150, "grey", "Remind me to"), (154, 150, "tasks", "wash my bike"), (308, 172, "reminders", "on Sunday at 3")]
    form = [(0, "tasks", "title", "Wash Bike"), (294, "ai", "group", "Bike"), (588, "reminders", "remind", "Sunday 15:00")]
    out = text(0, 48, "Done", "h", "start") + text(0, 82, "Say it, and it becomes a task.", "p", "start")
    out += text(0, 134, "You say", "s", "start") + text(0, 246, "The backend answers", "s", "start")
    for x, w, fill, words in say:
        out += rect(x, 146, w, 46, fill, 5) + text(x + w / 2, 175, words, "t")
    # The label stands left of the lines.
    for start, end in ((200, 160), (258, 430), (394, 724)):
        out += arrow(f"M{start},198C{start},236 {end},214 {end},254", kind="go flow")
    for x, fill, name, value in form:
        out += rect(x, 262, 272, 74, fill, 5) + text(x + 18, 289, name, "m", "start") + text(x + 18, 318, value, "v", "start")
    return 340, out


def architecture():
    out = rect(222, 0, 396, 400, "frame", 14) + text(420, 30, "One FastAPI server")
    out += block(0, 120, 146, 150, "grey", "Phone app", "React Native", "works offline")
    out += block(242, 50, 156, 90, "users", "users", "login, sessions, keys")
    out += block(442, 50, 156, 90, "tasks", "tasks", "save and sync")
    out += block(242, 192, 156, 90, "ai", "ai", "words to tasks")
    out += block(442, 192, 156, 90, "reminders", "reminders", "when to ring")
    out += block(242, 318, 356, 62, "grey", "core", "settings, database, security, errors")
    out += block(704, 45, 156, 100, "data", "PostgreSQL", "one database")
    out += block(704, 187, 156, 100, "grey", "Gemini API", "understands speech")
    out += arrow("M152,195H214", True) + text(184, 184, "JSON", "m")
    out += arrow("M436,95H405") + arrow("M520,146V185", True) + arrow("M404,237H435") + arrow("M401,188L437,146")
    out += arrow("M624,95H696", True) + arrow("M624,237H696", True)
    return 400, out


def modular():
    out = rect(293, 0, 274, 372, "frame", 14)
    colours = ["users", "tasks", "ai", "reminders"]
    # Everything in one heap
    out += text(137, 32, "No borders") + rect(37, 52, 200, 142, "grey", 10)
    heap = [(50, 64), (112, 76), (70, 118), (140, 126)]
    for (x, y), colour in zip(heap, colours):
        out += rect(x, y, 84, 56, colour, 6, 'opacity=".92"')
    out += '<path class="tangle" d="M70,84C190,60 90,170 210,170M64,164C130,60 170,190 206,88M96,72C60,150 220,100 160,176"/>'
    # Done
    out += text(430, 32, "Modular monolith") + rect(330, 52, 200, 142, "grey", 10)
    for i, colour in enumerate(colours):
        out += rect(340 + i % 2 * 94, 62 + i // 2 * 52, 86, 44, colour, 6)
    out += rect(340, 166, 180, 18, "line", 5)
    # Four servers
    out += text(723, 32, "Microservices") + '<path class="go" d="M690,87H756M690,163H756M663,112V138M783,112V138M688,108L758,142M758,108L688,142"/>'
    for i, colour in enumerate(colours):
        x, y = 623 + i % 2 * 120, 56 + i // 2 * 76
        out += rect(x, y, 80, 62, "grey", 10) + rect(x + 8, y + 8, 64, 28, colour, 5) + rect(x + 24, y + 43, 32, 11, "data", 5)
    rows = [
        (137, ["1 program to run", "1 save for everything", "a change can break anything"]),
        (430, ["1 program to run", "1 save for everything", "a test guards the borders"]),
        (723, ["4 programs to run", "saving together is hard", "borders, at a high price"]),
    ]
    for x, lines in rows:
        out += "".join(text(x, 232 + 30 * i, line, "p2") for i, line in enumerate(lines))
    return 372, out + text(430, 346, "Done is built like this", "k")


def request_path():
    steps = [("Router", "router.py", "receives it", "grey"), ("Schema", "schemas.py", "checks every field", "grey"),
             ("Service", "service.py", "applies the rules", "tasks"), ("Repository", "repository.py", "writes the SQL", "grey"),
             ("PostgreSQL", "models.py", "keeps it", "data")]
    out = '<path class="go" d="M8,150H852"/>'
    for i, (name, file, job, fill) in enumerate(steps):
        x = i * 177.5
        out += rect(x, 0, 150, 112, fill) + text(x + 75, 40, name) + text(x + 75, 63, file, "m") + text(x + 75, 89, job, "s")
        out += f'<circle cx="{x + 75}" cy="150" r="5" class="line"/>'
        if i < 4:
            out += arrow(f"M{x + 154},56H{x + 171}")
    return 172, out + '<rect x="0" y="138" width="54" height="24" rx="12" class="dot"/><text x="27" y="155" class="d" text-anchor="middle">task</text>'


def fallback():
    models = ["3.5 Flash-Lite", "3.6 Flash", "3.1 Flash-Lite"]
    cells = [[("busy", "data"), ("answers", "reminders"), ("not needed", "grey")], [("not needed", "grey")] * 3]
    out = "".join(text(166 + i * 152, 18, m, "s") for i, m in enumerate(models))
    for r, row in enumerate(cells):
        out += text(0, 62 + r * 70, f"Key {r + 1}", "b", "start")
        for i, (words, fill) in enumerate(row):
            out += rect(94 + i * 152, 32 + r * 70, 144, 54, fill, 6) + text(166 + i * 152, 65 + r * 70, words, "p2" if fill != "grey" else "s")
    for i, (number, what) in enumerate([("10 s", "for one try"), ("40 s", "then no new try starts"), ("60 s", "pause for a busy model")]):
        out += text(596, 42 + i * 52, number, "v", "start") + text(668, 41 + i * 52, what, "s", "start")
    return 160, out


def sync():
    out = ""
    panels = [("1. All the same", 7, 7, 7, ""), ("2. A task is finished on phone 1", 8, 8, 7, "M52,56C58,36 74,33 92,33"),
              ("3. Phone 2 asks: what is new after 7?", 8, 8, 8, "M178,33C196,33 212,36 218,56")]
    for i, (title, a, s, b, way) in enumerate(panels):
        fill = [("tasks" if n == 8 else "grey") for n in (a, s, b)]
        part = rect(0, 0, 270, 214, "frame", 14)
        part += rect(26, 64, 52, 82, fill[0], 9) + text(52, 113, a, "v")
        part += rect(100, 14, 70, 62, fill[1], 9) + text(135, 53, s, "v")
        part += rect(192, 64, 52, 82, fill[2], 9) + text(218, 113, b, "v")
        part += text(52, 166, "phone 1", "s") + text(135, 96, "server", "s") + text(218, 166, "phone 2", "s")
        part += text(135, 198, title, "c") + (arrow(way) if way else "")
        out += f'<g transform="translate({i * 295},0)">{part}</g>'
    return 214, out


def steps():
    names = [("1", "Start the server", "grey"), ("2", "Build the app", "grey"), ("3", "Add a Gemini key", "users"),
             ("4", "Speak", "ai"), ("5", "Confirm", "reminders")]
    out = ""
    for i, (number, name, fill) in enumerate(names):
        x = i * 174
        notch = f"L{x + 16},36" if i else ""
        out += f'<path class="{fill}" d="M{x},0H{x + 150}L{x + 164},36L{x + 150},72H{x}{notch}Z"/>'
        out += text(x + 84, 30, number, "s") + text(x + 84, 52, name, "c")
    return 72, out


def page(name, alt, picture):
    height, body = picture()
    for theme, c in THEMES.items():
        fills = "".join(f".{k}{{fill:{c[k]}}}" for k in ("frame", "grey", "users", "tasks", "reminders", "ai", "data", "line"))
        style = f"""
{fills}
text{{fill:{c['ink']};font:15px {SANS}}}
.h{{font-size:46px;font-weight:600}}.p{{font-size:19px;fill:{c['soft']}}}.p2{{font-size:15px}}
.b{{font-size:17px;font-weight:600}}.v{{font-size:21px;font-weight:600}}.c{{font-weight:600;font-size:14px}}.k{{fill:{c['mark']};font-weight:600}}
.s{{fill:{c['soft']};font-size:14px}}.m{{font:13px {MONO};fill:{c['soft']}}}.t{{font:16px {MONO}}}
.go{{fill:none;stroke:{c['line']};stroke-width:1.6}}.tangle{{fill:none;stroke:{c['ink']};stroke-width:1.5;opacity:.65}}
.flow{{stroke-dasharray:5 5;animation:flow 1.2s linear infinite}}@keyframes flow{{to{{stroke-dashoffset:-20}}}}
.dot{{fill:{c['mark']};animation:walk 7s ease-in-out infinite}}.d{{fill:{c['frame']};font-size:13px;font-weight:600;animation:walk 7s ease-in-out infinite}}
@keyframes walk{{0%,6%{{transform:translateX(48px)}}22%,28%{{transform:translateX(225px)}}44%,50%{{transform:translateX(403px)}}66%,72%{{transform:translateX(580px)}}88%,100%{{transform:translateX(758px)}}}}
@media(prefers-reduced-motion:reduce){{*{{animation:none!important}}}}"""
        tip = f'<defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1,1L9,5L1,9" fill="none" stroke="{c["line"]}" stroke-width="1.8"/></marker></defs>'
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 860 {height}" role="img" aria-label="{alt}">'
               f"<style>{style}\n</style>{tip}{body}</svg>\n")
        (OUT / f"{name}-{theme}.svg").write_text(svg, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    page("hero", "Remind me to wash my bike on Sunday at 3 becomes a task with a title, a group and a reminder", hero)
    page("architecture", "A phone app, one FastAPI server with four features, PostgreSQL and the Gemini API", architecture)
    page("modular", "A modular monolith between a program without borders and microservices", modular)
    page("request", "A request goes through router, schema, service and repository to PostgreSQL", request_path)
    page("fallback", "Each API key and model is tried at most once", fallback)
    page("sync", "Every change gets a number, and a phone asks only for what is new", sync)
    page("steps", "Start the server, build the app, add a Gemini key, speak, confirm", steps)
