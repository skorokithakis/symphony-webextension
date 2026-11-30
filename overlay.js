// The selection overlay for the region and element modes, injected on demand. It lives in
// a closed shadow root with `all: initial` on the host, so page styles cannot move it and
// page scripts cannot read it.
//
// The start message is acknowledged at once and the selection arrives later as its own
// message: choosing an area can take minutes, and the service worker must be free to idle
// out in the meantime.

(() => {
  if (window.__symphonyOverlayInstalled) return;
  window.__symphonyOverlayInstalled = true;

  // Symphony's token colours, copied rather than linked: this stylesheet lives in a
  // shadow root on a foreign page, where theme.css is not reachable and its font must not
  // be loaded anyway. The system font is used instead.
  const STYLE = `
    :host {
      --surface: #fcfcfe;
      --rule: #d6d6e4;
      --ink: #17172b;
      --ink-2: #42425a;
      --focus: #4d38c7;
      --scrim: rgb(12 12 26 / 0.45);
      --shadow-1: 0 1px 2px rgb(23 23 43 / 0.07);
    }
    @media (prefers-color-scheme: dark) {
      :host {
        --surface: #1b1b30;
        --rule: #28283e;
        --ink: #dfdfee;
        --ink-2: #ababc2;
        --focus: #b5a6ff;
        --scrim: rgb(0 0 0 / 0.6);
        --shadow-1: 0 1px 2px rgb(0 0 0 / 0.4);
      }
    }
    .layer { position: fixed; inset: 0; z-index: 2147483647; cursor: crosshair; user-select: none; }
    .layer.element { cursor: default; }
    .box, .label, .hint { position: fixed; pointer-events: none; }
    #region { border: 1px solid var(--focus); box-shadow: 0 0 0 100vmax var(--scrim); }
    #highlight {
      border: 2px solid var(--focus);
      border-radius: 3px;
      background: color-mix(in srgb, var(--focus) 14%, transparent);
    }
    .label {
      max-width: 60vw;
      overflow: hidden;
      padding: 3px 7px;
      border: 1px solid var(--rule);
      border-radius: 6px;
      background: var(--surface);
      color: var(--ink);
      box-shadow: var(--shadow-1);
      font: 12px/1.3 system-ui, sans-serif;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .hint {
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      padding: 6px 12px;
      border: 1px solid var(--rule);
      border-radius: 999px;
      background: var(--surface);
      color: var(--ink-2);
      box-shadow: var(--shadow-1);
      font: 12px/1.3 system-ui, sans-serif;
      white-space: nowrap;
    }
  `;
  // Below this a drag is a stray click rather than a selection.
  const MINIMUM = 3;
  let busy = false;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "overlay") return;
    if (busy) {
      sendResponse({ error: "A selection is already in progress on this page." });
      return;
    }
    busy = true;
    start(message.mode);
    sendResponse({});
  });

  function start(mode) {
    const host = document.createElement("div");
    host.dataset.symphonyOverlay = "";
    host.style.setProperty("all", "initial");
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `
      <style>${STYLE}</style>
      <div class="layer${mode === "element" ? " element" : ""}" tabindex="-1">
        <div id="hint" class="hint">${mode === "region" ? "Drag to select an area · Esc to cancel" : "Click an element · Esc to cancel"}</div>
        <div id="region" class="box"></div>
        <div id="highlight" class="box" hidden></div>
        <div id="label" class="label" hidden></div>
        <div id="size" class="label" hidden></div>
      </div>
    `;

    const layer = root.querySelector(".layer");
    const region = root.getElementById("region");
    const highlightBox = root.getElementById("highlight");
    const label = root.getElementById("label");
    const sizeBox = root.getElementById("size");

    let startPoint = null;
    let done = false;

    function finish(result) {
      if (done) return;
      done = true;
      busy = false;
      window.removeEventListener("keydown", onKeyDown, true);
      host.remove();
      if (!result) return;
      // Two frames so the page has been painted without the overlay before the worker
      // takes the screenshot; one can start before the removal reaches the compositor.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => chrome.runtime.sendMessage({ type: "selection", mode, ...result })),
      );
    }

    function onKeyDown(event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      finish(null);
    }

    function clamp(value, maximum) {
      return Math.min(Math.max(value, 0), maximum);
    }

    function draw(clientX, clientY) {
      const left = clamp(Math.min(startPoint.x, clientX), window.innerWidth);
      const top = clamp(Math.min(startPoint.y, clientY), window.innerHeight);
      const right = clamp(Math.max(startPoint.x, clientX), window.innerWidth);
      const bottom = clamp(Math.max(startPoint.y, clientY), window.innerHeight);
      region.style.left = `${left}px`;
      region.style.top = `${top}px`;
      region.style.width = `${right - left}px`;
      region.style.height = `${bottom - top}px`;
      // The size pill sits just outside the corner, and leaves with the overlay before the
      // screenshot is taken.
      sizeBox.hidden = false;
      sizeBox.textContent = `${Math.round(right - left)} × ${Math.round(bottom - top)}`;
      sizeBox.style.left = `${Math.min(right + 8, window.innerWidth - 72)}px`;
      sizeBox.style.top = `${Math.min(bottom + 8, window.innerHeight - 28)}px`;
      return { x: left, y: top, width: right - left, height: bottom - top };
    }

    // The overlay is the topmost thing in the viewport, so elementsFromPoint returns it
    // first and the page underneath after it.
    const elementAt = (clientX, clientY) =>
      document.elementsFromPoint(clientX, clientY).find((element) => element !== host) ?? null;

    function highlightAt(clientX, clientY) {
      const element = elementAt(clientX, clientY);
      highlightBox.hidden = !element;
      label.hidden = !element;
      if (!element) return;

      const rect = element.getBoundingClientRect();
      highlightBox.style.left = `${rect.left}px`;
      highlightBox.style.top = `${rect.top}px`;
      highlightBox.style.width = `${rect.width}px`;
      highlightBox.style.height = `${rect.height}px`;
      label.textContent = selectorFor(element);
      label.style.left = `${Math.max(0, rect.left)}px`;
      label.style.top = `${rect.top > 26 ? rect.top - 24 : rect.bottom + 4}px`;
    }

    // Every event the overlay sees is swallowed before the page can react: a page handler
    // that runs mid-selection can scroll, re-render or navigate the page before the
    // screenshot is taken. The press and release handlers exist in both modes, because a
    // page listener would otherwise still hear the ones the overlay does not use.
    layer.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
      if (mode !== "region" || event.button !== 0) return;
      event.preventDefault();
      startPoint = { x: event.clientX, y: event.clientY };
      // Pointer capture keeps the drag inside the overlay when the pointer leaves the
      // window, so pointerup still reports where it was released.
      layer.setPointerCapture(event.pointerId);
      draw(event.clientX, event.clientY);
    });

    // Contained so the page cannot move under the pointer, but not consumed: the click
    // that element mode needs still follows.
    for (const type of ["mousedown", "mouseup"]) {
      layer.addEventListener(type, (event) => {
        event.stopPropagation();
        event.preventDefault();
      });
    }

    layer.addEventListener("pointermove", (event) => {
      event.stopPropagation();
      if (mode === "region") {
        if (startPoint) draw(event.clientX, event.clientY);
      } else {
        highlightAt(event.clientX, event.clientY);
      }
    });

    layer.addEventListener("pointerup", (event) => {
      event.stopPropagation();
      if (mode !== "region" || !startPoint) return;
      event.preventDefault();
      // The rectangle comes from the release point, not from the last move event.
      const rect = draw(event.clientX, event.clientY);
      startPoint = null;
      if (rect.width < MINIMUM || rect.height < MINIMUM) {
        finish(null);
        return;
      }
      finish({ rect, devicePixelRatio: window.devicePixelRatio });
    });

    layer.addEventListener("pointercancel", (event) => {
      event.stopPropagation();
      finish(null);
    });

    // The page must not scroll under a fixed overlay, or the highlight and the final crop
    // would point at different content.
    layer.addEventListener("wheel", (event) => {
      event.stopPropagation();
      event.preventDefault();
    }, { passive: false });

    // A page context menu would cover the selection, and right-clicking means nothing
    // here.
    layer.addEventListener("contextmenu", (event) => {
      event.stopPropagation();
      event.preventDefault();
    });

    layer.addEventListener("click", (event) => {
      event.stopPropagation();
      event.preventDefault();
      // A page script can dispatch a click on the overlay; only a real one starts a
      // capture.
      if (mode !== "element" || !event.isTrusted) return;
      const element = elementAt(event.clientX, event.clientY);
      if (!element) return;

      // getBoundingClientRect is viewport-relative and the debugger clip is in document
      // space, so add the scroll offsets here, where the page's scroll is known.
      const rect = element.getBoundingClientRect();
      finish({
        rect: {
          x: rect.left + window.scrollX,
          y: rect.top + window.scrollY,
          width: rect.width,
          height: rect.height,
        },
        selector: selectorFor(element),
      });
    });

    window.addEventListener("keydown", onKeyDown, true);
    // The same handler on the layer: it holds the focus this overlay takes below, and a
    // key event that starts there must be caught even if another listener stops it first.
    layer.addEventListener("keydown", onKeyDown);
    document.documentElement.append(host);

    // The popup closed a moment ago and the page may not hold keyboard focus, in which
    // case Escape goes to the browser's own UI and never arrives. Taking focus back costs
    // nothing and makes the overlay usable without a click first.
    window.focus();
    layer.focus();
  }

  // An id on the element is the shortest unique selector. Otherwise walk up until an
  // ancestor has an id, and build a tag/nth-of-type path below it, which is unique
  // without depending on anything outside that ancestor.
  function selectorFor(element) {
    if (element.id) return `#${CSS.escape(element.id)}`;

    const parts = [];
    let current = element;
    while (current && current.nodeType === Node.ELEMENT_NODE) {
      if (current.id) {
        parts.unshift(`#${CSS.escape(current.id)}`);
        break;
      }

      const tag = current.localName;
      const parent = current.parentElement;
      if (!parent) {
        parts.unshift(tag);
        break;
      }

      const siblings = Array.from(parent.children).filter((child) => child.localName === tag);
      parts.unshift(`${tag}:nth-of-type(${siblings.indexOf(current) + 1})`);
      current = parent;
    }
    return parts.join(" > ");
  }
})();
