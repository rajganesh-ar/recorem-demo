/* Recorem careers embed. Usage: <div data-recorem="client-id"></div><script src="https://…/embed.js" async></script> */
(function () {
  var me = document.currentScript;
  if (!me) return;
  var base = new URL(me.src).origin;
  function start() {
    document.querySelectorAll("[data-recorem]").forEach(function (box) {
      if (box.querySelector("iframe")) return;
      var id = box.getAttribute("data-recorem");
      if (!/^[a-z0-9-]{1,40}$/.test(id)) return;
      var f = document.createElement("iframe");
      f.src = base + "/careers/" + id;
      f.title = "Open jobs";
      f.style.cssText = "width:100%;border:0;min-height:320px;display:block";
      box.appendChild(f);
      addEventListener("message", function (e) {
        if (e.origin !== base || e.source !== f.contentWindow || !e.data || e.data.recorem !== id) return;
        f.style.height = Math.min(6000, Math.max(320, Math.ceil(Number(e.data.height) || 0))) + "px";
      });
    });
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", start);
  else start();
})();
