(function () {
  try {
    var saved = localStorage.getItem('investanalytics_theme');
    var theme = saved === 'light' || saved === 'dark' ? saved : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a1120' : '#f3f6fb');
  } catch (e) {}
})();
