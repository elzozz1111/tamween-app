/* cashier.js - offline-first local cashier */
const CASHIER_STORAGE_KEY = "tamweenCashierLocalV1";
const CASHIER_CATEGORIES = ["تموين", "منظفات", "ألبان", "مشروبات", "أخرى"];
const CASHIER_PAYMENT_LABELS = { cash: "نقدي", visa: "فيزا", credit: "آجل" };
let cashierData = null;
let cashierCart = [];
let cashierCategory = "all";
let cashierPayment = "cash";
let cashierReady = false;
let cashierExactPayment = true;
let cashierPaidEntered = false;
let cashierSuccessTimer = null;
let cashierProductImage = "";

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
  document.getElementById("cashierDiscount").addEventListener("input", renderCashierTotals);
  document.getElementById("cashierPaid").addEventListener("input", function (event) {
    cashierExactPayment = false;
    cashierPaidEntered = event.currentTarget.value.trim() !== "";
    renderCashierTotals();
  });
  document.getElementById("cashierQuickAmounts").addEventListener("click", handleCashierQuickAmount);
  document.querySelector(".cashier-payment-options").addEventListener("click", handleCashierPayment);
  document.getElementById("cashierClear").addEventListener("click", clearCashierCart);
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
});

function cashierOpen() {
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
  renderCashier();
}

function loadCashierData() {
  const saved = localStorage.getItem(CASHIER_STORAGE_KEY);
  if (saved === null) {
    const initialData = { products: [], sales: [] };
    if (!saveCashierData(initialData)) throw new Error("Unable to initialize local cashier storage.");
    return initialData;
  }
  const parsed = JSON.parse(saved);
  if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.sales)) {
    throw new Error("Saved local cashier data has an invalid format.");
  }
  const validProducts = parsed.products.every(function (product) {
    return product && typeof product.id === "string" && typeof product.name === "string" &&
      Number.isFinite(product.price) && product.price > 0 &&
      Number.isInteger(product.stock) && product.stock >= 0 &&
      CASHIER_CATEGORIES.indexOf(product.category) !== -1 &&
      (typeof product.image === "string" || product.image === "");
  });
  const validSales = parsed.sales.every(function (sale) {
    return sale && typeof sale.id === "string" && typeof sale.dateTime === "string" &&
      Array.isArray(sale.items) && Number.isFinite(sale.total) && sale.total >= 0;
  });
  if (!validProducts || !validSales) throw new Error("Saved local cashier records have an invalid format.");
  return { products: parsed.products, sales: parsed.sales };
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

function renderCashier() {
  if (!cashierData) return;
  renderCashierProducts();
  renderCashierCart();
}

function renderCashierProducts() {
  const grid = document.getElementById("cashierProductGrid");
  if (!grid || !cashierData) return;
  const query = document.getElementById("cashierSearch").value.trim().toLocaleLowerCase("ar");
  const products = cashierData.products.filter(function (product) {
    const matchesCategory = cashierCategory === "all" || product.category === cashierCategory;
    return matchesCategory && (!query || product.name.toLocaleLowerCase("ar").includes(query));
  });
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
    category.textContent = product.category;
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
  const discount = discountInput.value === "" ? 0 : Number(discountInput.value);
  const invalidDiscount = !Number.isFinite(discount) || discount < 0 || discount > subtotal;
  const total = invalidDiscount ? subtotal : subtotal - discount;
  const paidInput = document.getElementById("cashierPaid");
  if (cashierExactPayment) paidInput.value = String(total);
  const paid = paidInput.value === "" ? 0 : Number(paidInput.value);
  document.getElementById("cashierSubtotal").textContent = formatCashierMoney(subtotal);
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
    return product.name.toLocaleLowerCase("ar") === query;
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
  renderCashierCart();
}

function openProductForm() {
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
  const name = document.getElementById("shopProductName").value.trim();
  const price = Number(document.getElementById("shopProductPrice").value);
  const stock = Number(document.getElementById("shopProductQuantity").value);
  const category = document.getElementById("shopProductCategory").value;
  if (!name || !Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0 ||
      CASHIER_CATEGORIES.indexOf(category) === -1) {
    showProductFormError("أدخل اسم المنتج وسعراً وكمية صحيحة.");
    return;
  }
  const product = {
    id: createCashierId(),
    name: name,
    price: price,
    stock: stock,
    category: category,
    image: cashierProductImage
  };
  const next = { products: cashierData.products.concat(product), sales: cashierData.sales };
  if (!saveCashierData(next)) return;
  cashierData = next;
  closeProductForm();
  renderCashier();
  showToast("تم حفظ المنتج على هذا الجهاز.");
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
    dateTime: now.toISOString(),
    date: new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(now),
    time: new Intl.DateTimeFormat("ar-EG", { timeStyle: "short", timeZone: "Africa/Cairo" }).format(now),
    items: items,
    subtotal: totals.subtotal,
    discount: totals.discount,
    total: totals.total,
    paid: paid,
    change: Math.max(0, paid - totals.total),
    payment: CASHIER_PAYMENT_LABELS[cashierPayment]
  };
  const updatedProducts = cashierData.products.map(function (product) {
    const sold = items.find(function (item) { return item.productId === product.id; });
    return sold ? Object.assign({}, product, { stock: product.stock - sold.quantity }) : product;
  });
  const next = { products: updatedProducts, sales: cashierData.sales.concat(sale) };
  if (!saveCashierData(next)) return;
  cashierData = next;
  cashierCart = [];
  cashierExactPayment = true;
  cashierPaidEntered = false;
  setCashierPayment("cash");
  document.getElementById("cashierDiscount").value = "0";
  renderCashier();
  renderCashierProducts();
  showCashierSuccess();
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
  appendReceiptText(receipt, "p", "فاتورة بيع");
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
  const remainingAmount = sale.payment === CASHIER_PAYMENT_LABELS.credit ? sale.balanceDue : sale.change;
  appendReceiptText(receipt, "p", remainingLabel + formatCashierMoney(remainingAmount));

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
    printDocument.write("<!doctype html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><title>فاتورة بيع</title></head><body></body></html>");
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
  const discount = value === "" ? 0 : Number(value);
  const valid = Number.isFinite(discount) && discount >= 0 && discount <= subtotal;
  return { subtotal: subtotal, discount: discount, total: valid ? subtotal - discount : subtotal, valid: valid };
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
