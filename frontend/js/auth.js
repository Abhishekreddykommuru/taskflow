// Login and registration pages.
(function () {
  'use strict';
  const TF = window.TF;
  const page = document.body.dataset.page;
  const alertBox = document.getElementById('form-alert');
  const params = new URLSearchParams(location.search);

  // Only allow redirects to our own pages ("/tasks"), never "//evil.com"
  // – otherwise ?next= would be an open-redirect vulnerability.
  function nextUrl() {
    const next = params.get('next');
    return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
  }

  function showAlert(message, type = 'error') {
    alertBox.className = `alert alert-${type}`;
    alertBox.textContent = message;
    alertBox.hidden = false;
  }

  // icons + show/hide password buttons
  document.querySelectorAll('[data-icon]').forEach((el) => {
    el.insertAdjacentHTML('afterbegin', TF.icon(el.dataset.icon, Number(el.dataset.iconSize) || 18));
  });
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    const input = btn.previousElementSibling;
    const paint = () => {
      const hidden = input.type === 'password';
      btn.innerHTML = TF.icon(hidden ? 'eye' : 'eyeOff', 18);
      btn.setAttribute('aria-label', hidden ? 'Show password' : 'Hide password');
    };
    paint();
    btn.addEventListener('click', () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      paint();
    });
  });

  // Already logged in? Skip the form.
  api.get('/auth/me', { redirectOn401: false }).then(() => location.replace(nextUrl())).catch(() => {});

  if (params.get('expired')) showAlert('Your session has expired. Please log in again.', 'info');

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  // ---------- login ----------
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      TF.clearErrors(loginForm);
      alertBox.hidden = true;

      const email = loginForm.elements.email.value.trim();
      const password = loginForm.elements.password.value;
      const errors = {};
      if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address';
      if (!password) errors.password = 'Enter your password';
      if (TF.showErrors(loginForm, errors)) return;

      const button = loginForm.querySelector('[type="submit"]');
      TF.setLoading(button, true, 'Logging in…');
      try {
        await api.post('/auth/login', { email, password }, { redirectOn401: false });
        location.replace(nextUrl());
      } catch (err) {
        TF.setLoading(button, false);
        showAlert(err.message);
        loginForm.elements.password.value = '';
        loginForm.elements.password.focus();
      }
    });
  }

  // ---------- register ----------
  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    const meter = document.getElementById('strength');
    const meterText = document.getElementById('strength-text');
    const LABELS = ['Use 8+ characters with letters and numbers.', 'Weak', 'Fair', 'Good', 'Strong'];

    function score(pw) {
      if (!pw) return 0;
      let s = 0;
      if (pw.length >= 8) s += 1;
      if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s += 1;
      if (/\d/.test(pw)) s += 1;
      if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 14) s += 1;
      return Math.max(1, s);
    }
    registerForm.elements.password.addEventListener('input', (event) => {
      const s = score(event.target.value);
      meter.dataset.score = s;
      meterText.textContent = event.target.value ? `Password strength: ${LABELS[s]}` : LABELS[0];
    });

    function validate(data) {
      const errors = {};
      if (data.name.length < 2) errors.name = 'Name must be at least 2 characters';
      if (!EMAIL_RE.test(data.email)) errors.email = 'Enter a valid email address';
      if (data.password.length < 8) errors.password = 'Password must be at least 8 characters';
      else if (!/[A-Za-z]/.test(data.password) || !/\d/.test(data.password)) {
        errors.password = 'Include at least one letter and one number';
      }
      if (data.confirm !== data.password) errors.confirm = 'Passwords do not match';
      return errors;
    }

    registerForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      TF.clearErrors(registerForm);
      alertBox.hidden = true;

      const data = {
        name: registerForm.elements.name.value.trim(),
        email: registerForm.elements.email.value.trim(),
        password: registerForm.elements.password.value,
        confirm: registerForm.elements.confirm.value,
      };
      if (TF.showErrors(registerForm, validate(data))) return;

      const button = registerForm.querySelector('[type="submit"]');
      TF.setLoading(button, true, 'Creating account…');
      try {
        const { confirm, ...body } = data; // confirm is only checked in the browser
        await api.post('/auth/register', body, { redirectOn401: false });
        location.replace('/');
      } catch (err) {
        TF.setLoading(button, false);
        // 409 duplicate email / 400 validation → show next to the field
        if (!TF.showErrors(registerForm, err.details)) showAlert(err.message);
      }
    });
  }
})();
