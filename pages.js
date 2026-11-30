// Chrome refuses to script or capture some surfaces, and failing at the injection call
// leaves the user with a cryptic message, so the popup and the service worker agree on
// this list before anything is injected.

const RESTRICTED_SCHEME = /^(about|chrome|chrome-extension|chrome-untrusted|devtools|edge|moz-extension|view-source):/i;
const WEB_STORE = /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)(\/|$)/i;

export function restrictedPageReason(url) {
  if (!url) {
    return "This tab's URL is not available, so it cannot be captured.";
  }
  if (RESTRICTED_SCHEME.test(url)) {
    return "Chrome does not let extensions script or capture browser pages, so this page cannot be captured.";
  }
  if (WEB_STORE.test(url)) {
    return "Chrome blocks extensions on the Web Store, so this page cannot be captured.";
  }
  return null;
}
