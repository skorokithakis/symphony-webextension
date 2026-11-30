# Chrome Web Store listing

Text to paste into the Developer Dashboard. Build the upload with `./package.sh`.


## Store listing

**Category:** Developer Tools

**Language:** English

**Summary** (manifest description, 132 characters at most):

> Capture a screenshot or page element and file it as a Symphony ticket.

**Description:**

> Symphony Capture turns what is on your screen into a ticket for Symphony, the
> self-hosted web UI that runs your coding agent on tickets.
>
> Click the toolbar icon and choose what to capture:
>
> • Visible area: what is on screen right now.
> • Select a region: drag a rectangle over the page.
> • Select an element: click an element. The ticket also gets its CSS selector.
> • Full page: the whole document, top to bottom.
>
> Write a comment, choose a repository and click Send. The extension creates the ticket
> with the screenshot attached, the page title and URL in the description, and links you
> to it. Tick "Start now" to have the agent begin at once.
>
> Requirements: a Symphony server, version 0.12.0 or later, with an API token. The
> extension does nothing until you enter the server's URL and token.
>
> Privacy: your captures go only to the Symphony server you configure. No analytics, no
> tracking.
>
> Source code: https://github.com/skorokithakis/symphony-webextension

**Homepage URL:** https://github.com/skorokithakis/symphony-webextension

**Support URL:** https://github.com/skorokithakis/symphony-webextension/issues


## Privacy practices

**Single purpose:**

> Capture a screenshot of the current page and file it as a ticket on the user's own
> Symphony server.

**activeTab justification:**

> Gives access to the tab the user is on, only after the user clicks the toolbar icon. The
> extension needs it to read that tab's URL and title for the ticket, to take a screenshot
> of it, and to show the selection overlay on it.

**scripting justification:**

> Injects the selection overlay (to pick a region or an element) and the ticket dialog
> into the tab the user chose to capture. It runs only on that tab and only after the user
> clicks the toolbar icon.

**storage justification:**

> Stores the user's Symphony server URL, API token and the repository last used on each
> site, locally in the browser. Web pages cannot read these values.

**debugger justification:**

> Used only in "Select an element" and "Full page" modes, to call
> Page.captureScreenshot with captureBeyondViewport. That is the only way to capture an
> element or page taller than the visible area in one image. The extension attaches to
> the user's chosen tab for the length of one capture and detaches immediately. Chrome
> shows its "is debugging this browser" bar during that time.

**Remote code:** No, I am not using remote code. All JavaScript is in the package.

**Data usage**, tick:

- Authentication information (the user's Symphony API token, sent only to their server).
- Web history (the URL and title of the captured page).
- Website content (the screenshot and, in element mode, the CSS selector).

Certify all three statements: data is not sold to third parties, not used for purposes
unrelated to the single purpose, and not used to determine creditworthiness or for
lending.

**Privacy policy URL:**
https://github.com/skorokithakis/symphony-webextension/blob/master/PRIVACY.md


## Distribution

**Visibility:** Unlisted

**Regions:** All regions


## Graphic assets

From `store/images/` (made by `store/render_images.py`):

- Screenshots, 1280x800: `screenshot-*.png`
- Small promo tile, 440x280: `promo-small.png`
- Store icon, 128x128: `icons/icon-128.png`
