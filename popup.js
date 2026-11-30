import { restrictedPageReason } from "./pages.js";
import { getSettings, saveSettings } from "./settings.js";

const setup = document.querySelector("#setup");
const modes = document.querySelector("#modes");
const baseUrlInput = document.querySelector("#base-url");
const tokenInput = document.querySelector("#api-token");
const errorBox = document.querySelector("#error");
const hintBox = document.querySelector("#hint");

document.querySelector("#settings-link").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

for (const button of document.querySelectorAll("button[data-mode]")) {
  button.addEventListener("click", () => startCapture(button.dataset.mode));
}

setup.addEventListener("submit", async (event) => {
  event.preventDefault();
  await saveSettings({ baseUrl: baseUrlInput.value, token: tokenInput.value });
  await showSetupOrModes();
});

// Symphony can be anywhere, so there is no default host to fall back on: without both
// settings there is nothing the mode buttons could do, so the popup asks for them here
// rather than sending the user to the options page first.
async function showSetupOrModes() {
  const { baseUrl, token } = await getSettings();
  const needsSetup = !baseUrl || !token;
  setup.hidden = !needsSetup;
  modes.hidden = needsSetup;
  if (needsSetup) {
    baseUrlInput.value = baseUrl;
    tokenInput.value = token;
    baseUrlInput.focus();
  }
}

async function startCapture(mode) {
  errorBox.textContent = "";
  hintBox.textContent = "";

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) {
    errorBox.textContent = "There is no active tab to capture.";
    return;
  }

  // Checking here rather than after the injection is what makes the failure visible:
  // the popup is closed by then and only the service worker console would see it.
  const restriction = restrictedPageReason(tab.url);
  if (restriction) {
    errorBox.textContent = restriction;
    return;
  }

  if (tab.url.startsWith("file:")) {
    hintBox.textContent =
      "File pages only work with “Allow access to file URLs” enabled on this extension's details page.";
  }

  // The popup closes the moment the page takes focus, so the service worker drives the
  // rest; this await only covers handing the tab over, not the capture itself.
  await chrome.runtime.sendMessage({ type: "capture", mode, tabId: tab.id });
  window.close();
}

showSetupOrModes();
