(function () {
  try {
    var saved = localStorage.getItem('investanalytics_theme');
    var theme = saved === 'light' || saved === 'dark' ? saved : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#07151D' : '#EDF2F4');
  } catch (e) {}
})();
