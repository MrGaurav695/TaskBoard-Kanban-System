/* =========================================================
   TaskBoard – shared UI helpers (icons, toasts, dialogs,
   theme toggle, user menu). Loaded in <head> on every page.
   Does NOT touch your API/auth logic.
   ========================================================= */
(function () {
  // ---- Theme (set immediately to avoid a flash) ----
  const THEME_KEY = 'tb-theme';
  function preferredTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved) return saved;
    } catch (e) {}
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', preferredTheme());

  // ---- Icons (Lucide-style, stroke) ----
  const PATHS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    'check-circle': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'arrow-left': '<path d="m12 19-7-7 7-7M19 12H5"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/>',
    pencil: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
    layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
    kanban: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 7v7M12 7v4M16 7v9"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 7L2 7"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    'check-square': '<path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    'more-h': '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20"/>'
  };

  function svg(name, size, cls) {
    const p = PATHS[name] || '';
    size = size || 18;
    return '<svg class="icon ' + (cls || '') + '" width="' + size + '" height="' + size +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }

  // Replace <i data-icon="name" data-size="16"></i> with inline SVG
  function hydrate(root) {
    (root || document).querySelectorAll('i[data-icon]').forEach(el => {
      el.outerHTML = svg(el.dataset.icon, Number(el.dataset.size) || 18, el.className || '');
    });
  }

  // ---- Avatars ----
  const PALETTE = ['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#eab308', '#10b981', '#14b8a6', '#0ea5e9', '#3b82f6'];
  function colorFor(str) {
    let h = 0;
    str = String(str || '');
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return PALETTE[h % PALETTE.length];
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function initials(name) {
    if (window.API && API.getInitials) return API.getInitials(name);
    return String(name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  }
  function avatar(name, size, extra) {
    size = size || 28;
    const fs = Math.max(9, Math.round(size * 0.38));
    return '<span class="avatar" ' + (extra || '') + ' style="width:' + size + 'px;height:' + size + 'px;font-size:' + fs +
      'px;background:' + colorFor(name) + '" title="' + esc(name) + '">' + esc(initials(name)) + '</span>';
  }

  // ---- Toasts ----
  function toast(message, type) {
    type = type || 'success';
    let host = document.getElementById('toasts');
    if (!host) {
      host = document.createElement('div');
      host.id = 'toasts';
      host.setAttribute('role', 'status');
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    const icon = type === 'error' ? 'alert' : type === 'info' ? 'info' : 'check-circle';
    const el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.innerHTML = svg(icon, 18) + '<span>' + esc(message) + '</span>';
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 250);
    }, 3200);
  }

  // ---- Dialogs (replace alert/confirm/prompt) ----
  function dialog(opts) {
    return new Promise(resolve => {
      const wrap = document.createElement('div');
      wrap.className = 'modal-backdrop open';
      wrap.innerHTML =
        '<div class="modal modal-sm" role="dialog" aria-modal="true">' +
          '<form class="dialog-body">' +
            (opts.danger ? '<div class="dialog-icon danger">' + svg('alert', 22) + '</div>' : '') +
            '<h3>' + esc(opts.title) + '</h3>' +
            (opts.message ? '<p class="dialog-msg">' + esc(opts.message) + '</p>' : '') +
            (opts.input ? '<input class="dialog-input" type="text" required maxlength="120" value="' + esc(opts.value || '') + '" placeholder="' + esc(opts.placeholder || '') + '" />' : '') +
            '<div class="dialog-actions">' +
              '<button type="button" class="btn btn-light" data-cancel>Cancel</button>' +
              '<button type="submit" class="btn ' + (opts.danger ? 'btn-danger' : '') + '">' + esc(opts.confirmText || 'OK') + '</button>' +
            '</div>' +
          '</form>' +
        '</div>';
      document.body.appendChild(wrap);
      document.body.classList.add('modal-open');
      const form = wrap.querySelector('form');
      const input = wrap.querySelector('input');
      const finish = val => {
        document.removeEventListener('keydown', onKey, true);
        wrap.remove();
        if (!document.querySelector('.modal-backdrop.open')) document.body.classList.remove('modal-open');
        resolve(val);
      };
      const onKey = e => {
        if (e.key === 'Escape') { e.stopPropagation(); finish(opts.input ? null : false); }
      };
      document.addEventListener('keydown', onKey, true);
      wrap.addEventListener('mousedown', e => { if (e.target === wrap) finish(opts.input ? null : false); });
      wrap.querySelector('[data-cancel]').onclick = () => finish(opts.input ? null : false);
      form.onsubmit = e => { e.preventDefault(); finish(opts.input ? input.value.trim() : true); };
      setTimeout(() => (input || wrap.querySelector('button[type=submit]')).focus(), 30);
      if (input) input.select();
    });
  }
  const confirmDialog = (title, message, confirmText) =>
    dialog({ title, message, confirmText: confirmText || 'Delete', danger: true });
  const promptDialog = (title, value, confirmText) =>
    dialog({ title, input: true, value, confirmText: confirmText || 'Save' });

  // ---- Modal helpers (open/close with Esc + backdrop click) ----
  function openModal(el) {
    el.classList.add('open');
    document.body.classList.add('modal-open');
    const first = el.querySelector('input:not([type=hidden]), textarea, select');
    if (first) setTimeout(() => first.focus(), 40);
  }
  function closeModal(el) {
    el.classList.remove('open');
    if (!document.querySelector('.modal-backdrop.open')) document.body.classList.remove('modal-open');
  }
  function wireModal(el) {
    el.addEventListener('mousedown', e => { if (e.target === el) closeModal(el); });
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = [...document.querySelectorAll('.modal-backdrop.open')].pop();
    if (open && !open.querySelector('.dialog-body')) closeModal(open);
  });

  // ---- Theme toggle + user menu ----
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
  }
  function toggleTheme() {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  }

  // Builds the avatar dropdown. Expects #userMenu in the page.
  function mountUserMenu(user, onLogout) {
    const host = document.getElementById('userMenu');
    if (!host || !user) return;
    const name = user.name || 'User';
    host.innerHTML =
      '<button class="user-btn" id="userBtn" aria-haspopup="true" aria-expanded="false">' +
        avatar(name, 30) + '<span class="user-name">' + esc(name.split(' ')[0]) + '</span>' + svg('chevron-down', 14) +
      '</button>' +
      '<div class="menu" role="menu">' +
        '<div class="menu-head"><strong>' + esc(name) + '</strong>' + (user.email ? '<span>' + esc(user.email) + '</span>' : '') + '</div>' +
        '<button class="menu-item" id="themeItem" role="menuitem">' +
          '<span class="only-light">' + svg('moon', 17) + '</span><span class="only-dark">' + svg('sun', 17) + '</span>' +
          '<span class="only-light">Dark mode</span><span class="only-dark">Light mode</span>' +
        '</button>' +
        '<button class="menu-item danger" id="logoutItem" role="menuitem">' + svg('log-out', 17) + 'Log out</button>' +
      '</div>';
    const btn = host.querySelector('#userBtn');
    const setOpen = v => { host.classList.toggle('open', v); btn.setAttribute('aria-expanded', String(v)); };
    btn.onclick = e => { e.stopPropagation(); setOpen(!host.classList.contains('open')); };
    document.addEventListener('click', e => { if (!host.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });
    host.querySelector('#themeItem').onclick = () => { toggleTheme(); setOpen(false); };
    host.querySelector('#logoutItem').onclick = onLogout;
  }

  // Show/hide password buttons: <button data-toggle-pass="inputId">
  function wirePasswordToggles() {
    document.querySelectorAll('[data-toggle-pass]').forEach(b => {
      b.innerHTML = svg('eye', 18);
      b.onclick = () => {
        const inp = document.getElementById(b.dataset.togglePass);
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        b.innerHTML = svg(show ? 'eye-off' : 'eye', 18);
      };
    });
  }

  // Friendly date: "Dec 10" and relative status
  function dueInfo(dateStr, isDone) {
    if (!dateStr) return null;
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d)) return { label: dateStr, cls: '' };
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const diff = Math.round((d - t) / 86400000);
    const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    if (isDone) return { label, cls: '' };
    if (diff < 0) return { label: label + ' · ' + Math.abs(diff) + 'd overdue', cls: 'overdue-text' };
    if (diff === 0) return { label: 'Today', cls: 'soon' };
    if (diff === 1) return { label: 'Tomorrow', cls: 'soon' };
    if (diff <= 3) return { label, cls: 'soon' };
    return { label, cls: '' };
  }

  window.UI = {
    svg, hydrate, avatar, colorFor, esc, toast, confirmDialog, promptDialog,
    openModal, closeModal, wireModal, mountUserMenu, wirePasswordToggles, toggleTheme, setTheme, dueInfo
  };

  document.addEventListener('DOMContentLoaded', () => {
    hydrate();
    wirePasswordToggles();
    document.querySelectorAll('.modal-backdrop').forEach(wireModal);
    document.querySelectorAll('[data-theme-toggle]').forEach(b => {
      b.onclick = toggleTheme;
    });
  });
})();
