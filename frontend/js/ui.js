// Small UI helpers shared by all pages: icons, escaping, dates, toasts,
// confirm dialog, form errors. Exposed on window.TF.
(function () {
  'use strict';
  const TF = (window.TF = window.TF || {});

  // ---------- icons (inline SVG, stroke = currentColor) ----------
  const ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    tasks: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>',
    board: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M9 3v18M15 3v18"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0ZM12 9v4M12 17h.01"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7Z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M9.9 4.2A10.4 10.4 0 0 1 12 4c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.2 3.2M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M2 2l20 20M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1Z"/>',
    filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5Z"/>',
    trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/>',
    arrowRight: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
  };

  TF.icon = function icon(name, size = 18) {
    return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  };

  // ---------- XSS protection ----------
  // Anything that came from a user (task title, name...) must be escaped
  // before it goes into innerHTML, otherwise "<img onerror=...>" would run.
  TF.escapeHtml = function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  };
  const esc = TF.escapeHtml;

  // ---------- dates ----------
  // due_date is a calendar date string 'YYYY-MM-DD'. new Date('2026-12-18')
  // would be parsed as UTC midnight and can show the previous day in some
  // timezones, so we build a local date from the parts instead.
  TF.parseDate = (iso) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  TF.toISODate = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  TF.todayISO = () => TF.toISODate(new Date());
  TF.daysUntil = (iso) => Math.round((TF.parseDate(iso) - TF.parseDate(TF.todayISO())) / 86400000);

  TF.formatDate = (iso, opts = {}) => {
    const date = TF.parseDate(iso);
    const sameYear = date.getFullYear() === new Date().getFullYear();
    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), ...opts });
  };

  // 'YYYY-MM-DD HH:MM:SS' (server local time) → "5 min ago"
  TF.timeAgo = (timestamp) => {
    if (!timestamp) return '';
    const then = new Date(timestamp.replace(' ', 'T'));
    const seconds = Math.max(0, (Date.now() - then.getTime()) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
    const days = Math.floor(seconds / 86400);
    if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;
    return TF.formatDate(TF.toISODate(then));
  };

  // Human label + CSS class for a task's deadline
  TF.dueInfo = (task) => {
    if (!task.due_date) return { label: 'No due date', cls: '' };
    const date = TF.formatDate(task.due_date);
    if (task.status === 'Completed') return { label: date, cls: '' };
    const days = TF.daysUntil(task.due_date);
    if (days < 0) return { label: days === -1 ? 'Overdue · yesterday' : `Overdue · ${-days} days`, cls: 'due-overdue', overdue: true };
    if (days === 0) return { label: 'Due today', cls: 'due-today' };
    if (days === 1) return { label: 'Due tomorrow', cls: 'due-soon' };
    if (days <= 7) return { label: `Due in ${days} days`, cls: 'due-soon' };
    return { label: date, cls: '' };
  };

  TF.dueHtml = (task) => {
    const info = TF.dueInfo(task);
    return `<span class="due ${info.cls}" title="${task.due_date ? esc(TF.formatDate(task.due_date, { weekday: 'short', year: 'numeric' })) : ''}">${TF.icon(info.overdue ? 'alert' : 'calendar', 14)}${esc(info.label)}</span>`;
  };

  // ---------- badges ----------
  const slug = (s) => String(s).toLowerCase().replace(/\s+/g, '-');
  TF.statusClass = (status) => `status-${slug(status)}`;
  TF.priorityBadge = (priority) => `<span class="badge prio-${slug(priority)}">${esc(priority)}</span>`;
  TF.statusBadge = (status) => `<span class="badge ${TF.statusClass(status)}">${esc(status)}</span>`;
  TF.STATUSES = ['Pending', 'In Progress', 'Completed'];
  TF.PRIORITIES = ['High', 'Medium', 'Low'];

  TF.initials = (name) =>
    String(name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');

  TF.debounce = (fn, wait = 300) => {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  };

  // ---------- toasts ----------
  TF.toast = (message, type = 'success') => {
    let box = document.querySelector('.toasts');
    if (!box) {
      box = document.createElement('div');
      box.className = 'toasts';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      document.body.appendChild(box);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const iconName = type === 'error' ? 'x' : type === 'info' ? 'flag' : 'check';
    toast.innerHTML = `<span class="dot">${TF.icon(iconName, 13)}</span><span></span>`;
    toast.lastChild.textContent = message; // textContent = never interpreted as HTML
    box.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('leaving');
      setTimeout(() => toast.remove(), 220);
    }, type === 'error' ? 5000 : 3200);
  };

  // ---------- modal helper ----------
  // Creates a backdrop + dialog, handles Escape / backdrop click / focus.
  TF.openModal = ({ html, size = '', onClose } = {}) => {
    const previouslyFocused = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true">${html}</div>`;
    const dialog = backdrop.firstElementChild;

    function close(result) {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
      document.body.style.overflow = '';
      if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
      if (onClose) onClose(result);
    }
    function onKey(event) {
      if (event.key === 'Escape') close(null);
      if (event.key === 'Tab') {
        // keep keyboard focus inside the dialog
        const focusable = dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          last.focus();
          event.preventDefault();
        } else if (!event.shiftKey && document.activeElement === last) {
          first.focus();
          event.preventDefault();
        }
      }
    }
    backdrop.addEventListener('mousedown', (event) => {
      if (event.target === backdrop) close(null);
    });
    dialog.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => close(null)));
    document.addEventListener('keydown', onKey);
    document.body.appendChild(backdrop);
    document.body.style.overflow = 'hidden';
    const autofocus = dialog.querySelector('[autofocus]') || dialog.querySelector('input, select, textarea, button');
    if (autofocus) autofocus.focus();
    return { dialog, close };
  };

  // Promise-based confirm dialog: `if (await TF.confirm({...})) { ... }`
  TF.confirm = ({ title, message, confirmText = 'Confirm', danger = true }) =>
    new Promise((resolve) => {
      const { dialog, close } = TF.openModal({
        size: 'modal-sm',
        onClose: (result) => resolve(Boolean(result)),
        html: `
          <div class="modal-body" style="padding-top:22px">
            ${danger ? `<div class="confirm-icon">${TF.icon('trash', 20)}</div>` : ''}
            <h2 style="font-size:18px;margin-bottom:6px">${esc(title)}</h2>
            <p>${esc(message)}</p>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" data-close>Cancel</button>
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok autofocus>${esc(confirmText)}</button>
          </div>`,
      });
      dialog.querySelector('[data-ok]').addEventListener('click', () => close(true));
    });

  // ---------- form helpers ----------
  TF.setLoading = (button, loading, loadingText) => {
    if (loading) {
      button.dataset.label = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span class="spinner"></span>${esc(loadingText || 'Please wait…')}`;
    } else {
      button.disabled = false;
      if (button.dataset.label) button.innerHTML = button.dataset.label;
    }
  };

  TF.clearErrors = (form) => {
    form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    form.querySelectorAll('.field-error').forEach((el) => {
      el.textContent = '';
    });
  };

  // errors: { fieldName: 'message' } – matches inputs by name attribute
  TF.showErrors = (form, errors) => {
    let first = null;
    Object.entries(errors || {}).forEach(([name, message]) => {
      const input = form.elements[name];
      const holder = form.querySelector(`[data-error-for="${name}"]`);
      if (input && input.classList) input.classList.add('is-invalid');
      if (holder) holder.textContent = message;
      if (!first && input && input.focus) first = input;
    });
    if (first) first.focus();
    return Object.keys(errors || {}).length > 0;
  };

  TF.setTheme = (theme) => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('tf-theme', theme);
    } catch {
      /* ignore */
    }
    document.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
  };
  TF.getTheme = () => document.documentElement.getAttribute('data-theme') || 'light';
})();
