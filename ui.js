let allNames = [];
let currentMonth = new Date().getMonth() + 1; 
let currentYear = new Date().getFullYear();
let isLoading = false;

const searchInput = document.getElementById('searchInput');
const resultsContainer = document.getElementById('resultsContainer');
const refreshBtn = document.getElementById('refreshBtn');
const monthSelector = document.getElementById('monthSelector');
const yearWarning = document.getElementById('yearWarning');
const toast = document.getElementById('toast');

document.addEventListener('DOMContentLoaded', () => {
    setupMonthSelector();
    loadNames();
    searchInput.addEventListener('input', handleSearch);
    refreshBtn.addEventListener('click', () => {
        refreshBtn.querySelector('svg').style.animation = 'spin 1s linear infinite';
        loadNames().finally(() => {
            refreshBtn.querySelector('svg').style.animation = '';
        });
    });
});

function setupMonthSelector() {
    monthSelector.innerHTML = '';
    for (let i = 1; i <= 12; i++) {
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = `شهر ${i}`;
        if (i === currentMonth) opt.selected = true;
        monthSelector.appendChild(opt);
    }
    monthSelector.addEventListener('change', (e) => {
        currentMonth = parseInt(e.target.value);
        handleSearch(); 
    });
}

async function loadNames() {
    resultsContainer.innerHTML = '<div class="empty-state">جاري تحميل البيانات...</div>';
    const res = await apiCall('getNames');
    if (res.success) {
        allNames = res.data;
        checkYearConsistency();
        if (searchInput.value.trim().length >= 2) handleSearch();
        else resultsContainer.innerHTML = '<div class="empty-state">ابدأ بكتابة حرفين على الأقل للبحث...</div>';
    } else {
        resultsContainer.innerHTML = `<div class="empty-state" style="color: var(--error);">خطأ: ${res.error}</div>`;
        showToast("فشل تحميل البيانات", true);
    }
}

function checkYearConsistency() {
    if (allNames.length === 0) return;
    const fileYear = allNames[0].year;
    if (fileYear && parseInt(fileYear) !== currentYear) {
        yearWarning.classList.remove('hidden');
        yearWarning.textContent = `⚠️ الملف الخاص بسنة ${fileYear}. يرجى اختيار الشهر يدوياً.`;
    } else {
        yearWarning.classList.add('hidden');
    }
}

function normalizeArabic(text) {
    if (!text) return "";
    return text
        .replace(/[\u064B-\u065F\u0670]/g, "") 
        .replace(/[\u0640]/g, "") 
        .replace(/[أإآ]/g, "ا")
        .replace(/ؤ/g, "و")
        .replace(/ئ/g, "ي")
        .replace(/ة/g, "ه")
        .replace(/ى/g, "ي")
        .replace(/\s+/g, " ")
        .trim();
}

function flexibleSearch(query, text) {
    const cleanQuery = normalizeArabic(query).toLowerCase();
    const cleanText = normalizeArabic(text).toLowerCase();
    if (cleanText.includes(cleanQuery)) return true;
    const vowelLessQuery = cleanQuery.replace(/[اويى]/g, "");
    const vowelLessText = cleanText.replace(/[اويى]/g, "");
    return vowelLessText.includes(vowelLessQuery);
}

function handleSearch() {
    const query = searchInput.value.trim();
    if (query.length < 2) {
        resultsContainer.innerHTML = '<div class="empty-state">ابدأ بكتابة حرفين على الأقل للبحث...</div>';
        return;
    }
    const results = allNames.filter(item => flexibleSearch(query, item.name));
    renderResults(results);
}

function renderResults(results) {
    if (results.length === 0) {
        resultsContainer.innerHTML = '<div class="empty-state">لا توجد نتائج مطابقة.</div>';
        return;
    }
    resultsContainer.innerHTML = '';
    results.forEach(item => {
        const isPunched = item.months[currentMonth - 1];
        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = `
            <div class="card-header">
                <div class="card-name">${item.name}</div>
                <div class="card-badge">${item.sheet}</div>
            </div>
            <div class="card-footer">
                <div class="card-status">الشهر الحالي: ${isPunched ? '<span class="status-mark">√ مضروب</span>' : 'غير مضروب'}</div>
                <div class="action-area">${renderActionButton(item, isPunched)}</div>
            </div>
        `;
        resultsContainer.appendChild(card);
    });
}

function renderActionButton(item, isPunched) {
    if (isPunched) {
        return `
            <button class="btn btn-success" disabled>تم الضرب ✓</button>
            <button class="btn btn-undo undo-btn" data-sheet="${item.sheet}" data-row="${item.row}" data-month="${currentMonth}">تراجع</button>
        `;
    } else {
        return `<button class="btn btn-primary punch-btn" data-sheet="${item.sheet}" data-row="${item.row}" data-month="${currentMonth}">ضرب البطاقة</button>`;
    }
}

resultsContainer.addEventListener('click', async (e) => {
    const punchBtn = e.target.closest('.punch-btn');
    const undoBtn = e.target.closest('.undo-btn');
    if (punchBtn && !isLoading) await handlePunch(punchBtn);
    else if (undoBtn && !isLoading) await handleUndo(undoBtn);
});

async function handlePunch(btn) {
    const sheet = btn.dataset.sheet;
    const row = parseInt(btn.dataset.row);
    const month = parseInt(btn.dataset.month);
    isLoading = true;
    btn.innerHTML = '<div class="spinner"></div> جاري الضرب...';
    btn.disabled = true;

    const res = await apiCall('markCard', { sheet, row, month });
    if (res.success) {
        const item = allNames.find(n => n.sheet === sheet && n.row === row);
        if (item) item.months[month - 1] = true;
        const card = btn.closest('.card');
        card.querySelector('.card-footer').innerHTML = `
            <div class="card-status">الشهر الحالي: <span class="status-mark">√ مضروب</span></div>
            <div class="action-area">
                <button class="btn btn-success" disabled>تم الضرب ✓</button>
                <button class="btn btn-undo undo-btn" data-sheet="${sheet}" data-row="${row}" data-month="${month}">تراجع</button>
            </div>`;
        showToast("تم ضرب البطاقة بنجاح!");
    } else {
        btn.innerHTML = 'ضرب البطاقة';
        btn.disabled = false;
        if (res.error === "already punched") {
            showToast("البطاقة مضروبة مسبقاً!", true);
            await loadNames(); handleSearch();
        } else {
            showToast(res.error || "حدث خطأ", true);
        }
    }
    isLoading = false;
}

async function handleUndo(btn) {
    const sheet = btn.dataset.sheet;
    const row = parseInt(btn.dataset.row);
    const month = parseInt(btn.dataset.month);
    isLoading = true;
    btn.innerHTML = '<div class="spinner"></div>';
    btn.disabled = true;
    const res = await apiCall('undoCard', { sheet, row, month });
    if (res.success) {
        const item = allNames.find(n => n.sheet === sheet && n.row === row);
        if (item) item.months[month - 1] = false;
        const card = btn.closest('.card');
        card.querySelector('.card-footer').innerHTML = `
            <div class="card-status">الشهر الحالي: غير مضروب</div>
            <div class="action-area">
                <button class="btn btn-primary punch-btn" data-sheet="${sheet}" data-row="${row}" data-month="${month}">ضرب البطاقة</button>
            </div>`;
        showToast("تم التراجع بنجاح");
    } else {
        btn.innerHTML = 'تراجع';
        btn.disabled = false;
        showToast(res.error || "فشل التراجع", true);
    }
    isLoading = false;
}

function showToast(message, isError = false) {
    toast.textContent = message;
    toast.style.background = isError ? 'var(--error)' : 'var(--text-primary)';
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3000);
}