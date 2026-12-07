/* dashboard.js - owner dashboard: metrics, per-sheet progress, recent ops, remaining */
let dashData = null;

function dashScreenOpened() { loadDashboard(); }

async function loadDashboard() {
  const res = await apiCall("getDashboard", { month: currentMonth });
  if (!res.success) { showToast(res.ar || "فشل تحميل لوحة التحكم", true); return; }
  dashData = res;

  document.getElementById("dashCards").innerHTML =
    metric(res.total, "إجمالي الأسماء") +
    metric(res.punched, "تم ضربهم") +
    metric(res.remaining, "المتبقي") +
    metric(res.percent + "%", "نسبة الإنجاز");

  document.getElementById("dashSheets").innerHTML = res.sheets.map(function (s) {
    return '<div class="bar-row"><div class="bar-label"><span>' + s.sheet + "</span><span>" +
      s.punched + " / " + s.total + " (" + s.percent + "%)</span></div>" +
      '<div class="bar-track"><div class="bar-fill" style="width:' + s.percent + '%"></div></div></div>';
  }).join("");

  document.getElementById("dashRecent").innerHTML = res.recent.map(function (r) {
    return '<div class="li"><span>' + (ACTION_AR[r.action] || r.action) + " — " + (r.name || r.email) +
      (r.sheet ? " (" + r.sheet + ")" : "") + '</span><span class="muted">' + r.ts + "</span></div>";
  }).join("") || '<div class="empty-state">لا توجد عمليات بعد.</div>';

  const sel = document.getElementById("dashRemainSelect");
  sel.innerHTML = '<option value="all">كل الشيتات</option>' + res.remainingBySheet.map(function (g) {
    return '<option value="' + g.sheet + '">' + g.sheet + "</option>";
  }).join("");
  sel.onchange = renderRemaining;
  renderRemaining();
}

function metric(v, l) {
  return '<div class="metric"><div class="v">' + v + '</div><div class="l">' + l + "</div></div>";
}

function renderRemaining() {
  if (!dashData) return;
  const sel = document.getElementById("dashRemainSelect").value;
  const groups = dashData.remainingBySheet.filter(function (g) { return sel === "all" || g.sheet === sel; });
  const box = document.getElementById("dashRemainList");
  if (!groups.length) { box.innerHTML = '<div class="empty-state">لا يوجد متبقٍ في هذا الشهر 🎉</div>'; return; }
  box.innerHTML = groups.map(function (g) {
    return g.names.map(function (n) {
      return '<div class="li"><span>' + n.name + '</span><span class="muted">' + g.sheet + " — صف " + n.row + "</span></div>";
    }).join("");
  }).join("");
}
