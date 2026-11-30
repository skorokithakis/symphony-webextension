#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright==1.59.0", "pillow>=10"]
# ///
"""Regenerate the Chrome Web Store images from the extension's real UI files.

The dialog, its modules and theme.css are served from this checkout under an invented
origin by Playwright's request router. Every chrome.* call and every Symphony API request
is stubbed, so the shipped files render unchanged without loading a modified copy of the
extension. A browser must be present once: `uv run --with playwright==1.59.0 playwright
install chromium`.

Images go to store/images/ at the store's exact sizes and as 24-bit RGB PNGs (no alpha).
"""

import base64
import io
import json
import mimetypes
from pathlib import Path
from typing import Final
from urllib.parse import unquote, urlparse

from PIL import Image
from playwright.sync_api import Page, Route, sync_playwright

ROOT: Final = Path(__file__).resolve().parent.parent
IMAGES: Final = Path(__file__).resolve().parent / "images"
ORIGIN: Final = "http://symphony.local"
TICKET_ID: Final = "SYM-482"
VIEWPORT: Final = {"width": 1280, "height": 800}

# The region chosen on the sample page, reused as the dialog's captured thumbnail.
SELECTION: Final = (280, 214, 1010, 610)

COMMENT: Final = (
    "When I open a ticket from the board and come back, the sprint filter resets to "
    "\u201cAll sprints\u201d. It should stay on the sprint I picked for the rest of the session."
)

SAMPLE_HTML: Final = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Quarterly planning · Larkfield</title>
<style>
  :root { color-scheme: light; --bg:#f5f6fa; --panel:#ffffff; --line:#e3e5ee; --ink:#1d2233;
    --muted:#6b7285; --accent:#4d38c7; --teal:#0f8b8d; --soft:#eef0f8; }
  * { box-sizing: border-box; }
  html, body { margin:0; width:100%; height:100%; overflow:hidden; background:var(--bg);
    color:var(--ink); font:14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
  .app { display:grid; grid-template-columns:232px 1fr; height:100%; }
  aside { background:#eceef6; border-right:1px solid var(--line); padding:22px 16px;
    display:flex; flex-direction:column; gap:24px; }
  .brand { display:flex; align-items:center; gap:10px; font-size:17px; font-weight:700;
    letter-spacing:-.01em; padding:0 8px; }
  .mark { width:28px; height:28px; border-radius:8px; background:var(--accent); color:#fff;
    display:grid; place-items:center; font-size:14px; font-weight:700; }
  .nav { display:flex; flex-direction:column; gap:2px; }
  .nav a { display:flex; align-items:center; gap:10px; padding:8px; border-radius:8px;
    color:var(--muted); text-decoration:none; font-weight:500; }
  .nav a.active { background:#fff; color:var(--ink); box-shadow:0 1px 2px rgb(20 24 40 / .06); }
  .nav .icon { width:18px; text-align:center; color:#8a90a6; font-size:14px; }
  .section { margin-bottom:8px; padding:0 8px; font-size:11px; font-weight:700;
    letter-spacing:.07em; text-transform:uppercase; color:#8a90a6; }
  .projects { display:flex; flex-direction:column; gap:1px; }
  .projects a { display:flex; align-items:center; gap:9px; padding:7px 8px; border-radius:7px;
    color:var(--muted); text-decoration:none; }
  .dot { width:8px; height:8px; border-radius:50%; background:#aab0c4; flex:none; }
  .projects a.current { color:var(--ink); font-weight:600; }
  .projects a.current .dot { background:var(--teal); }
  .sidefoot { margin-top:auto; border-top:1px solid var(--line); padding:14px 8px 0;
    display:flex; align-items:center; gap:9px; color:var(--muted); font-size:12px; }
  .avatar { width:24px; height:24px; border-radius:50%; background:#d9dceb; display:grid;
    place-items:center; font-size:10px; color:#5d647c; font-weight:700; }
  main { padding:28px 32px; display:flex; flex-direction:column; gap:18px; min-width:0; }
  .crumbs { font-size:12px; color:var(--muted); }
  .title-row { display:flex; align-items:flex-end; justify-content:space-between; gap:16px; }
  h1 { margin:2px 0 4px; font-size:26px; line-height:1.15; letter-spacing:-.02em; }
  .sub { margin:0; color:var(--muted); }
  .btn { border:1px solid var(--line); background:var(--panel); color:var(--ink);
    border-radius:8px; padding:8px 12px; font:600 13px system-ui;
    box-shadow:0 1px 2px rgb(20 24 40 / .05); }
  .btn.primary { background:var(--accent); border-color:var(--accent); color:#fff; }
  .toolbar { display:flex; align-items:center; gap:6px; border-bottom:1px solid var(--line);
    padding-bottom:10px; }
  .tab { padding:6px 10px; border-radius:7px; color:var(--muted); font-weight:500; }
  .tab.active { background:var(--soft); color:var(--ink); }
  .toolbar .spacer { flex:1; }
  .count { color:var(--muted); font-size:12px; }
  .board { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:14px;
    align-items:start; }
  .col { background:#eceef6; border:1px solid #e1e4ee; border-radius:12px; padding:10px;
    display:flex; flex-direction:column; gap:8px; }
  .colhead { display:flex; align-items:center; gap:8px; padding:2px 4px 4px; font-size:12px;
    font-weight:700; letter-spacing:.03em; text-transform:uppercase; color:#5d647c; }
  .colhead .n { margin-left:auto; font-weight:600; color:#8a90a6; }
  .card { background:var(--panel); border:1px solid var(--line); border-radius:9px;
    padding:11px 12px; box-shadow:0 1px 2px rgb(20 24 40 / .04); }
  .card h3 { margin:0 0 4px; font-size:13.5px; line-height:1.35; letter-spacing:-.01em; }
  .card p { margin:0 0 9px; font-size:12px; color:var(--muted); line-height:1.4; }
  .meta { display:flex; align-items:center; gap:6px; }
  .tag { border-radius:999px; padding:2px 8px; font-size:10.5px; font-weight:600; }
  .tag.ui { background:#e8f4f3; color:#0b6f70; }
  .tag.bug { background:#fbe9e6; color:#a3301e; }
  .tag.api { background:#ece8fb; color:#4d38c7; }
  .due { margin-left:auto; font-size:11px; color:#8a90a6; }
  .bar { height:4px; border-radius:2px; background:#e8eaf2; margin-top:10px; overflow:hidden; }
  .bar span { display:block; height:100%; background:var(--teal); }
  .card.done h3 { color:#7b8195; text-decoration:line-through; }
</style>
</head>
<body>
<div class="app">
  <aside>
    <div class="brand"><span class="mark">L</span> Larkfield</div>
    <nav class="nav">
      <a class="active" href="#"><span class="icon">◉</span> Inbox</a>
      <a href="#"><span class="icon">☑</span> My tasks</a>
      <a href="#"><span class="icon">▦</span> Boards</a>
      <a href="#"><span class="icon">▤</span> Reports</a>
    </nav>
    <div>
      <div class="section">Projects</div>
      <div class="projects">
        <a class="current" href="#"><span class="dot"></span> Quarterly planning</a>
        <a href="#"><span class="dot"></span> Design system</a>
        <a href="#"><span class="dot"></span> Mobile app</a>
        <a href="#"><span class="dot"></span> Platform</a>
      </div>
    </div>
    <div class="sidefoot"><span class="avatar">LF</span> Larkfield workspace</div>
  </aside>
  <main>
    <div class="crumbs">Projects / Quarterly planning</div>
    <div class="title-row">
      <div>
        <h1>Quarterly planning</h1>
        <p class="sub">Plan the next quarter across design, platform and mobile.</p>
      </div>
      <div><button class="btn">Share</button> <button class="btn primary">New task</button></div>
    </div>
    <div class="toolbar">
      <span class="tab active">Board</span><span class="tab">List</span><span class="tab">Timeline</span>
      <span class="spacer"></span><span class="count">12 tasks · 3 in progress</span>
    </div>
    <section class="board">
      <div class="col">
        <div class="colhead">To do <span class="n">4</span></div>
        <div class="card"><h3>Audit the export flow</h3><p>Check CSV exports for boards with archived cards.</p><div class="meta"><span class="tag bug">Bug</span><span class="due">Thu</span></div></div>
        <div class="card"><h3>Empty states for search</h3><p>Show suggestions instead of a blank results page.</p><div class="meta"><span class="tag ui">UI</span><span class="due">Fri</span></div></div>
        <div class="card"><h3>Keyboard shortcuts in the board</h3><p>Move focus between columns with the arrow keys.</p><div class="meta"><span class="tag ui">UI</span><span class="due">Next week</span></div><div class="bar"><span style="width:20%"></span></div></div>
      </div>
      <div class="col">
        <div class="colhead">In progress <span class="n">3</span></div>
        <div class="card"><h3>Remember the sprint filter</h3><p>Restore the last selected sprint after opening a task.</p><div class="meta"><span class="tag bug">Bug</span><span class="due">Today</span></div><div class="bar"><span style="width:65%"></span></div></div>
        <div class="card"><h3>Faster board loading</h3><p>Cache column data and render cards in one pass.</p><div class="meta"><span class="tag api">API</span><span class="due">Fri</span></div><div class="bar"><span style="width:45%"></span></div></div>
        <div class="card"><h3>Activity feed summary</h3><p>Group similar updates into a single line.</p><div class="meta"><span class="tag ui">UI</span><span class="due">Mon</span></div></div>
      </div>
      <div class="col">
        <div class="colhead">Done <span class="n">5</span></div>
        <div class="card done"><h3>New project picker</h3><p>Search by name, owner or recent activity.</p><div class="meta"><span class="tag ui">UI</span></div></div>
        <div class="card done"><h3>API pagination</h3><p>Page tickets and comments with stable cursors.</p><div class="meta"><span class="tag api">API</span></div></div>
      </div>
    </section>
  </main>
</div>
</body>
</html>
"""

PROMO_HTML: Final = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Symphony Capture</title>
<link rel="stylesheet" href="/theme.css">
<style>
  html, body { width:440px; height:280px; margin:0; overflow:hidden; background:var(--paper); }
  body { display:grid; place-items:center; font-family:var(--font-text); text-align:center; }
  .tile { display:flex; flex-direction:column; align-items:center; gap:12px; }
  img { width:88px; height:88px; border-radius:20px;
    box-shadow:0 12px 28px -14px color-mix(in srgb, var(--ink) 55%, transparent); }
  h1 { margin:4px 0 0; font:600 30px/1.1 var(--font-text); letter-spacing:-.02em;
    color:var(--ink); }
  p { margin:0; font:400 16px/1.4 var(--font-text); color:var(--ink-2); white-space:nowrap; }
</style>
</head>
<body>
  <div class="tile">
    <img src="/icons/icon-128.png" alt="">
    <h1>Symphony Capture</h1>
    <p>Turn any screen into a Symphony ticket.</p>
  </div>
</body>
</html>
"""

CHROME_STUB: Final = """
(() => {
  const listeners = [];
  const settings = { baseUrl: location.origin, token: "demo-token" };
  const lastRepoByOrigin = { "https://meridian.example": "example/web-app" };
  const store = { settings, lastRepoByOrigin };

  const runtime = {
    onMessage: { addListener(listener) { listeners.push(listener); } },
    sendMessage(message) {
      if (message?.type === "capture-data") {
        return Promise.resolve(window.parent.__captureData ?? { error: "No capture." });
      }
      return Promise.resolve({});
    },
    getURL(path) { return new URL(path, location.origin).href; },
    openOptionsPage() {},
  };

  window.chrome = window.chrome || {};
  window.chrome.runtime = runtime;
  window.chrome.storage = {
    local: {
      async get(key) { return { [key]: store[key] }; },
      async set() {},
    },
  };

  window.__symphonyStartOverlay = (mode) => {
    for (const listener of listeners) listener({ type: "overlay", mode }, {}, () => {});
  };
})();
"""


def serve(route: Route) -> None:
    """Answer the invented origin with the real files, or with the stubbed API."""
    url = urlparse(route.request.url)
    if url.path.startswith("/api/v1/"):
        route.fulfill(status=200, content_type="application/json", body=api_response(url.path))
        return

    if url.path == "/sample.html":
        route.fulfill(status=200, content_type="text/html; charset=utf-8", body=SAMPLE_HTML)
        return
    if url.path == "/promo.html":
        route.fulfill(status=200, content_type="text/html; charset=utf-8", body=PROMO_HTML)
        return

    path = (ROOT / unquote(url.path).lstrip("/")).resolve()
    if path.is_file() and ROOT in path.parents:
        content_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        route.fulfill(status=200, content_type=content_type, body=path.read_bytes())
        return

    route.fulfill(status=404, body="")


def api_response(path: str) -> str:
    """The smallest Symphony API that the dialog's send flow needs."""
    if path == "/api/v1/projects":
        return json.dumps(
            {
                "projects": [
                    {"name": "example/web-app", "repo_url": "example/web-app"},
                    {
                        "name": "example/design-system",
                        "repo_url": "example/design-system",
                    },
                ]
            }
        )
    if path == "/api/v1/tickets":
        return json.dumps({"id": TICKET_ID})
    return "{}"


def write_image(png: bytes, name: str, size: tuple[int, int]) -> None:
    """Store a screenshot exactly as the web store needs it: RGB, fixed dimensions."""
    image = Image.open(io.BytesIO(png)).convert("RGB")
    if image.size != size:
        raise ValueError(f"{name} is {image.size}, expected {size}")
    IMAGES.mkdir(parents=True, exist_ok=True)
    image.save(IMAGES / name, format="PNG", optimize=True)


def image_data_url(png: bytes, box: tuple[int, int, int, int]) -> str:
    """A crop of the page, as the data URL a real capture would hand the dialog."""
    image = Image.open(io.BytesIO(png)).convert("RGB").crop(box)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def render_screenshots(page: Page) -> None:
    print("Rendering the region selection…")
    page.goto(f"{ORIGIN}/sample.html")
    page.wait_for_load_state("networkidle")
    clean = page.screenshot()

    page.add_script_tag(path=str(ROOT / "overlay.js"))
    page.evaluate("window.__symphonyStartOverlay('region')")
    page.wait_for_selector("[data-symphony-overlay]", state="attached")
    page.mouse.move(SELECTION[0], SELECTION[1])
    page.mouse.down()
    page.mouse.move(SELECTION[2], SELECTION[3], steps=8)
    write_image(page.screenshot(), "screenshot-1-region.png", (1280, 800))
    page.mouse.up()

    print("Rendering the ticket dialog…")
    page.evaluate(
        """(data) => {
            window.__captureData = data;
            const frame = document.createElement("iframe");
            frame.src = "/dialog.html#capture-demo";
            frame.style.cssText =
                "position:fixed;inset:0;width:100%;height:100%;border:0;background:transparent;";
            document.documentElement.append(frame);
        }""",
        {
            "origin": "https://meridian.example",
            "imageDataUrl": image_data_url(clean, SELECTION),
            "selector": None,
            "pageTitle": "Quarterly planning · Larkfield",
            "pageUrl": "https://meridian.example/projects/quarterly-planning",
        },
    )

    dialog = page.frame_locator("iframe")
    dialog.locator("#form").wait_for(state="visible")
    dialog.locator("#thumbnail").evaluate("(image) => image.decode()")
    dialog.locator("#project:not([disabled])").wait_for()
    dialog.locator("body").evaluate("async () => { await document.fonts.ready; }")
    dialog.locator("#project").select_option("example/web-app")
    dialog.locator("#comment").fill(COMMENT)
    dialog.locator("#start").check()
    dialog.locator("body").evaluate("() => document.activeElement?.blur()")
    write_image(page.screenshot(), "screenshot-2-dialog.png", (1280, 800))

    print("Rendering the filed result…")
    dialog.locator("#send").click()
    dialog.locator("#filed").wait_for(state="visible")
    heading = dialog.locator("#heading").text_content()
    if heading != "Symphony ticket filed":
        raise ValueError(f"Unexpected result heading: {heading!r}")
    write_image(page.screenshot(), "screenshot-3-filed.png", (1280, 800))


def render_promo(page: Page) -> None:
    print("Rendering the small promo tile…")
    page.set_viewport_size({"width": 440, "height": 280})
    page.goto(f"{ORIGIN}/promo.html")
    page.locator("img").evaluate("(image) => image.decode()")
    page.evaluate("async () => { await document.fonts.ready; }")
    write_image(page.screenshot(), "promo-small.png", (440, 280))


def main() -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        context = browser.new_context(
            viewport=VIEWPORT,
            device_scale_factor=1,
            color_scheme="light",
        )
        context.add_init_script(CHROME_STUB)
        context.route(f"{ORIGIN}/**", serve)

        page = context.new_page()
        render_screenshots(page)
        render_promo(context.new_page())
        browser.close()

    for name in (
        "screenshot-1-region.png",
        "screenshot-2-dialog.png",
        "screenshot-3-filed.png",
        "promo-small.png",
    ):
        image = Image.open(IMAGES / name)
        print(f"{name}: {image.size[0]}x{image.size[1]}, mode {image.mode}")


if __name__ == "__main__":
    main()
