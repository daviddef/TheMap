/* THE PICTURES OF A STORY, kept in this browser. A story's words travel (the research file, the six-word copy); its pictures do not: they are
   large, and they are the reader's own papers. Each is shrunk to 1600px on its longest side and kept in IndexedDB under "storyId/pieceId", so
   My story can show it beside the reading that was taken from it. Nothing here sends anything anywhere. Classic script. */
(function (root) {
  "use strict";
  var DB = "ra-story-pics", OS = "pics", MAX_EDGE = 1600;
  function open() {
    return new Promise(function (ok, fail) {
      if (!root.indexedDB) { fail(new Error("This browser keeps no pictures.")); return; }
      var r; try { r = root.indexedDB.open(DB, 1); } catch (e) { fail(e); return; }
      r.onupgradeneeded = function () { r.result.createObjectStore(OS); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { fail(r.error || new Error("blocked")); };
    });
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (ok, fail) {
        var t = db.transaction(OS, mode), req = fn(t.objectStore(OS));
        t.oncomplete = function () { db.close(); ok(req && req.result); };
        t.onerror = t.onabort = function () { db.close(); fail(t.error || new Error("not kept")); };
      });
    });
  }
  function dims(w, h, edge) { var k = Math.min(1, (edge || MAX_EDGE) / Math.max(w, h, 1)); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; }
  /* a picture file, shrunk: {blob, data} where data is the base64 a reading is sent as */
  /* opts {edge, q} make a smaller copy for a phone that would not send the full one; the default is the 1600 px kept copy */
  function shrink(f, opts) {
    opts = opts || {};
    return new Promise(function (ok, fail) {
      var img = new Image(), url = URL.createObjectURL(f);
      img.onload = function () {
        var d = dims(img.naturalWidth, img.naturalHeight, opts.edge), cv = document.createElement("canvas");
        cv.width = d.w; cv.height = d.h; cv.getContext("2d").drawImage(img, 0, 0, d.w, d.h); URL.revokeObjectURL(url);
        cv.toBlob(function (b) {
          if (!b) { fail(new Error("That picture could not be shrunk.")); return; }
          var fr = new FileReader(); fr.onload = function () { ok({ blob: b, data: String(fr.result).split(",")[1] }); }; fr.onerror = function () { fail(new Error("That picture could not be read.")); }; fr.readAsDataURL(b);
        }, "image/jpeg", opts.q || 0.85);
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error("That picture could not be opened.")); };
      img.src = url;
    });
  }
  /* A picture, copied into memory. A blob that comes out of IndexedDB can be a window on a file the browser keeps (iPhone Safari does): delete the record and
     the picture goes blank, a broken-image mark where the thumbnail was. The bytes are read out first, so the copy outlives the record. */
  function own(b) {
    return new Promise(function (ok, fail) {
      if (!b || typeof FileReader === "undefined") { ok(b || null); return; }
      var fr = new FileReader();
      fr.onload = function () { ok(new Blob([fr.result], { type: b.type || "image/jpeg" })); };
      fr.onerror = function () { fail(fr.error || new Error("That picture could not be read.")); };
      fr.readAsArrayBuffer(b);
    });
  }
  /* A picture, big. Tapping a thumbnail shows it here: the whole picture, to the edges of the screen, closed by a tap, the button or Escape. Text and an image only. */
  function view(url, alt) {
    if (typeof document === "undefined" || !url) return;
    var old = document.getElementById("ra-pic-view"); if (old) old.remove();
    if (!document.getElementById("ra-pic-view-css")) {
      var st = document.createElement("style"); st.id = "ra-pic-view-css";
      st.textContent = "#ra-pic-view{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(10,14,18,.92);padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0);touch-action:pinch-zoom}" +
        "#ra-pic-view img{max-width:100%;max-height:100%;object-fit:contain;display:block}" +
        "#ra-pic-view button{position:absolute;top:max(12px,env(safe-area-inset-top,0px));right:max(12px,env(safe-area-inset-right,0px));font:600 15px/1 system-ui,sans-serif;padding:12px 16px;border-radius:999px;border:1px solid #fff8;background:#000a;color:#fff;cursor:pointer}";
      document.head.appendChild(st);
    }
    var prev = document.activeElement, box = document.createElement("div"), im = document.createElement("img"), x = document.createElement("button");
    box.id = "ra-pic-view"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", alt || "Your picture");
    im.src = url; im.alt = alt || "Your picture"; x.type = "button"; x.textContent = "Close";
    function close() { document.removeEventListener("keydown", key, true); box.remove(); try { if (prev && prev.focus) prev.focus(); } catch (e) { /* none */ } }
    function key(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
    box.addEventListener("click", close); x.addEventListener("click", close); document.addEventListener("keydown", key, true);
    box.append(im, x); document.body.appendChild(box); x.focus();
  }
  var api = {
    shrink: shrink, dims: dims, own: own, view: view,
    put: function (key, blob) { return tx("readwrite", function (os) { return os.put(blob, String(key)); }); },
    get: function (key) { return tx("readonly", function (os) { return os.get(String(key)); }).then(function (b) { return b ? own(b) : null; }); },
    del: function (key) { return tx("readwrite", function (os) { return os.delete(String(key)); }); },
    delStory: function (id) { return tx("readwrite", function (os) { return os.delete(root.IDBKeyRange.bound(String(id) + "/", String(id) + "/￿")); }); }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryPics = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
