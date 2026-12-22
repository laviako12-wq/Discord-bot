{
  const { systems } = window.BOT_DATA;
  const { SITE, GROUPS } = window;
  const $ = s => document.querySelector(s);
  const all = s => document.querySelectorAll(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  let filter = 'all';

  all('[data-name]').forEach(el => { el.textContent = SITE.name; });
  all('[data-link]').forEach(el => {
    const url = SITE[el.dataset.link];
    if (/^https:\/\//.test(url)) { el.href = url; el.hidden = false; }
  });

  $('#nsys').textContent = systems.length;

  function drawFilters() {
    const items = [['all', 'All'], ...GROUPS.map((g, i) => [String(i), g.name])];
    $('#filters').innerHTML = items.map(([k, label]) => `<button type="button" data-k="${k}" aria-pressed="${k === filter}">${esc(label)}</button>`).join('');
  }

  function drawList() {
    const q = $('#q').value.trim().toLowerCase();
    const shown = systems.filter(s => (filter === 'all' || GROUPS[filter].keys.includes(s.key))
      && `/${s.command} ${s.name} ${s.desc}`.toLowerCase().includes(q));
    $('#list').innerHTML = shown.map(s => `<article class="sys"><svg viewBox="0 0 24 24" aria-hidden="true">${window.ICONS[s.key] || '<circle cx="12" cy="12" r="4"/>'}</svg><div><h3>${esc(s.name)}<code>/${esc(s.command)}</code></h3><p>${esc(s.desc)}</p></div></article>`).join('');
    $('#none').textContent = shown.length ? '' : 'No system matches that.';
  }

  $('#filters').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    filter = b.dataset.k;
    drawFilters(); drawList();
    $(`#filters [data-k="${filter}"]`).focus();
  };
  $('#q').oninput = drawList;
  document.title = `${SITE.name} · Free tickets, giveaways, levels and more`;
  drawFilters(); drawList();
}
