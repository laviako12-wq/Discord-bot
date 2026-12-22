// Sticky Roles: members who leave and come back get their roles back (no dodging mutes, no lost ranks).
const { PermissionFlagsBits: P } = require('discord.js');
const store = require('../storage');

const cfg = id => (store.guild(id).stickyroles ||= { on: true, saved: {} });
const DANGER = [P.Administrator, P.ManageGuild, P.ManageRoles, P.BanMembers, P.KickMembers, P.ManageChannels];

async function onMemberRemove(m) {
  const c = cfg(m.guild.id);
  if (!c.on || m.user.bot) return;
  const ids = m.roles.cache.filter(r => r.id !== m.guild.id && !r.managed && !DANGER.some(p => r.permissions.has(p))).map(r => r.id);
  if (ids.length) { c.saved[m.id] = { roles: ids, at: Date.now() }; store.save(); }
}

async function onMemberAdd(m) {
  const c = cfg(m.guild.id);
  const s = c.saved[m.id];
  if (!c.on || !s) return;
  delete c.saved[m.id]; store.save();
  if (Date.now() - s.at > 180 * 864e5) return;
  const me = m.guild.members.me;
  const roles = s.roles.map(id => m.guild.roles.cache.get(id)).filter(r => r && r.position < me.roles.highest.position);
  if (roles.length) await m.roles.add(roles, 'Sticky Roles: gave back roles from before').catch(() => {});
}

const settings = {
  cfg,
  fields: [{ id: 'on', type: 'toggle', label: 'Sticky Roles', emoji: '🧲' }],
  status: c => `💾 Members with saved roles: **${Object.keys(c.saved).length}** · staff roles are never given back.`,
};

module.exports = {
  key: 'stickyroles',
  system: { name: 'Sticky Roles', emoji: '🧲', price: 2, desc: 'Members who leave and rejoin get their roles back, so nobody dodges a mute and nobody loses their rank. Staff roles are never restored. Set up with /config.', commands: [], buttons: [] },
  commands: [], onMemberAdd, onMemberRemove, settings, cfg,
};
