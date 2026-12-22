{
  const { systems, templates, bundle } = window.BOT_DATA;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const byKey = Object.fromEntries(systems.map(s => [s.key, s]));
  const total = systems.reduce((a, s) => a + s.price, 0);
  const picked = new Set(['builder', 'tickets', 'welcome']); // a realistic starting order
  let lang = 'he';
  let template = templates[0];

  const TEXT = {
    he: {
      count: (c, r) => `${c} חדרים ו-${r} רולים נוצרים בתבנית הזאת`,
      roles: 'Roles', none: 'עוד לא נבחרו מערכות', copy: 'העתקת ההזמנה', all: `כל ${systems.length} המערכות ב-$${bundle} במקום $${total}`, clear: 'ניקוי הבחירה',
      isAll: `חבילת כל ${systems.length} המערכות`, better: `החבילה המלאה יוצאת זולה יותר: $${bundle}`,
      copied: 'ההזמנה הועתקה. מדביקים אותה בשרת הדיסקורד.', fail: 'ההעתקה לא הצליחה. ההזמנה:', bad: 'מזהה שרת הוא מספר של 17 עד 20 ספרות.', auto: 'עובד אוטומטית',
    },
    en: {
      count: (c, r) => `This template creates ${c} channels and ${r} roles`,
      roles: 'Roles', none: 'No systems picked yet', copy: 'Copy order', all: `All ${systems.length} systems for $${bundle} instead of $${total}`, clear: 'Clear selection',
      isAll: `Bundle of all ${systems.length} systems`, better: `The full bundle costs less: $${bundle}`,
      copied: 'Order copied. Paste it in our Discord server.', fail: 'Copying failed. Your order:', bad: 'A server ID is a number with 17 to 20 digits.', auto: 'Works automatically',
    },
  };

  document.querySelectorAll('[data-en]').forEach(el => { el.dataset.he = el.innerHTML; });
  document.querySelectorAll('[data-name]').forEach(el => { el.textContent = window.SITE.name; });
  if (/^https:\/\//.test(window.SITE.discordInvite)) document.querySelectorAll('[data-invite]').forEach(el => { el.href = window.SITE.discordInvite; el.hidden = false; });

  function drawTemplate() {
    $('#tabs').innerHTML = templates.map(t => `<button type="button" data-k="${t.key}" aria-pressed="${t === template}">${esc(lang === 'he' ? window.TEMPLATE_HE[t.key] || t.label : t.label.replace(/ \(.*/, ''))}</button>`).join('');
    $('#tname').textContent = template.label.replace(/ \(.*/, '');
    let i = 0;
    const pop = () => `style="--i:${i++}"`;
    $('#channels').innerHTML = template.categories.map(c => `<h4 class="pop" ${pop()}>${esc(c.name)}</h4>` + c.channels.map(ch => `<span class="pop ch${ch.voice ? ' vo' : ''}" ${pop()}>${esc(ch.name)}</span>`).join('')).join('');
    $('#channels').scrollTop = 0;
    i = 0;
    $('#roles').innerHTML = `<h4>${TEXT[lang].roles}</h4>` + template.roles.map(r => `<span class="pop" ${pop()}>${esc(r.name)}</span>`).join('');
    $('#count').textContent = TEXT[lang].count(template.categories.reduce((a, c) => a + c.channels.length, 0), template.roles.length);
  }

  function drawList() {
    // A system added to the bot but not yet to a group still shows up, in the last group
    const grouped = new Set(window.GROUPS.flatMap(g => g.keys));
    const rest = systems.filter(s => !grouped.has(s.key)).map(s => s.key);
    $('#list').innerHTML = window.GROUPS.map((g, gi) => {
      const keys = [...g.keys, ...(gi === window.GROUPS.length - 1 ? rest : [])].filter(k => byKey[k]);
      return `<fieldset><legend>${esc(g[lang])}</legend><div class="grid">${keys.map(k => {
        const s = byKey[k];
        const cmds = s.commands.slice(0, 4).map(c => `/${c}`).join(' ') + (s.commands.length > 4 ? ` +${s.commands.length - 4}` : '');
        return `<label class="sys"><input type="checkbox" id="sys-${k}" value="${k}"${picked.has(k) ? ' checked' : ''}><b><bdi>${esc(s.name)}</bdi></b><b dir="ltr">$${s.price}</b><p>${esc(lang === 'he' ? window.HE[k] || s.en : s.en)}</p>${cmds ? `<code>${esc(cmds)}</code>` : `<p>${TEXT[lang].auto}</p>`}</label>`;
      }).join('')}</div></fieldset>`;
    }).join('');
  }

  const order = () => {
    const keys = systems.filter(s => picked.has(s.key));
    const isAll = keys.length === systems.length;
    return { keys, isAll, sum: isAll ? bundle : keys.reduce((a, s) => a + s.price, 0) };
  };

  function drawOrder() {
    const t = TEXT[lang];
    const { keys, isAll, sum } = order();
    $('#sum').textContent = `$${sum}`;
    $('#barsum').textContent = `$${sum}`;
    $('#picked').textContent = !keys.length ? t.none : isAll ? t.isAll : keys.map(s => s.name).join(', ') + (sum > bundle ? `. ${t.better}` : '');
    $('#all').textContent = isAll ? t.clear : t.all;
    $('#copy').textContent = t.copy;
    $('#copy').disabled = !keys.length;
    $('#msg').textContent = '';
  }

  function setLang(next) {
    lang = next;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-en]').forEach(el => { if (lang === 'he') el.innerHTML = el.dataset.he; else el.textContent = el.dataset.en; });
    $('#lang').textContent = lang === 'he' ? 'English' : 'עברית';
    $('#lang').lang = lang === 'he' ? 'en' : 'he';
    document.title = window.SITE.name + (lang === 'he' ? ' · בוט דיסקורד' : ' · Discord bot');
    drawTemplate(); drawList(); drawOrder();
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
  $('#list').onchange = e => { if (e.target.checked) picked.add(e.target.value); else picked.delete(e.target.value); drawOrder(); };
  $('#all').onclick = () => {
    if (order().isAll) picked.clear(); else systems.forEach(s => picked.add(s.key));
    document.querySelectorAll('#list input').forEach(i => { i.checked = picked.has(i.value); });
    drawOrder();
  };
  $('#copy').onclick = async () => {
    const id = $('#sid').value.trim();
    if (id && !/^\d{17,20}$/.test(id)) { $('#msg').textContent = TEXT[lang].bad; $('#sid').focus(); return; }
    const { keys, isAll, sum } = order();
    const text = `Order: ${isAll ? 'All Systems Bundle' : keys.map(s => s.name).join(', ')}\nTotal: $${sum}${id ? `\nServer ID: ${id}` : ''}`;
    try { await navigator.clipboard.writeText(text); $('#msg').textContent = TEXT[lang].copied; } catch { $('#msg').textContent = `${TEXT[lang].fail} ${text}`; }
  };

  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch { /* storage blocked */ }
  setLang(saved === 'en' || saved === 'he' ? saved : /^(he|iw)/i.test(navigator.language) ? 'he' : 'en');
}
