// m1_auth page: login, register, logout, and "who am I".
'use strict';

const $ = (id) => document.getElementById(id);

function showBanner(text) {
  const b = $('error-banner');
  b.textContent = text;
  b.style.display = 'block';
}

function showMsg(text, ok) {
  const m = $('msg');
  m.textContent = text;
  m.className = 'msg ' + (ok ? 'ok' : 'err');
  m.style.display = 'block';
}

function clearMsgs() {
  $('msg').style.display = 'none';
  document.querySelectorAll('.field-error').forEach((el) => { el.textContent = ''; });
}

// Calls the auth API. Returns { status, body }, or null if the service is down
// (and shows a banner instead of crashing, like apiFetch in ../app.js).
async function authApi(method, path, data) {
  const opts = { method, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin' };
  if (data !== undefined) opts.body = JSON.stringify(data);
  try {
    const res = await fetch('/api/auth' + path, opts);
    if (res.status === 503) {
      showBanner('The login service is temporarily unavailable. Please try again later.');
      return null;
    }
    let body = {};
    try { body = await res.json(); } catch (e) { /* empty or non-JSON body */ }
    return { status: res.status, body };
  } catch (e) {
    showBanner('The login service is unreachable. Check your connection.');
    return null;
  }
}

function render(user) {
  $('signed-in').hidden = !user;
  $('signed-out').hidden = !!user;
  if (user) {
    $('who').textContent = user.username; // textContent: no HTML injection
    $('admin-tag').hidden = Number(user.is_admin) !== 1;
  }
}

async function refresh() {
  const r = await authApi('GET', '/me');
  if (!r) return;
  render(r.status === 200 ? r.body : null);
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearMsgs();
  const username = $('login-username').value.trim();
  const password = $('login-password').value;
  if (!username || !password) { showMsg('Enter your username and password.', false); return; }

  const r = await authApi('POST', '/login', { username, password });
  if (!r) return;
  if (r.status === 200) {
    e.target.reset();
    showMsg('Welcome back, ' + r.body.username + '!', true);
    render(r.body);
  } else if (r.status === 401) {
    showMsg('Wrong username or password.', false);
  } else {
    showMsg('Login failed (' + r.status + ').', false);
  }
});

$('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearMsgs();
  const username = $('reg-username').value.trim();
  const password = $('reg-password').value;

  const r = await authApi('POST', '/register', { username, password });
  if (!r) return;
  if (r.status === 201) {
    e.target.reset();
    showMsg('Account created. You can log in now.', true);
    $('login-username').value = r.body.username;
    $('login-password').focus();
  } else if (r.status === 409) {
    showMsg('That username is already taken.', false);
  } else if (r.status === 422 && r.body.fields) {
    Object.entries(r.body.fields).forEach(([field, problem]) => {
      const el = document.querySelector('#register-form .field-error[data-field="' + field + '"]');
      if (el) el.textContent = field + ' ' + problem;
    });
    showMsg('Please fix the highlighted fields.', false);
  } else {
    showMsg('Registration failed (' + r.status + ').', false);
  }
});

$('logout-btn').addEventListener('click', async () => {
  clearMsgs();
  const r = await authApi('POST', '/logout');
  if (!r) return;
  showMsg('You have been logged out.', true);
  render(null);
});

// The script tag is at the end of <body>, so the DOM is ready already.
refresh();
const productsLink = [...document.querySelectorAll('a')]
  .find((a) => a.textContent.trim() === 'Products');

if (productsLink) {
  productsLink.style.display = 'none';
  new MutationObserver(() => {
    productsLink.style.display = $('signed-out').hidden ? '' : 'none';
  }).observe($('signed-out'), { attributes: true, attributeFilter: ['hidden'] });
}