import re
s=open('build2.py').read(); B={}; exec(s.split('\ndef screens(T):')[0],B)
crest,ic,av,nav,helix,I=(B[k] for k in('crest','ic','av','nav','helix','I')); MET=B['MET']
def tag(c): return f'polygon({c}px 0,100% 0,100% calc(100% - {c}px),calc(100% - {c}px) 100%,0 100%,0 {c}px)'
def crestclip(c,v): return f'polygon(0 {c}px,{c}px 0,calc(50% - {v}px) 0,50% {v}px,calc(50% + {v}px) 0,calc(100% - {c}px) 0,100% {c}px,100% calc(100% - {c+v}px),calc(100% - {c}px) calc(100% - {v}px),calc(50% + {v}px) calc(100% - {v}px),50% 100%,calc(50% - {v}px) calc(100% - {v}px),{c}px calc(100% - {v}px),0 calc(100% - {c+v}px))'
# One print screen: the floor lozenge, big at the left/right edge, gone by the middle.
def screen(w,h,col,op,reach):
    d='';W,H=14,8
    for j in range(h//4+2):
        for i in range(w//W+2):
            x=i*W+(W/2 if j%2 else 0);y=j*H/2; k=1-(w-x)/reach
            if k>.08: d+=f'M{x:.0f} {y-H*.46*k:.1f}L{x+W*.46*k:.1f} {y:.1f}L{x:.0f} {y+H*.46*k:.1f}L{x-W*.46*k:.1f} {y:.1f}Z'
    return f'<svg class=scr width={w} height={h} viewBox="0 0 {w} {h}"><path d="{d}" fill="{col}" fill-opacity="{op}"/></svg>'
def floor():
    d='';W,H=24,14
    for j in range(40):
        for i in range(18):
            x=i*W+(W/2 if j%2 else 0);y=j*H/2+4;k=.8-y/330
            if k>.1:d+=f'M{x:.0f} {y-H*.36*k:.1f}L{x+W*.36*k:.1f} {y:.1f}L{x:.0f} {y+H*.36*k:.1f}L{x-W*.36*k:.1f} {y:.1f}Z'
    return f'<svg class=floor width=390 height=280><path d="{d}" fill="var(--scr)"/></svg>'
def top(t,r='bell',g=False): return f'<header><h1>{t}{ic("down",20) if g else ""}</h1>{ic(r)}</header>'
def sw(*a): return '<div class=sw><div>'+''.join(f'<span{" class=on" if i==0 else ""}>{x}</span>' for i,x in enumerate(a))+'</div></div>'
def card(cls,art,t,sub,right,inkc,h=116): return f'<div class="cardrim {cls}"><div class=card2 style="height:{h}px">{screen(354,h,inkc,.2,230)}{art}<div class=g><h2>{t}</h2><p>{sub}</p></div>{right}</div></div>'
def grade(g): return f'<span class=gt><span>{g}</span></span>'
def row(l,n,g,sub,r,share,c='',cr=2): return f'<div class="row {c}">{l}{crest(cr,30) if cr is not None else ""}<div class=g><b>{n}</b><i>{grade(g) if g else ""}{sub}</i></div><b class=xp>{r}</b><u class=xb><u style="width:{share}%"></u></u></div>'
def btn(t,c=''): return f'<button class="{c}">{t}</button>'
def lt(t,c): return f'<span class="badge {c}"><span>{t}</span></span>'
def screens(T):
  M=f'url(map-crew-{T}.png)'
  m=floor()+top('Silver Street',g=True)+f'<div class=px>{sw("Crew","Individual")}</div><div class=mp style="background:{M} 0 -229px/390px 844px no-repeat"></div><div class="list mapl"><div class="row"><span class="dot" style="background:#F15060"></span><div class=g><b>Arch</b><i>Granite is contesting it</i></div><b class="xp bad">Contested</b></div></div><div class="px bot">{card("crewm",lt("LT","inv"),"Low Tide","2 of 6 sections",btn("Log a climb","on"),"#fff",92)}</div>'
  N=[('Ana','V6','11 sends',280,3),('Sam','V5','10 sends',260,2),('Lee','V4','9 sends',240,2),('Kai','V3','8 sends',220,2),('Bo','V7','7 sends',200,4),('You','V6','6 sends',175,2),('Max','V5','5 sends',160,1),('Ivy','V4','4 sends',140,2)];R=''
  for i,(n,g,x,v,c) in enumerate(N):
    R+=row(f'<span class="rk md" style="background:{MET[i]}">{i+1}</span>' if i<3 else f'<span class=rk>{i+1}</span>',n,g,x,f'{v} XP',v/2.8,('up ' if i<4 else '')+('me' if n=='You' else ''),c)
    if i==3:R+='<div class=cut>Top 4 go up to Platinum</div>'
  d=floor()+top('Divisions')+f'<div class=px>{card("gold",crest(2,78),"Gold","6th, 3 days left",btn("Ladder","on"),"#5B3A00")}{sw("This week","Last week")}</div><div class=list>{R}</div>'
  c=floor()+top('Crew','gear')+f'<div class=px>{card("crewm",lt("LT","inv big"),"Low Tide","2 sections, 6 walls",btn("Invite","on"),"#fff")}{sw("Roster","Walls","Activity")}</div><div class=list>'+''.join(row('',n,g,x,f'{w} walls',w*50,k,cr) for n,g,x,w,k,cr in[('You','V6','6 sends',2,'me',2),('Ada','V5','12 sends',2,'yb',3),('Bo','V7','7 sends',2,'yb',4),('Jo','V3','2 sends',0,'',1)])+f'</div><div class="px sect"><div class=hd><b>Weekly quest</b><b class=ye>6 of 6 walls</b></div><u class="xb st"><u style="width:100%"></u></u></div><div class=mini style="background:{M} 0 -228px/390px 844px no-repeat"></div>'
  y=floor()+top('You','gear')+f'<div class=px>{card("crewm",crest(2,78),"Level 7","480 XP to level 8",lt("M","inv big"),"#fff")}{sw("Skills","Sends","Walls")}</div><div class=hx2>{helix(390,200,195,150)}<span class=pin style="left:262px;top:46px">Overhang <b>L8</b></span><span class=pin style="left:24px;top:98px">Crimp <b>L2</b></span><span class=pin style="left:250px;top:140px">Slab <b>L5</b></span></div><div class=list>'+''.join(f'<div class="row"><span class=dot style="background:{c}"></span><div class=g><b>{n}</b><i>{x}</i></div><b class=xp>{p}%</b><u class=xb><u style="width:{p}%;background:{c}"></u></u></div>' for n,x,p,c in[('Terrain','68 sends',76,'#3D7BFF'),('Holds','12 sends',13,'#12A18C'),('Movement','9 sends',10,'#F08C1E')])+row('','Orange, Arch','V4','Today','45 XP',64,'',None)+'</div>'
  return[(m,'Map'),(d,'Divisions'),(c,'Crew'),(y,'You')]
css=open('build.py').read().split("css='''")[1].split("'''")[0]+f'''
.p{{--bg:#DDD4FF;--tile:#F3EFFF;--fg:#171326;--mute:#4D4766;--line:#171326;--scr:rgb(111 0 255/.13);--yours:#5A00D1;--fill:#6F00FF;--trk:#BFB0F2;background:var(--bg)}}
.p.dark{{--bg:#171326;--tile:#241C40;--fg:#F4F3EE;--mute:#B3ABC9;--line:#F4F3EE;--scr:rgb(195 168 255/.13);--yours:#C3A8FF;--trk:#3C3163}}
.p>*{{position:relative}}.floor{{position:absolute!important;left:0;top:0}}header{{background:none;border-bottom:2px solid var(--line);height:60px}}.px{{padding:12px 16px 0}}
.cardrim{{clip-path:{crestclip(12,8)};padding:2px;background:var(--line)}}.card2{{clip-path:{crestclip(11,8)};display:flex;align-items:center;gap:12px;padding:0 14px 8px 14px;position:relative}}.card2>*{{position:relative}}.scr{{position:absolute!important;left:0;top:0}}.card2 h2{{font-size:24px;font-weight:800}}.card2 p{{color:inherit;font-size:14px;white-space:nowrap}}
.gold .card2{{color:#2E1E00;background:linear-gradient(115deg,#C99A1E 0%,#F7D560 20%,#FFF0B0 30%,#E3A419 47%,#FFE07A 64%,#C08A12 82%,#F3CB5C 100%)}}.crewm .card2{{color:#fff;background:linear-gradient(115deg,#5200C7,#6F00FF 45%,#8A35FF 60%,#6400E6)}}
button{{width:auto;height:44px;padding:0 14px;border-radius:0;clip-path:{tag(9)};font-size:14px;white-space:nowrap}}.gold button{{background:#2E1E00;color:#FFF0B0}}.crewm button{{background:#fff;color:#3B0091}}
.badge{{clip-path:{tag(9)};width:46px;height:46px;display:grid;place-items:center;font-weight:800;flex:none;background:#fff;color:#5200C7}}.badge.big{{width:58px;height:58px;font-size:19px}}
.sw{{margin-top:10px;padding:2px;background:var(--line);clip-path:{tag(10)}}}.sw>div{{display:flex;background:var(--tile);clip-path:{tag(9)};height:42px}}.sw span{{flex:1;display:grid;place-items:center;font-weight:700}}.sw .on{{background:var(--fg);color:var(--bg);clip-path:{tag(8)}}}
.list{{margin-top:10px;border-top:2px solid var(--line);background:var(--tile)}}.row{{height:57px;gap:10px}}.row+.row:before{{display:none}}.row i{{display:flex;align-items:center;gap:8px;color:var(--mute);margin-top:2px}}.row .xp{{font-weight:800}}
.xb{{position:absolute;left:0;right:0;bottom:0;height:4px;background:var(--trk);text-decoration:none;display:block}}.xb u{{display:block;height:100%;background:var(--mute);clip-path:polygon(0 0,calc(100% - 4px) 0,100% 100%,0 100%)}}.up .xb u,.yb .xb u,.me .xb u,.st u{{background:var(--fill)}}.up:after,.me:after{{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--fill)}}.me{{background:var(--bg)}}.st{{position:relative;height:6px;margin-top:8px}}
.gt{{clip-path:{tag(4)};background:var(--line);padding:1.5px}}.gt span{{display:block;clip-path:{tag(3.5)};background:var(--tile);color:var(--fg);font-weight:700;padding:0 6px;font-size:12px}}
.rk{{width:26px;flex:none}}.md{{height:26px;display:grid;place-items:center;color:#2A1305;font-size:13px;clip-path:{tag(6)}}}.cut{{color:var(--yours);background:var(--bg);font-weight:700}}.cut:before,.cut:after{{background:var(--fill);height:2px;opacity:1}}
.mapl{{position:absolute!important;left:0;right:0;bottom:168px;border-bottom:2px solid var(--line)}}.mapl .row{{height:54px}}.mp{{position:absolute!important;left:0;right:0;top:110px;height:530px}}.bot{{position:absolute!important;left:0;right:0;bottom:70px}}.hd{{display:flex;justify-content:space-between}}.ye{{color:var(--yours)}}.sect{{padding-top:14px}}.mini{{height:168px;margin-top:8px}}
.hx2{{position:relative;height:206px;margin-top:6px}}.hel{{left:0;bottom:0;position:absolute}}.pin{{position:absolute;clip-path:{tag(6)};background:var(--fg);color:var(--bg);font-size:12px;font-weight:600;padding:4px 9px}}.dot{{width:14px;height:14px;transform:rotate(45deg);flex:none;margin:0 6px}}
nav{{border-top:2px solid var(--line);position:absolute!important}}nav svg{{width:24px;height:24px}}
'''
h='<!doctype html><meta charset=utf-8><title>VEKT, same pieces everywhere</title><style>'+css+''.join('#%s{%s}'%(T,''.join(f'{k}:{v};' for k,v in I[T]['vars'])) for T in('light','dark'))+'</style>'
for T in('light','dark'):h+=f'<div class=wrap id={T}>'+''.join(f'<div class="p {T}" data-s="{n}">{b}{nav(n,T)}</div>' for b,n in screens(T))+'</div>'
open('repeat.html','w').write(h)
