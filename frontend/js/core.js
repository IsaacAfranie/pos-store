/* ============================================================
   POS SYSTEM — Core JS: API client, Auth, Toast, Router
   ============================================================ */

const API_BASE = '/api';

// ── STATE ─────────────────────────────────────────────────────
const state = {
  token: localStorage.getItem('pos_token'),
  user:  JSON.parse(localStorage.getItem('pos_user') || 'null'),
  cart:  [],
  cartDiscount: null,
  cartCustomer: null,
};

// ── API CLIENT ────────────────────────────────────────────────
const api = {
  async request(method, path, body = null) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (state.token) opts.headers['Authorization'] = `Bearer ${state.token}`;
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(API_BASE + path, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
  },
  get   : (path)        => api.request('GET',    path),
  post  : (path, body)  => api.request('POST',   path, body),
  put   : (path, body)  => api.request('PUT',    path, body),
  delete: (path)        => api.request('DELETE', path),
};

// ── TOAST ─────────────────────────────────────────────────────
function toast(message, type = 'info') {
  const icons = { success: '✓', error: '✕', info: 'ℹ' };
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span>${icons[type] || '•'}</span> ${message}`;
  container.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.3s'; setTimeout(() => el.remove(), 300); }, 3200);
}

// ── FORMAT HELPERS ────────────────────────────────────────────
const fmt = {
  currency: (n) => `GHS ${parseFloat(n||0).toFixed(2)}`,
  date:     (d) => d ? new Date(d).toLocaleDateString('en-GB', {day:'2-digit',month:'short',year:'numeric'}) : '—',
  datetime: (d) => d ? new Date(d).toLocaleString('en-GB', {day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '—',
  num:      (n) => parseFloat(n||0).toLocaleString(),
};

// ── AUTH ──────────────────────────────────────────────────────
function setAuth(token, user) {
  state.token = token;
  state.user  = user;
  localStorage.setItem('pos_token', token);
  localStorage.setItem('pos_user',  JSON.stringify(user));
}

function logout() {
  state.token = null;
  state.user  = null;
  state.cart  = [];
  localStorage.removeItem('pos_token');
  localStorage.removeItem('pos_user');
  showLogin();
}

function isAdmin()   { return state.user?.role === 'admin'; }
function isManager() { return ['admin','manager'].includes(state.user?.role); }

// ── MODAL ─────────────────────────────────────────────────────
function openModal(title, bodyHTML, footerHTML = '') {
  closeModal();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'active-modal';
  overlay.innerHTML = `
    <div class="modal">
      <div class="modal-header">
        <h3>${title}</h3>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="modal-body">${bodyHTML}</div>
      ${footerHTML ? `<div class="modal-footer">${footerHTML}</div>` : ''}
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
}

function closeModal() {
  document.getElementById('active-modal')?.remove();
}

// ── CONFIRM DIALOG ────────────────────────────────────────────
function confirmDialog(message, onConfirm) {
  openModal('Confirm Action',
    `<p style="color:var(--text-2)">${message}</p>`,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-danger" onclick="closeModal();(${onConfirm})()">Confirm</button>`
  );
}

// ── LOADING STATE ─────────────────────────────────────────────
function loader(html = '') {
  return html || `<div class="page-loader"><div class="spinner"></div> Loading...</div>`;
}

// ── RENDER SIDEBAR USER ───────────────────────────────────────
function renderUserChip() {
  const u = state.user;
  if (!u) return;
  const initials = u.full_name.split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2);
  document.getElementById('user-avatar').textContent  = initials;
  document.getElementById('user-name').textContent    = u.full_name;
  document.getElementById('user-role').textContent    = u.role;
  // Show/hide admin-only nav items
  document.querySelectorAll('[data-role]').forEach(el => {
    const roles = el.dataset.role.split(',');
    el.style.display = roles.includes(u.role) ? '' : 'none';
  });
}
