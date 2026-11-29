import json
from PIL import Image, ImageDraw, ImageFilter
R=json.load(open('rects.json'))
def ease(t): return 1-(1-t)**3
def frames(name,alt,ts):
    S=2; r=R[name]; W,H=r['vp']['width']*S,r['vp']['height']*S
    A=Image.open(f'{name}-product.png').convert('RGB'); B=Image.open(f'{name}-producer.png').convert('RGB')
    br=[v*S for v in (r['br']['x'],r['br']['y'],r['br']['width'],r['br']['height'])]
    tr=[v*S for v in (r['tr']['x'],r['tr']['y'],r['tr']['width'],r['tr']['height'])]
    tbox=tuple(int(v) for v in (tr[0],tr[1],tr[0]+tr[2],tr[1]+tr[3]))
    bg=B.getpixel((5,int(H*0.5)))
    out=[]
    for t in ts:
        e=ease(t)
        if alt=='A':  # انزلاق الصفحة: القديمة تخرج يمينًا والجديدة تدخل من اليسار
            f=Image.new('RGB',(W,H),bg)
            a=Image.blend(A,Image.new('RGB',(W,H),bg),e)
            f.paste(a,(int(W*0.35*e),0))
            b=Image.blend(Image.new('RGB',(W,H),bg),B,e)
            f.paste(b.crop((0,0,int(W*e) or 1,H)),(0,0)) if e>0 else None
            # الجديدة تنزلق من اليسار
            f2=Image.new('RGB',(W,H),bg); f2.paste(a,(int(W*0.35*e),0))
            nb=B.copy(); off=-int(W*(1-e)*0.5)
            mask=Image.new('L',(W,H),int(255*e))
            f2.paste(nb,(off,0),mask.crop((0,0,W,H)))
            f=f2
        elif alt=='B':  # الزر يكبر ويصير المائدة
            back=Image.blend(A,B,min(1,e*1.4))
            dim=Image.blend(back,Image.new('RGB',(W,H),bg),0.5*(1-e)) if e<1 else back
            crop=B.crop(tbox)
            x=br[0]+(tr[0]-br[0])*e; y=br[1]+(tr[1]-br[1])*e
            w=br[2]+(tr[2]-br[2])*e; h=br[3]+(tr[3]-br[3])*e
            piece=crop.resize((max(1,int(w)),max(1,int(h))))
            m=Image.new('L',piece.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,piece.size[0]-1,piece.size[1]-1),radius=int(24*(1-e)+8),fill=255)
            f=dim.copy()
            sh=Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(sh).rounded_rectangle((x+6,y+14,x+w+6,y+h+14),radius=20,fill=(60,30,10,int(90*(1-e*0.6))))
            sh=sh.filter(ImageFilter.GaussianBlur(18)); f=Image.alpha_composite(f.convert('RGBA'),sh).convert('RGB')
            f.paste(piece,(int(x),int(y)),m)
        else:  # فرش السدو: المائدة تنفرش من اليمين إلى اليسار بحافة ذهبية
            f=B.copy()
            cover=Image.new('RGB',(tbox[2]-tbox[0],tbox[3]-tbox[1]),bg)
            cut=int((tbox[2]-tbox[0])*(1-e))
            if cut>0:
                f.paste(cover.crop((0,0,cut,cover.size[1])),(tbox[0],tbox[1]))
                d=ImageDraw.Draw(f); x=tbox[0]+cut
                d.rounded_rectangle((x-14,tbox[1]+40,x+10,tbox[3]-10),radius=12,fill=(196,150,62),outline=(140,96,30),width=3)
                for k in range(tbox[1]+60,tbox[3]-20,22): d.line((x-12,k,x+8,k+10),fill=(150,40,30),width=4)
            if t>=1:
                g=Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(g).rounded_rectangle(tbox,radius=30,outline=(214,170,70,170),width=10)
                f=Image.alpha_composite(f.convert('RGBA'),g.filter(ImageFilter.GaussianBlur(6))).convert('RGB')
        out.append(f)
    return out
for name in ('mobile','desktop'):
    for alt in 'ABC':
        fr=frames(name,alt,[0,0.35,0.7,1])
        W,H=fr[0].size; s=0.5 if name=='mobile' else 0.35
        th=[x.resize((int(W*s),int(H*s))) for x in fr]; g=24
        strip=Image.new('RGB',(len(th)*th[0].size[0]+(len(th)+1)*g,th[0].size[1]+2*g),(245,236,220))
        for i,x in enumerate(th[::-1]): strip.paste(x,(g+i*(x.size[0]+g),g))  # من اليمين إلى اليسار
        strip.save(f'alt{alt}-{name}.png')
        gf=[x.resize((W//2,H//2)) for x in frames(name,alt,[i/11 for i in range(12)])]
        gf=[gf[0]]*4+gf+[gf[-1]]*10
        gf[0].save(f'alt{alt}-{name}.gif',save_all=True,append_images=gf[1:],duration=60,loop=0)
