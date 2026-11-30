// The options page, the popup's setup form and the API client all need these values, so
// they live here in one place: a key or default that existed in only one of the files
// would drift.

const STORAGE_KEY = "settings";

export function normalizeBaseUrl(baseUrl) {
  // A pasted URL often ends in "/", and later code joins paths with a leading "/", so
  // strip every trailing slash once, here, instead of at each call.
  return baseUrl.trim().replace(/\/+$/, "");
}

export async function getSettings() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const settings = stored[STORAGE_KEY] ?? {};
  return {
    // There is no default host: Symphony can be anywhere, and a guess would send the
    // token to a stranger. The popup asks for both settings on first use.
    baseUrl: normalizeBaseUrl(settings.baseUrl ?? ""),
    // Tokens pasted from a terminal pick up a newline; the API rejects the header if it
    // is still there.
    token: (settings.token ?? "").trim(),
  };
}

export async function saveSettings({ baseUrl, token }) {
  await chrome.storage.local.set({
    [STORAGE_KEY]: { baseUrl: normalizeBaseUrl(baseUrl), token: token.trim() },
  });
}
