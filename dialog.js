// The ticket dialog. It runs as an extension page in an iframe (see dialog-frame.js), so
// the page's CSS, scripts and key handlers cannot reach it and the comment box keeps every
// keystroke. Being an extension context, it calls into the send flow directly.

import { dialogData, errorPayload, sendTicket } from "./tickets.js";

const heading = document.querySelector("#heading");
const thumbnail = document.querySelector("#thumbnail");
const failure = document.querySelector("#failure");
const hintLine = document.querySelector("#hint");
const settingsButton = document.querySelector("#open-settings");
const draftLine = document.querySelector("#draft");
const form = document.querySelector("#form");
const comment = document.querySelector("#comment");
const projectSelect = document.querySelector("#project");
const startNow = document.querySelector("#start");
const cancel = document.querySelector("#cancel");
const send = document.querySelector("#send");
const closeButton = document.querySelector("#close");
const filedLine = document.querySelector("#filed");
const statusLine = document.querySelector("#status");

let capture = null;
let sending = false;

document.addEventListener("keydown", (event) => {
  // A send in flight must not be abandoned: the ticket is being created and this page is
  // the only place the result would appear.
  if (event.key !== "Escape" || sending) return;
  event.preventDefault();
  close();
});

cancel.addEventListener("click", close);
closeButton.addEventListener("click", close);
send.addEventListener("click", submit);
comment.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  // Follow the Send button's state, so the shortcut cannot send while projects load, while
  // a send is in flight, or after a draft ticket already exists. Auto-repeat is ignored
  // because a held shortcut would otherwise send again after a fast failure, or as soon
  // as projects finish loading.
  if (!event.repeat && !send.disabled) submit();
});
settingsButton.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
  close();
});

// The frame's page is the only listener that acts on this: it checks the source window
// before removing the iframe.
function close() {
  parent.postMessage({ type: "symphony-close" }, "*");
}

async function start() {
  const data = await chrome.runtime.sendMessage({
    type: "capture-data",
    id: location.hash.slice(1),
  });
  if (!data || data.error) {
    showError(data ?? { error: "This capture is no longer available." });
    return;
  }
  capture = data;
  showForm();
}

function setText(element, text) {
  element.textContent = text ?? "";
  element.hidden = !text;
}

function link(text, href) {
  const anchor = document.createElement("a");
  anchor.textContent = text;
  anchor.href = href;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}

function showForm() {
  heading.textContent = "File a Symphony ticket";
  thumbnail.src = capture.imageDataUrl;
  thumbnail.hidden = false;
  form.hidden = false;
  cancel.hidden = false;
  send.hidden = false;
  closeButton.hidden = true;
  comment.focus();
  loadProjects();
}

// The result and error views share the panel's head and button row.
function showDone() {
  form.hidden = true;
  cancel.hidden = true;
  send.hidden = true;
  closeButton.hidden = false;
  thumbnail.hidden = true;
  closeButton.focus();
}

function showError({ error, hint }) {
  heading.textContent = "Symphony Capture";
  showDone();
  setText(failure, error);
  setText(hintLine, hint);
}

function showResult({ ticketId, ticketUrl, started }) {
  heading.textContent = "Symphony ticket filed";
  showDone();
  filedLine.hidden = false;
  filedLine.append("Filed ", link(ticketId, ticketUrl), ".");
  setText(
    statusLine,
    started
      ? "The agent has started on it."
      : "Saved as a draft; start it in Symphony when you are ready.",
  );
}

function setEnabled(enabled) {
  for (const control of [comment, projectSelect, startNow, cancel, send]) {
    control.disabled = !enabled;
  }
  sending = !enabled;
}

function showFailure({ error, hint, draft, settings }) {
  setText(failure, error);
  setText(hintLine, hint);
  settingsButton.hidden = !settings;
  draftLine.hidden = !draft;
  if (draft) {
    draftLine.replaceChildren("Draft ", link(draft.ticketId, draft.ticketUrl), " still exists in Symphony.");
  }
}

async function loadProjects() {
  let data;
  try {
    data = await dialogData(capture.origin);
  } catch (error) {
    showFailure(errorPayload(error));
    return;
  }

  const projects = data.projects ?? [];
  if (projects.length === 0) {
    showFailure({
      error: "Symphony has no projects configured.",
      hint: "Add one in Symphony, then try again.",
    });
    return;
  }

  projectSelect.replaceChildren(
    ...projects.map((project) => {
      const option = document.createElement("option");
      option.textContent = project.name || project.repo_url;
      option.value = project.repo_url;
      return option;
    }),
  );
  if (projects.some((project) => project.repo_url === data.lastProject))
    projectSelect.value = data.lastProject;
  startNow.checked = data.lastStart;
  projectSelect.disabled = false;
  send.disabled = false;
}

async function submit() {
  const text = comment.value.trim();
  if (!text) {
    showFailure({ error: "A comment is required." });
    comment.focus();
    return;
  }

  for (const item of [failure, hintLine, draftLine, settingsButton]) item.hidden = true;
  setEnabled(false);
  send.textContent = "Sending…";

  let response;
  try {
    response = await sendTicket({
      origin: capture.origin,
      imageDataUrl: capture.imageDataUrl,
      selector: capture.selector,
      pageTitle: capture.pageTitle,
      pageUrl: capture.pageUrl,
      comment: text,
      repoUrl: projectSelect.value,
      start: startNow.checked,
    });
  } catch (error) {
    response = { ok: false, ...errorPayload(error) };
  }

  send.textContent = "Send";
  sending = false;
  if (response.ok) {
    showResult(response);
    return;
  }

  setEnabled(true);
  showFailure(response);
  // A ticket already exists, so Send must not run the whole flow again and file a second
  // one; the draft link above is how the user finishes it.
  if (response.draft) send.disabled = true;
}

start();
