// Loaded as an ES module (see manifest.json). The popup closes as soon as it hands over
// a capture, so the whole flow runs here: this worker can use the debugger API, read the
// tab's URL and title, and keep the capture until the dialog asks for it.

import {
  captureFullPage,
  captureSelection,
  captureVisibleArea,
  startSelection,
} from "./capture.js";
import { restrictedPageReason } from "./pages.js";
import { errorPayload } from "./tickets.js";

// A content script runs next to the page's own code, so it must not be able to read the
// token out of storage; only extension pages and this worker may.
chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

const captures = {
  visible: captureVisibleArea,
  full: captureFullPage,
};

// The dialog is an extension page in an iframe, so the page cannot be handed the image
// through it. It asks for the capture by id instead, and the entry is deleted on hand-out
// so a capture is only ever shown once.
const pending = new Map();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "capture") {
    handleTab(message.tabId, () => runCapture(message)).catch(logUnshown);
    return;
  }

  if (message?.type === "selection") {
    handleTab(sender.tab.id, () => runSelection(message, sender.tab)).catch(logUnshown);
    return;
  }

  if (message?.type === "capture-data") {
    const entry = pending.get(message.id);
    pending.delete(message.id);
    sendResponse(
      entry ?? { error: "This capture is no longer available.", hint: "Take a new capture." },
    );
  }
});

// The popup is long gone, so the page is the only place left to show a capture failure.
async function handleTab(tabId, run) {
  try {
    await run();
  } catch (error) {
    console.error("Symphony capture failed:", error);
    await showDialog(await chrome.tabs.get(tabId), errorPayload(error));
  }
}

// A popup, or the browser's own UI, can leave the page without keyboard focus, and a page
// cannot take focus back from browser chrome. Focusing the window is the one lever the
// extension has: without it Escape never reaches the overlay and typing never reaches the
// dialog.
async function focusWindow(tab) {
  await chrome.windows.update(tab.windowId, { focused: true });
}

function logUnshown(error) {
  console.error("Symphony could not show the capture error on the page:", error);
}

async function runCapture({ mode, tabId }) {
  const tab = await chrome.tabs.get(tabId);
  const restriction = restrictedPageReason(tab.url);
  if (restriction) throw new Error(restriction);

  await focusWindow(tab);

  // A dialog left open from a previous capture would be in the new screenshot: it dims
  // the whole page.
  await chrome.scripting.executeScript({
    target: { tabId },
    func: () => document.querySelector("[data-symphony-dialog]")?.remove(),
  });

  // Region and element hand over to the overlay; the capture resumes when the selection
  // arrives as its own message.
  if (mode === "region" || mode === "element") {
    await startSelection(tab, mode);
    return;
  }

  const capture = captures[mode];
  if (!capture) throw new Error(`Unknown capture mode "${mode}".`);

  const result = await capture(tab);
  await showDialog(tab, { ...result, pageTitle: tab.title ?? "", pageUrl: tab.url ?? "" });
}

async function runSelection({ mode, ...selection }, senderTab) {
  const tab = await chrome.tabs.get(senderTab.id);
  const result = await captureSelection(tab, { mode, ...selection });
  await showDialog(tab, { ...result, pageTitle: tab.title ?? "", pageUrl: tab.url ?? "" });
}

async function showDialog(tab, payload) {
  await focusWindow(tab);
  const id = crypto.randomUUID();
  pending.set(id, { ...payload, origin: new URL(tab.url).origin });
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["dialog-frame.js"],
  });
  await chrome.tabs.sendMessage(tab.id, { type: "show-dialog", id });
}
