// Shared behaviour for the reference screens: the light/dark switch and the app header.
// Each screen's own behaviour lives inline in that screen.

(function () {
  const root = document.documentElement;
  try {
    const saved = localStorage.getItem('pb-theme');
    if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  } catch (e) {}

  const sun = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const moon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  function isDark() {
    const t = root.dataset.theme;
    return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function syncButtons() {
    document.querySelectorAll('.mode').forEach((b) => {
      b.innerHTML = isDark() ? sun : moon;
      b.setAttribute('aria-label', `Switch to ${isDark() ? 'light' : 'dark'} mode`);
    });
  }

  const LOGO = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke-width="2.5"><path d="M7 4v16" stroke="var(--ink)"/><path d="M7 18c0-5 10-3 10-9" stroke="var(--accent)"/><circle cx="7" cy="19" r="2.5" fill="var(--surface-solid)" stroke="var(--ink)"/><circle cx="7" cy="5" r="2.5" fill="var(--surface-solid)" stroke="var(--ink)"/><circle cx="17" cy="8" r="2.5" fill="var(--surface-solid)" stroke="var(--accent)"/></svg>';

  // <header class="top" data-crumbs="Project|project.html;Doc" data-user="ben">
  function buildHeader(h) {
    const crumbs = (h.dataset.crumbs || '').split(';').filter(Boolean).map((c) => {
      const [label, href] = c.split('|');
      return href ? `<a href="${href}">${label}</a>` : `<b>${label}</b>`;
    }).join('<span aria-hidden="true">/</span>');
    const user = h.dataset.user;
    const name = user ? user[0].toUpperCase() + user.slice(1) : '';
    h.innerHTML = `
      <a class="brand" href="index.html">${LOGO}PepperBranch</a>
      <nav class="crumbs" aria-label="Breadcrumb">${crumbs}</nav>
      <button class="mode" type="button"></button>
      ${user ? `<a class="who by-${user}" href="profile.html" aria-label="Your profile, ${name}"><span class="av" aria-hidden="true">${name[0]}</span><span>${name}</span></a>` : ''}`;
  }

  // Reference build only: <nav class="demo" data-states="Normal|;Empty|empty"> switches ?state=.
  const state = new URLSearchParams(location.search).get('state') || '';
  function buildDemo(n) {
    n.setAttribute('aria-label', 'Demo states');
    n.innerHTML = '<span>Demo</span>' + n.dataset.states.split(';').map((s) => {
      const [label, value] = s.split('|');
      const href = value ? `?state=${value}` : location.pathname.split('/').pop();
      return `<a href="${href}"${value === state ? ' aria-current="page"' : ''}>${label}</a>`;
    }).join('');
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('header.top').forEach(buildHeader);
    document.querySelectorAll('nav.demo').forEach(buildDemo);
    syncButtons();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.mode')) return;
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('pb-theme', root.dataset.theme); } catch (err) {}
    syncButtons();
  });

  window.PB = {
    state,
    esc: (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  };
})();
