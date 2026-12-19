/* year-archive-page.js - read-only archive browser */
let archivePageBound = false;
let archivePageEntries = [];
let selectedArchivePageEntry = null;
let selectedArchivePageData = [];
let selectedArchiveSheetName = "";

function archiveScreenOpened() {
  bindArchivePage();
  loadArchivePage();
}

function bindArchivePage() {
  if (archivePageBound) return;
  archivePageBound = true;
  document.getElementById("yearArchiveCards").addEventListener("click", function (event) {
    const button = event.target.closest("button[data-archive-index]");
    if (!button) return;
    openArchivePageEntry(archivePageEntries[Number(button.dataset.archiveIndex)]);
  });
  document.getElementById("archiveSheetSelect").addEventListener("change", function (event) {
    selectedArchiveSheetName = event.target.value;
    renderSelectedArchivePage();
  });
  document.getElementById("archiveSearchInput").addEventListener("input", renderSelectedArchivePage);
  document.getElementById("archiveExportBtn").addEventListener("click", exportSelectedArchivePage);
  document.getElementById("archivePrintBtn").addEventListener("click", printSelectedArchivePage);
}

async function loadArchivePage() {
  const cards = document.getElementById("yearArchiveCards");
  const status = document.getElementById("archiveSourceStatus");
  cards.innerHTML = '<div class="empty-state">جاري تحميل الأرشيف...</div>';
  status.textContent = "";
  archivePageEntries = [];

  let localArchives = [];
  let localError = "";
  try {
    localArchives = readYearArchives();
  } catch (error) {
    localError = error.message || "تعذر قراءة الأرشيف المحلي.";
  }

  let sheetNames = [];
  let sheetError = "";
  const sheetsResult = await apiCall("getSheetsList");
  if (sheetsResult.success && Array.isArray(sheetsResult.sheets)) {
    sheetNames = sheetsResult.sheets.filter(function (name) {
      return typeof name === "string" && isArchiveSheetName(name);
    });
  } else {
    sheetError = sheetsResult.ar || "تعذر قراءة أسماء الشيتات.";
  }

  localArchives.forEach(function (archive) {
    archivePageEntries.push({
      type: "local",
      year: Number(archive.year),
      label: "أرشيف " + archive.year,
      detail: "نسخة محلية",
      data: archive.data
    });
  });
  sheetNames.forEach(function (sheetName) {
    const yearMatch = sheetName.match(/\d{4}/);
    archivePageEntries.push({
      type: "sheet",
      year: yearMatch ? Number(yearMatch[0]) : null,
      label: sheetName,
      detail: "Google Sheets",
      sheet: sheetName
    });
  });

  if (localError || sheetError) {
    status.textContent = [localError, sheetError].filter(Boolean).join(" ");
    status.classList.add("is-error");
  } else {
    status.textContent = "";
    status.classList.remove("is-error");
  }

  renderArchivePageCards();
}

function isArchiveSheetName(name) {
  return /أرشيف|الأرشيف|ارشيف|archive|نسخة\s*احتياطية/i.test(name);
}

function renderArchivePageCards() {
  const cards = document.getElementById("yearArchiveCards");
  cards.innerHTML = "";
  archivePageEntries.sort(function (a, b) {
    return (b.year || 0) - (a.year || 0) || a.label.localeCompare(b.label, "ar");
  });

  if (!archivePageEntries.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = document.getElementById("archiveSourceStatus").textContent
      ? "تعذر التحقق من الأرشيف حالياً. حاول مرة أخرى عند توفر الاتصال."
      : "لا يوجد أرشيف بعد، سيظهر هنا عند انتهاء السنة الحالية";
    cards.appendChild(empty);
    return;
  }

  archivePageEntries.forEach(function (entry, index) {
    const card = document.createElement("article");
    card.className = "archive-entry-card";
    const title = document.createElement("h3");
    title.textContent = entry.label;
    const source = document.createElement("span");
    source.className = "archive-entry-source";
    source.textContent = entry.detail;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-primary";
    button.dataset.archiveIndex = String(index);
    button.textContent = "عرض";
    card.appendChild(title);
    card.appendChild(source);
    card.appendChild(button);
    cards.appendChild(card);
  });
}

async function openArchivePageEntry(entry) {
  if (!entry) return;
  selectedArchivePageEntry = entry;
  selectedArchivePageData = [];
  selectedArchiveSheetName = "";
  document.getElementById("archiveSelectedTitle").textContent = entry.label;
  document.getElementById("archiveSheetSelect").innerHTML = "";
  document.getElementById("archiveSearchInput").value = "";
  document.getElementById("archiveViewerStatus").textContent = "";
  document.getElementById("archiveViewerStatus").classList.remove("is-error");
  document.getElementById("archiveTableWrap").classList.add("hidden");
  document.getElementById("archiveTableEmpty").classList.add("hidden");
  document.getElementById("yearArchivePageViewer").classList.remove("hidden");

  if (entry.type === "local") {
    selectedArchivePageData = entry.data;
  } else {
    document.getElementById("archiveViewerStatus").textContent = "جاري تحميل بيانات الأرشيف...";
    const cachedRows = allNames.filter(function (item) { return item.sheet === entry.sheet; });
    let loadError = "";
    try {
      const result = await apiCall("getNames", { sheet: entry.sheet });
      if (!result.success) {
        loadError = result.ar || "تعذر تحميل بيانات الشيت المؤرشف.";
      } else if (Array.isArray(result.data)) {
        selectedArchivePageData = result.data.filter(function (item) { return item.sheet === entry.sheet; });
      }
    } catch (error) {
      loadError = error.message || "تعذر تحميل بيانات الأرشيف.";
    }
    if (!selectedArchivePageData.length && cachedRows.length) {
      selectedArchivePageData = cachedRows;
    }
    if (!selectedArchivePageData.length) {
      const message = loadError || "تم العثور على التبويب، لكن واجهة البيانات الحالية لا تتيح قراءة صفوفه داخل التطبيق.";
      const viewerStatus = document.getElementById("archiveViewerStatus");
      viewerStatus.textContent = message;
      viewerStatus.classList.add("is-error");
      document.getElementById("archiveTableEmpty").textContent = message;
      document.getElementById("archiveTableEmpty").classList.remove("hidden");
      return;
    }
  }

  document.getElementById("archiveViewerStatus").textContent = "";
  populateArchiveSheetSelect();
  renderSelectedArchivePage();
}

function archiveSheetName(item) {
  return String(item.sheet || "غير محدد");
}

function populateArchiveSheetSelect() {
  const select = document.getElementById("archiveSheetSelect");
  const sheetNames = [];
  selectedArchivePageData.forEach(function (item) {
    const sheet = archiveSheetName(item);
    if (sheetNames.indexOf(sheet) === -1) sheetNames.push(sheet);
  });
  sheetNames.forEach(function (sheet) {
    const option = document.createElement("option");
    option.value = sheet;
    option.textContent = sheet;
    select.appendChild(option);
  });
  selectedArchiveSheetName = sheetNames.indexOf(selectedArchivePageEntry.sheet) !== -1
    ? selectedArchivePageEntry.sheet
    : (sheetNames[0] || "");
  select.value = selectedArchiveSheetName;
}

function archiveMonthDisplayValue(value) {
  if (value === true || value === 1 || value === "1") return "✓";
  if (value === false || value === null || value === undefined || value === "") return "";
  return String(value);
}

function renderSelectedArchivePage() {
  if (!selectedArchivePageEntry) return;
  const query = document.getElementById("archiveSearchInput").value.trim().toLocaleLowerCase();
  const rows = selectedArchivePageData.filter(function (item) {
    return archiveSheetName(item) === selectedArchiveSheetName &&
      (!query || String(item.name || "").toLocaleLowerCase().includes(query));
  });
  const table = document.getElementById("archivePageTable");
  const empty = document.getElementById("archiveTableEmpty");
  const wrap = document.getElementById("archiveTableWrap");
  document.getElementById("archiveSelectedTitle").textContent =
    selectedArchivePageEntry.label + (selectedArchiveSheetName ? " — " + selectedArchiveSheetName : "");
  table.innerHTML = "";

  if (!rows.length) {
    wrap.classList.add("hidden");
    empty.textContent = query ? "لا توجد أسماء مطابقة في هذا الأرشيف." : "لا توجد بيانات في هذا الأرشيف.";
    empty.classList.remove("hidden");
    return;
  }

  const header = document.createElement("tr");
  ["المسلسل", "الاسم"].concat(Array.from({ length: 12 }, function (_, index) {
    return "شهر " + (index + 1);
  }), ["السنة", "ملاحظات"]).forEach(function (label) {
    const cell = document.createElement("th");
    cell.textContent = label;
    header.appendChild(cell);
  });
  table.appendChild(header);

  rows.forEach(function (item) {
    const months = Array.isArray(item.months) ? item.months : [];
    const row = document.createElement("tr");
    const values = [item.serial || "", item.name || ""];
    for (let month = 0; month < 12; month++) {
      values.push(archiveMonthDisplayValue(months[month]));
    }
    values.push(item.year || "", item.notes || item.note || "");
    values.forEach(function (value) {
      const cell = document.createElement("td");
      cell.textContent = value === null || value === undefined ? "" : String(value);
      row.appendChild(cell);
    });
    table.appendChild(row);
  });

  empty.classList.add("hidden");
  wrap.classList.remove("hidden");
}

function exportSelectedArchivePage() {
  if (!selectedArchivePageEntry || !selectedArchivePageData.length || !selectedArchiveSheetName) return;
  try {
    const headers = ["المسلسل", "الاسم"].concat(Array.from({ length: 12 }, function (_, index) {
      return "شهر " + (index + 1);
    }), ["السنة", "ملاحظات"]);
    const rows = [headers];
    selectedArchivePageData.filter(function (item) {
      return archiveSheetName(item) === selectedArchiveSheetName;
    }).forEach(function (item) {
      const months = Array.isArray(item.months) ? item.months : [];
      const row = [item.serial || "", item.name || ""];
      for (let month = 0; month < 12; month++) {
        row.push(archiveMonthDisplayValue(months[month]));
      }
      row.push(item.year || "", item.notes || item.note || "");
      rows.push(row);
    });
    const csv = "\uFEFF" + rows.map(function (row) {
      return row.map(csvCell).join(",");
    }).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    const sheetFileName = selectedArchiveSheetName.replace(/[\\/:*?"<>|]/g, "-");
    link.download = "tamween-archive-" + (selectedArchivePageEntry.year || "sheet") + "-" + sheetFileName + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  } catch (error) {
    showToast(error.message || "تعذر تصدير الأرشيف.", true);
  }
}

function printSelectedArchivePage() {
  if (!selectedArchivePageEntry || !selectedArchivePageData.length) return;
  function clearPrintMode() {
    document.body.classList.remove("printing-year-archive");
  }
  document.body.classList.add("printing-year-archive");
  window.addEventListener("afterprint", clearPrintMode, { once: true });
  window.print();
  setTimeout(clearPrintMode, 1000);
}
