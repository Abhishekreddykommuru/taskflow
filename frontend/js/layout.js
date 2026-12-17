// Shared layout for logged-in pages: checks the session, builds the sidebar,
// wires the mobile menu, theme toggle and logout.
// Pages wait for `TF.ready` (resolves with the current user) before loading data.
(function () {
  'use strict';
  const TF = window.TF;
  const esc = TF.escapeHtml;

  const NAV = [
    { page: 'dashboard', href: '/', label: 'Dashboard', icon: 'dashboard' },
    { page: 'tasks', href: '/tasks', label: 'My Tasks', icon: 'tasks' },
    { page: 'board', href: '/board', label: 'Task Board', icon: 'board' },
  ];
  const ACCOUNT = [{ page: 'profile', href: '/profile', label: 'Profile & settings', icon: 'user' }];

  const LOGO = `<svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#6D28D9"/>
      <path d="M9 16.5l4.2 4.2L23 11" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  TF.LOGO = LOGO;

  function navLinks(items, current) {
    return items
      .map(
        (item) => `<a href="${item.href}" class="${item.page === current ? 'active' : ''}" ${item.page === current ? 'aria-current="page"' : ''}>
          ${TF.icon(item.icon, 19)}<span>${item.label}</span>${item.page === 'tasks' ? '<span class="count" id="nav-overdue" hidden></span>' : ''}</a>`,
      )
      .join('');
  }

  function renderSidebar(user) {
    const current = document.body.dataset.page;
    const sidebar = document.getElementById('sidebar');
    sidebar.innerHTML = `
      <a class="brand" href="/">${LOGO}<span>TaskFlow</span></a>
      <nav class="nav" aria-label="Main">
        <div class="nav-label">Workspace</div>
        ${navLinks(NAV, current)}
        <div class="nav-label">Account</div>
        ${navLinks(ACCOUNT, current)}
      </nav>
      <div class="sidebar-footer">
        <button class="btn btn-ghost btn-sm" id="theme-toggle" type="button"></button>
        <div class="user-card">
          <div class="avatar">${esc(TF.initials(user.name))}</div>
          <div class="meta"><div class="name">${esc(user.name)}</div><div class="email">${esc(user.email)}</div></div>
          <button class="icon-btn" id="logout-btn" type="button" title="Log out" aria-label="Log out">${TF.icon('logout', 18)}</button>
        </div>
      </div>`;

    const themeBtn = document.getElementById('theme-toggle');
    const paintTheme = () => {
      const dark = TF.getTheme() === 'dark';
      themeBtn.innerHTML = `${TF.icon(dark ? 'sun' : 'moon', 16)}<span>${dark ? 'Light mode' : 'Dark mode'}</span>`;
    };
    paintTheme();
    themeBtn.addEventListener('click', () => TF.setTheme(TF.getTheme() === 'dark' ? 'light' : 'dark'));
    document.addEventListener('themechange', paintTheme);

    document.getElementById('logout-btn').addEventListener('click', async () => {
      try {
        await api.post('/auth/logout');
      } finally {
        location.replace('/login');
      }
    });
  }

  // Overdue badge next to "My Tasks" – pages call this after loading stats.
  TF.setOverdueBadge = (count) => {
    const badge = document.getElementById('nav-overdue');
    if (!badge) return;
    badge.hidden = !count;
    badge.textContent = count;
    badge.title = `${count} overdue`;
  };

  function wireMobileMenu() {
    const menuBtn = document.getElementById('menu-btn');
    if (menuBtn) {
      menuBtn.innerHTML = TF.icon('menu', 20);
      menuBtn.addEventListener('click', () => document.body.classList.toggle('nav-open'));
    }
    const overlay = document.querySelector('.sidebar-overlay');
    if (overlay) overlay.addEventListener('click', () => document.body.classList.remove('nav-open'));
  }

  // Fill in any [data-icon] placeholders in the static HTML
  document.querySelectorAll('[data-icon]').forEach((el) => {
    el.insertAdjacentHTML('afterbegin', TF.icon(el.dataset.icon, Number(el.dataset.iconSize) || 18));
  });

  wireMobileMenu();

  // Who is logged in? If nobody, api.js redirects to /login.
  TF.ready = api.get('/auth/me').then(({ user }) => {
    TF.user = user;
    renderSidebar(user);
    document.body.classList.remove('is-loading');
    return user;
  }).catch((err) => {
    document.body.classList.remove('is-loading');
    TF.toast(err.message, 'error');
    throw err;
  });
})();
