---
name: kingdebris-style-video
description: Make a vertical (9:16) "What if…?" Minecraft-style science short in the style of the YouTube channel King Debris, rendered from code (three.js + Playwright + ffmpeg). Use when asked for a KingDebris-style video, a Minecraft "what if / how much" short, or a 3D voxel explainer clip.
---

# KingDebris-style short

## Workflow rules (from the user)

- Deliver the finished video, not preview frames. Check contact sheets yourself, fix problems, then send the complete MP4. (This replaces the earlier rule of sending stills and waiting.)
- Every video ends with the character asking viewers to subscribe to the channel (voice and caption, SUBSCRIBE in red), and right after that something funny happens to the character. Vary the gag each time; in the milk chase a cow lands on them. See `t>=28` in `setHT` in `template/scene8.html`.
- The channel's theme is cows. Channel picture: `videos/channel-picture.png`, rendered by `template/avatar.cjs`.
- Never delete older videos; save a new version under a new name.
- The character uses the skin of Lavi121213. On-screen counters are plain text, no boxes.
- `scene10.html` is the newest scene, with the animation rig. `scene9.html` is the base (forest, path, corrected cow model, thousands of cows in a pile, `setDT`). Start new videos from it. The local server on port 8765 stops between turns: start it before rendering.

## Animation rig (`scene10.html`)

- `poseP({...})` poses the player (hips, upper body, head, arms, legs, squash); `gaitP(phase, w)` gives walk (`w=1`) to run (`w=2`). Advance the phase by distance / `stride(w)` so the feet do not slide.
- `poseC({...})` poses one cow (body pitch, head, four legs, squash) with `walkC(phase)` and `gallopC(phase)`. Use it for hero cows; the instanced crowd keeps the simple version.
- `dust(t, emitters)` makes dust for running and landing. Easing helpers are in `E`.
- Rules that worked: crouch before a jump, stretch in the air, squash on landing; the head moves before the body; arms lag behind the legs; hold a beat before a reaction. See the cow scare from 15 s in `setAT`.

## Effects and held items (`scene11.html`, `scene12.html`)

- `FX.burst` throws block chips, `FX.puff` makes smoke or star sprites, `FX.spr` draws one particle sprite (heart, note, glint, critical_hit, explosion_*, generic_*). Push them into `after` so they run once the camera is set. `glint` is green by itself: use `critical_hit` for yellow stars.
- Extra textures in `tex/`: `particle/` (heart, critical_hit, note, glint, flame, generic_0/3/5/7, explosion_0..15 step 3), `item/diamond_sword`, `item/diamond_pickaxe`, `block/destroy_stage_1/3/5/7/9`.
- `hold('sword'|'pick'|'milk'|'block'|'')` picks the held item. The grip pixel of a tool must sit inside the fist and the blade must point forward from it. `chop(t, hit)` lifts the tool and strikes exactly at `hit`; `swing` is for placing blocks. Check held items close up: the user noticed when they floated.
- Tower: jump, place the block under the feet at the top of the jump, land with a small squash.
- Growing cow: `poseC(...)` then `cow.scale.multiplyScalar(K)`.

## Placing narration

ElevenLabs word timestamps are up to 0.3 s off, and cutting by them chops words. Record the whole script in one take, convert it to a 44.1 kHz mono WAV, then run `template/audio/place.py in.wav out.wav <total> <t0> <t1> ...`: it cuts at the real silences and places each phrase. `cut.py` lists the phrases it finds.

## What the style is (from the channel's Shorts)

Studied from the titles and three frames each of: "What if the Nether Had ONE Hole in the Bottom?", "How Much Knockback Sends a Cow Around Minecraft?", "Could Every Mountain Fill Every Ocean?". Only stills were available (YouTube blocks video downloads from cloud IPs), so motion, pacing and audio below are inferred, not observed.

- **Format:** vertical 1080x1920, 20-45 s, one question as the whole premise.
- **Title:** an "What if…?" / "How much…?" / "Could every…?" question, absurdly large in scale.
- **Look:** real vanilla Minecraft, bright daytime, flowers and grass, a dark-skinned player with a small gold crown (the channel's character), often holding a diamond sword. Not a flat or toy look: textures are Minecraft-accurate.
- **Subtitles:** small, white, Minecraft pixel font with a thin dark shadow, centred around 60 % of the height, a few words at a time (e.g. "lake's empty,", "to see how much", "ONE block farther."). Key words are emphasised by capitals ("ONE"). Do NOT use huge outlined captions.
- **Counters:** Minecraft item-tooltip style tags (dark panel, purple border, small icon, label + number) near the top centre, e.g. "Water left 1,080,835", "Blocks to spare 59,213". The number ticks as the experiment runs.
- **Structure:** premise → set up a tiny version of the experiment → scale it up step by step with a visible running number → massive final scene (huge debris field, giant pyramid, sky full of cows) → payoff number or twist.
- **Camera:** close third-person shots, strong motion blur on fast movement, falling block debris, quick cuts between set-ups.
- **Audio:** voice-over narration in short lowercase-style phrases, matching the subtitles, plus Minecraft-like sound effects.

## Observed from screen recordings of the actual videos (frame by frame, 1 fps)

- **Cuts:** a new shot about every second; the camera rarely holds longer than 2-3 s.
- **Subtitles:** 1-3 words per chunk, white pixel font with a soft dark shadow, at about 60 % of the height; sentences are split across chunks ("Well, I figured" / "whatever" / "in a bucket.").
- **Counters:** dark purple tooltip near the top (about 13 % down) with an item icon (bucket, clock), a cyan label and a white value, and often a segmented progress bar underneath ("Lava lake 512 x 512", "Lava left 98 %", "Time in the air 5:50", "Blocks to spare 59,213").
- **Character:** a dark gunmetal blocky player with a gold crown, often shown huge in close-up from a low angle next to the subject.
- **Scale shots:** top-down view with a coloured circle showing the affected area; huge flying block debris; a white arc line showing a flight path against a black starry sky.
- **Sets:** small contained set-ups (a bed on a lava pool, a hay bale with a cow on it) that get scaled up; flowers and grass, blue sky with pixel clouds.
- **Frame:** the recordings were phone screen captures (UI overlays included); crop `in_h*0.83` from `in_h*0.065` to see only the video.

## Real Minecraft textures (user's instruction: do not invent textures)

`template/scene3.html` loads vanilla Minecraft textures from a `tex/` folder next to it (flat PNG names such as `grass_block_top.png`, `cow.png`; list in the `IMG` preloader). Do NOT commit them to the repo (Mojang assets). Fetch them each session with a sparse clone of the public mirror, then copy the files:

```
git clone --depth 1 --branch 1.21.4 --filter=blob:none --sparse https://github.com/InventivetalentDev/minecraft-assets mcassets
cd mcassets && git sparse-checkout set assets/minecraft/textures/block assets/minecraft/textures/entity
# copy block/<name>.png for every name in the IMG list, and entity/cow/cow.png -> tex/cow.png
```

Grass/leaves/ferns are grey in the pack and need the biome tint (grass 145,189,89; oak leaves 119,171,47). The cow uses the vanilla 64x32 UV layout (`boxUV`). The player uses a 64x64 skin PNG at `tex/skin.png` (UV-mapped with `boxUV`). Get a player's skin from Mojang, not from third-party sites (they return the default Steve skin for names they cannot resolve): `api.mojang.com/users/profiles/minecraft/<name>` gives the UUID, `sessionserver.mojang.com/session/minecraft/profile/<uuid>` gives a base64 `textures` property with the skin URL, download it over https from `textures.minecraft.net`. These hosts must be allowed in the environment. The HUD is plain outlined text, not a tooltip box (user's instruction). `template/scene3_painted.html` is the older version with hand-painted textures; only use it if the real assets cannot be fetched.

## Texture notes (from the user's reference frames)

His textures are muted and soft, not bright and high-contrast: grass averages about RGB (78,102,46) with low variance, cobblestone about (83,82,82) with dark crevices, shading is gentle. Use 32 px textures built from smooth blotch noise plus fine grain (see `paintS`, `grassTopF`, `cobbleF` in `template/scene3.html`), not 16 px per-pixel random colours. Keep sun intensity near 1.7 with a soft hemisphere light so colours do not blow out.

## Pipeline that works in this environment

`template/scene3.html` is the current Minecraft-style scene (hand-painted textures, noise terrain with mountains/snow/ores/sand, oak/birch/spruce trees, plants, a small village, shadows, debris) and `template/shots4.cjs` renders four stills from it. `index.html`/`render.cjs` is the older full-video renderer. `template/` holds a working renderer. Everything is deterministic: `window.setT(t)` draws the frame for time `t`.

1. `npm i three` next to `template/index.html`, then `python3 -m http.server 8765` in that folder (ES modules need http, not file://).
2. Edit the timeline block in `index.html` (the `S`, `EXP`, `R` constants and the caption strings) for the new idea.
3. Render in parallel (4 cores ≈ a couple of minutes for 30 s): `for i in 0 1 2 3; do node render.cjs $i <frames> 4 & done; wait`. Playwright's Chromium is preinstalled; `require('playwright')` may need `NODE_PATH` or an absolute path.
4. Look at a contact sheet (`ffmpeg … select='not(mod(n,75))',tile=6x3`) before encoding.
5. Sound effects with ffmpeg (`anoisesrc` + `lowpass`/`afade`, `adelay` to the explosion times), then encode `libx264 -crf 24 -pix_fmt yuv420p` (≈17 MB for 31 s).
6. Sound: `template/sfx/make_sfx.sh` synthesises explosions, fuse hiss, whoosh and an ambient pad with ffmpeg (no assets needed).
7. Voice-over (ElevenLabs, voice Jordan `y405PAAj7Xxugwg5WxfE`, `eleven_v4`, one `creative_generate_speech` call per line, `generations_count` 1): the free tier returns "busy" after about 4 parallel calls, so send them in small batches. The signed `storage.googleapis.com` fallback URLs were refused by the permission classifier; only `elevenlabsusercontent.com` download URLs should be fetched, and that host must be allowed in the environment first. Old note: ElevenLabs `creative_generate_speech`, but the audio download host is not allowed by default; ask for it before relying on it.

## Known gaps in the template (fix when reusing)

- The first version used huge yellow outlined captions and flat-noise textures. Switch to small pixel-font subtitles and tooltip-style counters as described above (CSS in `index.html`: `#sub`, `#hud`).
- Textures are procedurally generated 16x16 noise, not real Minecraft assets (do not copy the game's textures); the cow and TNT are simple boxes. Add a crowned player character.
- No motion blur; add by blending 2-3 sub-frames per output frame for fast moves.
- Video is 17 MB; keep `videos/` out of git unless the user asks.

## Long videos (16:9, about 5 minutes)
- `template/long.js` + `build14.py` build `scene14.html`: a shot list (`SHOTS`: start, end, function), 12 rigged cows (`CR[i].p({...})`), instanced block pools (`bx(kind,x,y,z,...)`), sets (pen with gate, house, hut, rocket, party floor), day cards and timed captions (`VO`).
- `render14.cjs` skips frames that already exist, so an interrupted render can continue.
- `audio/fx_long.py` makes the effects and a different tune for each part of the story.
- Turn off font ligatures: in the pixel font "fi" looks like "A" ("find" reads as "And"). Write numbers as words, because 2, 5 and 8 look alike.

## Rules for every new video
- Every video has a cow in it as a main character.
- Every video plays in a different place. Used so far: the green forest valley (all the first videos), the snowy mountains (`hide.js`, `build15.py`), the desert (`taxi.js`) the Nether (`nether.js`), the ocean island (`island.js`) and the deep dark (`warden.js`, with a rigged Warden), the red canyon (`speed.js`, loops: `loop:true` skips the fades) and the village at night (`zombies.js`, crowd of 100 zombies as instanced parts), the big city (`city.js`), the cherry valley and the moon (`moon.js`). `herd.js` draws up to 9,000 cows with one merged mesh: `K(x,y,z,ry,rx,rz,k)`. the farm (`long2.js`) and the beach (`legs2.js`). the mushroom fields (`creep.js`, with a crowd of up to 9,000 creepers) and a school (`class.js`, cows with glasses). the snow mountains (`kick.js`), a jungle (`anvil.js`), an orange autumn forest with a house (`prank.js`) and a castle (`queen.js`). a savanna with a railway (`train.js`) and a hospital room (`doctor.js`). flower fields with windmills (`chase.js`) and a boat at sea (`boat.js`). a bathroom, a street that floods and a school (`shower.js`). Next ones: the End, amusement park, volcano, underwater, supermarket.
- Never show the void or the edge of the world: the land goes on to the horizon (large terrain plus a mountain ring inside the fog). Check every camera direction, not only the main one.
- Keep a circle of about 19 blocks around the set free of trees, so that the camera never ends up inside leaves.
- Look at frames from every shot before the full render, and fix what looks bad first.

## Thumbnails (long videos)
- `thumb.js` + `build14t.py` (scene), `thumb.html` + `thumb.cjs` (layout, 1280×720, under 2 MB). Two halves with a white slanted line, one big face in each half, at most two words a side.
- Keep the bottom right corner free: YouTube puts the video length there.

## Fastest way to make a new short
`python3 buildS.py <world>` puts together `scene13.html`, the block kit from `long.js`, `engine.js` (`run(name,{end,vo,shots,env})`) and a story file (`taxi.js` and `nether.js` are examples). Check frames with `shotsS.cjs`, render with `renderS.cjs`. A new place needs a terrain function, textures and an `env()` in `buildS.py`.

## What works on YouTube Shorts (looked up 30 December 2026)
- Our first short (cow taxi, 42 s): 51.2% kept watching, 18 s average. The opening was two characters standing still.
- Start with the payoff: the craziest moment in the first second, then the story. No standing, walking or explaining first.
- KingDebris's most viewed titles have a huge number and something at stake for "you" or "me": "Can You Survive 1,000,000 Arrows At Once?" (6.3M), "Can a Million Snowballs Keep Me in the Air?" (1.3M). The calm information questions are near the bottom ("How Much Would a Minecraft Village Cost", 46K).
- Vary the first line. Don't open every video with "What if". Mix: first person ("I made it rain 10,000 cows"), a challenge ("Can I outrun 1,000,000 cows?") and a "what if".
- Length: no proof that shorter is always better. A study of 916,086 Shorts found that 46-60 s did better than 21-30 s. Cut dead time, not the story.
- Short, wordless jokes that everybody knows travel furthest ("Losing your stuff in Minecraft", 90M).
- Nice extra: make the last frame lead back into the first one, so that the video loops.

## File names
The person uploads the files themselves, and YouTube takes the title from the file name. Name each finished video exactly like its title: spaces are fine, but no `#`, `?`, `:` or emoji, because they break links or aren't allowed in Windows file names.
- Dark places: brighten in ffmpeg with `eq=gamma=1.35:contrast=1.05:saturation=1.2`, because dark videos are hard to see on a phone.

## First real numbers: cow taxi (42 s, about 500 views, 30 December 2026)
- 53.8% kept watching, 21 s average (50% of the video), 89% of the views from the Shorts feed. At 126 views it was 51.2% and 18 s.
- Retention graph (the axis was cut off, so the seconds are read from the shape): the steep fall is at about 4-13 s, the slow part (she asks nothing, turns around and walks). It is flat at about 13-30 s, from the gallop on: whoever reaches the action stays. It falls again from about 30 s, at "how much" and "subscribe", before the kick.
- So: the first 10 seconds need action, not set-up. Put the best action scene at 3-6 s. Say "subscribe" in under 2 seconds and start the last joke during it, not after it.
- The person likes videos full of cows (a million and more). Use `herd.js` often.
- Set `loop:true` in `run()` so that there is no black fade: the first frame of a short must already show the action.

## Narration without ElevenLabs (free, no credits)
- `audio/say.py` speaks with the open Kokoro voice model (Apache 2.0), on the machine itself: `python say.py am_puck 1.1 out.wav "phrase one" "phrase two"`. Then convert to 44.1 kHz and use `cut.py` and `place.py` as usual.
- Setup, in a separate folder: `python3 -m venv env && env/bin/pip install kokoro-onnx soundfile`; `npm pack --ignore-scripts kokoro-q8-shards@1.0.0 kokoro-js@1.2.1`; unpack both; join `kokoro-q8.part0..5.bin` into `kokoro-q8.onnx` (check the sha256 in its README); copy `voices/*.bin` from kokoro-js into `voices/`. Don't commit the weights (92 MB).
- Male voices: am_michael, am_puck, am_fenrir, am_eric, am_liam, am_echo. Write exclamation marks for energy.
- The person chose **am_liam** (number 5) as the voice of the channel, speed about 1.12. Use it for new videos instead of ElevenLabs.
- Shorts thumbnails (1080×1920): `thumbv.html` + `thumbv.cjs`, words in the top third, both faces large and uncovered.

## Study of King Debris's two most popular shorts (60-67 s, sent by the person)
"Can You Survive 1,000,000 Arrows At Once?" and "How Many Blocks Can 1 Pickaxe Swing Mine?"
- First 2 s: the question is asked while the biggest picture of the video already happens (a whole mountain falls apart). Then it cuts to the small case.
- Somebody is speaking almost all the time: only 6-8% of the video is quiet, never more than 0.5 s. (Ours had long gaps.) Captions show 2-3 words at a time, in step with the voice, with the key word in CAPITALS.
- One simple rule is explained early with a clear picture ("it breaks every connected block of the same type", "after a hit I can't be hurt for half a second"). The rule then causes the surprise later, twice.
- Escalation: 1 → 10 → a million. A small counter with an icon shows the number (blocks, hearts, tick 5 of 10).
- Tension before the answer: the last arrow arrives in slow motion, tick by tick.
- "Subscribe" comes in the MIDDLE, at the most exciting moment (tick 5 of 10), as part of the scene (a billboard in the arena, a golden ticket). The answer comes after it, so nobody leaves.
- The last line leads back into the first line ("which makes me wonder... how many blocks can I mine"), so the video loops.
- A friend character makes a mistake that makes things worse.
- Almost every picture changes within 2-4 s, and the camera always moves.

"Can 1,000,000 Players Skip the First Night in Minecraft?" (75 s, the person likes it)
- A goal with a deadline: a million beds before the night, with a clock and "beds 523,559 / 1,000,000" on screen.
- 1 player becomes 1,000,000 in the first 4 s in ONE camera move: it starts on one face and flies up until the whole valley is full.
- Joke planted early, paid off at the end: he steals a bed from a villager ("Sorry, buddy"). At the end 999,999 sleep, the one who ruins it is he himself, because the villager took the bed back ("Sorry, buddy", now said by the villager).
- Almost there, but not quite: "three beds short". Small, silly reason (three players each hold one wool of a different colour, next to each other).
- "Subscribe" is not said at all: it is only a wooden sign in the background of the last scene.
- Mix of huge views (from above) and small funny close-ups of single characters.
- Use the methods, never the story: our videos have their own ideas, with cows.

## Numbers after the first night (31 December 2026)
- Cow taxi (42 s): 1.1K views after 13 h, 22 likes, 5 comments, 53.8% kept watching, 21 s average = 50% of the video.
- Cow in the Nether (36 s): 26 views in the first 53 minutes, then 1K after 11 h, 17 likes, 53.2% kept watching, 21 s average = 58% of the video.
- So: never judge a short in its first hours. Views come in waves with flat parts of about 40 minutes between them. Both openings lost almost half of the people, so a stronger first second is the thing to improve; compare with the videos that start in the action (from 3 January).

## Really silly videos
- The person asked for "the dumbest video you can". What works: change ONE thing about the cow's body and take it seriously (too long, wrong legs). `silly.js` has the parts: `vis()` hides head or legs, `longCow(path,length)` stretches her along any path (with a lump of food inside), `four()` gives legs of any length, `manCow()` stands on human legs.
- `audio/script.py` reads `[[time,"text with *key* words"],...]`, speaks it with the channel voice, places it, and writes the captions in 2-3 words, in step with the voice (`VOX`).
- "The cow bullies me" stories: `ouch.js` has the kick pose, the flight with a spin around the middle of the body (`PF`), anvils (`anv`) and things worn on a cow's head (`headBox`: crown, helmet, headband).

## The voice (chosen by the person, replaces the earlier "voice 5" set-up)
- The small q8 model sounded cheap. Use `audio/live.py` with the full fp32 weights (npm `kokoro-fp32a/b/c-shards`, joined in order into `kokoro-fp32.onnx`): `am_liam`, push 1.15, a little more pitch and speed on "!" lines, then the `studio` chain.
- New script: `script.py` for times and captions, then `revoice.py name total` to speak it with this voice in the same length per phrase. Pause the render for the minute it takes: they fight over the processor.

## Long 16:9 videos out of the shorts' worlds
- `buildL.py world story cut out` takes the block world of a short, widens it to 1920x1080 and puts a chapter on top. One chapter = one world = one script (`c1`...`c6b`, "What If COWS Replaced HUMANS", 4:46). `cow8.js` has the shared props: cars, hats, signs (`sig`), crowds (`crowdG`), hearts, `cap()` for the time in the corner.
- Never stop (SIGSTOP) a render for longer than about 25 s: the browser calls time out and the render dies. Finished frames are kept, so just start it again.

## Fewer "subscribe" lines (the person asked, 31 December)
- From now on most videos do NOT ask to subscribe: no sign, no line. This replaces the older rule that every video has one. At most about one video in four or five, and only when it is part of the joke.
- Better: the audience runs the story. "Every subscriber = 1 more cow chasing me", "Every comment drops a cow on my boat". Count up 1, 10, 100, 1,000, 1,000,000, and never claim a real number of the channel.

## Upload plan
- Long 16:9 video every Sunday, shorts on all days. 3 January: smarter cows. 10 January: cows replaced humans. The next long one is needed for 17 January.

## Learned from Milky Studios (2 January, public numbers; half of our search views are people looking for them)
- 300K to 7M views per short, one or two a day. Since 27 December almost every title starts with the same words ("In this town, ..."), then ONE absurd thing that goes wrong.
- The biggest ones are about everyday life everybody knows: mom can't hear me, dad won't wake up and I'm late for school, I forgot the chicken in the freezer.
- Use the method, not their name, words, or stories. Ours: one returning frame of our own, a normal family problem, and the cow makes it worse.

## The next level (2 January): use this for every new video
- `template/pro.js`: living faces. `P2(u => pose, u, t, {mood, gx, say})` instead of `PP`, `K2(i, u => pose, u, t, {mood, chew, say})` instead of `CR[i].p`, `C2(t, pos, look, fov, {punch})` instead of `C_`. The mouth follows the voice, eyes blink and look, brows show calm/angry/scared/sad/happy/flat/shock/sly. Head and arms arrive a little after the body, landings squash, the camera is never quite still, captions pop. Give the pose as a function of time so it can look back.
- `template/audio/act.py name total`: speech with feelings (`shout panic whisper flat sad happy angry`) and more than one character (`me`, `mom`). It also writes the loudness that moves the mouth.
- `fx_pause.py` head: stereo effects with a place and a room. `at(pan, reverb)` before the sounds that come from there. Aim for about -13 LUFS: two channels measure louder than one.
- Example: `pause.js` (living room, a game drawn live on the television).
- The person approved this look on 2 January ("yes"): it is the standard now. `news.js` is the first episode of a series they asked for, COW NEWS: studio, lower third and text line (`tick`), pictures on the big screen (`scr`), a field reporter who is him with a moustache (voice `rep`), and the cow as co-host.
