import re
s=open('scene13.html').read()
s=s.replace("const W=1080,H=1920;","const W=1920,H=1080;").replace("width:1080px;height:1920px","width:1920px;height:1080px").replace('width="1080" height="1920"','width="1920" height="1080"')
s=re.sub(r"#sub\{[^}]*\}","#sub{position:absolute;left:0;right:0;top:900px;text-align:center;color:#fff;font-size:56px;text-shadow:5px 5px 0 #222;padding:0 40px}",s,count=1)
s=re.sub(r"#hud\{[^}]*\}","#hud{position:absolute;left:50px;top:36px;font-size:54px;color:#ffd83a;text-shadow:5px 5px 0 #222;line-height:1.2}",s,count=1)
i=s.index("'cow','skin'");s=s[:i]+"'iron_block','red_concrete','glowstone','lime_wool','magenta_wool','light_blue_wool','orange_wool','bricks','oak_door_top','oak_door_bottom',"+s[i:]
s=s.replace("window.__scene=scene;","{\n"+open('long.js').read()+"\n}\nwindow.__scene=scene;",1)
s=s.replace("<style>","<style>*{font-variant-ligatures:none;font-feature-settings:\"liga\" 0}",1);assert "liga" in s
open('scene14.html','w').write(s)
