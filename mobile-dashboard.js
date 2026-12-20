/* Lightweight owner summary reading the cashier's shared local data. */
const OWNER_MOBILE_STORAGE_KEY = "tamweenCashierLocalV1";
let ownerMobileReady = false;

function setupOwnerMobileDashboard() {
  if (!window.matchMedia("(max-width: 768px)").matches) {
    const shell = document.getElementById("appShell");
    if (shell) shell.classList.remove("mobile-owner-mode", "mobile-restricted-mode");
    const ownerDashboard = document.getElementById("ownerMobileDashboard");
    const restrictedDashboard = document.getElementById("mobileRestrictedDashboard");
    if (ownerDashboard) ownerDashboard.classList.add("hidden");
    if (restrictedDashboard) restrictedDashboard.classList.add("hidden");
    return;
  }

  const shell = document.getElementById("appShell");
  const ownerDashboard = document.getElementById("ownerMobileDashboard");
  const restrictedDashboard = document.getElementById("mobileRestrictedDashboard");
  if (!shell || !ownerDashboard || !restrictedDashboard) return;

  if (session.role !== "owner") {
    shell.classList.remove("mobile-owner-mode");
    shell.classList.add("mobile-restricted-mode");
    ownerDashboard.classList.add("hidden");
    restrictedDashboard.classList.remove("hidden");
    document.getElementById("mobileRestrictedLogout").onclick = logout;
    return;
  }

  shell.classList.remove("mobile-restricted-mode");
  shell.classList.add("mobile-owner-mode");
  restrictedDashboard.classList.add("hidden");
  ownerDashboard.classList.remove("hidden");

  if (!ownerMobileReady) {
    ownerMobileReady = true;
    document.getElementById("ownerMobileRefresh").addEventListener("click", renderOwnerMobileDashboard);
    document.getElementById("ownerMobileLogout").addEventListener("click", logout);
    document.getElementById("ownerMobileExpenseToggle").addEventListener("click", function () {
      document.getElementById("ownerMobileExpenseForm").classList.toggle("hidden");
    });
    document.getElementById("ownerMobileExpenseCancel").addEventListener("click", function () {
      document.getElementById("ownerMobileExpenseForm").classList.add("hidden");
    });
    document.getElementById("ownerMobileExpenseForm").addEventListener("submit", saveOwnerMobileExpense);
    window.addEventListener("storage", function (event) {
      if (event.key === OWNER_MOBILE_STORAGE_KEY) renderOwnerMobileDashboard();
    });
  }
  renderOwnerMobileDashboard();
}

function ownerMobileDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const result = {};
  parts.forEach(function (part) { result[part.type] = part.value; });
  return result.year + "-" + result.month + "-" + result.day;
}

function ownerMobileTime(value) {
  return new Intl.DateTimeFormat("ar-EG", {
    timeStyle: "short",
    timeZone: "Africa/Cairo"
  }).format(new Date(value));
}

function ownerMobileMoney(value) {
  return new Intl.NumberFormat("ar-EG", {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 2
  }).format(Number(value) || 0).replace("EGP", "ج.م");
}

function loadOwnerMobileData() {
  try {
    const saved = localStorage.getItem(OWNER_MOBILE_STORAGE_KEY);
    if (!saved) return { products: [], sales: [], expenses: [], movements: [], suspendedOrders: [] };
    const data = JSON.parse(saved);
    if (!data || !Array.isArray(data.products) || !Array.isArray(data.sales)) return null;
    return {
      products: data.products,
      sales: data.sales,
      expenses: Array.isArray(data.expenses) ? data.expenses : []
    };
  } catch (error) {
    console.error("Could not read local cashier data for owner dashboard.", error);
    return null;
  }
}

function renderOwnerMobileDashboard() {
  if (!window.matchMedia("(max-width: 768px)").matches || session.role !== "owner") return;
  const data = loadOwnerMobileData();
  if (!data) {
    document.getElementById("ownerMobileSalesTotal").textContent = "تعذر القراءة";
    document.getElementById("ownerMobileNetTotal").textContent = "تعذر القراءة";
    document.getElementById("ownerMobileInvoices").innerHTML = '<div class="owner-mobile-empty">تعذر قراءة بيانات الكاشير المحفوظة.</div>';
    document.getElementById("ownerMobileLowStock").innerHTML = "";
    document.getElementById("ownerMobileLowCount").textContent = "0";
    return;
  }

  const today = ownerMobileDateKey(new Date());
  const salesToday = data.sales.filter(function (sale) {
    return ownerMobileDateKey(sale.dateTime) === today;
  });
  const validSales = salesToday.filter(function (sale) {
    return sale.type !== "refund" && sale.status !== "cancelled";
  });
  const salesTotal = validSales.reduce(function (sum, sale) { return sum + (Number(sale.total) || 0); }, 0);
  const returnsTotal = salesToday.reduce(function (sum, sale) {
    return sale.type === "refund" ? sum + Math.abs(Number(sale.total) || 0) : sum;
  }, 0);
  const expensesToday = data.expenses.filter(function (expense) {
    return ownerMobileDateKey(expense.dateTime) === today;
  });
  const expensesTotal = expensesToday.reduce(function (sum, expense) {
    return sum + (Number(expense.amount) || 0);
  }, 0);

  document.getElementById("ownerMobileSalesTotal").textContent = ownerMobileMoney(salesTotal);
  document.getElementById("ownerMobileInvoiceCount").textContent = validSales.length + " فاتورة";
  document.getElementById("ownerMobileNetTotal").textContent = ownerMobileMoney(salesTotal - returnsTotal - expensesTotal);

  const invoiceBox = document.getElementById("ownerMobileInvoices");
  invoiceBox.replaceChildren();
  const recent = validSales.slice().sort(function (a, b) {
    return new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime();
  }).slice(0, 10);
  if (!recent.length) {
    invoiceBox.innerHTML = '<div class="owner-mobile-empty">لا توجد فواتير اليوم.</div>';
  } else {
    recent.forEach(function (sale) {
      const row = document.createElement("div");
      row.className = "owner-mobile-invoice";
      const number = document.createElement("strong");
      number.textContent = sale.invoiceNumber || "—";
      const time = document.createElement("span");
      time.textContent = ownerMobileTime(sale.dateTime);
      const total = document.createElement("b");
      total.textContent = ownerMobileMoney(sale.total);
      row.append(number, time, total);
      invoiceBox.appendChild(row);
    });
  }

  const lowStock = data.products.filter(function (product) {
    return Number.isInteger(product.stock) && product.stock < 5;
  }).sort(function (a, b) { return a.stock - b.stock; });
  document.getElementById("ownerMobileLowCount").textContent = String(lowStock.length);
  const lowBox = document.getElementById("ownerMobileLowStock");
  lowBox.replaceChildren();
  if (!lowStock.length) {
    lowBox.innerHTML = '<div class="owner-mobile-empty">كل الأصناف فوق الحد الآمن.</div>';
  } else {
    lowStock.forEach(function (product) {
      const row = document.createElement("div");
      row.className = "owner-mobile-low-item";
      const name = document.createElement("span");
      name.textContent = product.name;
      const quantity = document.createElement("strong");
      quantity.textContent = product.stock + " قطعة";
      row.append(name, quantity);
      lowBox.appendChild(row);
    });
  }
}

function saveOwnerMobileExpense(event) {
  event.preventDefault();
  const nameInput = document.getElementById("ownerMobileExpenseName");
  const amountInput = document.getElementById("ownerMobileExpenseAmount");
  const name = nameInput.value.trim();
  const amount = Number(amountInput.value);
  if (!name || !Number.isFinite(amount) || amount <= 0) {
    showToast("أدخل اسم المصروف ومبلغاً صحيحاً.", true);
    return;
  }
  let data;
  try {
    data = JSON.parse(localStorage.getItem(OWNER_MOBILE_STORAGE_KEY) || "null");
  } catch (error) {
    data = null;
  }
  if (!data || !Array.isArray(data.products) || !Array.isArray(data.sales)) {
    showToast("تعذر قراءة بيانات الكاشير.", true);
    return;
  }
  const expense = {
    id: "expense-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
    name: name,
    amount: amount,
    dateTime: new Date().toISOString(),
    cashier: session.name || "صاحب المحل"
  };
  data.expenses = Array.isArray(data.expenses) ? data.expenses.concat(expense) : [expense];
  try {
    localStorage.setItem(OWNER_MOBILE_STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error("Could not save owner expense.", error);
    showToast("تعذر الحفظ على هذا الجهاز.", true);
    return;
  }
  nameInput.value = "";
  amountInput.value = "";
  document.getElementById("ownerMobileExpenseForm").classList.add("hidden");
  renderOwnerMobileDashboard();
  showToast("تم تسجيل المصروف.");
}

window.addEventListener("resize", function () {
  if (authReady && typeof setupOwnerMobileDashboard === "function") setupOwnerMobileDashboard();
});
