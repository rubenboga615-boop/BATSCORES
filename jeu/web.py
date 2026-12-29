"""python3 web.py <exported folder> <site folder>: packs the web export and makes it lie down on a phone held upright."""
import gzip, json, os, re, sys
a, b = sys.argv[1:]; os.makedirs(b, exist_ok=True); t = {}
for n, m in (("index.wasm", "moteur.bin"), ("index.side.wasm", "corps.bin"), ("etoffe.web.wasm", "etoffe.bin"), ("index.pck", "jeu.bin")):
    d = gzip.compress(open(f"{a}/{n}", "rb").read(), 9, mtime=0); open(f"{b}/{m}", "wb").write(d); t[m] = len(d)
for n in ("index.audio.worklet.js", "index.audio.position.worklet.js"): open(f"{b}/{n}", "w").write(open(f"{a}/{n}").read())
s = open(f"{a}/index.js").read()
def change(x, y):
    global s
    assert x in s, x; s = s.replace(x, y)
change("window.innerWidth*scale", "(debout()?window.innerHeight:window.innerWidth)*scale")
change("window.innerHeight*scale", "(debout()?window.innerWidth:window.innerHeight)*scale")
m = re.search(r"computePosition:function\(evt,rect\)\{", s); assert m
s = s[:m.end()] + "if(debout()){const c=GodotConfig.canvas;return[(evt.clientY-rect.y)/rect.height*c.width,(rect.right-evt.clientX)/rect.width*c.height]}" + s[m.end():]
# At the end of every picture the glue asked the graphics chip two things it can know by itself; each time everything waited for the answer.
change("_glEnable=x0=>GLctx.enable(x0)", "_glEnable=x0=>{if(x0==3089)GLctx.ciseaux=true;GLctx.enable(x0)}")
change("_glDisable=x0=>GLctx.disable(x0)", "_glDisable=x0=>{if(x0==3089)GLctx.ciseaux=false;GLctx.disable(x0)}")
change("prevScissorTest=gl.getParameter(3089)", "prevScissorTest=!!gl.ciseaux")
change("gl.getParameter(34921)", "(context.maxAttribs||(context.maxAttribs=gl.getParameter(34921)))")
m = re.search(r"getPixelRatio:function\(\)\{return ([^}]*)\}", s); assert m, "ratio"
s = s.replace(m.group(0), "getPixelRatio:function(){return Math.min(1.5,%s)}" % m.group(1).rstrip(";"))
open(f"{b}/godot.js", "w").write(s); open(f"{b}/index.html", "w").write(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "page.html")).read().replace("/*TAILLES*/{}", json.dumps(t))); print(t)
