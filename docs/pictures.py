"""Draws the pictures of the README, each for a dark and a light page: python docs/pictures.py

Each feature of the backend has the same colour in every picture of the architecture.
"""

from base64 import b64encode
from pathlib import Path

AIR = 28  # Above and below every picture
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
    say = [(0, 150, "grey", "Remind me to"), (158, 150, "tasks", "wash my bike"), (316, 172, "reminders", "on Sunday at 3")]
    form = [(0, "tasks", "title", "Wash Bike"), (300, "ai", "group", "Bike"), (600, "reminders", "remind", "Sunday 15:00")]
    out = text(0, 46, "Done", "h", "start") + text(0, 86, "Say it, and it becomes a task.", "p", "start")
    out += text(0, 168, "You say", "s", "start") + text(0, 324, "The backend answers", "s", "start")
    for x, w, fill, words in say:
        out += rect(x, 184, w, 52, fill, 6) + text(x + w / 2, 216, words, "t")
    # The label stands left of the lines.
    for start, end in ((204, 170), (262, 430), (402, 730)):
        out += arrow(f"M{start},246C{start},292 {end},280 {end},330", kind="go flow")
    for x, fill, name, value in form:
        out += rect(x, 342, 260, 88, fill, 6) + text(x + 22, 374, name, "m", "start") + text(x + 22, 406, value, "v", "start")
    return 430, out


def download():
    """One large button."""
    out = rect(0, 0, 860, 112, "frame", 16) + rect(28, 24, 64, 64, "reminders", 16)
    out += '<path class="sign" d="M60,40V62M50,53L60,63L70,53M46,72H74"/>'
    out += text(120, 52, "Download Done for Android", "v", "start") + text(120, 78, "27 MB, for Android 8 or newer", "p2", "start")
    return 112, out + rect(690, 32, 142, 48, "reminders", 24) + text(761, 62, "Done.apk", "c")


def architecture():
    out = rect(212, 0, 436, 500, "frame", 16) + text(430, 40, "One FastAPI server")
    out += block(0, 165, 136, 150, "grey", "Phone app", "React Native", "works offline")
    out += block(240, 72, 164, 104, "users", "users", "login, sessions, keys")
    out += block(456, 72, 164, 104, "tasks", "tasks", "save and sync")
    out += block(240, 236, 164, 104, "ai", "ai", "words to tasks")
    out += block(456, 236, 164, 104, "reminders", "reminders", "when to ring")
    out += block(240, 396, 380, 76, "grey", "core", "settings, database, security, errors")
    out += block(724, 72, 136, 104, "data", "PostgreSQL", "one database")
    out += block(724, 236, 136, 104, "grey", "Gemini API", "the AI model")
    out += arrow("M144,240H204", True) + text(174, 226, "JSON", "m")
    out += arrow("M448,124H412") + arrow("M538,184V228", True) + arrow("M412,288H448") + arrow("M410,230L450,182")
    out += arrow("M656,124H716", True) + arrow("M656,288H716", True)
    out += rect(0, 532, 860, 64, "grey", 10) + text(24, 570, "One way in", "b", "start")
    return 596, out + text(836, 570, "The phone never talks to the database or to Gemini, only to the server.", "p2", "end")


def screens():
    """The top of three pages, large enough to read. The files are part of the picture, since GitHub loads nothing else."""
    pages = [("app-tasks", "Your day", "what is due today"), ("app-create", "Check it", "before it is saved"),
             ("app-dashboard", "Your progress", "sorted by priority")]
    out = '<defs><clipPath id="phone"><path d="M20,440V118a18,18 0 0 1 18,-18H234a18,18 0 0 1 18,18V440Z"/></clipPath></defs>'
    for i, (file, title, what) in enumerate(pages):
        data = b64encode((OUT / f"{file}.png").read_bytes()).decode()
        out += f'<g transform="translate({i * 294},0)">' + rect(0, 0, 272, 440, "frame", 16)
        out += text(136, 42, title) + text(136, 66, what, "s")
        out += f'<image x="20" y="100" width="232" height="510" href="data:image/png;base64,{data}" clip-path="url(#phone)"/>'
        out += '<path class="go" d="M20,440V118a18,18 0 0 1 18,-18H234a18,18 0 0 1 18,18V440"/></g>'
    return 440, out


def modular():
    """Three ways to build it, and what Done needs from them."""
    colours = ["users", "tasks", "ai", "reminders"]
    heap = rect(0, 0, 200, 142, "grey", 10)
    for (x, y), colour in zip([(13, 12), (75, 24), (33, 66), (103, 74)], colours):
        heap += rect(x, y, 84, 56, colour, 6, 'opacity=".92"')
    heap += '<path class="tangle" d="M33,32C153,8 53,118 173,118M27,112C93,8 133,138 169,36M59,20C23,98 183,48 123,124"/>'
    tidy = rect(0, 0, 200, 142, "grey", 10) + rect(10, 114, 180, 18, "line", 5)
    many = '<path class="go" d="M80,31H120M80,111H120M40,62V80M160,62V80M75,58L125,84M125,58L75,84"/>'
    for i, colour in enumerate(colours):
        tidy += rect(10 + i % 2 * 94, 10 + i // 2 * 52, 86, 44, colour, 6)
        x, y = i % 2 * 120, i // 2 * 80
        many += rect(x, y, 80, 62, "grey", 10) + rect(x + 8, y + 8, 64, 28, colour, 5) + rect(x + 24, y + 43, 32, 11, "data", 5)
    out = rect(438, 0, 208, 500, "frame", 14)
    for x, name, drawing in ((222, "Simple monolith", heap), (442, "Modular monolith", tidy), (660, "Microservices", many)):
        out += text(x + 100, 38, name) + f'<g transform="translate({x + 14},62) scale(.86)">{drawing}</g>'
    out += text(0, 38, "What Done needs", "b", "start")
    needs = [("Easy to run", "one developer", ["one server", "one server", "four servers"], "110"),
             ("Saved together", "task and reminder", ["one step", "one step", "needs extra code"], "110"),
             ("Clear borders", "between features", ["none", "checked by a test", "separate servers"], "011"),
             ("Room to grow", "if one gets busy", ["hard to split", "ready to split", "already split"], "011")]
    for r, (need, detail, answers, good) in enumerate(needs):
        y = 216 + r * 68
        out += text(0, y + 24, need, "c", "start") + text(0, y + 44, detail, "s", "start")
        for i, answer in enumerate(answers):
            x = (230, 450, 668)[i]
            out += rect(x, y, 184, 54, "reminders" if good[i] == "1" else "data", 6) + text(x + 92, y + 33, answer, "p2")
    return 500, out


def request_path():
    """The same task on its way, from top to bottom."""
    stations = [("Router", "receives the request", "POST /tasks/sync", "tasks"),
                ("Schema", "checks every field", "title: text, not too long", "tasks"),
                ("Service", "applies the rules", "is this change newer?", "tasks"),
                ("Repository", "writes the SQL", "INSERT ... ON CONFLICT UPDATE", "tasks"),
                ("PostgreSQL", "keeps the task", "Wash Bike, change 8", "data")]
    out = ""
    for i, (name, job, example, fill) in enumerate(stations):
        y = i * 92
        out += rect(0, y, 860, 64, "frame", 10) + rect(0, y, 190, 64, fill, 10)
        out += text(24, y + 38, name, "b", "start") + text(222, y + 38, job, "p2", "start") + text(836, y + 38, example, "t2", "end")
        if i < 4:
            out += arrow(f"M95,{y + 68}V{y + 86}")
    return 432, out


def ways_in():
    lanes = [("Speak", "Gemini listens", "AAC sound, 16 kHz, mono", "grey"),
             ("Speak", "the phone listens", "only the text", "grey"),
             ("Type", "with the keyboard", "only the text", "grey")]
    out = block(500, 0, 150, 288, "ai", "ai", "asks Gemini once", "for everything")
    for i, (name, how, sent, fill) in enumerate(lanes):
        y = i * 104
        out += block(0, y, 190, 80, fill, name, how) + arrow(f"M198,{y + 40}H490") + text(344, y + 28, sent, "s")
    out += arrow("M658,144H696") + block(706, 74, 154, 140, "tasks", "tasks", "you check them,", "then they are saved")
    out += rect(0, 328, 860, 64, "grey", 10) + text(24, 366, "No Gemini key?", "b", "start")
    return 392, out + text(836, 366, "A small parser on the phone makes the task. It uses no tokens.", "p2", "end")



def fallback():
    """All models of the first key are used up, so the second key answers."""
    models = ["3.5 Flash-Lite", "3.6 Flash", "3.1 Flash-Lite"]
    cells = [[("limit reached", "data")] * 3, [("answers", "reminders"), ("not needed", "grey"), ("not needed", "grey")]]
    out = "".join(text(177 + i * 180, 16, m, "s") for i, m in enumerate(models))
    for r, row in enumerate(cells):
        out += text(0, 72 + r * 112, f"Key {r + 1}", "b", "start")
        for i, (words, fill) in enumerate(row):
            out += rect(106 + i * 180, 36 + r * 112, 142, 62, fill, 6) + text(177 + i * 180, 72 + r * 112, words, "p2" if fill != "grey" else "s")
    out += arrow("M254,67H280") + arrow("M434,67H460")
    out += arrow("M537,104C537,126 520,123 490,123H210C186,123 177,126 177,142")
    for i, (number, what) in enumerate([("10 s", "for one try"), ("40 s", "then no new try"), ("60 s", "pause at a limit")]):
        out += text(686, 54 + i * 66, number, "v", "start") + text(746, 53 + i * 66, what, "s", "start")
    cases = [("Limit reached or busy", "next model", "data"), ("Answer not usable", "next model", "ai"),
             ("Key refused", "next key", "users"), ("Nothing left", "a clear message", "grey")]
    for i, (problem, then, fill) in enumerate(cases):
        out += block(i * 220, 262, 200, 92, fill, problem, then)
    return 354, out


def keys():
    """How to add several keys, and what Done does with them."""
    steps = [("1", "Open", "Settings"), ("2", "Tap", "Gemini API keys"), ("3", "Tap", "Add API key"), ("4", "Paste and save,", "once for each key")]
    out = ""
    for i, (number, a, b) in enumerate(steps):
        out += rect(i * 220, 0, 200, 112, "users") + text(i * 220 + 100, 38, number, "v") + text(i * 220 + 100, 66, a, "s") + text(i * 220 + 100, 88, b, "c")
        if i < 3:
            out += arrow(f"M{i * 220 + 202},56H{i * 220 + 217}")
    out += rect(0, 144, 860, 128, "frame", 14)
    for i, (end, state, fill) in enumerate([("7Kd2", "Valid", "reminders"), ("x9Qa", "Standby", "grey")]):
        y = 160 + i * 52
        out += text(24, y + 27, f"API key {i + 1}", "b", "start") + text(150, y + 27, "\u2022" * 8 + end, "m", "start")
        out += rect(716, y, 120, 42, fill, 21) + text(776, y + 27, state, "p2")
    facts = [("From top to bottom", "the next key only when", "the first one can't answer"), ("Hidden and encrypted", "on the phone", "and on the server"),
             ("One limit per project", "a second key of the same", "Google project is a spare")]
    for i, (name, *lines) in enumerate(facts):
        out += block(i * 295, 304, 270, 112, "frame", name, *lines)
    return 416, out


def routing():
    """Which model is asked first, and how long it may think."""
    out = ""
    rows = [("Which model first?", [("Automatic", "the fastest one", "tasks"), ("Your choice", "the one from Settings", "users")]),
            ("How much thinking?", [("Low latency", "minimal, fewer tokens", "reminders"), ("Best accuracy", "medium, more tokens", "ai")])]
    for i, (question, answers) in enumerate(rows):
        y = i * 112
        out += rect(0, y, 860, 92, "frame", 12) + text(28, y + 52, question, "b", "start")
        for k, (name, what, fill) in enumerate(answers):
            out += block(268 + k * 294, y + 12, 282, 68, fill, name, what)
    return 204, out


def tokens():
    jobs = [("write down", "users"), ("title", "tasks"), ("group", "ai"), ("reminder", "reminders")]
    out = text(0, 40, "Step by step", "b", "start") + text(0, 130, "Done", "b", "start")
    for i, (job, fill) in enumerate(jobs):
        out += rect(150 + i * 148, 4, 128, 60, "grey", 8) + text(214 + i * 148, 39, job, "p2")
        out += rect(150 + i * 143, 94, 143, 60, fill, 0) + text(221 + i * 143, 129, job, "p2")
    out += text(860, 40, "4 requests", "p2", "end") + text(860, 130, "1 request", "k", "end")
    ideas = [("Little thinking", "minimal, unless you", "want best accuracy"), ("Short lists", "open tasks as number", "and title, nothing else"),
             ("No chat history", "every request", "stands alone"), ("Fixed form", "JSON fields,", "no extra sentences"),
             ("Code does the rest", "sync, search and", "statistics without AI"), ("One try each", "no endless", "retries")]
    for i, (name, *lines) in enumerate(ideas):
        out += block(i % 3 * 295, 210 + i // 3 * 134, 270, 112, "frame", name, *lines)
    out += block(0, 490, 418, 92, "reminders", "Free to start", "your own free Gemini key, no shared bill")
    return 582, out + block(442, 490, 418, 92, "tasks", "Works without AI too", "a small parser on the phone makes the task")


def size():
    parts = [("React Native and Android libraries", 19.7, "tasks"), ("Android code", 3.7, "users"),
             ("the app itself", 1.9, "reminders"), ("pictures and the rest", 1.8, "ai")]
    out, x = "", 0
    for i, (name, mb, fill) in enumerate(parts):
        w = mb / 27.1 * 842
        out += rect(round(x, 1), 0, round(w, 1), 70, fill, 6)
        x += w + 6
        out += rect(i % 2 * 440, 100 + i // 2 * 36, 18, 18, fill, 4)
        out += text(30 + i % 2 * 440, 114 + i // 2 * 36, f"{mb} MB", "c", "start") + text(98 + i % 2 * 440, 114 + i // 2 * 36, name, "s", "start")
    ideas = [("One processor type", "only arm64 phones"), ("R8", "removes unused code"), ("Hermes", "ready-made bytecode"),
             ("Drawn icons", "lines, not pictures")]
    for i, (name, what) in enumerate(ideas):
        out += block(i * 220, 204, 200, 92, "frame", name, what)
    return 296, out


def tables():
    """One user, and everything that hangs on it."""
    kids = [("tasks", "tasks", "what to do"), ("sessions", "users", "where logged in"), ("api_keys", "users", "encrypted"),
            ("sync_states", "tasks", "counts changes"), ("email_codes", "users", "codes by email")]
    out = block(320, 0, 220, 84, "users", "users", "one account")
    for i, (name, fill, what) in enumerate(kids):
        x = i * 176
        out += arrow(f"M430,88C430,130 {x + 78},112 {x + 78},156") + block(x, 166, 156, 84, fill, name, what)
    out += arrow("M78,254V292") + block(0, 302, 156, 84, "reminders", "reminders", "when to ring")
    out += rect(176, 302, 684, 84, "frame", 10) + text(204, 350, "Delete the account", "b", "start")
    return 386, out + text(832, 350, "and all of these rows are deleted with it", "p2", "end")



def sync():
    out = ""
    panels = [("1. All the same", 7, 7, 7, ""), ("2. Phone 1 finishes a task", 8, 8, 7, "M52,56C58,36 74,33 92,33"),
              ("3. Phone 2 asks for the news", 8, 8, 8, "M178,33C196,33 212,36 218,56")]
    for i, (title, a, s, b, way) in enumerate(panels):
        fill = [("tasks" if n == 8 else "grey") for n in (a, s, b)]
        part = rect(0, 0, 260, 264, "frame", 14) + '<g transform="translate(-5,18)">'
        part += rect(26, 64, 52, 82, fill[0], 9) + text(52, 113, a, "v")
        part += rect(100, 14, 70, 62, fill[1], 9) + text(135, 53, s, "v")
        part += rect(192, 64, 52, 82, fill[2], 9) + text(218, 113, b, "v")
        part += text(52, 166, "phone 1", "s") + text(135, 96, "server", "s") + text(218, 166, "phone 2", "s")
        part += (arrow(way) if way else "") + "</g>" + text(130, 230, title, "c")
        out += f'<g transform="translate({i * 300},0)">{part}</g>'
    return 264, out


def stack():
    tiles = [("Front end", "React Native, Expo", "TypeScript", "tasks"), ("Back end", "Python, FastAPI", "Pydantic", "users"),
             ("Database", "PostgreSQL", "SQLAlchemy, Alembic", "data"), ("AI", "Gemini API", "three Flash models", "ai"),
             ("Security", "Argon2, JWT", "Fernet encryption", "grey"), ("Quality", "120 automatic tests", "GitHub Actions, Docker", "reminders")]
    out = "".join(block(i % 3 * 295, i // 3 * 136, 270, 112, fill, name, a, b) for i, (name, a, b, fill) in enumerate(tiles))
    return 248, out


def ladder():
    """From the cheapest kind of intelligence to the most expensive one. Done uses the coloured ones."""
    steps = [("Rules and logic", "save, sync, search", "used", "reminders"), ("Classical ML", "no job for it here", "not needed", "grey"),
             ("Small LLM", "understands the words", "used", "ai"), ("AI agents", "too much for a to-do app", "not needed", "grey")]
    out = ""
    for i, (name, what, used, fill) in enumerate(steps):
        x, h = i * 220, 112 + i * 44
        out += rect(x, 244 - h, 200, h, fill) + text(x + 100, 284 - h, name) + text(x + 100, 307 - h, what, "s")
        out += text(x + 100, 224, used, "c" if used == "used" else "s")
    return 300, out + arrow("M0,272H852") + text(0, 298, "cheap and exact", "s", "start") + text(860, 298, "costly and harder to control", "s", "end")


def intent():
    """Who does which job: the LLM or plain code."""
    jobs = ["Understand", "Save", "Change", "Delete", "Remind", "Search"]
    out = text(0, 84, "First idea", "b", "start") + text(0, 168, "Done today", "b", "start")
    for i, job in enumerate(jobs):
        x = 140 + i * 122
        out += text(x + 55, 20, job, "p2") + rect(x, 48, 110, 60, "ai", 6) + text(x + 55, 84, "LLM", "c")
        out += rect(x, 132, 110, 60, "reminders" if i else "ai", 6) + text(x + 55, 168, "code" if i else "LLM", "c")
    return 192, out


def supabase():
    """What Supabase could do, and what it does here."""
    out = text(0, 90, "Supabase offers", "b", "start") + text(0, 190, "Done uses", "b", "start")
    for i, (job, mine, fill) in enumerate([("Login", "my own FastAPI", "users"), ("API", "my own FastAPI", "users"),
                                           ("Database", "Supabase", "data")]):
        x = 176 + i * 232
        out += text(x + 110, 20, job) + rect(x, 48, 220, 72, "grey") + text(x + 110, 90, "ready-made", "p2")
        out += rect(x, 148, 220, 72, fill) + text(x + 110, 190, mine, "c")
    reasons = [("My own rules", "for login and API"), ("Free to start", "and nothing to run"), ("Easy to move", "normal PostgreSQL"),
               ("Closed tables", "only the backend reads")]
    for i, (name, what) in enumerate(reasons):
        out += block(i * 220, 260, 200, 92, "frame", name, what)
    return 352, out


def roadmap():
    steps = [("Ready", "Docker", "server and database", "start with one command", "reminders"),
             ("Online", "Vercel", "the server, with", "the database on Supabase", "tasks"),
             ("Later", "Kubernetes", "several servers, from about", "10,000 users a day", "grey")]
    out = ""
    for i, (when, name, a, b, fill) in enumerate(steps):
        out += text(i * 305 + 125, 16, when, "s") + block(i * 305, 36, 250, 124, fill, name, a, b)
        if i < 2:
            out += arrow(f"M{i * 305 + 258},98H{i * 305 + 297}")
    return 160, out


def run():
    steps = [("1", "Install", "Docker"), ("2", "In backend, copy", ".env.example to .env"), ("3", "Fill in", "the two secrets"), ("4", "Start it with", "the command below")]
    out = ""
    for i, (number, a, b) in enumerate(steps):
        out += rect(i * 220, 0, 200, 112, "reminders") + text(i * 220 + 100, 38, number, "v") + text(i * 220 + 100, 66, a, "s") + text(i * 220 + 100, 88, b, "c")
        if i < 3:
            out += arrow(f"M{i * 220 + 202},56H{i * 220 + 217}")
    out += rect(0, 144, 860, 64, "grey", 10) + text(24, 182, "Then try every request", "b", "start")
    return 208, out + text(836, 182, "http://localhost:8000/docs", "t2", "end")


# The bars that open a section: name, what is inside, colour
BARS = {
    "phone": ("Phone app", "what its 27 MB consist of", "grey"),
    "ai": ("ai", "from voice or text to a task", "ai"),
    "tasks": ("tasks", "from the phone into the database", "tasks"),
    "postgres": ("PostgreSQL", "the tables", "data"),
    "json": ("JSON", "all requests of the API", "grey"),
    "code": ("In the code", "all techniques, and where they are", "ai"),
    "build": ("Build the app", "for a phone or the emulator", "tasks"),
    "tests": ("Without Docker", "run the tests or the server", "users"),
}


def bar(name, what, fill):
    return 60, rect(0, 0, 860, 60, "frame", 10) + rect(0, 0, 190, 60, fill, 10) + text(95, 36, name) + text(222, 36, what, "p2", "start")


def page(name, alt, picture, air=AIR):
    height, body = picture()
    for theme, c in THEMES.items():
        fills = "".join(f".{k}{{fill:{c[k]}}}" for k in ("frame", "grey", "users", "tasks", "reminders", "ai", "data", "line"))
        style = f"""
{fills}
text{{fill:{c['ink']};font:15px {SANS}}}
.h{{font-size:46px;font-weight:600}}.p{{font-size:19px;fill:{c['soft']}}}.p2{{font-size:15px}}
.b{{font-size:17px;font-weight:600}}.v{{font-size:21px;font-weight:600}}.c{{font-weight:600;font-size:14px}}.k{{fill:{c['mark']};font-weight:600}}
.s{{fill:{c['soft']};font-size:14px}}.m{{font:13px {MONO};fill:{c['soft']}}}.t{{font:16px {MONO}}}.t2{{font:14px {MONO};fill:{c['soft']}}}
.go{{fill:none;stroke:{c['line']};stroke-width:1.6}}.tangle{{fill:none;stroke:{c['ink']};stroke-width:1.5;opacity:.65}}
.sign{{fill:none;stroke:{c['ink']};stroke-width:3;stroke-linecap:round;stroke-linejoin:round}}
.flow{{stroke-dasharray:5 5;animation:flow 1.2s linear infinite}}@keyframes flow{{to{{stroke-dashoffset:-20}}}}
@media(prefers-reduced-motion:reduce){{*{{animation:none!important}}}}"""
        tip = f'<defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1,1L9,5L1,9" fill="none" stroke="{c["line"]}" stroke-width="1.8"/></marker></defs>'
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 {-air} 860 {height + 2 * air}" role="img" aria-label="{alt}">'
               f"<style>{style}\n</style>{tip}{body}</svg>\n")
        (OUT / f"{name}-{theme}.svg").write_text(svg, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    page("hero", "Remind me to wash my bike on Sunday at 3 becomes a task with a title, a group and a reminder", hero)
    page("screens", "Three pages of the app: tasks, checking a new task, and the dashboard", screens)
    page("architecture", "A phone app, one FastAPI server with four features, PostgreSQL and the Gemini API", architecture)
    page("modular", "Only the modular monolith gives all four things that Done needs", modular)
    page("request", "One task on its way through router, schema, service and repository to PostgreSQL", request_path)
    page("fallback", "Each API key and model is tried at most once", fallback)
    page("ways", "Speech or text goes to Gemini in one request and comes back as tasks", ways_in)
    page("routing", "Automatic starts with the fastest model, and low latency means minimal thinking", routing)
    page("tokens", "One request instead of four, and six ways to save tokens", tokens)
    page("size", "What the 27 MB of the app consist of, and four ways to keep it small", size)
    page("tables", "Tasks, reminders, sessions, keys, sync states and email codes belong to one user", tables)
    page("sync", "Every change gets a number, and a phone asks only for what is new", sync)
    page("download", "Download Done for Android", download)
    page("stack", "Front end, back end, database, AI, security and quality", stack)
    page("ladder", "Done uses rules and a small LLM, but no classical machine learning and no agents", ladder)
    page("intent", "The LLM only understands the words, and code does all other jobs", intent)
    page("keys", "Four steps to add a Gemini key, and how Done uses several of them", keys)
    page("supabase", "Login and API are my own FastAPI code, and only the database is Supabase", supabase)
    page("roadmap", "Docker is ready, Vercel is online, Kubernetes comes with many users", roadmap)
    page("run", "Four steps to start the server and its database with Docker", run)
    for key, (name, what, fill) in BARS.items():
        page(f"bar-{key}", f"{name}: {what}", lambda: bar(name, what, fill), air=2)
