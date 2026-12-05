from PIL import Image, ImageDraw, ImageFont
import os; os.makedirs('uc',exist_ok=True)
from data import ST
F=lambda sz,b=1: ImageFont.truetype('/System/Library/Fonts/HelveticaNeue.ttc',sz,index=b)
BG='#171326';INK='#F4F3EE';MUT='#a9a3bd';TILE='#211B38';LINE='#4b4070';COL=['#9D4DFF','#FF6B7B','#E5D849']
src=Image.open('../coral/mobile-dark-prog-2inspect.png').convert('RGBA').resize((780,1688))
k=1176/6.7; px=lambda x:390+x*k; pz=lambda z:686-z*k; tg=lambda g:.05+g/9*.9
ROW={};z=2.62
for s in range(3):
    for q in range(6): ROW[(s,q)]=z; z-=.285
    z-=.12
def frame(i,fade,cap):
    b=src.copy(); d=ImageDraw.Draw(b); d.rectangle([0,94,780,1566],fill=BG); d.rectangle([150,0,780,94],fill=BG); d.line([0,95,780,95],fill=LINE,width=2); d.text((390,47),'Climber DNA',font=F(32),fill=INK,anchor='mm')
    im=Image.open(f'uf/{i:03d}.png').resize((764,1176),Image.LANCZOS)
    if fade>0:
        o=Image.new('RGBA',b.size,(0,0,0,0)); q=ImageDraw.Draw(o)
        for g in range(0,9):
            X=px(-.62+tg(g)*2.75); q.line([X,160,X,1236],fill=LINE+'90',width=2); q.text((X,142),f'V{g}',font=F(22),fill=MUT,anchor='mm')
        for s in range(3):
            for c,(n,so,be) in enumerate(ST[s]):
                y=pz(ROW[(s,c)]); q.text((24,y),n,font=F(26,0 if so<0 else 1),fill=MUT if so<0 else INK,anchor='lm')
                q.text((756,y),f'V{so}' if so>=0 else ('-' if be<0 else 'New'),font=F(26),fill=MUT if so<0 else COL[s],anchor='rm')
        o.putalpha(o.getchannel('A').point(lambda v:int(v*fade))); 
        b.alpha_composite(o)
    b.alpha_composite(im,(8,98))
    d=ImageDraw.Draw(b)
    d.rounded_rectangle([24,1300,756,1456],30,fill=TILE,outline=LINE,width=2)
    if fade<.5: a,e,h='Power climber','Strongest pair: Overhang + Heel hook, V5','Tap to see every skill'
    else: a,e,h='Crimp V4','Best send V5. 2 of 3 V5 sends to reach','Crimp V5.'
    d.text((56,1340),a,font=F(30),fill=INK,anchor='lm'); d.text((56,1382),e,font=F(26,0),fill=MUT,anchor='lm'); d.text((56,1418),h,font=F(26,0),fill=MUT,anchor='lm')
    d.text((390,1506),'Made-up climber',font=F(22,0),fill=MUT,anchor='mm')
    return b.convert('RGB')
seq=[(i,0) for i in range(31)]+[(30,0)]*10+[(i,0) for i in range(31,79)]+[(78,f/10) for f in range(11)]+[(78,1)]*60+[(78,1-f/6) for f in range(7)]+[(i,0) for i in range(77,29,-1)]+[(30,0)]*14
for n,(i,f) in enumerate(seq): frame(i,f,0).resize((588,1272),Image.LANCZOS).save(f'uc/{n:04d}.png')
S=Image.new('RGB',(4*400-10,844),'white')
for c,a in enumerate([(30,0),(44,0),(60,0),(78,1)]): S.paste(frame(*a,0).resize((390,844),Image.LANCZOS),(c*400,0))
S.save('u/steps.png')
