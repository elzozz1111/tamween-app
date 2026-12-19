/*
 * Names feature API for Google Apps Script.
 *
 * Add this file to the existing Apps Script project, then route the names
 * actions from its current doGet/doPost to NamesFeatureAPI.doGet(e) /
 * NamesFeatureAPI.doPost(e). Do not replace the existing entrypoints: they
 * also serve the app's other sections.
 *
 * In the existing POST router, delegate only these action names:
 *   if (["getSheetsList", "getNames", "searchNames", "editName", "movePerson"]
 *       .indexOf(payload.action) !== -1) return NamesFeatureAPI.doPost(e);
 * Keep the existing route for every other action.
 *
 * Script properties required:
 *   SPREADSHEET_ID  - spreadsheet ID (optional for a container-bound script)
 *   ALLOWED_EMAILS  - comma-separated registered user emails
 *   OWNER_EMAILS    - comma-separated owner emails
 *
 * Sheet headers must identify serial/id, name, each of the 12 months, year,
 * and notes. Header aliases are listed in getHeaderAliases_().
 */
var NamesFeatureAPI = (function () {
var NAMES_API_CONFIG_ = {
  googleClientId: "1067892431392-r2099fod05og58850uao5s6397l3qd2f.apps.googleusercontent.com"
};

function namesFeatureDoGet_(e) {
  var params = e && e.parameter ? e.parameter : {};
  if (!params.action) return jsonOutput_({ ok: true, success: true, message: "Names API ready" });
  return jsonOutput_(routeNamesAction_(params));
}

function namesFeatureDoPost_(e) {
  var payload = {};
  try {
    payload = JSON.parse(e && e.postData && e.postData.contents ? e.postData.contents : "{}");
    return jsonOutput_(routeNamesAction_(payload));
  } catch (error) {
    return jsonOutput_({
      ok: false,
      success: false,
      error: "SERVER_ERROR",
      ar: error && error.message ? error.message : "حدث خطأ في الخادم."
    });
  }
}

function routeNamesAction_(payload) {
  try {
    var action = String(payload.action || "");
    if (action === "getSheetsList" || action === "getNames" || action === "searchNames") {
      requireAllowedUser_(payload.idToken);
    } else if (action === "editName" || action === "movePerson") {
      requireOwner_(payload.idToken);
    } else {
      return apiError_("UNKNOWN_ACTION", "هذا الإجراء غير مدعوم في مسارات الأسماء.");
    }

    if (action === "getSheetsList") return getSheetsList_();
    if (action === "getNames") return getNames_(payload.sheet);
    if (action === "searchNames") return searchNames_(payload.query || payload.name || "");
    if (action === "editName") return editName_(payload);
    if (action === "movePerson") {
      return movePerson(payload.sourceSheet, payload.destinationSheet, payload.personId, payload.allowDuplicate);
    }
  } catch (error) {
    return apiError_("SERVER_ERROR", error && error.message ? error.message : "حدث خطأ في الخادم.");
  }
}

function getSheetsList_() {
  var sheets = getSpreadsheet_().getSheets();
  var names = [];
  sheets.forEach(function (sheet) {
    if (isNamesSheet_(sheet)) names.push(sheet.getName());
  });
  return apiSuccess_({ sheets: names });
}

function getNames_(sheetName) {
  var spreadsheet = getSpreadsheet_();
  var sheets = sheetName ? [getSheetOrThrow_(spreadsheet, sheetName)] : spreadsheet.getSheets();
  var data = [];
  sheets.forEach(function (sheet) {
    if (!isNamesSheet_(sheet)) {
      if (sheetName) throw new Error("الشيت المحدد ليس من شيتات الأسماء.");
      return;
    }
    var schema = getSheetSchema_(sheet);
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return;
    var rows = sheet.getRange(2, 1, lastRow - 1, schema.lastColumn).getValues();
    var serials = sheet.getRange(2, schema.serialColumn, lastRow - 1, 1).getDisplayValues();
    rows.forEach(function (values, index) {
      var name = values[schema.nameColumn - 1];
      if (name === "" || name === null || name === undefined) return;
      var months = [];
      for (var month = 0; month < 12; month++) {
        months.push(isMarked_(values[schema.monthColumns[month] - 1]));
      }
      data.push({
        sheet: sheet.getName(),
        row: index + 2,
        serial: serials[index][0],
        name: cellText_(name),
        months: months,
        year: schema.yearColumn ? values[schema.yearColumn - 1] : "",
        notes: schema.notesColumn ? cellText_(values[schema.notesColumn - 1]) : "",
        cardMembers: schema.cardMembersColumn ? cellText_(values[schema.cardMembersColumn - 1]) : "",
        cardPassword: schema.cardPasswordColumn ? cellText_(values[schema.cardPasswordColumn - 1]) : ""
      });
    });
  });
  return apiSuccess_({ data: data });
}

function searchNames_(query) {
  var q = normalizeName_(query);
  if (!q) return apiSuccess_({ data: [] });
  var result = getNames_();
  result.data = result.data.filter(function (person) {
    return normalizeName_(person.name).indexOf(q) !== -1;
  });
  return result;
}

function editName_(payload) {
  var sheet = getSheetOrThrow_(getSpreadsheet_(), payload.sheet);
  var schema = getSheetSchema_(sheet);
  var row = Number(payload.row);
  var name = String(payload.name || "").trim();
  var notes = String(payload.notes || "").trim();
  var cardMembers = String(payload.cardMembers || "").trim();
  var cardPassword = payload.cardPassword === null || payload.cardPassword === undefined
    ? ""
    : String(payload.cardPassword);
  if (!Number.isInteger(row) || row < 2 || row > sheet.getLastRow()) {
    return apiError_("INVALID_ROW", "تعذر العثور على السجل المطلوب.");
  }
  if (!name) return apiError_("INVALID_NAME", "يرجى إدخال الاسم.");
  if (!schema.notesColumn) return apiError_("NOTES_COLUMN_MISSING", "لم يتم العثور على عمود الملاحظات في الشيت.");
  if (!schema.cardMembersColumn || !schema.cardPasswordColumn) {
    return apiError_("CARD_COLUMNS_MISSING", "لم يتم العثور على أعمدة عدد الأفراد وكلمة سر البطاقة.");
  }
  if (!/^[1-9]\d*$/.test(cardMembers)) {
    return apiError_("INVALID_CARD_MEMBERS", "عدد أفراد البطاقة يجب أن يكون رقماً صحيحاً أكبر من صفر.");
  }

  var duplicates = findNameDuplicates_(name, sheet.getName(), row);
  if (duplicates.length && !payload.confirm) {
    return {
      success: false,
      error: "DUPLICATE_WARNING",
      ar: "الاسم موجود بالفعل.",
      duplicates: duplicates
    };
  }

  var previousValues = {
    name: sheet.getRange(row, schema.nameColumn).getValue(),
    notes: sheet.getRange(row, schema.notesColumn).getValue(),
    cardMembers: sheet.getRange(row, schema.cardMembersColumn).getValue(),
    cardPassword: sheet.getRange(row, schema.cardPasswordColumn).getValue()
  };
  try {
    sheet.getRange(row, schema.nameColumn).setValue(name);
    sheet.getRange(row, schema.notesColumn).setValue(notes);
    sheet.getRange(row, schema.cardMembersColumn).setValue(Number(cardMembers));
    sheet.getRange(row, schema.cardPasswordColumn).setValue(cardPassword);
  } catch (error) {
    sheet.getRange(row, schema.nameColumn).setValue(previousValues.name);
    sheet.getRange(row, schema.notesColumn).setValue(previousValues.notes);
    sheet.getRange(row, schema.cardMembersColumn).setValue(previousValues.cardMembers);
    sheet.getRange(row, schema.cardPasswordColumn).setValue(previousValues.cardPassword);
    throw error;
  }
  return apiSuccess_({});
}

function movePerson(sourceSheet, destinationSheet, personId, allowDuplicate) {
  return movePerson_({
    sourceSheet: sourceSheet,
    destinationSheet: destinationSheet,
    personId: personId,
    allowDuplicate: allowDuplicate
  });
}

function movePerson_(payload) {
  var sourceName = String(payload.sourceSheet || "");
  var destinationName = String(payload.destinationSheet || "");
  var personId = String(payload.personId || "");
  if (!sourceName || !destinationName || !personId || sourceName === destinationName) {
    return apiError_("INVALID_MOVE", "بيانات النقل غير مكتملة.");
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var spreadsheet = getSpreadsheet_();
    var source = getSheetOrThrow_(spreadsheet, sourceName);
    var destination = getSheetOrThrow_(spreadsheet, destinationName);
    var sourceSchema = getSheetSchema_(source);
    var destinationSchema = getSheetSchema_(destination);
    if (!sameHeaders_(sourceSchema.headers, destinationSchema.headers)) {
      return apiError_("INCOMPATIBLE_SHEETS", "ترتيب أعمدة الشيتين غير متطابق؛ لم يتم نقل السجل.");
    }

    var sourceRow = findPersonRow_(source, sourceSchema, personId);
    if (!sourceRow) return apiError_("PERSON_NOT_FOUND", "لم يتم العثور على الاسم في الشيت المصدر.");
    var name = String(source.getRange(sourceRow, sourceSchema.nameColumn).getDisplayValue());
    var duplicates = findNameDuplicates_(name, destinationName, 1, destinationName);
    if (duplicates.length && !payload.allowDuplicate) {
      return { ok: false, error: "duplicate" };
    }

    var lastColumn = sourceSchema.lastColumn;
    var destinationRow = Math.max(2, destination.getLastRow() + 1);
    if (destination.getMaxColumns() < lastColumn) {
      destination.insertColumnsAfter(destination.getMaxColumns(), lastColumn - destination.getMaxColumns());
    }
    destination.insertRowsBefore(destinationRow, 1);
    try {
      source.getRange(sourceRow, 1, 1, lastColumn)
        .copyTo(destination.getRange(destinationRow, 1, 1, lastColumn), { contentsOnly: false });
      source.deleteRow(sourceRow);
    } catch (error) {
      destination.deleteRow(destinationRow);
      throw error;
    }
    return { ok: true, success: true };
  } finally {
    lock.releaseLock();
  }
}

function findPersonRow_(sheet, schema, personId) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  var ids = sheet.getRange(2, schema.serialColumn, lastRow - 1, 1).getDisplayValues();
  var found = 0;
  for (var index = 0; index < ids.length; index++) {
    if (String(ids[index][0]).trim() !== personId.trim()) continue;
    if (found) throw new Error("رقم المسلسل غير فريد في الشيت المصدر.");
    found = index + 2;
  }
  return found;
}

function findNameDuplicates_(name, excludedSheetName, excludedRow, onlySheetName) {
  var wanted = normalizeName_(name);
  var matches = [];
  getSpreadsheet_().getSheets().forEach(function (sheet) {
    if (onlySheetName && sheet.getName() !== onlySheetName) return;
    if (!isNamesSheet_(sheet)) return;
    var schema = getSheetSchema_(sheet);
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return;
    var names = sheet.getRange(2, schema.nameColumn, lastRow - 1, 1).getDisplayValues();
    names.forEach(function (entry, index) {
      var row = index + 2;
      if (sheet.getName() === excludedSheetName && row === Number(excludedRow)) return;
      if (normalizeName_(entry[0]) === wanted) matches.push({ name: entry[0], sheet: sheet.getName(), row: row });
    });
  });
  return matches;
}

function getSheetSchema_(sheet) {
  if (sheet.getLastRow() < 1 || sheet.getLastColumn() < 1) throw new Error("الشيت لا يحتوي على صف عناوين.");
  var lastColumn = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  var normalized = headers.map(normalizeHeader_);
  var aliases = getHeaderAliases_();
  var serialColumn = findHeaderColumn_(normalized, aliases.serial);
  var nameColumn = findHeaderColumn_(normalized, aliases.name);
  var yearColumn = findHeaderColumn_(normalized, aliases.year);
  var notesColumn = findHeaderColumn_(normalized, aliases.notes);
  var cardMembersColumn = findHeaderColumn_(normalized, aliases.cardMembers);
  var cardPasswordColumn = findHeaderColumn_(normalized, aliases.cardPassword);
  var monthColumns = [];
  for (var month = 1; month <= 12; month++) {
    var candidates = [
      "month_" + month, "month " + month, "شهر " + month, "الشهر " + month,
      "الشهر" + month, String(month)
    ].map(normalizeHeader_);
    monthColumns.push(findHeaderColumn_(normalized, candidates));
  }
  if (!serialColumn || !nameColumn || monthColumns.some(function (column) { return !column; })) {
    throw new Error("عناوين الأعمدة المطلوبة غير مكتملة في الشيت " + sheet.getName() + ".");
  }
  return {
    headers: normalized,
    lastColumn: lastColumn,
    serialColumn: serialColumn,
    nameColumn: nameColumn,
    monthColumns: monthColumns,
    yearColumn: yearColumn,
    notesColumn: notesColumn,
    cardMembersColumn: cardMembersColumn,
    cardPasswordColumn: cardPasswordColumn
  };
}

function isNamesSheet_(sheet) {
  if (sheet.getLastRow() < 1 || sheet.getLastColumn() < 1) return false;
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map(normalizeHeader_);
  var aliases = getHeaderAliases_();
  if (!findHeaderColumn_(headers, aliases.serial) || !findHeaderColumn_(headers, aliases.name)) return false;
  for (var month = 1; month <= 12; month++) {
    var candidates = [
      "month_" + month, "month " + month, "شهر " + month, "الشهر " + month,
      "الشهر" + month, String(month)
    ];
    if (!findHeaderColumn_(headers, candidates)) return false;
  }
  return true;
}

function getHeaderAliases_() {
  return {
    serial: ["serial", "id", "رقم", "مسلسل", "الرقم", "الرقم التسلسلي"],
    name: ["name", "الاسم", "اسم"],
    year: ["year", "السنة", "عام"],
    notes: ["notes", "note", "ملاحظات", "ملاحظة"],
    cardMembers: ["card members", "card_members", "household count", "family members", "عدد أفراد البطاقة", "عدد افراد البطاقة", "عدد أفراد الأسرة", "عدد الافراد"],
    cardPassword: ["card password", "card_password", "ration password", "password", "كلمة سر البطاقة", "كلمة السر", "كلمة مرور البطاقة", "الرقم السري للبطاقة"]
  };
}

function findHeaderColumn_(normalizedHeaders, candidates) {
  var normalizedCandidates = candidates.map(normalizeHeader_);
  for (var index = 0; index < normalizedHeaders.length; index++) {
    if (normalizedCandidates.indexOf(normalizedHeaders[index]) !== -1) return index + 1;
  }
  return 0;
}

function sameHeaders_(left, right) {
  return left.length === right.length && left.every(function (header, index) {
    return header === right[index];
  });
}

function getSpreadsheet_() {
  var id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  var spreadsheet = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("حدد SPREADSHEET_ID في خصائص المشروع.");
  return spreadsheet;
}

function getSheetOrThrow_(spreadsheet, name) {
  var sheet = spreadsheet.getSheetByName(String(name || ""));
  if (!sheet) throw new Error("الشيت المطلوب غير موجود.");
  return sheet;
}

function requireAllowedUser_(token) {
  var email = verifyGoogleToken_(token);
  var allowed = getEmailList_("ALLOWED_EMAILS");
  if (allowed.indexOf(email) === -1) throw new Error("هذا الحساب غير مسجل في التطبيق.");
  return email;
}

function requireOwner_(token) {
  var email = requireAllowedUser_(token);
  if (getEmailList_("OWNER_EMAILS").indexOf(email) === -1) throw new Error("هذا الإجراء متاح لصاحب المحل فقط.");
  return email;
}

function verifyGoogleToken_(token) {
  if (!token) throw new Error("انتهت الجلسة؛ سجّل الدخول مرة أخرى.");
  var response = UrlFetchApp.fetch(
    "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(String(token)),
    { muteHttpExceptions: true }
  );
  if (response.getResponseCode() !== 200) throw new Error("رمز الدخول غير صالح.");
  var info = JSON.parse(response.getContentText());
  if (info.aud !== NAMES_API_CONFIG_.googleClientId || info.email_verified !== "true") {
    throw new Error("تعذر التحقق من الحساب.");
  }
  return String(info.email || "").toLowerCase();
}

function getEmailList_(propertyName) {
  var value = PropertiesService.getScriptProperties().getProperty(propertyName) || "";
  return value.split(",").map(function (email) { return email.trim().toLowerCase(); }).filter(Boolean);
}

function normalizeHeader_(value) {
  return normalizeName_(value).replace(/[\s_-]+/g, "");
}

function normalizeName_(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

function isMarked_(value) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value === "" || value === null) return false;
  return ["false", "0", "no", "لا"].indexOf(String(value).trim().toLowerCase()) === -1;
}

function cellText_(value) {
  return value === null || value === undefined ? "" : String(value);
}

function apiSuccess_(data) {
  return { ok: true, success: true, data: data.data || [], sheets: data.sheets || [] };
}

function apiError_(error, message) {
  return { ok: false, success: false, error: error, ar: message };
}

function jsonOutput_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

return {
  doGet: namesFeatureDoGet_,
  doPost: namesFeatureDoPost_,
  movePerson: movePerson,
  editName: editName_
};
})();
