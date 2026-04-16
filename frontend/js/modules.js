/* ============================================================
   POS SYSTEM — Products, Inventory, Customers, Reports Modules
   ============================================================ */

// ══════════════════════════════════════════════════════════════
// PRODUCTS MODULE
// ══════════════════════════════════════════════════════════════
async function loadProducts() {
  setPageTitle('Product Management');
  const content = document.getElementById('page-content');
  content.innerHTML = loader();
  try {
    const [prodData, catData] = await Promise.all([api.get('/products'), api.get('/products/categories')]);
    const cats = catData.data;
    const catMap = {};
    cats.forEach(c => catMap[c.category_id] = c.name);

    content.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div class="card-header">
          <div style="display:flex;gap:8px;flex:1;flex-wrap:wrap;">
            <div class="search-bar" style="flex:1;min-width:200px">
              <span>🔍</span>
              <input id="prod-search" type="text" placeholder="Search products…" oninput="searchProducts()">
            </div>
            <select id="prod-cat-filter" onchange="searchProducts()" style="width:160px">
              <option value="">All Categories</option>
              ${cats.map(c=>`<option value="${c.category_id}">${c.name}</option>`).join('')}
            </select>
          </div>
          ${isManager() ? `<button class="btn btn-primary" onclick="openProductForm()">+ Add Product</button>` : ''}
        </div>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table id="products-table">
            <thead><tr><th>Barcode</th><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th>${isManager()?'<th>Actions</th>':''}</tr></thead>
            <tbody id="products-tbody">
              ${renderProductRows(prodData.data, catMap)}
            </tbody>
          </table>
        </div>
      </div>`;
    window._productsData = prodData.data;
    window._catsData = cats;
  } catch(e) { content.innerHTML = `<div class="alert alert-error">Failed to load products: ${e.message}</div>`; }
}

function renderProductRows(products, catMap) {
  if (!products.length) return '<tr><td colspan="7"><div class="empty"><p>No products found</p></div></td></tr>';
  return products.map(p => `
    <tr>
      <td class="mono">${p.barcode || '—'}</td>
      <td><strong>${p.product_name}</strong></td>
      <td>${catMap?.[p.category_id] || p.category_name || '—'}</td>
      <td class="mono">${fmt.currency(p.price)}</td>
      <td>
        <span class="${p.quantity <= (p.reorder_level||10) ? 'badge badge-red' : 'badge badge-green'}">${p.quantity}</span>
      </td>
      <td><span class="badge ${p.is_active ? 'badge-green' : 'badge-red'}">${p.is_active ? 'Active' : 'Inactive'}</span></td>
      ${isManager() ? `<td>
        <button class="btn btn-sm btn-secondary" onclick="openProductForm(${p.product_id})">Edit</button>
        ${isAdmin() ? `<button class="btn btn-sm btn-danger" style="margin-left:4px" onclick="deleteProduct(${p.product_id},'${p.product_name}')">Del</button>` : ''}
      </td>` : ''}
    </tr>`).join('');
}

async function searchProducts() {
  const q   = document.getElementById('prod-search')?.value.toLowerCase() || '';
  const cat = document.getElementById('prod-cat-filter')?.value || '';
  const filtered = (window._productsData||[]).filter(p =>
    (!q || p.product_name.toLowerCase().includes(q) || (p.barcode||'').includes(q)) &&
    (!cat || String(p.category_id) === cat)
  );
  const catMap = {};
  (window._catsData||[]).forEach(c => catMap[c.category_id] = c.name);
  document.getElementById('products-tbody').innerHTML = renderProductRows(filtered, catMap);
}

async function openProductForm(id = null) {
  const cats = window._catsData || (await api.get('/products/categories')).data;
  let p = {};
  if (id) {
    try { p = (await api.get(`/products/${id}`)).data; } catch(e) { toast(e.message,'error'); return; }
  }
  const title = id ? 'Edit Product' : 'Add Product';
  const body = `
    <div class="form-row">
      <div class="form-group"><label>Product Name *</label><input id="pf-name" value="${p.product_name||''}" placeholder="Product name"></div>
      <div class="form-group"><label>Barcode</label><input id="pf-barcode" value="${p.barcode||''}" placeholder="Barcode"></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Category</label>
        <select id="pf-cat">
          <option value="">Select category</option>
          ${cats.map(c=>`<option value="${c.category_id}" ${p.category_id===c.category_id?'selected':''}>${c.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-group"><label>Reorder Level</label><input id="pf-reorder" type="number" value="${p.reorder_level||10}"></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Selling Price (GHS) *</label><input id="pf-price" type="number" step="0.01" value="${p.price||''}"></div>
      <div class="form-group"><label>Cost Price (GHS)</label><input id="pf-cost" type="number" step="0.01" value="${p.cost_price||''}"></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Stock Quantity</label><input id="pf-qty" type="number" value="${p.quantity||0}"></div>
      <div class="form-group"><label>Status</label>
        <select id="pf-active">
          <option value="1" ${p.is_active!==false?'selected':''}>Active</option>
          <option value="0" ${p.is_active===false?'selected':''}>Inactive</option>
        </select>
      </div>
    </div>
    <div class="form-group"><label>Description</label><textarea id="pf-desc" rows="2">${p.description||''}</textarea></div>
    <div id="pf-error"></div>`;
  openModal(title, body,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-primary" onclick="saveProduct(${id||null})">Save Product</button>`
  );
}

async function saveProduct(id) {
  const payload = {
    product_name: document.getElementById('pf-name').value.trim(),
    barcode:      document.getElementById('pf-barcode').value.trim() || null,
    category_id:  document.getElementById('pf-cat').value || null,
    price:        parseFloat(document.getElementById('pf-price').value),
    cost_price:   parseFloat(document.getElementById('pf-cost').value)||0,
    quantity:     parseInt(document.getElementById('pf-qty').value)||0,
    reorder_level: parseInt(document.getElementById('pf-reorder').value)||10,
    description:  document.getElementById('pf-desc').value || null,
    is_active:    document.getElementById('pf-active').value === '1',
  };
  const errEl = document.getElementById('pf-error');
  if (!payload.product_name) { errEl.innerHTML='<div class="alert alert-error">Product name required</div>'; return; }
  if (!payload.price)         { errEl.innerHTML='<div class="alert alert-error">Price required</div>'; return; }
  try {
    if (id) await api.put(`/products/${id}`, payload);
    else    await api.post('/products', payload);
    toast(id ? 'Product updated' : 'Product created', 'success');
    closeModal();
    loadProducts();
  } catch(e) { errEl.innerHTML=`<div class="alert alert-error">${e.message}</div>`; }
}

function deleteProduct(id, name) {
  confirmDialog(`Delete product <strong>${name}</strong>? This cannot be undone.`,
    async () => {
      try { await api.delete(`/products/${id}`); toast('Product deleted','success'); loadProducts(); }
      catch(e) { toast(e.message,'error'); }
    }
  );
}

// ══════════════════════════════════════════════════════════════
// INVENTORY MODULE
// ══════════════════════════════════════════════════════════════
async function loadInventory() {
  setPageTitle('Inventory Management');
  const content = document.getElementById('page-content');
  content.innerHTML = loader();
  try {
    const [invData, lowData] = await Promise.all([api.get('/inventory'), api.get('/inventory/low-stock')]);
    content.innerHTML = `
      <div class="stats-grid" style="margin-bottom:16px;">
        <div class="stat-card">
          <div class="stat-label">Total Products</div>
          <div class="stat-value">${invData.data.length}</div>
        </div>
        <div class="stat-card red">
          <div class="stat-label">Low Stock Alerts</div>
          <div class="stat-value" style="color:var(--red)">${lowData.count}</div>
          <div class="stat-sub">Need restocking</div>
        </div>
        <div class="stat-card green">
          <div class="stat-label">Total Stock Value</div>
          <div class="stat-value" style="font-size:1.2rem;color:var(--green)">${fmt.currency(invData.data.reduce((a,i)=>a+(i.quantity*(i.cost_price||0)),0))}</div>
        </div>
      </div>
      <div class="card">
        <div class="card-header">
          <span class="card-title">Stock Levels</span>
          <div style="display:flex;gap:8px;">
            ${isManager() ? `<button class="btn btn-secondary btn-sm" onclick="openAdjustModal()">📦 Adjust Stock</button>` : ''}
            <button class="btn btn-secondary btn-sm" onclick="loadAdjustmentHistory()">📋 History</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Product</th><th>Category</th><th>Barcode</th><th>Stock</th><th>Reorder At</th><th>Status</th><th>Value</th></tr></thead>
            <tbody>
              ${invData.data.map(p => `
                <tr>
                  <td><strong>${p.product_name}</strong></td>
                  <td>${p.category||'—'}</td>
                  <td class="mono">${p.barcode||'—'}</td>
                  <td class="mono"><strong>${p.quantity}</strong></td>
                  <td class="mono">${p.reorder_level}</td>
                  <td>${p.is_low_stock ? '<span class="badge badge-red">⚠ Low Stock</span>' : '<span class="badge badge-green">OK</span>'}</td>
                  <td class="mono">${fmt.currency((p.quantity||0)*(p.cost_price||0))}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  } catch(e) { content.innerHTML = `<div class="alert alert-error">${e.message}</div>`; }
}

async function openAdjustModal() {
  const prodsData = await api.get('/products');
  const body = `
    <div class="form-group"><label>Product *</label>
      <select id="adj-product">
        <option value="">Select product…</option>
        ${prodsData.data.map(p=>`<option value="${p.product_id}">${p.product_name} (Stock: ${p.quantity})</option>`).join('')}
      </select>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Adjustment Type *</label>
        <select id="adj-type">
          <option value="restock">Restock (+)</option>
          <option value="damage">Damage (−)</option>
          <option value="correction">Correction</option>
          <option value="return">Customer Return (+)</option>
        </select>
      </div>
      <div class="form-group"><label>Quantity Change *</label>
        <input id="adj-qty" type="number" placeholder="e.g. 10 or -5">
      </div>
    </div>
    <div class="form-group"><label>Notes</label><textarea id="adj-notes" rows="2"></textarea></div>
    <div id="adj-error"></div>`;
  openModal('Stock Adjustment', body,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-primary" onclick="saveAdjustment()">Save Adjustment</button>`
  );
}

async function saveAdjustment() {
  const errEl = document.getElementById('adj-error');
  const payload = {
    product_id:      parseInt(document.getElementById('adj-product').value),
    adjustment_type: document.getElementById('adj-type').value,
    quantity_change: parseInt(document.getElementById('adj-qty').value),
    notes:           document.getElementById('adj-notes').value,
  };
  if (!payload.product_id || isNaN(payload.quantity_change)) {
    errEl.innerHTML = '<div class="alert alert-error">All fields required</div>'; return;
  }
  try {
    const r = await api.post('/inventory/adjust', payload);
    toast(`Stock updated: ${r.previous_qty} → ${r.new_qty}`, 'success');
    closeModal(); loadInventory();
  } catch(e) { errEl.innerHTML = `<div class="alert alert-error">${e.message}</div>`; }
}

async function loadAdjustmentHistory() {
  try {
    const data = await api.get('/inventory/adjustments');
    const rows = data.data.map(a => `
      <tr>
        <td>${a.product_name}</td>
        <td><span class="badge ${a.quantity_change>0?'badge-green':'badge-red'}">${a.adjustment_type}</span></td>
        <td class="mono">${a.quantity_change > 0 ? '+' : ''}${a.quantity_change}</td>
        <td class="mono">${a.previous_qty} → ${a.new_qty}</td>
        <td>${a.adjusted_by}</td>
        <td>${fmt.datetime(a.created_at)}</td>
        <td style="font-size:0.78rem;color:var(--text-2)">${a.notes||'—'}</td>
      </tr>`).join('');
    openModal('Adjustment History',
      `<div class="table-wrap" style="max-height:400px;overflow-y:auto">
        <table>
          <thead><tr><th>Product</th><th>Type</th><th>Change</th><th>Qty</th><th>By</th><th>Date</th><th>Notes</th></tr></thead>
          <tbody>${rows||'<tr><td colspan="7" style="text-align:center">No adjustments</td></tr>'}</tbody>
        </table>
       </div>`,
      `<button class="btn btn-primary" onclick="closeModal()">Close</button>`
    );
  } catch(e) { toast(e.message,'error'); }
}

// ══════════════════════════════════════════════════════════════
// SALES HISTORY MODULE
// ══════════════════════════════════════════════════════════════
async function loadSalesHistory() {
  setPageTitle('Sales History');
  const content = document.getElementById('page-content');
  content.innerHTML = loader();
  try {
    const data = await api.get('/sales?limit=100');
    content.innerHTML = `
      <div class="card">
        <div class="card-header">
          <span class="card-title">Recent Transactions</span>
          <div style="display:flex;gap:8px;">
            <input type="date" id="sh-start" style="width:140px;padding:6px 10px" onchange="filterSales()">
            <input type="date" id="sh-end"   style="width:140px;padding:6px 10px" onchange="filterSales()">
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>TXN #</th><th>Date</th><th>Customer</th><th>Cashier</th><th>Amount</th><th>Payment</th><th>Status</th><th>Action</th></tr></thead>
            <tbody id="sales-tbody">${renderSaleRows(data.data)}</tbody>
          </table>
        </div>
      </div>`;
    window._salesData = data.data;
  } catch(e) { content.innerHTML = `<div class="alert alert-error">${e.message}</div>`; }
}

function renderSaleRows(sales) {
  if (!sales.length) return '<tr><td colspan="8"><div class="empty"><p>No sales found</p></div></td></tr>';
  return sales.map(s => `
    <tr>
      <td class="mono" style="font-size:0.78rem">${s.transaction_no}</td>
      <td>${fmt.datetime(s.created_at)}</td>
      <td>${s.customer_name||'Walk-in'}</td>
      <td>${s.cashier_name}</td>
      <td class="mono">${fmt.currency(s.total_amount)}</td>
      <td><span class="badge badge-blue">${s.payment_method.replace('_',' ')}</span></td>
      <td><span class="badge ${s.sale_status==='completed'?'badge-green':s.sale_status==='void'?'badge-red':'badge-amber'}">${s.sale_status}</span></td>
      <td>
        <button class="btn btn-sm btn-secondary" onclick="viewSaleDetail(${s.sale_id})">View</button>
        ${isManager() && s.sale_status==='completed' ? `<button class="btn btn-sm btn-danger" style="margin-left:4px" onclick="voidSaleAction(${s.sale_id},'${s.transaction_no}')">Void</button>` : ''}
      </td>
    </tr>`).join('');
}

function filterSales() {
  const start = document.getElementById('sh-start')?.value;
  const end   = document.getElementById('sh-end')?.value;
  const filtered = (window._salesData||[]).filter(s => {
    const d = s.created_at?.slice(0,10);
    return (!start || d >= start) && (!end || d <= end);
  });
  document.getElementById('sales-tbody').innerHTML = renderSaleRows(filtered);
}

async function viewSaleDetail(id) {
  try {
    const data = await api.get(`/sales/${id}`);
    const s = data.data;
    const itemsHTML = s.items.map(i =>
      `<tr><td>${i.product_name}</td><td class="mono">${i.quantity}</td><td class="mono">${fmt.currency(i.unit_price)}</td><td class="mono">${fmt.currency(i.subtotal)}</td></tr>`
    ).join('');
    openModal(`Sale: ${s.transaction_no}`,
      `<div style="font-size:0.83rem;color:var(--text-2);margin-bottom:12px">
        <div>Date: ${fmt.datetime(s.created_at)} | Cashier: ${s.cashier_name} | Customer: ${s.customer_name||'Walk-in'}</div>
       </div>
       <div class="table-wrap">
         <table><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Subtotal</th></tr></thead>
         <tbody>${itemsHTML}</tbody></table>
       </div>
       <div style="margin-top:16px;border-top:1px solid var(--border);padding-top:12px;">
         <div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>Subtotal</span><span class="mono">${fmt.currency(s.subtotal)}</span></div>
         ${parseFloat(s.discount_amount)>0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>Discount</span><span class="mono">-${fmt.currency(s.discount_amount)}</span></div>` : ''}
         ${parseFloat(s.tax_amount)>0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>Tax</span><span class="mono">${fmt.currency(s.tax_amount)}</span></div>` : ''}
         <div style="display:flex;justify-content:space-between;font-weight:700;font-size:1rem;margin-top:8px"><span>TOTAL</span><span class="mono" style="color:var(--accent)">${fmt.currency(s.total_amount)}</span></div>
         <div style="margin-top:8px;font-size:0.8rem;color:var(--text-2)">Payment: ${s.payment_method.replace('_',' ').toUpperCase()}</div>
       </div>`,
      `<button class="btn btn-primary" onclick="closeModal()">Close</button>`
    );
  } catch(e) { toast(e.message,'error'); }
}

function voidSaleAction(id, txn) {
  confirmDialog(`Void transaction <strong>${txn}</strong>? Stock will be restored.`,
    async () => {
      try { await api.put(`/sales/${id}/void`, {}); toast('Sale voided','success'); loadSalesHistory(); }
      catch(e) { toast(e.message,'error'); }
    }
  );
}

// ══════════════════════════════════════════════════════════════
// CUSTOMERS MODULE
// ══════════════════════════════════════════════════════════════
async function loadCustomers() {
  setPageTitle('Customer Management');
  const content = document.getElementById('page-content');
  content.innerHTML = loader();
  try {
    const data = await api.get('/customers');
    content.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="search-bar" style="flex:1;max-width:320px">
            <span>🔍</span>
            <input id="cust-search" type="text" placeholder="Search customers…" oninput="searchCustomers()">
          </div>
          <button class="btn btn-primary" onclick="openCustomerForm()">+ Add Customer</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Loyalty Points</th><th>Registered</th><th>Actions</th></tr></thead>
            <tbody id="customers-tbody">${renderCustomerRows(data.data)}</tbody>
          </table>
        </div>
      </div>`;
    window._customersData = data.data;
  } catch(e) { content.innerHTML = `<div class="alert alert-error">${e.message}</div>`; }
}

function renderCustomerRows(customers) {
  if (!customers.length) return '<tr><td colspan="6"><div class="empty"><p>No customers</p></div></td></tr>';
  return customers.map(c => `
    <tr>
      <td><strong>${c.full_name}</strong></td>
      <td>${c.phone||'—'}</td>
      <td>${c.email||'—'}</td>
      <td><span class="badge badge-amber">🏆 ${c.loyalty_points||0}</span></td>
      <td>${fmt.date(c.created_at)}</td>
      <td>
        <button class="btn btn-sm btn-secondary" onclick="viewCustomer(${c.customer_id})">View</button>
        <button class="btn btn-sm btn-secondary" style="margin-left:4px" onclick="openCustomerForm(${c.customer_id})">Edit</button>
        ${isAdmin() ? `<button class="btn btn-sm btn-danger" style="margin-left:4px" onclick="deleteCustomer(${c.customer_id},'${c.full_name}')">Del</button>` : ''}
      </td>
    </tr>`).join('');
}

function searchCustomers() {
  const q = document.getElementById('cust-search')?.value.toLowerCase()||'';
  const filtered = (window._customersData||[]).filter(c =>
    c.full_name.toLowerCase().includes(q) || (c.phone||'').includes(q) || (c.email||'').toLowerCase().includes(q)
  );
  document.getElementById('customers-tbody').innerHTML = renderCustomerRows(filtered);
}

async function openCustomerForm(id = null) {
  let c = {};
  if (id) {
    try { c = (await api.get(`/customers/${id}`)).data; } catch(e) { toast(e.message,'error'); return; }
  }
  const body = `
    <div class="form-group"><label>Full Name *</label><input id="cf-name" value="${c.full_name||''}" placeholder="Full name"></div>
    <div class="form-row">
      <div class="form-group"><label>Phone</label><input id="cf-phone" value="${c.phone||''}" placeholder="+233…"></div>
      <div class="form-group"><label>Email</label><input id="cf-email" value="${c.email||''}" type="email" placeholder="email@example.com"></div>
    </div>
    <div class="form-group"><label>Address</label><textarea id="cf-addr" rows="2">${c.address||''}</textarea></div>
    <div id="cf-error"></div>`;
  openModal(id ? 'Edit Customer' : 'Add Customer', body,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-primary" onclick="saveCustomer(${id||null})">Save Customer</button>`
  );
}

async function saveCustomer(id) {
  const errEl = document.getElementById('cf-error');
  const payload = {
    full_name: document.getElementById('cf-name').value.trim(),
    phone:     document.getElementById('cf-phone').value.trim()||null,
    email:     document.getElementById('cf-email').value.trim()||null,
    address:   document.getElementById('cf-addr').value.trim()||null,
  };
  if (!payload.full_name) { errEl.innerHTML='<div class="alert alert-error">Name required</div>'; return; }
  try {
    if (id) await api.put(`/customers/${id}`, payload);
    else    await api.post('/customers', payload);
    toast(id ? 'Customer updated' : 'Customer added', 'success');
    closeModal(); loadCustomers();
  } catch(e) { errEl.innerHTML=`<div class="alert alert-error">${e.message}</div>`; }
}

async function viewCustomer(id) {
  try {
    const data = await api.get(`/customers/${id}`);
    const c = data.data;
    const histHTML = (c.purchase_history||[]).map(s =>
      `<tr><td class="mono" style="font-size:0.75rem">${s.transaction_no}</td><td class="mono">${fmt.currency(s.total_amount)}</td><td>${s.payment_method.replace('_',' ')}</td><td>${fmt.date(s.created_at)}</td></tr>`
    ).join('');
    openModal(`Customer: ${c.full_name}`,
      `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
        <div><div style="color:var(--text-2);font-size:0.75rem;margin-bottom:2px">PHONE</div><div>${c.phone||'—'}</div></div>
        <div><div style="color:var(--text-2);font-size:0.75rem;margin-bottom:2px">EMAIL</div><div>${c.email||'—'}</div></div>
        <div><div style="color:var(--text-2);font-size:0.75rem;margin-bottom:2px">ADDRESS</div><div>${c.address||'—'}</div></div>
        <div><div style="color:var(--text-2);font-size:0.75rem;margin-bottom:2px">LOYALTY PTS</div><div style="color:var(--accent);font-weight:700">🏆 ${c.loyalty_points||0}</div></div>
       </div>
       <h4 style="margin-bottom:8px;font-size:0.85rem;color:var(--text-2)">PURCHASE HISTORY</h4>
       <div class="table-wrap" style="max-height:200px;overflow-y:auto">
        <table><thead><tr><th>TXN</th><th>Amount</th><th>Payment</th><th>Date</th></tr></thead>
        <tbody>${histHTML||'<tr><td colspan="4" style="text-align:center;color:var(--text-2)">No purchases yet</td></tr>'}</tbody></table>
       </div>`,
      `<button class="btn btn-primary" onclick="closeModal()">Close</button>`
    );
  } catch(e) { toast(e.message,'error'); }
}

function deleteCustomer(id, name) {
  confirmDialog(`Delete customer <strong>${name}</strong>?`,
    async () => {
      try { await api.delete(`/customers/${id}`); toast('Customer deleted','success'); loadCustomers(); }
      catch(e) { toast(e.message,'error'); }
    }
  );
}

// ══════════════════════════════════════════════════════════════
// REPORTS MODULE
// ══════════════════════════════════════════════════════════════
async function loadReports() {
  setPageTitle('Reports & Analytics');
  const content = document.getElementById('page-content');
  content.innerHTML = `
    <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;">
      <button class="btn btn-secondary" onclick="showDailyReport()">📅 Daily</button>
      <button class="btn btn-secondary" onclick="showWeeklyReport()">📆 Weekly</button>
      <button class="btn btn-secondary" onclick="showProductReport()">📦 Product Sales</button>
      <button class="btn btn-secondary" onclick="showInventoryReport()">📋 Inventory</button>
      <button class="btn btn-secondary" onclick="showCashierReport()">👤 Cashier</button>
    </div>
    <div id="report-output">${loader()}</div>`;
  showDailyReport();
}

async function showDailyReport() {
  const today = new Date().toISOString().slice(0,10);
  try {
    const data = await api.get(`/reports/daily?date=${today}`);
    const d = data.data;
    document.getElementById('report-output').innerHTML = `
      <div class="stats-grid" style="margin-bottom:16px">
        <div class="stat-card"><div class="stat-label">Transactions</div><div class="stat-value">${d.summary.total_transactions||0}</div></div>
        <div class="stat-card green"><div class="stat-label">Revenue</div><div class="stat-value" style="font-size:1.2rem;color:var(--green)">${fmt.currency(d.summary.total_revenue)}</div></div>
        <div class="stat-card"><div class="stat-label">Discounts Given</div><div class="stat-value" style="font-size:1.2rem">${fmt.currency(d.summary.total_discounts)}</div></div>
        <div class="stat-card blue"><div class="stat-label">Avg. Sale Value</div><div class="stat-value" style="font-size:1.2rem;color:var(--blue)">${fmt.currency(d.summary.avg_transaction)}</div></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div class="card">
          <div class="card-header"><span class="card-title">By Payment Method</span></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Method</th><th>Count</th><th>Amount</th></tr></thead>
            <tbody>${d.by_payment_method.map(m=>`<tr><td>${m.payment_method.replace('_',' ')}</td><td>${m.count}</td><td class="mono">${fmt.currency(m.amount)}</td></tr>`).join('')||'<tr><td colspan="3" style="text-align:center">No data</td></tr>'}</tbody>
          </table></div>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title">By Cashier</span></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Cashier</th><th>Transactions</th><th>Revenue</th></tr></thead>
            <tbody>${d.by_cashier.map(c=>`<tr><td>${c.full_name}</td><td>${c.transactions}</td><td class="mono">${fmt.currency(c.revenue)}</td></tr>`).join('')||'<tr><td colspan="3" style="text-align:center">No data</td></tr>'}</tbody>
          </table></div>
        </div>
      </div>`;
  } catch(e) { document.getElementById('report-output').innerHTML=`<div class="alert alert-error">${e.message}</div>`; }
}

async function showProductReport() {
  try {
    const data = await api.get('/reports/products?limit=20');
    const rows = data.data.map(p => `
      <tr>
        <td><strong>${p.product_name}</strong></td>
        <td>${p.category||'—'}</td>
        <td class="mono">${p.units_sold}</td>
        <td class="mono">${fmt.currency(p.revenue)}</td>
        <td class="mono" style="color:var(--green)">${fmt.currency(p.profit)}</td>
      </tr>`).join('');
    document.getElementById('report-output').innerHTML = `
      <div class="card">
        <div class="card-header"><span class="card-title">Top Product Sales</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Product</th><th>Category</th><th>Units Sold</th><th>Revenue</th><th>Profit</th></tr></thead>
          <tbody>${rows||'<tr><td colspan="5" style="text-align:center">No data</td></tr>'}</tbody>
        </table></div>
      </div>`;
  } catch(e) { document.getElementById('report-output').innerHTML=`<div class="alert alert-error">${e.message}</div>`; }
}

async function showInventoryReport() {
  try {
    const data = await api.get('/reports/inventory');
    document.getElementById('report-output').innerHTML = `
      <div class="stats-grid" style="margin-bottom:16px">
        <div class="stat-card"><div class="stat-label">Total Products</div><div class="stat-value">${data.totals.total_products}</div></div>
        <div class="stat-card green"><div class="stat-label">Stock Value</div><div class="stat-value" style="font-size:1.2rem;color:var(--green)">${fmt.currency(data.totals.total_stock_value)}</div></div>
        <div class="stat-card red"><div class="stat-label">Low Stock Items</div><div class="stat-value" style="color:var(--red)">${data.totals.low_stock_count}</div></div>
      </div>
      <div class="card">
        <div class="card-header"><span class="card-title">Inventory Report</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Product</th><th>Category</th><th>Qty</th><th>Reorder</th><th>Unit Cost</th><th>Stock Value</th><th>Status</th></tr></thead>
          <tbody>${data.data.map(p=>`
            <tr>
              <td>${p.product_name}</td><td>${p.category||'—'}</td>
              <td class="mono">${p.quantity}</td><td class="mono">${p.reorder_level}</td>
              <td class="mono">${fmt.currency(p.cost_price)}</td>
              <td class="mono">${fmt.currency(p.stock_value)}</td>
              <td>${p.is_low_stock?'<span class="badge badge-red">⚠ Low</span>':'<span class="badge badge-green">OK</span>'}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>`;
  } catch(e) { document.getElementById('report-output').innerHTML=`<div class="alert alert-error">${e.message}</div>`; }
}

async function showWeeklyReport() {
  try {
    const data = await api.get('/reports/weekly');
    const rows = data.data.map(d=>`<tr><td>${fmt.date(d.date)}</td><td>${d.transactions}</td><td class="mono">${fmt.currency(d.revenue)}</td></tr>`).join('');
    document.getElementById('report-output').innerHTML = `
      <div class="card">
        <div class="card-header"><span class="card-title">Weekly Sales (Last 7 Days)</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Transactions</th><th>Revenue</th></tr></thead>
          <tbody>${rows||'<tr><td colspan="3" style="text-align:center">No data</td></tr>'}</tbody>
        </table></div>
      </div>`;
  } catch(e) { document.getElementById('report-output').innerHTML=`<div class="alert alert-error">${e.message}</div>`; }
}

async function showCashierReport() {
  try {
    const data = await api.get('/reports/cashier');
    const rows = data.data.map(c=>`<tr><td>${c.full_name}</td><td>${c.transactions}</td><td class="mono">${fmt.currency(c.revenue)}</td><td class="mono">${fmt.currency(c.avg_sale)}</td></tr>`).join('');
    document.getElementById('report-output').innerHTML = `
      <div class="card">
        <div class="card-header"><span class="card-title">Cashier Performance</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Cashier</th><th>Transactions</th><th>Total Revenue</th><th>Avg. Sale</th></tr></thead>
          <tbody>${rows||'<tr><td colspan="4" style="text-align:center">No data</td></tr>'}</tbody>
        </table></div>
      </div>`;
  } catch(e) { document.getElementById('report-output').innerHTML=`<div class="alert alert-error">${e.message}</div>`; }
}

// ══════════════════════════════════════════════════════════════
// PAYMENT HISTORY MODULE (Admin/Manager)
// ══════════════════════════════════════════════════════════════
async function loadPaymentHistory() {
  if (!isManager()) { toast('Access denied', 'error'); return; }
  setPageTitle('Payment Transactions');
  const content = document.getElementById('page-content');
  content.innerHTML = loader();
  try {
    const data = await api.get('/payments/history?limit=100');
    const rows = data.data;

    // Summary stats
    const total     = rows.reduce((a,r) => a + (r.status==='success' ? parseFloat(r.amount) : 0), 0);
    const byMethod  = {};
    rows.filter(r=>r.status==='success').forEach(r => {
      byMethod[r.method] = (byMethod[r.method]||0) + parseFloat(r.amount);
    });

    content.innerHTML = `
      <div class="stats-grid" style="margin-bottom:16px">
        <div class="stat-card green">
          <div class="stat-label">Total Collected</div>
          <div class="stat-value" style="font-size:1.2rem;color:var(--green)">${fmt.currency(total)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Card Payments</div>
          <div class="stat-value" style="font-size:1.2rem">${fmt.currency(byMethod['card']||0)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Mobile Money</div>
          <div class="stat-value" style="font-size:1.2rem">${fmt.currency(byMethod['mobile_money']||0)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Cash</div>
          <div class="stat-value" style="font-size:1.2rem">${fmt.currency(byMethod['cash']||0)}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <span class="card-title">Payment Transactions</span>
          <div class="search-bar" style="width:200px">
            <span>🔍</span>
            <input type="text" id="pay-search" placeholder="Search ref…" oninput="filterPayments()">
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Reference</th>
                <th>TXN #</th>
                <th>Gateway</th>
                <th>Method</th>
                <th>Provider</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody id="pay-tbody">
              ${renderPaymentRows(rows)}
            </tbody>
          </table>
        </div>
      </div>`;

    window._paymentsData = rows;
  } catch(e) {
    content.innerHTML = `<div class="alert alert-error">${e.message}</div>`;
  }
}

function renderPaymentRows(rows) {
  if (!rows.length) return '<tr><td colspan="8"><div class="empty"><p>No payment records</p></div></td></tr>';
  return rows.map(r => `
    <tr>
      <td class="mono" style="font-size:0.72rem">${r.reference}</td>
      <td class="mono" style="font-size:0.72rem">${r.transaction_no||'—'}</td>
      <td>
        <span class="badge ${r.gateway==='paystack'?'badge-blue':r.gateway==='cash'?'badge-amber':'badge-green'}">
          ${r.gateway}
        </span>
      </td>
      <td>${r.method.replace('_',' ')}</td>
      <td style="font-size:0.8rem;color:var(--text-2)">${r.provider||'—'}</td>
      <td class="mono">${fmt.currency(r.amount)}</td>
      <td>
        <span class="badge ${r.status==='success'?'badge-green':r.status==='pending'?'badge-amber':'badge-red'}">
          ${r.status}
        </span>
      </td>
      <td style="font-size:0.78rem;color:var(--text-2)">${fmt.datetime(r.created_at)}</td>
    </tr>`).join('');
}

function filterPayments() {
  const q = document.getElementById('pay-search')?.value.toLowerCase()||'';
  const filtered = (window._paymentsData||[]).filter(r =>
    r.reference.toLowerCase().includes(q) ||
    (r.transaction_no||'').toLowerCase().includes(q) ||
    (r.method||'').includes(q)
  );
  document.getElementById('pay-tbody').innerHTML = renderPaymentRows(filtered);
}
async function loadUsers() {
  if (!isAdmin() && !isManager()) { toast('Access denied','error'); return; }
  setPageTitle('User Management');
  const content = document.getElementById('page-content');
  content.innerHTML = loader();
  try {
    const data = await api.get('/auth/users');
    content.innerHTML = `
      <div class="card">
        <div class="card-header">
          <span class="card-title">System Users</span>
          ${isAdmin() ? `<button class="btn btn-primary" onclick="openUserForm()">+ Add User</button>` : ''}
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Username</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Created</th>${isAdmin()?'<th>Actions</th>':''}</tr></thead>
            <tbody>${data.data.map(u=>`
              <tr>
                <td class="mono">${u.username}</td>
                <td><strong>${u.full_name}</strong></td>
                <td>${u.email}</td>
                <td><span class="badge ${u.role==='admin'?'badge-red':u.role==='manager'?'badge-amber':'badge-blue'}">${u.role}</span></td>
                <td><span class="badge ${u.is_active?'badge-green':'badge-red'}">${u.is_active?'Active':'Inactive'}</span></td>
                <td>${fmt.date(u.created_at)}</td>
                ${isAdmin()?`<td><button class="btn btn-sm btn-secondary" onclick="openUserForm(${u.user_id})">Edit</button></td>`:''}
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  } catch(e) { content.innerHTML=`<div class="alert alert-error">${e.message}</div>`; }
}

async function openUserForm(id = null) {
  let u = {};
  if (id) {
    try { const data = await api.get('/auth/users'); u = data.data.find(x=>x.user_id===id)||{}; } catch(_) {}
  }
  const body = `
    <div class="form-row">
      <div class="form-group"><label>Username *</label><input id="uf-user" value="${u.username||''}" placeholder="username"></div>
      <div class="form-group"><label>Full Name *</label><input id="uf-name" value="${u.full_name||''}" placeholder="Full name"></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Email *</label><input id="uf-email" value="${u.email||''}" type="email"></div>
      <div class="form-group"><label>Role</label>
        <select id="uf-role">
          <option value="cashier"  ${u.role==='cashier'?'selected':''}>Cashier</option>
          <option value="manager"  ${u.role==='manager'?'selected':''}>Manager</option>
          <option value="admin"    ${u.role==='admin'?'selected':''}>Admin</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>${id?'New Password (leave blank to keep)':'Password *'}</label><input id="uf-pass" type="password" placeholder="Password"></div>
      <div class="form-group"><label>Status</label>
        <select id="uf-active">
          <option value="1" ${u.is_active!==false?'selected':''}>Active</option>
          <option value="0" ${u.is_active===false?'selected':''}>Inactive</option>
        </select>
      </div>
    </div>
    <div id="uf-error"></div>`;
  openModal(id ? 'Edit User' : 'Add User', body,
    `<button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
     <button class="btn btn-primary" onclick="saveUser(${id||null})">Save User</button>`
  );
}

async function saveUser(id) {
  const errEl = document.getElementById('uf-error');
  const payload = {
    username:  document.getElementById('uf-user').value.trim(),
    full_name: document.getElementById('uf-name').value.trim(),
    email:     document.getElementById('uf-email').value.trim(),
    role:      document.getElementById('uf-role').value,
    is_active: document.getElementById('uf-active').value === '1',
  };
  const pass = document.getElementById('uf-pass').value;
  if (pass) payload.password = pass;
  if (!payload.username || !payload.full_name || !payload.email) {
    errEl.innerHTML='<div class="alert alert-error">Username, name and email required</div>'; return;
  }
  if (!id && !pass) { errEl.innerHTML='<div class="alert alert-error">Password required for new user</div>'; return; }
  try {
    if (id) await api.put(`/auth/users/${id}`, payload);
    else    await api.post('/auth/register', payload);
    toast(id ? 'User updated' : 'User created', 'success');
    closeModal(); loadUsers();
  } catch(e) { errEl.innerHTML=`<div class="alert alert-error">${e.message}</div>`; }
}
