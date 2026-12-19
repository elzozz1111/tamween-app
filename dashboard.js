/* dashboard.js - owner dashboard: metrics, per-sheet progress, recent ops */
let remainingBySheet = [];
let remainPageBound = false;
const YEAR_ARCHIVES_KEY = "tamween_year_archives_v1";
let yearArchivesBound = false;

function dashScreenOpened() {
  bindYearArchives();
  renderYearArchives();
  loadDashboard();
}

function bindYearArchives() {
  if (yearArchivesBound) return;
  yearArchivesBound = true;
  document.getElementById("openArchiveScreenBtn").addEventListener("click", function () {
    switchScreen("archive");
  });
  document.getElementById("openYearArchivesBtn").addEventListener("click", function () {
    const panel = document.getElementById("yearArchivesPanel");
    panel.classList.toggle("hidden");
    if (!panel.classList.contains("hidden")) renderYearArchives();
  });
  document.getElementById("saveYearArchiveBtn").addEventListener("click", saveYearArchive);
  document.getElementById("yearArchivesList").addEventListener("click", function (event) {
    const button = event.target.closest("button[data-archive-action]");
    if (!button) return;
    let archive;
    try {
      archive = readYearArchives().find(function (item) {
        return String(item.year) === button.dataset.archiveYear;
      });
    } catch (error) {
      showToast(error.message || "تعذر قراءة الأرشيف المحلي.", true);
      return;
    }
    if (!archive) {
      showToast("تعذر العثور على الأرشيف المحلي.", true);
      renderYearArchives();
      return;
    }
    if (button.dataset.archiveAction === "open") renderYearArchive(archive);
    if (button.dataset.archiveAction === "download") downloadYearArchive(archive);
  });
}

function readYearArchives() {
  const saved = localStorage.getItem(YEAR_ARCHIVES_KEY);
  if (!saved) return [];
  const archives = JSON.parse(saved);
  if (!Array.isArray(archives) || archives.some(function (item) {
    return !item || !Number.isInteger(Number(item.year)) || !Array.isArray(item.data) ||
      item.data.some(function (record) { return !record || typeof record !== "object"; });
  })) {
    throw new Error("بيانات الأرشيف المحلي غير صالحة.");
  }
  return archives;
}

function renderYearArchives() {
  const list = document.getElementById("yearArchivesList");
  if (!list) return;
  let archives;
  try {
    archives = readYearArchives().slice().sort(function (a, b) { return b.year - a.year; });
  } catch (error) {
    list.textContent = error.message || "تعذر قراءة الأرشيف المحلي.";
    showToast(error.message || "تعذر قراءة الأرشيف المحلي.", true);
    return;
  }
  list.innerHTML = "";
  if (!archives.length) {
    list.textContent = "لا توجد نسخ محفوظة في هذا المتصفح.";
    return;
  }
  archives.forEach(function (archive) {
    const row = document.createElement("div");
    row.className = "year-archive-row";
    const title = document.createElement("span");
    title.textContent = "أرشيف " + archive.year + " — " + new Date(archive.createdAt).toLocaleDateString();
    row.appendChild(title);
    row.appendChild(createArchiveButton("عرض", "open", archive.year));
    row.appendChild(createArchiveButton("تنزيل CSV", "download", archive.year));
    list.appendChild(row);
  });
}

function createArchiveButton(label, action, year) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn-outline";
  button.dataset.archiveAction = action;
  button.dataset.archiveYear = String(year);
  button.textContent = label;
  return button;
}

function saveYearArchive() {
  if (!allNames.length) {
    showToast("لا توجد بيانات محمّلة لحفظها.", true);
    return;
  }
  const backupYear = new Date().getFullYear();
  const yearData = allNames.filter(function (item) {
    return parseInt(item.year, 10) === backupYear;
  });
  if (!yearData.length) {
    showToast("لا توجد بيانات للسنة الحالية " + backupYear + " لحفظها.");
    return;
  }
  confirmDialog(
    "سيتم حفظ نسخة محلية من بيانات الأسماء والشهور لسنة " + backupYear +
    " في هذا المتصفح فقط. لن يتم إنشاء سنة جديدة أو تعديل ملف الشيت. هل تريد المتابعة؟",
    function () {
      try {
        const archives = readYearArchives();
        if (archives.some(function (archive) { return Number(archive.year) === backupYear; })) {
          showToast("يوجد أرشيف محفوظ لهذه السنة بالفعل، ولن يتم استبداله.");
          return;
        }
        const snapshot = JSON.parse(JSON.stringify(yearData));
        archives.push({ year: backupYear, createdAt: new Date().toISOString(), data: snapshot });
        localStorage.setItem(YEAR_ARCHIVES_KEY, JSON.stringify(archives));
        renderYearArchives();
        showToast("تم حفظ النسخة المحلية. نزّل CSV للاحتفاظ بها خارج المتصفح.");
      } catch (error) {
        showToast(error.message || "تعذر حفظ النسخة المحلية. لم يتم تغيير بيانات الشيت.", true);
      }
    },
    "حفظ نسخة محلية"
  );
}

function renderYearArchive(archive) {
  const viewer = document.getElementById("yearArchiveViewer");
  viewer.innerHTML = "";
  viewer.classList.remove("hidden");
  const heading = document.createElement("h3");
  heading.className = "panel-title";
  heading.textContent = "عرض محلي للبيانات — " + archive.year;
  viewer.appendChild(heading);
  const wrap = document.createElement("div");
  wrap.className = "table-wrap";
  const table = document.createElement("table");
  table.className = "data";
  const head = document.createElement("tr");
  ["الاسم", "الشيت", "الصف", "الشهور المضروبة"].forEach(function (label) {
    const cell = document.createElement("th");
    cell.textContent = label;
    head.appendChild(cell);
  });
  table.appendChild(head);
  archive.data.forEach(function (item) {
    const row = document.createElement("tr");
    const punchedMonths = Array.isArray(item.months)
      ? item.months.map(function (punched, index) { return punched ? "شهر " + (index + 1) : ""; }).filter(Boolean).join("، ")
      : "";
    [item.name, item.sheet, item.row, punchedMonths].forEach(function (value) {
      const cell = document.createElement("td");
      cell.textContent = value === null || value === undefined ? "" : String(value);
      row.appendChild(cell);
    });
    table.appendChild(row);
  });
  wrap.appendChild(table);
  viewer.appendChild(wrap);
}

function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\t\r ]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function downloadYearArchive(archive) {
  try {
    const headers = ["year", "sheet", "row", "serial", "name"];
    for (let month = 1; month <= 12; month++) headers.push("month_" + month);
    const rows = [headers];
    archive.data.forEach(function (item) {
      const row = [archive.year, item.sheet, item.row, item.serial, item.name];
      for (let month = 0; month < 12; month++) {
        row.push(Array.isArray(item.months) && item.months[month] ? "punched" : "");
      }
      rows.push(row);
    });
    const csv = "\uFEFF" + rows.map(function (row) {
      return row.map(csvCell).join(",");
    }).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "tamween-archive-" + archive.year + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  } catch (error) {
    showToast(error.message || "تعذر تنزيل ملف CSV.", true);
  }
}

async function loadDashboard() {
  const res = await apiCall("getDashboard", { month: currentMonth });
  if (!res.success) { showToast(res.ar || "فشل تحميل لوحة التحكم", true); return; }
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

}

function metric(v, l) {
  return '<div class="metric"><div class="v">' + v + '</div><div class="l">' + l + "</div></div>";
}

function remainScreenOpened() {
  if (!remainPageBound) {
    document.getElementById("remainSheetSelect").addEventListener("change", renderRemainingPage);
    remainPageBound = true;
  }
  loadRemainingPage();
}

async function loadRemainingPage() {
  const box = document.getElementById("remainList");
  const select = document.getElementById("remainSheetSelect");
  const previousSheet = select.value || "all";
  box.innerHTML = '<div class="empty-state">جاري تحميل البيانات...</div>';
  const res = await apiCall("getDashboard", { month: currentMonth });
  if (!res.success) {
    const error = document.createElement("div");
    error.className = "empty-state";
    error.textContent = res.ar || "فشل تحميل قائمة المتبقي.";
    box.innerHTML = "";
    box.appendChild(error);
    showToast(res.ar || "فشل تحميل قائمة المتبقي.", true);
    return;
  }
  if (!Array.isArray(res.remainingBySheet) || !Array.isArray(res.sheets)) {
    box.innerHTML = '<div class="empty-state">بيانات قائمة المتبقي غير مكتملة.</div>';
    showToast("بيانات قائمة المتبقي غير مكتملة.", true);
    return;
  }
  remainingBySheet = res.remainingBySheet;
  select.innerHTML = "";
  const allOption = document.createElement("option");
  allOption.value = "all";
  allOption.textContent = "كل الشيتات";
  select.appendChild(allOption);
  res.sheets.forEach(function (sheet) {
    const option = document.createElement("option");
    option.value = sheet.sheet;
    option.textContent = sheet.sheet;
    select.appendChild(option);
  });
  select.value = res.sheets.some(function (sheet) { return sheet.sheet === previousSheet; })
    ? previousSheet
    : "all";
  renderRemainingPage();
}

function renderRemainingPage() {
  const selectedSheet = document.getElementById("remainSheetSelect").value || "all";
  const box = document.getElementById("remainList");
  const groups = remainingBySheet.filter(function (group) {
    return selectedSheet === "all" || group.sheet === selectedSheet;
  });
  box.innerHTML = "";
  if (!groups.length) {
    box.innerHTML = '<div class="empty-state">لا يوجد متبقٍ في هذا الشهر 🎉</div>';
    return;
  }
  groups.forEach(function (group) {
    group.names.forEach(function (person) {
      const row = document.createElement("div");
      row.className = "li";
      const name = document.createElement("span");
      name.textContent = person.name;
      const detail = document.createElement("span");
      detail.className = "muted";
      detail.textContent = group.sheet + " — صف " + person.row;
      row.appendChild(name);
      row.appendChild(detail);
      box.appendChild(row);
    });
  });
}
