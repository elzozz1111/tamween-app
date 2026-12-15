/* log.js - owner-only audit log with filters */
let logRows = [];
let logBound = false;

function logScreenOpened() { bindLogOnce(); loadLog(); }

function bindLogOnce() {
  if (logBound) return;
  logBound = true;
  ["logSearch", "logDate", "logUser", "logAction"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", renderLog);
    document.getElementById(id).addEventListener("change", renderLog);
  });
}

async function loadLog() {
  const table = document.getElementById("logTable");
  const tableWrap = table.closest(".table-wrap");
  tableWrap.classList.add("is-loading");
  let res;
  try {
    res = await apiCall("getLog");
  } finally {
    tableWrap.classList.remove("is-loading");
  }
  if (!res.success) { showToast(res.ar || "فشل تحميل السجل", true); return; }
  if (!Array.isArray(res.rows)) {
    showToast("تعذر تحميل سجل العمليات: تنسيق البيانات غير صالح.", true);
    return;
  }
  logRows = res.rows.slice().sort(function (a, b) {
    const timeA = Date.parse(a.ts);
    const timeB = Date.parse(b.ts);
    const sortableA = Number.isFinite(timeA) ? timeA : 0;
    const sortableB = Number.isFinite(timeB) ? timeB : 0;
    return sortableB - sortableA;
  });
  const users = {};
  const acts = {};
  logRows.forEach(function (r) { users[r.email] = 1; acts[r.action] = 1; });
  const uSel = document.getElementById("logUser");
  uSel.innerHTML = '<option value="">كل المستخدمين</option>' + Object.keys(users).map(function (u) {
    return '<option value="' + u + '">' + u + "</option>";
  }).join("");
  const aSel = document.getElementById("logAction");
  aSel.innerHTML = '<option value="">كل العمليات</option>' + Object.keys(acts).map(function (a) {
    return '<option value="' + a + '">' + (ACTION_AR[a] || a) + "</option>";
  }).join("");
  renderLog();
}

function renderLog() {
  const table = document.getElementById("logTable");
  const q = normalizeArabic(document.getElementById("logSearch").value);
  const date = document.getElementById("logDate").value;
  const user = document.getElementById("logUser").value;
  const act = document.getElementById("logAction").value;
  const rows = logRows.filter(function (r) {
    if (q && normalizeArabic(r.name + " " + r.email).indexOf(q) === -1) return false;
    if (user && r.email !== user) return false;
    if (act && r.action !== act) return false;
    if (date) {
      const d = new Date(r.ts);
      const ds = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      if (ds !== date) return false;
    }
    return true;
  }).slice(0, 20);
  const emptyMessage = logRows.length ? "لا توجد نتائج." : "لا توجد عمليات بعد";
  table.innerHTML = "<tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>الاسم</th><th class='hide-sm'>الشيت</th><th class='hide-sm'>الشهر</th></tr>" +
    (rows.map(function (r) {
      return "<tr><td class='hide-sm'>" + r.ts + "</td><td dir='ltr'>" + r.email + "</td><td>" + (ACTION_AR[r.action] || r.action) +
        "</td><td>" + (r.name || "—") + "</td><td class='hide-sm'>" + (r.sheet || "—") + "</td><td class='hide-sm'>" + (r.month || "—") + "</td></tr>";
    }).join("") || "<tr><td colspan='6' style='text-align:center'>" + emptyMessage + "</td></tr>");
}
