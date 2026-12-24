/* ui.js - navigation, home screen, shared helpers */
let allNames = [];
let isLoading = false;
let authReady = false;
let currentScreen = "home";
let screenHistory = [];
let mobileBackReady = false;
let namesLoadPromise = null;

function cairoParts() {
  const p = new Intl.DateTimeFormat("en", { timeZone: "Africa/Cairo", year: "numeric", month: "numeric" }).formatToParts(new Date());
  const o = {};
  p.forEach(function (x) { o[x.type] = x.value; });
  return { year: +o.year, month: +o.month };
}
let currentMonth = cairoParts().month;
const currentYear = new Date().getFullYear();

/* Arabic labels for log actions (shared with dashboard/log screens) */
const ACTION_AR = {
  punch: "ضرب", undo: "تراجع", add: "إضافة", edit: "تعديل", archive: "أرشفة",
  restore: "استرجاع", replace: "استبدال", register: "تسجيل", "role-change": "تغيير دور",
  disable: "إيقاف", enable: "تفعيل", delete: "حذف", settings: "إعدادات"
};

const NAV_ITEMS = [
  { id: "home", label: "الرئيسية", ownerOnly: false, icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>' },
  { id: "names", label: "الأسماء", ownerOnly: false, icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>' },
  { id: "dash", label: "لوحة التحكم", ownerOnly: true, icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/></svg>' },
  { id: "archive", label: "الأرشيف", ownerOnly: false, icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v12h14V8"/><path d="M10 12h4"/></svg>' },
  { id: "remain", label: "المتبقي دون ضرب", ownerOnly: true, icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/></svg>' },
  { id: "shop", label: "إدارة المحل", ownerOnly: false, icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h18"/><path d="M5 9V5h14v4"/><path d="M5 9v10h14V9"/><path d="M9 19v-6h6v6"/></svg>' },
  { id: "users", label: "المستخدمون", ownerOnly: true, icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>' },
  { id: "log", label: "السجل", ownerOnly: true, icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>' }
];

const searchInput = document.getElementById("searchInput");
const resultsContainer = document.getElementById("resultsContainer");
const refreshBtn = document.getElementById("refreshBtn");
const monthSelector = document.getElementById("monthSelector");
const yearWarning = document.getElementById("yearWarning");
const toast = document.getElementById("toast");

document.addEventListener("DOMContentLoaded", function () {
  updateActiveYearLabel();
  setupMobileDrawer();
  setupMobileHomeDashboard();
  setupMobileDashboardDetails();
  document.getElementById("logoutBtn").addEventListener("click", logout);
  document.getElementById("appBackButton").addEventListener("click", goBackInApp);
  document.getElementById("shopCodeSubmit").addEventListener("click", submitShopCode);
  searchInput.addEventListener("input", handleSearch);
  refreshBtn.addEventListener("click", function () { refreshAll(false); });
  document.getElementById("sideNav").addEventListener("click", navClick);
  document.getElementById("bottomNav").addEventListener("click", navClick);
  document.getElementById("shopModuleList").addEventListener("click", function (event) {
    const moduleButton = event.target.closest("[data-shop-title]");
    if (!moduleButton) return;
    if (moduleButton.dataset.shopTitle === "الكاشير") {
      if (window.matchMedia("(max-width: 768px)").matches) {
        showToast("شاشة الكاشير متاحة على الكمبيوتر فقط.", true);
        return;
      }
      document.getElementById("shopModuleList").classList.add("hidden");
      document.getElementById("shopPlaceholder").classList.add("hidden");
      document.getElementById("shopManagementView").classList.add("hidden");
      document.getElementById("shopMobileSummaryView").classList.add("hidden");
      document.getElementById("cashierView").classList.remove("hidden");
      document.querySelector(".shell-body").classList.add("cashier-active");
      document.querySelector(".app-main").classList.add("cashier-active");
      if (typeof cashierOpen === "function") cashierOpen();
      return;
    }
    if (session.role !== "owner") return;
    if (moduleButton.dataset.shopTitle === "ملخص اليوم") {
      document.getElementById("shopModuleList").classList.add("hidden");
      document.getElementById("shopPlaceholder").classList.add("hidden");
      document.getElementById("shopManagementView").classList.add("hidden");
      document.getElementById("shopMobileSummaryView").classList.remove("hidden");
      renderMobileShopSummary();
      return;
    }
    if (moduleButton.dataset.shopTitle === "المخزون" || moduleButton.dataset.shopTitle === "السلع") {
      document.getElementById("shopModuleList").classList.add("hidden");
      document.getElementById("shopPlaceholder").classList.add("hidden");
      document.getElementById("shopManagementView").classList.remove("hidden");
      document.getElementById("shopMobileSummaryView").classList.add("hidden");
      document.getElementById("shopManagementTitle").textContent =
        moduleButton.dataset.shopTitle === "المخزون" ? "إدارة المخزون والأسعار" : "إدارة السلع";
      openShopProductManagement();
      return;
    }
    document.getElementById("shopModuleTitle").textContent = moduleButton.dataset.shopTitle;
    document.getElementById("shopModuleList").classList.add("hidden");
    document.getElementById("shopPlaceholder").classList.remove("hidden");
    document.getElementById("shopManagementView").classList.add("hidden");
    document.getElementById("shopMobileSummaryView").classList.add("hidden");
  });
  document.getElementById("cashierBack").addEventListener("click", function () {
    if (typeof cashierClose === "function") cashierClose();
    document.getElementById("cashierView").classList.add("hidden");
    document.getElementById("shopModuleList").classList.remove("hidden");
    document.querySelector(".shell-body").classList.remove("cashier-active");
    document.querySelector(".app-main").classList.remove("cashier-active");
  });
  document.getElementById("shopPlaceholderBack").addEventListener("click", function () {
    document.getElementById("shopPlaceholder").classList.add("hidden");
    document.getElementById("shopModuleList").classList.remove("hidden");
  });
  document.getElementById("shopManagementBack").addEventListener("click", function () {
    document.getElementById("shopManagementView").classList.add("hidden");
    document.getElementById("shopModuleList").classList.remove("hidden");
  });
  document.getElementById("shopMobileSummaryBack").addEventListener("click", function () {
    document.getElementById("shopMobileSummaryView").classList.add("hidden");
    document.getElementById("shopModuleList").classList.remove("hidden");
  });
  document.getElementById("shopMobileSummaryRefresh").addEventListener("click", renderMobileShopSummary);
  document.getElementById("shopMobileExpenseToggle").addEventListener("click", function () {
    document.getElementById("shopMobileExpenseForm").classList.toggle("hidden");
  });
  document.getElementById("shopMobileExpenseCancel").addEventListener("click", function () {
    document.getElementById("shopMobileExpenseForm").classList.add("hidden");
  });
  document.getElementById("shopMobileExpenseForm").addEventListener("submit", saveShopMobileExpense);
  document.getElementById("shopAddProductBtn").addEventListener("click", openProductForm);
  document.getElementById("shopProductManagementList").addEventListener("click", handleShopProductManagementClick);
  document.getElementById("modalCancel").addEventListener("click", function () {
    document.getElementById("modalOverlay").classList.add("hidden");
    modalCallback = null;
  });
  document.getElementById("modalOk").addEventListener("click", function () {
    document.getElementById("modalOverlay").classList.add("hidden");
    const cb = modalCallback; modalCallback = null;
    if (cb) cb();
  });
  if (typeof namesInit === "function") namesInit();
});

function navClick(e) {
  const btn = e.target.closest(".nav-item");
  if (btn) switchScreen(btn.dataset.screen);
}

function setupMobileDrawer() {
  if (!window.matchMedia("(max-width: 768px)").matches) return;
  const menuButton = document.getElementById("mobileMenuButton");
  const closeButton = document.getElementById("mobileDrawerClose");
  const backdrop = document.getElementById("mobileDrawerBackdrop");
  const titleButton = document.getElementById("mobileAppTitle");
  if (!menuButton || !closeButton || !backdrop) return;

  renderMobileDrawer();
  menuButton.addEventListener("click", openMobileDrawer);
  closeButton.addEventListener("click", closeMobileDrawer);
  backdrop.addEventListener("click", closeMobileDrawer);
  titleButton.addEventListener("click", function () {
    closeMobileDrawer();
    switchScreen("home", { resetHistory: true });
  });
  document.getElementById("mobileDrawerNav").addEventListener("click", function (event) {
    const button = event.target.closest("[data-screen]");
    if (!button) return;
    closeMobileDrawer();
    switchScreen(button.dataset.screen);
  });
  window.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeMobileDrawer();
  });
}

function renderMobileDrawer() {
  const nav = document.getElementById("mobileDrawerNav");
  if (!nav) return;
  nav.replaceChildren();
  NAV_ITEMS.forEach(function (item) {
    if (item.ownerOnly && session.role !== "owner") return;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.screen = item.id;
    button.className = "mobile-drawer-item" + (item.id === currentScreen ? " active" : "");
    button.innerHTML = item.icon + "<span>" + item.label + "</span>";
    nav.appendChild(button);
  });
}

function openMobileDrawer() {
  const drawer = document.getElementById("mobileDrawer");
  const backdrop = document.getElementById("mobileDrawerBackdrop");
  const button = document.getElementById("mobileMenuButton");
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
  backdrop.classList.remove("hidden");
  button.setAttribute("aria-expanded", "true");
  document.body.classList.add("drawer-open");
  renderMobileDrawer();
}

function closeMobileDrawer() {
  const drawer = document.getElementById("mobileDrawer");
  const backdrop = document.getElementById("mobileDrawerBackdrop");
  const button = document.getElementById("mobileMenuButton");
  if (!drawer || !backdrop || !button) return;
  drawer.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
  backdrop.classList.add("hidden");
  button.setAttribute("aria-expanded", "false");
  document.body.classList.remove("drawer-open");
}

function setupMobileDashboardDetails() {
  if (!window.matchMedia("(max-width: 768px)").matches) return;
  document.getElementById("mobilePunchedBack").addEventListener("click", function () {
    goBackInApp();
  });
  document.getElementById("mobileRemainingBack").addEventListener("click", function () {
    goBackInApp();
  });
  document.getElementById("mobileRemainingSheet").addEventListener("change", renderMobileRemainingNames);
  document.getElementById("dashCards").addEventListener("click", function (event) {
    const metricCard = event.target.closest(".metric");
    if (!metricCard) return;
    const label = metricCard.querySelector(".l");
    if (!label) return;
    if (label.textContent.indexOf("إجمالي الأسماء") !== -1) openMobilePunchedNames();
    if (label.textContent.indexOf("المتبقي") !== -1) openMobileRemainingNames();
  });
}

async function openMobilePunchedNames() {
  if (!allNames.length) await loadNames(true);
  const box = document.getElementById("mobilePunchedList");
  box.innerHTML = "";
  const punched = allNames.filter(function (item) {
    return item.months && item.months[currentMonth - 1];
  });
  if (!punched.length) {
    box.innerHTML = '<div class="empty-state">لا توجد أسماء مضروبة في هذا الشهر.</div>';
  } else {
    punched.forEach(function (item) {
      const row = document.createElement("div");
      row.className = "li";
      const name = document.createElement("span");
      name.textContent = item.name;
      const detail = document.createElement("span");
      detail.className = "muted";
      detail.textContent = item.sheet || "";
      row.append(name, detail);
      box.appendChild(row);
    });
  }
  switchScreen("mobile-punched");
}

async function openMobileRemainingNames() {
  const box = document.getElementById("mobileRemainingList");
  const select = document.getElementById("mobileRemainingSheet");
  box.innerHTML = '<div class="empty-state">جاري تحميل المتبقي...</div>';
  switchScreen("mobile-remaining");
  try {
    const res = await apiCall("getDashboard", { month: currentMonth });
    if (!res.success || !Array.isArray(res.remainingBySheet) || !Array.isArray(res.sheets)) {
      box.innerHTML = '<div class="empty-state">تعذر تحميل قائمة المتبقي.</div>';
      return;
    }
    window.mobileRemainingBySheet = res.remainingBySheet;
    select.innerHTML = '<option value="all">كل الشيتات</option>';
    res.sheets.forEach(function (sheet) {
      const option = document.createElement("option");
      option.value = sheet.sheet;
      option.textContent = sheet.sheet;
      select.appendChild(option);
    });
    select.value = "all";
    renderMobileRemainingNames();
  } catch (error) {
    box.innerHTML = '<div class="empty-state">تعذر تحميل قائمة المتبقي.</div>';
  }
}

function renderMobileRemainingNames() {
  const box = document.getElementById("mobileRemainingList");
  const selected = document.getElementById("mobileRemainingSheet").value || "all";
  const groups = Array.isArray(window.mobileRemainingBySheet) ? window.mobileRemainingBySheet : [];
  box.innerHTML = "";
  const filtered = groups.filter(function (group) {
    return selected === "all" || group.sheet === selected;
  });
  if (!filtered.length) {
    box.innerHTML = '<div class="empty-state">لا يوجد متبقٍ في الشيت المحدد 🎉</div>';
    return;
  }
  filtered.forEach(function (group) {
    const heading = document.createElement("h3");
    heading.className = "mobile-sheet-heading";
    heading.textContent = group.sheet;
    box.appendChild(heading);
    group.names.forEach(function (person) {
      const row = document.createElement("div");
      row.className = "li";
      const name = document.createElement("span");
      name.textContent = person.name;
      const detail = document.createElement("span");
      detail.className = "muted";
      detail.textContent = "صف " + person.row;
      row.append(name, detail);
      box.appendChild(row);
    });
  });
}

function setupMobileHomeDashboard() {
  if (!window.matchMedia("(max-width: 768px)").matches) return;
}

function mobileDateKey(value) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date(value));
  const result = {};
  parts.forEach(function (part) { result[part.type] = part.value; });
  return result.year + "-" + result.month + "-" + result.day;
}

function mobileMoney(value) {
  return new Intl.NumberFormat("ar-EG", {
    style: "currency", currency: "EGP", maximumFractionDigits: 2
  }).format(Number(value) || 0).replace("EGP", "ج.م");
}

function mobileTime(value) {
  return new Intl.DateTimeFormat("ar-EG", {
    timeStyle: "short", timeZone: "Africa/Cairo"
  }).format(new Date(value));
}

function renderMobileHomeDashboard() {
  if (!window.matchMedia("(max-width: 768px)").matches) return;
  let data;
  try {
    data = JSON.parse(localStorage.getItem("tamweenCashierLocalV1") || "null");
  } catch (error) {
    data = null;
  }
  if (!data || !Array.isArray(data.products) || !Array.isArray(data.sales)) {
    document.getElementById("mobileSalesTotal").textContent = "تعذر القراءة";
    document.getElementById("mobileNetTotal").textContent = "تعذر القراءة";
    return;
  }
  const today = mobileDateKey(new Date());
  const todaySales = data.sales.filter(function (sale) { return mobileDateKey(sale.dateTime) === today; });
  const validSales = todaySales.filter(function (sale) {
    return sale.type !== "refund" && sale.status !== "cancelled";
  });
  const salesTotal = validSales.reduce(function (sum, sale) { return sum + (Number(sale.total) || 0); }, 0);
  const returnsTotal = todaySales.reduce(function (sum, sale) {
    return sale.type === "refund" ? sum + Math.abs(Number(sale.total) || 0) : sum;
  }, 0);
  const expenses = Array.isArray(data.expenses) ? data.expenses.filter(function (expense) {
    return mobileDateKey(expense.dateTime) === today;
  }) : [];
  const expensesTotal = expenses.reduce(function (sum, expense) { return sum + (Number(expense.amount) || 0); }, 0);

  document.getElementById("mobileSalesTotal").textContent = mobileMoney(salesTotal);
  document.getElementById("mobileInvoiceCount").textContent = validSales.length + " فاتورة";
  document.getElementById("mobileNetTotal").textContent = mobileMoney(salesTotal - returnsTotal - expensesTotal);

  const invoiceBox = document.getElementById("mobileRecentInvoices");
  invoiceBox.replaceChildren();
  const recent = validSales.slice().sort(function (a, b) {
    return new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime();
  }).slice(0, 10);
  if (!recent.length) {
    invoiceBox.innerHTML = '<div class="mobile-home-empty">لا توجد فواتير اليوم.</div>';
  } else {
    recent.forEach(function (sale) {
      const row = document.createElement("div");
      row.className = "mobile-invoice-row";
      row.innerHTML = "<strong></strong><span></span><b></b>";
      row.querySelector("strong").textContent = sale.invoiceNumber || "—";
      row.querySelector("span").textContent = mobileTime(sale.dateTime);
      row.querySelector("b").textContent = mobileMoney(sale.total);
      invoiceBox.appendChild(row);
    });
  }

  const lowStock = data.products.filter(function (product) {
    return Number.isInteger(product.stock) && product.stock < 5;
  }).sort(function (a, b) { return a.stock - b.stock; });
  document.getElementById("mobileLowStockCount").textContent = String(lowStock.length);
  const lowBox = document.getElementById("mobileLowStockList");
  lowBox.replaceChildren();
  if (!lowStock.length) {
    lowBox.innerHTML = '<div class="mobile-home-empty">لا توجد اصناف منخفضة.</div>';
  } else {
    lowStock.forEach(function (product) {
      const row = document.createElement("div");
      row.className = "mobile-low-stock-row";
      row.innerHTML = "<span></span><strong></strong>";
      row.querySelector("span").textContent = product.name;
      row.querySelector("strong").textContent = product.stock + " قطعة";
      lowBox.appendChild(row);
    });
  }
}

function renderMobileShopSummary() {
  let data;
  try {
    data = JSON.parse(localStorage.getItem("tamweenCashierLocalV1") || "null");
  } catch (error) {
    data = null;
  }
  if (!data || !Array.isArray(data.sales)) {
    document.getElementById("shopMobileSales").textContent = "تعذر القراءة";
    document.getElementById("shopMobileNet").textContent = "تعذر القراءة";
    return;
  }
  const today = mobileDateKey(new Date());
  const salesToday = data.sales.filter(function (sale) { return mobileDateKey(sale.dateTime) === today; });
  const validSales = salesToday.filter(function (sale) {
    return sale.type !== "refund" && sale.status !== "cancelled";
  });
  const salesTotal = validSales.reduce(function (sum, sale) { return sum + (Number(sale.total) || 0); }, 0);
  const returnsTotal = salesToday.reduce(function (sum, sale) {
    return sale.type === "refund" ? sum + Math.abs(Number(sale.total) || 0) : sum;
  }, 0);
  const expenses = Array.isArray(data.expenses) ? data.expenses.filter(function (expense) {
    return mobileDateKey(expense.dateTime) === today;
  }) : [];
  const expensesTotal = expenses.reduce(function (sum, expense) { return sum + (Number(expense.amount) || 0); }, 0);

  document.getElementById("shopMobileSales").textContent = mobileMoney(salesTotal);
  document.getElementById("shopMobileNet").textContent = mobileMoney(salesTotal - returnsTotal - expensesTotal);
  document.getElementById("shopMobileInvoiceCount").textContent = validSales.length + " فاتورة";
  const box = document.getElementById("shopMobileInvoices");
  box.replaceChildren();
  const recent = validSales.slice().sort(function (a, b) {
    return new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime();
  }).slice(0, 10);
  if (!recent.length) {
    box.innerHTML = '<div class="mobile-home-empty">لا توجد فواتير اليوم.</div>';
  } else {
    recent.forEach(function (sale) {
      const row = document.createElement("div");
      row.className = "mobile-invoice-row";
      row.innerHTML = "<strong></strong><span></span><b></b>";
      row.querySelector("strong").textContent = sale.invoiceNumber || "—";
      row.querySelector("span").textContent = mobileTime(sale.dateTime);
      row.querySelector("b").textContent = mobileMoney(sale.total);
      box.appendChild(row);
    });
  }

  const lowStock = Array.isArray(data.products) ? data.products.filter(function (product) {
    return Number.isInteger(product.stock) && product.stock < 5;
  }).sort(function (a, b) { return a.stock - b.stock; }) : [];
  document.getElementById("shopMobileLowCount").textContent = String(lowStock.length);
  const lowBox = document.getElementById("shopMobileLowStock");
  lowBox.replaceChildren();
  if (!lowStock.length) {
    lowBox.innerHTML = '<div class="mobile-home-empty">لا توجد اصناف منخفضة.</div>';
  } else {
    lowStock.forEach(function (product) {
      const row = document.createElement("div");
      row.className = "mobile-low-stock-row";
      row.innerHTML = "<span></span><strong></strong>";
      row.querySelector("span").textContent = product.name;
      row.querySelector("strong").textContent = product.stock + " قطعة";
      lowBox.appendChild(row);
    });
  }
}

function saveShopMobileExpense(event) {
  event.preventDefault();
  const name = document.getElementById("shopMobileExpenseName").value.trim();
  const amount = Number(document.getElementById("shopMobileExpenseAmount").value);
  if (!name || !Number.isFinite(amount) || amount <= 0) {
    showToast("أدخل اسم المصروف ومبلغاً صحيحاً.", true);
    return;
  }
  let data;
  try {
    data = JSON.parse(localStorage.getItem("tamweenCashierLocalV1") || "null");
  } catch (error) {
    data = null;
  }
  if (!data || !Array.isArray(data.products) || !Array.isArray(data.sales)) {
    showToast("تعذر قراءة بيانات الكاشير.", true);
    return;
  }
  data.expenses = Array.isArray(data.expenses) ? data.expenses : [];
  data.expenses.push({
    id: "expense-" + Date.now().toString(36),
    name: name,
    amount: amount,
    dateTime: new Date().toISOString(),
    cashier: session.name || "صاحب المحل"
  });
  try {
    localStorage.setItem("tamweenCashierLocalV1", JSON.stringify(data));
  } catch (error) {
    showToast("تعذر الحفظ على هذا الجهاز.", true);
    return;
  }
  document.getElementById("shopMobileExpenseName").value = "";
  document.getElementById("shopMobileExpenseAmount").value = "";
  document.getElementById("shopMobileExpenseForm").classList.add("hidden");
  renderMobileShopSummary();
  showToast("تم تسجيل المصروف.");
}

function renderNav() {
  const isOwner = session.role === "owner";
  ["sideNav", "bottomNav"].forEach(function (id) {
    const nav = document.getElementById(id);
    nav.innerHTML = "";
    NAV_ITEMS.forEach(function (item) {
      if (item.ownerOnly && !isOwner) return;
      const b = document.createElement("button");
      b.className = "nav-item";
      b.dataset.screen = item.id;
      b.innerHTML = item.icon + "<span>" + item.label + "</span>";
      nav.appendChild(b);
    });
  });
  markActiveNav();
}

function markActiveNav() {
  document.querySelectorAll(".nav-item").forEach(function (b) {
    b.classList.toggle("active", b.dataset.screen === currentScreen);
  });
  if (typeof renderMobileDrawer === "function") renderMobileDrawer();
}

function switchScreen(id, options) {
  options = options || {};
  if (id !== currentScreen) {
    if (options.resetHistory) screenHistory = [];
    else if (!options.fromBack) screenHistory.push(currentScreen);
  }
  if (id !== "shop" && !document.getElementById("cashierView").classList.contains("hidden")) {
    document.getElementById("cashierView").classList.add("hidden");
    document.getElementById("shopModuleList").classList.remove("hidden");
    document.querySelector(".shell-body").classList.remove("cashier-active");
    document.querySelector(".app-main").classList.remove("cashier-active");
  }
  currentScreen = id;
  updateAppBackButton();
  ["home", "names", "dash", "mobile-punched", "mobile-remaining", "archive", "remain", "shop", "users", "log"].forEach(function (s) {
    document.getElementById("screen-" + s).classList.toggle("hidden", s !== id);
  });
  markActiveNav();
  if (id === "names" && typeof namesScreenOpened === "function") namesScreenOpened();
  if (id === "dash" && typeof dashScreenOpened === "function") dashScreenOpened();
  if (id === "archive" && typeof archiveScreenOpened === "function") archiveScreenOpened();
  if (id === "remain" && typeof remainScreenOpened === "function") remainScreenOpened();
  if (id === "users" && typeof usersScreenOpened === "function") usersScreenOpened();
  if (id === "log" && typeof logScreenOpened === "function") logScreenOpened();
}


function updateAppBackButton() {
  const button = document.getElementById("appBackButton");
  if (!button) return;
  button.classList.toggle("hidden", currentScreen === "home" && screenHistory.length === 0);
}

function goBackInApp() {
  if (document.body.classList.contains("drawer-open")) {
    closeMobileDrawer();
    return;
  }
  if (document.body.classList.contains("sidebar-open")) {
    document.body.classList.remove("sidebar-open");
    const sideNav = document.getElementById("sideNav");
    const sidebarToggle = document.getElementById("sidebarToggleButton");
    if (sideNav) sideNav.setAttribute("aria-hidden", "true");
    if (sidebarToggle) sidebarToggle.setAttribute("aria-expanded", "false");
    return;
  }

  const cashierAction = document.getElementById("cashierActionModal");
  if (cashierAction && !cashierAction.classList.contains("hidden")) {
    document.getElementById("cashierActionCancel").click();
    return;
  }
  const modal = document.getElementById("modalOverlay");
  if (modal && !modal.classList.contains("hidden")) {
    document.getElementById("modalCancel").click();
    return;
  }
  const editModal = document.getElementById("namesEditModal");
  if (editModal && !editModal.classList.contains("hidden")) {
    closeNamesEdit();
    return;
  }
  const moveModal = document.getElementById("namesMoveModal");
  if (moveModal && !moveModal.classList.contains("hidden")) {
    closeNamesMove();
    return;
  }

  const nestedBackButtons = [
    ["cashierView", "cashierBack"],
    ["shopPlaceholder", "shopPlaceholderBack"],
    ["shopManagementView", "shopManagementBack"],
    ["shopMobileSummaryView", "shopMobileSummaryBack"]
  ];
  for (let i = 0; i < nestedBackButtons.length; i++) {
    const view = document.getElementById(nestedBackButtons[i][0]);
    if (view && !view.classList.contains("hidden")) {
      document.getElementById(nestedBackButtons[i][1]).click();
      return;
    }
  }

  const previous = screenHistory.pop();
  const target = previous || "home";
  switchScreen(target, { fromBack: true });
}

function applyRoleVisibility() {
  const isOwner = session.role === "owner";
  document.querySelectorAll(".owner-only").forEach(function (el) {
    el.classList.toggle("hidden", !isOwner);
  });
  renderNav();
  updateAppBackButton();
}

function openShopProductManagement() {
  if (typeof loadCashierData !== "function") return;
  try {
    if (typeof cashierData === "undefined" || !cashierData) cashierData = loadCashierData();
  } catch (error) {
    console.error("Could not open shop product management.", error);
    showToast("تعذر قراءة بيانات المحل.", true);
    return;
  }
  renderShopProductManagement();
}

function renderShopProductManagement() {
  const list = document.getElementById("shopProductManagementList");
  if (!list || typeof cashierData === "undefined" || !cashierData) return;
  list.replaceChildren();
  if (!cashierData.products.length) {
    const empty = document.createElement("div");
    empty.className = "shop-product-empty";
    empty.textContent = "لا توجد منتجات مضافة.";
    list.appendChild(empty);
    return;
  }
  cashierData.products.slice().sort(function (a, b) {
    return a.name.localeCompare(b.name, "ar");
  }).forEach(function (product) {
    const row = document.createElement("div");
    row.className = "shop-product-management-row";
    row.dataset.productId = product.id;

    const name = document.createElement("strong");
    name.className = "shop-product-management-name";
    name.textContent = product.name;

    const priceLabel = document.createElement("label");
    priceLabel.textContent = "السعر";
    const price = document.createElement("input");
    price.className = "field";
    price.type = "number";
    price.min = "0.01";
    price.step = "0.01";
    price.inputMode = "decimal";
    price.dataset.field = "price";
    price.value = String(product.price);
    priceLabel.appendChild(price);

    const stockLabel = document.createElement("label");
    stockLabel.textContent = "المخزون";
    const stock = document.createElement("input");
    stock.className = "field";
    stock.type = "number";
    stock.min = "0";
    stock.step = "1";
    stock.inputMode = "numeric";
    stock.dataset.field = "stock";
    stock.value = String(product.stock);
    stockLabel.appendChild(stock);

    const save = document.createElement("button");
    save.type = "button";
    save.className = "btn btn-primary";
    save.dataset.shopProductSave = product.id;
    save.textContent = "حفظ";
    row.append(name, priceLabel, stockLabel, save);
    list.appendChild(row);
  });
}

function handleShopProductManagementClick(event) {
  const button = event.target.closest("[data-shop-product-save]");
  if (!button) return;
  if (typeof cashierData === "undefined" || !cashierData) return;
  const row = button.closest("[data-product-id]");
  const product = cashierData.products.find(function (item) { return item.id === button.dataset.shopProductSave; });
  if (!row || !product) return;
  const price = Number(row.querySelector('[data-field="price"]').value);
  const stock = Number(row.querySelector('[data-field="stock"]').value);
  if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0) {
    showToast("أدخل سعراً وكمية مخزون صحيحة.", true);
    return;
  }
  const next = Object.assign({}, cashierData, {
    products: cashierData.products.map(function (item) {
      return item.id === product.id ? Object.assign({}, item, { price: price, stock: stock }) : item;
    })
  });
  if (!saveCashierData(next)) return;
  cashierData = next;
  renderShopProductManagement();
  showToast("تم تحديث السعر والمخزون.");
}

let modalCallback = null;
function confirmDialog(text, onOk, okLabel) {
  document.getElementById("modalText").textContent = text;
  document.getElementById("modalOk").textContent = okLabel || "تأكيد";
  modalCallback = onOk;
  document.getElementById("modalOverlay").classList.remove("hidden");
}

function showToast(message, isError) {
  toast.textContent = message;
  toast.style.background = isError ? "var(--error-solid)" : "var(--toast-success-bg)";
  toast.style.color = "var(--toast-text)";
  toast.classList.remove("hidden");
  setTimeout(function () { toast.classList.add("hidden"); }, 3000);
}

/* Called by auth.js after successful login */

function setupMobileBackNavigation() {
  if (mobileBackReady || !window.matchMedia("(max-width: 768px)").matches) return;
  mobileBackReady = true;
  history.pushState({ tamweenApp: true }, "", location.href);
  window.addEventListener("popstate", function () {
    if (currentScreen !== "home" || screenHistory.length) {
      goBackInApp();
      history.pushState({ tamweenApp: true }, "", location.href);
    }
  });
}

function onAuthReady() {
  if (authReady) return;
  if (!window.appModulesReady) {
    window.addEventListener("appmodulesready", onAuthReady, { once: true });
    return;
  }
  authReady = true;
  applyRoleVisibility();
  setupMobileBackNavigation();
  setupMonthSelector();
  refreshAll(false);
  setInterval(function () { if (!document.hidden) refreshAll(true); }, 120000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) refreshAll(true);
  });
  if (typeof namesInit === "function") namesInit();
}

function refreshAll(silent) {
  loadNames(silent);
  if (currentScreen === "dash" && typeof loadDashboard === "function") loadDashboard();
  if (currentScreen === "remain" && typeof loadRemainingPage === "function") loadRemainingPage();
  if (currentScreen === "names" && typeof namesDataRefreshed === "function") namesDataRefreshed();
  if (currentScreen === "log" && typeof loadLog === "function") loadLog();
}

function setupMonthSelector() {
  monthSelector.innerHTML = "";
  for (let i = 1; i <= 12; i++) {
    const opt = document.createElement("option");
    opt.value = i;
    opt.textContent = "شهر " + i;
    if (i === currentMonth) opt.selected = true;
    monthSelector.appendChild(opt);
  }
  monthSelector.addEventListener("change", function (e) {
    currentMonth = parseInt(e.target.value, 10);
    handleSearch();
    if (currentScreen === "remain" && typeof loadRemainingPage === "function") loadRemainingPage();
  });
}

async function loadNames(silent) {
  if (namesLoadPromise) return namesLoadPromise;
  if (!silent) resultsContainer.innerHTML = '<div class="empty-state">???? ????? ????????...</div>';
  namesLoadPromise = (async function () {
    const res = await apiCall("getNames");
    if (res.success) {
      allNames = res.data;
      archiveMismatchedYearLocally();
      updateActiveYearLabel();
      checkYearConsistency();
      handleSearch();
      return true;
    }
    if (!silent) {
      resultsContainer.innerHTML = '<div class="empty-state" style="color:var(--error)">' + (res.ar || res.error) + "</div>";
    }
    return false;
  })();
  try {
    return await namesLoadPromise;
  } finally {
    namesLoadPromise = null;
  }
}

function updateActiveYearLabel() {
  const label = document.getElementById("activeYearLabel");
  if (!label) return;
  label.textContent = "السنة الحالية: " + currentYear;
}

function archiveMismatchedYearLocally() {
  if (!allNames.length) return;
  const dataByYear = new Map();
  allNames.forEach(function (item) {
    const year = parseInt(item.year, 10);
    if (!Number.isInteger(year) || year === currentYear) return;
    if (!dataByYear.has(year)) dataByYear.set(year, []);
    dataByYear.get(year).push(item);
  });
  if (!dataByYear.size) return;
  if (typeof readYearArchives !== "function") {
    showToast("تعذر الوصول إلى الأرشيف المحلي. لم يتم تغيير بيانات الملف.", true);
    return;
  }
  try {
    const archives = readYearArchives();
    const newArchives = [];
    dataByYear.forEach(function (yearData, dataYear) {
      if (archives.some(function (archive) { return Number(archive.year) === dataYear; })) return;
      newArchives.push({
        year: dataYear,
        createdAt: new Date().toISOString(),
        data: JSON.parse(JSON.stringify(yearData))
      });
    });
    if (!newArchives.length) return;
    Array.prototype.push.apply(archives, newArchives);
    localStorage.setItem(YEAR_ARCHIVES_KEY, JSON.stringify(archives));
    if (typeof renderYearArchives === "function") renderYearArchives();
    showToast("تم حفظ نسخة محلية من السنوات " + newArchives.map(function (archive) {
      return archive.year;
    }).join(" و") + " في الأرشيف.");
  } catch (error) {
    showToast(error.message || "تعذر حفظ النسخة المحلية. لم يتم تغيير بيانات الملف.", true);
  }
}

function checkYearConsistency() {
  if (!allNames.length) { yearWarning.classList.add("hidden"); return; }
  const fileYear = allNames[0].year;
  if (fileYear && parseInt(fileYear, 10) !== currentYear) {
    yearWarning.textContent = "⚠️ الملف خاص بسنة " + fileYear + ". يرجى اختيار الشهر يدوياً.";
    yearWarning.classList.remove("hidden");
  } else {
    yearWarning.classList.add("hidden");
  }
}

function handleSearch() {
  const query = searchInput.value.trim();
  if (query.length < 2) {
    resultsContainer.innerHTML = '<div class="empty-state">ابدأ بكتابة حرفين على الأقل للبحث...</div>';
    return;
  }
  const results = allNames.filter(function (item) { return flexibleSearch(query, item.name); });
  renderResults(results);
}

function getCardMembers(item) {
  const value = item.cardMembers !== undefined ? item.cardMembers : item.householdCount;
  return value === null || value === undefined || value === "" ? "غير مسجل" : String(value);
}

function createPasswordDisplay(password) {
  const value = password === null || password === undefined ? "" : String(password);
  const wrapper = document.createElement("span");
  wrapper.className = "password-display";
  const text = document.createElement("span");
  const toggle = document.createElement("button");
  let visible = false;
  text.textContent = value ? "••••••" : "غير مسجل";
  toggle.type = "button";
  toggle.className = "icon-action password-toggle";
  toggle.textContent = "👁";
  toggle.setAttribute("aria-label", "إظهار كلمة السر");
  toggle.disabled = !value;
  toggle.addEventListener("click", function () {
    visible = !visible;
    text.textContent = visible ? value : "••••••";
    toggle.textContent = visible ? "🙈" : "👁";
    toggle.setAttribute("aria-label", visible ? "إخفاء كلمة السر" : "إظهار كلمة السر");
    toggle.setAttribute("aria-pressed", String(visible));
  });
  wrapper.appendChild(text);
  wrapper.appendChild(toggle);
  return wrapper;
}

function createCardDataDetails(item, includeSheet) {
  const details = document.createElement("div");
  details.className = "card-data-details";
  const members = document.createElement("span");
  members.className = "card-data-item";
  members.textContent = "عدد أفراد البطاقة: " + getCardMembers(item);
  const password = document.createElement("span");
  password.className = "card-data-item";
  const passwordLabel = document.createElement("span");
  passwordLabel.textContent = "كلمة سر البطاقة: ";
  password.appendChild(passwordLabel);
  password.appendChild(createPasswordDisplay(item.cardPassword));
  details.appendChild(members);
  details.appendChild(password);
  if (includeSheet) {
    const sheet = document.createElement("span");
    sheet.className = "card-data-item";
    sheet.textContent = "الشيت: " + (item.sheet || "غير محدد");
    details.appendChild(sheet);
  }
  return details;
}

function renderResults(results) {
  if (!results.length) {
    resultsContainer.innerHTML = '<div class="empty-state">لا توجد نتائج مطابقة.</div>';
    return;
  }
  resultsContainer.innerHTML = "";
  results.forEach(function (item) {
    const isPunched = item.months[currentMonth - 1];
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML =
      '<div class="card-header"><div class="card-name"></div><div class="card-badge"></div></div>' +
      '<div class="card-details"></div>' +
      '<div class="card-footer"><div class="card-status">الشهر الحالي: ' +
      (isPunched ? '<span class="status-mark">√ مضروب</span>' : "غير مضروب") +
      '</div><div class="action-area">' + renderActionButton(item, isPunched) + "</div></div>";
    card.querySelector(".card-name").textContent = item.name;
    card.querySelector(".card-badge").textContent = item.sheet;
    card.querySelector(".card-details").appendChild(createCardDataDetails(item, true));
    resultsContainer.appendChild(card);
  });
}

function renderActionButton(item, isPunched) {
  if (isPunched) {
    return '<button class="btn btn-success" disabled>تم الضرب ✓</button> ' +
      '<button class="btn btn-undo undo-btn" data-sheet="' + item.sheet + '" data-row="' + item.row + '" data-month="' + currentMonth + '">تراجع</button>';
  }
  return '<button class="btn btn-primary punch-btn" data-sheet="' + item.sheet + '" data-row="' + item.row + '" data-month="' + currentMonth + '">ضرب البطاقة</button>';
}

resultsContainer.addEventListener("click", async function (e) {
  const punchBtn = e.target.closest(".punch-btn");
  const undoBtn = e.target.closest(".undo-btn");
  if (punchBtn && !isLoading) await handlePunch(punchBtn);
  else if (undoBtn && !isLoading) await handleUndo(undoBtn);
});

async function handlePunch(btn) {
  const sheet = btn.dataset.sheet, row = parseInt(btn.dataset.row, 10), month = parseInt(btn.dataset.month, 10);
  isLoading = true;
  btn.innerHTML = '<div class="spinner"></div> جاري الضرب...';
  btn.disabled = true;
  const res = await apiCall("markCard", { sheet: sheet, row: row, month: month });
  if (res.success) {
    const item = allNames.find(function (n) { return n.sheet === sheet && n.row === row; });
    if (item) item.months[month - 1] = true;
    btn.closest(".card").querySelector(".card-footer").innerHTML =
      '<div class="card-status">الشهر الحالي: <span class="status-mark">√ مضروب</span></div>' +
      '<div class="action-area"><button class="btn btn-success" disabled>تم الضرب ✓</button> ' +
      '<button class="btn btn-undo undo-btn" data-sheet="' + sheet + '" data-row="' + row + '" data-month="' + month + '">تراجع</button></div>';
    showToast("تم ضرب البطاقة بنجاح!");
  } else {
    btn.innerHTML = "ضرب البطاقة";
    btn.disabled = false;
    showToast(res.ar || "حدث خطأ", true);
    if (res.error === "ALREADY_PUNCHED") loadNames(true);
  }
  isLoading = false;
}

async function handleUndo(btn) {
  const sheet = btn.dataset.sheet, row = parseInt(btn.dataset.row, 10), month = parseInt(btn.dataset.month, 10);
  isLoading = true;
  btn.innerHTML = '<div class="spinner"></div>';
  btn.disabled = true;
  const res = await apiCall("undoCard", { sheet: sheet, row: row, month: month });
  if (res.success) {
    const item = allNames.find(function (n) { return n.sheet === sheet && n.row === row; });
    if (item) item.months[month - 1] = false;
    btn.closest(".card").querySelector(".card-footer").innerHTML =
      '<div class="card-status">الشهر الحالي: غير مضروب</div>' +
      '<div class="action-area"><button class="btn btn-primary punch-btn" data-sheet="' + sheet + '" data-row="' + row + '" data-month="' + month + '">ضرب البطاقة</button></div>';
    showToast("تم التراجع بنجاح");
  } else {
    btn.innerHTML = "تراجع";
    btn.disabled = false;
    showToast(res.ar || "فشل التراجع", true);
  }
  isLoading = false;
}

/* Theme mode: system, light, or dark */
(function initTheme() {
  const THEME_KEY = "theme";
  const themeToggle = document.getElementById("themeToggle");
  const themeSelect = document.getElementById("themeSelect");
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");

  function getSavedTheme() {
    return localStorage.getItem(THEME_KEY) || "system";
  }

  function getEffectiveTheme(theme) {
    if (theme === "system") return systemTheme.matches ? "dark" : "light";
    return theme;
  }

  function applyTheme(theme) {
    const effectiveTheme = getEffectiveTheme(theme);
    document.documentElement.setAttribute("data-theme", effectiveTheme);

    if (themeSelect) themeSelect.value = theme;
    if (themeToggle) {
      themeToggle.textContent = effectiveTheme === "dark" ? "☀️" : "🌙";
      themeToggle.setAttribute("aria-label", effectiveTheme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن");
      themeToggle.title = effectiveTheme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن";
    }

    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) {
      themeColor.setAttribute("content", effectiveTheme === "dark" ? "#111512" : "#0F4C3A");
    }
  }

  function saveTheme(theme) {
    localStorage.setItem(THEME_KEY, theme);
    applyTheme(theme);
  }

  applyTheme(getSavedTheme());

  if (themeSelect) {
    themeSelect.addEventListener("change", function (e) {
      saveTheme(e.target.value);
    });
  }

  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      const current = getEffectiveTheme(getSavedTheme());
      saveTheme(current === "dark" ? "light" : "dark");
    });
  }

  function handleSystemThemeChange() {
    if (getSavedTheme() === "system") applyTheme("system");
  }

  if (systemTheme.addEventListener) {
    systemTheme.addEventListener("change", handleSystemThemeChange);
  } else if (systemTheme.addListener) {
    systemTheme.addListener(handleSystemThemeChange);
  }
})();
