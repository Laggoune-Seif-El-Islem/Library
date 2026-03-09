// ── app.js — Main application logic ──────────────────────────
import { db } from "./firebase-config.js";
import {
  collection, doc, addDoc, getDoc, getDocs, setDoc, deleteDoc,
  query, orderBy, where, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ─────────────────────────────────────────────────────────────
// SESSION & ROLE GUARD
// ─────────────────────────────────────────────────────────────
const sessionRaw = sessionStorage.getItem("libra_user");
if (!sessionRaw) { window.location.href = "login.html"; throw new Error("Not logged in"); }
const CURRENT_USER = JSON.parse(sessionRaw);
const IS_ADMIN     = CURRENT_USER.role === "admin";

window.doLogout = function() {
  sessionStorage.removeItem("libra_user");
  window.location.href = "login.html";
};

// ─────────────────────────────────────────────────────────────
// FIREBASE STATUS
// ─────────────────────────────────────────────────────────────
try {
  document.getElementById("statusDot").classList.add("connected");
  document.getElementById("statusText").textContent = "Firebase connected";
} catch(e) {}

// ─────────────────────────────────────────────────────────────
// BOOT: apply role-based UI
// ─────────────────────────────────────────────────────────────
function bootUI() {
  // Show user info in sidebar
  document.getElementById("userName").textContent  = CURRENT_USER.fullName || CURRENT_USER.username;
  document.getElementById("userRole").textContent  = IS_ADMIN ? "👑 Admin" : "🧑 Employee";
  document.getElementById("userAvatar").textContent = (CURRENT_USER.fullName || CURRENT_USER.username)[0].toUpperCase();

  // Show/hide nav items and pages by role
  document.querySelectorAll(".admin-only").forEach(el => {
    el.style.display = IS_ADMIN ? "" : "none";
  });
  document.querySelectorAll(".employee-only").forEach(el => {
    el.style.display = IS_ADMIN ? "none" : "";
  });

  // Navigate to correct default page
  if (IS_ADMIN) navigate("dashboard");
  else          navigate("sales");
}

// ─────────────────────────────────────────────────────────────
// NAVIGATION
// ─────────────────────────────────────────────────────────────
window.navigate = function(page) {
  // Block employees from admin pages
  const adminPages = ["dashboard","inventory","history","staff"];
  if (!IS_ADMIN && adminPages.includes(page)) return;

  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));

  const pageEl = document.getElementById(`page-${page}`);
  const navEl  = document.querySelector(`[data-page="${page}"]`);
  if (pageEl) pageEl.classList.add("active");
  if (navEl)  navEl.classList.add("active");

  if      (page === "dashboard") loadDashboard();
  else if (page === "inventory") loadInventory();
  else if (page === "inv-view")  loadInvView();
  else if (page === "sales")     loadSaleProducts();
  else if (page === "history")   loadHistory();
  else if (page === "staff")     loadStaff();
};

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────
function fmt(n) {
  return Number(n).toLocaleString("fr-DZ", {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  }) + " DZD";
}

function fmtDate(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString("fr-DZ", { year:"numeric", month:"short", day:"numeric" });
}

function fmtDateTime(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString("fr-DZ", { month:"short", day:"numeric", year:"numeric" })
       + " " + d.toLocaleTimeString("fr-DZ", { hour:"2-digit", minute:"2-digit" });
}

function esc(str) {
  if (!str) return "";
  return String(str).replace(/&/g,"&amp;").replace(/</g,"&lt;")
                    .replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

function catClass(cat) {
  const m = { Book:"cat-book", Furniture:"cat-furniture",
    "Office Supply":"cat-office", Stationery:"cat-stationery" };
  return m[cat] || "cat-other";
}

window.showToast = function(msg, type="info") {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.className   = `toast show ${type}`;
  setTimeout(() => t.className = "toast", 3200);
};

function animateNumber(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  let v = 0;
  const step  = Math.max(1, Math.ceil(target / 24));
  const timer = setInterval(() => {
    v = Math.min(v + step, target);
    el.textContent = v;
    if (v >= target) clearInterval(timer);
  }, 35);
}

// ─────────────────────────────────────────────────────────────
// PASSWORD HASH
// ─────────────────────────────────────────────────────────────
async function hashPassword(pw) {
  const buf  = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pw));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,"0")).join("");
}

// ─────────────────────────────────────────────────────────────
// BARCODE GENERATION
// ─────────────────────────────────────────────────────────────
function generateBarcodeNum(productId) {
  const chars = productId.replace(/[^a-zA-Z0-9]/g, "");
  let num = "";
  for (let i = 0; i < chars.length && num.length < 11; i++) {
    num += chars.charCodeAt(i).toString().slice(-1);
  }
  num = num.padEnd(11, "0").slice(0, 11);
  let sum = 0;
  for (let i = 0; i < 11; i++) sum += parseInt(num[i]) * (i % 2 === 0 ? 1 : 3);
  return num + ((10 - (sum % 10)) % 10);
}

function renderBarcodeSvg(svgEl, code) {
  try {
    JsBarcode(svgEl, code, {
      format:"EAN13", width:2, height:60, displayValue:true,
      fontSize:13, margin:6, background:"#ffffff", lineColor:"#000000"
    });
  } catch(e) {
    JsBarcode(svgEl, code, {
      format:"CODE128", width:2, height:60, displayValue:true,
      fontSize:13, margin:6, background:"#ffffff", lineColor:"#000000"
    });
  }
}

window.showBarcodeModal = function(productId, productName) {
  const code = generateBarcodeNum(productId);
  document.getElementById("barcodeProductName").textContent = productName;
  document.getElementById("barcodeNumber").textContent      = code;
  const svg = document.getElementById("barcodeSvg");
  svg.innerHTML = "";
  renderBarcodeSvg(svg, code);
  document.getElementById("barcodeModal").classList.add("open");
};

window.closeBarcodeModal = function() {
  document.getElementById("barcodeModal").classList.remove("open");
};

window.printBarcode = function() {
  const name = document.getElementById("barcodeProductName").textContent;
  const area = document.getElementById("barcodePrintArea");
  const win  = window.open("", "_blank", "width=420,height=320");
  win.document.write(`
    <html><head><title>Barcode – ${name}</title>
    <style>
      body { font-family:sans-serif; text-align:center; padding:24px; }
      h3   { margin-bottom:12px; font-size:15px; }
      @media print { button { display:none; } }
    </style></head><body>
    <h3>${name}</h3>${area.innerHTML}
    <br><button onclick="window.print()">🖨 Print</button>
    </body></html>`);
  win.document.close();
  setTimeout(() => win.print(), 400);
};

// ─────────────────────────────────────────────────────────────
// DASHBOARD (admin only)
// ─────────────────────────────────────────────────────────────
window.loadDashboard = async function() {
  try {
    const [prodSnap, salesSnap] = await Promise.all([
      getDocs(collection(db, "products")),
      getDocs(query(collection(db, "sales"), orderBy("created_at","desc")))
    ]);
    const products = prodSnap.docs.map(d => ({ id:d.id, ...d.data() }));
    const sales    = salesSnap.docs.map(d => ({ id:d.id, ...d.data() }));
    const revenue  = sales.reduce((s,x) => s + (x.total||0), 0);

    animateNumber("stat-products", products.length);
    animateNumber("stat-lowstock", products.filter(p => p.quantity <= 5).length);
    animateNumber("stat-txns",     sales.length);
    document.getElementById("stat-revenue").textContent = fmt(revenue);

    const tbody = document.getElementById("dashSalesTbody");
    tbody.innerHTML = !sales.length
      ? `<tr><td colspan="5" class="empty-row">No sales yet</td></tr>`
      : sales.slice(0,20).map(s => `
          <tr>
            <td>${fmtDate(s.created_at)}</td>
            <td>${esc(s.cashierName || "—")}</td>
            <td>${esc(s.customer_name || "Walk-in")}</td>
            <td>${(s.items||[]).reduce((a,i)=>a+i.quantity,0)}</td>
            <td style="color:var(--green);font-weight:600">${fmt(s.total||0)}</td>
          </tr>`).join("");
  } catch(e) { console.error("[Dashboard]", e); }
};

// ─────────────────────────────────────────────────────────────
// INVENTORY — Admin full control
// ─────────────────────────────────────────────────────────────
let allProducts = [];

window.loadInventory = async function() {
  document.getElementById("invTbody").innerHTML =
    `<tr><td colspan="7" class="empty-row">Loading…</td></tr>`;
  try {
    const snap  = await getDocs(collection(db, "products"));
    allProducts = snap.docs.map(d => ({ id:d.id, ...d.data() }));
    renderInventory(allProducts);
  } catch(e) { showToast("Failed to load inventory","error"); }
};

function renderInventory(products) {
  const tbody = document.getElementById("invTbody");
  document.getElementById("invCount").textContent = `${products.length} product(s)`;
  if (!products.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-row">No products found</td></tr>`;
    return;
  }
  tbody.innerHTML = products.map(p => {
    const code = generateBarcodeNum(p.id);
    return `
      <tr class="${p.quantity<=5?'low-stock':''}">
        <td><strong>${esc(p.name)}</strong></td>
        <td><span class="cat-pill ${catClass(p.category)}">${esc(p.category)}</span></td>
        <td style="font-weight:600">${fmt(p.price)}</td>
        <td style="color:${p.quantity<=5?'var(--red)':'var(--text)'};font-weight:${p.quantity<=5?700:400}">
          ${p.quantity}${p.quantity<=5?' ⚠':''}
        </td>
        <td>
          <span class="barcode-code" onclick="showBarcodeModal('${p.id}','${esc(p.name)}')" title="View barcode">
            ${code}
          </span>
        </td>
        <td style="color:var(--text2)">${esc(p.author||p.brand||"—")}</td>
        <td>
          <div class="action-btns">
            <button class="btn btn-ghost btn-sm" onclick="editProduct('${p.id}')">✏️</button>
            <button class="btn btn-ghost btn-sm" onclick="showBarcodeModal('${p.id}','${esc(p.name)}')">🔖</button>
            <button class="btn btn-danger btn-sm" onclick="deleteProduct('${p.id}','${esc(p.name)}')">🗑</button>
          </div>
        </td>
      </tr>`;
  }).join("");
}

window.filterInventory = function() {
  const q   = document.getElementById("invSearch").value.toLowerCase();
  const cat = document.getElementById("invCatFilter").value;
  renderInventory(allProducts.filter(p => {
    const code = generateBarcodeNum(p.id);
    return (!q  || p.name?.toLowerCase().includes(q)  ||
                   p.author?.toLowerCase().includes(q) ||
                   p.isbn?.toLowerCase().includes(q)   ||
                   p.brand?.toLowerCase().includes(q)  ||
                   code.includes(q))
        && (!cat || p.category === cat);
  }));
};

// ── Product modal ──────────────────────────────────────────────
window.openProductModal = function() {
  clearProductForm();
  document.getElementById("modalTitle").textContent = "Add Product";
  document.getElementById("editProductId").value    = "";
  document.getElementById("barcodePreviewSection").style.display = "none";
  document.getElementById("productModal").classList.add("open");
};

window.closeProductModal = function() {
  document.getElementById("productModal").classList.remove("open");
};

window.editProduct = async function(id) {
  const snap = await getDoc(doc(db,"products",id));
  if (!snap.exists()) return;
  const p = snap.data();
  document.getElementById("modalTitle").textContent = "Edit Product";
  document.getElementById("editProductId").value    = id;
  document.getElementById("fName").value       = p.name        || "";
  document.getElementById("fCategory").value   = p.category    || "Book";
  document.getElementById("fPrice").value      = p.price       || "";
  document.getElementById("fQty").value        = p.quantity    || "";
  document.getElementById("fDesc").value       = p.description || "";
  document.getElementById("fAuthor").value     = p.author      || "";
  document.getElementById("fIsbn").value       = p.isbn        || "";
  document.getElementById("fPublisher").value  = p.publisher   || "";
  document.getElementById("fBrand").value      = p.brand       || "";
  document.getElementById("fColor").value      = p.color       || "";
  document.getElementById("fDimensions").value = p.dimensions  || "";
  toggleCategoryFields();
  // show existing barcode
  const code = generateBarcodeNum(id);
  const svg  = document.getElementById("modalBarcodesvg");
  svg.innerHTML = "";
  renderBarcodeSvg(svg, code);
  document.getElementById("modalBarcodeNum").textContent          = code;
  document.getElementById("barcodePreviewSection").style.display  = "block";
  document.getElementById("productModal").classList.add("open");
};

window.saveProduct = async function() {
  const name  = document.getElementById("fName").value.trim();
  const price = parseFloat(document.getElementById("fPrice").value);
  const qty   = parseInt(document.getElementById("fQty").value);
  const cat   = document.getElementById("fCategory").value;
  if (!name)        { showToast("Name is required","error");      return; }
  if (isNaN(price)) { showToast("Enter a valid price","error");   return; }
  if (isNaN(qty))   { showToast("Enter a valid quantity","error");return; }

  const data = {
    name, category:cat, price, quantity:qty,
    description: document.getElementById("fDesc").value.trim(),
    author:      document.getElementById("fAuthor").value.trim()     || null,
    isbn:        document.getElementById("fIsbn").value.trim()       || null,
    publisher:   document.getElementById("fPublisher").value.trim()  || null,
    brand:       document.getElementById("fBrand").value.trim()      || null,
    color:       document.getElementById("fColor").value.trim()      || null,
    dimensions:  document.getElementById("fDimensions").value.trim() || null,
    updated_at:  serverTimestamp(),
  };

  const editId = document.getElementById("editProductId").value;
  try {
    let savedId = editId;
    if (editId) {
      await setDoc(doc(db,"products",editId), data, { merge:true });
      showToast("Product updated ✓","success");
    } else {
      data.created_at = serverTimestamp();
      const ref = await addDoc(collection(db,"products"), data);
      savedId = ref.id;
      showToast("Product added ✓","success");
    }
    // Close the modal and refresh the inventory list
    closeProductModal();
    loadInventory();
  } catch(e) { showToast("Save failed: "+e.message,"error"); }
};

window.deleteProduct = async function(id, name) {
  if (!confirm(`Delete "${name}"?\nThis cannot be undone.`)) return;
  await deleteDoc(doc(db,"products",id));
  showToast(`"${name}" deleted`,"success");
  loadInventory();
};

function clearProductForm() {
  ["fName","fPrice","fQty","fDesc","fAuthor","fIsbn",
   "fPublisher","fBrand","fColor","fDimensions"].forEach(id => {
    document.getElementById(id).value = "";
  });
  document.getElementById("fCategory").value = "Book";
  toggleCategoryFields();
}

window.toggleCategoryFields = function() {
  const cat = document.getElementById("fCategory").value;
  document.getElementById("bookFields").style.display  = cat==="Book" ? "flex" : "none";
  document.getElementById("otherFields").style.display = cat!=="Book" ? "flex" : "none";
};

// ─────────────────────────────────────────────────────────────
// INVENTORY VIEW — Employee (read-only + print barcode)
// ─────────────────────────────────────────────────────────────
let invViewProducts = [];

window.loadInvView = async function() {
  document.getElementById("invViewTbody").innerHTML =
    `<tr><td colspan="6" class="empty-row">Loading…</td></tr>`;
  try {
    const snap    = await getDocs(collection(db,"products"));
    invViewProducts = snap.docs.map(d => ({ id:d.id, ...d.data() }));
    allProducts     = invViewProducts; // keep in sync for sales page
    renderInvView(invViewProducts);
  } catch(e) { showToast("Failed to load products","error"); }
};

function renderInvView(products) {
  const tbody = document.getElementById("invViewTbody");
  if (!products.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-row">No products found</td></tr>`;
    return;
  }
  tbody.innerHTML = products.map(p => {
    const code = generateBarcodeNum(p.id);
    return `
      <tr class="${p.quantity<=5?'low-stock':''}">
        <td><strong>${esc(p.name)}</strong></td>
        <td><span class="cat-pill ${catClass(p.category)}">${esc(p.category)}</span></td>
        <td style="font-weight:600">${fmt(p.price)}</td>
        <td style="color:${p.quantity<=5?'var(--red)':'var(--text)'}">
          ${p.quantity}${p.quantity<=5?' ⚠':''}
        </td>
        <td><span class="barcode-code">${code}</span></td>
        <td>
          <button class="btn btn-ghost btn-sm" onclick="showBarcodeModal('${p.id}','${esc(p.name)}')">
            🖨 Print Barcode
          </button>
        </td>
      </tr>`;
  }).join("");
}

window.filterInvView = function() {
  const q   = document.getElementById("invViewSearch").value.toLowerCase();
  const cat = document.getElementById("invViewCatFilter").value;
  renderInvView(invViewProducts.filter(p => {
    const code = generateBarcodeNum(p.id);
    return (!q  || p.name?.toLowerCase().includes(q) || code.includes(q))
        && (!cat || p.category === cat);
  }));
};

// ─────────────────────────────────────────────────────────────
// SALES
// ─────────────────────────────────────────────────────────────
let cart = [];

window.loadSaleProducts = async function() {
  try {
    const snap  = await getDocs(collection(db,"products"));
    allProducts = snap.docs.map(d => ({ id:d.id, ...d.data() }));

    const sel = document.getElementById("saleProdSelect");
    sel.innerHTML = `<option value="">— choose a product —</option>` +
      allProducts.map(p =>
        `<option value="${p.id}">${esc(p.name)} (${p.category})</option>`
      ).join("");

    const tbody = document.getElementById("saleProdTbody");
    tbody.innerHTML = !allProducts.length
      ? `<tr><td colspan="4" class="empty-row">No products</td></tr>`
      : allProducts.map(p => `
          <tr class="${p.quantity<=5?'low-stock':''}" style="cursor:pointer"
              onclick="quickPickProduct('${p.id}')">
            <td><strong>${esc(p.name)}</strong></td>
            <td><span class="cat-pill ${catClass(p.category)}">${esc(p.category)}</span></td>
            <td>${fmt(p.price)}</td>
            <td style="color:${p.quantity<=5?'var(--red)':'var(--text)'}">
              ${p.quantity}${p.quantity<=5?' ⚠':''}
            </td>
          </tr>`).join("");

    // Auto-focus scanner input when on sales page
    setTimeout(() => {
      const si = document.getElementById("scannerInput");
      if (si) si.focus();
    }, 200);
  } catch(e) { showToast("Failed to load products","error"); }
};

window.quickPickProduct = function(id) {
  document.getElementById("saleProdSelect").value = id;
  onProductPick();
};

window.onProductPick = function() {
  const id = document.getElementById("saleProdSelect").value;
  const p  = allProducts.find(x => x.id === id);
  const pills = document.getElementById("productPills");
  if (!p) { pills.innerHTML = ""; return; }
  pills.innerHTML = `
    <span class="info-pill${p.quantity<=5?' warning':''}">📦 Stock: ${p.quantity}</span>
    <span class="info-pill">💰 ${fmt(p.price)}</span>
    <span class="info-pill cat-pill ${catClass(p.category)}">${p.category}</span>
  `;
};

// ── USB / HID Scanner logic ────────────────────────────────────
// Hardware barcode scanners work as keyboard wedge devices:
// they type the barcode digits rapidly then send Enter/Tab.
// We detect rapid input (< 50ms between keystrokes) and treat
// the accumulated string as a barcode scan.

let scanBuffer    = "";
let scanLastTime  = 0;
const SCAN_SPEED_THRESHOLD = 50; // ms — faster than human typing

window.onScannerKey = function(event) {
  // Enter key → process whatever is in the field
  if (event.key === "Enter") {
    event.preventDefault();
    const code = document.getElementById("scannerInput").value.trim();
    if (code) {
      processScanCode(code);
      document.getElementById("scannerInput").value = "";
    }
  }
};

window.onScannerInput = function(event) {
  const now  = Date.now();
  const gap  = now - scanLastTime;
  scanLastTime = now;

  // If keystrokes come very fast → barcode scanner (not human typing)
  if (gap < SCAN_SPEED_THRESHOLD) {
    scanBuffer = document.getElementById("scannerInput").value;
  } else {
    // Human typed — allow normal use; they'll press Enter to confirm
    scanBuffer = "";
  }
};

function processScanCode(code) {
  // 1. Try exact barcode number match
  let match = allProducts.find(p => generateBarcodeNum(p.id) === code);

  // 2. Try ISBN match (books)
  if (!match) match = allProducts.find(p => p.isbn && p.isbn.replace(/-/g,"") === code.replace(/-/g,""));

  // 3. Try partial name match
  if (!match) {
    const lower = code.toLowerCase();
    match = allProducts.find(p => p.name?.toLowerCase().includes(lower));
  }

  if (match) {
    // Flash scanner input border green
    const inp = document.getElementById("scannerInput");
    inp.classList.add("scan-success");
    setTimeout(() => inp.classList.remove("scan-success"), 600);

    const qty = parseInt(document.getElementById("saleQty").value) || 1;
    const existing = cart.find(c => c.productId === match.id);
    if (existing) { existing.quantity += qty; }
    else { cart.push({ productId:match.id, name:match.name, quantity:qty, unitPrice:match.price }); }
    renderCart();
    showToast(`✅ ${match.name} added`, "success");

    // Update pill info
    document.getElementById("saleProdSelect").value = match.id;
    onProductPick();
  } else {
    const inp = document.getElementById("scannerInput");
    inp.classList.add("scan-error");
    setTimeout(() => inp.classList.remove("scan-error"), 600);
    showToast(`No product found for: "${code}"`, "error");
  }

  document.getElementById("scannerInput").value = "";
}

window.addToCart = function() {
  const id  = document.getElementById("saleProdSelect").value;
  const qty = parseInt(document.getElementById("saleQty").value);
  if (!id)       { showToast("Select a product first","error"); return; }
  if (!qty||qty<1){ showToast("Enter a valid quantity","error"); return; }
  const p = allProducts.find(x => x.id === id);
  if (!p) return;
  const existing = cart.find(c => c.productId === id);
  if (existing) existing.quantity += qty;
  else cart.push({ productId:id, name:p.name, quantity:qty, unitPrice:p.price });
  renderCart();
  showToast(`${p.name} added to cart`,"success");
};

window.removeFromCart = function(idx) { cart.splice(idx,1); renderCart(); };
window.clearCart      = function()    { cart = [];           renderCart(); };

function renderCart() {
  const tbody = document.getElementById("cartTbody");
  if (!cart.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-row">Cart is empty</td></tr>`;
    document.getElementById("cartTotal").textContent = "0 DZD";
    document.getElementById("cartCount").textContent = "0 items";
    return;
  }
  const total = cart.reduce((s,i) => s + i.quantity*i.unitPrice, 0);
  const count = cart.reduce((s,i) => s + i.quantity, 0);
  tbody.innerHTML = cart.map((item,i) => `
    <tr>
      <td style="font-weight:500">${esc(item.name)}</td>
      <td style="text-align:center">${item.quantity}</td>
      <td>${fmt(item.unitPrice)}</td>
      <td style="color:var(--green);font-weight:600">${fmt(item.quantity*item.unitPrice)}</td>
      <td><button class="btn btn-danger btn-sm" onclick="removeFromCart(${i})">✕</button></td>
    </tr>`).join("");
  document.getElementById("cartTotal").textContent = fmt(total);
  document.getElementById("cartCount").textContent = `${count} item${count!==1?"s":""}`;
}

window.completeSale = async function() {
  if (!cart.length) { showToast("Cart is empty","error"); return; }

  for (const item of cart) {
    const p = allProducts.find(x => x.id === item.productId);
    if (p && item.quantity > p.quantity) {
      showToast(`Only ${p.quantity} unit(s) of "${p.name}" in stock`,"error");
      return;
    }
  }

  const customer = document.getElementById("saleCustomer").value.trim() || "Walk-in Customer";
  const total    = cart.reduce((s,i) => s + i.quantity*i.unitPrice, 0);
  if (!confirm(`Complete sale for: ${customer}\nTotal: ${fmt(total)}\n\nProceed?`)) return;

  try {
    for (const item of cart) {
      const p = allProducts.find(x => x.id === item.productId);
      if (p) await setDoc(doc(db,"products",item.productId),
                { quantity: p.quantity - item.quantity }, { merge:true });
    }
    await addDoc(collection(db,"sales"), {
      customer_name: customer,
      cashierName:   CURRENT_USER.fullName || CURRENT_USER.username,
      cashierId:     CURRENT_USER.id,
      items: cart.map(i => ({
        product_id:   i.productId,
        product_name: i.name,
        quantity:     i.quantity,
        unit_price:   i.unitPrice,
        subtotal:     i.quantity * i.unitPrice,
      })),
      total,
      created_at: serverTimestamp(),
    });
    showToast("Sale completed! 🎉","success");
    clearCart();
    loadSaleProducts();
  } catch(e) { showToast("Sale failed: "+e.message,"error"); }
};

// ─────────────────────────────────────────────────────────────
// SALES HISTORY (admin only)
// ─────────────────────────────────────────────────────────────
window.loadHistory = async function() {
  document.getElementById("historyTbody").innerHTML =
    `<tr><td colspan="6" class="empty-row">Loading…</td></tr>`;
  try {
    const staffFilter = document.getElementById("historyStaffFilter")?.value || "";
    let q = query(collection(db,"sales"), orderBy("created_at","desc"));
    const snap  = await getDocs(q);
    let sales   = snap.docs.map(d => ({ id:d.id, ...d.data() }));
    if (staffFilter) sales = sales.filter(s => s.cashierId === staffFilter);

    const tbody = document.getElementById("historyTbody");
    tbody.innerHTML = !sales.length
      ? `<tr><td colspan="6" class="empty-row">No sales found</td></tr>`
      : sales.map(s => `
          <tr>
            <td>${fmtDateTime(s.created_at)}</td>
            <td>${esc(s.cashierName||"—")}</td>
            <td>${esc(s.customer_name||"Walk-in")}</td>
            <td>${(s.items||[]).reduce((a,i)=>a+i.quantity,0)}</td>
            <td style="color:var(--green);font-weight:600">${fmt(s.total||0)}</td>
            <td><button class="btn btn-ghost btn-sm" onclick="showSaleDetail('${s.id}')">View ↗</button></td>
          </tr>`).join("");
  } catch(e) { showToast("Failed to load history","error"); }
};

window.showSaleDetail = async function(id) {
  const snap = await getDoc(doc(db,"sales",id));
  if (!snap.exists()) return;
  const s    = snap.data();
  const body = document.getElementById("saleDetailBody");
  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;margin-bottom:16px">
      <div>
        <div style="font-size:12px;color:var(--text3)">Customer</div>
        <div style="font-size:15px;font-weight:600">${esc(s.customer_name||"Walk-in")}</div>
        <div style="font-size:12px;color:var(--text3);margin-top:6px">Cashier</div>
        <div style="font-size:14px">${esc(s.cashierName||"—")}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:12px;color:var(--text3)">Date</div>
        <div style="font-size:15px">${fmtDateTime(s.created_at)}</div>
      </div>
    </div>
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Product</th><th>Qty</th><th>Unit Price</th><th>Subtotal</th></tr></thead>
        <tbody>
          ${(s.items||[]).map(i=>`
            <tr>
              <td>${esc(i.product_name)}</td><td>${i.quantity}</td>
              <td>${fmt(i.unit_price)}</td>
              <td style="font-weight:600">${fmt(i.subtotal)}</td>
            </tr>`).join("")}
        </tbody>
      </table>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;
                margin-top:16px;padding:12px 0;border-top:1px solid var(--border)">
      <span style="color:var(--text2)">Total</span>
      <span style="font-family:'Syne',sans-serif;font-size:22px;font-weight:800;
                   color:var(--green)">${fmt(s.total||0)}</span>
    </div>`;
  document.getElementById("saleDetailModal").classList.add("open");
};

window.closeSaleDetail = function() {
  document.getElementById("saleDetailModal").classList.remove("open");
};

// ─────────────────────────────────────────────────────────────
// STAFF MANAGEMENT (admin only)
// ─────────────────────────────────────────────────────────────
window.loadStaff = async function() {
  try {
    const [usersSnap, logsSnap] = await Promise.all([
      getDocs(collection(db,"users")),
      getDocs(query(collection(db,"login_logs"), orderBy("loginAt","desc")))
    ]);
    const users = usersSnap.docs.map(d => ({ id:d.id, ...d.data() }));
    const logs  = logsSnap.docs.map(d => ({ id:d.id, ...d.data() }));

    // Populate staff filter dropdowns
    const staffOptions = users.map(u =>
      `<option value="${u.id}">${esc(u.fullName||u.username)} (${u.role})</option>`
    ).join("");
    const filterEls = ["loginLogFilter","historyStaffFilter"];
    filterEls.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = `<option value="">All Staff</option>` + staffOptions;
    });

    // Render staff table
    const tbody = document.getElementById("staffTbody");
    tbody.innerHTML = !users.length
      ? `<tr><td colspan="5" class="empty-row">No users found</td></tr>`
      : users.map(u => `
          <tr>
            <td><strong>${esc(u.fullName||"—")}</strong></td>
            <td><code style="font-size:12px;color:var(--accent)">${esc(u.username)}</code></td>
            <td>
              <span class="cat-pill ${u.role==='admin'?'cat-book':'cat-office'}">
                ${u.role==='admin'?'👑 Admin':'🧑 Employee'}
              </span>
            </td>
            <td>
              <span style="color:${u.active!==false?'var(--green)':'var(--red)'}">
                ${u.active!==false?'● Active':'● Inactive'}
              </span>
            </td>
            <td>
              <div class="action-btns">
                <button class="btn btn-ghost btn-sm" onclick="editStaff('${u.id}')">✏️ Edit</button>
                ${u.id !== CURRENT_USER.id
                  ? `<button class="btn btn-ghost btn-sm" onclick="toggleStaffActive('${u.id}','${u.active!==false}')">
                       ${u.active!==false?'🔒 Disable':'🔓 Enable'}
                     </button>`
                  : `<span style="font-size:11px;color:var(--text3)">(you)</span>`}
              </div>
            </td>
          </tr>`).join("");

    // Render login logs
    loadLoginLogs(logs);
  } catch(e) { showToast("Failed to load staff","error"); console.error(e); }
};

function loadLoginLogs(logsParam) {
  const tbody  = document.getElementById("loginLogTbody");
  const filter = document.getElementById("loginLogFilter")?.value || "";

  getDocs(query(collection(db,"login_logs"), orderBy("loginAt","desc"))).then(snap => {
    let logs = snap.docs.map(d => d.data());
    if (filter) logs = logs.filter(l => l.userId === filter);
    tbody.innerHTML = !logs.length
      ? `<tr><td colspan="3" class="empty-row">No login records</td></tr>`
      : logs.slice(0,50).map(l => `
          <tr>
            <td>${fmtDateTime(l.loginAt)}</td>
            <td><strong>${esc(l.fullName||l.username)}</strong>
                <span style="font-size:11px;color:var(--text3);margin-left:6px">@${esc(l.username)}</span>
            </td>
            <td><span class="cat-pill ${l.role==='admin'?'cat-book':'cat-office'}">
              ${l.role==='admin'?'Admin':'Employee'}
            </span></td>
          </tr>`).join("");
  });
}

window.loadLoginLogs = loadLoginLogs;

// ── Staff modal ────────────────────────────────────────────────
window.openStaffModal = function() {
  document.getElementById("staffModalTitle").textContent = "Add Employee";
  document.getElementById("editStaffId").value  = "";
  document.getElementById("sFullName").value    = "";
  document.getElementById("sUsername").value    = "";
  document.getElementById("sPassword").value    = "";
  document.getElementById("sRole").value        = "employee";
  document.getElementById("sPasswordGroup").style.display = "";
  document.getElementById("staffError").style.display     = "none";
  document.getElementById("staffModal").classList.add("open");
};

window.closeStaffModal = function() {
  document.getElementById("staffModal").classList.remove("open");
};

window.editStaff = async function(id) {
  const snap = await getDoc(doc(db,"users",id));
  if (!snap.exists()) return;
  const u = snap.data();
  document.getElementById("staffModalTitle").textContent = "Edit Employee";
  document.getElementById("editStaffId").value = id;
  document.getElementById("sFullName").value   = u.fullName || "";
  document.getElementById("sUsername").value   = u.username || "";
  document.getElementById("sPassword").value   = "";
  document.getElementById("sRole").value       = u.role     || "employee";
  document.getElementById("sPasswordGroup").style.display = "";
  document.getElementById("staffError").style.display     = "none";
  document.getElementById("staffModal").classList.add("open");
};

window.saveStaff = async function() {
  const fullName = document.getElementById("sFullName").value.trim();
  const username = document.getElementById("sUsername").value.trim().toLowerCase();
  const password = document.getElementById("sPassword").value;
  const role     = document.getElementById("sRole").value;
  const editId   = document.getElementById("editStaffId").value;
  const errEl    = document.getElementById("staffError");

  errEl.style.display = "none";

  if (!fullName || !username) {
    errEl.textContent   = "Full name and username are required.";
    errEl.style.display = "block"; return;
  }
  if (!editId && !password) {
    errEl.textContent   = "Password is required for new accounts.";
    errEl.style.display = "block"; return;
  }
  if (password && password.length < 6) {
    errEl.textContent   = "Password must be at least 6 characters.";
    errEl.style.display = "block"; return;
  }

  // Check username uniqueness
  const existing = await getDocs(query(collection(db,"users"), where("username","==",username)));
  if (!existing.empty && existing.docs[0].id !== editId) {
    errEl.textContent   = "Username already taken.";
    errEl.style.display = "block"; return;
  }

  try {
    const data = { fullName, username, role, active:true, updated_at:serverTimestamp() };
    if (password) data.password = await hashPassword(password);

    if (editId) {
      await setDoc(doc(db,"users",editId), data, { merge:true });
      showToast("Staff account updated ✓","success");
    } else {
      data.createdAt = serverTimestamp();
      await addDoc(collection(db,"users"), data);
      showToast(`Account created for ${fullName} ✓`,"success");
    }
    closeStaffModal();
    loadStaff();
  } catch(e) { showToast("Save failed: "+e.message,"error"); }
};

window.toggleStaffActive = async function(id, currentActive) {
  const newState = currentActive === "true" ? false : true;
  await setDoc(doc(db,"users",id), { active:newState }, { merge:true });
  showToast(newState ? "Account enabled" : "Account disabled","success");
  loadStaff();
};

// ─────────────────────────────────────────────────────────────
// SEED SAMPLE DATA
// ─────────────────────────────────────────────────────────────
window.seedSampleData = async function() {
  const products = [
    { name:"Atomic Habits",            category:"Book",         price:1800,  quantity:25, author:"James Clear",      isbn:"978-0735211292", publisher:"Avery" },
    { name:"The Pragmatic Programmer", category:"Book",         price:3500,  quantity:15, author:"David Thomas",     isbn:"978-0135957059", publisher:"Addison-Wesley" },
    { name:"Clean Code",               category:"Book",         price:3200,  quantity:12, author:"Robert C. Martin", isbn:"978-0132350884", publisher:"Prentice Hall" },
    { name:"Deep Work",                category:"Book",         price:2100,  quantity:20, author:"Cal Newport",      isbn:"978-1455586691", publisher:"Grand Central" },
    { name:"1984",                     category:"Book",         price:1200,  quantity:22, author:"George Orwell",    isbn:"978-0451524935", publisher:"Signet Classics" },
    { name:"Ergonomic Office Chair",   category:"Furniture",    price:32000, quantity:8,  brand:"ErgoPlus",   color:"Black",     dimensions:"66×66×114cm" },
    { name:"Standing Desk",            category:"Furniture",    price:45000, quantity:5,  brand:"FlexiDesk",  color:"Walnut",    dimensions:"152×76cm" },
    { name:"Bookshelf 5-Tier",         category:"Furniture",    price:11500, quantity:12, brand:"Sturdy Co.", color:"Oak Brown", dimensions:"81×30×178cm" },
    { name:"A4 Paper Ream (500 sh.)",  category:"Office Supply",price:650,   quantity:100,brand:"PaperMax",   color:"White" },
    { name:"Ballpoint Pens (x12)",     category:"Office Supply",price:350,   quantity:60, brand:"PenCraft",   color:"Blue" },
    { name:"Sticky Notes Multipack",   category:"Office Supply",price:480,   quantity:45, brand:"StickIt",    color:"Assorted" },
    { name:"Stapler + 1000 Staples",   category:"Office Supply",price:950,   quantity:30, brand:"BindAll",    color:"Black" },
    { name:"Leather Notebook A5",      category:"Stationery",   price:1400,  quantity:35, brand:"WriteWell",  color:"Dark Brown" },
    { name:"Fountain Pen Set",         category:"Stationery",   price:2600,  quantity:15, brand:"InkFlow",    color:"Matte Black" },
    { name:"Highlighter Set x6",       category:"Stationery",   price:420,   quantity:50, brand:"BrightMark", color:"Assorted" },
  ];
  for (const p of products) {
    await addDoc(collection(db,"products"), { ...p, created_at:serverTimestamp() });
  }
  showToast("✅ 15 sample products added!","success");
  loadInventory();
};

// ─────────────────────────────────────────────────────────────
// MODAL CLOSE ON OVERLAY CLICK
// ─────────────────────────────────────────────────────────────
document.querySelectorAll(".modal-overlay").forEach(o => {
  o.addEventListener("click", e => {
    if (e.target === o) o.classList.remove("open");
  });
});

// ─────────────────────────────────────────────────────────────
// INIT
// ─────────────────────────────────────────────────────────────
window.addEventListener("DOMContentLoaded", bootUI);
