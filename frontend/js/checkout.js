/* ============================================================
   POS — Checkout / Sales Processing Module
   ============================================================ */

let allProducts = [];
let checkoutDiscount = null;
let checkoutCustomer = null;
let cart = [];

async function loadCheckout() {
  setPageTitle('Point of Sale');
  const content = document.getElementById('page-content');
  content.innerHTML = `
    <div class="pos-layout">
      <!-- LEFT: Product search + grid -->
      <div style="display:flex;flex-direction:column;gap:12px;overflow:hidden;">
        <div style="display:flex;gap:8px;flex-shrink:0;">
          <div class="search-bar" style="flex:1">
            <span>🔍</span>
            <input id="pos-search" type="text" placeholder="Search by name or scan barcode…" oninput="filterProducts()">
          </div>
          <select id="pos-category" onchange="filterProducts()" style="width:150px">
            <option value="">All Categories</option>
          </select>
        </div>
        <div id="products-grid" class="products-grid">${loader()}</div>
      </div>

      <!-- RIGHT: Cart -->
      <div class="cart-panel">
        <div class="cart-header">
          <span style="font-weight:600;font-size:0.95rem">🛒 Cart <span id="cart-count" class="badge badge-amber">0</span></span>
          <button class="btn btn-sm btn-danger" onclick="clearCart()">Clear</button>
        </div>

        <!-- Customer selector -->
        <div style="padding:10px 12px;border-bottom:1px solid var(--border);font-size:0.82rem;">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="color:var(--text-2)">Customer:</span>
            <span id="selected-customer" style="flex:1;color:var(--text-2)">Walk-in</span>
            <button class="btn btn-sm btn-secondary" onclick="openCustomerPicker()">Select</button>
          </div>
        </div>

        <div class="cart-items" id="cart-items">
          <div class="empty"><div class="icon">🛒</div><p>Cart is empty</p></div>
        </div>

        <div class="cart-totals">
          <div class="total-row"><span class="label">Subtotal</span><span id="subtotal">GHS 0.00</span></div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
            <select id="discount-select" onchange="applyDiscount()" style="flex:1;padding:5px 8px;font-size:0.8rem;">
              <option value="">No Discount</option>
            </select>
            <span id="discount-amount" style="font-size:0.82rem;color:var(--accent);font-family:'Space Mono',monospace;min-width:70px;text-align:right;">-GHS 0.00</span>
          </div>
          <div class="total-row"><span class="label">Tax (${(parseFloat(window.TAX_RATE||0)*100).toFixed(0)}%)</span><span id="tax-amount">GHS 0.00</span></div>
          <div class="total-row grand"><span>TOTAL</span><span class="amount" id="total-amount">GHS 0.00</span></div>
          <div style="display:flex;flex-direction:column;gap:6px;margin-top:12px;">
            <select id="payment-method" style="padding:8px 10px;font-size:0.85rem;">
              <option value="cash">💵 Cash</option>
              <option value="mobile_money">📱 Mobile Money</option>
              <option value="credit_card">💳 Credit Card</option>
              <option value="debit_card">💳 Debit Card</option>
            </select>
            <button class="btn btn-primary btn-lg btn-full" onclick="processCheckout()" id="checkout-btn">
              ✓ Process Payment
            </button>
          </div>
        </div>
      </div>
    </div>`;

  await Promise.all([fetchPOSProducts(), fetchDiscounts(), fetchCategories()]);
}

async function fetchPOSProducts() {
  try {
    const data = await api.get('/products');
    allProducts = data.data;
    renderProductGrid(allProducts);
  } catch(e) { toast(e.message, 'error'); }
}

async function fetchDiscounts() {
  try {
    const data = await api.get('/products'); // reuse — actually fetch discounts via dedicated call
    // Fetch discounts
    const res = await fetch('/api/discounts', { headers: { Authorization: `Bearer ${state.token}` } });
    if (!res.ok) return;
    const dData = await res.json();
    const sel = document.getElementById('discount-select');
    if (!sel) return;
    (dData.data || []).forEach(d => {
      if (d.value > 0) {
        const opt = document.createElement('option');
        opt.value = d.discount_id;
        opt.textContent = d.name;
        opt.dataset.type  = d.type;
        opt.dataset.value = d.value;
        sel.appendChild(opt);
      }
    });
  } catch(_) {}
}

async function fetchCategories() {
  try {
    const data = await api.get('/products/categories');
    const sel = document.getElementById('pos-category');
    if (!sel) return;
    data.data.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.category_id;
      opt.textContent = c.name;
      sel.appendChild(opt);
    });
  } catch(_) {}
}

function filterProducts() {
  const q    = document.getElementById('pos-search')?.value.toLowerCase() || '';
  const cat  = document.getElementById('pos-category')?.value || '';
  const filtered = allProducts.filter(p =>
    (!q || p.product_name.toLowerCase().includes(q) || (p.barcode||'').includes(q)) &&
    (!cat || String(p.category_id) === cat)
  );
  renderProductGrid(filtered);
}

function renderProductGrid(products) {
  const grid = document.getElementById('products-grid');
  if (!grid) return;
  if (!products.length) { grid.innerHTML = '<div class="empty"><div class="icon">📦</div><p>No products found</p></div>'; return; }
  grid.innerHTML = products.map(p => `
    <div class="product-card ${p.quantity <= 0 ? 'out-of-stock' : ''}" onclick="addToCart(${p.product_id})">
      <div class="p-cat">${p.category_name || 'Uncategorised'}</div>
      <div class="p-name">${p.product_name}</div>
      <div class="p-price">${fmt.currency(p.price)}</div>
      <div class="p-stock">${p.quantity > 0 ? `${p.quantity} in stock` : '<span style="color:var(--red)">Out of stock</span>'}</div>
    </div>`).join('');
}

function addToCart(productId) {
  const product = allProducts.find(p => p.product_id === productId);
  if (!product || product.quantity <= 0) return;
  const existing = cart.find(i => i.product_id === productId);
  if (existing) {
    if (existing.qty >= product.quantity) { toast('Insufficient stock', 'error'); return; }
    existing.qty++;
  } else {
    cart.push({ product_id: productId, name: product.product_name, price: parseFloat(product.price), qty: 1, maxQty: product.quantity });
  }
  renderCart();
  toast(`${product.product_name} added`, 'success');
}

function updateQty(productId, delta) {
  const item = cart.find(i => i.product_id === productId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) cart = cart.filter(i => i.product_id !== productId);
  else if (item.qty > item.maxQty) { item.qty = item.maxQty; toast('Max stock reached', 'error'); }
  renderCart();
}

function removeFromCart(productId) {
  cart = cart.filter(i => i.product_id !== productId);
  renderCart();
}

function clearCart() {
  cart = [];
  checkoutCustomer = null;
  checkoutDiscount = null;
  document.getElementById('selected-customer').textContent = 'Walk-in';
  document.getElementById('discount-select').value = '';
  renderCart();
}

function renderCart() {
  const container = document.getElementById('cart-items');
  const count     = document.getElementById('cart-count');
  if (!container) return;
  if (!cart.length) {
    container.innerHTML = '<div class="empty"><div class="icon">🛒</div><p>Cart is empty</p></div>';
    if (count) count.textContent = '0';
    updateTotals(0, 0, 0);
    return;
  }
  if (count) count.textContent = cart.reduce((a,i) => a + i.qty, 0);
  container.innerHTML = cart.map(item => `
    <div class="cart-item">
      <div style="flex:1">
        <div class="cart-item-name">${item.name}</div>
        <div style="font-size:0.75rem;color:var(--text-2)">${fmt.currency(item.price)} ea.</div>
      </div>
      <div class="qty-ctrl">
        <button class="qty-btn" onclick="updateQty(${item.product_id}, -1)">−</button>
        <span class="qty-val">${item.qty}</span>
        <button class="qty-btn" onclick="updateQty(${item.product_id}, 1)">+</button>
      </div>
      <span class="cart-item-price">${fmt.currency(item.price * item.qty)}</span>
      <button class="remove-btn" onclick="removeFromCart(${item.product_id})">✕</button>
    </div>`).join('');
  calculateTotals();
}

function calculateTotals() {
  const subtotal = cart.reduce((a, i) => a + i.price * i.qty, 0);
  const discSel = document.getElementById('discount-select');
  let discAmt = 0;
  if (discSel?.value) {
    const opt = discSel.options[discSel.selectedIndex];
    const type = opt.dataset.type, val = parseFloat(opt.dataset.value||0);
    discAmt = type === 'percentage' ? subtotal * val / 100 : val;
  }
  const taxable = subtotal - discAmt;
  const taxAmt  = taxable * (parseFloat(window.TAX_RATE)||0);
  const total   = taxable + taxAmt;
  updateTotals(subtotal, discAmt, taxAmt, total);
}

function updateTotals(sub, disc, tax, total) {
  const t = total ?? (sub - disc + tax);
  document.getElementById('subtotal'       ).textContent = fmt.currency(sub);
  document.getElementById('discount-amount').textContent = `-${fmt.currency(disc)}`;
  document.getElementById('tax-amount'     ).textContent = fmt.currency(tax);
  document.getElementById('total-amount'   ).textContent = fmt.currency(t);
}

function applyDiscount() { calculateTotals(); }

async function openCustomerPicker() {
  try {
    const data = await api.get('/customers');
    const rows = data.data.map(c => `
      <tr onclick="selectCustomer(${c.customer_id},'${c.full_name}')" style="cursor:pointer">
        <td>${c.full_name}</td><td>${c.phone||'—'}</td><td>${c.loyalty_points||0} pts</td>
      </tr>`).join('');
    openModal('Select Customer',
      `<div class="table-wrap">
        <table><thead><tr><th>Name</th><th>Phone</th><th>Points</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="3" style="text-align:center;color:var(--text-2)">No customers found</td></tr>'}</tbody></table>
       </div>`,
      `<button class="btn btn-secondary" onclick="selectCustomer(null,'Walk-in');closeModal()">Walk-in Customer</button>`
    );
  } catch(e) { toast(e.message,'error'); }
}

function selectCustomer(id, name) {
  checkoutCustomer = id;
  const el = document.getElementById('selected-customer');
  if (el) el.textContent = name || 'Walk-in';
  if (id) closeModal();
}

async function processCheckout() {
  if (!cart.length) { toast('Cart is empty', 'error'); return; }
  const method = document.getElementById('payment-method').value;
  const discSel = document.getElementById('discount-select');
  const discountId = discSel?.value ? parseInt(discSel.value) : null;

  const btn = document.getElementById('checkout-btn');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div> Processing…';

  try {
    const result = await api.post('/sales', {
      customer_id:    checkoutCustomer,
      items:          cart.map(i => ({ product_id: i.product_id, quantity: i.qty })),
      discount_id:    discountId,
      payment_method: method,
    });

    toast(`Sale complete! ${result.data.transaction_no}`, 'success');
    clearCart();
    await fetchPOSProducts(); // refresh stock
    showReceiptModal(result.data.sale_id);
  } catch(e) {
    toast(e.message, 'error');
    btn.disabled = false;
    btn.innerHTML = '✓ Process Payment';
  }
}

async function showReceiptModal(saleId) {
  try {
    const data = await api.get(`/receipts/${saleId}`);
    const r = data.data;
    const itemsHTML = r.items.map(i =>
      `<tr><td>${i.name}</td><td style="text-align:right">${i.qty}</td><td style="text-align:right">${fmt.currency(i.unit_price)}</td><td style="text-align:right">${fmt.currency(i.subtotal)}</td></tr>`
    ).join('');
    openModal('Receipt',
      `<div class="receipt">
        <div class="receipt-header">
          <h3>${r.store_name}</h3>
          <div>${r.store_address}</div>
          <div>${r.store_phone}</div>
          <div style="margin-top:8px;font-size:10px">TXN: ${r.transaction_no}</div>
          <div style="font-size:10px">${fmt.datetime(r.date_time)}</div>
          <div style="font-size:10px">Cashier: ${r.cashier} | Customer: ${r.customer}</div>
        </div>
        <div class="receipt-items">
          <table>
            <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
            <tbody>${itemsHTML}</tbody>
          </table>
        </div>
        <div class="receipt-total">
          <div style="display:flex;justify-content:space-between"><span>Subtotal</span><span>${fmt.currency(r.subtotal)}</span></div>
          ${r.discount_amount > 0 ? `<div style="display:flex;justify-content:space-between"><span>Discount</span><span>-${fmt.currency(r.discount_amount)}</span></div>` : ''}
          ${r.tax_amount > 0 ? `<div style="display:flex;justify-content:space-between"><span>Tax (${r.tax_rate}%)</span><span>${fmt.currency(r.tax_amount)}</span></div>` : ''}
          <div class="grand" style="display:flex;justify-content:space-between;margin-top:6px"><span>TOTAL</span><span>${fmt.currency(r.total_amount)}</span></div>
          <div style="margin-top:6px;font-size:10px">Payment: ${r.payment_method.replace('_',' ').toUpperCase()}</div>
        </div>
        <div class="receipt-footer">Thank you for your purchase!<br>Please come again.</div>
       </div>`,
      `<button class="btn btn-secondary" onclick="window.print()">🖨 Print</button>
       <button class="btn btn-primary" onclick="closeModal()">Close</button>`
    );
  } catch(_) {}
}
