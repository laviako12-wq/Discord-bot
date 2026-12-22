// Extra systems. Each plugin exports: key, system (name, emoji, price, desc, commands, buttons), commands,
// handleCommand, and optionally handleButton, handleModal, onMessage, onReactionAdd, onReactionRemove,
// onVoice, onMemberAdd, onMemberRemove, onInviteCreate, onInviteDelete, start(client, enabled).
module.exports = [
  require('./starboard'),
  require('./tempvoice'),
  require('./counting'),
  require('./birthdays'),
  require('./invites'),
  require('./serverstats'),
  require('./afk'),
  require('./sticky'),
  require('./confessions'),
  require('./embeds'),
  require('./erlc'),
  require('./staff'),
];
