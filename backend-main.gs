/**
 * =================================================================
 * TAMWEEN CARD APP - COMPLETE BACKEND (Phases 1-6)
 * Auth + roles + punch/undo + names management + dashboard +
 * users management + log + settings. All checks server-side.
 * FIXED: editName + getNames now save/load notes, cardMembers, cardPassword
 * Columns: A=م B=اسم C-N=12 شهر O=ملاحظات(15) P=عدد أفراد(16) Q=كلمة سر(17)
 * =================================================================
 */

const SPREADSHEET_ID = "1eaXy15S8b6SKrJFK1n06mXsMj0W49CSHq_o_jUi9nIE";
const GOOGLE_CLIENT_ID = "1067892431392-r2099fod05og58850uao5s6397l3qd2f.apps.googleusercontent.com";
const SYSTEM_SHEETS = ["المستخدمين", "السجل", "الإعدادات", "المحذوفات"];
const OWNER_ACTIONS = ["getDashboard","editName","archiveName","restoreName","getArchived",
  "replaceSheet","getSheetUrl","listUsers","setRole","setStatus","deleteUser","deleteArchived",
  "preAuthorizeOwner","changeShopCode","getLog"];

function getSS() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

/* ---------------- Router ---------------- */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    return doPost({ postData: { contents: JSON.stringify(params) } });
  } catch (err) {
    return sendJson({ success: false, error: "SERVER_ERROR", ar: err.toString() });
  }
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return sendJson({ success: false, error: "BAD_REQUEST", ar: "طلب غير صالح." });
    }
    const payload = JSON.parse(e.postData.contents);
    const action = payload.action;

    if (action === "login") return sendJson(login(payload));

    const auth = authenticate_(payload, OWNER_ACTIONS.indexOf(action) !== -1);
    if (auth.error) return sendJson({ success: false, error: auth.error, ar: auth.ar });

    switch (action) {
      case "getNames":      return sendJson(getNames());
      case "markCard":      return sendJson(markCard(payload.sheet, payload.row, payload.month, auth));
      case "undoCard":      return sendJson(undoCard(payload.sheet, payload.row, payload.month, auth));
      case "getSheetsList": return sendJson(getSheetsList());
      case "getArchived":   return sendJson(getArchived());
      case "deleteArchived":return sendJson(deleteArchived(payload.archiveRow, auth));
      case "addName":       return sendJson(addName(payload.sheet, payload.name, payload.confirm, auth));
      case "editName":      return sendJson(editName(payload.sheet, payload.row, payload.name, payload.notes, payload.cardMembers, payload.cardPassword, payload.confirm, auth));
      case "archiveName":   return sendJson(archiveName(payload.sheet, payload.row, auth));
      case "restoreName":   return sendJson(restoreName(payload.archiveRow, auth));
      case "replaceSheet":  return sendJson(replaceSheet(payload.sheet, payload.source, payload.hideArchive, auth));
      case "getSheetUrl":   return sendJson({ success: true, url: getSS().getUrl() });
      case "getDashboard":  return sendJson(getDashboard(payload.month));
      case "getLog":        return sendJson(getLog());
      case "listUsers":     return sendJson(listUsers());
      case "setRole":       return sendJson(setRole(payload.target, payload.role, auth));
      case "setStatus":     return sendJson(setStatus(payload.target, payload.status, auth));
      case "deleteUser":    return sendJson(deleteUser(payload.target, auth));
      case "preAuthorizeOwner": return sendJson(preAuthorizeOwner(payload.target, auth));
      case "changeShopCode":return sendJson(changeShopCode(payload.code, auth));
      default:              return sendJson({ success: false, error: "UNKNOWN_ACTION", ar: "إجراء غير معروف." });
    }
  } catch (err) {
    return sendJson({ success: false, error: "SERVER_ERROR", ar: err.toString() });
  }
}

function sendJson(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- Auth ---------------- */
function verifyIdToken_(token) {
  if (!token) return null;
  const res = UrlFetchApp.fetch(
    "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(token),
    { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return null;
  const info = JSON.parse(res.getContentText());
  if (info.aud !== GOOGLE_CLIENT_ID) return null;
  if (info.email_verified !== true && info.email_verified !== "true") return null;
  return { email: String(info.email || "").toLowerCase(), name: info.name || "" };
}



const APP_SESSION_TTL_SECONDS = 365 * 24 * 60 * 60;
const APP_SESSION_SECRET_PROPERTY = "APP_SESSION_SIGNING_SECRET";

function appSessionSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty(APP_SESSION_SECRET_PROPERTY);
  if (secret) return secret;
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    secret = props.getProperty(APP_SESSION_SECRET_PROPERTY);
    if (!secret) {
      secret = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
      props.setProperty(APP_SESSION_SECRET_PROPERTY, secret);
    }
    return secret;
  } finally {
    lock.releaseLock();
  }
}

function encodeSessionPart_(value) {
  return Utilities.base64EncodeWebSafe(Utilities.newBlob(String(value)).getBytes()).replace(/=+$/, "");
}

function signSessionPart_(encodedPayload, secret) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(encodedPayload, secret)
  ).replace(/=+$/, "");
}

function issueAppSession_(email) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    version: 1,
    email: String(email || "").toLowerCase(),
    issuedAt: now,
    expiresAt: now + APP_SESSION_TTL_SECONDS
  };
  const encoded = encodeSessionPart_(JSON.stringify(claims));
  const token = encoded + "." + signSessionPart_(encoded, appSessionSecret_());
  return { sessionToken: token, sessionExpiry: claims.expiresAt * 1000 };
}

function verifyAppSession_(token) {
  if (!token) return null;
  const parts = String(token).split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = signSessionPart_(parts[0], appSessionSecret_());
  if (!constantTimeEqual_(parts[1], expected)) return null;
  try {
    let encodedPayload = parts[0];
    while (encodedPayload.length % 4) encodedPayload += "=";
    const payloadBytes = Utilities.base64DecodeWebSafe(encodedPayload);
    const claims = JSON.parse(Utilities.newBlob(payloadBytes).getDataAsString("UTF-8"));
    const now = Math.floor(Date.now() / 1000);
    if (claims.version !== 1 || !claims.email || !Number.isFinite(claims.issuedAt) ||
        !Number.isFinite(claims.expiresAt) || claims.expiresAt <= now ||
        claims.issuedAt > now + 300) return null;
    return { email: String(claims.email).toLowerCase(), name: "" };
  } catch (error) {
    return null;
  }
}

function constantTimeEqual_(left, right) {
  left = String(left || "");
  right = String(right || "");
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

function loginSuccess_(email, name, role) {
  return Object.assign({
    success: true,
    role: role,
    name: name || "",
    email: email
  }, issueAppSession_(email));
}

function findUserRow_(usersSheet, email) {
  const vals = usersSheet.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    if (String(vals[i][0]).toLowerCase() === email) return { row: i + 1, data: vals[i] };
  }
  return null;
}

function getSetting_(settingsSheet, key) {
  const vals = settingsSheet.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    if (String(vals[i][0]) === key) return String(vals[i][1]);
  }
  return "";
}

function authenticate_(payload, requireOwner) {
  const ident = verifyAppSession_(payload.sessionToken) || verifyIdToken_(payload.idToken);
  if (!ident) return { error: "INVALID_TOKEN", ar: "\u0627\u0646\u062a\u0647\u062a \u0627\u0644\u062c\u0644\u0633\u0629. \u0633\u062c\u0651\u0644 \u0627\u0644\u062f\u062e\u0648\u0644 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649." };
  const users = getSS().getSheetByName("\u0627\u0644\u0645\u0633\u062a\u062e\u062f\u0645\u064a\u0646");
  if (!users) return { error: "NOT_REGISTERED", ar: "\u0633\u062c\u0644 \u0627\u0644\u0645\u0633\u062a\u062e\u062f\u0645\u064a\u0646 \u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f." };
  const rec = findUserRow_(users, ident.email);
  if (!rec) return { error: "NOT_REGISTERED", ar: "\u0647\u0630\u0627 \u0627\u0644\u0628\u0631\u064a\u062f \u063a\u064a\u0631 \u0645\u0633\u062c\u0644." };
  const role = String(rec.data[2]);
  const status = String(rec.data[3]);
  if (status === "disabled") return { error: "DISABLED", ar: "\u0647\u0630\u0627 \u0627\u0644\u062d\u0633\u0627\u0628 \u0645\u0648\u0642\u0648\u0641. \u0631\u0627\u062c\u0639 \u0635\u0627\u062d\u0628 \u0627\u0644\u0645\u062d\u0644." };
  if (requireOwner && role !== "owner") return { error: "FORBIDDEN", ar: "\u0647\u0630\u0647 \u0627\u0644\u0639\u0645\u0644\u064a\u0629 \u0645\u062a\u0627\u062d\u0629 \u0644\u0635\u0627\u062d\u0628 \u0627\u0644\u0645\u062d\u0644 \u0641\u0642\u0637." };
  return { email: ident.email, name: String(rec.data[1] || ident.name || ""), role: role, device: String(payload.device || "Web") };
}
function login(payload) {
  const ident = verifyIdToken_(payload.idToken);
  if (!ident) return { success: false, error: "INVALID_TOKEN", ar: "تعذر التحقق من حساب جوجل." };
  const ss = getSS();
  ensureSystemSheets_(ss);
  const users = ss.getSheetByName("المستخدمين");
  const settings = ss.getSheetByName("الإعدادات");
  const email = ident.email;
  const device = String(payload.device || "Web");
  const rec = findUserRow_(users, email);

  if (rec) {
    const status = String(rec.data[3]);
    if (status === "disabled") return { success: false, error: "DISABLED", ar: "هذا الحساب موقوف. راجع صاحب المحل." };
    if (status === "pending") {
      users.getRange(rec.row, 2).setValue(ident.name);
      users.getRange(rec.row, 3).setValue("owner");
      users.getRange(rec.row, 4).setValue("active");
      users.getRange(rec.row, 5).setValue(new Date());
      users.getRange(rec.row, 6).setValue(new Date());
      logAction(email, "register", ident.name, "", "", "", "", device);
      return loginSuccess_(email, ident.name, "owner");
    }
    users.getRange(rec.row, 6).setValue(new Date());
    return loginSuccess_(email, String(rec.data[1] || ident.name), String(rec.data[2]));
  }

  const primary = getSetting_(settings, "primary_owner").toLowerCase();
  if (primary && primary === email) {
    users.appendRow([email, ident.name, "owner", "active", new Date(), new Date()]);
    logAction(email, "register", ident.name, "", "", "", "", device);
    return loginSuccess_(email, ident.name, "owner");
  }

  const cache = CacheService.getScriptCache();
  if (cache.get("block_" + email)) {
    return { success: false, error: "BLOCKED", ar: "تم إيقاف محاولات هذا البريد 15 دقيقة لكثرة الأكواد الخاطئة." };
  }
  const code = String(payload.shopCode || "").trim();
  if (!code) return { success: false, error: "SHOP_CODE_REQUIRED", ar: "" };
  if (code !== getSetting_(settings, "shop_code")) {
    const n = parseInt(cache.get("att_" + email) || "0", 10) + 1;
    cache.put("att_" + email, String(n), 900);
    if (n >= 5) {
      cache.put("block_" + email, "1", 900);
      return { success: false, error: "BLOCKED", ar: "تم إيقاف محاولات هذا البريد 15 دقيقة لكثرة الأكواد الخاطئة." };
    }
    return { success: false, error: "WRONG_CODE", ar: "كود المحل غير صحيح. المحاولة " + n + " من 5." };
  }
  cache.remove("att_" + email);
  users.appendRow([email, ident.name, "cashier", "active", new Date(), new Date()]);
  logAction(email, "register", ident.name, "", "", "", "", device);
  return loginSuccess_(email, ident.name, "cashier");
}

/* ---------------- Names ---------------- */
function isNameSheet(sheet) {
  const name = sheet.getName();
  if (SYSTEM_SHEETS.indexOf(name) !== -1) return false;
  if (name.indexOf(" - أرشيف ") !== -1) return false;
  return true;
}

function fileYear_(ss) {
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (!isNameSheet(sheets[i])) continue;
    const m = sheets[i].getRange("A1").getValue().toString().match(/\d{4}/);
    if (m) return m[0];
  }
  return "";
}

function getNames() {
  const ss = getSS();
  const result = [];
  ss.getSheets().forEach(function (sheet) {
    if (!isNameSheet(sheet)) return;
    const a1 = sheet.getRange("A1").getValue().toString();
    const m = a1.match(/\d{4}/);
    const year = m ? m[0] : "";
    const lastRow = sheet.getLastRow();
    if (lastRow < 3) return;
    const data = sheet.getRange(3, 1, lastRow - 2, 17).getValues();
    for (let i = 0; i < data.length; i++) {
      const name = data[i][1];
      if (!name || !name.toString().trim()) continue;
      const months = [];
      for (let k = 0; k < 12; k++) months.push(data[i][2 + k] ? true : false);
      result.push({
        sheet: sheet.getName(), row: i + 3, serial: data[i][0],
        name: name.toString().trim(), year: year, months: months,
        notes: data[i][14] ? String(data[i][14]) : "",
        cardMembers: data[i][15] ? String(data[i][15]) : "",
        cardPassword: data[i][16] ? String(data[i][16]) : ""
      });
    }
  });
  return { success: true, data: result };
}

function getSheetsList() {
  const names = [];
  getSS().getSheets().forEach(function (s) { if (isNameSheet(s)) names.push(s.getName()); });
  return { success: true, sheets: names };
}

/* ---------------- Punch / Undo ---------------- */
function validateTarget_(sheetName, row, month) {
  if (!sheetName || !row || !month) return "بيانات ناقصة.";
  if (month < 1 || month > 12) return "رقم الشهر غير صحيح.";
  row = Number(row);
  if (!row || row < 3) return "رقم الصف غير صحيح.";
  return null;
}

function lastPunchInfo_(sheetName, row, month) {
  const log = getSS().getSheetByName("السجل");
  if (!log) return null;
  const vals = log.getDataRange().getValues();
  for (let i = vals.length - 1; i >= 1; i--) {
    const r = vals[i];
    if (r[2] === "punch" && String(r[4]) === String(sheetName) &&
        Number(r[5]) === Number(month) && Number(r[8]) === Number(row)) {
      return { by: String(r[1]), at: String(r[0]) };
    }
  }
  return null;
}

function markCard(sheetName, row, month, auth) {
  const bad = validateTarget_(sheetName, row, month);
  if (bad) return { success: false, error: "BAD_INPUT", ar: bad };
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const sheet = getSS().getSheetByName(sheetName);
    if (!sheet || !isNameSheet(sheet)) return { success: false, error: "BAD_SHEET", ar: "الشيت غير موجود." };
    const cell = sheet.getRange(Number(row), 2 + Number(month));
    if (cell.getValue() && cell.getValue().toString().trim() !== "") {
      const info = lastPunchInfo_(sheetName, row, month);
      return { success: false, error: "ALREADY_PUNCHED",
        ar: info ? ("البطاقة مضروبة بالفعل بواسطة " + info.by + " في " + info.at) : "البطاقة مضروبة بالفعل.",
        details: info };
    }
    const cardName = sheet.getRange(Number(row), 2).getValue().toString();
    cell.setValue("√");
    cell.setFontColor("#FF0000");
    cell.setFontWeight("bold");
    SpreadsheetApp.flush();
    logAction(auth.email, "punch", cardName, sheetName, month, "", row, auth.device);
    return { success: true };
  } catch (e) {
    return { success: false, error: "SERVER_ERROR", ar: e.toString() };
  } finally { lock.releaseLock(); }
}

function undoCard(sheetName, row, month, auth) {
  const bad = validateTarget_(sheetName, row, month);
  if (bad) return { success: false, error: "BAD_INPUT", ar: bad };
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const sheet = getSS().getSheetByName(sheetName);
    if (!sheet || !isNameSheet(sheet)) return { success: false, error: "BAD_SHEET", ar: "الشيت غير موجود." };
    const cell = sheet.getRange(Number(row), 2 + Number(month));
    if (!cell.getValue() || cell.getValue().toString().trim() === "") {
      return { success: false, error: "NOT_PUNCHED", ar: "البطاقة غير مضروبة أصلاً." };
    }
    if (auth.role !== "owner") {
      const info = lastPunchInfo_(sheetName, row, month);
      if (!info || info.by !== auth.email) {
        return { success: false, error: "FORBIDDEN", ar: "يمكنك التراجع عن عملية قمت بها بنفسك فقط." };
      }
    }
    const cardName = sheet.getRange(Number(row), 2).getValue().toString();
    cell.clearContent();
    SpreadsheetApp.flush();
    logAction(auth.email, "undo", cardName, sheetName, month, "", row, auth.device);
    return { success: true };
  } catch (e) {
    return { success: false, error: "SERVER_ERROR", ar: e.toString() };
  } finally { lock.releaseLock(); }
}

/* ---------------- Names management ---------------- */
function normalizeArabic_(t) {
  t = String(t || "");
  t = t.replace(/[\u064B-\u065F\u0670]/g, "").replace(/[\u0640]/g, "");
  t = t.replace(/[أإآ]/g, "ا").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ة/g, "ه").replace(/ى/g, "ي");
  return t.replace(/\s+/g, " ").trim();
}

function validateName_(name) {
  name = String(name || "").replace(/\s+/g, " ").trim();
  if (!name) return { error: "EMPTY_NAME", ar: "اكتب الاسم أولاً." };
  if (name.length > 100) return { error: "NAME_TOO_LONG", ar: "الاسم طويل جداً (الحد الأقصى 100 حرف)." };
  if (!/^[\u0600-\u06FF\s]+$/.test(name)) return { error: "BAD_NAME", ar: "الاسم يجب أن يحتوي على حروف عربية ومسافات فقط." };
  return { name: name };
}

function findDuplicates_(ss, name, excludeSheet, excludeRow) {
  const target = normalizeArabic_(name);
  const out = [];
  ss.getSheets().forEach(function (s) {
    if (!isNameSheet(s)) return;
    const last = s.getLastRow();
    if (last < 3) return;
    const vals = s.getRange(3, 2, last - 2, 1).getValues();
    for (let i = 0; i < vals.length; i++) {
      const r = i + 3;
      const v = normalizeArabic_(vals[i][0]);
      if (!v) continue;
      if (v === target && !(s.getName() === excludeSheet && r === excludeRow)) {
        out.push({ sheet: s.getName(), row: r, name: String(vals[i][0]).trim() });
      }
    }
  });
  return out;
}

function findAppendRow_(sheet) {
  const last = sheet.getLastRow();
  if (last < 3) return 3;
  const vals = sheet.getRange(3, 2, last - 2, 1).getValues();
  let lastNameRow = 2;
  for (let i = vals.length - 1; i >= 0; i--) {
    if (vals[i][0] && vals[i][0].toString().trim()) { lastNameRow = i + 3; break; }
  }
  return lastNameRow + 1;
}

function nextSerial_(sheet) {
  const last = sheet.getLastRow();
  if (last < 3) return 1;
  const vals = sheet.getRange(3, 1, last - 2, 1).getValues();
  let max = 0;
  vals.forEach(function (r) {
    const n = parseInt(r[0], 10);
    if (!isNaN(n) && n > max) max = n;
  });
  return max + 1;
}

function copyRowFormat_(sheet, targetRow) {
  if (targetRow <= 3) return;
  sheet.getRange(targetRow - 1, 1, 1, 17)
       .copyTo(sheet.getRange(targetRow, 1, 1, 17), { formatOnly: true });
}

function addName(sheetName, rawName, confirmFlag, auth) {
  const v = validateName_(rawName);
  if (v.error) return { success: false, error: v.error, ar: v.ar };
  const ss = getSS();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || !isNameSheet(sheet)) return { success: false, error: "BAD_SHEET", ar: "الشيت غير موجود." };
  const dupes = findDuplicates_(ss, v.name, null, null);
  if (dupes.length && !confirmFlag) {
    return { success: false, error: "DUPLICATE_WARNING", ar: "الاسم موجود بالفعل في مكان آخر.", duplicates: dupes };
  }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const target = findAppendRow_(sheet);
    copyRowFormat_(sheet, target);
    sheet.getRange(target, 1).setValue(nextSerial_(sheet));
    sheet.getRange(target, 2).setValue(v.name);
    SpreadsheetApp.flush();
    logAction(auth.email, "add", v.name, sheetName, "", "", target, auth.device);
    return { success: true, row: target };
  } catch (e) {
    return { success: false, error: "SERVER_ERROR", ar: e.toString() };
  } finally { lock.releaseLock(); }
}

function editName(sheetName, row, rawName, notes, cardMembers, cardPassword, confirmFlag, auth) {
  const v = validateName_(rawName);
  if (v.error) return { success: false, error: v.error, ar: v.ar };
  const ss = getSS();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || !isNameSheet(sheet)) return { success: false, error: "BAD_SHEET", ar: "الشيت غير موجود." };
  row = Number(row);
  if (!row || row < 3) return { success: false, error: "BAD_INPUT", ar: "رقم الصف غير صحيح." };
  const oldName = String(sheet.getRange(row, 2).getValue() || "").trim();
  if (oldName !== v.name) {
    const dupes = findDuplicates_(ss, v.name, sheetName, row);
    if (dupes.length && !confirmFlag) {
      return { success: false, error: "DUPLICATE_WARNING", ar: "الاسم موجود بالفعل في مكان آخر.", duplicates: dupes };
    }
  }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    sheet.getRange(row, 2).setValue(v.name);
    sheet.getRange(row, 17).setNumberFormat("@");
    sheet.getRange(row, 15, 1, 3).setValues([[
      notes ? String(notes).trim() : "",
      cardMembers ? String(cardMembers).trim() : "",
      cardPassword ? String(cardPassword) : ""
    ]]);
    if (!sheet.getRange(2, 15).getValue()) sheet.getRange(2, 15).setValue("ملاحظات");
    if (!sheet.getRange(2, 16).getValue()) sheet.getRange(2, 16).setValue("عدد الأفراد");
    if (!sheet.getRange(2, 17).getValue()) sheet.getRange(2, 17).setValue("كلمة السر");
    SpreadsheetApp.flush();
    logAction(auth.email, "edit", oldName + " ← " + v.name, sheetName, "", "", row, auth.device);
    return { success: true };
  } catch (e) {
    return { success: false, error: "SERVER_ERROR", ar: e.toString() };
  } finally { lock.releaseLock(); }
}

function archiveName(sheetName, row, auth) {
  const ss = getSS();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || !isNameSheet(sheet)) return { success: false, error: "BAD_SHEET", ar: "الشيت غير موجود." };
  row = Number(row);
  if (!row || row < 3) return { success: false, error: "BAD_INPUT", ar: "رقم الصف غير صحيح." };
  const name = sheet.getRange(row, 2).getValue().toString().trim();
  if (!name) return { success: false, error: "EMPTY_ROW", ar: "هذا الصف فارغ بالفعل." };
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const vals = sheet.getRange(row, 1, 1, 17).getValues()[0];
    const months = [];
    for (let m = 0; m < 12; m++) months.push(vals[2 + m] ? true : false);
    const data = { serial: vals[0], name: name, months: months, originalRow: row, notes: vals[14] ? String(vals[14]) : "", cardMembers: vals[15] ? String(vals[15]) : "", cardPassword: vals[16] ? String(vals[16]) : "" };
    ss.getSheetByName("المحذوفات").appendRow([sheetName, JSON.stringify(data), auth.email, new Date()]);
    sheet.getRange(row, 1, 1, 17).clearContent();
    SpreadsheetApp.flush();
    logAction(auth.email, "archive", name, sheetName, "", "", row, auth.device);
    return { success: true };
  } catch (e) {
    return { success: false, error: "SERVER_ERROR", ar: e.toString() };
  } finally { lock.releaseLock(); }
}

function restoreName(archiveRow, auth) {
  const ss = getSS();
  const arc = ss.getSheetByName("المحذوفات");
  archiveRow = Number(archiveRow);
  if (!arc || !archiveRow || archiveRow < 2) return { success: false, error: "BAD_INPUT", ar: "صف الأرشفة غير صحيح." };
  let data;
  try { data = JSON.parse(arc.getRange(archiveRow, 2).getValue().toString()); }
  catch (e) { return { success: false, error: "BAD_ARCHIVE", ar: "بيانات الأرشفة تالفة." }; }
  const sheet = ss.getSheetByName(String(arc.getRange(archiveRow, 1).getValue()));
  if (!sheet || !isNameSheet(sheet)) return { success: false, error: "BAD_SHEET", ar: "الشيت الأصلي غير موجود." };
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const orig = Number(data.originalRow || 0);
    let target = 0;
    if (orig >= 3 && !sheet.getRange(orig, 2).getValue().toString().trim()) target = orig;
    else target = findAppendRow_(sheet);
    copyRowFormat_(sheet, target);
    sheet.getRange(target, 1).setValue(target === orig ? data.serial : nextSerial_(sheet));
    sheet.getRange(target, 2).setValue(data.name);
    for (let m = 0; m < 12; m++) {
      if (data.months && data.months[m]) {
        const c = sheet.getRange(target, 3 + m);
        c.setValue("√"); c.setFontColor("#FF0000"); c.setFontWeight("bold");
      }
    }
    sheet.getRange(target, 15).setValue(data.notes || "");
    sheet.getRange(target, 16).setValue(data.cardMembers || "");
    sheet.getRange(target, 17).setNumberFormat("@");
    sheet.getRange(target, 17).setValue(String(data.cardPassword || ""));
    arc.deleteRow(archiveRow);
    SpreadsheetApp.flush();
    logAction(auth.email, "restore", data.name, sheet.getName(), "", "", target, auth.device);
    return { success: true, row: target };
  } catch (e) {
    return { success: false, error: "SERVER_ERROR", ar: e.toString() };
  } finally { lock.releaseLock(); }
}

function deleteArchived(archiveRow, auth) {
  const archive = getSS().getSheetByName("المحذوفات");
  archiveRow = Number(archiveRow);
  if (!archive || !Number.isInteger(archiveRow) || archiveRow < 2) return { success: false, error: "BAD_INPUT", ar: "سجل المحذوفات غير موجود." };
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    if (archiveRow > archive.getLastRow()) return { success: false, error: "BAD_INPUT", ar: "سجل المحذوفات غير موجود." };
    const data = archive.getRange(archiveRow, 1, 1, 4).getValues()[0];
    let name = "";
    try { name = data[1] ? String(JSON.parse(String(data[1])).name || "") : ""; }
    catch (e) { return { success: false, error: "BAD_ARCHIVE", ar: "بيانات الأرشفة تالفة." }; }
    archive.deleteRow(archiveRow);
    logAction(auth.email, "delete-archive", name, String(data[0] || ""), "", "", archiveRow, auth.device);
    return { success: true };
  } catch (e) {
    return { success: false, error: "SERVER_ERROR", ar: e.toString() };
  } finally { lock.releaseLock(); }
}

function getArchived() {
  const sh = getSS().getSheetByName("المحذوفات");
  if (!sh) return { success: true, items: [] };
  const vals = sh.getDataRange().getValues();
  const items = [];
  for (let i = 1; i < vals.length; i++) {
    if (!vals[i][0]) continue;
    let data = null;
    try { data = JSON.parse(vals[i][1]); } catch (e) { data = null; }
    items.push({ row: i + 1, sheet: String(vals[i][0]), name: data ? data.name : "", date: String(vals[i][3]), by: String(vals[i][2]) });
  }
  return { success: true, items: items };
}

/* ---------------- Replace sheet ---------------- */
function validateNameSheetStructure_(sheet) {
  try {
    if (!/\d{4}/.test(sheet.getRange("A1").getValue().toString())) return false;
    if (String(sheet.getRange(2, 2).getValue()).trim() !== "الاسم") return false;
    if (String(sheet.getRange(2, 3).getValue()).trim() !== "شهر 1") return false;
    if (String(sheet.getRange(2, 14).getValue()).trim() !== "شهر 12") return false;
    return true;
  } catch (e) { return false; }
}

function rollback_(ss, archiveName, sheetName, index, msg) {
  try {
    const bad = ss.getSheetByName(sheetName);
    if (bad) ss.deleteSheet(bad);
    const arc = ss.getSheetByName(archiveName);
    if (arc) { arc.setName(sheetName); arc.showSheet(); ss.setSheetIndex(arc, index); }
  } catch (e) { /* archive copy stays for manual restore */ }
  return { success: false, error: "ROLLBACK", ar: msg };
}

function replaceSheet(sheetName, source, hideArchive, auth) {
  const ss = getSS();
  const orig = ss.getSheetByName(sheetName);
  if (!orig || !isNameSheet(orig)) return { success: false, error: "BAD_SHEET", ar: "الشيت المراد استبداله غير موجود." };
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const index = ss.getSheets().indexOf(orig);
    const ym = orig.getRange("A1").getValue().toString().match(/\d{4}/);
    const yearStr = ym ? ym[0] : String(new Date().getFullYear());
    const d = new Date();
    const stamp = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    let archiveName = sheetName + " - أرشيف " + stamp;
    let k = 2;
    while (ss.getSheetByName(archiveName)) archiveName = sheetName + " - أرشيف " + stamp + " (" + (k++) + ")";

    const copy = orig.copyTo(ss);
    copy.setName(archiveName);
    ss.setSheetIndex(copy, ss.getNumSheets() - 1);
    if (hideArchive) copy.hideSheet();

    ss.deleteSheet(orig);
    let fresh = null;
    if (!source || source === "template") {
      fresh = ss.insertSheet(sheetName, index);
      fresh.getRange("A1").setValue("سنة " + yearStr);
      const headers = ["م", "الاسم"];
      for (let m = 1; m <= 12; m++) headers.push("شهر " + m);
      headers.push("ملاحظات", "عدد الأفراد", "كلمة السر");
      fresh.getRange(2, 1, 1, 17).setValues([headers]);
      fresh.getRange(2, 1, 1, 17).setFontWeight("bold");
    } else {
      const srcSheet = ss.getSheetByName(source);
      if (!srcSheet || !isNameSheet(srcSheet) || source === sheetName) {
        return rollback_(ss, archiveName, sheetName, index, "مصدر النسخ غير صالح. تم استرجاع النسخة الأصلية.");
      }
      fresh = srcSheet.copyTo(ss);
      fresh.setName(sheetName);
      ss.setSheetIndex(fresh, index);
      const last = fresh.getLastRow();
      if (last >= 3) fresh.getRange(3, 3, last - 2, 12).clearContent();
    }

    if (!validateNameSheetStructure_(fresh)) {
      return rollback_(ss, archiveName, sheetName, index, "فشل التحقق من بنية الشيت الجديد. تم استرجاع النسخة الأصلية.");
    }
    ss.setActiveSheet(fresh);
    SpreadsheetApp.flush();
    logAction(auth.email, "replace", sheetName, sheetName, "", yearStr, "", auth.device);
    return { success: true, archive: archiveName };
  } catch (e) {
    return { success: false, error: "SERVER_ERROR", ar: e.toString() };
  } finally { lock.releaseLock(); }
}

/* ---------------- Dashboard ---------------- */
function cairoMonth_() {
  return Number(Utilities.formatDate(new Date(), "Africa/Cairo", "M"));
}

function lastLogRows_(n) {
  const log = getSS().getSheetByName("السجل");
  if (!log) return [];
  const vals = log.getDataRange().getValues();
  const out = [];
  for (let i = vals.length - 1; i >= 1 && out.length < n; i--) {
    const r = vals[i];
    out.push({ ts: String(r[0]), email: String(r[1]), action: String(r[2]), name: String(r[3]), sheet: String(r[4]), month: String(r[5]), device: String(r[7]), row: String(r[8]) });
  }
  return out;
}

function getDashboard(month) {
  month = Number(month) || cairoMonth_();
  const ss = getSS();
  const sheetsMeta = [];
  const remainingBySheet = [];
  let total = 0, punched = 0;
  ss.getSheets().forEach(function (sheet) {
    if (!isNameSheet(sheet)) return;
    const lastRow = sheet.getLastRow();
    if (lastRow < 3) return;
    const data = sheet.getRange(3, 1, lastRow - 2, 14).getValues();
    let sTotal = 0, sPunched = 0;
    const rem = [];
    for (let i = 0; i < data.length; i++) {
      const name = data[i][1];
      if (!name || !name.toString().trim()) continue;
      sTotal++;
      if (data[i][2 + month - 1]) sPunched++;
      else rem.push({ name: name.toString().trim(), row: i + 3 });
    }
    total += sTotal; punched += sPunched;
    sheetsMeta.push({ sheet: sheet.getName(), total: sTotal, punched: sPunched, percent: sTotal ? Math.round(sPunched * 100 / sTotal) : 0 });
    if (rem.length) remainingBySheet.push({ sheet: sheet.getName(), names: rem });
  });
  return {
    success: true, month: month, year: fileYear_(ss),
    total: total, punched: punched, remaining: total - punched,
    percent: total ? Math.round(punched * 100 / total) : 0,
    sheets: sheetsMeta, recent: lastLogRows_(20), remainingBySheet: remainingBySheet
  };
}

function getLog() {
  return { success: true, rows: lastLogRows_(500) };
}

/* ---------------- Users management (owner only) ---------------- */
function listUsers() {
  const ss = getSS();
  const users = ss.getSheetByName("المستخدمين");
  const settings = ss.getSheetByName("الإعدادات");
  const primary = getSetting_(settings, "primary_owner").toLowerCase();
  const vals = users.getDataRange().getValues();
  const list = [];
  for (let i = 1; i < vals.length; i++) {
    if (!vals[i][0]) continue;
    list.push({
      email: String(vals[i][0]).toLowerCase(), name: String(vals[i][1]),
      role: String(vals[i][2]), status: String(vals[i][3]),
      registered: String(vals[i][4]), lastLogin: String(vals[i][5])
    });
  }
  return { success: true, users: list, primary: primary };
}

function countActiveOwners_(users) {
  const vals = users.getDataRange().getValues();
  let c = 0;
  for (let i = 1; i < vals.length; i++) {
    if (String(vals[i][2]) === "owner" && String(vals[i][3]) === "active") c++;
  }
  return c;
}

function setRole(targetEmail, role, auth) {
  targetEmail = String(targetEmail || "").toLowerCase().trim();
  if (role !== "owner" && role !== "cashier") return { success: false, error: "BAD_INPUT", ar: "دور غير صحيح." };
  const ss = getSS();
  const users = ss.getSheetByName("المستخدمين");
  const primary = getSetting_(ss.getSheetByName("الإعدادات"), "primary_owner").toLowerCase();
  if (targetEmail === primary) return { success: false, error: "PRIMARY_PROTECTED", ar: "لا يمكن تعديل دور صاحب المحل الأساسي." };
  const rec = findUserRow_(users, targetEmail);
  if (!rec) return { success: false, error: "NOT_FOUND", ar: "المستخدم غير موجود." };
  const currentRole = String(rec.data[2]);
  if (currentRole === role) return { success: false, error: "NO_CHANGE", ar: "الدور بدون تغيير." };
  if (currentRole === "owner" && role === "cashier" && String(rec.data[3]) === "active") {
    if (countActiveOwners_(users) - 1 < 1) return { success: false, error: "LAST_OWNER", ar: "لا يمكن تخفيض آخر صاحب محل نشط." };
  }
  users.getRange(rec.row, 3).setValue(role);
  logAction(auth.email, "role-change", targetEmail + ": " + currentRole + " → " + role, "", "", "", rec.row, auth.device);
  return { success: true };
}

function setStatus(targetEmail, status, auth) {
  targetEmail = String(targetEmail || "").toLowerCase().trim();
  status = (status === "disabled") ? "disabled" : "active";
  const ss = getSS();
  const users = ss.getSheetByName("المستخدمين");
  const primary = getSetting_(ss.getSheetByName("الإعدادات"), "primary_owner").toLowerCase();
  if (targetEmail === primary) return { success: false, error: "PRIMARY_PROTECTED", ar: "لا يمكن إيقاف صاحب المحل الأساسي." };
  const rec = findUserRow_(users, targetEmail);
  if (!rec) return { success: false, error: "NOT_FOUND", ar: "المستخدم غير موجود." };
  if (status === "disabled" && String(rec.data[2]) === "owner" && String(rec.data[3]) === "active") {
    if (countActiveOwners_(users) - 1 < 1) return { success: false, error: "LAST_OWNER", ar: "لا يمكن إيقاف آخر صاحب محل نشط." };
  }
  users.getRange(rec.row, 4).setValue(status);
  logAction(auth.email, status === "disabled" ? "disable" : "enable", targetEmail, "", "", "", rec.row, auth.device);
  return { success: true };
}

function deleteUser(targetEmail, auth) {
  targetEmail = String(targetEmail || "").toLowerCase().trim();
  const ss = getSS();
  const users = ss.getSheetByName("المستخدمين");
  const primary = getSetting_(ss.getSheetByName("الإعدادات"), "primary_owner").toLowerCase();
  if (targetEmail === primary) return { success: false, error: "PRIMARY_PROTECTED", ar: "لا يمكن حذف صاحب المحل الأساسي." };
  const rec = findUserRow_(users, targetEmail);
  if (!rec) return { success: false, error: "NOT_FOUND", ar: "المستخدم غير موجود." };
  if (String(rec.data[2]) === "owner" && String(rec.data[3]) === "active") {
    if (countActiveOwners_(users) - 1 < 1) return { success: false, error: "LAST_OWNER", ar: "لا يمكن حذف آخر صاحب محل نشط." };
  }
  users.deleteRow(rec.row);
  logAction(auth.email, "delete", targetEmail, "", "", "", "", auth.device);
  return { success: true };
}

function preAuthorizeOwner(targetEmail, auth) {
  targetEmail = String(targetEmail || "").toLowerCase().trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(targetEmail)) return { success: false, error: "BAD_EMAIL", ar: "صيغة البريد غير صحيحة." };
  const ss = getSS();
  const users = ss.getSheetByName("المستخدمين");
  const rec = findUserRow_(users, targetEmail);
  if (rec) {
    if (String(rec.data[2]) === "owner") return { success: false, error: "ALREADY_OWNER", ar: "هذا البريد صاحب محل بالفعل." };
    users.getRange(rec.row, 3).setValue("owner");
    users.getRange(rec.row, 4).setValue("active");
  } else {
    users.appendRow([targetEmail, "", "owner", "pending", new Date(), ""]);
  }
  logAction(auth.email, "role-change", targetEmail + ": pre-authorized owner", "", "", "", "", auth.device);
  return { success: true };
}

function changeShopCode(newCode, auth) {
  newCode = String(newCode || "").trim();
  if (newCode.length < 4 || newCode.length > 12) return { success: false, error: "BAD_CODE", ar: "الكود يجب أن يكون من 4 إلى 12 حرفاً/رقماً." };
  const settings = getSS().getSheetByName("الإعدادات");
  const vals = settings.getDataRange().getValues();
  let found = false;
  for (let i = 1; i < vals.length; i++) {
    if (String(vals[i][0]) === "shop_code") { settings.getRange(i + 1, 2).setValue(newCode); found = true; break; }
  }
  if (!found) settings.appendRow(["shop_code", newCode]);
  logAction(auth.email, "settings", "shop code changed", "", "", "", "", auth.device);
  return { success: true };
}

/* ---------------- Log & system sheets ---------------- */
function logAction(email, action, name, sheet, month, year, row, device) {
  const log = getSS().getSheetByName("السجل");
  if (!log) return;
  log.appendRow([new Date(), email, action, name, sheet, month, year, device || "Web", row || ""]);
}

function ensureSystemSheets_(ss) {
  if (!ss.getSheetByName("المستخدمين")) {
    ss.insertSheet("المستخدمين").appendRow(["Email", "Name", "Role", "Status", "Registered At", "Last Login"]);
  }
  let log = ss.getSheetByName("السجل");
  if (!log) {
    log = ss.insertSheet("السجل");
    log.appendRow(["Timestamp", "Email", "Action", "Name", "Sheet", "Month", "Year", "Device", "Row"]);
  } else if (String(log.getRange(1, 9).getValue()) !== "Row") {
    log.getRange(1, 9).setValue("Row");
  }
  if (!ss.getSheetByName("الإعدادات")) {
    const s = ss.insertSheet("الإعدادات");
    s.appendRow(["Key", "Value"]);
    s.appendRow(["shop_code", "1234"]);
    s.appendRow(["primary_owner", ""]);
    s.appendRow(["max_wrong_attempts", "5"]);
  }
  if (!ss.getSheetByName("المحذوفات")) {
    ss.insertSheet("المحذوفات").appendRow(["Original Sheet", "Row Data", "Deleted By", "Date"]);
  }
}

function setupSystemSheets() {
  ensureSystemSheets_(getSS());
  return { success: true };
}

function testAuth() {
  UrlFetchApp.fetch("https://www.google.com");
  return { success: true };
}
