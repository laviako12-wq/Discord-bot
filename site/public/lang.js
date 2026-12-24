// The site's languages. English is written in index.html, every other language is in lang-<code>.json.
// To add one: add a line here and a file with the same keys. A missing text stays in English.
window.LANGS = {
  en: { name: 'English' },
  es: { name: 'Español' },
  pt: { name: 'Português' },
  fr: { name: 'Français' },
  de: { name: 'Deutsch' },
  it: { name: 'Italiano' },
  nl: { name: 'Nederlands' },
  pl: { name: 'Polski' },
  ru: { name: 'Русский' },
  uk: { name: 'Українська' },
  tr: { name: 'Türkçe' },
  he: { name: 'עברית', rtl: true },
  ar: { name: 'العربية', rtl: true },
  ur: { name: 'اردو', rtl: true },
  hi: { name: 'हिन्दी', font: 'Noto Sans Devanagari' },
  bn: { name: 'বাংলা', font: 'Noto Sans Bengali' },
  id: { name: 'Bahasa Indonesia' },
  vi: { name: 'Tiếng Việt', font: 'Be Vietnam Pro' },
  zh: { name: '简体中文', font: 'Noto Sans SC' },
  ja: { name: '日本語', font: 'Noto Sans JP' },
  ko: { name: '한국어', font: 'Noto Sans KR' },
};
// English, until they pick another language with the button
window.pickedLang = () => {
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch { /* blocked storage only means the choice is not remembered */ }
  return saved && Object.hasOwn(window.LANGS, saved) ? saved : 'en';
};
// Hides the page for a moment, so it doesn't show in English first. app.js shows it again.
if (window.pickedLang() !== 'en') document.documentElement.classList.add('wait');
