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
    page: document.querySelector(".page"),
    virusLayer: $("virus-layer"),
    virusAlert: document.querySelector(".virus-alert"),
    virusPopups: $("virus-popups"),
    virusCount: $("virus-count"),
    virusThreat: $("virus-threat"),
    virusTicker: document.querySelector(".virus-ticker"),
    virusClean: $("virus-clean"),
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
     Fake virus prank layer
     ------------------------------------------------------------------------ */

  const VIRUS_START_DELAY = 650;
  const VIRUS_THREATS = ["CATASTROPHIC", "UNHINGED", "VERY RED", "DRAMATIC", "CERTIFIED YIKES"];
  const VIRUS_COUNTS = [13, 27, 42, 99, 404, 68, 13, 101];
  const VIRUS_POPUPS = [
    {
      tone: "danger",
      title: "Virus Alert",
      icon: "!",
      headline: "13 new viruses detected!",
      text: "Tally.exe is counting suspiciously. We ran a scan and found popups.",
      primary: "Clean now",
      primaryAction: "clean",
      secondary: "Ignore (risky)",
    },
    {
      tone: "spam",
      title: "TotallyLegit AntiVirus",
      icon: "★",
      headline: "You won 1,000,000 points!",
      text: "Claim your prize now: one (1) additional popup, absolutely free.",
      primary: "Claim prize",
      primaryAction: "more",
      secondary: "No thanks",
    },
    {
      tone: "warning",
      title: "System Warning",
      icon: "!",
      headline: "Your tally is at risk!",
      text: "Mostly from us. We are the risk. Please continue panicking.",
      primary: "Fix it",
      primaryAction: "clean",
      secondary: "Ignore (risky)",
    },
    {
      tone: "danger",
      title: "Tally.exe",
      icon: "☠",
      headline: "Tally.exe is not responding",
      text: "It counted to three, giggled, and hid behind a popup.",
      primary: "Rescue tally",
      primaryAction: "clean",
      secondary: "Let it cook",
    },
    {
      tone: "spam",
      title: "Popup Defender 2000",
      icon: "✓",
      headline: "Your popups have viruses",
      text: "We scanned your popups and found 47 more popups inside them.",
      primary: "Scan again",
      primaryAction: "more",
      secondary: "Absolutely not",
    },
    {
      tone: "warning",
      title: "URGENT.exe",
      icon: "!",
      headline: "Download more RAM?",
      text: "Your device has 0 problems, but these windows need somewhere to live.",
      primary: "Download",
      primaryAction: "more",
      secondary: "No more RAM",
    },
    {
      tone: "pink",
      title: "FREE SCAN!!!",
      icon: "♥",
      headline: "Congratulations, you're infected!",
      text: "With charm, chaos, and one suspiciously sticky popup. No real malware.",
      primary: "Make it stop",
      primaryAction: "clean",
      secondary: "One more",
    },
    {
      tone: "danger",
      title: "Critical Update",
      icon: "!",
      headline: "Virus definitions outdated",
      text: "The virus is now 100% more dramatic. Progress: extremely red.",
      primary: "Update vibes",
      primaryAction: "more",
      secondary: "Ignore (risky)",
    },
    {
      tone: "spam",
      title: "Hot Singles In Your Tabs",
      icon: "♥",
      headline: "Your other tabs miss you",
      text: "They asked us to send 14 popups. We said we're already on it.",
      primary: "Close tabs",
      primaryAction: "more",
      secondary: "Keep chaos",
    },
    {
      tone: "warning",
      title: "Disk Cleanup",
      icon: "!",
      headline: "Your popups are 99% full",
      text: "Click a button. Any button. Some of them even make more popups.",
      primary: "Clean now",
      primaryAction: "clean",
      secondary: "Ignore (risky)",
    },
  ];

  let virusActive = false;
  let virusSpawned = 0;
  let virusCountIndex = 0;
  let virusThreatIndex = 0;
  let virusSlotQueue = [];
  let virusSpawnTimers = [];
  let virusCloseTimer = null;
  let virusTrickleTimer = null;
  let virusMeterTimer = null;

  function virusIsMobile() {
    return window.innerWidth < 640;
  }

  function shuffleVirusSlots(list) {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function buildVirusSlots() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const banner = els.virusAlert.getBoundingClientRect();
    const tickerHeight = els.virusTicker ? els.virusTicker.getBoundingClientRect().height : 0;
    const popupWidth = Math.min(292, vw - 24);
    const popupHeight = 164;
    const gutter = 8;
    const minX = popupWidth / 2 + gutter;
    const maxX = Math.max(minX, vw - popupWidth / 2 - gutter);
    const minY = Math.max(banner.bottom + popupHeight / 2 + 10, popupHeight / 2 + gutter);
    const maxY = Math.max(minY, vh - tickerHeight - popupHeight / 2 - 10);
    const cols = vw >= 1000 ? 3 : vw >= 640 ? 2 : 1;
    const rows = 3;
    const slots = [];

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const cellW = (maxX - minX) / cols;
        const cellH = (maxY - minY) / rows;
        let x = minX + cellW * (col + 0.5);
        let y = minY + cellH * (row + 0.5);

        if (cols === 1) {
          x = vw / 2 + (Math.random() - 0.5) * Math.min(22, vw * 0.06);
          y += (Math.random() - 0.5) * cellH * 0.34;
        } else {
          x += (Math.random() - 0.5) * cellW * 0.36;
          y += (Math.random() - 0.5) * cellH * 0.32;
        }

        slots.push({
          x: Math.min(maxX, Math.max(minX, x)),
          y: Math.min(maxY, Math.max(minY, y)),
        });
      }
    }

    return slots;
  }

  function nextVirusSlot() {
    if (!virusSlotQueue.length) {
      virusSlotQueue = shuffleVirusSlots(buildVirusSlots());
    }
    return virusSlotQueue.pop();
  }

  function virusLater(callback, delay) {
    if (!virusActive) return null;

    const timer = window.setTimeout(() => {
      virusSpawnTimers = virusSpawnTimers.filter((entry) => entry !== timer);
      if (virusActive) callback();
    }, delay);

    virusSpawnTimers.push(timer);
    return timer;
  }

  function fitPopupInView(popup) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const banner = els.virusAlert.getBoundingClientRect();
    const tickerHeight = els.virusTicker ? els.virusTicker.getBoundingClientRect().height : 0;
    const width = popup.offsetWidth || Math.min(292, vw - 24);
    const height = popup.offsetHeight || 164;
    const minX = width / 2 + 8;
    const maxX = Math.max(minX, vw - width / 2 - 8);
    const minY = Math.max(banner.bottom + height / 2 + 10, height / 2 + 8);
    const maxY = Math.max(minY, vh - tickerHeight - height / 2 - 10);
    const currentX = parseFloat(popup.style.getPropertyValue("--cx")) || vw / 2;
    const currentY = parseFloat(popup.style.getPropertyValue("--cy")) || vh / 2;
    const x = Math.min(maxX, Math.max(minX, currentX));
    const y = Math.min(maxY, Math.max(minY, currentY));

    popup.style.setProperty("--cx", `${x}px`);
    popup.style.setProperty("--cy", `${y}px`);
  }

  function spawnVirusPopup() {
    if (!virusActive) return;

    const popups = els.virusPopups;
    const cap = virusIsMobile() ? 7 : 14;

    while (popups.children.length >= cap) {
      popups.firstElementChild.remove();
    }

    const spec = VIRUS_POPUPS[virusSpawned % VIRUS_POPUPS.length];
    virusSpawned += 1;

    const popup = document.createElement("div");
    popup.className = `virus-popup virus-popup--${spec.tone}`;
    popup.style.setProperty("--order", String(popups.children.length));

    const slot = nextVirusSlot();
    popup.style.setProperty("--cx", `${slot.x}px`);
    popup.style.setProperty("--cy", `${slot.y}px`);

    const spread = virusIsMobile() ? 2.5 : 4;
    const rotation = motionQuery.matches ? 0 : Math.random() * spread * 2 - spread;
    popup.style.setProperty("--rot", `${rotation.toFixed(2)}deg`);

    popup.innerHTML = `
      <div class="virus-popup__bar">
        <span class="virus-popup__title">${spec.title}</span>
        <span class="virus-popup__close" data-virus-action="close" title="Close (bad idea)">×</span>
      </div>
      <div class="virus-popup__body">
        <span class="virus-popup__icon" aria-hidden="true">${spec.icon}</span>
        <div class="virus-popup__copy">
          <p class="virus-popup__headline">${spec.headline}</p>
          <p class="virus-popup__text">${spec.text}</p>
        </div>
      </div>
      <div class="virus-popup__actions">
        <span class="virus-popup__btn" data-virus-action="ignore">${spec.secondary}</span>
        <span class="virus-popup__btn virus-popup__btn--primary" data-virus-action="${spec.primaryAction}">${spec.primary}</span>
      </div>
    `;

    popups.appendChild(popup);
    fitPopupInView(popup);
  }

  function shakeVirusPopup(popup) {
    if (!popup || motionQuery.matches) return;

    popup.classList.remove("is-shaking");
    void popup.offsetWidth;
    popup.classList.add("is-shaking");
    window.setTimeout(() => popup.classList.remove("is-shaking"), 420);
  }

  function bumpVirusNumbers() {
    virusCountIndex = (virusCountIndex + 1) % VIRUS_COUNTS.length;
    virusThreatIndex = (virusThreatIndex + 1) % VIRUS_THREATS.length;
    els.virusCount.textContent = String(VIRUS_COUNTS[virusCountIndex]);
    els.virusThreat.textContent = VIRUS_THREATS[virusThreatIndex];
  }

  function handleVirusPopupAction(event) {
    if (!virusActive) return;

    const trigger = event.target.closest("[data-virus-action]");
    if (!trigger) return;

    const action = trigger.dataset.virusAction;
    const popup = trigger.closest(".virus-popup");
    if (!popup) return;

    if (action === "clean") {
      cleanupVirusPrank();
      return;
    }

    bumpVirusNumbers();
    shakeVirusPopup(popup);

    if (action === "close") popup.remove();

    const extras = action === "more" ? 1 : 2;
    for (let i = 0; i < extras; i += 1) {
      virusLater(spawnVirusPopup, 70 + i * 150);
    }
  }

  function clearVirusTimers() {
    virusSpawnTimers.forEach((timer) => window.clearTimeout(timer));
    virusSpawnTimers = [];

    if (virusTrickleTimer !== null) {
      window.clearInterval(virusTrickleTimer);
      virusTrickleTimer = null;
    }

    if (virusMeterTimer !== null) {
      window.clearInterval(virusMeterTimer);
      virusMeterTimer = null;
    }
  }

  function cleanupVirusPrank() {
    if (!virusActive || els.virusLayer.classList.contains("is-cleaning")) return;

    virusActive = false;
    clearVirusTimers();
    els.virusLayer.classList.add("is-cleaning");

    if (virusCloseTimer !== null) window.clearTimeout(virusCloseTimer);
    virusCloseTimer = window.setTimeout(() => {
      virusCloseTimer = null;

      els.virusLayer.hidden = true;
      els.virusLayer.classList.remove("is-visible", "is-cleaning");
      els.virusPopups.replaceChildren();
      virusSlotQueue = [];
      document.documentElement.classList.remove("has-virus");
      if (els.page) els.page.inert = false;
      if (els.toast) els.toast.inert = false;

      els.increment.focus({ preventScroll: true });
      showToast("Popups neutralized. Your tally is safe — that was a prank.", {
        duration: 4200,
      });
    }, motionQuery.matches ? 40 : 680);
  }

  function startVirusPrank() {
    if (virusActive) return;

    virusActive = true;
    virusSpawned = 0;
    virusCountIndex = 0;
    virusThreatIndex = 0;
    virusSlotQueue = [];
    els.virusCount.textContent = String(VIRUS_COUNTS[0]);
    els.virusThreat.textContent = VIRUS_THREATS[0];
    els.virusPopups.replaceChildren();
    els.virusLayer.classList.remove("is-cleaning");
    els.virusLayer.hidden = false;
    document.documentElement.classList.add("has-virus");
    if (els.page) els.page.inert = true;
    if (els.toast) els.toast.inert = true;

    void els.virusLayer.offsetWidth;
    els.virusLayer.classList.add("is-visible");
    els.virusClean.focus({ preventScroll: true });

    const mobile = virusIsMobile();
    const baseCount = mobile ? 5 : 9;
    const step = mobile ? 430 : 370;

    for (let i = 0; i < baseCount; i += 1) {
      virusLater(spawnVirusPopup, 320 + i * step + Math.random() * 140);
    }

    const waveEnd = 320 + baseCount * step + 900;
    virusLater(() => {
      virusTrickleTimer = window.setInterval(() => {
        if (!virusActive) return;
        const cap = virusIsMobile() ? 7 : 14;
        if (els.virusPopups.children.length < cap) spawnVirusPopup();
      }, 2400);
    }, waveEnd);

    virusMeterTimer = window.setInterval(bumpVirusNumbers, 1550);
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
    if (virusActive) {
      if (event.key === "Escape") {
        event.preventDefault();
        cleanupVirusPrank();
      }
      return;
    }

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
  els.virusClean.addEventListener("click", cleanupVirusPrank);
  els.virusPopups.addEventListener("click", handleVirusPopupAction);

  els.toastAction.addEventListener("click", () => {
    const action = toastActionHandler;
    if (!action) return;
    toastActionHandler = null;
    action();
  });

  window.addEventListener("resize", () => {
    if (!virusActive) return;
    Array.from(els.virusPopups.children).forEach((popup) => fitPopupInView(popup));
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

  window.setTimeout(startVirusPrank, VIRUS_START_DELAY);
})();
