{
  const { SITE, HE, DASH_GROUPS, DASH_HE, LABEL_HE, ACTION_HE, OPTION_HE, CHOICE_HE, ICONS } = window;
  const $ = s => document.querySelector(s);
  const app = $('#app');
  const storage = { // blocked storage only means the choice is not remembered
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* not remembered */ } },
  };

  const TEXT = {
    he: {
      other: 'English', out: 'יציאה', title: 'ניהול הבוט', welcome: 'ניהול הבוט מהדפדפן', intro: 'נכנסים עם דיסקורד, בוחרים שרת ומשנים הגדרות. רואים כאן רק שרתים שיש לך בהם הרשאת ניהול שרת.', login: 'כניסה עם דיסקורד', privacy: 'דיסקורד מוסר לנו רק את השם, התמונה ורשימת השרתים שלך.',
      servers: 'השרתים שלך', pick: 'בחרו שרת לניהול', manage: 'לניהול', add: 'להוספת הבוט', without: 'שרתים בלי הבוט', noServers: 'לא מצאנו שרת עם הבוט שיש לך בו הרשאת ניהול שרת.', refresh: 'רענון הרשימה', owner: 'בעל הבוט', all: 'כל השרתים',
      home: 'סקירה', members: 'חברים', tickets: 'טיקטים פתוחים', giveaways: 'הגרלות פעילות', active: 'מערכות פעילות', search: 'חיפוש מערכת', none: 'לא נמצאה מערכת כזאת.', recent: 'שינויים אחרונים', noLog: 'עוד לא שינו כאן כלום.',
      settings: 'הגדרות', actions: 'פעולות', back: 'לכל המערכות', noPanel: 'למערכת הזאת אין מה להגדיר. היא עובדת לבד בתוך דיסקורד.', offNote: 'המערכת כבויה בשרת הזה. מפעילים אותה כדי לשנות הגדרות.', paid: 'זאת המערכת היחידה בתשלום, והיא לא פעילה בשרת הזה.', builder: 'בונים את השרת מתוך דיסקורד: כותבים /setup ועונים על השאלות.', buy: 'לקבלת Server Builder',
      setupFirst: 'קודם מקימים את המערכת בפעולה למטה, ואז ההגדרות יופיעו כאן.', 'erlc-on': 'שרת המשחק מחובר.', 'erlc-off': 'שרת המשחק עוד לא מחובר. מחברים אותו בפעולה ״חיבור שרת ER:LC״.',
      nothing: 'לא נבחר', allCh: 'כל החדרים', choose: 'בחירה', addCh: 'הוספת חדר', addOne: 'הוספה', save: 'שמירה', send: 'ביצוע', next: 'המשך', sure: 'בטוחים? לחיצה נוספת תבצע', where: 'באיזה חדר', optional: 'לא חובה', findUser: 'חיפוש לפי שם או מזהה', noUser: 'לא נמצא חבר כזה', yes: 'כן', no: 'לא', hidden: 'חדר או רול שלא מוצגים לך', high: ' (גבוה מדי)', noItems: 'אין עדיין פריטים',
      saved: 'נשמר', on: 'הופעלה', off: 'כובתה', posted: 'נשלח לחדר.', done: 'בוצע.', running: 'זה עוד רץ, הבוט ימשיך לבד.', loading: 'טוען…', slow: 'רשימת הפקודות בדיסקורד מתעדכנת תוך כמה שניות.',
      log: { on: 'הפעלה: ', off: 'כיבוי: ', set: 'שינוי הגדרה: ', run: 'פעולה: ' },
      ownerIntro: 'כאן נותנים Server Builder לשרת או לוקחים אותו. 0 ימים = בלי הגבלת זמן.', days: 'ימים', until: d => `עד ${d}`, forever: 'בלי הגבלה', price: (n, p) => `${n}: ${p}`,
      err: { 'signed-out': 'צריך להיכנס שוב.', 'login-failed': 'הכניסה לא הצליחה. נסו שוב.', cancelled: 'הכניסה בוטלה.', 'no-access': 'אין לך הרשאת ניהול בשרת הזה, או שהבוט לא נמצא בו.', 'no-permission': 'אין לך בדיסקורד את ההרשאה לפעולה הזאת.', 'too-many': 'יותר מדי בקשות. נסו שוב בעוד דקה.', offline: 'הבוט לא עונה כרגע. נסו שוב בעוד רגע.', starting: 'הבוט עולה עכשיו. נסו שוב בעוד רגע.', 'bad-channel': 'צריך לבחור חדר מתאים.', 'bad-role': 'הרול הזה כבר לא קיים.', 'role-too-high': 'הרול הזה גבוה מהרול שלך או של הבוט.', 'bad-number': d => `צריך מספר שלם בין ${d}.`, 'too-long': d => (d ? `הטקסט ארוך מדי. עד ${d} תווים.` : 'הטקסט ארוך מדי.'), required: 'חסר כאן משהו שחייבים למלא.', 'bad-option': 'אחד השדות לא תקין.', 'system-off': 'המערכת כבויה בשרת הזה.', paid: 'המערכת הזאת בתשלום.', expired: 'הטופס פג. פתחו אותו שוב.', 'need-sessions-channel': 'קודם בחרו חדר סשנים בהגדרות למעלה.', failed: d => `זה לא הצליח${d ? `: ${d}` : '.'}`, other: 'משהו השתבש. נסו שוב.' },
    },
    en: {
      other: 'עברית', out: 'Sign out', title: 'Dashboard', welcome: 'Manage the bot from your browser', intro: 'Sign in with Discord, pick a server and change its settings. You only see servers where you have Manage Server.', login: 'Sign in with Discord', privacy: 'Discord only shares your name, picture and server list.',
      servers: 'Your servers', pick: 'Pick a server to manage', manage: 'Manage', add: 'Add the bot', without: 'Servers without the bot', noServers: 'We found no server with the bot where you have Manage Server.', refresh: 'Refresh the list', owner: 'Bot owner', all: 'All servers',
      home: 'Overview', members: 'Members', tickets: 'Open tickets', giveaways: 'Active giveaways', active: 'Systems on', search: 'Search systems', none: 'No system matches that.', recent: 'Recent changes', noLog: 'Nothing was changed here yet.',
      settings: 'Settings', actions: 'Actions', back: 'All systems', noPanel: 'This system has nothing to set up. It works by itself in Discord.', offNote: 'This system is off in this server. Turn it on to change its settings.', paid: 'This is the only paid system, and it is not active in this server.', builder: 'You build the server inside Discord: type /setup and answer the questions.', buy: 'Get Server Builder',
      setupFirst: 'Set the system up with the action below first, then its settings show here.', 'erlc-on': 'Your game server is connected.', 'erlc-off': 'Your game server is not connected yet. Use the Connect action.',
      nothing: 'Not set', allCh: 'All channels', choose: 'Choose', addCh: 'Add a channel', addOne: 'Add', save: 'Save', send: 'Run', next: 'Continue', sure: 'Are you sure? Press again to run', where: 'In which channel', optional: 'optional', findUser: 'Search by name or ID', noUser: 'No member like that', yes: 'Yes', no: 'No', hidden: 'A channel or role you can\'t see', high: ' (too high)', noItems: 'Nothing here yet',
      saved: 'Saved', on: 'is on', off: 'is off', posted: 'Sent to the channel.', done: 'Done.', running: 'Still running. The bot will finish it.', loading: 'Loading…', slow: 'The command list in Discord updates within a few seconds.',
      log: { on: 'Turned on ', off: 'Turned off ', set: 'Changed ', run: 'Ran ' },
      ownerIntro: 'Give Server Builder to a server or take it back. 0 days = no time limit.', days: 'Days', until: d => `until ${d}`, forever: 'no time limit', price: (n, p) => `${n}: ${p}`,
      err: { 'signed-out': 'Please sign in again.', 'login-failed': 'Sign in did not work. Try again.', cancelled: 'Sign in was cancelled.', 'no-access': 'You don\'t have Manage Server there, or the bot is not in it.', 'no-permission': 'You don\'t have the Discord permission for this action.', 'too-many': 'Too many requests. Try again in a minute.', offline: 'The bot is not answering right now. Try again in a moment.', starting: 'The bot is starting. Try again in a moment.', 'bad-channel': 'Choose a channel that fits.', 'bad-role': 'That role no longer exists.', 'role-too-high': 'That role is above yours or the bot\'s.', 'bad-number': d => `Enter a whole number, ${d}.`, 'too-long': d => (d ? `Too long. Up to ${d} characters.` : 'Too long.'), required: 'Something required is missing.', 'bad-option': 'One of the fields is not valid.', 'system-off': 'This system is off in this server.', paid: 'This is a paid system.', expired: 'The form expired. Open it again.', 'need-sessions-channel': 'Choose a sessions channel in the settings above first.', failed: d => `That did not work${d ? `: ${d}` : '.'}`, other: 'Something went wrong. Try again.' },
    },
  };
  const saved = storage.get('lang');
  let lang = saved === 'en' || saved === 'he' ? saved : /^(he|iw)/i.test(navigator.language) ? 'he' : 'en';
  const t = k => TEXT[lang][k];
  const he = (map, key, fallback) => (lang === 'he' && map[key]) || fallback;
  const errorText = e => { const x = t('err')[e.code] || t('err').other; return typeof x === 'function' ? x(e.detail) : x; };

  // Every piece of text goes in as a text node, so names from Discord can never become HTML
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el[k] = v; else if (k === 'class') el.className = v; else if (k in el && k !== 'list' && k !== 'form') el[k] = v; else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
    return el;
  }
  function icon(key) {
    const box = document.createElement('div');
    box.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[key] || '<circle cx="12" cy="12" r="4"/>'}</svg>`; // our own file
    return box.firstChild;
  }
  function mascot() {
    const box = document.createElement('div');
    box.innerHTML = '<svg class="mascot" aria-hidden="true"><use href="#full"/></svg>';
    return box.firstChild;
  }
  const picture = (kind, x, cls = '') => {
    const hashed = x.icon || x.avatar;
    return hashed ? h('img', { class: `pic ${cls}`, src: `https://cdn.discordapp.com/${kind}/${x.id}/${hashed}.png?size=128`, alt: '' }) : h('span', { class: `pic ${cls}`, 'aria-hidden': 'true' }, [...(x.name || '?')][0]);
  };

  let toastTimer;
  function toast(text, bad) {
    $('#toast').replaceChildren(h('span', { class: bad ? 'bad' : '' }, text));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').replaceChildren(), bad ? 6000 : 2500);
  }

  async function api(path, body) {
    let r, data;
    try {
      r = await fetch(`/api/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Dashboard': '1' }, body: JSON.stringify(body) } : {});
      data = await r.json();
    } catch { throw Object.assign(new Error('offline'), { code: 'offline' }); }
    if (r.ok) return data;
    if (r.status === 401 && me) { me = null; draw(); }
    throw Object.assign(new Error(data.error), { code: data.error, detail: data.detail });
  }
  // Runs a change, blocks a second click, and says what went wrong
  async function busy(el, job) {
    if (el.disabled) return undefined;
    el.disabled = true;
    try { return await job(); } catch (e) { toast(errorText(e), true); return undefined; } finally { el.disabled = false; }
  }

  // ---------- Sign in ----------
  const clientId = new URL(SITE.botInvite).searchParams.get('client_id');
  const home = `${location.origin}/dashboard.html`;
  function signIn() {
    const state = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    storage.set('oauth', state);
    location.href = `https://discord.com/oauth2/authorize?${new URLSearchParams({ client_id: clientId, redirect_uri: home, response_type: 'token', scope: 'identify guilds', state })}`;
  }
  async function finishSignIn() {
    const back = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
    if (!back.has('access_token') && !back.has('error')) return;
    history.replaceState(null, '', location.pathname); // the token leaves the address bar before anything else happens
    const state = storage.get('oauth');
    storage.set('oauth', null);
    if (back.has('error')) return toast(t('err').cancelled, true);
    if (!state || back.get('state') !== state) return toast(t('err')['login-failed'], true);
    try { await api('login', { token: back.get('access_token') }); } catch (e) { toast(errorText(e), true); }
  }

  // ---------- State ----------
  let me = null;      // who is signed in
  let guild = null;   // the server being managed
  let sys = null;     // the open system
  let failure = null;
  let ready = false;  // nothing is shown until we know whether you are signed in
  const route = () => { const [, page, id, key] = location.hash.split('/'); return { page, id, key }; };
  const link = (id, key) => `#/server/${id}${key ? `/${key}` : ''}`;
  const about = s => (lang === 'he' ? HE[s.key] || DASH_HE[s.key] || s.desc : s.desc.replace(/ Set up with \/config\.?/, ''));

  let loads = 0;
  async function load() {
    const mine = ++loads, { page, id, key } = route();
    failure = null;
    try {
      if (!me) me = await api('me');
      if (page === 'server') {
        if (guild?.id !== id || !key) { const g = await api(`guild/${encodeURIComponent(id)}`); if (mine !== loads) return; guild = g; }
        const s = key ? await api(`guild/${encodeURIComponent(id)}/system/${encodeURIComponent(key)}`) : null;
        if (mine !== loads) return;
        sys = s;
      }
    } catch (e) {
      if (mine !== loads) return;
      if (e.code !== 'signed-out') failure = e;
    }
    ready = true;
    draw();
  }

  // ---------- Pages ----------
  function draw() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
    document.title = `${SITE.name} · ${t('title')}`;
    $('#brand').textContent = SITE.name;
    $('#lang').textContent = t('other');
    $('#lang').lang = lang === 'he' ? 'en' : 'he';
    $('#user').replaceChildren(...(me ? [picture('avatars', me), h('b', {}, me.name), h('button', { type: 'button', class: 'link', onclick: signOut }, t('out'))] : []));
    const { page, key } = route();
    app.replaceChildren(...(!ready ? [h('p', { class: 'dim' }, t('loading'))] : failure ? failed() : !me ? hello() : page === 'server' && guild ? shell(key && sys?.key === key ? systemPage() : overview()) : page === 'owner' && me.owner ? ownerPage() : servers()));
  }
  async function signOut() { try { await api('logout', {}); } catch { /* already signed out */ } me = null; guild = null; location.hash = ''; draw(); }

  const failed = () => [h('div', { class: 'hello' }, mascot(), h('h1', {}, errorText(failure)), h('a', { class: 'btn', href: '#/', onclick: () => { if (!location.hash || location.hash === '#/') load(); } }, me ? t('all') : t('refresh')))];
  const hello = () => [h('div', { class: 'hello' }, mascot(), h('h1', {}, t('welcome')), h('p', {}, t('intro')), h('button', { type: 'button', class: 'btn', onclick: signIn }, t('login')), h('p', {}, t('privacy')))];

  function servers() {
    const has = me.guilds.filter(g => g.bot), no = me.guilds.filter(g => !g.bot);
    const invite = g => `${SITE.botInvite}&guild_id=${g.id}&disable_guild_select=true`;
    return [
      h('div', { class: 'top' }, h('div', {}, h('h1', {}, t('servers')), h('p', {}, has.length ? t('pick') : t('noServers'))),
        me.owner && h('a', { class: 'btn quiet', href: '#/owner' }, t('owner')), h('button', { type: 'button', class: 'btn quiet', onclick: signIn }, t('refresh'))),
      h('div', { class: 'servers' }, has.map(g => h('a', { class: 'server', href: link(g.id) }, picture('icons', g, 'sq'), h('b', { dir: 'auto' }, g.name), h('span', { class: 'go' }, t('manage'))))),
      ...(no.length ? [h('h2', {}, t('without')), h('div', { class: 'servers' }, no.map(g => h('a', { class: 'server', href: invite(g), target: '_blank', rel: 'noopener' }, picture('icons', g, 'sq'), h('b', { dir: 'auto' }, g.name), h('span', { class: 'go' }, t('add')))))] : []),
    ];
  }

  function shell(content) {
    const { key } = route();
    const item = s => h('a', { href: link(guild.id, s.key), class: s.on ? '' : 'off', 'aria-current': key === s.key ? 'page' : null }, icon(s.key), h('bdi', {}, s.name));
    const side = h('aside', { class: 'side' }, h('a', { href: link(guild.id), 'aria-current': key ? null : 'page' }, h('b', { dir: 'auto' }, guild.name)), DASH_GROUPS.map(g => [h('h3', {}, g[lang]), ...g.keys.map(find).filter(Boolean).map(item)]).flat());
    const old = $('.side'), y = old ? old.scrollTop : 0;
    requestAnimationFrame(() => { side.scrollTop = y; });
    return [h('div', { class: 'shell' }, side, h('div', {}, content))];
  }
  const find = k => guild.systems.find(s => s.key === k);

  function flip(s, label) {
    return h('input', { type: 'checkbox', role: 'switch', class: 'switch', checked: s.on, disabled: !s.owned, 'aria-label': label || s.name, onchange: async e => {
      const el = e.target, r = await busy(el, () => api(`guild/${guild.id}/toggle`, { system: s.key, on: el.checked }));
      if (!r) { el.checked = s.on; return; }
      Object.assign(find(s.key), r);
      toast(`${s.name} ${r.on ? t('on') : t('off')}. ${t('slow')}`);
      if (sys?.key === s.key && route().key) await load(); else { s.on = r.on; el.closest('.card')?.classList.toggle('off', !r.on); $('#active').textContent = guild.systems.filter(x => x.on).length; }
    } });
  }

  function overview() {
    const cards = h('div', {});
    const card = s => h('div', { class: `card${s.on ? '' : ' off'}` }, icon(s.key), h('div', {}, h('a', { href: link(guild.id, s.key) }, h('bdi', {}, s.name)), s.paid && !s.owned ? [' ', h('span', { class: 'tag' }, `$${s.price}`)] : null, h('p', {}, about(s))), flip(s));
    const fill = q => {
      const groups = DASH_GROUPS.map(g => [g[lang], g.keys.map(find).filter(s => s && `${s.name} ${about(s)} ${s.desc}`.toLowerCase().includes(q))]).filter(([, l]) => l.length);
      cards.replaceChildren(...(groups.length ? groups.flatMap(([name, l]) => [h('h2', { class: 'group' }, name), h('div', { class: 'cards' }, l.map(card))]) : [h('p', { role: 'status' }, t('none'))]));
    };
    fill('');
    const number = (n, label, id) => h('div', {}, h('b', { id }, String(n)), h('span', {}, label));
    const when = new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' });
    return [
      h('div', { class: 'top' }, picture('icons', guild, 'sq'), h('div', {}, h('h1', { dir: 'auto' }, guild.name)), h('a', { class: 'btn quiet', href: '#/' }, t('all'))),
      h('div', { class: 'nums' }, number(guild.stats.members, t('members')), number(guild.stats.tickets, t('tickets')), number(guild.stats.giveaways, t('giveaways')), number(guild.systems.filter(s => s.on).length, t('active'), 'active')),
      h('input', { type: 'search', class: 'find', placeholder: t('search'), 'aria-label': t('search'), oninput: e => fill(e.target.value.trim().toLowerCase()) }),
      cards,
      h('h2', { class: 'group' }, t('recent')),
      guild.log.length ? h('ul', { class: 'log' }, guild.log.slice(0, 10).map(l => h('li', {}, h('span', {}, t('log')[l.what] || '', h('bdi', {}, l.detail), ' · ', h('bdi', {}, l.by)), h('time', {}, when.format(l.at))))) : h('p', { class: 'dim' }, t('noLog')),
    ];
  }

  // ---------- One system ----------
  const TEXTY = [0, 5];
  function channelSelect(value, { kinds = TEXTY, empty, onchange, id, required }) {
    const list = guild.channels.filter(c => kinds.includes(c.type)), groups = new Map();
    for (const c of list) { const p = c.parent || ''; if (!groups.has(p)) groups.set(p, []); groups.get(p).push(h('option', { value: c.id }, `${TEXTY.includes(c.type) ? '#' : ''}${c.name}`)); }
    const el = h('select', { id, required, onchange }, h('option', { value: '' }, empty || t('nothing')), value && !list.some(c => c.id === value) ? h('option', { value }, t('hidden')) : null,
      [...groups].flatMap(([p, o]) => (p ? h('optgroup', { label: p }, o) : o)));
    el.value = value || '';
    return el;
  }
  function roleSelect(value, { grant, empty, onchange, id, required }) {
    const el = h('select', { id, required, onchange }, h('option', { value: '' }, empty || t('nothing')), value && !guild.roles.some(r => r.id === value) ? h('option', { value }, t('hidden')) : null,
      guild.roles.map(r => h('option', { value: r.id, disabled: grant && !r.grant && r.id !== value }, `@${r.name}${grant && !r.grant ? t('high') : ''}`)));
    el.value = value || '';
    return el;
  }
  const chips = (list, name, remove) => h('div', { class: 'tags' }, list.map(x => h('button', { type: 'button', onclick: e => remove(x, e.currentTarget) }, h('bdi', {}, name(x)))));

  function setting(f) {
    const id = `f-${f.id}`;
    const send = async (el, value) => {
      const r = await busy(el, () => api(`guild/${guild.id}/set`, { system: sys.key, field: f.id, value }));
      if (!r) return false;
      sys = r.system;
      toast(r.note || t('saved'));
      return true;
    };
    // Lists are redrawn after a change; a plain field already shows its new value
    const redraw = async (el, value) => { if (await send(el, value)) row.replaceWith(setting(sys.fields.find(x => x.id === f.id))); };
    const revert = async (e, old) => { if (await send(e.target, e.target.value || null)) f.value = e.target.value; else e.target.value = old() || ''; };
    let ctl, hint = f.hint;
    if (f.type === 'toggle') ctl = h('input', { type: 'checkbox', role: 'switch', class: 'switch', id, checked: !!f.value, onchange: async e => { if (!await send(e.target, e.target.checked)) e.target.checked = !e.target.checked; } });
    else if (f.type === 'channel') ctl = channelSelect(f.value, { id, kinds: f.kind === 'category' ? [4] : TEXTY, onchange: e => revert(e, () => f.value) });
    else if (f.type === 'role') ctl = roleSelect(f.value, { id, grant: f.grant, onchange: e => revert(e, () => f.value) });
    else if (f.type === 'choice') { ctl = h('select', { id, onchange: e => revert(e, () => f.value) }, f.choices.map(c => h('option', { value: c.value }, he(LABEL_HE, c.label, c.label)))); ctl.value = f.value; } else if (f.type === 'channels') {
      const name = c => { const x = guild.channels.find(y => y.id === c); return x ? `#${x.name}` : t('hidden'); };
      ctl = [chips(f.value, name, (c, b) => redraw(b, f.value.filter(x => x !== c))), channelSelect('', { id, empty: f.value.length ? t('addCh') : t('allCh'), onchange: e => e.target.value && redraw(e.target, [...f.value, e.target.value]) })];
    } else if (f.type === 'list' || f.type === 'entry') {
      const input = h('input', { id, maxLength: f.type === 'list' ? 100 : f.max, dir: 'auto', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); add.click(); } } });
      const add = h('button', { type: 'button', class: 'btn quiet', onclick: e => { const v = input.value.trim(); if (v) redraw(e.target, f.type === 'list' ? [...f.value, v] : v); } }, t('addOne'));
      ctl = [Array.isArray(f.value) ? chips(f.value, x => x, (x, b) => redraw(b, f.type === 'list' ? f.value.filter(y => y !== x) : x)) : null, input, add];
    } else if (f.type === 'action') ctl = h('button', { type: 'button', class: 'btn quiet', id, onclick: e => send(e.target, null) }, t('send'));
    else {
      const number = f.type === 'number', now = () => (f.value ?? '') + '';
      const btn = h('button', { type: 'button', class: 'btn', hidden: true, onclick: async () => {
        const v = number ? (input.value === '' ? null : Number(input.value)) : input.value;
        if (await send(btn, v)) { f.value = sys.fields.find(x => x.id === f.id).value; input.value = now(); btn.hidden = true; }
      } }, t('save'));
      const input = h(f.long ? 'textarea' : 'input', { id, maxLength: number ? undefined : f.max, dir: 'auto', oninput: () => { btn.hidden = input.value === now(); }, onkeydown: e => { if (e.key === 'Enter' && !f.long) btn.click(); } });
      if (number) { input.type = 'number'; input.min = f.min; input.max = f.max; if (!hint) hint = `${f.min}-${f.max}`; }
      input.value = now();
      ctl = [input, btn];
    }
    const row = h('div', { class: `set${f.type === 'toggle' ? ' tog' : ''}` }, h('label', { htmlFor: id }, he(LABEL_HE, f.label, f.label), hint ? h('small', {}, he(LABEL_HE, hint, hint)) : null), f.type === 'toggle' ? ctl : h('div', { class: 'ctl' }, ctl));
    return row;
  }

  // ---------- Actions ----------
  const optionName = (a, o) => he(OPTION_HE, `${a.id}.${o.name}`, null) || he(OPTION_HE, o.name, null) || o.name.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

  function memberPicker(id) {
    let chosen = null, timer, turn = 0;
    const list = h('ul', {});
    const input = h('input', { id, type: 'search', autocomplete: 'off', placeholder: t('findUser'), oninput: () => {
      chosen = null; clearTimeout(timer);
      const q = input.value.trim(), mine = ++turn;
      if (!q) { list.replaceChildren(); return; }
      timer = setTimeout(async () => {
        try {
          const found = await api(`guild/${guild.id}/members?q=${encodeURIComponent(q)}`);
          if (mine !== turn) return;
          if (!found.length && /^\d{17,20}$/.test(q)) chosen = q; // someone who already left can still be banned by ID
          list.replaceChildren(...(found.length ? found.map(m => h('li', {}, h('button', { type: 'button', onclick: () => { chosen = m.id; turn++; input.value = `${m.name} (${m.user})`; list.replaceChildren(); } }, picture('avatars', m), h('bdi', {}, m.name), h('span', { class: 'dim' }, m.user)))) : chosen ? [] : [h('li', { class: 'dim', style: 'padding:10px 12px' }, t('noUser'))]));
        } catch (e) { toast(errorText(e), true); }
      }, 300);
    } });
    return { el: h('div', { class: 'picker' }, input, list), get: () => chosen };
  }

  function option(a, o) {
    const id = `o-${a.id}-${o.name}`;
    let el, get;
    if (o.type === 'User') { const p = memberPicker(id); el = p.el; get = p.get; } else if (o.type === 'Channel') {
      el = channelSelect('', { id, kinds: o.kinds || TEXTY, empty: t(o.required ? 'choose' : 'nothing') }); get = () => el.value || null;
    } else if (o.type === 'Role') { el = roleSelect('', { id, empty: t(o.required ? 'choose' : 'nothing') }); get = () => el.value || null; } else if (o.type === 'Boolean') {
      el = h('select', { id }, h('option', { value: '' }, t(o.required ? 'choose' : 'nothing')), h('option', { value: '1' }, t('yes')), h('option', { value: '0' }, t('no')));
      get = () => (el.value === '' ? null : el.value === '1');
    } else if (o.item || o.choices?.length) {
      el = h('select', { id }, h('option', { value: '' }, o.choices.length ? t(o.required ? 'choose' : 'nothing') : t('noItems')), o.choices.map((c, i) => h('option', { value: i }, he(CHOICE_HE, c.name, c.name))));
      get = () => { if (el.value === '') return null; const v = o.choices[el.value].value; return o.type === 'String' ? String(v) : Number(v); };
    } else if (o.type === 'Integer' || o.type === 'Number') {
      el = h('input', { id, type: 'number', min: o.min, max: o.max, step: o.type === 'Number' ? 'any' : 1 }); get = () => (el.value === '' ? null : Number(el.value));
    } else {
      el = h(o.maxLength > 200 ? 'textarea' : 'input', { id, maxLength: o.maxLength || 2000, dir: 'auto', autocomplete: 'off' });
      if (o.secret) el.type = 'password';
      get = () => el.value.trim() || null;
    }
    const box = el.matches('.picker') ? el.querySelector('input') : el;
    if (o.required) box.setAttribute('aria-required', 'true');
    return { name: o.name, required: o.required, get, box, row: h('div', { class: 'opt' }, h('label', { htmlFor: id }, optionName(a, o), o.required ? null : h('small', {}, t('optional')), lang === 'en' && o.desc ? h('small', {}, o.desc) : null), el) };
  }

  // The bot's reply: **bold**, `code`, [links](https://…) and Discord times, everything else as plain text
  function rich(text) {
    return String(text).split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^)\s]+\)|<t:\d+(?::\w)?>)/).filter(Boolean).map(p => {
      let m;
      if (/^\*\*.+\*\*$/s.test(p)) return h('b', {}, p.slice(2, -2));
      if (/^`.+`$/s.test(p)) return h('code', {}, p.slice(1, -1));
      if ((m = /^\[(.+)\]\((https:.+)\)$/.exec(p))) return h('a', { href: m[2], target: '_blank', rel: 'noopener noreferrer' }, m[1]);
      if ((m = /^<t:(\d+)/.exec(p))) return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(m[1] * 1000);
      return p;
    });
  }
  function result(r) {
    const parts = [];
    if (r.text) parts.push(h('p', {}, rich(r.text)));
    for (const e of r.embeds || []) parts.push(h('div', {}, e.title ? h('h4', {}, rich(e.title)) : null, e.text ? h('p', {}, rich(e.text)) : null, e.fields.map(f => h('p', {}, h('b', {}, rich(f.name)), ': ', rich(f.value)))));
    if (r.running) parts.push(h('p', {}, t('running')));
    if (!parts.length) parts.push(h('p', {}, r.posted ? t('posted') : t('done')));
    return h('div', { class: `out${/^❌/.test(r.text) ? ' bad' : ''}`, role: 'status', dir: 'auto' }, parts);
  }

  function action(a) {
    const box = h('details', { class: 'act', name: 'action' }, h('summary', {}, h('span', {}, he(ACTION_HE, a.id, a.label), lang === 'en' ? h('small', { class: 'dim', style: 'display:block;font-weight:400;font-size:15px' }, a.desc) : null)));
    const out = h('div', {});
    function form(fields, label, submit, danger) {
      let armed = null;
      const btn = h('button', { class: 'btn' }, label);
      const disarm = () => { clearTimeout(armed); armed = null; btn.textContent = label; btn.classList.remove('warn'); };
      return h('form', { noValidate: true, onsubmit: async e => {
        e.preventDefault();
        let first = null;
        for (const f of fields) { const v = f.get(), miss = (f.required && v === null) || (f.box.type === 'number' && !f.box.checkValidity()); f.box.setAttribute('aria-invalid', String(miss)); if (miss && !first) first = f; }
        if (first) { toast(t('err').required, true); first.box.focus(); return; }
        if (danger && !armed) { btn.textContent = t('sure'); btn.classList.add('warn'); armed = setTimeout(disarm, 5000); return; }
        disarm();
        out.replaceChildren(h('p', { class: 'dim' }, t('loading')));
        const r = await busy(btn, () => submit(Object.fromEntries(fields.map(f => [f.name, f.get()]))));
        out.replaceChildren();
        if (r) done(r);
      } }, fields.map(f => f.row), btn, out);
    }
    function main() {
      const fields = a.options.map(o => option(a, o));
      if (a.inChannel) { const f = option(a, { name: 'channel', type: 'Channel', required: true }); f.row.firstChild.replaceChildren(t('where')); f.where = true; f.name = '_where'; fields.unshift(f); }
      return form(fields, t('send'), ({ _where, ...options }) => api(`guild/${guild.id}/run`, { system: sys.key, action: a.id, channel: _where, options }), a.danger);
    }
    let view = main();
    const swap = next => { view.replaceWith(next); view = next; };
    function done(r) {
      if (r.modal) { // the bot asked for a second form (the embed builder)
        const fields = r.modal.fields.map(f => {
          const id = `m-${f.name}`, el = h(f.long ? 'textarea' : 'input', { id, maxLength: f.maxLength, dir: 'auto', placeholder: f.hint });
          el.value = f.value;
          return { name: f.name, required: f.required, box: el, get: () => el.value.trim() || (f.required ? null : ''), row: h('div', { class: 'opt' }, h('label', { htmlFor: id }, f.label), el) };
        });
        swap(form(fields, t('send'), values => api(`guild/${guild.id}/run`, { system: sys.key, modal: r.modal.token, fields: values })));
        fields[0].box.focus();
        return;
      }
      // Settings and pick lists may have changed: redraw the page and keep this action open with its answer
      sys = r.system;
      const y = scrollY;
      draw();
      const again = document.querySelector(`[data-action="${CSS.escape(a.id)}"]`);
      if (again) { again.open = true; again.querySelector('form').append(result(r)); }
      scrollTo(0, y);
    }
    box.dataset.action = a.id;
    box.append(view);
    return box;
  }

  function systemPage() {
    const s = sys, parts = [h('a', { class: 'link', href: link(guild.id), style: 'display:inline-block;line-height:44px' }, t('back')),
      h('div', { class: `top card${s.on ? '' : ' off'}`, style: 'background:none;padding:0' }, icon(s.key), h('div', {}, h('h1', { style: 'font-size:30px' }, h('bdi', {}, s.name)), h('p', {}, about(s))), flip(s))];
    if (!s.owned) return [...parts, h('div', { class: 'msgbar' }, h('p', {}, `${t('paid')} ($${s.price})`)), /^https:/.test(SITE.discordInvite) ? h('a', { class: 'btn', href: SITE.discordInvite, target: '_blank', rel: 'noopener' }, t('buy')) : null].filter(Boolean);
    if (!s.on) return [...parts, h('p', { class: 'msgbar' }, t('offNote'))];
    if (s.key === 'builder') return [...parts, h('p', { class: 'msgbar' }, t('builder'))];
    if (s.status) parts.push(h('p', { class: 'msgbar' }, t(s.status)));
    if (s.needsSetup) parts.push(h('p', { class: 'msgbar' }, t('setupFirst')));
    if (s.fields.length) parts.push(h('h2', {}, t('settings')), h('div', { class: 'box' }, s.fields.map(setting)));
    if (s.actions.length) parts.push(h('h2', {}, t('actions')), h('div', { class: 'box' }, s.actions.map(action)));
    if (!s.fields.length && !s.actions.length) parts.push(h('p', { class: 'msgbar' }, t('noPanel')));
    return parts;
  }

  // ---------- Bot owner ----------
  function ownerPage() {
    const list = h('div', { class: 'box' }, h('p', { style: 'padding:14px 0' }, t('loading')));
    const prices = h('p', {});
    const fill = d => {
      const p = d.paid[0];
      if (!p) return;
      prices.textContent = d.paid.map(x => t('price')(x.name, `${x.currency}${x.price}`)).join(' · ');
      list.replaceChildren(...d.servers.map(g => {
        const on = g.paid.includes(p.key), days = h('input', { type: 'number', min: 0, max: 3650, 'aria-label': t('days'), placeholder: t('days'), hidden: on });
        return h('div', { class: 'own' }, picture('icons', g), h('div', {}, h('b', { dir: 'auto' }, g.name), h('p', { class: 'dim' }, `${g.members} ${t('members')}${on ? ` · ${g.until ? t('until')(new Date(g.until).toLocaleDateString(lang)) : t('forever')}` : ''}`)), days,
          h('input', { type: 'checkbox', role: 'switch', class: 'switch', checked: on, 'aria-label': `${p.name}: ${g.name}`, onchange: async e => {
            const el = e.target, r = await busy(el, () => api('owner', { guild: g.id, system: p.key, on: el.checked, days: Number(days.value) || 0 }));
            if (r) { fill(r); toast(t('saved')); } else el.checked = on;
          } }));
      }));
    };
    api('owner').then(fill, e => list.replaceChildren(h('p', { style: 'padding:14px 0' }, errorText(e))));
    return [h('div', { class: 'top' }, h('div', {}, h('h1', {}, t('owner')), h('p', {}, t('ownerIntro')), prices), h('a', { class: 'btn quiet', href: '#/' }, t('all'))), list];
  }

  $('#lang').onclick = () => { lang = lang === 'he' ? 'en' : 'he'; storage.set('lang', lang); draw(); };
  addEventListener('hashchange', () => { scrollTo(0, 0); load(); });
  draw();
  finishSignIn().then(load);
}
