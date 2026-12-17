// Runs in <head> before the page paints, so there's no light→dark flash.
// (A separate file, not an inline script, because our CSP blocks inline JS.)
(function () {
  var saved = null;
  try { saved = localStorage.getItem('tf-theme'); } catch (e) { /* private mode */ }
  var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
})();
