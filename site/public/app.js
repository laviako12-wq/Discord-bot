{
  const { systems, templates, bundle } = window.BOT_DATA;
  const { SITE, GROUPS, HE, TEMPLATE_HE } = window;
  const $ = s => document.querySelector(s);
  const all = s => document.querySelectorAll(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const premium = systems.filter(s => s.premium);
  const free = systems.filter(s => !s.premium);
  const low = Math.min(...premium.map(s => s.price));
  let lang = 'he';
  let template = templates[0];
  let filter = 'all';

  const TEXT = {
    he: { title: 'בוט דיסקורד', count: (c, r) => `${c} חדרים ו-${r} רולים`, search: 'חיפוש מערכת', all: 'הכל', none: 'לא נמצאה מערכת כזאת.', every: 'כל מה שבחינם', price: `$${bundle} לכל מערכות ה-Premium, או מערכת אחת החל מ-$${low}`, other: 'English' },
    en: { title: 'Discord bot', count: (c, r) => `${c} channels and ${r} roles`, search: 'Search systems', all: 'All', none: 'No system matches that.', every: 'Everything in Free', price: `$${bundle} for every Premium system, or single systems from $${low}`, other: 'עברית' },
  };
  const desc = s => (lang === 'he' ? HE[s.key] : s.en);

  all('[data-en]').forEach(el => { el.dataset.he = el.innerHTML; });
  all('[data-name]').forEach(el => { el.textContent = SITE.name; });
  all('[data-link]').forEach(el => {
    const url = SITE[el.dataset.link];
    if (/^https:\/\//.test(url)) { el.href = url; el.hidden = false; }
  });

  function drawTemplate() {
    $('#tabs').innerHTML = templates.map(t => `<button type="button" data-k="${t.key}" aria-pressed="${t === template}">${esc(lang === 'he' ? TEMPLATE_HE[t.key] : t.label)}</button>`).join('');
    let i = 0;
    const pop = () => `style="--i:${i++}"`;
    $('#channels').innerHTML = template.categories.map(c => `<h4 class="pop" ${pop()}>${esc(c.name)}</h4>${c.channels.map(ch => `<span class="pop ch${ch.voice ? ' vo' : ''}" ${pop()}>${esc(ch.name)}</span>`).join('')}`).join('');
    $('#channels').scrollTop = 0;
    i = 0;
    $('#roles').innerHTML = `<h4>Roles</h4>${template.roles.map(r => `<span class="pop" ${pop()}>${esc(r)}</span>`).join('')}`;
    $('#count').textContent = TEXT[lang].count(template.categories.reduce((n, c) => n + c.channels.length, 0), template.roles.length);
  }

  function drawFilters() {
    const items = [['all', TEXT[lang].all], ...GROUPS.map((g, i) => [String(i), g[lang]]), ...(premium.length ? [['premium', 'Premium']] : [])];
    $('#filters').innerHTML = items.map(([k, label]) => `<button type="button" data-k="${k}" aria-pressed="${k === filter}">${esc(label)}</button>`).join('');
  }

  function drawList() {
    const q = $('#q').value.trim().toLowerCase();
    const shown = systems.filter(s => (filter === 'all' || (filter === 'premium' ? s.premium : GROUPS[filter].keys.includes(s.key)))
      && `/${s.command} ${s.name} ${s.en} ${HE[s.key]}`.toLowerCase().includes(q));
    $('#list').innerHTML = shown.map(s => `<article class="sys"><div><b>/${esc(s.command)}</b>${s.premium ? `<span class="tag">Premium $${s.price}</span>` : ''}</div><h3><bdi>${esc(s.name)}</bdi></h3><p>${esc(desc(s))}</p></article>`).join('');
    $('#none').textContent = shown.length ? '' : TEXT[lang].none;
  }

  function drawPlans() {
    $('#premium').hidden = !premium.length;
    all('a[href="#premium"]').forEach(a => { a.hidden = !premium.length; });
    $('#free').innerHTML = free.map(s => `<li>${esc(s.name)}</li>`).join('');
    $('#pro').innerHTML = `<li><b>${TEXT[lang].every}</b></li>${premium.map(s => `<li><b><bdi>${esc(s.name)}</bdi></b>${esc(desc(s))}</li>`).join('')}`;
    $('#price').textContent = TEXT[lang].price;
  }

  function setLang(next) {
    lang = next;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
    all('[data-en]').forEach(el => { if (lang === 'he') el.innerHTML = el.dataset.he; else el.textContent = el.dataset.en; });
    $('#lang').textContent = TEXT[lang].other;
    $('#lang').lang = lang === 'he' ? 'en' : 'he';
    $('#q').placeholder = TEXT[lang].search;
    $('#q').setAttribute('aria-label', TEXT[lang].search);
    document.title = `${SITE.name} · ${TEXT[lang].title}`;
    drawTemplate(); drawFilters(); drawList(); drawPlans();
  }

  $('#lang').onclick = () => {
    setLang(lang === 'he' ? 'en' : 'he');
    try { localStorage.setItem('lang', lang); } catch { /* storage blocked: the choice lasts for this visit */ }
  };
  $('#tabs').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    template = templates.find(t => t.key === b.dataset.k);
    drawTemplate();
    $(`#tabs [data-k="${template.key}"]`).focus();
  };
  $('#filters').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    filter = b.dataset.k;
    drawFilters(); drawList();
    $(`#filters [data-k="${filter}"]`).focus();
  };
  $('#q').oninput = drawList;
  $('#enter').onclick = () => {
    const joined = $('#joined').hidden;
    $('#joined').hidden = !joined;
    $('#enter').setAttribute('aria-pressed', joined);
    $('#entries').textContent = joined ? 49 : 48;
  };

  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch { /* storage blocked */ }
  setLang(saved === 'en' || saved === 'he' ? saved : /^(he|iw)/i.test(navigator.language) ? 'he' : 'en');
}
