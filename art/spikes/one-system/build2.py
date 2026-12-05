import json,math,re
src=open('build.py').read()
base={}; exec(src.split("def screens(T):")[0],base); css=src.split("css='''")[1].split("'''")[0]
crest,ic,tabs,row,av=(base[k] for k in('crest','ic','tabs','row','av'))
I=json.load(open('icons.json'))
def nav(a,T): return '<nav>'+''.join(f'<span{" class=on" if a==n else ""}>{I[T]["icons"][i]}{n}</span>' for i,n in enumerate(['Map','Divisions','Crew','You']))+'</nav>'
def top(t,r='bell',gym=False): return f'<header><h1>{t}{ic("down",20) if gym else ""}</h1>{ic(r)}</header>'
# The one signature edge: the map's iso lozenges grow until the picture has become the page.
def fade():
    d='';W,H,rows=18,9,7
    for j in range(rows):
        k=(j+1)/rows; y=j*H*.78
        for i in range(-1,24):
            x=i*W+(W/2 if j%2 else 0); w=W*.56*k; h=H*.62*k
            d+=f'M{x:.1f} {y-h+6:.1f}L{x+w:.1f} {y+6:.1f}L{x:.1f} {y+h+6:.1f}L{x-w:.1f} {y+6:.1f}Z'
    return f'<svg class=fade width=390 height=52 viewBox="0 0 390 52"><path d="{d}" fill="var(--bg)"/></svg>'
def helix(w=390,h=210,x0=195,R=160):
    cols=['#3D7BFF','#17B8A0','#F5A33C'];o=''
    for part in(0,1):
        for k in range(3):
            seg=[];cur=[]
            for j in range(361):
                t=j/360*math.pi*4+k*math.pi*2/3;X=x0+R*math.cos(t);Y=h-10-j/360*(h-20)+math.sin(t)*2
                if (math.sin(t)>=0)==(part==1):cur.append(f'{X:.1f} {Y:.1f}')
                elif cur:cur.append(f'{X:.1f} {Y:.1f}');seg.append(cur);cur=[]
            if cur:seg.append(cur)
            o+=f'<path d="{"".join("M"+"L".join(s) for s in seg)}" fill="none" stroke="{cols[k]}" stroke-width="{6 if part else 2.5}" stroke-opacity="{1 if part else .35}" stroke-linecap="round"/>'
    return f'<svg class=hel width={w} height={h} viewBox="0 0 {w} {h}">{o}</svg>'
MET=['linear-gradient(115deg,#C99A1E,#FFE07A 40%,#E3A419 60%,#F3CB5C)','linear-gradient(115deg,#A9B4BF,#F2F5F8 45%,#B9C3CD)','linear-gradient(115deg,#A2622F,#EDBB8E 45%,#B9733B)']
def screens(T):
  MAP=f'url(map-crew-{T}.png)'
  m=f'<div class="hero" style="height:594px">{top("Silver Street",gym=True)}{tabs("Crew","Individual")}<div class=mp style="background:{MAP} 0 -229px/390px 844px no-repeat"></div>{fade()}</div><section class=body><div class="lead tight"><div><h2>Low Tide holds 2 of 6 sections</h2><p>Granite is contesting the Arch</p></div></div>{row(av("LT","y"),"Arch","Low Tide holds it","<em class=bad>Contested</em>")}<div class="pad pt"><button>Log a climb</button></div></section>'
  names=[('Ana','V6, 11 sends',280),('Sam','V5, 10 sends',260),('Lee','V4, 9 sends',240),('Kai','V3, 8 sends',220),('Bo','V7, 7 sends',200),('You','V6, 6 sends',175)];rows=''
  for i,(n,s,x) in enumerate(names):
    mk=f'<span class="rk md" style="background:{MET[i]}">{i+1}</span>' if i<3 else f'<span class=rk>{i+1}</span>'
    rows+=row(mk,n,s,f'{x} XP','me' if n=='You' else '')
    if i==3: rows+='<div class=cut>Top 4 go up to Platinum</div>'
  d=f'<div class="hero gold" style="height:286px">{top("Divisions")}<div class=hl><div><h4>Gold</h4><p>6th, 3 days left</p></div>{crest(2,150)}</div>{fade()}</div><section class=body><div class="lead tight"><div><h2>26 XP to pass Bo</h2></div><button class=sec>See the ladder</button></div>{tabs("This week","Last week")}{rows}</section>'
  c=f'<div class="hero" style="height:386px">{top("Crew","gear")}<div class=hl style="height:auto"><div><h4>Low Tide</h4><p>4 of 8 climbers</p></div>{av("LT","y big")}</div><div class=mp style="top:140px;background:{MAP} 0 -230px/390px 844px no-repeat"></div>{fade()}</div><section class=body><div class="stats st"><div><h3>2</h3><p>Sections</p></div><div><h3>6</h3><p>Walls</p></div><div><h3>3</h3><p>Tiers</p></div></div><div class=pad><div class=qr><b>Weekly quest</b><b>6 of 6 walls</b></div><div class=bar><u style="width:100%"></u></div></div>{tabs("Roster","Walls","Activity")}{row(av("M","y"),"Mat","You","2 walls")}{row(av("A"),"Ada","V5","2 walls")}{row(av("B"),"Bo","V7","2 walls")}{row(av("J"),"Jo","V3","0 walls")}</section>'
  y=f'<div class="hero" style="height:416px">{top("You","gear")}<div class=hl style="height:auto"><div><h4>Level 7</h4><p>Power climber, 480 XP to level 8</p></div></div>{helix()}{fade()}</div><section class=body><div class="stats st"><div><h3>89</h3><p>Sends</p></div><div><h3>V6</h3><p>Grade</p></div><div><h3>2</h3><p>Walls</p></div></div><div class=key><span><s style="background:#3D7BFF"></s>Terrain <b>76%</b></span><span><s style="background:#17B8A0"></s>Holds <b>13%</b></span><span><s style="background:#F5A33C"></s>Movement <b>10%</b></span></div>{row(crest(2,36),"Gold division","6th this week",ic("right",20))}{row("<span class=rk>V4</span>","Orange","Arch","45 XP","","Today")}{row("<span class=rk>V3</span>","Green","Arch","30 XP","","Monday")}{row("<span class=rk>V6</span>","Black","Zones 13–18","70 XP","","Sunday")}</section>'
  return[(m,'Map'),(d,'Divisions'),(c,'Crew'),(y,'You')]
css+='''
.p{--hero:#CFC2FF;--hfg:#171326}.p.dark{--hero:#2B1C5A;--hfg:#F5F4F7;--bg:#15121D;--gap:#0D0A14;--line:#2E2940;--me:#241D3C}
.p{background:var(--bg)}.hero{position:relative;background:var(--hero);color:var(--hfg);overflow:hidden}.hero header,.hero .tabs{background:none;position:relative;z-index:2}.hero p{color:inherit}.hero .tabs{border-color:transparent;z-index:2}.hero .tabs span{color:inherit}.hero .tabs span:not(.on){opacity:.68}
.hero .tabs .on{border-color:currentColor}.mp{position:absolute;inset:100px 0 0}.fade{position:absolute;left:0;bottom:-1px;z-index:3;display:block}.hel{position:absolute;left:0;bottom:56px}
.hl{display:flex;align-items:center;justify-content:space-between;padding:8px 24px 0 16px;height:170px;position:relative;z-index:2}h4{font-size:44px;font-weight:800;letter-spacing:-.03em;line-height:1.05}
.gold{--hfg:#2E1E00;background:linear-gradient(115deg,#C99A1E 0%,#F7D560 20%,#FFF0B0 30%,#E3A419 47%,#FFE07A 64%,#C08A12 82%,#F3CB5C 100%)}
.body{margin:0;position:relative}.tight{padding-top:4px;padding-bottom:12px}.pt{padding-top:6px}.st{padding-top:4px}
button,.sec{border-radius:0;clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px)}.sec{background:var(--fg);color:var(--bg);border:0}
.md{width:26px;height:26px;display:grid;place-items:center;color:#2A1305;font-size:13px;clip-path:polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px)}.rk{width:26px;flex:none}
.row{height:56px}.qr{display:flex;justify-content:space-between;margin-bottom:8px}.key{padding:0 16px 12px}nav svg{width:24px;height:24px}
'''
h='<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>VEKT, balanced</title><style>'+css+''.join('#%s{%s}'%(T,''.join(f'{k}:{v};' for k,v in I[T]['vars'])) for T in('light','dark'))+'</style>'
for T in('light','dark'): h+=f'<div class=wrap id={T}>'+''.join(f'<div class="p {T}" data-s="{n}">{b}{nav(n,T)}</div>' for b,n in screens(T))+'</div>'
open('balanced.html','w').write(h)
