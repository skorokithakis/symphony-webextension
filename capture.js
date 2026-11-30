// Turns a tab into a PNG. The service worker runs this module, because it needs the
// debugger API and a view of the whole tab, neither of which a content script has.

export async function captureVisibleArea(tab) {
  await assertActive(tab.id);
  const imageDataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
  return { imageDataUrl };
}

// Region and element both just put the overlay up; the capture continues when the
// selection arrives as its own message.
export async function startSelection(tab, mode) {
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["overlay.js"] });
  // The overlay acknowledges at once, so a slow user cannot outlive this worker.
  const response = await chrome.tabs.sendMessage(tab.id, { type: "overlay", mode });
  if (response?.error) throw new Error(response.error);
}

// Called when the overlay reports a finished selection.
export async function captureSelection(tab, { mode, rect, selector, devicePixelRatio }) {
  if (mode === "region") {
    await assertActive(tab.id);
    const screenshot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
    return { imageDataUrl: await cropPng(screenshot, rect, devicePixelRatio) };
  }

  if (rect.width < 1 || rect.height < 1) {
    throw new Error(`${selector} has no visible area to capture.`);
  }

  // The clip is in document coordinates, so it needs the scroll offsets the overlay added
  // to getBoundingClientRect. captureBeyondViewport lets an element taller than the
  // viewport arrive in one image.
  const clip = await clipFor(tab.id, rect);
  const screenshot = await withDebugger(tab.id, (send) =>
    send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip }),
  );
  return { imageDataUrl: `data:image/png;base64,${screenshot.data}`, selector };
}

export async function captureFullPage(tab) {
  const screenshot = await withDebugger(tab.id, async (send) => {
    const { cssContentSize } = await send("Page.getLayoutMetrics");
    // Chrome can cut very tall documents off; the ticket accepts that rather than
    // stitching (Chrome 147 still returned a full 20000 px document).
    return send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: await clipFor(tab.id, { x: 0, y: 0, width: cssContentSize.width, height: cssContentSize.height }),
    });
  });
  return { imageDataUrl: `data:image/png;base64,${screenshot.data}` };
}

// Page.captureScreenshot takes its clip in CSS pixels as they were before the page's own
// zoom, while getBoundingClientRect (and the layout metrics) report CSS pixels after it.
// At zoom 1.3 a clip copied straight across therefore covers 1/1.3 of the element and the
// image comes back at 1/1.3 of its size. Multiplying by the zoom puts the clip back in the
// units the screenshot expects; the image then comes out at the element's CSS size times
// the device pixel ratio, whatever the zoom and the display scale.
async function clipFor(tabId, rect) {
  const zoom = await chrome.tabs.getZoom(tabId);
  return {
    x: rect.x * zoom,
    y: rect.y * zoom,
    width: rect.width * zoom,
    height: rect.height * zoom,
    scale: 1,
  };
}

// captureVisibleTab photographs the window's active tab, not the one it is given, so the
// tab is checked right before the shot.
async function assertActive(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (!tab.active) throw new Error("The tab changed during capture.");
}

// The debugger must be detached on every path, including a failed capture, or the tab
// keeps the "being debugged" bar and further attaches fail.
async function withDebugger(tabId, run) {
  await chrome.debugger.attach({ tabId }, "1.3");
  try {
    return await run((method, params) => chrome.debugger.sendCommand({ tabId }, method, params));
  } finally {
    await chrome.debugger.detach({ tabId });
  }
}

async function cropPng(dataUrl, rect, devicePixelRatio) {
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());

  const x = clamp(Math.round(rect.x * devicePixelRatio), 0, bitmap.width);
  const y = clamp(Math.round(rect.y * devicePixelRatio), 0, bitmap.height);
  const width = Math.max(1, Math.min(Math.round(rect.width * devicePixelRatio), bitmap.width - x));
  const height = Math.max(1, Math.min(Math.round(rect.height * devicePixelRatio), bitmap.height - y));

  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d").drawImage(bitmap, x, y, width, height, 0, 0, width, height);
  bitmap.close();

  const blob = await canvas.convertToBlob({ type: "image/png" });
  return blobToDataUrl(blob);
}

// URL.createObjectURL and FileReader are both missing from a service worker, so the PNG
// is base64-encoded by hand. The chunks keep String.fromCharCode's argument list short
// enough for multi-megabyte images.
async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return `data:${blob.type};base64,${btoa(binary)}`;
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}
