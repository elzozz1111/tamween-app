/* names.js - names management: add / edit / archive / restore / replace */
let namesInitDone = false;
let sheetsList = [];
let sheetsLoaded = false;
let editingNameItem = null;
let movingNameItem = null;
let namesRenderLimit = 100;
let namesSearchTimer = 0;
let archivedNameItems = [];
let isNameEditSaving = false;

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
  document.getElementById("listSheetSelect").addEventListener("change", function () {
    namesRenderLimit = 100;
    renderNamesList();
  });
  document.getElementById("namesSearchInput").addEventListener("input", function () {
    clearTimeout(namesSearchTimer);
    namesRenderLimit = 100;
    namesSearchTimer = setTimeout(renderNamesList, 90);
  });
  document.getElementById("clearNamesSearch").addEventListener("click", function () {
    const input = document.getElementById("namesSearchInput");
    input.value = "";
    namesRenderLimit = 100;
    input.focus();
    renderNamesList();
  });
  document.getElementById("namesEditForm").addEventListener("submit", saveEditedName);
  document.getElementById("namesEditForm").addEventListener("keydown", function (event) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) saveEditedName({ preventDefault: function () {} });
  });
  document.getElementById("archiveSearchInput").addEventListener("input", renderArchivedNameItems);
  document.getElementById("namesEditCancel").addEventListener("click", closeNamesEdit);
  document.getElementById("namesEditPasswordToggle").addEventListener("click", toggleNamesEditPassword);
  document.getElementById("namesMoveForm").addEventListener("submit", confirmNamesMove);
  document.getElementById("namesMoveCancel").addEventListener("click", closeNamesMove);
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
  fillSelect("listSheetSelect", sheetsList, true);
  fillSelect("replaceSheetSelect", sheetsList);
  fillReplaceSources();
  renderNamesList();
}

function fillSelect(id, items, includeAll) {
  const sel = document.getElementById(id);
  sel.innerHTML = "";
  if (includeAll) {
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "\u0643\u0644 \u0627\u0644\u0634\u064a\u062a\u0627\u062a";
    sel.appendChild(all);
  }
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
    cardMembers: "",
    cardPassword: "",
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
  const query = document.getElementById("namesSearchInput").value.trim();
  const rows = allNames.filter(function (n) {
    return (!sheet || n.sheet === sheet) && (!query || flexibleSearch(query, n.name));
  }).sort(function (a, b) {
    if (sheet) return a.row - b.row;
    return String(a.sheet).localeCompare(String(b.sheet), "ar") || a.row - b.row;
  });
  if (!rows.length) {
    const emptyMessage = query
      ? "\u0644\u0627 \u062a\u0648\u062c\u062f \u0623\u0633\u0645\u0627\u0621 \u0645\u0637\u0627\u0628\u0642\u0629."
      : (sheet ? "\u0644\u0627 \u062a\u0648\u062c\u062f \u0623\u0633\u0645\u0627\u0621 \u0641\u064a \u0647\u0630\u0627 \u0627\u0644\u0634\u064a\u062a." : "\u0644\u0627 \u062a\u0648\u062c\u062f \u0623\u0633\u0645\u0627\u0621 \u0641\u064a \u0627\u0644\u0634\u064a\u062a\u0627\u062a.");
    box.innerHTML = '<div class="empty-state">' + emptyMessage + "</div>";
    return;
  }
  const visibleRows = rows.slice(0, namesRenderLimit);
  const fragment = document.createDocumentFragment();
  visibleRows.forEach(function (item) {
    const rowEl = document.createElement("div");
    rowEl.className = "name-row";
    rowEl.innerHTML = '<span class="serial"></span><span class="n"></span><span class="sheet-label"></span>' +
      (session.role === "owner"
        ? '<button class="icon-action edit-btn">\u062a\u0639\u062f\u064a\u0644</button><button class="icon-action move-btn">\u0646\u0642\u0644</button><button class="icon-action danger archive-btn">\u0623\u0631\u0634\u0641\u0629</button>' : "");
    rowEl.querySelector(".serial").textContent = item.serial || "";
    rowEl.querySelector(".n").textContent = item.name;
    rowEl.querySelector(".sheet-label").textContent = sheet ? "" : (item.sheet || "");
    rowEl.querySelector(".sheet-label").classList.toggle("hidden", !!sheet);
    rowEl.appendChild(createCardDataDetails(item, true));
    if (session.role === "owner") {
      rowEl.querySelector(".edit-btn").addEventListener("click", function () { startEdit(item); });
      rowEl.querySelector(".move-btn").addEventListener("click", function () { startMove(item); });
      rowEl.querySelector(".archive-btn").addEventListener("click", function () { askArchive(item); });
    }
    fragment.appendChild(rowEl);
  });
  box.replaceChildren(fragment);
  if (rows.length > visibleRows.length) {
    const more = document.createElement("button");
    more.type = "button";
    more.className = "btn btn-outline names-more";
    more.textContent = "\u0639\u0631\u0636 \u0627\u0644\u0645\u0632\u064a\u062f (" + visibleRows.length + " / " + rows.length + ")";
    more.addEventListener("click", function () {
      namesRenderLimit += 100;
      renderNamesList();
    });
    box.appendChild(more);
  }
}

function startEdit(item) {
  editingNameItem = item;
  document.getElementById("namesEditName").value = item.name || "";
  document.getElementById("namesEditNotes").value = item.notes || item.note || "";
  document.getElementById("namesEditCardMembers").value = item.cardMembers === null || item.cardMembers === undefined
    ? ""
    : item.cardMembers;
  document.getElementById("namesEditCardPassword").value = item.cardPassword || "";
  document.getElementById("namesEditCardPassword").type = "password";
  document.getElementById("namesEditPasswordToggle").textContent = "👁";
  document.getElementById("namesEditPasswordToggle").setAttribute("aria-label", "إظهار كلمة السر");
  document.getElementById("namesEditSheet").value = item.sheet || "";
  document.getElementById("namesEditModal").classList.remove("hidden");
  const passwordInput = document.getElementById("namesEditCardPassword");
  passwordInput.focus();
  passwordInput.select();
}

function toggleNamesEditPassword() {
  const input = document.getElementById("namesEditCardPassword");
  const toggle = document.getElementById("namesEditPasswordToggle");
  const visible = input.type === "password";
  input.type = visible ? "text" : "password";
  toggle.textContent = visible ? "🙈" : "👁";
  toggle.setAttribute("aria-label", visible ? "إخفاء كلمة السر" : "إظهار كلمة السر");
  toggle.setAttribute("aria-pressed", String(visible));
}

function closeNamesEdit() {
  document.getElementById("namesEditModal").classList.add("hidden");
  editingNameItem = null;
}

async function saveEditedName(event) {
  event.preventDefault();
  if (!editingNameItem || isNameEditSaving) return;
  const item = editingNameItem;
  const name = document.getElementById("namesEditName").value.trim();
  const notes = document.getElementById("namesEditNotes").value.trim();
  const cardMembers = document.getElementById("namesEditCardMembers").value.trim();
  const cardPassword = document.getElementById("namesEditCardPassword").value;
  if (!name) {
    showToast("يرجى إدخال الاسم", true);
    return;
  }
  if (cardMembers && !/^[1-9]\d*$/.test(cardMembers)) {
    showToast("أدخل عدد أفراد صحيحاً أكبر من صفر.", true);
    return;
  }
  await submitNameEdit(item, name, notes, cardMembers, cardPassword, false);
}

async function submitNameEdit(item, name, notes, cardMembers, cardPassword, confirm) {
  if (isNameEditSaving) return;
  isNameEditSaving = true;
  document.getElementById("namesEditModal").classList.add("hidden");
  showToast("جاري حفظ التعديل...");
  const res = await apiCall("editName", {
    sheet: item.sheet,
    row: item.row,
    name: name,
    notes: notes,
    cardMembers: cardMembers,
    cardPassword: cardPassword,
    confirm: confirm
  });
  isNameEditSaving = false;
  if (res.success) {
    Object.assign(item, { name: name, notes: notes, cardMembers: cardMembers, cardPassword: cardPassword });
    editingNameItem = null;
    renderNamesList();
    showToast("تم تعديل الاسم والبيانات");
    loadNames(true).then(function (loaded) { if (loaded) renderNamesList(); });
    return;
  }
  if (res.error === "DUPLICATE_WARNING" && !confirm) {
    document.getElementById("namesEditModal").classList.remove("hidden");
    confirmDialog("الاسم موجود بالفعل. هل تريد المتابعة؟", function () {
      submitNameEdit(item, name, notes, cardMembers, cardPassword, true);
    });
    return;
  }
  document.getElementById("namesEditModal").classList.remove("hidden");
  showToast(res.ar || "فشل التعديل", true);
}

function startMove(item) {
  movingNameItem = item;
  const destination = document.getElementById("namesMoveDestination");
  destination.innerHTML = "";
  sheetsList.forEach(function (sheet) {
    if (sheet === item.sheet) return;
    const option = document.createElement("option");
    option.value = sheet;
    option.textContent = sheet;
    destination.appendChild(option);
  });
  if (!destination.options.length) {
    showToast("لا توجد شيتات أخرى للنقل إليها.", true);
    movingNameItem = null;
    return;
  }
  document.getElementById("namesMoveModal").classList.remove("hidden");
}

function closeNamesMove() {
  document.getElementById("namesMoveModal").classList.add("hidden");
  movingNameItem = null;
}

function confirmNamesMove(event) {
  event.preventDefault();
  if (!movingNameItem) return;
  const item = movingNameItem;
  const destination = document.getElementById("namesMoveDestination").value;
  closeNamesMove();
  confirmDialog("هل تريد نقل " + item.name + " من " + item.sheet + " إلى " + destination + "؟", function () {
    submitNamesMove(item, destination, false);
  });
}

async function submitNamesMove(item, destination, allowDuplicate) {
  const personId = item.serial || item.id;
  if (!personId) {
    showToast("لا يمكن نقل هذا السجل لعدم وجود رقم مسلسل أو معرّف.", true);
    return;
  }
  const res = await apiCall("movePerson", {
    sourceSheet: item.sheet,
    destinationSheet: destination,
    personId: personId,
    allowDuplicate: allowDuplicate
  });
  if (res.success) {
    if (await loadNames(true)) {
      renderNamesList();
      showToast("تم نقل الاسم بنجاح");
    }
    else showToast("تم النقل، لكن تعذر تحديث القائمة.", true);
    return;
  }
  if ((res.error === "DUPLICATE_WARNING" || res.error === "duplicate") && !allowDuplicate) {
    confirmDialog("يوجد اسم مطابق في الشيت الوجهة. هل تريد النقل رغم التكرار؟", function () {
      submitNamesMove(item, destination, true);
    }, "نقل رغم التكرار");
    return;
  }
  showToast(res.ar || "فشل نقل الاسم", true);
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
  box.innerHTML = '<div class="empty-state">\u062c\u0627\u0631\u064a \u0627\u0644\u062a\u062d\u0645\u064a\u0644...</div>';
  const res = await apiCall("getArchived");
  if (!res.success) { box.innerHTML = '<div class="empty-state">' + (res.ar || "\u062e\u0637\u0623") + "</div>"; return; }
  archivedNameItems = res.items || [];
  renderArchivedNameItems();
}

function renderArchivedNameItems() {
  const box = document.getElementById("archiveList");
  if (!box) return;
  const query = document.getElementById("archiveSearchInput").value.trim();
  const items = archivedNameItems.filter(function (item) {
    return !query || flexibleSearch(query, item.name || "");
  });
  if (!items.length) {
    box.innerHTML = '<div class="empty-state">' + (query ? "\u0644\u0627 \u062a\u0648\u062c\u062f \u0623\u0633\u0645\u0627\u0621 \u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0628\u062d\u062b." : "\u0644\u0627 \u062a\u0648\u062c\u062f \u0623\u0633\u0645\u0627\u0621 \u0645\u0624\u0631\u0634\u0641\u0629.") + "</div>";
    return;
  }
  box.innerHTML = "";
  const nameCounts = Object.create(null);
  archivedNameItems.forEach(function (item) {
    const key = normalizeArabic(item.name || "").toLowerCase();
    if (key) nameCounts[key] = (nameCounts[key] || 0) + 1;
  });
  items.forEach(function (item) {
    const rowEl = document.createElement("div");
    rowEl.className = "name-row";
    rowEl.innerHTML = '<span class="n"></span><span class="serial"></span><span class="archive-duplicate hidden">\u0645\u0643\u0631\u0631</span><button class="icon-action restore-btn">\u0627\u0633\u062a\u0631\u062c\u0627\u0639</button><button class="icon-action danger archive-delete-btn">\u062d\u0630\u0641</button>';
    rowEl.querySelector(".n").textContent = item.name || "";
    rowEl.querySelector(".serial").textContent = item.sheet || "";
    const key = normalizeArabic(item.name || "").toLowerCase();
    rowEl.querySelector(".archive-duplicate").classList.toggle("hidden", (nameCounts[key] || 0) < 2);
    rowEl.querySelector(".restore-btn").addEventListener("click", function () {
      confirmDialog("\u0633\u064a\u062a\u0645 \u0625\u0631\u062c\u0627\u0639 \u0627\u0644\u0627\u0633\u0645 \u00ab" + item.name + "\u00bb \u0625\u0644\u0649 \u0634\u064a\u062a " + item.sheet + " \u0628\u0643\u0644 \u0639\u0644\u0627\u0645\u0627\u062a\u0647 \u0627\u0644\u0633\u0627\u0628\u0642\u0629.", async function () {
        const result = await apiCall("restoreName", { archiveRow: item.row });
        showToast(result.success ? "\u062a\u0645 \u0627\u0644\u0627\u0633\u062a\u0631\u062c\u0627\u0639" : (result.ar || "\u0641\u0634\u0644 \u0627\u0644\u0627\u0633\u062a\u0631\u062c\u0627\u0639"), !result.success);
        if (result.success) {
          loadNames(true);
          renderArchiveList();
        }
      }, "\u0627\u0633\u062a\u0631\u062c\u0627\u0639");
    });
    rowEl.querySelector(".archive-delete-btn").addEventListener("click", function () {
      confirmDialog("\u062d\u0630\u0641 \u00ab" + item.name + "\u00bb \u0646\u0647\u0627\u0626\u064a\u0627\u064b \u0645\u0646 \u0627\u0644\u0645\u062d\u0630\u0648\u0641\u0627\u062a\u061f \u0644\u0627 \u064a\u0645\u0643\u0646 \u0627\u0644\u062a\u0631\u0627\u062c\u0639 \u0639\u0646 \u0627\u0644\u062d\u0630\u0641.", async function () {
        const result = await apiCall("deleteArchived", { archiveRow: item.row });
        if (!result.success) {
          showToast(result.ar || "\u062a\u0639\u0630\u0631 \u0627\u0644\u062d\u0630\u0641", true);
          return;
        }
        renderArchiveList();
        showToast("\u062a\u0645 \u0627\u0644\u062d\u0630\u0641 \u0646\u0647\u0627\u0626\u064a\u0627\u064b \u0645\u0646 \u0627\u0644\u0645\u062d\u0630\u0648\u0641\u0627\u062a");
      }, "\u062d\u0630\u0641 \u0646\u0647\u0627\u0626\u064a");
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
