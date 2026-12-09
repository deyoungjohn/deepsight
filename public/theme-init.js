(function () {
  try {
    var saved = localStorage.getItem("deepsight_theme");
    if (saved === "light" || saved === "dark") {
      document.documentElement.setAttribute("data-theme", saved);
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  } catch (_) {}
})();
