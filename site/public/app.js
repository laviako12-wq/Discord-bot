{
  const { systems } = window.BOT_DATA;
  const { SITE, GROUPS, LANGS, pickedLang } = window;
  const $ = s => document.querySelector(s);
  const all = s => document.querySelectorAll(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  let filter = 'all';
  let words = {};     // the texts of the language on screen, empty for English
  let names = {};     // system key -> [name, description] in that language
  const english = new Map([...all('[data-t]')].map(el => [el, el.textContent]));
  const say = (key, text) => words[key] || text;

  all('[data-name]').forEach(el => { el.textContent = SITE.name; });
  all('[data-link]').forEach(el => {
    const url = SITE[el.dataset.link];
    if (/^https:\/\//.test(url)) { el.href = url; el.hidden = false; }
  });

  $('#nsys').textContent = systems.length;

  function drawFilters() {
    const items = [['all', say('all', 'All')], ...GROUPS.map((g, i) => [String(i), say(`g${i}`, g.name)])];
    $('#filters').innerHTML = items.map(([k, label]) => `<button type="button" data-k="${k}" aria-pressed="${k === filter}">${esc(label)}</button>`).join('');
  }

  function drawList() {
    const q = $('#q').value.trim().toLowerCase();
    // The search finds the English name in every language, because the bot itself is in English
    const shown = systems.map(s => ({ ...s, label: names[s.key]?.[0] || s.name, about: names[s.key]?.[1] || s.desc }))
      .filter(s => (filter === 'all' || GROUPS[filter].keys.includes(s.key)) && `/${s.command} ${s.name} ${s.label} ${s.about}`.toLowerCase().includes(q));
    $('#list').innerHTML = shown.map(s => `<article class="sys"><svg viewBox="0 0 24 24" aria-hidden="true">${window.ICONS[s.key] || '<circle cx="12" cy="12" r="4"/>'}</svg><div><h3>${esc(s.label)}<code>/${esc(s.command)}</code></h3><p>${esc(s.about)}</p></div></article>`).join('');
    $('#none').textContent = shown.length ? '' : say('none', 'No system matches that.');
  }

  $('#filters').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    filter = b.dataset.k;
    drawFilters(); drawList();
    $(`#filters [data-k="${filter}"]`).focus();
  };
  $('#q').oninput = drawList;

  // ---------- Languages ----------
  const picker = $('#lang');
  picker.innerHTML = Object.entries(LANGS).map(([code, l]) => `<option value="${code}" lang="${code}">${esc(l.name)}</option>`).join('');

  let turn = 0;
  async function speak(code) {
    const mine = ++turn;
    let file = {};
    if (code !== 'en') {
      try {
        const r = await fetch(`lang-${code}.json`, { signal: AbortSignal.timeout(6000) });
        if (!r.ok) throw new Error(r.status);
        file = await r.json();
      } catch { code = 'en'; file = {}; } // the page still works in English
    }
    if (mine !== turn) return;
    const { font, rtl } = LANGS[code], root = document.documentElement;
    // Keeps a command such as /say in one piece inside a right-to-left sentence
    if (rtl) file = JSON.parse(JSON.stringify(file).replace(/\/[a-z][ \w]*\w/g, '\u2066$&\u2069'));
    words = file.text || {}; names = file.systems || {};
    if (font && !$(`link[data-font="${code}"]`)) {
      const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${font.replaceAll(' ', '+')}:wght@400;500;700;800&display=swap` });
      link.dataset.font = code;
      document.head.append(link);
    }
    root.lang = code; root.dir = rtl ? 'rtl' : 'ltr';
    root.style.setProperty('--font', font ? `'${font}'` : 'Rubik');
    english.forEach((text, el) => { el.textContent = say(el.dataset.t, text); });
    $('#q').placeholder = say('search', 'Search systems');
    $('#q').setAttribute('aria-label', say('search', 'Search systems'));
    $('#gear').setAttribute('aria-label', say('settings', 'Settings'));
    picker.value = code;
    document.title = `${SITE.name} · ${say('title', 'Free tickets, giveaways, levels and more')}`;
    drawFilters(); drawList();
    root.classList.remove('wait');
  }
  const gear = $('#gear'), panel = $('#settings');
  const open = on => { panel.hidden = !on; gear.setAttribute('aria-expanded', on); };
  gear.onclick = () => open(panel.hidden);
  document.addEventListener('click', e => { if (!e.target.closest('.settings')) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { open(false); gear.focus(); } });

  picker.onchange = () => {
    try { localStorage.setItem('lang', picker.value); } catch { /* not remembered */ }
    speak(picker.value);
  };
  speak(pickedLang());
}
