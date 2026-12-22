{
  const { systems, templates } = window.BOT_DATA;
  const { SITE, GROUPS } = window;
  const $ = s => document.querySelector(s);
  const all = s => document.querySelectorAll(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const premium = systems.filter(s => s.premium);
  const free = systems.filter(s => !s.premium);
  let template = templates[0];
  let filter = 'all';

  all('[data-name]').forEach(el => { el.textContent = SITE.name; });
  all('[data-link]').forEach(el => {
    const url = SITE[el.dataset.link];
    if (/^https:\/\//.test(url)) { el.href = url; el.hidden = false; }
  });

  $('#ntpl').textContent = templates.length;

  function drawTemplate() {
    $('#tabs').innerHTML = templates.map(t => `<button type="button" data-k="${t.key}" aria-pressed="${t === template}">${esc(t.label)}</button>`).join('');
    let i = 0;
    const pop = () => `style="--i:${i++}"`;
    $('#channels').innerHTML = template.categories.map(c => `<h4 class="pop" ${pop()}>${esc(c.name)}</h4>${c.channels.map(ch => `<span class="pop ch${ch.voice ? ' vo' : ''}" ${pop()}>${esc(ch.name)}</span>`).join('')}`).join('');
    $('#channels').scrollTop = 0;
    i = 0;
    $('#roles').innerHTML = `<h4>Roles</h4>${template.roles.map(r => `<span class="pop" ${pop()}>${esc(r)}</span>`).join('')}`;
    $('#count').textContent = `${template.categories.reduce((n, c) => n + c.channels.length, 0)} channels and ${template.roles.length} roles`;
  }

  function drawFilters() {
    const items = [['all', 'All'], ...GROUPS.map((g, i) => [String(i), g.name])];
    $('#filters').innerHTML = items.map(([k, label]) => `<button type="button" data-k="${k}" aria-pressed="${k === filter}">${esc(label)}</button>`).join('');
  }

  function drawList() {
    const q = $('#q').value.trim().toLowerCase();
    const shown = systems.filter(s => (filter === 'all' || GROUPS[filter].keys.includes(s.key))
      && `/${s.command} ${s.name} ${s.desc}`.toLowerCase().includes(q));
    $('#list').innerHTML = shown.map(s => `<article class="sys"><svg viewBox="0 0 24 24" aria-hidden="true">${window.ICONS[s.key] || '<circle cx="12" cy="12" r="4"/>'}</svg><div><h3>${esc(s.name)}<code>/${esc(s.command)}</code>${s.premium ? `<span class="tag">$${s.price}</span>` : ''}</h3><p>${esc(s.desc)}</p></div></article>`).join('');
    $('#none').textContent = shown.length ? '' : 'No system matches that.';
  }

  function drawPlans() {
    $('#premium').hidden = !premium.length;
    all('a[href="#premium"]').forEach(a => { a.hidden = !premium.length; });
    $('#free').innerHTML = free.map(s => `<li>${esc(s.name)}</li>`).join('');
    $('#pro').innerHTML = `<li><b>Everything in Free</b></li>${premium.map(s => `<li>${esc(s.desc)}</li>`).join('')}`;
    all('[data-price]').forEach(el => { el.textContent = premium.map(s => `$${s.price}`).join(' + '); });
  }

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
  document.title = `${SITE.name} · Discord bot`;
  drawTemplate(); drawFilters(); drawList(); drawPlans();
}
