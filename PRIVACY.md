# Privacy policy

Symphony Capture is a browser extension. It takes a screenshot of the page you are on and
files it as a ticket on a Symphony server that you run or have access to.


## What the extension stores

The extension keeps these values in your browser's local extension storage:

- The base URL of your Symphony server.
- Your Symphony API token.
- The repository you last used on each website, so the dialog can choose it again.

Web pages cannot read these values. Only the extension's own pages can. They stay in this
browser profile and are not synced.


## What the extension sends, and where

The extension sends data only to the Symphony server at the base URL you set. Every
request carries your API token as a bearer token, so the server can check it.

When the ticket dialog opens, the extension asks the server for its list of
repositories. No capture data is in that request.

When you click **Send**, it sends:

- The screenshot you took.
- The title and URL of the page.
- The comment you wrote.
- The repository you chose.
- In element mode, the CSS selector of the element.

The extension sends nothing to the developer or to anyone else. It contains no analytics,
no tracking and no advertising. It does not sell or share data.


## Permissions

- **activeTab**: access to the tab you are on, only after you click the extension's
  toolbar icon.
- **scripting**: shows the selection overlay and the ticket dialog on that tab.
- **storage**: keeps the settings listed above.
- **debugger**: captures an element or a whole page beyond the visible area. The extension
  attaches only for the length of one capture, and Chrome shows that it does.


## Contact

Open an issue at <https://github.com/skorokithakis/symphony-webextension/issues>.
