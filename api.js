const API_URL = "https://script.google.com/macros/s/AKfycbz1nwZ_yyZdfjbLjD2meFHXYaWf239qlUk0432fkrNFVzF_wwNOdNHV-tY1B-feUreYDw/exec";

async function apiCall(action, payload = {}) {
  // Phase 2: Using a dummy email. Phase 3 will add real Google Auth.
  const body = JSON.stringify({ action, ...payload, userEmail: "test@owner.com" });
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: body
    });
    return await response.json();
  } catch (error) {
    console.error("API Error:", error);
    return { success: false, error: "تعذر الاتصال بالخادم. تأكد من اتصالك بالإنترنت." };
  }
}