(() => {
  "use strict";

  const STORAGE_KEY = "tally.v1";
  const MAX_COUNT = 9999;
  const MAX_NOTE = 500;
  const SAVE_DELAY = 400;
  const BASE_TITLE = "Tally — a tiny counter & note pad";

  const $ = (id) => document.getElementById(id);

  const els = {
    count: $("count"),
    sparks: $("sparks"),
    countCaption: $("count-caption"),
    countAnnouncer: $("count-announcer"),
    increment: $("increment"),
    decrement: $("decrement"),
    reset: $("reset"),
    today: $("today"),
    dateFull: $("date-full"),
    dateShort: $("date-short"),
    note: $("note"),
    saveStatus: $("save-status"),
    saveText: $("save-text"),
    charCount: $("char-count"),
    copy: $("copy"),
    copyLabel: $("copy-label"),
    toast: $("toast"),
    toastMessage: $("toast-message"),
    toastAction: $("toast-action"),
  };

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ------------------------------------------------------------------------
     Storage
     ------------------------------------------------------------------------ */

  function getStorage() {
    try {
      const storage = window.localStorage;
      const probe = "__tally_probe__";
      storage.setItem(probe, "1");
      storage.removeItem(probe);
      return storage;
    } catch (error) {
      return null;
    }
  }

  const storage = getStorage();

  function readState() {
    const fallback = { count: 0, note: "" };
    if (!storage) return fallback;

    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return fallback;

      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object") return fallback;

      const numericCount = Number(saved.count);
      const count = Number.isFinite(numericCount)
        ? Math.min(MAX_COUNT, Math.max(0, Math.trunc(numericCount)))
        : 0;
      const note = typeof saved.note === "string" ? saved.note.slice(0, MAX_NOTE) : "";

      return { count, note };
    } catch (error) {
      return fallback;
    }
  }

  const state = readState();

  let saveTimer = null;
  let pendingSave = false;
  let copyResetTimer = null;
  let toastTimer = null;
  let toastClearTimer = null;
  let toastActionHandler = null;

  /* ------------------------------------------------------------------------
     Saving
     ------------------------------------------------------------------------ */

  function setSaveStatus(status, message) {
    els.saveStatus.dataset.state = status;
    els.saveText.textContent = message;
  }

  function writeState() {
    if (!storage) {
      setSaveStatus("error", "Not saved — this browser blocks storage");
      return false;
    }

    try {
      storage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          count: state.count,
          note: state.note,
          updatedAt: new Date().toISOString(),
        })
      );
      return true;
    } catch (error) {
      setSaveStatus("error", "Couldn't save — browser storage is full");
      return false;
    }
  }

  function commitNow() {
    if (saveTimer !== null) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    pendingSave = false;

    if (writeState()) {
      setSaveStatus("saved", "Saved on this device");
    }
  }

  function scheduleSave() {
    if (saveTimer !== null) window.clearTimeout(saveTimer);

    pendingSave = true;
    setSaveStatus("saving", "Saving…");

    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      pendingSave = false;

      if (writeState()) {
        setSaveStatus("saved", "Saved on this device");
      }
    }, SAVE_DELAY);
  }

  function flushPendingSave() {
    if (saveTimer !== null || pendingSave) commitNow();
  }

  /* ------------------------------------------------------------------------
     Date
     ------------------------------------------------------------------------ */

  function formatDate(date, options) {
    try {
      return new Intl.DateTimeFormat(undefined, options).format(date);
    } catch (error) {
      return date.toLocaleDateString();
    }
  }

  function updateDate() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    els.dateFull.textContent = formatDate(now, {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    els.dateShort.textContent = formatDate(now, {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    els.today.title = formatDate(now, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    els.today.dateTime = `${now.getFullYear()}-${month}-${day}`;
  }

  /* ------------------------------------------------------------------------
     Counter
     ------------------------------------------------------------------------ */

  function clampCount(value) {
    return Math.min(MAX_COUNT, Math.max(0, value));
  }

  function captionFor(count) {
    if (count === 0) return "Nothing counted yet.";
    if (count === 1) return "And so it begins.";
    if (count < 10) return "Nice start — keep going.";
    if (count < 50) return "Look at you go.";
    if (count < 100) return "A proper little streak.";
    if (count === 100) return "A hundred! Well counted.";
    if (count < 1000) return "That's a serious tally.";
    if (count >= MAX_COUNT) return "That's the maximum tally.";
    return "Extraordinary counting.";
  }

  function updateTitle() {
    document.title = state.count > 0 ? `(${state.count}) ${BASE_TITLE}` : BASE_TITLE;
  }

  function renderCounter() {
    const count = state.count;
    const text = String(count);

    els.count.textContent = text;
    els.count.dataset.size = text.length >= 4 ? "4" : text.length === 3 ? "3" : "2";
    els.countCaption.textContent = captionFor(count);

    els.decrement.disabled = count <= 0;
    els.reset.disabled = count <= 0;
    els.increment.disabled = count >= MAX_COUNT;
    els.increment.title =
      count >= MAX_COUNT ? "Maximum count reached" : "Increase count (+)";

    updateTitle();
  }

  function playCountMotion(kind) {
    if (motionQuery.matches) return;

    els.count.classList.remove("is-bumping");
    // Force a reflow so the bump can replay on rapid presses.
    void els.count.offsetWidth;
    els.count.classList.add("is-bumping");

    if (kind !== "up" && kind !== "down") return;

    const spark = document.createElement("span");
    spark.className = "counter__spark";
    spark.dataset.dir = kind;
    spark.textContent = kind === "up" ? "+1" : "−1";
    spark.style.setProperty("--drift", `${Math.round(Math.random() * 26 - 13)}px`);

    const removeSpark = () => spark.remove();
    spark.addEventListener("animationend", removeSpark, { once: true });
    window.setTimeout(removeSpark, 1000);

    els.sparks.appendChild(spark);
  }

  function updateCounter({ announcement = "", motion = null } = {}) {
    renderCounter();

    if (announcement) {
      els.countAnnouncer.textContent =
        announcement === true ? `Count is now ${state.count}.` : announcement;
    }

    if (motion) playCountMotion(motion);
  }

  function pulseButton(button) {
    if (motionQuery.matches || button.disabled) return;

    window.clearTimeout(button._nudgeTimer);
    button.classList.remove("is-nudged");
    // Restart the CSS transition on quick, repeated presses.
    void button.offsetWidth;
    button.classList.add("is-nudged");
    button._nudgeTimer = window.setTimeout(() => button.classList.remove("is-nudged"), 190);
  }

  function adjustCount(delta) {
    const next = clampCount(state.count + delta);
    if (next === state.count) return;

    // A new count makes an earlier "Undo reset" stale.
    if (toastActionHandler) hideToast();

    state.count = next;
    commitNow();
    updateCounter({
      announcement: true,
      motion: delta > 0 ? "up" : "down",
    });
    pulseButton(delta > 0 ? els.increment : els.decrement);
  }

  function handleReset() {
    if (state.count <= 0) return;

    const previousCount = state.count;
    state.count = 0;
    commitNow();
    updateCounter({
      announcement: "Count reset to 0.",
      motion: "bump",
    });

    showToast("Count reset to 0.", {
      actionLabel: "Undo",
      duration: 6500,
      announce: false,
      onAction: () => {
        state.count = clampCount(previousCount);
        commitNow();
        updateCounter({
          announcement: `Count restored to ${state.count}.`,
          motion: "up",
        });
        showToast("Count restored.", { duration: 2600, announce: false });
        els.reset.focus({ preventScroll: true });
      },
    });

    // Reset just became disabled, so hand focus to the next useful control.
    if (toastActionHandler) els.toastAction.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------------
     Note
     ------------------------------------------------------------------------ */

  function updateCharCount() {
    const length = els.note.value.length;
    els.charCount.textContent = String(length);
    els.charCount.parentElement.classList.toggle("is-near", length >= MAX_NOTE - 30);
  }

  function handleNoteInput() {
    let value = els.note.value;

    if (value.length > MAX_NOTE) {
      let end = MAX_NOTE;
      const lastCode = value.charCodeAt(end - 1);
      // Don't split an emoji or other surrogate pair in half.
      if (lastCode >= 0xd800 && lastCode <= 0xdbff) end -= 1;
      value = value.slice(0, end);
      els.note.value = value;
    }

    state.note = value;
    updateCharCount();
    scheduleSave();
  }

  /* ------------------------------------------------------------------------
     Copy summary
     ------------------------------------------------------------------------ */

  function buildSummary() {
    const dateLabel = formatDate(new Date(), {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const note = state.note.trim();
    const header = `${dateLabel}\nCount: ${state.count}`;

    return note ? `${header}\n\n${note}` : header;
  }

  function legacyCopy(text) {
    const previousFocus = document.activeElement;
    const selection = document.getSelection();
    const previousRange =
      selection && selection.rangeCount > 0 ? selection.getRangeAt(0).cloneRange() : null;

    const helper = document.createElement("textarea");
    helper.value = text;
    helper.setAttribute("readonly", "");
    helper.setAttribute("aria-hidden", "true");
    helper.style.cssText =
      "position:fixed;top:0;left:-9999px;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;";
    document.body.appendChild(helper);

    helper.focus({ preventScroll: true });
    helper.select();
    helper.setSelectionRange(0, helper.value.length);

    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }

    helper.remove();

    if (previousRange && selection) {
      selection.removeAllRanges();
      selection.addRange(previousRange);
    }
    if (previousFocus instanceof HTMLElement) {
      previousFocus.focus({ preventScroll: true });
    }

    return copied;
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        // Permission can be refused on file:// pages; use the fallback below.
      }
    }
    return legacyCopy(text);
  }

  async function handleCopy() {
    const copied = await copyToClipboard(buildSummary());

    if (!copied) {
      showToast("Couldn't copy automatically — select the note and copy it instead.", {
        duration: 4500,
      });
      return;
    }

    els.copy.classList.add("is-copied");
    els.copyLabel.textContent = "Copied!";

    if (copyResetTimer !== null) window.clearTimeout(copyResetTimer);
    copyResetTimer = window.setTimeout(() => {
      copyResetTimer = null;
      els.copy.classList.remove("is-copied");
      els.copyLabel.textContent = "Copy summary";
    }, 2000);

    showToast("Summary copied to clipboard.", { duration: 2400 });
  }

  /* ------------------------------------------------------------------------
     Toast
     ------------------------------------------------------------------------ */

  function hideToast() {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }

    const actionHadFocus = document.activeElement === els.toastAction;
    els.toast.classList.remove("is-visible");
    els.toastAction.hidden = true;
    toastActionHandler = null;

    // Empty the message once it has faded out so nothing stale lingers in the
    // accessibility tree. showToast() cancels this if a new toast takes over.
    if (toastClearTimer !== null) window.clearTimeout(toastClearTimer);
    toastClearTimer = window.setTimeout(() => {
      toastClearTimer = null;
      if (!els.toast.classList.contains("is-visible")) els.toastMessage.textContent = "";
    }, 320);

    if (actionHadFocus) els.increment.focus({ preventScroll: true });
  }

  function showToast(
    message,
    { actionLabel = "", onAction = null, duration = 2600, announce = true } = {}
  ) {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    if (toastClearTimer !== null) {
      window.clearTimeout(toastClearTimer);
      toastClearTimer = null;
    }

    toastActionHandler = typeof onAction === "function" ? onAction : null;

    if (toastActionHandler && actionLabel) {
      els.toastAction.textContent = actionLabel;
      els.toastAction.hidden = false;
    } else {
      els.toastAction.hidden = true;
    }

    if (announce) {
      els.toastMessage.setAttribute("role", "status");
      els.toastMessage.setAttribute("aria-live", "polite");
      els.toastMessage.setAttribute("aria-atomic", "true");
    } else {
      // The count announcer already speaks for reset/undo toasts.
      els.toastMessage.removeAttribute("role");
      els.toastMessage.removeAttribute("aria-live");
      els.toastMessage.removeAttribute("aria-atomic");
    }

    els.toastMessage.textContent = message;
    els.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(hideToast, duration);
  }

  /* ------------------------------------------------------------------------
     Events + start
     ------------------------------------------------------------------------ */

  function isTypingTarget(target) {
    return (
      target instanceof Element &&
      Boolean(target.closest("textarea, input, select, [contenteditable='true'], [role='textbox']"))
    );
  }

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;

    if (isTypingTarget(event.target)) {
      if (event.key === "Escape" && event.target === els.note) els.note.blur();
      return;
    }

    switch (event.key) {
      case "+":
      case "=":
      case "ArrowUp":
        event.preventDefault();
        adjustCount(1);
        break;
      case "-":
      case "_":
      case "ArrowDown":
        event.preventDefault();
        adjustCount(-1);
        break;
      default:
        break;
    }
  });

  els.increment.addEventListener("click", () => adjustCount(1));
  els.decrement.addEventListener("click", () => adjustCount(-1));
  els.reset.addEventListener("click", handleReset);
  els.copy.addEventListener("click", handleCopy);
  els.note.addEventListener("input", handleNoteInput);

  els.toastAction.addEventListener("click", () => {
    const action = toastActionHandler;
    if (!action) return;
    toastActionHandler = null;
    action();
  });

  window.addEventListener("pagehide", flushPendingSave);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushPendingSave();
    } else if (document.visibilityState === "visible") {
      updateDate();
    }
  });

  updateDate();
  els.note.value = state.note;
  updateCharCount();
  renderCounter();

  if (storage) {
    setSaveStatus("saved", "Saved on this device");
  } else {
    setSaveStatus("error", "Not saved — this browser blocks storage");
  }
})();
