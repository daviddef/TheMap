/* HOVER TEXT FOR EVERY BUTTON. David: «MAKE SURE WE HAVE HOVER TEXT OVER THE BUTTONS: I don't know what the attached button does». The browser's own title
   tooltip does not appear on an iPad or iPhone and is slow on a laptop, so this shows the same words as a small bubble: on hover (mouse), on focus (keyboard),
   and on a press-and-hold (touch, about half a second; the release after a hold does not press the button). The words are the element's `title` (or `data-tip`);
   once shown the title moves to `data-tip` and `aria-description`, so the browser does not show a second tooltip on top. Everything is textContent. */
(function () {
  "use strict";
  var tip = null, timer = 0, held = false, SEL = "button,a[title],summary[title],label[title],[role=tab],[data-tip]";
  /* buttons the page makes as it goes have no title in the markup: what they do is said here, by the words on them; an icon-only one says what its aria-label says */
  var SAY = {
    "Use this version": "Replaces the words in the box with Claude's tidied version.", "Keep mine": "Leaves the words in the box exactly as you wrote them.",
    "Put my words back": "Puts back the words as you first wrote them, before the tidy-up.", "Done": "Closes this and keeps what is in the box now.",
    "Copy the reply": "Copies the drafted reply so you can paste it into the post.", "Tidy with AI": "Claude rewrites your words as short plain sentences. You see both before anything changes.",
    "Save this plan with your story": "Adds the research plan to the saved story, marked as Claude's draft.", "Start a new story instead": "Leaves this saved story as it is and starts an empty one.",
    "Put my original words back": "The words as you first wrote them, before Tidy with AI. Saving then replaces the tidied version.",
    "Put the English in the box": "Replaces the box with the English version, so the page can read it.", "Translate on this device": "Translates in your browser. Nothing leaves this device.",
    "Translate with Claude": "Sends the words to Claude to translate. Only when you press this.", "Add": "Adds this to the story.", "write it myself": "Type your own answer instead of choosing one.",
    "Show events": "Shows what was happening in these places in the story's years.", "Hide events": "Hides those events again.", "Use this one": "Chooses this place for the name in the story."
  };
  function words(el) {
    var t = el.getAttribute("data-tip") || el.getAttribute("title"); if (t) return t;
    var x = (el.textContent || "").replace(/\s+/g, " ").trim(); if (SAY[x]) return SAY[x];
    var a = el.getAttribute("aria-label"); return a && a !== x ? a : "";
  }
  function hide() { clearTimeout(timer); if (tip && tip.parentNode) tip.parentNode.removeChild(tip); tip = null; }
  function show(el) {
    var t = words(el); if (!t) return;
    if (el.getAttribute("title")) { el.setAttribute("data-tip", t); el.removeAttribute("title"); if (!el.getAttribute("aria-description")) el.setAttribute("aria-description", t); }
    else if (!el.getAttribute("data-tip")) el.setAttribute("data-tip", t);
    hide();
    tip = document.createElement("div"); tip.className = "sp-tip"; tip.setAttribute("role", "tooltip"); tip.textContent = t;
    document.body.appendChild(tip);
    var r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, vw = document.documentElement.clientWidth;
    var x = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
    var y = r.bottom + 8; if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 8);
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  function target(e) { var el = e.target && e.target.closest ? e.target.closest(SEL) : null; return el && words(el) ? el : null; }
  document.addEventListener("pointerover", function (e) { if (e.pointerType === "touch") return; var el = target(e); if (el) { clearTimeout(timer); timer = setTimeout(function () { show(el); }, 350); } });
  document.addEventListener("pointerout", function (e) { if (e.pointerType !== "touch") hide(); });
  document.addEventListener("focusin", function (e) { var el = target(e); if (el && e.target.matches && e.target.matches(":focus-visible")) show(el); });
  document.addEventListener("focusout", hide);
  document.addEventListener("pointerdown", function (e) {
    held = false; if (e.pointerType !== "touch") { hide(); return; }
    var el = target(e); if (!el) { hide(); return; }
    clearTimeout(timer); timer = setTimeout(function () { held = true; show(el); }, 500);
  });
  function cancel() { clearTimeout(timer); }
  document.addEventListener("pointermove", function (e) { if (e.pointerType === "touch") cancel(); });
  document.addEventListener("pointercancel", cancel);
  document.addEventListener("pointerup", function (e) { cancel(); if (e.pointerType === "touch" && tip) setTimeout(hide, 2500); });
  /* the release after a hold is not a press */
  document.addEventListener("click", function (e) { if (held) { held = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener("contextmenu", function (e) { if (held && target(e)) e.preventDefault(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
  window.addEventListener("scroll", hide, { passive: true });
})();
