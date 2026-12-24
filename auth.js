/* auth.js - Google Identity Services sign-in, session, shop-code registration - نسخة نهائية */
const GOOGLE_CLIENT_ID = "1067892431392-r2099fod05og58850uao5s6397l3qd2f.apps.googleusercontent.com";
const SESSION_KEY = "tamween_session";
const ACTIVITY_KEY = "tamween_activity";
const INACTIVITY_LIMIT = 30 * 24 * 60 * 60 * 1000; // 30 يوم

let session = { token: null, expiry: 0, role: null, name: null, email: null };
let keeperStarted = false;
let promptTried = false;
let googleIdentityInitialized = false;
const SIGNED_OUT_KEY = "tamween_signed_out";

function loadGisScript() {
  return new Promise(function (resolve, reject) {
    if (window.google && google.accounts && google.accounts.id) { resolve(); return; }
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      if (existing.dataset.gisLoaded === "true") { resolve(); return; }
      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", function () { existing.remove(); reject(new Error("Google Identity Services failed to load.")); }, { once: true });
      return;
    }
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true; s.defer = true;
    s.onload = function () { s.dataset.gisLoaded = "true"; resolve(); };
    s.onerror = function () { s.remove(); reject(new Error("Google Identity Services failed to load.")); };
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
  const last = parseInt(localStorage.getItem(ACTIVITY_KEY) || "0", 10);
  if (last && Date.now() - last > INACTIVITY_LIMIT) localStorage.removeItem(SESSION_KEY);
  const saved = localStorage.getItem(SESSION_KEY);
  if (saved) {
    try { session = JSON.parse(saved); } catch (e) { session = { token: null }; }
    const appExpiry = Number(session.sessionExpiry) || tokenExpiry(session.appToken || "");
    if (session.appToken && appExpiry > Date.now() + 60 * 1000) {
      session.sessionExpiry = appExpiry;
      onAuthSuccess({ role: session.role, name: session.name, email: session.email,
        sessionToken: session.appToken, sessionExpiry: appExpiry });
      return;
    }
    if (session.token && session.expiry > Date.now() + 60 * 1000) {
      // Migrate an existing Google-token session to the long-lived app session.
      finishLogin({});
      loadGisScript().then(initializeGoogleIdentity).catch(function () {});
      return;
    }
    session = { token: null, expiry: 0, appToken: null, sessionExpiry: 0, role: null, name: null, email: null };
  }
  showLogin();
  loadGisScript().then(initializeGoogleIdentity).catch(function () {
    showLogin("\u062a\u0639\u0630\u0631 \u062a\u062d\u0645\u064a\u0644 \u062c\u0648\u062c\u0644\u060c \u062a\u0623\u0643\u062f \u0645\u0646 \u0627\u0644\u0625\u0646\u062a\u0631\u0646\u062a \u062b\u0645 \u062d\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649.");
    setTimeout(function () {
      loadGisScript().then(initializeGoogleIdentity).catch(function () {});
    }, 3000);
  });
}
function initializeGoogleIdentity() {
  if (!googleIdentityInitialized) {
    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: onGoogleCredential,
      auto_select: localStorage.getItem(SIGNED_OUT_KEY) !== "1",
      cancel_on_tap_outside: false
    });
    googleIdentityInitialized = true;
  }
  if (session.token && session.expiry > Date.now()) {
    startSessionKeeper();
    return;
  }
  renderGoogleButton();
  if (localStorage.getItem(SIGNED_OUT_KEY) !== "1") trySilentRefresh();
}

function prepareExplicitGoogleLogin() {
  showLogin();
  loadGisScript().then(function () {
    if (!googleIdentityInitialized) {
      google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: onGoogleCredential,
        auto_select: false,
        cancel_on_tap_outside: false
      });
      googleIdentityInitialized = true;
    }
    renderGoogleButton();
  }).catch(function () {});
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
    box.innerHTML = "<p class='login-hint'>دوس Ctrl+Shift+R لو الزرار مظهرش</p>";
  }
}

function onGoogleCredential(resp) {
  if (!resp || !resp.credential) return;
  promptTried = false;
  localStorage.removeItem(SIGNED_OUT_KEY);
  session.appToken = null;
  session.sessionExpiry = 0;
  session.token = resp.credential;
  session.expiry = tokenExpiry(resp.credential);
  saveSession(); touchActivity();
  finishLogin({});
}

async function finishLogin(extra) {
  const payload = Object.assign({ idToken: session.token }, extra);
  const res = await apiCall("login", payload);
  if (res.success) {
    if (!res.sessionToken) {
      showLoginError("\u062a\u0645 \u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062f\u062e\u0648\u0644\u060c \u0644\u0643\u0646 \u0627\u0644\u062e\u0627\u062f\u0645 \u0644\u0645 \u064a\u0646\u0634\u0626 \u062c\u0644\u0633\u0629 \u062f\u0627\u0626\u0645\u0629. \u0627\u0646\u0634\u0631 \u0645\u0644\u0641 Apps Script \u0627\u0644\u0623\u062d\u062f\u062b.");
      return;
    }
    onAuthSuccess(res);
    startSessionKeeper();
    return;
  }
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
  // Do not reopen Google One Tap every minute as the ID token approaches expiry.
  setInterval(touchActivity, 60 * 1000);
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
  session.role = res.role || session.role;
  session.name = res.name || session.name || "";
  session.email = res.email || session.email || "";
  if (res.sessionToken) {
    session.appToken = res.sessionToken;
    session.sessionExpiry = Number(res.sessionExpiry) || tokenExpiry(res.sessionToken);
  }
  saveSession(); touchActivity();
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appShell").classList.remove("hidden");
  document.getElementById("userName").textContent = session.name || session.email;
  document.getElementById("userRole").textContent = (session.role === "owner") ? "صاحب المحل" : "كاشير";
  onAuthReady();
}
function logout() {
  localStorage.setItem(SIGNED_OUT_KEY, "1");
  localStorage.removeItem(SESSION_KEY);
  session = { token: null, expiry: 0, role: null, name: null, email: null };
  promptTried = false;
  try { google.accounts.id.disableAutoSelect(); } catch (e) { }
  try { google.accounts.id.disable(); } catch (e) { }
  location.reload();
}

window.addEventListener("online", function() {
  if ((session.appToken && session.sessionExpiry > Date.now()) ||
      (session.token && session.expiry > Date.now())) {
    if (typeof loadNames === "function") loadNames();
  } else if (session.token) {
    trySilentRefresh();
  }
});
