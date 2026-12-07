/* api.js - single fetch layer to Apps Script (text/plain avoids CORS preflight) */

const API_URL = "https://script.google.com/macros/s/AKfycbx5YcRrp28FICOz-BnAQal9seFKhlx2kliqrzI5WufR_H_R5amxX5PprRB4_7sdemoEDQ/exec";

async function apiCall(action, payload) {
  payload = payload || {};
  touchActivity();
  if (!navigator.onLine) return { success: false, error: "OFFLINE", ar: "لا يوجد اتصال بالإنترنت." };
  const body = JSON.stringify(Object.assign({
    action: action,
    idToken: session.token || null,
    device: (navigator.userAgent || "Web").slice(0, 60)
  }, payload));
  try {
    const resp = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: body
    });
    const res = await resp.json();
    if (!res.success && ["INVALID_TOKEN", "NOT_REGISTERED", "DISABLED"].indexOf(res.error) !== -1) {
      session.token = null;
      showLogin(res.ar);
      renderGoogleButton();
    }
    return res;
  } catch (err) {
    return { success: false, error: "NETWORK", ar: "تعذر الاتصال بالخادم. تأكد من الإنترنت." };
  }
}
