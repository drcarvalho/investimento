(function () {
  try {
    var saved = localStorage.getItem('investanalytics_theme');
    var theme = saved === 'light' || saved === 'dark' ? saved : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0A0F14' : '#F4F6F8');
  } catch (e) {}
})();
