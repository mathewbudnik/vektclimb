import json,re
cr=json.load(open('crests.json'))
def crest(i,s): 
    return re.sub(r'^<svg width="\d+" height="\d+"',f'<svg width="{s}" height="{s}"',cr[i],count=1)
G=dict(map='M9 4 3 6.5v13L9 17l6 2.5 6-2.5V4l-6 2.5L9 4Zm0 0v13m6-10.5v13',div='M4 20v-7h5v7M9.500 20V5h5v15M15 20v-9h5v9M3 20h18',crew='M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.600 3.500 5.500',you='M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.500 20.500c.6-4 3.500-6 7.500-6s6.900 2 7.500 6',bell='M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15L6 16Zm4 5h4',down='m6 9 6 6 6-6',right='m9 6 6 6-6 6',gear='M4 7h10m4 0h2M4 17h2m4 0h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z')
def ic(n,s=24): return f'<svg class=ic width={s} height={s} viewBox="0 0 24 24"><path d="{G[n]}"/></svg>'
def top(t,r='bell',gym=False): return f'<header><h1>{t}{ic("down",20) if gym else ""}</h1>{ic(r)}</header>'
def tabs(*a): return '<div class=tabs>'+''.join(f'<span{" class=on" if i==0 else ""}>{x}</span>' for i,x in enumerate(a))+'</div>'
def nav(a): return '<nav>'+''.join(f'<span{" class=on" if a==n else ""}>{ic(k)}{n}</span>' for k,n in [('map','Map'),('div','Divisions'),('crew','Crew'),('you','You')])+'</nav>'
def row(l,t,s,r,c='',rs=''): return f'<div class="row {c}">{l}<div class=g><b>{t}</b><i>{s}</i></div><div class=r><b>{r}</b>{f"<i>{rs}</i>" if rs else ""}</div></div>'
def av(t,c=''): return f'<span class="av {c}">{t}</span>'
def screens(T):
  MAP=f'map-crew-{T}.png'
  m=top('Silver Street',gym=True)+tabs('Crew','Individual')+f'''<div class=map style="background-image:url({MAP})"></div>
  <section class=up><div class=lead><div><h2>Low Tide holds 2 of 6 sections</h2><p>Granite is contesting the Arch</p></div></div>
  {row(av('LT','y'),'Arch','Low Tide holds it','<em class=bad>Contested</em>')}<div class=pad><button>Log a climb</button></div></section>'''
  names=[('Ana','V6, 11 sends',280),('Sam','V5, 10 sends',260),('Lee','V4, 9 sends',240),('Kai','V3, 8 sends',220),('Bo','V7, 7 sends',200),('You','V6, 6 sends',175)]
  rows=''
  for i,(n,s,x) in enumerate(names):
    rows+=row(f'<span class=rk>{i+1}</span>',n,s,f'{x} XP','me' if n=='You' else '')
    if i==3: rows+='<div class=cut>Top 4 go up to Platinum</div>'
  d=top('Divisions')+f'''<section style="padding-top:16px"><div class=card>{crest(2,76)}<div><h2>Gold</h2><p>3 days left</p></div></div>
  <div class=lead><div><h3>6th</h3><p>26 XP to pass Bo</p></div><button class=sec>See the ladder</button></div></section>
  <section>{tabs('This week','Last week')}{rows}</section>'''
  c=top('Crew','gear')+f'''<div class=crop style="background-image:url({MAP})"></div><section class=up>
  <div class=lead>{av('LT','y big')}<div class=g><h2>Low Tide</h2><p>4 of 8 climbers</p></div><button class=sec>Invite</button></div>
  <div class=stats><div><h3>2</h3><p>Sections</p></div><div><h3>6</h3><p>Walls</p></div><div><h3>3</h3><p>Tiers</p></div></div></section>
  <section>{tabs('Roster','Walls','Activity')}{row(av('M','y'),'Mat','You','2 walls')}{row(av('A'),'Ada','V5','2 walls')}{row(av('B'),'Bo','V7','2 walls')}{row(av('J'),'Jo','V3','0 walls')}</section>'''
  import math
  hx=''
  cols=['var(--yours)','var(--fg)','var(--mute)']
  for part in (0,1):
    for k in range(3):
      seg=[];cur=[]
      for j in range(0,361):
        t=j/360*math.pi*2*2+k*math.pi*2/3; X=179+150*math.cos(t); Y=164-j/360*150+math.sin(t)*2; front=math.sin(t)>=0
        if front==(part==1): cur.append(f'{X:.1f} {Y:.1f}')
        elif cur: cur.append(f'{X:.1f} {Y:.1f}');seg.append(cur);cur=[]
      if cur: seg.append(cur)
      hx+=f'<path d="{"".join("M"+"L".join(s) for s in seg)}" fill="none" stroke="{cols[k]}" stroke-width="{4.500 if part else 2}" stroke-opacity="{1 if part else .28}" stroke-linecap="round"/>'
  y=top('You','gear')+f'''<section style="margin-top:0;border-top:1px solid var(--line)"><div class=lead><div class=g><h3>Level 7</h3><p>480 XP to level 8</p></div>{av('M','y big')}</div><div class=pad><div class=bar><u style="width:62%"></u></div></div>
  <div class=stats><div><h3>89</h3><p>Sends</p></div><div><h3>V6</h3><p>Grade</p></div><div><h3>2</h3><p>Walls</p></div></div>
  {row(crest(2,36),'Gold division','6th this week',ic('right',20))}</section>
  <section><div class=lead><div class=g><h2>Power climber</h2><p>Your sends, by style</p></div></div><svg class=hx width=358 height=176 viewBox="0 0 358 176">{hx}</svg>
  <div class=key><span><s style="background:var(--yours)"></s>Terrain <b>76%</b></span><span><s style="background:var(--fg)"></s>Holds <b>13%</b></span><span><s style="background:var(--mute)"></s>Movement <b>10%</b></span></div></section>
  <section><div class=lead><h2>Recent sends</h2></div>{row('<span class=rk>V4</span>','Orange','Arch','45 XP','','Today')}{row('<span class=rk>V3</span>','Green','Arch','30 XP','','Monday')}</section>'''
  return [(m,'Map'),(d,'Divisions'),(c,'Crew'),(y,'You')]
css='''
@import url(https://fonts.googleapis.com/css2?family=Chivo:wght@400;500;600;700;800&display=swap);
*{box-sizing:border-box;margin:0}body{font-family:Chivo,system-ui,sans-serif;font-variant-numeric:tabular-nums;background:#8B8891;padding:24px}
.wrap{display:flex;gap:24px;width:max-content;margin-bottom:24px}
.p{--bg:#fff;--gap:#F1F0F4;--fg:#141218;--mute:#67646F;--line:#E4E3E8;--yours:#6F00FF;--fill:#6F00FF;--bad:#C31F3C;--me:#F6F5F8;width:390px;height:844px;position:relative;overflow:hidden;background:var(--gap);color:var(--fg);font-size:15px;line-height:1.3}
.p.dark{--bg:#17151B;--gap:#0C0B0F;--fg:#F5F4F7;--mute:#A29FAB;--line:#2E2B35;--yours:#B994FF;--bad:#FF6B7B;--me:#221F28}
header{height:60px;background:var(--bg);display:flex;align-items:center;justify-content:space-between;padding:0 16px}
h1{font-size:24px;font-weight:800;letter-spacing:-.02em;display:flex;align-items:center;gap:6px}h2{font-size:20px;font-weight:700;letter-spacing:-.01em}h3{font-size:32px;font-weight:800;letter-spacing:-.02em;line-height:1.1}p,i{font-style:normal;color:var(--mute);font-size:15px}
.ic{fill:none;stroke:currentColor;stroke-width:1.800;stroke-linejoin:round;stroke-linecap:round;flex:none;display:block}
.tabs{height:46px;background:var(--bg);display:flex;border-bottom:1px solid var(--line);padding:0 16px;gap:28px}.tabs span{display:flex;align-items:center;font-weight:600;color:var(--mute);border-bottom:3px solid transparent;margin-bottom:-1px}.tabs .on{color:var(--fg);border-color:var(--fg)}
section{background:var(--bg);margin-top:8px}.up{margin-top:0}
.map{height:475px;background-color:var(--bg);background-size:390px 844px;background-position:0 -214px}.crop{height:172px;background-color:var(--bg);background-size:390px 844px;background-position:0 -228px;border-bottom:1px solid var(--line)}
.lead{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px}.g{flex:1;min-width:0}.pad{padding:0 16px 16px}
.row{display:flex;align-items:center;gap:12px;padding:0 16px;height:60px;position:relative}.row+.row:before{content:"";position:absolute;top:0;left:16px;right:16px;height:1px;background:var(--line)}.row b{font-weight:700;font-size:15px;display:block}.row i{font-size:13px;display:block}.row .r{text-align:right}
.rk{width:24px;font-weight:700;text-align:center}.me{background:var(--me)}.me .rk,.me .g b{color:var(--yours)}em{font-style:normal}.bad{color:var(--bad)}
.cut{height:30px;display:flex;align-items:center;gap:12px;font-size:13px;font-weight:600;color:var(--mute);padding:0 16px}.cut:after,.cut:before{content:"";flex:1;height:1px;background:var(--mute);opacity:.5}
button{font:700 15px Chivo;height:50px;width:100%;border:0;border-radius:10px;background:var(--fill);color:#fff}.sec{width:auto;height:44px;padding:0 16px;background:none;color:var(--fg);border:1px solid var(--mute)}
.av{width:36px;height:36px;border-radius:50%;background:var(--gap);color:var(--fg);font-weight:700;font-size:13px;display:grid;place-items:center;flex:none}.dark .av{background:var(--line)}.p .av.y{background:var(--fill);color:#fff}.big{width:52px;height:52px;font-size:17px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);padding:0 16px 16px}.stats h3{font-size:24px}.stats p{font-size:13px}
.card{margin:0 16px;height:124px;display:flex;align-items:center;gap:16px;padding:0 24px;color:#2E1E00;background:linear-gradient(115deg,#C99A1E 0%,#F7D560 20%,#FFF0B0 30%,#E3A419 47%,#FFE07A 64%,#C08A12 82%,#F3CB5C 100%);clip-path:polygon(0 14px,14px 0,calc(50% - 8px) 0,50% 8px,calc(50% + 8px) 0,calc(100% - 14px) 0,100% 14px,100% calc(100% - 22px),calc(100% - 14px) calc(100% - 8px),calc(50% + 8px) calc(100% - 8px),50% 100%,calc(50% - 8px) calc(100% - 8px),14px calc(100% - 8px),0 calc(100% - 22px))}.card h2{font-size:24px;font-weight:800}.card p{color:#2E1E00}
.bar{height:6px;border-radius:3px;background:var(--line)}.bar u{display:block;height:100%;border-radius:3px;background:var(--fill)}
.hx{display:block;margin:0 16px}.key{display:flex;justify-content:space-between;padding:8px 16px 20px;font-size:13px;color:var(--mute)}.key b{color:var(--fg)}.key s{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}
nav{position:absolute;bottom:0;left:0;right:0;height:60px;background:var(--bg);border-top:1px solid var(--line);display:grid;grid-template-columns:repeat(4,1fr)}nav span{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:13px;font-weight:500;color:var(--mute)}nav .on{color:var(--yours);font-weight:700}
'''
h='<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>VEKT, one system</title><style>'+css+'</style>'
for T in ('light','dark'):
  h+=f'<div class=wrap id={T}>'+''.join(f'<div class="p {T}" data-s="{n}">{b}{nav(n)}</div>' for b,n in screens(T))+'</div>'
open('index.html','w').write(h)
