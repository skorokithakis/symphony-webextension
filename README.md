# Symphony Capture

A Chrome extension that turns whatever is on your screen into a
[Symphony](https://github.com/skorokithakis/symphony) ticket. Pick part of a page (or all of
it), write a comment, and the extension files a ticket with the screenshot attached, ready
for the agent.


## Requirements

- Symphony 0.12.0 or later. That is the first release whose `/api/v1` accepts file uploads.
- `webui.api_token` set in Symphony's `config.yaml`.
- If a proxy sits in front of Symphony, it must let unauthenticated `OPTIONS` requests to
  `/api/v1` through with Symphony's CORS headers intact. The browser sends one before every
  API call.


## Installation

The extension is an unlisted item on the Chrome Web Store, so search won't find it.
Install it from its
[store page](https://chromewebstore.google.com/detail/kblloeoafhcchlcfnmelfemfbdlhngmi),
and pin **Symphony Capture** to the toolbar.

To run it from source instead, load it unpacked:

1. Clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the cloned directory.
4. Pin **Symphony Capture** to the toolbar.

There is no build step. To update, pull and click the reload button on the extension's card.


## Configuration

The first time you open the popup, it asks for:

- **Base URL**: the address of your Symphony web UI, for example
  `https://symphony.example.com`. There is no default, so the extension sends nothing
  anywhere until you set it.
- **API token**: the value of `webui.api_token`.

You can change both later from the **Settings** link at the bottom of the popup. They are
kept in this browser profile only, and only the extension's own pages can read them, not
the pages you capture.


## Usage

Click the toolbar icon and choose a mode:

- **Visible area**: what is on screen right now.
- **Select a region**: drag a rectangle over the page.
- **Select an element**: hover to highlight an element, click to capture it. The ticket
  also gets the element's CSS selector.
- **Full page**: the whole document, top to bottom.

Press Escape to cancel a selection.

A dialog then shows the screenshot. Write your comment and choose a repository (the
extension remembers the last one you used on each site). Tick **Start now** if the agent
should begin immediately; otherwise the ticket stays a Draft. Click **Send**, and the
dialog links to the new ticket.

The ticket is titled "Issue on <page title>", and its description has your comment, the
page title and the URL. If your Symphony generates titles automatically, it uses its own
title instead.


## Notes

- After the popup closes, the browser keeps the keyboard focus. Click the page once before
  you press Escape or type in the dialog.
- Chrome shows its "is debugging this browser" bar for a moment during **Select an
  element** and **Full page**. Those modes use the debugger to capture content outside
  the viewport.
- Chrome does not let extensions capture its own pages (`chrome://`, the Web Store).
- Very tall pages, over about 16,000 pixels, may come out cut off.
- If an element sits under a sticky header, the header is in the screenshot.
- If the upload fails, the extension deletes the Draft it created, so no ticket is left
  without a screenshot.


## License

AGPL-3.0-or-later. See [LICENSE](LICENSE).

The bundled font, Atkinson Hyperlegible Next, is under the SIL Open Font License; see
`fonts/OFL.txt`.
