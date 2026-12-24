/* api.js - single fetch layer to Apps Script (text/plain avoids CORS preflight) */
const API_URL = "https://script.google.com/macros/s/AKfycbzDvWnuEq1gtheDsBgQ-LiSH_UFcu-HrHSiz8Tna9WrKzeMgaU2Xubltf6rICKIvEVGnw/exec";

async function apiCall(action, payload) {
  payload = payload || {};
  touchActivity();
  if (!navigator.onLine) return { success: false, error: "OFFLINE", ar: "لا يوجد اتصال بالإنترنت." };
  const body = JSON.stringify(Object.assign({
    action: action,
    idToken: session.token || null,
    sessionToken: session.appToken || null,
    device: (navigator.userAgent || "Web").slice(0, 60)
  }, payload));
  try {
    const resp = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: body
    });
    const res = await resp.json();
    if (typeof res.ok === "boolean" && typeof res.success === "undefined") {
      res.success = res.ok;
    }
    if (res.error === "duplicate") {
      res.error = "DUPLICATE_WARNING";
      res.ar = res.ar || "الاسم موجود بالفعل في الشيت الوجهة.";
    }
    if (!res.success && ["INVALID_TOKEN", "SESSION_EXPIRED", "NOT_REGISTERED", "DISABLED"].indexOf(res.error) !== -1) {
      session.token = null;
      session.expiry = 0;
      session.appToken = null;
      session.sessionExpiry = 0;
      saveSession();
      showLogin(res.ar);
      if (typeof prepareExplicitGoogleLogin === "function") prepareExplicitGoogleLogin();
      else renderGoogleButton();
    }
    return res;
  } catch (err) {
    return { success: false, error: "NETWORK", ar: "تعذر الاتصال بالخادم. تأكد من الإنترنت." };
  }
}
