/* ============================================================
   POS SYSTEM — App Router, Login, Dashboard
   ============================================================ */

window.TAX_RATE = 0; // Will be read from env via server if needed

// ── CLOCK ────────────────────────────────────────────────────
function startClock() {
  const el = document.getElementById('topbar-date');
  const tick = () => {
    if (el) el.textContent = new Date().toLocaleString('en-GB', {
      weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  };
  tick();
  setInterval(tick, 1000);
}

// ── PAGE TITLE ────────────────────────────────────────────────
function setPageTitle(title) {
  document.getElementById('topbar-title').textContent = title;
  document.title = `${title} — POS System`;
}

// ── LOGIN ────────────────────────────────────────────────────
async function doLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl    = document.getElementById('login-error');
  const btn      = document.getElementById('login-btn');

  if (!username || !password) {
    errEl.innerHTML = '<div class="alert alert-error">Please enter username and password.</div>';
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div> Signing in…';
  errEl.innerHTML = '';

  try {
    const data = await api.post('/auth/login', { username, password });
    setAuth(data.token, data.user);
    showApp();
  } catch (e) {
    errEl.innerHTML = `<div class="alert alert-error">⚠ ${e.message}</div>`;
    btn.disabled = false;
    btn.innerHTML = 'Sign In';
  }
}

// ── SHOW/HIDE SCREENS ─────────────────────────────────────────
function showLogin() {
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('app-shell').style.display    = 'none';
  document.getElementById('login-username').value = '';
  document.getElementById('login-password').value = '';
  document.getElementById('login-error').innerHTML = '';
}

function showApp() {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('app-shell').style.display    = 'flex';
  renderUserChip();
  startClock();
  navigate('dashboard');
}

// ── ROUTER ────────────────────────────────────────────────────
const ROUTES = {
  dashboard: loadDashboard,
  checkout:  loadCheckout,
  products:  loadProducts,
  inventory: loadInventory,
  customers: loadCustomers,
  sales:     loadSalesHistory,
  reports:   loadReports,
  users:     loadUsers,
  payments:  loadPaymentHistory,
};

let currentPage = null;

function navigate(page) {
  if (!ROUTES[page]) return;
  currentPage = page;

  // Update active nav link
  document.querySelectorAll('.nav-link').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });

  // Role guard
  if ((page === 'reports' || page === 'users') && !isManager()) {
    toast('Access denied', 'error');
    return;
  }

  ROUTES[page]();
}

// ── DASHBOARD ─────────────────────────────────────────────────
async function loadDashboard() {
  setPageTitle('Dashboard');
  const content = document.getElementById('page-content');
  content.innerHTML = `<div class="page-loader"><div class="spinner"></div> Loading dashboard…</div>`;

  try {
    const data = await api.get('/reports/dashboard');
    const d = data.data;

    const monthlyBars = buildMiniChart(d.monthly_revenue);

    content.innerHTML = `
      <!-- Stats row -->
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Today's Sales</div>
          <div class="stat-value mono">${d.today_sales.count || 0}</div>
          <div class="stat-sub">transactions today</div>
        </div>
        <div class="stat-card green">
          <div class="stat-label">Today's Revenue</div>
          <div class="stat-value" style="font-size:1.3rem;color:var(--green)">${fmt.currency(d.today_sales.revenue)}</div>
          <div class="stat-sub">gross revenue</div>
        </div>
        <div class="stat-card blue">
          <div class="stat-label">Total Products</div>
          <div class="stat-value" style="color:var(--blue)">${d.total_products}</div>
          <div class="stat-sub">active products</div>
        </div>
        <div class="stat-card ${d.low_stock_count > 0 ? 'red' : ''}">
          <div class="stat-label">Low Stock Alerts</div>
          <div class="stat-value" style="${d.low_stock_count > 0 ? 'color:var(--red)' : ''}">${d.low_stock_count}</div>
          <div class="stat-sub">${d.low_stock_count > 0 ? '⚠ Needs attention' : 'All stocked OK'}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Customers</div>
          <div class="stat-value">${d.total_customers}</div>
          <div class="stat-sub">registered customers</div>
        </div>
      </div>

      <!-- Content row -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:8px">

        <!-- Recent sales -->
        <div class="card">
          <div class="card-header">
            <span class="card-title">Recent Transactions</span>
            <button class="btn btn-sm btn-secondary" onclick="navigate('sales')">View All</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>TXN #</th><th>Cashier</th><th>Amount</th><th>Time</th></tr></thead>
              <tbody>
                ${d.recent_sales.length ? d.recent_sales.map(s => `
                  <tr>
                    <td class="mono" style="font-size:0.75rem">${s.transaction_no}</td>
                    <td>${s.cashier}</td>
                    <td class="mono" style="color:var(--accent)">${fmt.currency(s.total_amount)}</td>
                    <td style="font-size:0.78rem;color:var(--text-2)">${fmt.datetime(s.created_at)}</td>
                  </tr>`).join('') :
                  '<tr><td colspan="4" style="text-align:center;color:var(--text-2);padding:24px">No sales today yet</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>

        <!-- Monthly revenue chart -->
        <div class="card">
          <div class="card-header">
            <span class="card-title">Monthly Revenue (6 Months)</span>
          </div>
          ${monthlyBars}
        </div>
      </div>

      <!-- Quick actions -->
      <div class="card" style="margin-top:16px">
        <div class="card-header"><span class="card-title">Quick Actions</span></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn btn-primary" onclick="navigate('checkout')">🛒 New Sale</button>
          <button class="btn btn-secondary" onclick="navigate('products')">📦 Add Product</button>
          <button class="btn btn-secondary" onclick="navigate('inventory')">🗃 Check Inventory</button>
          <button class="btn btn-secondary" onclick="navigate('customers')">👥 Customers</button>
          ${isManager() ? `<button class="btn btn-secondary" onclick="navigate('reports')">📈 View Reports</button>` : ''}
        </div>
      </div>`;

  } catch (e) {
    content.innerHTML = `<div class="alert alert-error">Failed to load dashboard: ${e.message}</div>`;
  }
}

// Mini bar chart using pure HTML/CSS
function buildMiniChart(monthlyData) {
  if (!monthlyData || !monthlyData.length) {
    return '<div class="empty"><p>No monthly data yet</p></div>';
  }
  const max = Math.max(...monthlyData.map(m => parseFloat(m.revenue || 0)));
  const bars = monthlyData.map(m => {
    const rev   = parseFloat(m.revenue || 0);
    const pct   = max > 0 ? (rev / max) * 100 : 0;
    const label = m.month ? m.month.slice(0, 7) : '—';
    return `
      <div style="display:flex;flex-direction:column;align-items:center;flex:1;gap:6px">
        <div style="font-size:0.7rem;color:var(--text-2);font-family:'Space Mono',monospace">${fmt.currency(rev).replace('GHS ','')}</div>
        <div style="flex:1;width:100%;display:flex;align-items:flex-end;min-height:100px">
          <div style="width:100%;background:var(--accent);border-radius:4px 4px 0 0;height:${Math.max(pct,4)}%;min-height:4px;transition:height 0.6s ease;opacity:0.85"></div>
        </div>
        <div style="font-size:0.68rem;color:var(--text-2)">${label}</div>
      </div>`;
  }).join('');

  return `<div style="display:flex;gap:6px;height:160px;align-items:stretch;padding:8px 0">${bars}</div>`;
}

// ── BOOTSTRAP ─────────────────────────────────────────────────
(function init() {
  if (state.token && state.user) {
    // Validate token is still good
    api.get('/auth/me')
      .then(() => showApp())
      .catch(() => { logout(); showLogin(); });
  } else {
    showLogin();
  }
})();
