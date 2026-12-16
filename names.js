/* names.js - names management: add / edit / archive / restore / replace */
let namesInitDone = false;
let sheetsList = [];
let sheetsLoaded = false;

function namesInit() {
  if (namesInitDone) return;
  if (!document.getElementById("addNameBtn") || !document.getElementById("addNameInput")) return;
  namesInitDone = true;
  document.getElementById("namesTabs").addEventListener("click", function (e) {
    const tab = e.target.closest(".tab");
    if (!tab) return;
    document.querySelectorAll("#namesTabs .tab").forEach(function (t) { t.classList.remove("active"); });
    tab.classList.add("active");
    ["add", "list", "archive", "replace"].forEach(function (id) {
      document.getElementById("tab-" + id).classList.toggle("hidden", id !== tab.dataset.tab);
    });
    if (tab.dataset.tab === "archive") renderArchiveList();
    if (tab.dataset.tab === "list") renderNamesList();
  });
  document.getElementById("addNameBtn").addEventListener("click", function () { doAddName(false); });
  document.getElementById("addNameInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      doAddName(false);
    }
  });
  document.getElementById("dupConfirm").addEventListener("click", function () { doAddName(true); });
  document.getElementById("dupCancel").addEventListener("click", hideDupWarning);
  document.getElementById("listSheetSelect").addEventListener("change", renderNamesList);
  document.getElementById("openSheetBtn").addEventListener("click", openSheetFile);
  document.getElementById("replaceBtn").addEventListener("click", askReplace);
  document.getElementById("replaceSheetSelect").addEventListener("change", fillReplaceSources);
}

function namesScreenOpened() { if (!sheetsLoaded) loadSheetsList(); }
function namesDataRefreshed() {
  if (!document.getElementById("tab-list").classList.contains("hidden")) renderNamesList();
}

async function loadSheetsList() {
  const res = await apiCall("getSheetsList");
  if (!res.success) { showToast(res.ar || "فشل جلب الشيتات", true); return; }
  sheetsList = res.sheets;
  sheetsLoaded = true;
  fillSelect("addSheetSelect", sheetsList);
  fillSelect("listSheetSelect", sheetsList);
  fillSelect("replaceSheetSelect", sheetsList);
  fillReplaceSources();
  renderNamesList();
}

function fillSelect(id, items) {
  const sel = document.getElementById(id);
  sel.innerHTML = "";
  items.forEach(function (s) {
    const o = document.createElement("option");
    o.value = s; o.textContent = s;
    sel.appendChild(o);
  });
}

function fillReplaceSources() {
  const sel = document.getElementById("replaceSourceSelect");
  const target = document.getElementById("replaceSheetSelect").value;
  sel.innerHTML = '<option value="template">قالب فارغ (تنسيق قياسي)</option>';
  sheetsList.forEach(function (s) {
    if (s === target) return;
    const o = document.createElement("option");
    o.value = s; o.textContent = "نسخ الأسماء من: " + s;
    sel.appendChild(o);
  });
}

function doAddName(confirmFlag) {
  const input = document.getElementById("addNameInput");
  const name = input.value.trim();
  if (!name) return;
  const sheet = document.getElementById("addSheetSelect").value;
  document.getElementById("listSheetSelect").value = sheet;
  const rows = allNames.filter(function (item) { return item.sheet === sheet; });
  const optimisticName = {
    sheet: sheet,
    name: name,
    row: rows.length ? Math.max.apply(null, rows.map(function (item) { return Number(item.row) || 0; })) + 1 : 1,
    serial: "",
    months: Array(12).fill(false),
    year: currentYear
  };
  allNames.push(optimisticName);
  hideDupWarning();
  renderNamesList();
  input.value = "";
  input.focus();
  showToast("تمت إضافة الاسم بنجاح");

  apiCall("addName", { sheet: sheet, name: name, confirm: !!confirmFlag }).then(function (res) {
    if (res.success) {
      if (res.row !== undefined) optimisticName.row = res.row;
      if (res.serial !== undefined) optimisticName.serial = res.serial;
      renderNamesList();
    } else {
      const index = allNames.indexOf(optimisticName);
      if (index !== -1) allNames.splice(index, 1);
      renderNamesList();
      if (res.error === "DUPLICATE_WARNING") {
        const w = document.getElementById("dupWarning");
        w.textContent = "⚠️ الاسم موجود بالفعل في: " + res.duplicates.map(function (d) { return d.name + " (شيت " + d.sheet + ")"; }).join("، ");
        w.classList.remove("hidden");
        document.getElementById("dupActions").classList.remove("hidden");
      } else {
        showToast(res.ar || "فشل الإضافة", true);
      }
    }
  }).catch(function () {
    const index = allNames.indexOf(optimisticName);
    if (index !== -1) allNames.splice(index, 1);
    renderNamesList();
    showToast("فشل الإضافة", true);
  });
}

function hideDupWarning() {
  document.getElementById("dupWarning").classList.add("hidden");
  document.getElementById("dupActions").classList.add("hidden");
}

function renderNamesList() {
  const box = document.getElementById("namesList");
  const sheet = document.getElementById("listSheetSelect").value;
  const rows = allNames.filter(function (n) { return n.sheet === sheet; })
                       .sort(function (a, b) { return a.row - b.row; });
  if (!rows.length) { box.innerHTML = '<div class="empty-state">لا توجد أسماء في هذا الشيت.</div>'; return; }
  box.innerHTML = "";
  rows.forEach(function (item) {
    const rowEl = document.createElement("div");
    rowEl.className = "name-row";
    rowEl.innerHTML = '<span class="serial"></span><span class="n"></span>' +
      (session.role === "owner"
        ? '<button class="icon-action edit-btn">تعديل</button><button class="icon-action danger archive-btn">أرشفة</button>' : "");
    rowEl.querySelector(".serial").textContent = item.serial || "";
    rowEl.querySelector(".n").textContent = item.name;
    if (session.role === "owner") {
      rowEl.querySelector(".edit-btn").addEventListener("click", function () { startEdit(rowEl, item); });
      rowEl.querySelector(".archive-btn").addEventListener("click", function () { askArchive(item); });
    }
    box.appendChild(rowEl);
  });
}

function startEdit(rowEl, item) {
  const nameSpan = rowEl.querySelector(".n");
  const input = document.createElement("input");
  input.className = "edit-input";
  input.value = item.name;
  input.maxLength = 100;
  nameSpan.replaceWith(input);
  const editBtn = rowEl.querySelector(".edit-btn");
  rowEl.querySelector(".archive-btn").style.display = "none";
  editBtn.textContent = "حفظ";
  editBtn.onclick = async function () {
    const val = input.value;
    const res = await apiCall("editName", { sheet: item.sheet, row: item.row, name: val });
    if (res.success) {
      showToast("تم تعديل الاسم"); loadNames(true);
    } else if (res.error === "DUPLICATE_WARNING") {
      confirmDialog("الاسم موجود بالفعل في: " + res.duplicates.map(function (d) { return d.name + " (" + d.sheet + ")"; }).join("، ") + " — هل تريد المتابعة؟",
        async function () {
          const r2 = await apiCall("editName", { sheet: item.sheet, row: item.row, name: val, confirm: true });
          showToast(r2.success ? "تم تعديل الاسم" : (r2.ar || "فشل التعديل"), !r2.success);
          loadNames(true);
        });
    } else {
      showToast(res.ar || "فشل التعديل", true);
    }
  };
}

function askArchive(item) {
  confirmDialog("سيتم نقل الاسم «" + item.name + "» إلى المحذوفات مع الاحتفاظ بكل بياناته ويمكن استرجاعه لاحقاً. متابعة؟",
    async function () {
      const res = await apiCall("archiveName", { sheet: item.sheet, row: item.row });
      showToast(res.success ? "تمت الأرشفة" : (res.ar || "فشلت الأرشفة"), !res.success);
      if (res.success) loadNames(true);
    }, "أرشفة");
}

async function renderArchiveList() {
  const box = document.getElementById("archiveList");
  box.innerHTML = '<div class="empty-state">جاري التحميل...</div>';
  const res = await apiCall("getArchived");
  if (!res.success) { box.innerHTML = '<div class="empty-state">' + (res.ar || "خطأ") + "</div>"; return; }
  if (!res.items.length) { box.innerHTML = '<div class="empty-state">لا توجد أسماء مؤرشفة.</div>'; return; }
  box.innerHTML = "";
  res.items.forEach(function (it) {
    const rowEl = document.createElement("div");
    rowEl.className = "name-row";
    rowEl.innerHTML = '<span class="n"></span><span class="serial"></span><button class="icon-action restore-btn">استرجاع</button>';
    rowEl.querySelector(".n").textContent = it.name;
    rowEl.querySelector(".serial").textContent = it.sheet;
    rowEl.querySelector(".restore-btn").addEventListener("click", function () {
      confirmDialog("سيتم إرجاع الاسم «" + it.name + "» إلى شيت " + it.sheet + " بكل علاماته السابقة.", async function () {
        const r = await apiCall("restoreName", { archiveRow: it.row });
        showToast(r.success ? "تم الاسترجاع" : (r.ar || "فشل الاسترجاع"), !r.success);
        if (r.success) { loadNames(true); renderArchiveList(); }
      }, "استرجاع");
    });
    box.appendChild(rowEl);
  });
}

function askReplace() {
  const sheet = document.getElementById("replaceSheetSelect").value;
  const source = document.getElementById("replaceSourceSelect").value;
  const hide = document.getElementById("hideArchiveCheck").checked;
  const srcLabel = source === "template" ? "قالب فارغ" : "نسخ الأسماء من " + source;
  confirmDialog(
    "سيتم أرشفة شيت «" + sheet + "» باسم «" + sheet + " - أرشيف بتاريخ اليوم» في آخر الملف" + (hide ? " (مخفي)" : "") +
    "، ثم إنشاء شيت جديد بنفس الاسم من: " + srcLabel + ". لن تُحذف أي بيانات نهائياً. هل أنت متأكد؟",
    async function () {
      const res = await apiCall("replaceSheet", { sheet: sheet, source: source, hideArchive: hide });
      if (res.success) {
        showToast("تم الاستبدال. نسخة الأرشيف: " + res.archive);
        sheetsLoaded = false;
        loadSheetsList();
        loadNames(true);
      } else {
        showToast(res.ar || "فشل الاستبدال", true);
        loadSheetsList();
      }
    }, "نعم، استبدال");
}

async function openSheetFile() {
  const res = await apiCall("getSheetUrl");
  if (res.success) window.open(res.url, "_blank");
  else showToast(res.ar || "تعذر جلب الرابط", true);
}
