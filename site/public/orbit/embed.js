/* The stub the Tree Canvas shows Orbit in. The canvas page's policy allows only same-origin frames and no inline script, and Orbit is one self-contained page with its own script, so the canvas
   fetches /orbit/shell.html, puts the family into it as text, and sends the whole page here. Only the parent window is listened to; this frame is sandboxed (no same-origin), so it cannot reach
   the canvas, its storage or its file. */
addEventListener('message', function (e) {
  if (e.source !== parent || parent === window || !e.data || typeof e.data.orbitHtml !== 'string') return;
  document.open(); document.write(e.data.orbitHtml); document.close();
}, { once: true });
parent.postMessage({ orbitReady: true }, '*');
