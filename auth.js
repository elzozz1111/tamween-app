/* auth.js - Google Identity Services sign-in, session, shop-code registration - نسخة نهائية */
const GOOGLE_CLIENT_ID = "1067892431392-r2099fod05og58850uao5s6397l3qd2f.apps.googleusercontent.com";
const SESSION_KEY = "tamween_session";
const ACTIVITY_KEY = "tamween_activity";
const INACTIVITY_LIMIT = 30 * 24 * 60 * 60 * 1000; // 30 يوم

let session = { token: null, expiry: 0, role: null, name: null, email: null };
let keeperStarted = false;
let promptTried = false;

function loadGisScript() {
  return new Promise(function (resolve, reject) {
    if (window.google && google.accounts && google.accounts.id) { resolve(); return; }
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener("load", resolve);
      existing.addEventListener("error", reject);
      return;
    }
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true; s.defer = true;
    s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
}

function tokenExpiry(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part)).exp * 1000;
  } catch (e) { return 0; }
}

function saveSession() { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
function touchActivity() { localStorage.setItem(ACTIVITY_KEY, String(Date.now())); }

async function initAuth() {
  try {
    await loadGisScript();
  } catch (e) {
    showLogin("تعذر تحميل جوجل، تأكد من النت... بنحاول تاني.");
    setTimeout(initAuth, 3000);
    return;
  }
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: onGoogleCredential,
    auto_select: true,
    cancel_on_tap_outside: false
  });
  const last = parseInt(localStorage.getItem(ACTIVITY_KEY) || "0", 10);
  if (last && Date.now() - last > INACTIVITY_LIMIT) localStorage.removeItem(SESSION_KEY);
  const saved = localStorage.getItem(SESSION_KEY);
  if (saved) {
    try { session = JSON.parse(saved); } catch (e) { session = { token: null }; }
    if (session.token && session.expiry > Date.now() + 60 * 1000) {
      const res = await apiCall("login", { idToken: session.token });
      if (res.success) { onAuthSuccess(res); startSessionKeeper(); return; }
      if (res.error === "INVALID_TOKEN") {
        trySilentRefresh();
        return;
      }
      session = { token: null };
      if (res.error !== "SHOP_CODE_REQUIRED") showLoginError(res.ar || "انتهت الجلسة، سجّل الدخول مرة أخرى.");
    } else {
      session = { token: null };
      trySilentRefresh();
      return;
    }
  }
  showLogin();
  renderGoogleButton();
  trySilentRefresh();
}

function trySilentRefresh() {
  if (promptTried) { showLogin(); renderGoogleButton(); return; }
  promptTried = true;
  try {
    google.accounts.id.prompt(function (notification) {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        showLogin();
        renderGoogleButton();
      }
    });
  } catch (e) {
    showLogin();
    renderGoogleButton();
  }
}

function renderGoogleButton() {
  const box = document.getElementById("gButton");
  if (!box) return;
  box.innerHTML = "";
  try {
    google.accounts.id.renderButton(box, {
      theme: "filled_blue", size: "large", shape: "rectangular",
      text: "signin_with", locale: "ar", width: 300
    });
  } catch (e) {
    box.innerHTML = "<p style='color:#c00'>دوس Ctrl+Shift+R لو الزرار مظهرش</p>";
  }
}

function onGoogleCredential(resp) {
  if (!resp || !resp.credential) return;
  promptTried = false;
  session.token = resp.credential;
  session.expiry = tokenExpiry(resp.credential);
  saveSession(); touchActivity();
  finishLogin({});
}

async function finishLogin(extra) {
  const payload = Object.assign({ idToken: session.token }, extra);
  const res = await apiCall("login", payload);
  if (res.success) { onAuthSuccess(res); startSessionKeeper(); return; }
  if (res.error === "SHOP_CODE_REQUIRED") { showShopCodeBox(); return; }
  if (res.error === "INVALID_TOKEN") {
    session.token = null;
    trySilentRefresh();
    return;
  }
  showLoginError(res.ar || "تعذر تسجيل الدخول.");
}

function submitShopCode() {
  const code = document.getElementById("shopCodeInput").value.trim();
  if (!code) { showLoginError("اكتب كود المحل أولاً."); return; }
  finishLogin({ shopCode: code });
}

function startSessionKeeper() {
  if (keeperStarted) return;
  keeperStarted = true;
  setInterval(function () {
    touchActivity();
    if (!session.token) return;
    if (session.expiry - Date.now() < 10 * 60 * 1000) {
      try { google.accounts.id.prompt(); } catch (e) { }
    }
  }, 60 * 1000);
}

function showLogin(msg) {
  document.getElementById("loginScreen").classList.remove("hidden");
  document.getElementById("appShell").classList.add("hidden");
  if (msg) showLoginError(msg);
}
function showLoginError(msg) {
  const el = document.getElementById("loginError");
  if (!el) return;
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
}
function showShopCodeBox() {
  document.getElementById("shopCodeBox").classList.remove("hidden");
  showLoginError("أول دخول لهذا البريد: اكتب كود المحل لإتمام التسجيل.");
}
function onAuthSuccess(res) {
  session.role = res.role; session.name = res.name || ""; session.email = res.email || "";
  saveSession(); touchActivity();
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appShell").classList.remove("hidden");
  document.getElementById("userName").textContent = session.name || session.email;
  document.getElementById("userRole").textContent = (session.role === "owner") ? "صاحب المحل" : "كاشير";
  onAuthReady();
}
function logout() {
  localStorage.removeItem(SESSION_KEY);
  session = { token: null, expiry: 0, role: null, name: null, email: null };
  promptTried = false;
  try { google.accounts.id.disableAutoSelect(); } catch (e) { }
  try { google.accounts.id.disable(); } catch (e) { }
  location.reload();
}

window.addEventListener("online", function() {
  if (session.token && session.expiry > Date.now()) {
    if (typeof loadNames === "function") loadNames();
  } else if (session.token) {
    trySilentRefresh();
  }
});
