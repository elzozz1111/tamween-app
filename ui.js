/* ui.js - screen logic: search, punch, undo, auto-refresh */

let allNames = [];
let currentMonth = new Date().getMonth() + 1;
let currentYear = new Date().getFullYear();
let isLoading = false;
let authReady = false;

const searchInput = document.getElementById("searchInput");
const resultsContainer = document.getElementById("resultsContainer");
const refreshBtn = document.getElementById("refreshBtn");
const monthSelector = document.getElementById("monthSelector");
const yearWarning = document.getElementById("yearWarning");
const toast = document.getElementById("toast");

document.addEventListener("DOMContentLoaded", function () {
  document.getElementById("logoutBtn").addEventListener("click", logout);
  document.getElementById("shopCodeSubmit").addEventListener("click", submitShopCode);
  searchInput.addEventListener("input", handleSearch);
  refreshBtn.addEventListener("click", function () { loadNames(false); });
  initAuth();
});

/* called by auth.js after a successful login */
function onAuthReady() {
  if (authReady) return;
  authReady = true;
  setupMonthSelector();
  loadNames(false);
  setInterval(function () { if (!document.hidden) loadNames(true); }, 120000); // 2 min
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) loadNames(true);
  });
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
  });
}

async function loadNames(silent) {
  if (!silent) resultsContainer.innerHTML = '<div class="empty-state">جاري تحميل البيانات...</div>';
  const res = await apiCall("getNames");
  if (res.success) {
    allNames = res.data;
    checkYearConsistency();
    handleSearch();
  } else {
    if (!silent) resultsContainer.innerHTML = '<div class="empty-state" style="color:var(--error)">' + (res.ar || res.error) + "</div>";
    showToast(res.ar || "فشل تحميل البيانات", true);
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
      '<div class="card-header">' +
        '<div class="card-name"></div>' +
        '<div class="card-badge"></div>' +
      "</div>" +
      '<div class="card-footer">' +
        '<div class="card-status">الشهر الحالي: ' + (isPunched ? '<span class="status-mark">√ مضروب</span>' : "غير مضروب") + "</div>" +
        '<div class="action-area">' + renderActionButton(item, isPunched) + "</div>" +
      "</div>";
    card.querySelector(".card-name").textContent = item.name;   // safe text (no HTML injection)
    card.querySelector(".card-badge").textContent = item.sheet;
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

function showToast(message, isError) {
  toast.textContent = message;
  toast.style.background = isError ? "var(--error)" : "var(--text-primary)";
  toast.classList.remove("hidden");
  setTimeout(function () { toast.classList.add("hidden"); }, 3000);
}
