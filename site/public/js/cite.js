/* Cite this page: fills in the reader's own «accessed» date and copies the citation. Static, so a build never carries a build date. */
(function () {
  var months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var d = new Date(), today = d.getDate() + " " + months[d.getMonth()] + " " + d.getFullYear();
  var boxes = document.querySelectorAll(".ra-cite");
  for (var i = 0; i < boxes.length; i++) (function (box) {
    var dd = box.querySelector(".ra-cite-d"); if (dd) dd.textContent = today;
    var btn = box.querySelector(".ra-cite-c"), s = box.querySelector(".ra-cite-s"); if (!btn || !s) return;
    btn.addEventListener("click", function () {
      var t = s.textContent.replace(/\s+/g, " ").trim(), done = function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy citation"; }, 2000); };
      var sel = function () { var r = document.createRange(); r.selectNodeContents(s); var g = window.getSelection(); g.removeAllRanges(); g.addRange(r); btn.textContent = "Selected: copy it now"; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, sel); else sel();
    });
  })(boxes[i]);
})();
