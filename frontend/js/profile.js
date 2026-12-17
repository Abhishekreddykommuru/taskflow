// Profile & settings page.
(function () {
  'use strict';
  const TF = window.TF;
  const esc = TF.escapeHtml;
  const $ = (id) => document.getElementById(id);

  function renderCard(user) {
    const since = TF.formatDate(user.created_at.slice(0, 10), { year: 'numeric' });
    const open = user.task_count - user.completed_count;
    $('profile-card').innerHTML = `
      <div class="avatar avatar-lg">${esc(TF.initials(user.name))}</div>
      <h2>${esc(user.name)}</h2>
      <p class="email">${esc(user.email)}</p>
      <p class="card-sub" style="margin-top:8px">Member since ${esc(since)}</p>
      <div class="profile-stats">
        <div><b>${user.task_count}</b><span>Tasks</span></div>
        <div><b>${user.completed_count}</b><span>Completed</span></div>
        <div><b>${open}</b><span>Open</span></div>
      </div>`;
  }

  function fillForm(user) {
    const form = $('profile-form');
    form.elements.name.value = user.name;
    form.elements.email.value = user.email;
  }

  // ---------- personal info ----------
  $('profile-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    TF.clearErrors(form);
    const data = { name: form.elements.name.value.trim(), email: form.elements.email.value.trim() };
    const errors = {};
    if (data.name.length < 2) errors.name = 'Name must be at least 2 characters';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) errors.email = 'Enter a valid email address';
    if (TF.showErrors(form, errors)) return;

    const button = form.querySelector('[type="submit"]');
    TF.setLoading(button, true, 'Saving…');
    try {
      const { user } = await api.put('/users/me', data);
      TF.user = user;
      renderCard(user);
      fillForm(user);
      document.querySelector('.user-card .name').textContent = user.name;
      document.querySelector('.user-card .email').textContent = user.email;
      document.querySelector('.user-card .avatar').textContent = TF.initials(user.name);
      TF.toast('Profile updated');
    } catch (err) {
      if (!TF.showErrors(form, err.details)) TF.toast(err.message, 'error');
    } finally {
      TF.setLoading(button, false);
    }
  });

  // ---------- password ----------
  $('password-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    TF.clearErrors(form);
    const currentPassword = form.elements.currentPassword.value;
    const newPassword = form.elements.newPassword.value;
    const confirmPassword = form.elements.confirmPassword.value;
    const errors = {};
    if (!currentPassword) errors.currentPassword = 'Enter your current password';
    if (newPassword.length < 8) errors.newPassword = 'Password must be at least 8 characters';
    else if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) errors.newPassword = 'Include at least one letter and one number';
    if (confirmPassword !== newPassword) errors.confirmPassword = 'Passwords do not match';
    if (TF.showErrors(form, errors)) return;

    const button = form.querySelector('[type="submit"]');
    TF.setLoading(button, true, 'Updating…');
    try {
      await api.put('/users/me/password', { currentPassword, newPassword });
      form.reset();
      TF.toast('Password updated');
    } catch (err) {
      if (!TF.showErrors(form, err.details)) TF.toast(err.message, 'error');
    } finally {
      TF.setLoading(button, false);
    }
  });

  // ---------- theme ----------
  function paintThemeSwitch() {
    document.querySelectorAll('[data-theme-value]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themeValue === TF.getTheme());
    });
  }
  $('theme-switch').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-theme-value]');
    if (btn) TF.setTheme(btn.dataset.themeValue);
  });
  document.addEventListener('themechange', paintThemeSwitch);
  paintThemeSwitch();

  // ---------- delete account ----------
  $('delete-account-btn').addEventListener('click', () => {
    const { dialog, close } = TF.openModal({
      size: 'modal-sm',
      html: `
        <form novalidate>
          <div class="modal-body" style="padding-top:22px">
            <div class="confirm-icon">${TF.icon('alert', 20)}</div>
            <h2 style="font-size:18px;margin-bottom:6px">Delete your account?</h2>
            <p style="margin-bottom:16px">This permanently deletes your account and <b>all ${TF.user.task_count} of your tasks</b>. Enter your password to confirm.</p>
            <div class="field">
              <label for="del-password">Password</label>
              <input class="input" type="password" id="del-password" name="password" autocomplete="current-password" autofocus>
              <div class="field-error" data-error-for="password"></div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-close>Cancel</button>
            <button type="submit" class="btn btn-danger">Delete account</button>
          </div>
        </form>`,
    });
    const form = dialog.querySelector('form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      TF.clearErrors(form);
      const password = form.elements.password.value;
      if (!password) return TF.showErrors(form, { password: 'Enter your password' });
      const button = form.querySelector('[type="submit"]');
      TF.setLoading(button, true, 'Deleting…');
      try {
        await api.delete('/users/me', { password });
        close();
        location.replace('/register');
      } catch (err) {
        TF.setLoading(button, false);
        if (!TF.showErrors(form, err.details)) TF.toast(err.message, 'error');
      }
    });
  });

  TF.ready.then((user) => {
    renderCard(user);
    fillForm(user);
  });
})();
