/* cashier.js - local demo point of sale */
const CASHIER_STORAGE_KEY = "tamweenCashierDemoV1";
const CASHIER_PRODUCTS = [
  { id: "sugar", name: "سكر", code: "1001", category: "provisions", icon: "🧂", price: 35, stock: 25, color: "sugar" },
  { id: "oil", name: "زيت", code: "1002", category: "provisions", icon: "🛢️", price: 75, stock: 18, color: "oil" },
  { id: "rice", name: "أرز", code: "1003", category: "provisions", icon: "🍚", price: 45, stock: 30, color: "rice" },
  { id: "pasta", name: "مكرونة", code: "1004", category: "provisions", icon: "🍝", price: 15, stock: 40, color: "pasta" },
  { id: "tea", name: "شاي", code: "1005", category: "provisions", icon: "🍵", price: 50, stock: 20, color: "tea" },
  { id: "soap", name: "صابون", code: "1006", category: "cleaning", icon: "🧼", price: 12, stock: 50, color: "soap" },
  { id: "detergent", name: "مسحوق غسيل", code: "1007", category: "cleaning", icon: "🫧", price: 85, stock: 12, color: "detergent" },
  { id: "milk", name: "لبن", code: "1008", category: "dairy", icon: "🥛", price: 30, stock: 24, color: "milk" },
  { id: "cheese", name: "جبنة", code: "1009", category: "dairy", icon: "🧀", price: 45, stock: 15, color: "cheese" },
  { id: "pepsi", name: "بيبسي", code: "1010", category: "drinks", icon: "🥤", price: 15, stock: 35, color: "pepsi" }
];
const CASHIER_PAYMENT_LABELS = { cash: "نقدي", visa: "فيزا", credit: "آجل" };
let cashierData = null;
let cashierCart = [];
let cashierCategory = "all";
let cashierPayment = "cash";
let cashierReady = false;
let cashierSuccessTimer = null;

document.addEventListener("DOMContentLoaded", function () {
  document.getElementById("cashierSearch").addEventListener("input", renderCashierProducts);
  document.getElementById("cashierSearch").addEventListener("keydown", handleCashierSearchKey);
  document.getElementById("cashierSearchClear").addEventListener("click", function () {
    const search = document.getElementById("cashierSearch");
    search.value = "";
    search.focus();
    renderCashierProducts();
  });
  document.getElementById("cashierCategories").addEventListener("click", handleCashierCategory);
  document.getElementById("cashierProductGrid").addEventListener("click", handleCashierProductClick);
  document.getElementById("cashierCartItems").addEventListener("click", handleCashierCartClick);
  document.getElementById("cashierSuspendedList").addEventListener("click", handleCashierSuspendedClick);
  document.getElementById("cashierDiscount").addEventListener("input", renderCashierTotals);
  document.querySelector(".cashier-payment-options").addEventListener("click", handleCashierPayment);
  document.getElementById("cashierClear").addEventListener("click", clearCashierCart);
  document.getElementById("cashierSuspend").addEventListener("click", suspendCashierCart);
  document.getElementById("cashierComplete").addEventListener("click", completeCashierSale);
  document.getElementById("cashierPrint").addEventListener("click", printCashierInvoice);
  window.addEventListener("afterprint", function () {
    document.body.classList.remove("cashier-print-mode");
  });
});

function cashierOpen() {
  if (!cashierReady) {
    cashierReady = true;
    try {
      cashierData = loadCashierData();
    } catch (error) {
      cashierReady = false;
      console.error("Cashier data could not be loaded.", error);
      showCashierNotice("تعذر تحميل بيانات الكاشير المحفوظة. تحقق من مساحة التخزين المحلية ثم أعد المحاولة.");
      return;
    }
  }
  document.getElementById("cashierNotice").classList.add("hidden");
  renderCashier();
}

function loadCashierData() {
  const saved = localStorage.getItem(CASHIER_STORAGE_KEY);
  if (saved === null) {
    const initialData = {
      products: CASHIER_PRODUCTS.map(function (product) { return Object.assign({}, product); }),
      sales: [],
      suspended: []
    };
    if (!saveCashierData(initialData)) throw new Error("Unable to initialize local cashier storage.");
    return initialData;
  }

  const parsed = JSON.parse(saved);
  if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.sales) || !Array.isArray(parsed.suspended)) {
    throw new Error("Saved cashier data has an invalid format.");
  }
  const validSuspended = parsed.suspended.every(function (invoice) {
    return invoice && typeof invoice.id === "string" && typeof invoice.label === "string" &&
      Array.isArray(invoice.items) && Number.isFinite(invoice.discount) && invoice.discount >= 0 &&
      Number.isFinite(invoice.total) && invoice.total >= 0 && Boolean(CASHIER_PAYMENT_LABELS[invoice.payment]) &&
      invoice.items.every(function (item) {
        return item && typeof item.productId === "string" && Number.isInteger(item.quantity) && item.quantity > 0;
      });
  });
  const validSales = parsed.sales.every(function (sale) {
    return sale && typeof sale.id === "string" && typeof sale.dateTime === "string" &&
      Array.isArray(sale.items) && Number.isFinite(sale.total) && sale.total >= 0;
  });
  if (!validSuspended || !validSales) throw new Error("Saved cashier invoices have an invalid format.");
  const stockById = new Map(parsed.products.map(function (product) { return [product.id, product.stock]; }));
  const products = CASHIER_PRODUCTS.map(function (product) {
    const stock = stockById.get(product.id);
    if (!Number.isInteger(stock) || stock < 0) throw new Error("Saved product stock is invalid: " + product.id);
    return Object.assign({}, product, { stock: stock });
  });
  return { products: products, sales: parsed.sales, suspended: parsed.suspended };
}

function saveCashierData(data) {
  try {
    localStorage.setItem(CASHIER_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error("Cashier data could not be saved.", error);
    showToast("تعذر الحفظ على هذا الجهاز. تحقق من مساحة التخزين.", true);
    return false;
  }
}

function showCashierNotice(message) {
  const notice = document.getElementById("cashierNotice");
  notice.textContent = message;
  notice.classList.remove("hidden");
}

function renderCashier() {
  if (!cashierData) return;
  renderCashierProducts();
  renderCashierCart();
  renderCashierSuspended();
}

function renderCashierProducts() {
  const grid = document.getElementById("cashierProductGrid");
  if (!grid || !cashierData) return;
  const query = document.getElementById("cashierSearch").value.trim().toLocaleLowerCase("ar");
  const products = cashierData.products.filter(function (product) {
    const matchesCategory = cashierCategory === "all" || product.category === cashierCategory;
    const matchesQuery = !query || product.name.toLocaleLowerCase("ar").includes(query) || product.code.toLocaleLowerCase("ar").includes(query);
    return matchesCategory && matchesQuery;
  });
  grid.replaceChildren();
  if (!products.length) {
    const empty = document.createElement("div");
    empty.className = "cashier-empty";
    empty.textContent = "لا توجد منتجات مطابقة للبحث.";
    grid.appendChild(empty);
    return;
  }
  products.forEach(function (product) {
    const card = document.createElement("article");
    card.className = "cashier-product-card";
    const picture = document.createElement("div");
    picture.className = "cashier-product-picture " + product.color;
    picture.setAttribute("aria-hidden", "true");
    picture.textContent = product.icon;
    const details = document.createElement("div");
    details.className = "cashier-product-details";
    const name = document.createElement("h3");
    name.textContent = product.name;
    const code = document.createElement("span");
    code.className = "cashier-product-code";
    code.textContent = "كود " + product.code;
    const price = document.createElement("strong");
    price.className = "cashier-product-price";
    price.textContent = formatCashierMoney(product.price);
    const stock = document.createElement("span");
    stock.className = "cashier-product-stock" + (product.stock === 0 ? " is-out" : "");
    stock.textContent = product.stock > 0 ? "المتاح: " + product.stock : "نفد المخزون";
    const add = document.createElement("button");
    add.className = "cashier-add-button";
    add.type = "button";
    add.dataset.productId = product.id;
    add.disabled = product.stock === 0;
    add.setAttribute("aria-label", "إضافة " + product.name + " إلى الفاتورة");
    add.textContent = "➕";
    details.append(name, code, price, stock);
    card.append(picture, details, add);
    grid.appendChild(card);
  });
}

function renderCashierCart() {
  const container = document.getElementById("cashierCartItems");
  if (!container || !cashierData) return;
  container.replaceChildren();
  if (!cashierCart.length) {
    const empty = document.createElement("div");
    empty.className = "cashier-cart-empty";
    empty.textContent = "🛍️ الفاتورة فارغة، أضف منتجات للبدء.";
    container.appendChild(empty);
  } else {
    cashierCart.forEach(function (line) {
      const product = getCashierProduct(line.productId);
      if (!product) return;
      const row = document.createElement("div");
      row.className = "cashier-cart-row";
      const info = document.createElement("div");
      info.className = "cashier-cart-info";
      const name = document.createElement("strong");
      name.textContent = product.icon + " " + product.name;
      const lineTotal = document.createElement("span");
      lineTotal.textContent = formatCashierMoney(product.price * line.quantity);
      info.append(name, lineTotal);
      const controls = document.createElement("div");
      controls.className = "cashier-quantity-controls";
      controls.appendChild(createCartAction("➖", "تقليل كمية " + product.name, product.id, "decrease"));
      const quantity = document.createElement("span");
      quantity.className = "cashier-quantity";
      quantity.textContent = String(line.quantity);
      controls.append(quantity);
      controls.appendChild(createCartAction("➕", "زيادة كمية " + product.name, product.id, "increase", line.quantity >= product.stock));
      controls.appendChild(createCartAction("🗑️", "حذف " + product.name, product.id, "remove"));
      row.append(info, controls);
      container.appendChild(row);
    });
  }
  const quantityTotal = cashierCart.reduce(function (sum, line) { return sum + line.quantity; }, 0);
  document.getElementById("cashierItemCount").textContent = cashierCart.length + (cashierCart.length === 1 ? " صنف" : " أصناف");
  document.getElementById("cashierQuantityTotal").textContent = String(quantityTotal);
  renderCashierTotals();
}

function createCartAction(label, ariaLabel, productId, action, disabled) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cashier-quantity-button" + (action === "remove" ? " remove" : "");
  button.textContent = label;
  button.dataset.productId = productId;
  button.dataset.cartAction = action;
  button.setAttribute("aria-label", ariaLabel);
  button.disabled = Boolean(disabled);
  return button;
}

function renderCashierTotals() {
  if (!cashierData) return;
  const subtotal = getCashierSubtotal();
  const discountInput = document.getElementById("cashierDiscount");
  const discount = discountInput.value === "" ? 0 : Number(discountInput.value);
  const discountInvalid = !Number.isFinite(discount) || discount < 0 || discount > subtotal;
  document.getElementById("cashierSubtotal").textContent = formatCashierMoney(subtotal);
  document.getElementById("cashierFinalTotal").textContent = formatCashierMoney(discountInvalid ? subtotal : subtotal - discount);
  document.getElementById("cashierDiscountError").classList.toggle("hidden", !discountInvalid);
  document.getElementById("cashierComplete").disabled = cashierCart.length === 0 || discountInvalid;
}

function renderCashierSuspended() {
  if (!cashierData) return;
  const list = document.getElementById("cashierSuspendedList");
  list.replaceChildren();
  document.getElementById("cashierSuspendedCount").textContent = String(cashierData.suspended.length);
  if (!cashierData.suspended.length) {
    const empty = document.createElement("span");
    empty.className = "cashier-suspended-empty";
    empty.textContent = "لا توجد فواتير معلقة";
    list.appendChild(empty);
    return;
  }
  cashierData.suspended.forEach(function (invoice) {
    const row = document.createElement("div");
    row.className = "cashier-suspended-row";
    const summary = document.createElement("span");
    summary.textContent = "فاتورة " + invoice.label + " · " + formatCashierMoney(invoice.total);
    const actions = document.createElement("div");
    actions.className = "cashier-suspended-actions";
    actions.appendChild(createCartAction("استعادة", "استعادة الفاتورة المعلقة", invoice.id, "restore"));
    actions.appendChild(createCartAction("🗑️", "حذف الفاتورة المعلقة", invoice.id, "delete-suspended"));
    row.append(summary, actions);
    list.appendChild(row);
  });
}

function handleCashierCategory(event) {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  cashierCategory = button.dataset.category;
  document.querySelectorAll(".cashier-category").forEach(function (categoryButton) {
    const active = categoryButton === button;
    categoryButton.classList.toggle("active", active);
    categoryButton.setAttribute("aria-pressed", String(active));
  });
  renderCashierProducts();
}

function handleCashierProductClick(event) {
  const button = event.target.closest("[data-product-id]");
  if (!button || button.disabled) return;
  addCashierProduct(button.dataset.productId);
}

function handleCashierSearchKey(event) {
  if (event.key !== "Enter" || !cashierData) return;
  const code = event.currentTarget.value.trim().toLocaleLowerCase("ar");
  const exactMatch = cashierData.products.find(function (product) { return product.code.toLocaleLowerCase("ar") === code; });
  if (exactMatch) {
    event.preventDefault();
    addCashierProduct(exactMatch.id);
    event.currentTarget.select();
  }
}

function addCashierProduct(productId) {
  const product = getCashierProduct(productId);
  if (!product) return;
  const line = cashierCart.find(function (item) { return item.productId === productId; });
  if ((line ? line.quantity : 0) >= product.stock) {
    showToast("الكمية المطلوبة غير متاحة في المخزون.", true);
    return;
  }
  if (line) line.quantity += 1;
  else cashierCart.push({ productId: productId, quantity: 1 });
  renderCashierCart();
}

function handleCashierCartClick(event) {
  const button = event.target.closest("[data-cart-action]");
  if (!button) return;
  const line = cashierCart.find(function (item) { return item.productId === button.dataset.productId; });
  if (!line) return;
  if (button.dataset.cartAction === "remove") {
    cashierCart = cashierCart.filter(function (item) { return item.productId !== line.productId; });
  } else if (button.dataset.cartAction === "increase") {
    const product = getCashierProduct(line.productId);
    if (product && line.quantity < product.stock) line.quantity += 1;
  } else if (button.dataset.cartAction === "decrease") {
    line.quantity -= 1;
    if (line.quantity < 1) cashierCart = cashierCart.filter(function (item) { return item.productId !== line.productId; });
  }
  renderCashierCart();
}

function handleCashierSuspendedClick(event) {
  const button = event.target.closest("[data-cart-action]");
  if (!button || !cashierData) return;
  const invoice = cashierData.suspended.find(function (item) { return item.id === button.dataset.productId; });
  if (!invoice) return;
  if (button.dataset.cartAction === "delete-suspended") {
    const next = Object.assign({}, cashierData, {
      suspended: cashierData.suspended.filter(function (item) { return item.id !== invoice.id; })
    });
    if (saveCashierData(next)) {
      cashierData = next;
      renderCashierSuspended();
    }
    return;
  }
  if (button.dataset.cartAction !== "restore") return;
  if (cashierCart.length) {
    showToast("أفرغ الفاتورة الحالية أو علّقها قبل استعادة فاتورة أخرى.", true);
    return;
  }
  const restored = invoice.items.map(function (item) { return { productId: item.productId, quantity: item.quantity }; });
  const available = restored.every(function (item) {
    const product = getCashierProduct(item.productId);
    return product && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= product.stock;
  });
  if (!available) {
    showToast("بعض المنتجات في هذه الفاتورة لم تعد متاحة بالكمية المطلوبة.", true);
    return;
  }
  const next = Object.assign({}, cashierData, {
    suspended: cashierData.suspended.filter(function (item) { return item.id !== invoice.id; })
  });
  if (saveCashierData(next)) {
    cashierData = next;
    cashierCart = restored;
    document.getElementById("cashierDiscount").value = String(invoice.discount || 0);
    setCashierPayment(invoice.payment || "cash");
    renderCashierCart();
    renderCashierSuspended();
  }
}

function handleCashierPayment(event) {
  const button = event.target.closest("[data-payment]");
  if (!button) return;
  setCashierPayment(button.dataset.payment);
}

function setCashierPayment(payment) {
  if (!CASHIER_PAYMENT_LABELS[payment]) return;
  cashierPayment = payment;
  document.querySelectorAll(".cashier-payment-option").forEach(function (button) {
    const active = button.dataset.payment === payment;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function clearCashierCart() {
  if (!cashierCart.length) return;
  if (!window.confirm("هل تريد مسح جميع المنتجات من الفاتورة؟")) return;
  cashierCart = [];
  document.getElementById("cashierDiscount").value = "0";
  setCashierPayment("cash");
  renderCashierCart();
}

function suspendCashierCart() {
  if (!cashierCart.length || !cashierData) {
    showToast("أضف منتجاً واحداً على الأقل قبل تعليق الفاتورة.", true);
    return;
  }
  const totals = getCashierTotals();
  if (!totals.valid) {
    showToast("تحقق من قيمة الخصم قبل تعليق الفاتورة.", true);
    return;
  }
  const now = new Date();
  const invoice = {
    id: String(now.getTime()) + Math.random().toString(36).slice(2, 7),
    label: new Intl.DateTimeFormat("ar-EG", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" }).format(now),
    items: cashierCart.map(function (line) { return { productId: line.productId, quantity: line.quantity }; }),
    discount: totals.discount,
    total: totals.total,
    payment: cashierPayment
  };
  const next = Object.assign({}, cashierData, { suspended: cashierData.suspended.concat(invoice) });
  if (saveCashierData(next)) {
    cashierData = next;
    cashierCart = [];
    document.getElementById("cashierDiscount").value = "0";
    setCashierPayment("cash");
    renderCashier();
    showToast("تم تعليق الفاتورة ويمكن استعادتها لاحقاً.");
  }
}

function completeCashierSale() {
  if (!cashierCart.length || !cashierData) return;
  const totals = getCashierTotals();
  if (!totals.valid) {
    showToast("قيمة الخصم غير صحيحة.", true);
    return;
  }
  const items = cashierCart.map(function (line) {
    const product = getCashierProduct(line.productId);
    return {
      productId: product.id,
      name: product.name,
      code: product.code,
      price: product.price,
      quantity: line.quantity,
      total: product.price * line.quantity
    };
  });
  const unavailable = items.find(function (item) {
    const product = getCashierProduct(item.productId);
    return !product || item.quantity > product.stock;
  });
  if (unavailable) {
    showToast("الكمية المطلوبة من " + unavailable.name + " لم تعد متاحة.", true);
    return;
  }
  const now = new Date();
  const sale = {
    id: String(now.getTime()),
    dateTime: now.toISOString(),
    date: new Intl.DateTimeFormat("ar-EG", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Africa/Cairo" }).format(now),
    time: new Intl.DateTimeFormat("ar-EG", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Africa/Cairo" }).format(now),
    items: items,
    quantity: items.reduce(function (sum, item) { return sum + item.quantity; }, 0),
    subtotal: totals.subtotal,
    discount: totals.discount,
    total: totals.total,
    payment: cashierPayment,
    paymentLabel: CASHIER_PAYMENT_LABELS[cashierPayment]
  };
  const next = {
    products: cashierData.products.map(function (product) {
      const sold = items.find(function (item) { return item.productId === product.id; });
      return Object.assign({}, product, { stock: product.stock - (sold ? sold.quantity : 0) });
    }),
    sales: cashierData.sales.concat(sale),
    suspended: cashierData.suspended
  };
  if (!saveCashierData(next)) return;
  cashierData = next;
  cashierCart = [];
  document.getElementById("cashierDiscount").value = "0";
  setCashierPayment("cash");
  renderCashier();
  showCashierSuccess();
}

function showCashierSuccess() {
  const success = document.getElementById("cashierSuccess");
  success.classList.add("is-visible");
  if (cashierSuccessTimer) window.clearTimeout(cashierSuccessTimer);
  cashierSuccessTimer = window.setTimeout(function () {
    success.classList.remove("is-visible");
  }, 1900);
}

function printCashierInvoice() {
  if (!cashierCart.length) {
    showToast("الفاتورة فارغة ولا يوجد ما يمكن طباعته.", true);
    return;
  }
  const totals = getCashierTotals();
  if (!totals.valid) {
    showToast("تحقق من قيمة الخصم قبل الطباعة.", true);
    return;
  }
  const now = new Date();
  const receipt = document.getElementById("cashierPrintReceipt");
  receipt.replaceChildren();
  appendReceiptText(receipt, "h1", "محل التموين");
  appendReceiptText(receipt, "p", "فاتورة بيع");
  appendReceiptText(receipt, "p", "التاريخ: " + new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(now));
  appendReceiptText(receipt, "p", "الوقت: " + new Intl.DateTimeFormat("ar-EG", { timeStyle: "short", timeZone: "Africa/Cairo" }).format(now));
  const table = document.createElement("table");
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  ["الصنف", "الكمية", "السعر", "الإجمالي"].forEach(function (label) { appendReceiptText(headerRow, "th", label); });
  head.appendChild(headerRow);
  const body = document.createElement("tbody");
  cashierCart.forEach(function (line) {
    const product = getCashierProduct(line.productId);
    if (!product) return;
    const row = document.createElement("tr");
    [
      product.name,
      String(line.quantity),
      formatCashierMoney(product.price),
      formatCashierMoney(product.price * line.quantity)
    ].forEach(function (value) { appendReceiptText(row, "td", value); });
    body.appendChild(row);
  });
  table.append(head, body);
  receipt.appendChild(table);
  appendReceiptText(receipt, "p", "طريقة الدفع: " + CASHIER_PAYMENT_LABELS[cashierPayment]);
  appendReceiptText(receipt, "p", "المجموع الفرعي: " + formatCashierMoney(totals.subtotal));
  appendReceiptText(receipt, "p", "الخصم: " + formatCashierMoney(totals.discount));
  appendReceiptText(receipt, "h2", "الإجمالي: " + formatCashierMoney(totals.total));
  document.body.classList.add("cashier-print-mode");
  window.setTimeout(function () {
    window.print();
  }, 80);
}

function appendReceiptText(parent, tagName, text) {
  const element = document.createElement(tagName);
  element.textContent = text;
  parent.appendChild(element);
}

function getCashierTotals() {
  const subtotal = getCashierSubtotal();
  const value = document.getElementById("cashierDiscount").value;
  const discount = value === "" ? 0 : Number(value);
  const valid = Number.isFinite(discount) && discount >= 0 && discount <= subtotal;
  return { subtotal: subtotal, discount: discount, total: valid ? subtotal - discount : subtotal, valid: valid };
}

function getCashierSubtotal() {
  return cashierCart.reduce(function (sum, line) {
    const product = getCashierProduct(line.productId);
    return sum + (product ? product.price * line.quantity : 0);
  }, 0);
}

function getCashierProduct(productId) {
  return cashierData && cashierData.products.find(function (product) { return product.id === productId; });
}

function formatCashierMoney(amount) {
  return new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(amount) + " ج.م";
}
