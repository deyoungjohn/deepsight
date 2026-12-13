(function () {
  var meta = document.querySelector('meta[name="color-scheme"]');
  var saved = null;
  try {
    var raw = localStorage.getItem("deepsight_theme");
    if (raw === "light" || raw === "dark") saved = raw;
  } catch (_) {}
  if (meta) meta.content = saved || "light dark";
  var resolved =
    saved ||
    (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  document.documentElement.setAttribute("data-theme", resolved);
})();
try { document.documentElement.dataset.routeKind = window.location.pathname.startsWith("/app") ? "app" : "public"; } catch (_) {}
