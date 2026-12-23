# PixelBot

- Every change that users can notice (a new system, command or option, a fix, a website change) needs an entry at the end of `src/changelog.js`, in the same pull request. The bot posts new entries in the updates room by itself after the deploy, so don't also post them with `/updates post`.
- Skip the entry for changes nobody can see, such as a refactor. Never put codes, secrets, security details or owner-only features in it: every server that follows the updates sees it.
