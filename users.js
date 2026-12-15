/* users.js - owner-only user management + shop code */
function usersScreenOpened() { loadUsers(); bindUsersOnce(); }

let usersBound = false;
function bindUsersOnce() {
  if (usersBound) return;
  usersBound = true;
  document.getElementById("preAuthBtn").addEventListener("click", async function () {
    const email = document.getElementById("preAuthEmail").value.trim();
    const res = await apiCall("preAuthorizeOwner", { target: email });
    showToast(res.success ? "تم التفويض كصاحب محل" : (res.ar || "فشل التفويض"), !res.success);
    if (res.success) { document.getElementById("preAuthEmail").value = ""; loadUsers(); }
  });
  document.getElementById("changeCodeBtn").addEventListener("click", function () {
    const code = document.getElementById("newCodeInput").value.trim();
    confirmDialog("سيتم تغيير كود المحل إلى الكود الجديد. أي كاشير جديد سيستخدم الكود الجديد للتسجيل. متابعة؟", async function () {
      const res = await apiCall("changeShopCode", { code: code });
      showToast(res.success ? "تم تغيير الكود" : (res.ar || "فشل التغيير"), !res.success);
      if (res.success) document.getElementById("newCodeInput").value = "";
    }, "تغيير");
  });
}

async function loadUsers() {
  const table = document.getElementById("usersTable");
  const tableWrap = table.closest(".table-wrap");
  tableWrap.classList.add("is-loading");
  let res;
  try {
    res = await apiCall("listUsers");
  } finally {
    tableWrap.classList.remove("is-loading");
  }
  if (!res.success) { showToast(res.ar || "فشل تحميل المستخدمين", true); return; }
  let html = "<tr><th>البريد</th><th>الاسم</th><th>الدور</th><th>الحالة</th><th class='hide-sm'>آخر دخول</th><th>إجراءات</th></tr>";
  res.users.forEach(function (u) {
    const isPrimary = u.email === res.primary;
    let actions = "";
    if (isPrimary) {
      actions = '<span class="badge owner">محمي</span>';
    } else {
      actions = '<div class="row-actions">' +
        '<button class="icon-action" data-act="role" data-email="' + u.email + '">' + (u.role === "cashier" ? "ترقية لصاحب محل" : "تخفيض لكاشير") + "</button>" +
        '<button class="icon-action danger" data-act="status" data-email="' + u.email + '">' + (u.status === "active" ? "إيقاف" : "تفعيل") + "</button>" +
        '<button class="icon-action danger" data-act="delete" data-email="' + u.email + '">حذف</button></div>';
    }
    html += "<tr><td dir='ltr'>" + u.email + "</td><td>" + (u.name || "—") + "</td>" +
      "<td><span class='badge " + u.role + "'>" + (u.role === "owner" ? "صاحب محل" : "كاشير") + "</span></td>" +
      "<td><span class='badge " + u.status + "'>" + (u.status === "active" ? "نشط" : (u.status === "pending" ? "بانتظار الدخول" : "موقوف")) + "</span></td>" +
      "<td class='hide-sm'>" + (u.lastLogin || "—") + "</td><td>" + actions + "</td></tr>";
  });
  table.innerHTML = html;
  table.onclick = function (e) {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const email = btn.dataset.email;
    const act = btn.dataset.act;
    if (act === "role") {
      const promote = btn.textContent.indexOf("ترقية") !== -1;
      confirmDialog(promote ? ("سيصبح " + email + " صاحب محل بكل الصلاحيات. متابعة؟") : ("سيتم تخفيض " + email + " إلى كاشير. متابعة؟"), async function () {
        const r = await apiCall("setRole", { target: email, role: promote ? "owner" : "cashier" });
        showToast(r.success ? "تم تغيير الدور" : (r.ar || "فشل التغيير"), !r.success);
        if (r.success) loadUsers();
      });
    } else if (act === "status") {
      const disable = btn.textContent === "إيقاف";
      confirmDialog(disable ? ("سيتم إيقاف " + email + " ومنعه من الدخول فوراً. متابعة؟") : ("سيتم تفعيل " + email + " مرة أخرى. متابعة؟"), async function () {
        const r = await apiCall("setStatus", { target: email, status: disable ? "disabled" : "active" });
        showToast(r.success ? "تم تغيير الحالة" : (r.ar || "فشل التغيير"), !r.success);
        if (r.success) loadUsers();
      });
    } else if (act === "delete") {
      confirmDialog("سيتم حذف حساب " + email + " نهائياً من قائمة المستخدمين. متابعة؟", async function () {
        const r = await apiCall("deleteUser", { target: email });
        showToast(r.success ? "تم الحذف" : (r.ar || "فشل الحذف"), !r.success);
        if (r.success) loadUsers();
      }, "حذف");
    }
  };
}
