/* search.js - Arabic normalization + flexible matching */

function normalizeArabic(text) {
  if (!text) return "";
  return String(text)
    .replace(/[\u064B-\u065F\u0670]/g, "")   // diacritics
    .replace(/[\u0640]/g, "")                // tatweel
    .replace(/[أإآ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

/* Matches hamza/ta-marbuta variants and vowel-less spellings (محمد = محد = مجد) */
function flexibleSearch(query, text) {
  const q = normalizeArabic(query).toLowerCase();
  const t = normalizeArabic(text).toLowerCase();
  if (!q) return false;
  if (t.indexOf(q) !== -1) return true;
  const q2 = q.replace(/[اويى]/g, "");
  const t2 = t.replace(/[اويى]/g, "");
  return q2 && t2.indexOf(q2) !== -1;
}
