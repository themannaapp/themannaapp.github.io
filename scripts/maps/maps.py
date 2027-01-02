# One place for every theme. Run: python3 scripts/maps/maps.py img/maps  (then raise MAPV in index.html)
import numpy as np, math, os, sys
from PIL import Image
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import scene as S
W,H=560,248
HY=164
B=np.tile(S.B,(H//8+1,W//8+1))[:H,:W];Y,X=np.mgrid[0:H,0:W]
rgb=S.rgb
def C(*a):return [rgb(c) for c in a]
class M:
    def __init__(s,seed=7):s.im=np.zeros((H,W,3));s.R=np.random.RandomState(seed);s.sx=352
    def dith(s,v,cols,m):
        cols=np.array(cols);v=np.clip(v,0,len(cols)-1);i=np.floor(v).astype(int);f=v-i;i=np.clip(i+(f>B*.9+.05),0,len(cols)-1);s.im[m]=cols[i][m]
    def px(s,x,y,c):
        x,y=int(x),int(y)
        if 0<=x<W and 0<=y<H:s.im[y,x]=c
    def rect(s,x,y,w,h,c):
        x,y,w,h=int(x),int(y),int(w),int(h);s.im[max(0,y):max(0,y+h),max(0,x):max(0,x+w)]=c
    def sky(s,cols,glow=None,gr=110,gp=2.2,hy=HY):
        n=len(cols)-1;v=(Y/hy)**1.1*n
        if glow:v=v+np.clip(1-np.hypot(X-glow[0],(Y-glow[1])*1.15)/gr,0,1)*gp
        s.dith(v,cols,Y<H)
    def stars(s,n,c1,c2,ymax=.62):
        for _ in range(n):
            x,y=s.R.randint(W),int(s.R.rand()**1.25*H*ymax);s.px(x,y,c1 if s.R.rand()<.65 else c2)
            if s.R.rand()<.10:
                for a,b in((0,1),(1,0),(0,-1),(-1,0)):s.px(x+b,y+a,c2)
    def disk(s,x,y,r,cols,halo=None,hr=1.5,hd=.55,craters=None):
        d=np.hypot(X-x,Y-y)
        if halo is not None:m=(d<r*hr)&(B<np.clip(1.05-(d-r)/(r*(hr-1)),0,1)*hd);s.im[m]=halo
        m=d<r;s.dith(np.clip((Y-y+r)/(2*r),0,1)*(len(cols)-1)*.9,cols,m)
        if craters is not None:
            for a,b,q in((-.3,-.25,.2),(.3,.15,.15),(-.1,.45,.12)):m=(np.hypot(X-x-a*r,Y-y-b*r)<q*r)&(d<r);s.im[m]=craters
    def cloud(s,cx,cy,w,cols):
        r=np.random.RandomState(int(cx*7+cy));n=7;m=np.zeros((H,W),bool)
        for k in range(n):
            t=(k-(n-1)/2);a=cx+t*w*.42/1.0*.5;q=w*.5*r.uniform(.30,.5)*(1-.45*abs(t)/(n/2));b=cy-(1-abs(t)/(n/2))*w*.16*r.uniform(.5,1.2);m|=np.hypot(X-a,(Y-b)*1.15)<q
        m&=Y<=cy+w*.05;s.dith(np.clip((Y-(cy-w*.3))/(w*.35),0,1)*(len(cols)-1),cols,m)
    def ridgey(s,base,amp,seed,rough=6,pk=1.1,f=.5):
        r=np.random.RandomState(seed);x=np.arange(W);y=np.zeros(W);f=1/(W*f);a=1
        for k in range(rough):y+=a*np.abs(((x*f*2**k+r.rand())%1)*2-1)**pk;a*=.5
        return base-amp*(y-y.min())/(y.max()-y.min())
    def mount(s,y,cols,bot,snow=None,sl=.45):
        yy=np.round(y).astype(int);m=(Y>=yy[None,:])&(Y<=bot);g=np.gradient(np.convolve(np.pad(y,4,'edge'),np.ones(5)/5,'same')[4:-4]);sd=np.where(X<s.sx,-1,1);d=Y-yy[None,:]
        z=((X+d*sd*.8).astype(int))%W;gz=g[z]*sd;v=np.where(gz>.05,2.1,np.where(gz<-.05,.5,1.3))+d/36;s.dith(v,cols,m)
        if snow is not None:
            pk=y.min();lim=(bot-y)*sl;m2=m&(d<lim[None,:]*(.55+.45*np.abs(((X*.13)%1)*2-1)))&(y[None,:]<pk+(bot-pk)*.62);s.dith(np.where(gz>.05,1.2,np.where(gz<-.05,0,.5)),snow,m2)
        return yy
    def mist(s,y,c,h=10,d=.4):m=(B<np.clip(1-np.abs(Y-y)/h,0,1)*d);s.im[m]=c
    def hill(s,base,amp,ph,per,cols,bot=H,sh=1.,dd=12.):
        x=np.arange(W);y=base-amp*(.6*np.sin(x/per*2*math.pi+ph)+.4*np.sin(x/per*4.3*math.pi+ph*2.3));yy=np.round(y).astype(int);m=(Y>=yy[None,:])&(Y<bot);d=Y-yy[None,:]
        v=.15+d/dd+np.abs(X-s.sx)/W*sh;v[d==0]-=.9;s.dith(v,cols,m);return yy
    def tree(s,x,y,r,cols,tk,trunk=.5,seed=5):
        l=1 if s.sx>x else -1;w=max(1,int(r*.2))
        for yy in range(int(y-r*.6),int(y)+1):
            ww=w*(1+.9*max(0,(yy-y+r*.25)/(r*.25))**2)/2
            for xx in range(int(x-ww),int(x+ww)+1):s.px(xx,yy,tk[0 if (xx-x)*l>0 else 1])
        if r<8:bl=[(0,-.95,.6),(-.45,-.65,.45),(.45,-.62,.45)]
        else:bl=[(0,-1.55,.62),(-.55,-1.25,.5),(.55,-1.25,.5),(-.28,-1.0,.45),(.3,-.98,.44),(-.85,-1.0,.33),(.85,-1.02,.33),(-.3,-1.85,.4),(.3,-1.85,.38)]
        for a,b,q in bl:
            cx,cy,rr=x+a*r,y+b*r,q*r;nz=np.random.RandomState(int(abs(cx*3+cy))).rand(H//2+1,W//2+1).repeat(2,0).repeat(2,1)[:H,:W] if r>=8 else .5
            m=np.hypot(X-cx,Y-cy)+(nz-.5)*rr*.28<rr;v=1.55+((Y-cy)*.9-(X-cx)*l*.7)/rr*1.15+(nz-.5)*1.1;t=np.array(cols)[np.clip(np.floor(v+B*.6-.3).astype(int),0,3)];s.im[m]=t[m]
    def pine(s,x,y,h,cols,snow=None,tk=None):
        l=1 if s.sx>x else -1;s.rect(x,y-2,max(1,h//14),3,(tk or cols)[-1]);tiers=max(3,h//7)
        for k in range(h-2):
            t=k/(h-2);ti=(t*tiers)%1;w=(h*.30)*(t*.75+.06+ti*.22)
            for xx in range(int(x-w),int(x+w)+1):
                c=cols[min(3,int(1+ (xx<x if l>0 else xx>x)+(ti>.75)))]
                if snow is not None and ti<.34 and abs(xx-x)<w*.95 and (xx*7+k*3)%5:c=snow[0 if (xx-x)*l>0 else 1]
                s.px(xx,y-h+k,c)
    def cyp(s,x,y,h,cols):
        for k in range(h):
            w=max(0,int(round(math.sin(min(1,(k+1)/h*1.05)*math.pi*.62)*h*.17)))
            for q in range(-w,w+1):s.px(x+q,y-h+k,cols[min(3,1+((q<0) if s.sx>x else (q>0))+(abs(q)==w))])
    def palm(s,x,y,h,cols,tk):
        for k in range(h):s.rect(x+math.sin(k/h*1.3)*h*.16,y-k,2 if k<h*.7 else 1,1,tk[k%4==0])
        tx,ty=x+math.sin(1.3)*h*.16,y-h
        for a in(-2.9,-2.5,-2.05,-1.1,-.65,-.25,.15,3.25):
            for q in range(int(h*.55)):
                u=q/(h*.55);px=tx+math.cos(a)*q;py=ty+math.sin(a)*q*.8+u*u*h*.30
                for e in range(0,2+int((1-abs(u-.4))*2)):s.px(px,py+e,cols[min(3,e+(1 if math.cos(a)<0 else 0))])
    def water(s,y0,y1,cols,rx=None,rc=None,seed=3,rw=26):
        r=np.random.RandomState(seed)
        for y in range(int(y0),int(y1)):
            t=(y-y0)/max(1,(y1-y0));L=3+int(t*9);d=np.repeat(r.rand(W//L+2),L)[r.randint(L):][:W];v=t*(len(cols)-1)*.8+(d-.5)*1.3;row=np.array(cols)[np.clip(np.round(v).astype(int),0,len(cols)-1)];s.im[y]=row
            if rx is not None:
                w=rw*(.35+t*.9);e=np.repeat(r.rand(W//L+2),L)[:W];m=(np.abs(np.arange(W)-rx)<w*(.35+e))&(e>.35);s.im[y][m]=rc[0 if y%3 else 1]
    def reflect(s,y0,h,k=.55,tint=None):
        for q in range(h):
            if y0+q<H:
                src=s.im[max(0,y0-1-int(q*1.0))].copy();sh=int(round(math.sin(q*1.1)*1.2*(q/h+.3)));src=np.roll(src,sh,0);t=tint if tint is not None else s.im[y0+q];s.im[y0+q]=src*k+t*(1-k)
    def path(s,x0,x1,y0,cols,w0=2,w1=40,wob=.05,edge=None):
        for y in range(int(y0),H):
            t=(y-y0)/(H-y0);c=x0+(x1-x0)*t+math.sin(t*6.6)*wob*W*(.35+t);w=w0+(w1-w0)*t**1.5
            for x in range(int(c-w),int(c+w)+1):s.px(x,y,cols[min(len(cols)-1,int(abs(x-c)/w*1.3+B[y,min(W-1,max(0,x))]*1.2))])
            if edge is not None:s.px(c-w-1,y,edge);s.px(c+w+1,y,edge)
    def flowers(s,y0,cols,n,seed=2,stem=None):
        r=np.random.RandomState(seed)
        for _ in range(n):
            y=int(y0+(H-y0)*r.rand()**.8);x=r.randint(W);z=1+(y-y0)/(H-y0)*2.2;c=cols[r.randint(len(cols))]
            if stem is not None:s.rect(x,y,1,int(z*1.6)+1,stem)
            s.rect(x,y,1,1,c)
            if z>1.7:s.px(x-1,y,c);s.px(x+1,y,c);s.px(x,y-1,c);s.px(x,y+1,c);s.px(x,y,rgb('#FFE08A'))
    def grass(s,cols,n=260,hmax=12,seed=9):
        r=np.random.RandomState(seed)
        for _ in range(n):
            x=r.randint(W);h=int(hmax*r.uniform(.35,1)*(1.2 if abs(x/W-.5)>.3 else .8));l=r.uniform(-.3,.3);c=cols[r.randint(len(cols))]
            for q in range(h):s.px(x+l*q*q/h,H-1-q,c)
    def post(s,x,y,c,w=5,h=None):
        h=h or H-y;s.rect(x-w//2,y,w,h,c[0]);s.rect(x-w//2+w-2,y,2,h,c[1]);s.rect(x-w//2,y,w,1,c[2] if len(c)>2 else c[0])
    def rock(s,x,y,w,h,cols,seed=1):
        r=np.random.RandomState(seed);top=[];
        for xx in range(-w,w+1):
            t=xx/w;top.append(h*(1-abs(t)**2.4)*(.86+.14*math.sin(xx*.7+seed)))
        for xx,hh in zip(range(-w,w+1),top):
            for q in range(int(hh)):
                v=(q/max(1,hh))*2.2+((xx/w)*(-1 if s.sx>x else 1))*-.9+.6;v=min(3,max(0,v+(B[min(H-1,max(0,int(y+q))),min(W-1,max(0,int(x+xx)))]-.5)*.9));s.px(x+xx,y+h-hh+q,cols[int(v)])
    def house(s,x,y,w,h,wall,roof,win,rh=None,side=3,door=True,nw=2):
        rh=rh or int(h*.6);s.rect(x,y-h,w,h,wall[0]);s.rect(x+w-side,y-h,side,h,wall[1])
        for k in range(rh):s.rect(x-1+k//2+(k%2)*0,y-h-k,w+2-2*(k//2),1,roof[0] if k<rh-1 else roof[1])
        s.rect(x-1,y-h,w+2,1,roof[1])
        for k in range(nw):s.rect(x+2+k*(w-side-3)/max(1,nw),y-h+max(2,h*.28),max(1,w//9),max(2,h*.28),win)
        if door:s.rect(x+w//2-1,y-max(3,h*.4),2 if w<20 else 3,max(3,h*.4),roof[1])
def chapel(m,x,y,wall,roof,win,out,z=1.35):
    w,h=int(15*z),int(9*z);m.house(x,y,w,h,wall,roof,win,int(6*z),int(3*z),False,3);tw,th=int(6*z),int(16*z);tx=x-tw+1;m.rect(tx,y-th,tw,th,wall[0]);m.rect(tx+tw-2,y-th,2,th,wall[1])
    for k in range(int(6*z)):q=max(1,int((tw+2)*(1-k/(6*z))));m.rect(tx-1+(tw+2-q)//2,y-th-k,q,1,roof[0] if k else roof[1])
    ct=y-th-int(6*z)-4;cx=tx+tw//2;m.rect(cx,ct,1,5,out);m.rect(cx-1,ct+1,3,1,out);m.rect(tx+tw//2-1,y-th+4,2,4,win);m.rect(tx+tw//2-1,y-5,2,5,out)
MAPS={}
def mp(name,x,y,ink):
    def d(f):MAPS[name]=(f,x,y,ink);return f
    return d
# ink 0: dark words on a light sky. 1: white words on a dark sky. x,y: where the dove's feet stand
WOOD=C('#8A6040','#63432F','#A97B54');NW=C('#4A3630','#33252A','#5C463C')
@mp('paper',392,207,0)
def paper():
    im=S.scene(W,H,S.DAY,.665,352,26,(.62,.50,.04,.055),.40,(.90,.19,.885),None,False,clouds=((.855,.27,44),(.645,.455,28),(.05,.47,30)));m=M();m.im=np.array(im)[...,:3].astype(float);m.post(392,207,WOOD,5,16);return m
@mp('ink',398,212,1)
def ink():
    m=M(3);m.sx=424;m.sky(C('#0B1020','#111832','#19234A','#243362','#35497C','#4D6796'),(424,112),130,1.2);m.stars(120,rgb('#FFF8E4'),rgb('#7F93C4'));m.disk(424,112,16,C('#FFFBEA','#F4EBCB'),rgb('#6A7FB4'),1.7,.4,rgb('#D8CDAA'))
    sn=C('#F2F6FF','#CBD8F0','#9FB3DA','#7C92C0');m.mount(m.ridgey(HY+4,44,12),C('#5A6E9E','#485B8C','#384A78','#2D3C66'),HY+10,C('#DCE7FA','#A9BCE0','#8096C2'),.6);P=C('#2C4460','#213650','#182840','#101C30')
    for x in range(-4,W,9):m.pine(x+m.R.randint(5),HY+9+m.R.randint(3),m.R.randint(14,24),P,None)
    m.hill(HY+10,4,1,420,sn,dd=22);m.water(HY+17,HY+30,C('#4E679C','#3D5488','#304471'),424,C('#FFF4CF','#C9CFE2'),rw=16);g=m.hill(HY+33,5,2.6,500,sn,dd=26)
    for x,h in((20,44),(52,58),(88,40),(470,62),(505,48),(540,66),(150,34)):m.pine(x,g[x]+6,h,P,C('#E8F0FF','#A9BEE4'))
    m.house(222,g[230]+9,34,15,C('#7A5140','#55382F'),C('#EAF1FF','#B5C6E6'),rgb('#FFD27A'),11,6,True,2);m.rect(246,g[230]-20,4,8,rgb('#55382F'));
    for k,(a,b) in enumerate(((249,-26),(251,-31),(250,-37),(253,-43))):m.rect(a,g[230]+b,3+k,3,rgb('#8C9CC6'))
    m.path(238,300,g[230]+10,C('#B9C8E8','#CBD8F0'),2,30,.03);m.post(398,212,NW,6,20);m.rect(394,211,9,2,sn[0])
    for _ in range(150):m.px(m.R.randint(W),m.R.randint(H),sn[0])
    return m
@mp('devotion',404,214,1)
def devotion():
    m=M(5);m.sx=300;m.sky(C('#230814','#380D1B','#541522','#762228','#A84232','#E07F45','#F6B765','#FFE3A0'),(300,152),118,2.9)
    a=np.arctan2(Y-150,X-300);r=np.hypot(X-300,Y-150);ray=(np.sin(a*26)>.45)&(Y<150)&(r>30)&(r<230)&(B<np.clip(1-r/230,0,1)*.55);m.im[ray]=m.im[ray]*.55+rgb('#FFD48A')*.45
    cl=C('#F2A15F','#C4563F','#7E2530','#4D1522');[m.cloud(*c,cl) for c in((70,96,70),(500,84,90),(196,120,44),(430,122,50))]
    m.mount(m.ridgey(HY+2,26,31),C('#8C3436','#6E2732','#541D2C','#3E1524'),HY+12);R=C('#7A2E2C','#5B2026','#421620','#2C0E18');m.hill(HY+12,7,.4,430,R,dd=18)
    x=np.arange(W);y=HY+26-46*np.exp(-((x-300)/78.)**2)+3*np.sin(x/37.);yy=np.round(y).astype(int);d=Y-yy[None,:];v=.2+d/22.+np.abs(X-300)/300.;v[d==0]=0;m.dith(v,C('#C46A3E','#8C3A30','#5F2228','#3A1420'),d>=0)
    t=int(y[300]);wd=C('#4A2418','#2A120F');m.rect(297,t-62,7,64,wd[0]);m.rect(302,t-62,2,64,wd[1]);m.rect(280,t-48,41,6,wd[0]);m.rect(280,t-43,41,1,wd[1]);m.rect(296,t-62,1,62,rgb('#FFC670'));m.rect(280,t-49,41,1,rgb('#FFC670'))
    m.path(300,250,t+2,C('#E59A5A','#B96440','#8C3A30'),1,34,.05);T=C('#5B2A26','#431D20','#30131A','#200C12')
    for q,h in((120,30),(136,38),(470,40),(488,30),(60,26)):m.cyp(q,int(y[q])+4,h,T)
    for _ in range(90):q=m.R.randint(W);w=m.R.randint(200,H);m.px(q,w,rgb('#F2A15F') if m.R.rand()<.4 else rgb('#9C4434'))
    m.rock(404,214,17,20,C('#B0634A','#84403A','#5E2A2E','#3E1A22'),3);m.grass(C('#4D1B20','#6E2A28','#2C0E18'),230,13);return m
@mp('dawn',396,214,0)
def dawn():
    m=M(4);m.sx=330;m.sky(C('#F2C89A','#F7D2A0','#FBDDAA','#FFE6B4','#FFEDBE','#FFF2C6'),(330,140),150,2);m.disk(330,140,25,C('#FFB73A','#FFC94F','#FFE07A'),rgb('#FFF0B0'),1.6,.6);cl=C('#FFF8E6','#FFE2C0','#F7C39B');m.cloud(480,60,86,cl);m.cloud(90,92,60,cl)
    m.mount(m.ridgey(HY,30,44),C('#E5A878','#CF8A66','#B8735C','#A0614F'),HY+10)
    for x,w,h in((60,46,34),(520,60,46)):
        for k in range(h):q=w*(.72+.28*(k/h))+(2 if k%7<2 else 0);m.rect(x-q/2,HY+6-h+k,q,1,C('#E0935F','#CC7C50','#D88858')[k//4%3]);m.rect(x+q/2-q*.28,HY+6-h+k,q*.28,1,C('#B5664A','#A05840')[k//5%2])
    D=C('#FFDD95','#F6C274','#E3A058','#C88046');
    def dune(b,a,ph,per):
        x=np.arange(W);y=b-a*np.abs(np.sin(x/per*math.pi+ph))**1.5;yy=np.round(y).astype(int);d=Y-yy[None,:];g=np.gradient(y)[np.clip(X-(np.maximum(d,0)*.9+5*np.sin(d/9.)).astype(int),0,W-1)];v=np.where(g<0,.25,1.9)+d/40.;v[d==0]=0;m.dith(v+np.where(((d+X//3)%9)==0,.35,0),D,d>=0);return yy
    dune(HY+16,16,.5,190);g=dune(HY+36,24,2.0,260)
    P=C('#8FA24E','#6E8540','#526834','#3B4C28');wt=C('#9ED3CF','#74B6BC','#5498A6')
    for y in range(190,201):w=54*math.sqrt(max(0,1-((y-195)/6.)**2));m.rect(236-w,y,2*w,1,wt[(y-190)//4%3])
    for q in range(190,284,3):m.cyp(q,191+(q%2),4,P)
    for x,h in((200,46),(218,34),(262,52),(276,36)):m.palm(x,194,h,P,C('#9A6A42','#7A5034'))
    dune(H+8,26,1.1,330);m.rock(396,214,18,18,C('#E9B27C','#CF9060','#AE7048','#8A543A'),2);m.rock(426,222,10,12,C('#E9B27C','#CF9060','#AE7048','#8A543A'),5);return m
@mp('still',376,211,1)
def still():
    m=M(8);m.sx=300;m.sky(C('#0C2C36','#0F3A46','#164D58','#23656E','#3E8688','#6FAFA6','#A9D3BE','#E8EDC6'),(300,150),150,2.2);m.stars(46,rgb('#DFF5EE'),rgb('#5C9C9E'),.45);m.disk(428,84,9,C('#F6FBE9','#E0EFD8'),rgb('#3E8688'),1.8,.3)
    cl=C('#8CC4B8','#4F9494','#2D6E76');m.cloud(480,104,80,cl);m.cloud(80,118,60,cl)
    m.mount(m.ridgey(HY-2,62,17),C('#6FA6A4','#4C8488','#35686F','#25515A'),HY+4,C('#E4F4EC','#A9D0CC','#7FB0B2'),.55);P=C('#2F6A64','#225350','#173F40','#0F2D31')
    for x in range(0,W,7):m.pine(x+m.R.randint(4),HY+6,m.R.randint(8,20) if not 250<x<330 else m.R.randint(5,9),P)
    wl=HY+6;m.water(wl,H,C('#5FA3A0','#3C7F84','#28646E','#184A56'),300,C('#F4F3CC','#B9DDC6'));keep=m.im.copy();m.reflect(wl,62,.45);z=np.clip((Y-wl)/62.,0,1)[...,None];m.im=np.where(Y[...,None]>=wl,m.im*(1-z)+keep*z,m.im)
    for _ in range(60):
        y=m.R.randint(wl+4,H);m.rect(m.R.randint(W),y,m.R.randint(4,14),1,rgb('#8FCBC2') if m.R.rand()<.5 else rgb('#1B505B'))
    bx,by=226,206
    for k in range(9):q=46-k*2.6-(k==0)*0;m.rect(bx-q/2+k*.4,by+k,q,1,C('#C98A56','#A86C42','#7E4E34')[min(2,k//3)])
    m.rect(bx-24,by-1,48,1,rgb('#E9B27C'));m.rect(bx-10,by-2,3,2,rgb('#7E4E34'));m.rect(bx+8,by-2,3,2,rgb('#7E4E34'));m.rect(bx-20,by+10,42,1,rgb('#184A56'))
    dk=C('#9A6E4C','#74503A','#5A3C2E')
    for k in range(30):
        y=214+k;x0=372-k*.2;w=64+k*3.3;m.rect(x0-6,y,w+120,1,dk[0] if k%6<4 else dk[2]) if k<34 else 0
    for x in(376,430,486,548):m.rect(x-3,206,7,42,dk[1]);m.rect(x-3,206,2,42,dk[0]);m.rect(x-3,206,7,1,rgb('#C29468'))
    m.post(376,211,C('#9A6E4C','#74503A','#C29468'),7,37)
    for x in(20,34,44,58,96,110):
        for q in range(m.R.randint(22,40)):m.px(x+math.sin(q*.06)*3,H-1-q,rgb('#2F6A64'));
        m.rect(x+2,H-44-x%7,2,8,rgb('#7E4E34'))
    return m
@mp('garden',402,212,0)
def garden():
    m=M(6);m.sx=420;m.sky(C('#BFE3EE','#CBE8E6','#DAECDB','#E9F0CF','#F6F0C4','#FFF0B8'),(420,110),150,1.5);m.disk(440,70,17,C('#FFD85C','#FFE68A'),rgb('#FFF6C4'),1.8,.5);cl=C('#FFFFFF','#F2F7EC','#D3E6DC');m.cloud(300,54,70,cl);m.cloud(90,80,84,cl);m.cloud(530,104,60,cl)
    G=C('#CFE08C','#A9C96A','#82AC52','#608A42');T=C('#A8CB62','#7FAE4C','#5A8A3E','#3F6A33');m.hill(HY-4,9,.6,380,C('#C9DDA8','#ADCB92','#93B880'),dd=20);g=m.hill(HY+6,7,2.2,330,G,dd=18)
    for x in range(6,W,26):m.tree(x+m.R.randint(8),g[min(W-1,x)]+2,m.R.choice([5,6,7]),T,WOOD)
    m.hill(HY+20,3,1.3,600,G,dd=30);hd=C('#7FAE4C','#5A8A3E','#3F6A33')
    for x0,x1 in((0,196),(274,560)):
        m.rect(x0,182,x1-x0,13,hd[1]);m.rect(x0,181,x1-x0,2,hd[0]);m.rect(x0,193,x1-x0,2,hd[2])
        for _ in range((x1-x0)//3):m.px(m.R.randint(x0,x1),m.R.randint(182,193),hd[m.R.randint(3)])
    st=C('#F4EBD6','#D9CBB0','#B3A385')
    for x in(198,262):m.rect(x,150,10,46,st[0]);m.rect(x+7,150,3,46,st[1]);m.rect(x-2,148,14,3,st[1]);m.rect(x-2,193,14,4,st[1])
    for k in range(-37,38):
        y=150-math.sqrt(max(0,37**2-k*k))*.72
        for q in range(6):m.px(235+k,y+q,st[0 if q<3 else 1])
    for _ in range(120):
        k=m.R.randint(-40,41);y=149-math.sqrt(max(0,38**2-k*k))*.72+m.R.randint(-3,5);m.px(235+k,y,C('#5A8A3E','#7FAE4C','#F08FA8','#FFFFFF')[m.R.randint(4)])
    for x in(199,264):
        for q in range(150,194,2):m.px(x+m.R.randint(9),q,C('#5A8A3E','#F08FA8','#7FAE4C')[m.R.randint(3)])
    m.path(235,262,194,C('#F6E8C6','#E6D2A6','#CDB484'),16,62,.01,rgb('#608A42'));m.flowers(200,C('#F08FA8','#E85D75','#FFFFFF','#FFC94F','#B48BD8','#F7A55C'),330,4,rgb('#5A8A3E'));m.path(235,262,194,C('#F6E8C6','#E6D2A6','#CDB484'),16,62,.01,rgb('#608A42'))
    m.tree(506,214,42,T,WOOD);m.rect(394,212,17,4,st[0]);m.rect(394,215,17,1,st[2]);m.rect(398,216,9,14,st[0]);m.rect(404,216,3,14,st[1]);m.rect(395,229,15,4,st[1]);return m
@mp('counsel',392,214,1)
def counsel():
    m=M(9);m.sx=240;m.sky(C('#0E1230','#151B42','#1E2656','#2B346E','#3E4788','#5A5CA0','#7E74B4'),(240,150),170,1.4);m.stars(190,rgb('#F6F3FF'),rgb('#8E97D6'),.66)
    for k in range(260):
        t=m.R.rand();x=t*W;y=118-t*120+m.R.normal()*13;m.px(x,y,C('#3E4788','#5A5CA0','#AAB2EE')[m.R.randint(3)])
    for a,b in(((96,40),(122,30)),((122,30),(150,38)),((150,38),(168,26)),((96,40),(104,62)),((430,44),(458,58)),((458,58),(486,46)),((486,46),(480,22)),((480,22),(430,44))):
        n=int(max(abs(a[0]-b[0]),abs(a[1]-b[1])));[m.px(a[0]+(b[0]-a[0])*q/n,a[1]+(b[1]-a[1])*q/n,rgb('#4A55A0')) for q in range(0,n,2)]
        for p in(a,b):m.rect(p[0]-1,p[1]-1,2,2,rgb('#FFF6D6'))
    m.mount(m.ridgey(HY+2,40,52),C('#4A5192','#3A4180','#2D346C','#232959'),HY+12);G=C('#3E4A86','#2E3870','#222A5A','#181E46');m.hill(HY+10,6,.3,400,G,dd=16);x=np.arange(W);y=HY+30-34*np.exp(-((x-236)/92.)**2)+3*np.sin(x/41.);yy=np.round(y).astype(int);d=Y-yy[None,:];v=.3+d/20.+np.abs(X-240)/420.;v[d==0]=0;m.dith(v,G,d>=0)
    wl=C('#C9CDF0','#969CD0','#6A70AC');t=int(y[236]);m.rect(218,t-34,38,38,wl[0]);m.rect(244,t-34,12,38,wl[1]);m.rect(215,t-36,44,3,wl[2])
    for k in range(-21,22):h=math.sqrt(21*21-k*k);[m.px(237+k,t-36-q,wl[1 if k>5 else 0] if (k+40)%9 else wl[2]) for q in range(int(h))]
    for q in range(16):m.rect(226+q*.35-q*.55,t-58+q*1.2,5,1,rgb('#0E1230'))
    for q in range(20):m.rect(222-q*.72,t-52-q*.5,3,4,rgb('#8A6A4A') if q<16 else rgb('#E0B878'))
    lit=rgb('#FFD88A');[m.rect(a,t-24,4,8,lit) for a in(223,232)];m.rect(229,t-9,6,13,rgb('#4A3A5A'))
    for hx,w,h in((160,20,11),(184,16,9),(286,18,10),(310,22,12),(338,16,9),(128,16,9)):m.house(hx,int(y[hx])+5,w,h,C('#A7ABDC','#7A80BC'),C('#5A4A86','#40356A'),lit,7,4,False,2)
    m.path(238,300,t+4,C('#8E93C8','#6A70AC','#4A5192'),1,34,.05);T=C('#35508A','#283E74','#1C2C5A','#131E44')
    for q,h in((96,34),(108,26),(372,20),(470,46),(492,36),(520,52),(30,44),(54,30)):m.cyp(q,int(y[q])+8,h,T)
    m.rect(384,214,17,3,rgb('#B98A5C'));m.rect(384,217,17,3,rgb('#4E5FB0'));m.rect(386,220,17,4,rgb('#A84A5C'));m.rect(383,224,19,4,rgb('#D9C08C'));m.rock(393,228,22,20,C('#6A70AC','#4A5192','#343B76','#222A5A'),4);m.grass(C('#222A5A','#2E3870','#131E44'),240,12);return m
@mp('harvest',398,212,1)
def harvest():
    m=M(11);m.sx=340;m.sky(C('#3A1422','#561C28','#7A2A2E','#A03F30','#C95F36','#E98A46','#F9B860','#FFDE94'),(340,146),150,2.6);m.disk(340,142,24,C('#FFC24A','#FFD871','#FFEFB0'),rgb('#FFD88A'),1.5,.5);cl=C('#F7A860','#C8603E','#8A3034');m.cloud(480,74,90,cl);m.cloud(90,106,70,cl)
    m.mount(m.ridgey(HY+2,22,71),C('#A4503C','#84403A','#683036','#4E2430'),HY+10);A=C('#F5B04A','#DE8434','#B85A2C','#8A3E28');R=C('#F08048','#CE5632','#A03A2C','#742A28');G=C('#C99A42','#A87A38','#855C30','#644228');g=m.hill(HY+8,7,1.7,360,G,dd=16)
    for x in range(4,W,15):m.tree(x+m.R.randint(8),g[min(W-1,x)]+3,m.R.choice([5,6,7]),(A,R)[m.R.randint(2)],C('#5A3426','#40241E'))
    m.hill(HY+24,5,.2,520,G,dd=28);x=226;y=204;w=C('#B23C30','#8A2C2A');m.rect(x,y-28,44,28,w[0]);m.rect(x+32,y-28,12,28,w[1])
    for q in range(x,x+44,4):m.rect(q,y-28,1,28,w[1])
    for k in range(17):q=[0,0,1,1,2,3,4,5,6,8,10,12,14,16,18,20,21][k];m.rect(x-3+q,y-28-k,50-2*q,1,rgb('#6A4A44') if k<16 else rgb('#3E2A2C'));
    m.rect(x+12,y-16,16,16,rgb('#F2DEC4'));m.rect(x+14,y-14,12,14,rgb('#6E2424'));[m.px(x+14+q,y-14+q,rgb('#F2DEC4')) for q in range(12)];[m.px(x+25-q,y-14+q,rgb('#F2DEC4')) for q in range(12)];m.rect(x+17,y-36,7,6,rgb('#FFD88A'));m.rect(x+52,y-44,13,44,rgb('#C9B8A4'));m.rect(x+61,y-44,4,44,rgb('#94806E'));[m.rect(x+52+abs(k),y-45-(6-abs(k)),13-2*abs(k) if k<=0 else 0,1,rgb('#8A7A74')) for k in range(-6,1)]
    yy=Y-206;z=yy+6.;row=((X-280)/np.maximum(z,1)*1.9);rw=np.abs((row%1)-.5)*2;m.dith(.4+rw*1.8+yy/50.,C('#D99A48','#B87436','#8E5230','#663828'),Y>=206)
    def pk(x,y,r):
        for q in range(-r,r+1):
            for k in range(-int(r*.75),int(r*.75)+1):
                if (q/r)**2+(k/(r*.75))**2<=1:m.px(x+q,y+k,C('#FFB04A','#F08A30','#C96424','#964420')[min(3,max(0,int(1.4+q/r*-1.0*(1 if m.sx>x else -1)+k/r+((q+30)%4==0)*.8)))])
        m.rect(x,y-int(r*.75)-3,2,3,rgb('#6E7A34'))
    for a in((304,222,8),(322,229,10),(286,231,9),(206,226,9),(184,234,11),(440,232,11),(350,236,8)):pk(*a)
    for hx,hy in((470,222),(500,230)):[m.rect(hx,hy-16+q,30,1,C('#F4C868','#D9A248','#B27E38')[(q//3)%3]) for q in range(17)];m.rect(hx+9,hy-16,1,17,rgb('#7A4A2A'));m.rect(hx+20,hy-16,1,17,rgb('#7A4A2A'))
    m.post(398,212,C('#7A4E34','#573526','#A06E48'),6,36);m.rect(360,219,200,3,rgb('#7A4E34'));m.rect(360,229,200,3,rgb('#573526'));m.post(360,214,C('#7A4E34','#573526','#A06E48'),5,34);m.post(446,214,C('#7A4E34','#573526','#A06E48'),5,34);m.grass(C('#B87436','#D99A48','#663828'),240,13);return m
@mp('grace',398,213,0)
def grace():
    m=M(12);m.sx=330;m.sky(C('#F3CBDD','#F7D5DF','#FADFE0','#FDE8DF','#FFF0DD','#FFF5DE'),(330,120),150,1.6);m.disk(336,112,20,C('#FFFBF0','#FFEFD8'),rgb('#FFF8E8'),1.7,.5);cl=C('#FFFFFF','#FCE8EE','#EFC6D6');m.cloud(480,62,84,cl);m.cloud(100,86,70,cl)
    m.mount(m.ridgey(HY-2,46,23),C('#D9B6CC','#BE98B8','#A783A8','#937498'),HY+6,C('#FFFFFF','#F2DEE8','#DDC0D2'),.5);P=C('#FFD9E6','#F7AEC8','#E583A8','#C05E8A');K=C('#7A4A50','#57333C');g=m.hill(HY+6,6,.9,400,C('#D9DFA0','#B5C98A','#90AE74'),dd=16)
    for x in range(8,W,21):m.tree(x+m.R.randint(9),g[min(W-1,x)]+3,m.R.choice([5,6,7]),P,K)
    wl=HY+19;m.water(wl,H-34,C('#CFE3EA','#AFCFDE','#93B8D0','#7BA0C0'),336,C('#FFF6E4','#F9D6DF'))
    x=np.arange(W);y=214+10*np.cos((x-250)/120.)+2*np.sin(x/29.);yy=np.round(y).astype(int);d=Y-yy[None,:];m.dith(.2+d/16.,C('#DDE4A6','#B7CC88','#8FB070','#6C905C'),d>=0)
    rd=C('#D9503E','#A83430','#F08A6A')
    for k in range(-62,63):
        a=188-22*math.cos(k/62*math.pi/2);b=m.rect;m.rect(240+k,a,1,5,rd[0]);m.px(240+k,a+4,rd[1]);m.rect(240+k,a-11,1,2,rd[2])
        if k%12==0:m.rect(240+k,a-14,2,15,rd[0]);m.rect(240+k-1,a-15,4,2,rd[1])
    for k in(-40,0,40):m.rect(240+k-2,188-22*math.cos(k/62*math.pi/2)+5,4,22,rd[1])
    m.tree(494,222,46,P,K);m.tree(44,226,40,P,K)
    for _ in range(150):m.rect(m.R.randint(W),m.R.randint(60,H),2,1,P[m.R.randint(3)])
    sl=C('#CFC4C8','#A89CA6','#80747F');m.rect(390,213,17,3,sl[0]);m.rect(388,216,21,3,sl[1]);m.rect(393,219,11,9,sl[0]);m.rect(396,221,5,5,rgb('#FFD88A'));m.rect(401,219,3,9,sl[1]);m.rect(390,228,17,2,sl[1]);m.rect(395,230,7,14,sl[0]);m.rect(399,230,3,14,sl[1]);m.rect(391,243,15,5,sl[2]);return m
@mp('vigil',386,215,1)
def vigil():
    m=M(13);m.sx=250;m.sky(C('#150F30','#1E1642','#2A1F56','#3B2C6E','#543F88','#7558A0','#9A74B4','#C79AC0'),(250,160),170,1.6);m.stars(130,rgb('#FFF8FF'),rgb('#8F7CC8'),.6);m.disk(470,50,13,C('#FBF3FF','#E2D4F4'),rgb('#543F88'),1.8,.35,rgb('#C4B2E0'))
    lx,ly=236,104
    for s_ in(-1,1):
        for q in range(0,300):
            x=lx+s_*q;w=2+q*.17
            for k in range(int(-w),int(w)+1):
                yy=ly-q*.10*1+k
                if 0<=x<W and 0<=yy<HY and B[int(yy),int(x)]<max(0,.62-q/420):m.im[int(yy),int(x)]=m.im[int(yy),int(x)]*.55+rgb('#FFE9A8')*.45
    cl=C('#7558A0','#4A3878','#342860');m.cloud(90,122,70,cl);m.cloud(440,126,80,cl);m.water(HY,H,C('#6A57A0','#4C4088','#382F70','#272058'),236,C('#FFE9A8','#B9A0D8'),rw=22)
    for _ in range(70):y=m.R.randint(HY+4,H);m.rect(m.R.randint(W),y,m.R.randint(4,16),1,rgb('#8C78C0') if m.R.rand()<.6 else rgb('#2A2260'))
    K=C('#6A5C94','#4C4278','#352E5E','#231E46')
    def cliff(x0,x1,top,sd):
        r=np.random.RandomState(sd);h=top
        for x in range(x0,x1):
            e=min(x-x0,x1-1-x);yy=top+max(0,(10-e))*2.6+2*math.sin(x*.23)+(r.rand()>.8);yb=min(H,HY+40+12*math.sin((x-x0)/(x1-x0)*math.pi)) if x1<W else H
            for y in range(int(yy),int(yb)):
                v=(y-yy)/22.+((x*5+y//5*7)%11)/11.*1.1;m.px(x,y,K[min(3,int(v+B[y,min(W-1,x)]*.5))] if y-yy>3 else C('#7FA08A','#5E8272')[int(x%3==0)])
            for q in range(3):m.px(x,yb+q-1,rgb('#D9CCF0') if (x+q)%4 else rgb('#8C78C0'))
    cliff(168,312,160,1);w=C('#F4EEF8','#CFC2E0','#A898C6')
    for q in range(58):hw=8-q*.065;a=162-q;m.rect(lx-hw,a,2*hw+1,1,w[0]);m.rect(lx+hw*.3,a,hw*.7+1,1,w[1]);(m.rect(lx-hw,a,2*hw+1,1,rgb('#C2456A') if 1 else 0) if 14<=q<24 or 36<=q<46 else 0);(m.rect(lx+hw*.3,a,hw*.7+1,1,rgb('#8E2F54')) if 14<=q<24 or 36<=q<46 else 0)
    m.rect(lx-7,103,15,2,rgb('#352E5E'));m.rect(lx-4,95,9,8,rgb('#FFE9A8'));m.rect(lx-1,95,1,8,rgb('#352E5E'));m.rect(lx+2,95,1,8,rgb('#352E5E'));[m.rect(lx-5+k,94-k,11-2*k,1,rgb('#C2456A')) for k in range(6)];m.house(254,163,24,11,w,C('#C2456A','#8E2F54'),rgb('#FFD88A'),8,5,False,2)
    cliff(338,W+12,216,5);m.rock(386,215,15,10,K,3);m.grass(C('#5E8272','#4C4278','#7FA08A'),140,9);return m
@mp('stone',396,211,1)
def stone():
    m=M(14);m.sx=420;m.sky(C('#2A3038','#343C46','#424B57','#535E6B','#6A7682','#87929C','#A9B2B8'),(420,150),170,1.2);cl=C('#727D88','#56616D','#414A55');[m.cloud(*c,cl) for c in((90,46,120),(300,62,100),(500,40,130),(200,100,70),(440,110,80))]
    sn=C('#FFFFFF','#DCE5EC','#B3C0CC');m.mount(m.ridgey(HY-4,58,9,7,1.2,.6),C('#8C98A4','#6E7A87','#56616E','#444E5A'),HY+4,sn,.6);m.mount(m.ridgey(HY+8,34,27),C('#788490','#5E6975','#4A545F','#3A434D'),HY+16,sn,.35);K=C('#A4AEB8','#808B96','#606B76','#454F5A');m.mist(HY+12,rgb('#B9C3CC'),9,.35)
    G=C('#8C9684','#6E7A6E','#56625C','#424C4A');m.hill(HY+14,6,.7,420,G,dd=18);m.hill(HY+30,6,2.1,520,G,dd=24);st=C('#D0D8DE','#A4AEB8','#76818C','#525D68')
    def col(x,y,h,w=9,br=False):
        m.rect(x,y-h,w,h,st[0]);m.rect(x+w-3,y-h,3,h,st[1]);m.rect(x+2,y-h,1,h,st[1]);m.rect(x-2,y-3,w+4,4,st[1])
        for q in range(6,h,8):m.rect(x,y-q,w,1,st[2])
        if not br:m.rect(x-2,y-h-3,w+4,4,st[0]);m.rect(x-2,y-h,w+4,1,st[2])
        else:[m.px(x+q,y-h-(q*7%4),st[0]) for q in range(w)]
    for x,h,b in((176,34,True),(200,50,False),(226,50,False),(252,50,False),(282,26,True),(150,18,True)):col(x,206,h,9,b)
    m.rect(196,148,70,7,st[0]);m.rect(196,154,70,1,st[2]);[m.rect(196+k*2.2,147-k,70-k*4.4,1,st[1] if k%4 else st[2]) for k in range(13)]
    for a in((312,216,14,10,2),(160,222,18,12,6),(120,230,24,16,8),(470,226,30,22,3),(520,234,34,26,5),(440,236,20,14,9),(338,234,16,10,4),(60,236,30,20,7)):m.rock(a[0],a[1],a[2],a[3],K,a[4])
    m.rock(396,211,20,30,K,11);m.rock(396,240,40,16,K,12)
    for _ in range(80):m.px(m.R.randint(W),m.R.randint(H),sn[0])
    m.grass(C('#56625C','#6E7A6E','#39433F'),200,10);return m
@mp('olive',396,212,0)
def olive():
    m=M(15);m.sx=400;m.sky(C('#CFE6EE','#D8EAE6','#E4EEDA','#EEF0CC','#F7EFC0','#FDEBB0'),(400,110),150,1.4);m.disk(410,84,16,C('#FFDC6A','#FFE998'),rgb('#FFF6CC'),1.8,.5);cl=C('#FFFFFF','#F4F4E6','#DCE0CE');m.cloud(510,56,70,cl);m.cloud(80,70,90,cl)
    m.water(HY-10,HY+4,C('#8FC6D4','#6FAFC6','#5A9AB6'),410,C('#FFF6CC','#D9EAD8'),rw=18);y=m.ridgey(HY-8,18,61);m.im[(Y>=np.round(y)[None,:])&(Y<HY-9)&((X<150)|(X>470))]=rgb('#A9BFC0');G=C('#DAD68C','#BDBE6A','#9AA052','#7A8242');T=C('#B7C48A','#8E9F62','#6A7C48','#4C5C36');K=C('#8C7458','#66523E')
    x=np.arange(W);yy=HY+10-40*np.exp(-((x-232)/88.)**2)+3*np.sin(x/33.);yi=np.round(yy).astype(int);d=Y-yi[None,:];v=.2+d/18.+np.abs(X-400)/700.;v[d==0]=0;m.dith(v,G,d>=0);w=C('#FFFDF4','#E3DCC8','#C4B9A0')
    for hx,hw,hh,dm in((180,18,11,0),(200,16,13,0),(214,22,18,1),(238,18,14,0),(256,20,11,0),(190,15,10,2),(226,16,11,2),(250,16,10,2),(276,15,9,0),(160,14,9,0)):
        b=int(yy[hx+hw//2])+4+dm*(5 if dm==2 else 0);m.rect(hx,b-hh,hw,hh,w[0]);m.rect(hx+hw-4,b-hh,4,hh,w[1]);m.rect(hx,b-hh,hw,1,w[2]);m.rect(hx+3,b-hh+4,2,3,rgb('#4E7FA0'));m.rect(hx+8,b-hh+4,2,3,rgb('#4E7FA0'))
        if dm==1:[m.px(hx+hw//2+k,b-hh-1-q,C('#5E9AC4','#3F789E')[int(k>2)]) for k in range(-7,8) for q in range(int(math.sqrt(49-k*k)))];m.rect(hx+hw//2,b-hh-13,1,5,rgb('#8C7458'));m.rect(hx+hw//2-1,b-hh-11,3,1,rgb('#8C7458'))
    g=m.hill(HY+22,7,.5,420,G,dd=20)
    for r_ in range(3):
        for k in range(14):
            px=20+k*42+r_*17+m.R.randint(6);py=HY+28+r_*12
            if 340<px<450 and r_==2 or px>W:continue
            m.tree(px,py+m.R.randint(3),6+r_*1.8,T,K)
    m.path(232,300,HY+14,C('#F6EBC6','#E4D29C','#CDB67A'),1,36,.05,rgb('#9AA052'));m.tree(500,220,38,T,K);m.tree(66,230,32,T,K)
    tc=C('#D98A5A','#B56840','#8A4C32')
    for jx,jy in((430,236),(448,240)):[m.rect(jx-int(7*math.sin(min(1,(q+3)/17)*math.pi*.9)),jy-18+q,2*int(7*math.sin(min(1,(q+3)/17)*math.pi*.9)),1,tc[0 if q%6 else 1]) for q in range(18)];m.rect(jx-4,jy-20,8,2,tc[1])
    for q in range(6):m.rect(372-q*.5,218+q*5,52+q,5,C('#F4EBD6','#DCCDB0')[q%2]);[m.rect(372+k*13+(q%2)*6,218+q*5,1,5,rgb('#B3A385')) for k in range(5)]
    m.rect(370,212,56,6,w[0]);m.rect(370,217,56,1,w[2]);m.flowers(216,C('#FFFFFF','#E85D75','#FFD85C'),60,3,rgb('#7A8242'));m.rect(370,212,56,6,w[0]);m.rect(370,217,56,1,w[2]);return m
@mp('sky',394,209,0)
def sky():
    m=M(16);m.sx=420;m.sky(C('#9CCFF2','#AFD9F5','#C4E3F6','#D9EDF6','#EBF4F0','#FAF2DC'),(420,90),150,1.2);m.disk(450,66,17,C('#FFE27A','#FFF0AE'),rgb('#FFF9DC'),1.9,.5)
    for k,c in enumerate(C('#F29A9A','#F6C08A','#F8E69A','#A9DCA9','#9CC4F0','#C0A8E6')):r=np.hypot(X-150,(Y-210)*1.0);q=(r>150-k*4)&(r<=154-k*4)&(B<.62);m.im[q]=m.im[q]*.35+c*.65
    cl=C('#FFFFFF','#F1F7FC','#D0E3F2','#AFCBE4');m.cloud(300,58,70,cl);m.cloud(530,112,70,cl);G=C('#C2DE7E','#97C25E','#6E9E4A','#4E7A3E');T=C('#A8CB62','#7FAE4C','#5A8A3E','#3F6A33');K=C('#C9A98A','#A07F68','#7A5E54','#5A4546')
    def isle(x,y,w,dp,sd):
        r=np.random.RandomState(sd)
        for q in range(-w,w+1):
            t=abs(q)/w;h=dp*(1-t**1.3)*(.78+.3*abs(math.sin(q*.33+sd)))+3;ty=y+t*t*3
            for k in range(int(h)):m.px(x+q,ty+k,G[min(3,k//2+(q>w*.4))] if k<5 else K[min(3,int((k/h)*2.3+(q>0)*.8+B[min(H-1,max(0,int(ty+k))),min(W-1,max(0,x+q))]*.7))])
    isle(70,120,26,26,4);m.tree(66,121,9,T,WOOD);isle(520,150,30,30,7);m.tree(512,151,10,T,WOOD);isle(238,178,58,48,2);chapel(m,226,181,C('#FFFFFF','#D6E0EE'),C('#5E9AD8','#3F72AE'),rgb('#FFD88A'),rgb('#4A5A78'),1.3);m.tree(196,181,12,T,WOOD);m.tree(276,181,13,T,WOOD)
    for q in range(24):m.rect(292+q*.1,181+q*2,3,2,C('#FFFFFF','#CFE6F6')[q%2])
    isle(402,209,50,44,3);m.tree(434,211,17,T,WOOD)
    bx,by=330,112
    for q in range(-15,16):
        for k in range(-17,18):
            if q*q/225+k*k/289<=1 :m.px(bx+q,by+k,C('#E8604E','#FFF4E4')[int((q+60)//6%2)]*(1 if q<7 else .85))
    for q in range(8):m.px(bx-9+q*.8,by+15+q,rgb('#8C6A4A'));m.px(bx+9-q*.8,by+15+q,rgb('#8C6A4A'))
    m.rect(bx-4,by+23,9,6,rgb('#B98450'));m.rect(bx-4,by+23,9,1,rgb('#8C6A4A'))
    for c in((30,236,150),(150,246,170),(300,250,150),(440,250,170),(560,240,160)):m.cloud(*c,cl)
    return m
@mp('ember',398,215,1)
def ember():
    m=M(17);m.sx=262;m.sky(C('#160B12','#24101A','#391823','#57232C','#7E3530','#AC4E34','#DC773E','#F7A95A'),(300,172),150,1.3);m.stars(110,rgb('#FFE9D0'),rgb('#A4604E'),.5);Me=C('#A24A34','#7E3630','#5C262A','#3E1A22')
    def mesa(x,w,h,c,b=HY+12):
        for k in range(h):q=w*(.66+.34*(k/h)**1.6)+(3 if (k//5)%2 else 0);m.rect(x-q/2,b-h+k,q,1,c[min(3,(k//5)%2+(k>h*.6))]);m.rect(x+q*.18,b-h+k,q*.32,1,c[min(3,(k//5)%2+1+(k>h*.6))])
    mesa(70,110,62,Me);mesa(168,50,38,Me);mesa(470,130,74,Me);mesa(366,44,34,Me);mesa(548,60,44,Me);G=C('#8A4232','#68302C','#4A2226','#30161C');m.hill(HY+12,4,.3,500,G,dd=20);m.hill(HY+28,5,1.9,460,G,dd=26)
    fx,fy=262,216;r=np.hypot(X-fx,(Y-fy)*1.9);gl=(r<120)&(Y>HY+14)&(B<np.clip(1-r/120,0,1)*.9);m.im[gl]=m.im[gl]*.5+rgb('#F08A3C')*.5
    for k in range(30):q=1+k*.95;m.rect(196-q,186+k-4+4,2*q,1,C('#D9A26A','#B07848')[0]);m.rect(196+q*.1,186+k,q*.9,1,rgb('#F2C084') if 1 else 0)
    for k in range(18):m.rect(196-k*.35+6,198+k,k*.7+1,1,rgb('#3E1A22'))
    m.rect(194,182,4,5,rgb('#6E4430'))
    for a,b in((-13,0),(-6,3),(3,3),(10,0),(-2,5)):m.rock(fx+a,fy+b+2,5,5,C('#9A7468','#74544E','#523A3A','#382628'),a+20)
    for k in range(26):
        t=k/26;w=9*math.sin(min(1,t*1.15+.02)*math.pi*.78+.35)*(.35+t*.65);sw=math.sin(k*.5)*1.6*(1-t)
        m.rect(fx-w+sw,fy-24+k,2*w,1,rgb('#F0642C'));m.rect(fx-w*.66+sw,fy-24+k+2,w*1.32,1,rgb('#FFA23C')) if k<25 else 0
        if t>.45:m.rect(fx-w*.34+sw,fy-24+k+1,w*.7,1,rgb('#FFE48A'))
    for _ in range(70):
        a=m.R.rand();m.px(fx+m.R.normal()*(8+a*34),fy-26-a*110,C('#FFC25A','#F0642C','#FF8A3C')[m.R.randint(3)])
    c_=C('#6E8050','#4E6040','#36462E')
    for x,y,h in((322,214,26),(520,216,40),(110,212,30),(48,222,44)):
        w=max(3,h//7);m.rect(x,y-h,w,h,c_[1]);m.rect(x,y-h,1,h,c_[0]);m.rect(x+w-1,y-h,1,h,c_[2]);m.rect(x-w-2,y-h*.62,w+2,w-1,c_[1]);m.rect(x-w-2,y-h*.85,w-1,h*.25,c_[1]);m.rect(x+w,y-h*.5,w+2,w-1,c_[1]);m.rect(x+w+2,y-h*.78,w-1,h*.3,c_[2])
    lg=C('#9A6844','#6E4430','#4A2C26');m.rect(366,215,66,11,lg[0]);m.rect(366,222,66,4,lg[1]);m.rect(366,215,66,1,rgb('#F2A860'));[m.rect(374+q*11,218+q%3,6,1,lg[2]) for q in range(5)];m.rect(362,215,6,11,rgb('#D9A26A'));m.rect(364,218,2,5,lg[1]);m.grass(C('#4A2226','#68302C','#8A4232'),170,10);return m
@mp('fitness',396,211,1)
def fitness():
    m=M(18);m.sx=300;m.sky(C('#020604','#04100A','#071A10','#0B2818','#123A22','#1C5230'),(300,168),170,1.6);m.stars(70,rgb('#D9FFE4'),rgb('#2E7A48'),.45);b=C('#0E2A1A','#0A2014','#07170F');r=np.random.RandomState(4);x=0
    while x<W:
        w=r.randint(16,36);h=r.randint(24,70);m.rect(x,HY+4-h,w-2,h,b[0]);m.rect(x+w-7,HY+4-h,5,h,b[1])
        for yy in range(HY+8-h,HY,5):
            for xx in range(x+3,x+w-7,5):
                if r.rand()<.34:m.rect(xx,yy,2,2,rgb('#7CF29A') if r.rand()<.5 else rgb('#2E9A52'))
        x+=w
    for lx in(150,452):
        m.rect(lx,84,4,92,rgb('#3A4A42'));m.rect(lx-16,74,36,13,rgb('#24332C'))
        for q in range(5):
            for k in range(2):m.rect(lx-14+q*7,76+k*5,5,4,rgb('#F4FFF6'))
        for q in range(150):
            w=18+q*.62
            for xx in range(int(lx+2-w),int(lx+2+w)):
                if 0<=xx<W and 86+q<H and B[86+q,xx]<.16*(1-q/170):m.im[86+q,xx]=m.im[86+q,xx]*.6+rgb('#CFFFDC')*.4
    for k in range(18):m.rect(0,HY+2+k,W,1,C('#173A26','#0F2A1B')[(k//3)%2])
    for _ in range(620):m.rect(m.R.randint(W),HY+2+m.R.randint(6)*3,2,2,C('#2F7A4A','#1E5434','#56C878','#9AF0B4','#123A22')[m.R.randint(5)])
    m.rect(206,112,70,40,rgb('#0A140E'));m.rect(206,112,70,2,rgb('#30D158'));m.rect(206,150,70,2,rgb('#30D158'));m.rect(206,112,2,40,rgb('#30D158'));m.rect(274,112,2,40,rgb('#30D158'));m.rect(222,152,4,16,rgb('#3A4A42'));m.rect(256,152,4,16,rgb('#3A4A42'))
    for k,rr,c in((0,12,'#30D158'),):d=np.hypot(X-226,Y-132);q=(d<=rr)&(d>rr-3)&~((X<226)&(Y<132-2+k*2)&(np.arctan2(Y-132,X-226)>-2.6+k*.3));m.im[q]=rgb(c)
    for q,hh in enumerate((6,12,9,16,20)):m.rect(246+q*5,143-hh,3,hh,rgb('#30D158'))
    y0=HY+20;t=(Y-y0)/(H-y0);tr=Y>=y0;m.dith(.3+t*1.6,C('#1E8A48','#166A38','#0F4E2A','#0A3A20'),tr&(Y<y0+14));tk=C('#1C4030','#153226','#0F261D');m.dith(.2+t*1.5,tk,Y>=y0+14)
    for k in range(-9,10):
        for y in range(y0+14,H):
            q=(y-y0+10)/22.;xx=300+k*26*q
            if 0<=xx<W:m.rect(xx,y,1+int(q>1.6),1,rgb('#E4FFEC') if k%1==0 else 0)
    m.rect(0,y0+14,W,1,rgb('#E4FFEC'))
    for hx,z in((262,1),(330,1)):
        y=226;m.rect(hx-14,y-20,30,4,rgb('#F4FFF6'));[m.rect(hx-14+q*10,y-20,5,4,rgb('#30D158')) for q in range(3)];m.rect(hx-13,y-16,2,18,rgb('#8FA69A'));m.rect(hx+13,y-16,2,18,rgb('#8FA69A'));m.rect(hx-17,y+1,8,2,rgb('#8FA69A'));m.rect(hx+9,y+1,8,2,rgb('#8FA69A'))
    pd=C('#3BE06A','#22A04A','#167038');m.rect(374,211,44,37,pd[0]);m.rect(406,211,12,37,pd[1]);m.rect(374,211,44,2,rgb('#C9FFD6'));m.rect(346,224,28,24,pd[1]);m.rect(346,224,28,2,pd[0]);m.rect(418,231,28,17,pd[2]);m.rect(418,231,28,2,pd[1]);wht=rgb('#F4FFF6');m.rect(391,219,3,14,wht);m.rect(388,221,3,2,wht);m.rect(388,232,9,2,wht);return m
@mp('veil',392,214,1)
def veil():
    m=M(19);m.sx=300;m.sky(C('#0A0F1A','#101828','#182338','#22304A','#31415E','#485874','#68748A'),(300,160),170,1.0);cl=C('#3E4C66','#2A364E','#1A2438');[m.cloud(*c,cl) for c in((130,54,130),(310,40,150),(460,74,120),(230,92,90),(390,112,90))]
    bolt=rgb('#F4F8FF');pts=[(338,58),(332,76),(340,80),(330,102),(337,105),(326,132)]
    for a,c in zip(pts,pts[1:]):
        n=max(abs(a[0]-c[0]),abs(a[1]-c[1]));[m.rect(a[0]+(c[0]-a[0])*q/n,a[1]+(c[1]-a[1])*q/n,2,1,bolt) for q in range(n+1)]
    K=C('#3A4660','#28334A','#1A2336');lit=rgb('#FFD27A');r=np.random.RandomState(8);x=0;wl=HY+12
    while x<W:
        w=r.randint(14,30);h=r.randint(14,36);m.rect(x,wl-h,w,h,K[1]);m.rect(x+w-5,wl-h,5,h,K[2])
        if r.rand()<.6:[m.rect(x+q/2,wl-h-q,w-q,1,K[2]) for q in range(r.randint(4,10))]
        for yy in range(wl-h+4,wl-3,6):
            for xx in range(x+3,x+w-5,5):
                if r.rand()<.4:m.rect(xx,yy,2,3,lit)
        x+=w
    tx=236;s_=C('#7C7468','#5A554F','#3C3A3C');m.rect(tx,wl-72,17,72,s_[0]);m.rect(tx+12,wl-72,5,72,s_[1]);[m.rect(tx,wl-q,17,1,s_[1]) for q in range(4,58,7)];m.rect(tx-2,wl-76,21,20,s_[0]);m.rect(tx+14,wl-76,5,20,s_[1]);d=np.hypot(X-(tx+8),Y-(wl-66));m.im[d<7.5]=rgb('#FFF0C0');m.im[(d<8.2)&(d>=7)]=s_[2];m.rect(tx+8,wl-71,1,6,s_[2]);m.rect(tx+8,wl-66,4,1,s_[2]);[m.rect(tx-2+q*.62,wl-77-q,21-q*1.24,1,s_[2] if q%5 else s_[1]) for q in range(17)];m.rect(tx+8,wl-100,1,8,s_[1])
    for q in range(20):m.rect(tx+19+q*6,wl-22-(q%2)*3,4,22,s_[1]);m.rect(tx+20+q*6,wl-16,2,5,lit)
    m.water(wl,H-26,C('#3A4C6C','#2B3A58','#1E2A44','#141D32'),244,C('#FFD27A','#8A7A68'),rw=10)
    for x in range(20,W,34):[m.rect(x+m.R.randint(5),y,m.R.randint(2,7),1,rgb('#C49A58')) for y in range(wl+2,H-28,4)]
    st=C('#59647C','#424C62','#2E374A');m.rect(0,H-28,W,28,st[1]);m.rect(0,H-28,W,2,st[0]);[m.rect((q*23+(k%2)*11)%W,H-26+k*7,1,7,st[2]) for q in range(25) for k in range(4)];[m.rect(0,H-20+k*7,W,1,st[2]) for k in range(3)];m.rect(0,H-38,W,2,st[0]);[m.rect(x,H-38,2,10,st[0]) for x in range(4,W,14)]
    for _ in range(330):x,y=m.R.randint(W),m.R.randint(H-30);[m.px(x-q*.35,y+q,rgb('#6F82A4')) for q in range(4)]
    cu=C('#E2483C','#B8282C','#861A24','#56101C')
    for x in range(W):
        for sd in(0,1):
            e=x if sd==0 else W-1-x;L=78 if sd==0 else 66
            edge=L*(1-.0)
            for y in range(H):
                tear=L+10*math.sin(y*.11+sd)+6*math.sin(y*.37+2*sd)+((y*13)%7)-26*(y/H)**2+(26 if y<20 else 0)
                if e<tear:v=1.5+1.25*math.sin(e*.34+y*.012)+(e>tear-3)*-1.2;m.px(x,y,cu[min(3,max(0,int(v+B[y,x]*.7)))])
    m.rect(0,0,W,7,cu[2]);m.rect(0,6,W,2,rgb('#D9A24A'));lp=rgb('#2A3040');m.rect(390,222,5,26,lp);m.rect(384,214,17,4,rgb('#59647C'));m.rect(386,218,13,3,lp);m.rect(388,244,9,4,lp);return m
def save(a,n):
    i=Image.fromarray(a.clip(0,255).astype('uint8'));i.quantize(96,Image.MEDIANCUT,dither=0).save(n,optimize=True)
if __name__=='__main__':
    out=sys.argv[1];os.makedirs(out,exist_ok=True);only=sys.argv[2].split(',') if len(sys.argv)>2 else MAPS
    for k in only:
        f,x,y,i=MAPS[k];m=f();save(m.im,f'{out}/{k}.png')
    print(sum(os.path.getsize(f'{out}/{k}.png') for k in MAPS if os.path.exists(f'{out}/{k}.png'))//1024,'KB')
