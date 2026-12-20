/* cashier.js - offline-first local cashier */
const CASHIER_STORAGE_KEY = "tamweenCashierLocalV1";
const CASHIER_CATEGORIES = ["تموين", "منظفات", "ألبان", "مشروبات", "أخرى"];
const CASHIER_PAYMENT_LABELS = { cash: "نقدي", vodafone: "فودافون كاش", instapay: "إنستاباي", credit: "آجل" };
const CASHIER_ADMIN_PIN = "1234";
const CASHIER_USER_PIN = "1111";
let cashierData = null;
let cashierCart = [];
let cashierCategory = "all";
let cashierPayment = "cash";
let cashierDiscountMode = "amount";
let cashierRole = null;
let cashierPendingAction = null;
let cashierReady = false;
let cashierExactPayment = true;
let cashierPaidEntered = false;
let cashierSuccessTimer = null;
let cashierProductImage = "";

document.addEventListener("DOMContentLoaded", function () {
  document.getElementById("cashierPinForm").addEventListener("submit", handleCashierLogin);
  document.getElementById("cashierLockButton").addEventListener("click", lockCashier);
  document.getElementById("cashierExitButton").addEventListener("click", logout);
  document.getElementById("cashierTabs").addEventListener("click", handleCashierTab);
  document.getElementById("cashierDiscountMode").addEventListener("change", renderCashierTotals);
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
  document.getElementById("cashierDiscount").addEventListener("input", renderCashierTotals);
  document.getElementById("cashierPaid").addEventListener("input", function (event) {
    cashierExactPayment = false;
    cashierPaidEntered = event.currentTarget.value.trim() !== "";
    renderCashierTotals();
  });
  document.getElementById("cashierQuickAmounts").addEventListener("click", handleCashierQuickAmount);
  document.querySelector(".cashier-payment-options").addEventListener("click", handleCashierPayment);
  document.getElementById("cashierClear").addEventListener("click", clearCashierCart);
  document.getElementById("cashierSuspend").addEventListener("click", suspendCashierCart);
  document.getElementById("cashierSuspendedToggle").addEventListener("click", toggleSuspendedOrders);
  document.getElementById("cashierSuspendedList").addEventListener("click", handleSuspendedOrderClick);
  document.getElementById("cashierComplete").addEventListener("click", completeCashierSale);
  document.getElementById("cashierPrint").addEventListener("click", printCashierInvoice);
  document.getElementById("cashierAddProduct").addEventListener("click", openProductForm);
  document.getElementById("shopProductForm").addEventListener("submit", saveCashierProduct);
  document.getElementById("shopProductCancel").addEventListener("click", closeProductForm);
  document.getElementById("shopTakePhoto").addEventListener("click", function () {
    document.getElementById("shopCameraInput").click();
  });
  document.getElementById("shopChoosePhoto").addEventListener("click", function () {
    document.getElementById("shopGalleryInput").click();
  });
  document.getElementById("shopCameraInput").addEventListener("change", handleProductImage);
  document.getElementById("shopGalleryInput").addEventListener("change", handleProductImage);
  document.getElementById("shopProductForm").addEventListener("reset", function () {
    cashierProductImage = "";
  });
  document.getElementById("cashierDailySearch").addEventListener("input", renderCashierLedger);
  document.getElementById("cashierDailyTableBody").addEventListener("click", handleCashierLedgerClick);
  document.getElementById("cashierPrintZReport").addEventListener("click", printCashierZReport);
  document.getElementById("cashierExpenseForm").addEventListener("submit", saveCashierExpense);
  document.getElementById("cashierActionForm").addEventListener("submit", confirmCashierAction);
  document.getElementById("cashierActionCancel").addEventListener("click", closeCashierAction);
});

function cashierOpen() {
  cashierRole = null;
  document.getElementById("appShell").classList.remove("cashier-role-cashier");
  document.getElementById("cashierBack").classList.remove("hidden");
  document.getElementById("cashierExitButton").classList.add("hidden");
  document.getElementById("cashierLockButton").classList.add("hidden");
  document.querySelectorAll(".cashier-admin-only").forEach(function (element) { element.classList.add("hidden"); });
  if (!cashierReady) {
    try {
      cashierData = loadCashierData();
      cashierReady = true;
    } catch (error) {
      console.error("Local cashier data could not be loaded.", error);
      showCashierNotice("تعذر قراءة بيانات المنتجات المحفوظة محلياً. لن يتم استبدال البيانات.");
      return;
    }
  }
  document.getElementById("cashierNotice").classList.add("hidden");
  document.getElementById("cashierPinView").classList.remove("hidden");
  document.getElementById("cashierWorkspace").classList.add("hidden");
  document.getElementById("cashierLockButton").classList.add("hidden");
  document.getElementById("cashierRoleLabel").classList.add("hidden");
  document.getElementById("cashierPin").value = "";
  document.getElementById("cashierPinError").classList.add("hidden");
}

function loadCashierData() {
  const saved = localStorage.getItem(CASHIER_STORAGE_KEY);
  if (saved === null) {
    const initialData = { products: [], sales: [], expenses: [], movements: [], suspendedOrders: [], nextInvoiceNumber: 1 };
    if (!saveCashierData(initialData)) throw new Error("Unable to initialize local cashier storage.");
    return initialData;
  }
  const parsed = JSON.parse(saved);
  if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.sales)) {
    throw new Error("Saved local cashier data has an invalid format.");
  }
  const expenses = parsed.expenses === undefined ? [] : parsed.expenses;
  const movements = parsed.movements === undefined ? [] : parsed.movements;
  const suspendedOrders = parsed.suspendedOrders === undefined ? [] : parsed.suspendedOrders;
  if (!Array.isArray(expenses) || !Array.isArray(movements) || !Array.isArray(suspendedOrders)) {
    throw new Error("Saved local cashier history has an invalid format.");
  }
  const validProducts = parsed.products.every(function (product) {
    return product && typeof product.id === "string" && typeof product.name === "string" &&
      Number.isFinite(product.price) && product.price > 0 &&
      Number.isInteger(product.stock) && product.stock >= 0 &&
      CASHIER_CATEGORIES.indexOf(product.category) !== -1 &&
      (typeof product.image === "string" || product.image === "") &&
      (product.barcode === undefined || typeof product.barcode === "string");
  });
  const validSales = parsed.sales.every(function (sale) {
    return sale && typeof sale.id === "string" && typeof sale.dateTime === "string" &&
      Number.isFinite(new Date(sale.dateTime).getTime()) &&
      (sale.invoiceNumber === undefined || (typeof sale.invoiceNumber === "string" && sale.invoiceNumber.length > 0)) &&
      (sale.type === undefined || ["sale", "refund"].indexOf(sale.type) !== -1) &&
      (sale.status === undefined || ["sold", "returned", "cancelled"].indexOf(sale.status) !== -1) &&
      (sale.cashier === undefined || typeof sale.cashier === "string") &&
      Array.isArray(sale.items) && Number.isFinite(sale.total) &&
      sale.items.every(function (item) {
        return item && typeof item.productId === "string" && typeof item.name === "string" &&
          Number.isFinite(item.price) && Number.isInteger(item.quantity) &&
          item.quantity !== 0 && Number.isFinite(item.total);
      });
  });
  const validExpenses = expenses.every(function (expense) {
    return expense && typeof expense.id === "string" && typeof expense.name === "string" &&
      Number.isFinite(expense.amount) && expense.amount > 0 && typeof expense.dateTime === "string" &&
      Number.isFinite(new Date(expense.dateTime).getTime()) && typeof expense.cashier === "string";
  });
  const validMovements = movements.every(function (movement) {
    return movement && typeof movement.id === "string" && ["refund", "cancel"].indexOf(movement.action) !== -1 &&
      typeof movement.saleId === "string" && typeof movement.invoiceNumber === "string" &&
      typeof movement.dateTime === "string" && Number.isFinite(new Date(movement.dateTime).getTime()) &&
      typeof movement.actor === "string" && typeof movement.reason === "string";
  });
  const validSuspendedOrders = suspendedOrders.every(function (order) {
    return order && typeof order.id === "string" && typeof order.createdAt === "string" &&
      Number.isFinite(new Date(order.createdAt).getTime()) && Array.isArray(order.items) &&
      order.items.every(function (line) {
        return line && typeof line.productId === "string" && Number.isInteger(line.quantity) &&
          line.quantity > 0 && Number.isFinite(line.unitPrice) && line.unitPrice > 0;
      }) && ["amount", "percent"].indexOf(order.discountMode) !== -1 &&
      Number.isFinite(Number(order.discountValue)) && CASHIER_PAYMENT_LABELS[order.payment] &&
      typeof order.paid === "string";
  });
  if (!validProducts || !validSales || !validExpenses || !validMovements || !validSuspendedOrders) {
    throw new Error("Saved local cashier records have an invalid format.");
  }
  if (parsed.nextInvoiceNumber !== undefined &&
      (!Number.isInteger(parsed.nextInvoiceNumber) || parsed.nextInvoiceNumber < 1)) {
    throw new Error("Saved local invoice counter has an invalid format.");
  }
  const usedInvoiceNumbers = new Set();
  let nextInvoiceNumber = Number.isInteger(parsed.nextInvoiceNumber) && parsed.nextInvoiceNumber > 0 ? parsed.nextInvoiceNumber : 1;
  const sales = parsed.sales.map(function (sale) {
    let invoiceNumber = sale.invoiceNumber || "";
    if (invoiceNumber && usedInvoiceNumbers.has(invoiceNumber)) {
      throw new Error("Saved local invoices contain duplicate invoice numbers.");
    }
    if (!invoiceNumber) {
      while (usedInvoiceNumbers.has(String(nextInvoiceNumber).padStart(6, "0"))) nextInvoiceNumber++;
      invoiceNumber = String(nextInvoiceNumber).padStart(6, "0");
      nextInvoiceNumber++;
    }
    usedInvoiceNumbers.add(invoiceNumber);
    const numericInvoiceNumber = Number(invoiceNumber);
    if (Number.isSafeInteger(numericInvoiceNumber)) nextInvoiceNumber = Math.max(nextInvoiceNumber, numericInvoiceNumber + 1);
    return Object.assign({}, sale, {
      invoiceNumber: invoiceNumber,
      type: sale.type === undefined ? "sale" : sale.type,
      status: sale.status === undefined ? "sold" : sale.status,
      cashier: sale.cashier === undefined ? "الكاشير" : sale.cashier
    });
  });
  const normalized = Object.assign({}, parsed, {
    products: parsed.products.map(function (product) {
      return Object.assign({}, product, { barcode: product.barcode || "" });
    }),
    sales: sales,
    expenses: expenses,
    movements: movements,
    suspendedOrders: suspendedOrders,
    nextInvoiceNumber: nextInvoiceNumber
  });
  if (JSON.stringify(parsed) !== JSON.stringify(normalized)) saveCashierData(normalized);
  return normalized;
}

function saveCashierData(data) {
  try {
    localStorage.setItem(CASHIER_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error("Local cashier data could not be saved.", error);
    showToast("تعذر الحفظ على هذا الجهاز. قد تكون مساحة التخزين ممتلئة.", true);
    return false;
  }
}

function showCashierNotice(message) {
  const notice = document.getElementById("cashierNotice");
  notice.textContent = message;
  notice.classList.remove("hidden");
}

function handleCashierLogin(event) {
  event.preventDefault();
  const pin = document.getElementById("cashierPin").value;
  const error = document.getElementById("cashierPinError");
  if (pin !== CASHIER_ADMIN_PIN && pin !== CASHIER_USER_PIN) {
    error.textContent = "رمز PIN غير صحيح.";
    error.classList.remove("hidden");
    return;
  }
  cashierRole = pin === CASHIER_ADMIN_PIN ? "admin" : "cashier";
  error.classList.add("hidden");
  document.getElementById("cashierPinView").classList.add("hidden");
  document.getElementById("cashierWorkspace").classList.remove("hidden");
  document.getElementById("appShell").classList.toggle("cashier-role-cashier", cashierRole === "cashier");
  document.getElementById("cashierLockButton").classList.toggle("hidden", cashierRole !== "admin");
  document.getElementById("cashierExitButton").classList.toggle("hidden", cashierRole !== "cashier");
  document.getElementById("cashierBack").classList.toggle("hidden", cashierRole === "cashier");
  const roleLabel = document.getElementById("cashierRoleLabel");
  roleLabel.textContent = cashierRole === "admin" ? "👑 الأدمن" : "👤 الكاشير";
  roleLabel.classList.remove("hidden");
  document.querySelectorAll(".cashier-admin-only").forEach(function (element) {
    element.classList.toggle("hidden", cashierRole !== "admin");
  });
  activateCashierTab("sale");
  renderCashier();
}

function cashierClose() {
  cashierRole = null;
  document.getElementById("appShell").classList.remove("cashier-role-cashier");
  document.getElementById("cashierPinView").classList.remove("hidden");
  document.getElementById("cashierWorkspace").classList.add("hidden");
  document.getElementById("cashierLockButton").classList.add("hidden");
  document.getElementById("cashierExitButton").classList.add("hidden");
  document.getElementById("cashierBack").classList.remove("hidden");
  document.getElementById("cashierRoleLabel").classList.add("hidden");
}

function lockCashier() {
  cashierClose();
  document.getElementById("cashierPin").value = "";
  document.getElementById("cashierPin").focus();
}

function handleCashierTab(event) {
  const button = event.target.closest("[data-cashier-tab]");
  if (!button) return;
  if (button.dataset.cashierTab !== "sale" && cashierRole !== "admin") {
    showToast("هذا القسم متاح للأدمن فقط.", true);
    return;
  }
  activateCashierTab(button.dataset.cashierTab);
}

function activateCashierTab(tab) {
  const panels = {
    sale: "cashierSaleTab",
    ledger: "cashierLedgerTab",
    expenses: "cashierExpensesTab"
  };
  if (tab !== "sale" && cashierRole !== "admin") tab = "sale";
  document.querySelectorAll(".cashier-tab").forEach(function (button) {
    const active = button.dataset.cashierTab === tab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  Object.keys(panels).forEach(function (key) {
    document.getElementById(panels[key]).classList.toggle("hidden", key !== tab);
  });
  if (tab === "ledger") renderCashierLedger();
  if (tab === "expenses") renderCashierExpenses();
}

function renderCashier() {
  if (!cashierData) return;
  renderCashierProducts();
  renderCashierCart();
  renderCashierSuspendedOrders();
  if (cashierRole === "admin") {
    renderCashierLedger();
    renderCashierExpenses();
  }
}

function renderCashierProducts() {
  const grid = document.getElementById("cashierProductGrid");
  if (!grid || !cashierData) return;
  const query = document.getElementById("cashierSearch").value.trim().toLocaleLowerCase("ar");
  const products = cashierData.products.filter(function (product) {
    const matchesCategory = cashierCategory === "all" || product.category === cashierCategory;
    const matchesQuery = !query || product.name.toLocaleLowerCase("ar").includes(query) ||
      String(product.barcode || "").toLocaleLowerCase("ar").includes(query);
    return matchesCategory && matchesQuery;
  });
  const lowStock = cashierData.products.filter(function (product) { return product.stock < 5; });
  const lowStockNotice = document.getElementById("cashierLowStockNotice");
  lowStockNotice.textContent = lowStock.length ? "⚠️ تنبيه نقص مخزون: " + lowStock.map(function (product) {
    return product.name + " (" + product.stock + ")";
  }).join("، ") : "";
  lowStockNotice.classList.toggle("hidden", lowStock.length === 0);
  grid.replaceChildren();
  if (!products.length) {
    const empty = document.createElement("div");
    empty.className = "cashier-empty";
    empty.textContent = cashierData.products.length ? "لا توجد منتجات مطابقة." : "أضف أول منتج لتبدأ البيع.";
    grid.appendChild(empty);
    return;
  }
  products.forEach(function (product) {
    const card = document.createElement("article");
    card.className = "cashier-product-card";
    const picture = document.createElement("div");
    picture.className = "cashier-product-picture";
    if (product.image) {
      const image = document.createElement("img");
      image.src = product.image;
      image.alt = product.name;
      image.loading = "lazy";
      picture.appendChild(image);
    } else {
      const placeholder = document.createElement("span");
      placeholder.className = "cashier-product-placeholder";
      placeholder.setAttribute("aria-hidden", "true");
      placeholder.textContent = "📦";
      picture.appendChild(placeholder);
    }
    const details = document.createElement("div");
    details.className = "cashier-product-details";
    const name = document.createElement("h3");
    name.textContent = product.name;
    const category = document.createElement("span");
    category.className = "cashier-product-code";
    category.textContent = product.category + (product.barcode ? " · " + product.barcode : "");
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
    details.append(name, category, price, stock);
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
      name.textContent = product.name;
      const lineTotal = document.createElement("span");
      lineTotal.textContent = formatCashierMoney(line.unitPrice * line.quantity);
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
  const discountValue = discountInput.value === "" ? 0 : Number(discountInput.value);
  cashierDiscountMode = document.getElementById("cashierDiscountMode").value;
  const invalidDiscount = !Number.isFinite(discountValue) || discountValue < 0 ||
    (cashierDiscountMode === "percent" ? discountValue > 100 : discountValue > subtotal);
  const discount = invalidDiscount ? 0 : cashierDiscountMode === "percent" ? subtotal * discountValue / 100 : discountValue;
  const total = invalidDiscount ? subtotal : Math.max(0, subtotal - discount);
  const paidInput = document.getElementById("cashierPaid");
  if (cashierExactPayment) paidInput.value = String(total);
  const paid = paidInput.value === "" ? 0 : Number(paidInput.value);
  document.getElementById("cashierSubtotal").textContent = formatCashierMoney(subtotal);
  document.getElementById("cashierDiscountError").textContent = cashierDiscountMode === "percent" ?
    "يجب أن تكون النسبة بين 0 و100%." : "يجب ألا يتجاوز الخصم قيمة الفاتورة.";
  document.getElementById("cashierFinalTotal").textContent = formatCashierMoney(total);
  document.getElementById("cashierChange").textContent = formatCashierMoney(Math.max(0, paid - total));
  document.getElementById("cashierDiscountError").classList.toggle("hidden", !invalidDiscount);
  const paymentInvalid = !Number.isFinite(paid) || paid < 0 || (cashierPayment !== "credit" && paid < total);
  document.getElementById("cashierComplete").disabled = cashierCart.length === 0 || invalidDiscount || paymentInvalid;
}

function handleCashierCategory(event) {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  cashierCategory = button.dataset.category;
  document.querySelectorAll(".cashier-category").forEach(function (item) {
    const active = item === button;
    item.classList.toggle("active", active);
    item.setAttribute("aria-pressed", String(active));
  });
  renderCashierProducts();
}

function handleCashierProductClick(event) {
  const button = event.target.closest("[data-product-id]");
  if (button && !button.disabled) addCashierProduct(button.dataset.productId);
}

function handleCashierSearchKey(event) {
  if (event.key !== "Enter" || !cashierData) return;
  const query = event.currentTarget.value.trim().toLocaleLowerCase("ar");
  const exactMatch = cashierData.products.find(function (product) {
    return product.name.toLocaleLowerCase("ar") === query ||
      String(product.barcode || "").toLocaleLowerCase("ar") === query;
  });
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
  else cashierCart.push({ productId: productId, quantity: 1, unitPrice: product.price });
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

function handleCashierPayment(event) {
  const button = event.target.closest("[data-payment]");
  if (!button) return;
  setCashierPayment(button.dataset.payment);
  renderCashierTotals();
}

function setCashierPayment(payment) {
  if (!CASHIER_PAYMENT_LABELS[payment]) return;
  cashierPayment = payment;
  document.querySelectorAll(".cashier-payment-option").forEach(function (item) {
    const active = item.dataset.payment === payment;
    item.classList.toggle("active", active);
    item.setAttribute("aria-pressed", String(active));
  });
}

function handleCashierQuickAmount(event) {
  const button = event.target.closest("[data-amount]");
  if (!button) return;
  const input = document.getElementById("cashierPaid");
  cashierPaidEntered = true;
  if (button.dataset.amount === "exact") {
    cashierExactPayment = true;
    input.value = String(getCashierTotals().total);
  } else {
    cashierExactPayment = false;
    input.value = button.dataset.amount;
  }
  renderCashierTotals();
}

function clearCashierCart() {
  if (!cashierCart.length || !window.confirm("هل تريد مسح جميع المنتجات من الفاتورة؟")) return;
  cashierCart = [];
  cashierExactPayment = true;
  cashierPaidEntered = false;
  document.getElementById("cashierDiscount").value = "0";
  document.getElementById("cashierDiscountMode").value = "amount";
  cashierDiscountMode = "amount";
  renderCashierCart();
}

function suspendCashierCart() {
  if (!cashierCart.length) {
    showToast("الفاتورة فارغة ولا يمكن تعليقها.", true);
    return;
  }
  const totals = getCashierTotals();
  if (!totals.valid) {
    showToast("صحح الخصم قبل تعليق الفاتورة.", true);
    return;
  }
  const now = new Date();
  const order = {
    id: createCashierId(),
    createdAt: now.toISOString(),
    items: cashierCart.map(function (line) { return Object.assign({}, line); }),
    discountMode: cashierDiscountMode,
    discountValue: Number(document.getElementById("cashierDiscount").value || 0),
    payment: cashierPayment,
    paid: document.getElementById("cashierPaid").value,
    paidEntered: cashierPaidEntered,
    exactPayment: cashierExactPayment
  };
  const next = Object.assign({}, cashierData, { suspendedOrders: cashierData.suspendedOrders.concat(order) });
  if (!saveCashierData(next)) return;
  cashierData = next;
  resetCashierCart();
  renderCashier();
  showToast("تم تعليق الفاتورة ويمكن استدعاؤها لاحقاً.");
}

function resetCashierCart() {
  cashierCart = [];
  cashierExactPayment = true;
  cashierPaidEntered = false;
  cashierDiscountMode = "amount";
  document.getElementById("cashierDiscount").value = "0";
  document.getElementById("cashierDiscountMode").value = "amount";
  document.getElementById("cashierPaid").value = "0";
  setCashierPayment("cash");
}

function toggleSuspendedOrders() {
  const panel = document.getElementById("cashierSuspendedPanel");
  const button = document.getElementById("cashierSuspendedToggle");
  const isExpanded = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", String(!isExpanded));
  button.textContent = isExpanded ? "عرض" : "إخفاء";
  panel.classList.toggle("hidden", isExpanded);
}

function renderCashierSuspendedOrders() {
  const list = document.getElementById("cashierSuspendedList");
  if (!list || !cashierData) return;
  list.replaceChildren();
  if (!cashierData.suspendedOrders.length) {
    const empty = document.createElement("span");
    empty.className = "cashier-suspended-empty";
    empty.textContent = "لا توجد فواتير معلقة.";
    list.appendChild(empty);
    return;
  }
  cashierData.suspendedOrders.slice().reverse().forEach(function (order) {
    const row = document.createElement("div");
    row.className = "cashier-suspended-row";
    const details = document.createElement("span");
    details.textContent = formatCashierTime(order.createdAt) + " · " +
      order.items.reduce(function (sum, line) { return sum + line.quantity; }, 0) + " قطعة · " +
      formatCashierMoney(order.items.reduce(function (sum, line) { return sum + line.unitPrice * line.quantity; }, 0));
    const actions = document.createElement("div");
    actions.className = "cashier-suspended-actions";
    const resume = document.createElement("button");
    resume.type = "button";
    resume.className = "cashier-quantity-button";
    resume.dataset.suspendedId = order.id;
    resume.textContent = "استدعاء";
    actions.appendChild(resume);
    row.append(details, actions);
    list.appendChild(row);
  });
}

function handleSuspendedOrderClick(event) {
  const button = event.target.closest("[data-suspended-id]");
  if (!button) return;
  resumeSuspendedOrder(button.dataset.suspendedId);
}

function resumeSuspendedOrder(orderId) {
  const order = cashierData.suspendedOrders.find(function (item) { return item.id === orderId; });
  if (!order) return;
  if (cashierCart.length && !window.confirm("سيتم استبدال محتويات الفاتورة الحالية بالفاتورة المعلقة. متابعة؟")) return;
  const unavailable = order.items.find(function (line) {
    const product = getCashierProduct(line.productId);
    return !product || line.quantity > product.stock;
  });
  if (unavailable) {
    const product = getCashierProduct(unavailable.productId);
    showToast("لا تتوفر كمية كافية لاستدعاء " + (product ? product.name : "هذا الصنف") + ".", true);
    return;
  }
  const next = Object.assign({}, cashierData, {
    suspendedOrders: cashierData.suspendedOrders.filter(function (item) { return item.id !== orderId; })
  });
  if (!saveCashierData(next)) return;
  cashierData = next;
  cashierCart = order.items.map(function (line) { return Object.assign({}, line); });
  cashierDiscountMode = order.discountMode === "percent" ? "percent" : "amount";
  document.getElementById("cashierDiscountMode").value = cashierDiscountMode;
  document.getElementById("cashierDiscount").value = String(order.discountValue);
  cashierPaidEntered = Boolean(order.paidEntered);
  cashierExactPayment = Boolean(order.exactPayment);
  document.getElementById("cashierPaid").value = order.paid;
  setCashierPayment(order.payment);
  renderCashier();
  showToast("تم استدعاء الفاتورة المعلقة.");
}

function openProductForm() {
  if (!(typeof session !== "undefined" && session.role === "owner") && !requireCashierAdmin()) return;
  document.getElementById("shopProductForm").reset();
  cashierProductImage = "";
  document.getElementById("shopProductImagePreview").classList.add("hidden");
  document.getElementById("shopProductFormError").classList.add("hidden");
  document.getElementById("shopProductModal").classList.remove("hidden");
}

function closeProductForm() {
  document.getElementById("shopProductModal").classList.add("hidden");
}

async function handleProductImage(event) {
  const input = event.currentTarget;
  const file = input.files && input.files[0];
  if (!file) return;
  if (!file.type || file.type.indexOf("image/") !== 0) {
    showProductFormError("اختر ملف صورة صالحاً.");
    input.value = "";
    return;
  }
  try {
    cashierProductImage = await compressProductImage(file);
    const preview = document.getElementById("shopProductImagePreview");
    preview.src = cashierProductImage;
    preview.classList.remove("hidden");
    document.getElementById("shopProductFormError").classList.add("hidden");
  } catch (error) {
    console.error("Product image could not be processed.", error);
    showProductFormError("تعذر تجهيز الصورة. جرّب صورة أصغر أو بصيغة أخرى.");
  }
  input.value = "";
}

function compressProductImage(file) {
  return new Promise(function (resolve, reject) {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = function () {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, 480 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Canvas is unavailable."));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (let pass = 0; pass < 3; pass++) {
        for (const quality of [0.72, 0.56, 0.4]) {
          const result = canvas.toDataURL("image/jpeg", quality);
          if (result.length <= 90000) {
            resolve(result);
            return;
          }
        }
        canvas.width = Math.max(1, Math.round(canvas.width * 0.72));
        canvas.height = Math.max(1, Math.round(canvas.height * 0.72));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
      }
      reject(new Error("Compressed image exceeds the local storage limit."));
    };
    image.onerror = function () {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Image could not be decoded."));
    };
    image.src = objectUrl;
  });
}

function saveCashierProduct(event) {
  event.preventDefault();
  if (!cashierData) return;
  if (!(typeof session !== "undefined" && session.role === "owner") && !requireCashierAdmin()) return;
  const name = document.getElementById("shopProductName").value.trim();
  const price = Number(document.getElementById("shopProductPrice").value);
  let barcode = document.getElementById("shopProductBarcode").value.trim();
  const stock = Number(document.getElementById("shopProductQuantity").value);
  const category = document.getElementById("shopProductCategory").value;
  if (!name || !Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0 ||
      CASHIER_CATEGORIES.indexOf(category) === -1) {
    showProductFormError("أدخل اسم المنتج وسعراً وكمية صحيحة.");
    return;
  }
  if (barcode && cashierData.products.some(function (item) { return item.barcode === barcode; })) {
    showProductFormError("هذا الكود مستخدم لمنتج آخر.");
    return;
  }
  if (!barcode) barcode = generateCashierBarcode();
  const product = {
    id: createCashierId(),
    name: name,
    price: price,
    barcode: barcode,
    stock: stock,
    category: category,
    image: cashierProductImage
  };
  const next = Object.assign({}, cashierData, { products: cashierData.products.concat(product) });
  if (!saveCashierData(next)) return;
  cashierData = next;
  closeProductForm();
  renderCashier();
  showToast("تم حفظ المنتج على هذا الجهاز.");
}

function generateCashierBarcode() {
  let barcode;
  do {
    barcode = "20" + Date.now().toString().slice(-10) + Math.floor(Math.random() * 10);
  } while (cashierData.products.some(function (product) { return product.barcode === barcode; }));
  return barcode;
}

function showProductFormError(message) {
  const error = document.getElementById("shopProductFormError");
  error.textContent = message;
  error.classList.remove("hidden");
}

function completeCashierSale() {
  if (!cashierData || !cashierCart.length) return;
  const totals = getCashierTotals();
  const paid = Number(document.getElementById("cashierPaid").value || 0);
  if (!totals.valid || (cashierPayment !== "credit" && paid < totals.total)) {
    showToast("تحقق من الخصم والمبلغ المدفوع.", true);
    return;
  }
  const items = cashierCart.map(function (line) {
    const product = getCashierProduct(line.productId);
    return {
      productId: product.id,
      name: product.name,
      price: line.unitPrice,
      quantity: line.quantity,
      total: line.unitPrice * line.quantity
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
    id: createCashierId(),
    invoiceNumber: allocateCashierInvoiceNumber(cashierData),
    dateTime: now.toISOString(),
    date: new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(now),
    time: new Intl.DateTimeFormat("ar-EG", { timeStyle: "short", timeZone: "Africa/Cairo" }).format(now),
    items: items,
    subtotal: totals.subtotal,
    discount: totals.discount,
    discountMode: cashierDiscountMode,
    discountValue: Number(document.getElementById("cashierDiscount").value || 0),
    total: totals.total,
    paid: paid,
    change: Math.max(0, paid - totals.total),
    payment: CASHIER_PAYMENT_LABELS[cashierPayment],
    type: "sale",
    status: "sold",
    cashier: getCashierActor()
  };
  const updatedProducts = cashierData.products.map(function (product) {
    const sold = items.find(function (item) { return item.productId === product.id; });
    return sold ? Object.assign({}, product, { stock: product.stock - sold.quantity }) : product;
  });
  const next = Object.assign({}, cashierData, {
    products: updatedProducts,
    sales: cashierData.sales.concat(sale),
    nextInvoiceNumber: cashierData.nextInvoiceNumber + 1
  });
  if (!saveCashierData(next)) return;
  cashierData = next;
  cashierCart = [];
  cashierExactPayment = true;
  cashierPaidEntered = false;
  setCashierPayment("cash");
  document.getElementById("cashierDiscount").value = "0";
  document.getElementById("cashierDiscountMode").value = "amount";
  cashierDiscountMode = "amount";
  renderCashier();
  renderCashierProducts();
  showCashierSuccess();
}

function requireCashierAdmin() {
  if (cashierRole === "admin") return true;
  showToast("هذه العملية متاحة للأدمن فقط.", true);
  return false;
}

function getCashierActor() {
  if (cashierRole === "admin") return "الأدمن";
  if (typeof session !== "undefined" && session && session.name) return session.name;
  return "الكاشير";
}

function allocateCashierInvoiceNumber(data) {
  let number = Number.isInteger(data.nextInvoiceNumber) && data.nextInvoiceNumber > 0 ? data.nextInvoiceNumber : 1;
  const used = new Set(data.sales.map(function (sale) { return sale.invoiceNumber; }));
  while (used.has(String(number).padStart(6, "0"))) number++;
  return String(number).padStart(6, "0");
}

function getCashierDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const part = function (type) { return parts.find(function (item) { return item.type === type; }).value; };
  return part("year") + "-" + part("month") + "-" + part("day");
}

function formatCashierTime(value) {
  return new Intl.DateTimeFormat("ar-EG", { timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(value));
}

function formatCashierDateTime(value) {
  return new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "short", timeStyle: "short", timeZone: "Africa/Cairo"
  }).format(new Date(value));
}

function getCashierDailySummary() {
  const today = getCashierDateKey(new Date());
  const records = cashierData.sales.filter(function (sale) { return getCashierDateKey(sale.dateTime) === today; });
  const expenses = cashierData.expenses.filter(function (expense) { return getCashierDateKey(expense.dateTime) === today; });
  const salesTotal = records.reduce(function (sum, sale) {
    return sale.type !== "refund" && sale.status !== "cancelled" ? sum + sale.total : sum;
  }, 0);
  const returnsTotal = records.reduce(function (sum, sale) {
    return sale.type === "refund" ? sum + Math.abs(sale.total) : sum;
  }, 0);
  const expensesTotal = expenses.reduce(function (sum, expense) { return sum + expense.amount; }, 0);
  return {
    dateKey: today,
    records: records,
    expenses: expenses,
    salesTotal: salesTotal,
    returnsTotal: returnsTotal,
    expensesTotal: expensesTotal,
    netTotal: salesTotal - returnsTotal - expensesTotal
  };
}

function renderCashierLedger() {
  if (!cashierData || cashierRole !== "admin") return;
  const summary = getCashierDailySummary();
  document.getElementById("cashierDailySalesTotal").textContent = formatCashierMoney(summary.salesTotal);
  document.getElementById("cashierDailyInvoiceCount").textContent = String(summary.records.length);
  document.getElementById("cashierDailyReturnsTotal").textContent = formatCashierMoney(summary.returnsTotal);
  document.getElementById("cashierDailyNetTotal").textContent = formatCashierMoney(summary.netTotal);
  const query = document.getElementById("cashierDailySearch").value.trim().toLocaleLowerCase("ar");
  const rows = document.getElementById("cashierDailyTableBody");
  rows.replaceChildren();
  const matchedRecords = summary.records.filter(function (sale) {
    return !query || sale.invoiceNumber.toLocaleLowerCase("ar").includes(query) ||
      String(sale.relatedInvoiceNumber || "").toLocaleLowerCase("ar").includes(query);
  }).slice().reverse();
  if (!matchedRecords.length) {
    appendCashierEmptyRow(rows, 8, query ? "لا توجد فاتورة بهذا الرقم." : "لا توجد فواتير مسجلة اليوم.");
  }
  matchedRecords.forEach(function (sale) {
    const row = document.createElement("tr");
    const itemNames = sale.items.map(function (item) {
      return item.name + (Math.abs(item.quantity) > 1 ? " × " + Math.abs(item.quantity) : "");
    }).join("، ");
    const values = [
      sale.invoiceNumber,
      formatCashierTime(sale.dateTime),
      itemNames,
      formatCashierMoney(sale.total),
      sale.payment || "—",
      cashierSaleStatus(sale),
      sale.cashier || "الكاشير"
    ];
    values.forEach(function (value) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    });
    const actionsCell = document.createElement("td");
    const actions = document.createElement("div");
    actions.className = "cashier-row-actions";
    actions.appendChild(createLedgerAction("🖨️", "إعادة طباعة الفاتورة", "print", sale.id));
    if (sale.type !== "refund" && sale.status === "sold") {
      actions.appendChild(createLedgerAction("مرتجع", "تسجيل مرتجع", "refund", sale.id));
      actions.appendChild(createLedgerAction("إلغاء", "إلغاء الفاتورة", "cancel", sale.id));
    }
    actionsCell.appendChild(actions);
    row.appendChild(actionsCell);
    rows.appendChild(row);
  });
  renderCashierMovements();
}

function appendCashierEmptyRow(tbody, columnCount, message) {
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.colSpan = columnCount;
  cell.className = "cashier-table-empty";
  cell.textContent = message;
  row.appendChild(cell);
  tbody.appendChild(row);
}

function createLedgerAction(label, ariaLabel, action, saleId) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cashier-ledger-action" + (action === "cancel" ? " is-danger" : "");
  button.textContent = label;
  button.dataset.ledgerAction = action;
  button.dataset.saleId = saleId;
  button.setAttribute("aria-label", ariaLabel);
  return button;
}

function cashierSaleStatus(sale) {
  if (sale.type === "refund") return "مرتجعة";
  if (sale.status === "returned") return "مرتجعة";
  if (sale.status === "cancelled") return "ملغية";
  return "مباعة";
}

function renderCashierMovements() {
  const rows = document.getElementById("cashierMovementsTableBody");
  rows.replaceChildren();
  const movements = cashierData.movements.slice().reverse();
  if (!movements.length) {
    appendCashierEmptyRow(rows, 5, "لا توجد حركات مرتجعات أو إلغاء.");
    return;
  }
  movements.forEach(function (movement) {
    const row = document.createElement("tr");
    [
      movement.action === "refund" ? "مرتجع" : "إلغاء فاتورة",
      movement.invoiceNumber,
      formatCashierDateTime(movement.dateTime),
      movement.reason,
      movement.actor
    ].forEach(function (value) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    });
    rows.appendChild(row);
  });
}

function handleCashierLedgerClick(event) {
  const button = event.target.closest("[data-ledger-action]");
  if (!button) return;
  const sale = cashierData.sales.find(function (item) { return item.id === button.dataset.saleId; });
  if (!sale) return;
  if (button.dataset.ledgerAction === "print") {
    printCashierSale(Object.assign({}, sale, {
      date: new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(new Date(sale.dateTime)),
      time: formatCashierTime(sale.dateTime)
    }));
    return;
  }
  requestCashierAction(button.dataset.ledgerAction, sale);
}

function requestCashierAction(action, sale) {
  if (!requireCashierAdmin()) return;
  if (!sale || sale.type === "refund" || sale.status !== "sold") {
    showToast("لا يمكن تنفيذ العملية على هذه الفاتورة.", true);
    return;
  }
  cashierPendingAction = { action: action, saleId: sale.id };
  const isRefund = action === "refund";
  document.getElementById("cashierActionTitle").textContent = isRefund ? "تأكيد مرتجع" : "تأكيد إلغاء الفاتورة";
  document.getElementById("cashierActionDescription").textContent = (isRefund ? "سيتم رد الكميات للمخزون وإضافة فاتورة مرتجع سالبة للفاتورة رقم " : "سيتم رد الكميات للمخزون وإبقاء الفاتورة بحالة ملغية، رقم الفاتورة ") + sale.invoiceNumber + ".";
  document.getElementById("cashierAdminPin").value = "";
  document.getElementById("cashierActionReason").value = "";
  document.getElementById("cashierActionError").classList.add("hidden");
  document.getElementById("cashierActionModal").classList.remove("hidden");
  document.getElementById("cashierAdminPin").focus();
}

function closeCashierAction() {
  cashierPendingAction = null;
  document.getElementById("cashierActionModal").classList.add("hidden");
}

function confirmCashierAction(event) {
  event.preventDefault();
  if (!requireCashierAdmin() || !cashierPendingAction) return;
  const error = document.getElementById("cashierActionError");
  if (document.getElementById("cashierAdminPin").value !== CASHIER_ADMIN_PIN) {
    error.textContent = "رمز PIN للأدمن غير صحيح.";
    error.classList.remove("hidden");
    return;
  }
  const reason = document.getElementById("cashierActionReason").value.trim();
  if (!reason) {
    error.textContent = "اكتب سبب العملية لتسجيله في سجل الحركات.";
    error.classList.remove("hidden");
    return;
  }
  applyCashierAction(cashierPendingAction, reason);
}

function applyCashierAction(actionRequest, reason) {
  const sale = cashierData.sales.find(function (item) { return item.id === actionRequest.saleId; });
  if (!sale || sale.type === "refund" || sale.status !== "sold") {
    closeCashierAction();
    showToast("تم تحديث حالة الفاتورة ولا يمكن تنفيذ العملية مرة أخرى.", true);
    return;
  }
  const quantities = new Map();
  for (const item of sale.items) {
    if (!item.productId || !Number.isInteger(item.quantity) || item.quantity <= 0 ||
        !cashierData.products.some(function (product) { return product.id === item.productId; })) {
      showToast("تعذر رد المخزون لأن بيانات أحد أصناف الفاتورة غير متاحة.", true);
      return;
    }
    quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
  }
  const now = new Date();
  const updatedProducts = cashierData.products.map(function (product) {
    const quantity = quantities.get(product.id) || 0;
    return quantity ? Object.assign({}, product, { stock: product.stock + quantity }) : product;
  });
  const isRefund = actionRequest.action === "refund";
  const updatedSales = cashierData.sales.map(function (item) {
    return item.id === sale.id ? Object.assign({}, item, { status: isRefund ? "returned" : "cancelled" }) : item;
  });
  let nextInvoiceNumber = cashierData.nextInvoiceNumber;
  if (isRefund) {
    const refund = {
      id: createCashierId(),
      invoiceNumber: allocateCashierInvoiceNumber(cashierData),
      relatedSaleId: sale.id,
      relatedInvoiceNumber: sale.invoiceNumber,
      dateTime: now.toISOString(),
      date: new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(now),
      time: formatCashierTime(now),
      items: sale.items.map(function (item) {
        return Object.assign({}, item, { quantity: -item.quantity, total: -item.total });
      }),
      subtotal: -sale.subtotal,
      discount: -sale.discount,
      total: -sale.total,
      paid: -sale.total,
      change: 0,
      payment: sale.payment,
      type: "refund",
      status: "returned",
      cashier: getCashierActor(),
      reason: reason
    };
    updatedSales.push(refund);
    nextInvoiceNumber++;
  }
  const movement = {
    id: createCashierId(),
    action: actionRequest.action,
    saleId: sale.id,
    invoiceNumber: sale.invoiceNumber,
    dateTime: now.toISOString(),
    actor: getCashierActor(),
    reason: reason
  };
  const next = Object.assign({}, cashierData, {
    products: updatedProducts,
    sales: updatedSales,
    movements: cashierData.movements.concat(movement),
    nextInvoiceNumber: nextInvoiceNumber
  });
  if (!saveCashierData(next)) return;
  cashierData = next;
  closeCashierAction();
  renderCashier();
  showToast(isRefund ? "تم تسجيل المرتجع ورد الكميات للمخزون." : "تم إلغاء الفاتورة ورد الكميات للمخزون.");
}

function saveCashierExpense(event) {
  event.preventDefault();
  if (!requireCashierAdmin()) return;
  const nameInput = document.getElementById("cashierExpenseName");
  const amountInput = document.getElementById("cashierExpenseAmount");
  const name = nameInput.value.trim();
  const amount = Number(amountInput.value);
  if (!name || !Number.isFinite(amount) || amount <= 0) {
    showToast("أدخل اسم المصروف ومبلغاً صحيحاً.", true);
    return;
  }
  const expense = {
    id: createCashierId(),
    name: name,
    amount: amount,
    dateTime: new Date().toISOString(),
    cashier: getCashierActor()
  };
  const next = Object.assign({}, cashierData, { expenses: cashierData.expenses.concat(expense) });
  if (!saveCashierData(next)) return;
  cashierData = next;
  nameInput.value = "";
  amountInput.value = "";
  renderCashierExpenses();
  renderCashierLedger();
  showToast("تم تسجيل المصروف.");
}

function renderCashierExpenses() {
  if (!cashierData || cashierRole !== "admin") return;
  const today = getCashierDateKey(new Date());
  const expenses = cashierData.expenses.filter(function (expense) { return getCashierDateKey(expense.dateTime) === today; })
    .slice().reverse();
  const total = expenses.reduce(function (sum, expense) { return sum + expense.amount; }, 0);
  document.getElementById("cashierExpensesTotal").textContent = formatCashierMoney(total);
  const rows = document.getElementById("cashierExpensesTableBody");
  rows.replaceChildren();
  if (!expenses.length) {
    appendCashierEmptyRow(rows, 4, "لا توجد مصاريف مسجلة اليوم.");
    return;
  }
  expenses.forEach(function (expense) {
    const row = document.createElement("tr");
    [formatCashierTime(expense.dateTime), expense.name, formatCashierMoney(expense.amount), expense.cashier]
      .forEach(function (value) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });
    rows.appendChild(row);
  });
}

function printCashierZReport() {
  if (!requireCashierAdmin()) return;
  const summary = getCashierDailySummary();
  const receipt = document.getElementById("receipt-print-area");
  receipt.replaceChildren();
  appendReceiptText(receipt, "h1", "جمعيتي - عزبة الدبايبة");
  appendReceiptText(receipt, "h2", "تقرير Z - إقفال اليوم");
  appendReceiptText(receipt, "p", "التاريخ: " + new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(new Date()));
  appendReceiptText(receipt, "p", "عدد الفواتير: " + summary.records.length);
  appendReceiptText(receipt, "p", "إجمالي المبيعات: " + formatCashierMoney(summary.salesTotal));
  appendReceiptText(receipt, "p", "إجمالي المرتجعات: " + formatCashierMoney(summary.returnsTotal));
  appendReceiptText(receipt, "p", "المصاريف: " + formatCashierMoney(summary.expensesTotal));
  appendReceiptText(receipt, "h2", "صافي اليوم: " + formatCashierMoney(summary.netTotal));
  if (summary.expenses.length) {
    const table = document.createElement("table");
    const body = document.createElement("tbody");
    summary.expenses.forEach(function (expense) {
      const row = document.createElement("tr");
      [expense.name, formatCashierMoney(expense.amount)].forEach(function (value) {
        appendReceiptText(row, "td", value);
      });
      body.appendChild(row);
    });
    table.appendChild(body);
    receipt.appendChild(table);
  }
  printCashierContent(receipt, "تقرير Z");
}

function showCashierSuccess() {
  const success = document.getElementById("cashierSuccess");
  success.classList.add("is-visible");
  if (cashierSuccessTimer) window.clearTimeout(cashierSuccessTimer);
  cashierSuccessTimer = window.setTimeout(function () { success.classList.remove("is-visible"); }, 1800);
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
  const paidInput = document.getElementById("cashierPaid");
  if (!cashierPaidEntered) {
    const enteredAmount = window.prompt("أدخل المبلغ المدفوع قبل طباعة الفاتورة:", "");
    if (enteredAmount === null) return;
    if (!enteredAmount.trim() || !Number.isFinite(Number(enteredAmount))) {
      showToast("أدخل مبلغاً صحيحاً قبل الطباعة.", true);
      return;
    }
    paidInput.value = String(Number(enteredAmount));
    cashierExactPayment = false;
    cashierPaidEntered = true;
    renderCashierTotals();
  }
  const paid = Number(paidInput.value);
  if (!Number.isFinite(paid) || paid < 0 || (cashierPayment !== "credit" && paid < totals.total)) {
    showToast("المبلغ المدفوع أقل من إجمالي الفاتورة.", true);
    return;
  }
  const sale = {
    date: new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(new Date()),
    time: new Intl.DateTimeFormat("ar-EG", { timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date()),
    items: cashierCart.map(function (line) {
      const product = getCashierProduct(line.productId);
      return { name: product.name, quantity: line.quantity, price: line.unitPrice, total: line.unitPrice * line.quantity };
    }),
    subtotal: totals.subtotal,
    discount: totals.discount,
    total: totals.total,
    paid: paid,
    change: Math.max(0, paid - totals.total),
    balanceDue: cashierPayment === "credit" ? Math.max(0, totals.total - paid) : 0,
    payment: CASHIER_PAYMENT_LABELS[cashierPayment]
  };
  printCashierSale(sale);
}

function printCashierSale(sale) {
  const receipt = document.getElementById("receipt-print-area");
  receipt.replaceChildren();
  appendReceiptText(receipt, "h1", "جمعيتي - عزبة الدبايبة");
  appendReceiptText(receipt, "p", sale.type === "refund" ? "فاتورة مرتجع" : "فاتورة بيع");
  if (sale.invoiceNumber) appendReceiptText(receipt, "p", "رقم الفاتورة: " + sale.invoiceNumber);
  appendReceiptText(receipt, "p", "التاريخ: " + sale.date + " · الوقت: " + sale.time);
  const table = document.createElement("table");
  const head = document.createElement("thead");
  const header = document.createElement("tr");
  ["الصنف", "الكمية", "السعر", "الإجمالي"].forEach(function (label) { appendReceiptText(header, "th", label); });
  head.appendChild(header);
  const body = document.createElement("tbody");
  sale.items.forEach(function (item) {
    const row = document.createElement("tr");
    [item.name, String(item.quantity), formatCashierMoney(item.price), formatCashierMoney(item.total)]
      .forEach(function (value) { appendReceiptText(row, "td", value); });
    body.appendChild(row);
  });
  table.append(head, body);
  receipt.appendChild(table);
  appendReceiptText(receipt, "p", "طريقة الدفع: " + sale.payment);
  appendReceiptText(receipt, "p", "المجموع الفرعي: " + formatCashierMoney(sale.subtotal));
  appendReceiptText(receipt, "p", "الخصم: " + formatCashierMoney(sale.discount));
  appendReceiptText(receipt, "p", "المدفوع: " + formatCashierMoney(sale.paid));
  appendReceiptText(receipt, "h2", "الإجمالي: " + formatCashierMoney(sale.total));
  const remainingLabel = sale.payment === CASHIER_PAYMENT_LABELS.credit ? "المتبقي عليه: " : "الباقي: ";
  const remainingAmount = sale.payment === CASHIER_PAYMENT_LABELS.credit ?
    Number(sale.balanceDue || 0) : Number(sale.change || 0);
  appendReceiptText(receipt, "p", remainingLabel + formatCashierMoney(remainingAmount));

  printCashierContent(receipt, sale.type === "refund" ? "فاتورة مرتجع" : "فاتورة بيع");
}

function printCashierContent(receipt, title) {
  const frame = document.createElement("iframe");
  frame.id = "cashierPrintFrame";
  frame.title = "طباعة الفاتورة";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:80mm;height:1px;border:0;";
  document.body.appendChild(frame);
  const printWindow = frame.contentWindow;
  const printDocument = frame.contentDocument;
  if (!printWindow || !printDocument) {
    frame.remove();
    showToast("تعذر تجهيز الفاتورة للطباعة.", true);
    return;
  }

  let cleanupTimer = null;
  const cleanup = function () {
    window.removeEventListener("afterprint", cleanup);
    printWindow.removeEventListener("afterprint", cleanup);
    if (cleanupTimer) window.clearTimeout(cleanupTimer);
    frame.remove();
  };
  try {
    printDocument.open();
    printDocument.write("<!doctype html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><title>" + title + "</title></head><body></body></html>");
    printDocument.close();
    const printStyles = printDocument.createElement("style");
    printStyles.textContent = [
      "html,body{width:80mm;margin:0;padding:0;}",
      "body{color:#000;font:12px Arial,sans-serif;direction:rtl;}",
      "#receipt-print-area{width:80mm;box-sizing:border-box;margin:0;padding:4mm;text-align:center;}",
      "#receipt-print-area h1,#receipt-print-area h2,#receipt-print-area p{margin:0 0 8px;text-align:center;}",
      "#receipt-print-area h1{font-size:20px;}",
      "#receipt-print-area table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:11px;}",
      "#receipt-print-area th,#receipt-print-area td{padding:5px 2px;border-bottom:1px solid #bbb;text-align:center;overflow-wrap:anywhere;}"
    ].join("");
    printDocument.head.appendChild(printStyles);
    const printArea = printDocument.createElement("div");
    printArea.id = "receipt-print-area";
    Array.from(receipt.childNodes).forEach(function (node) {
      printArea.appendChild(node.cloneNode(true));
    });
    printDocument.body.appendChild(printArea);

    // Reserve room for table rows that expand during Chrome's print layout.
    const itemRows = printArea.querySelectorAll("tbody tr").length;
    const pageHeight = Math.max(40, Math.ceil(printArea.getBoundingClientRect().height * 25.4 / 96 + 5 + itemRows * 3));
    const pageSize = printDocument.createElement("style");
    pageSize.textContent = "@page{size:80mm " + pageHeight + "mm;margin:0;}";
    printDocument.head.appendChild(pageSize);

    window.addEventListener("afterprint", cleanup, { once: true });
    printWindow.addEventListener("afterprint", cleanup, { once: true });
    cleanupTimer = window.setTimeout(cleanup, 120000);
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    cleanup();
    console.error("Receipt printing failed.", error);
    showToast("تعذر بدء طباعة الفاتورة.", true);
  }
}

function appendReceiptText(parent, tagName, text) {
  const element = document.createElement(tagName);
  element.textContent = text;
  parent.appendChild(element);
}

function getCashierTotals() {
  const subtotal = getCashierSubtotal();
  const value = document.getElementById("cashierDiscount").value;
  const discountValue = value === "" ? 0 : Number(value);
  const mode = document.getElementById("cashierDiscountMode").value;
  const valid = Number.isFinite(discountValue) && discountValue >= 0 &&
    (mode === "percent" ? discountValue <= 100 : discountValue <= subtotal);
  const discount = valid ? mode === "percent" ? subtotal * discountValue / 100 : discountValue : 0;
  return {
    subtotal: subtotal,
    discount: discount,
    discountValue: discountValue,
    discountMode: mode,
    total: valid ? Math.max(0, subtotal - discount) : subtotal,
    valid: valid
  };
}

function getCashierSubtotal() {
  return cashierCart.reduce(function (sum, line) { return sum + line.unitPrice * line.quantity; }, 0);
}

function getCashierProduct(id) {
  return cashierData && cashierData.products.find(function (product) { return product.id === id; });
}

function formatCashierMoney(amount) {
  return new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(amount) + " ج.م";
}

function createCashierId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
