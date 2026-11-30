// Adds the ticket dialog as a full-viewport iframe. The dialog is an extension page, so
// the page's CSS, scripts and key handlers cannot reach it. The iframe lives in a closed
// shadow root with `all: initial` on the host, so the page cannot read or restyle it
// either.

(() => {
  if (window.__symphonyFrameInstalled) return;
  window.__symphonyFrameInstalled = true;

  let host = null;
  let frame = null;

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "show-dialog") show(message.id);
  });

  window.addEventListener("message", (event) => {
    // Anything on the page can post a message, so only the dialog's own window counts.
    if (event.source !== frame?.contentWindow) return;
    if (event.data?.type === "symphony-close") close();
  });

  function close() {
    host?.remove();
    host = null;
    frame = null;
  }

  function show(id) {
    close();
    host = document.createElement("div");
    host.dataset.symphonyDialog = "dialog";
    host.style.setProperty("all", "initial");

    const root = host.attachShadow({ mode: "closed" });
    frame = document.createElement("iframe");
    frame.src = `${chrome.runtime.getURL("dialog.html")}#${encodeURIComponent(id)}`;
    // A page's own stacking contexts can sit above a plain fixed element, so the frame
    // claims the top of the stack as well as the viewport. cssText is a CSSOM write, so a
    // page's style-src cannot block it.
    frame.style.cssText =
      "position: fixed; inset: 0; width: 100%; height: 100%; border: 0; z-index: 2147483647; background: transparent;";
    root.append(frame);
    document.documentElement.append(host);
    // Keys typed in the dialog must go to the extension page, so the frame takes focus as
    // soon as it exists.
    //
    // Nothing may focus the frame after this. dialog.js focuses the comment field once the
    // worker answers its capture-data request, and that answer usually arrives before the
    // frame's load event. A frame.focus() on load then takes the focus back: Chrome
    // focuses the frame's body and drops the comment field that was already focused inside
    // it, so the dialog looks ready but the keystrokes go nowhere.
    frame.focus();
  }
})();
