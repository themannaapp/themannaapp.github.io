# The wheat valley on the front page (land-wide, land-tall, land-foot) and the first map.
import numpy as np, math
from PIL import Image
B=np.array([[0,32,8,40,2,34,10,42],[48,16,56,24,50,18,58,26],[12,44,4,36,14,46,6,38],[60,28,52,20,62,30,54,22],[3,35,11,43,1,33,9,41],[51,19,59,27,49,17,57,25],[15,47,7,39,13,45,5,37],[63,31,55,23,61,29,53,21]])/64.
def rgb(h):return np.array([int(h[i:i+2],16) for i in (1,3,5)],float)
DAY=dict(sky=['#A6D2E8','#BBDBE6','#D2E2DF','#E9E3D0','#FADDBB','#FFD3A6','#FFDCA0','#FFE9AE'],sun=['#FFC22E','#FFD45A','#FFF0B0'],cl=['#FFFFFF','#FFEBDD','#F7CDBB','#E3B3B4'],
 m1=['#F3C3B2','#D3A4B4','#B48BAC','#9C79A3'],m2=['#C79DA6','#A78098','#8C6C8E','#7A5F83'],mist='#FFE6C0',h1=['#D5D592','#B5C47C','#98B06C','#7D985E'],h2=['#C3CC78','#9DB865','#7FA156','#65874A'],tr=['#8FAE5C','#6B8F4C','#4E733F','#3A5836'],
 wat=['#FFEFC0','#FFD79A','#B9D8DC','#8FBCCB'],wh=['#FFE08A','#F4C653','#DFA63C','#BE832F','#8F5E26'],wood=['#FFF8EA','#EBD7C0','#C95F43','#8E3F33','#6A4A3A'],tk=['#8A6040','#63432F'],out='#3B2C2A')
NIGHT=dict(sky=['#0E1226','#141A33','#1B2340','#26294D','#352F58','#473660','#5B3E64','#70495F'],sun=['#FFF3CF','#FFF8E4','#8A6A7C'],cl=['#6F6C95','#585783','#454672','#383A62'],
 m1=['#5C4F78','#4A4169','#3B365B','#302E50'],m2=['#423C61','#353254','#2B2A48','#23243F'],mist='#4A3D60',h1=['#3C4A5A','#31404F','#283643','#212D39'],h2=['#35503F','#2A4236','#21362D','#1A2C26'],tr=['#2F4A3A','#233A2F','#1A2D26','#13221D'],
 wat=['#C9B7B4','#7D7096','#414A76','#363F68'],wh=['#B58A46','#94703A','#735530','#553F27','#38291D'],wood=['#B9B0C0','#8F879C','#7A3F42','#552C33','#3A2A2E'],tk=['#3D2D2B','#2A1F20'],out='#14101A')
def scene(W,H,pal,hor,sunx,sunr,river,house,tree,dove,night=False,foot=False,seed=7,clouds=(),words=.5):
    R=np.random.RandomState(seed);P={k:([rgb(c) for c in v] if isinstance(v,list) else rgb(v)) for k,v in pal.items()}
    Y,X=np.mgrid[0:H,0:W];T=np.tile(B,(H//8+1,W//8+1))[:H,:W];im=np.zeros((H,W,4));im[...,3]=255
    def dith(v,cols,mask):   # v 0..n-1
        v=np.clip(v,0,len(cols)-1);i=np.floor(v).astype(int);f=v-i;i=np.clip(i+(f>T*.9+.05),0,len(cols)-1);c=np.array(cols)[i];im[mask,:3]=c[mask];im[mask,3]=255
    full=np.ones((H,W),bool);hy=int(H*hor);sy=hy-int(sunr*(1.55 if night else .55))
    if foot:im[...,3]=0
    else:
        v=(Y/hy)**1.05*(len(P['sky'])-1);d=np.hypot(X-sunx,(Y-sy)*1.15);v=v+np.clip(1-d/(sunr*4.2),0,1)*2.2
        v=np.clip(v,0,len(P['sky'])-1);dith(v,P['sky'],full)
        if night:
            for _ in range(int(W*H/720)):
                x,y=R.randint(W),int(R.rand()**1.3*hy*.8);im[y,x,:3]=P['cl'][0] if R.rand()<.7 else P['sun'][1]
                if R.rand()<.10 and 1<x<W-2 and 1<y:
                    for a,b in((0,1),(1,0),(0,-1),(-1,0)):im[y+a,x+b,:3]=P['cl'][1]
        disk=np.hypot(X-sunx,Y-sy)
        if not night:
            halo=(disk<sunr*1.5)&(disk>=sunr)&(T<np.clip(1.05-(disk-sunr)/(sunr*.5),0,1)*.62);im[halo,:3]=P['sun'][2]
            m=disk<sunr;dith((sunr-(Y-sy)-disk*.1)/(2*sunr)*0+np.clip((Y-sy+sunr)/(2*sunr),0,1)*1.3,[P['sun'][0],P['sun'][1],P['sun'][2]],m)
        else:
            halo=(disk<sunr*1.35)&(T<.28);im[halo,:3]=P['sun'][2];m=disk<sunr*.72;im[m,:3]=P['sun'][0]
            for a,b,r in((-.25,-.2,.16),(.22,.12,.12),(-.05,.35,.1)):
                q=np.hypot(X-sunx-a*sunr,Y-sy-b*sunr)<r*sunr;im[q&m,:3]=P['cl'][0]*.35+P['sun'][0]*.65
        for cx,cy,s in clouds:
            cx,cy=cx*W,cy*H;R2=np.random.RandomState(int(cx*7+cy));n=7;bl=[(cx+(k-(n-1)/2)*s*.42,cy-(1-abs(k-(n-1)/2)/(n/2))*s*.30*R2.uniform(.5,1.2),s*R2.uniform(.26,.44)*(1-.45*abs(k-(n-1)/2)/(n/2))) for k in range(n)]
            m=np.zeros((H,W),bool);top=np.full((H,W),9.)
            for a,b,r in bl:
                q=np.hypot(X-a,(Y-b)*1.1)/r;m|=q<1;top=np.minimum(top,q+((Y-b)/r)*.0)
            m&=Y<=cy+s*.10;hh=(Y-(cy-s*.55))/(s*.65);dith(np.clip(hh,0,1)*3.0,P['cl'],m)
    def ridge(base,amp,rough,sd,pk=1.):
        r=np.random.RandomState(sd);x=np.arange(W);y=np.zeros(W);f=1/ (W*.5 if W>200 else W*.9);a=1
        for k in range(rough):
            ph=r.rand();t=(x*f*(2**k)+ph)%1;y+=a*(np.abs(t*2-1)**pk);a*=.5
        y=(y-y.min())/(y.max()-y.min());return base-amp*y
    def mount(y,cols,ly):
        r=np.random.RandomState(3);yy=np.round(y).astype(int);m=(Y>=yy[None,:])&(Y<=hy+6)
        g=np.gradient(np.convolve(np.pad(y,4,'edge'),np.ones(5)/5,'same')[4:-4]);side=np.where(X<sunx,-1,1)
        depth=(Y-yy[None,:]);z=((X+depth*side*.8).astype(int))%W;gz=g[z]*side;v=np.where(gz>0.05,2.1,np.where(gz<-.05,.5,1.3))+depth/ (H*.14);dith(v,cols,m)
        return m
    if not foot:
        best=min(range(400),key=lambda s:(lambda y:(hy-y[max(0,int(sunx-sunr*.8)):int(sunx+sunr*.8)]).max()+(0 if (hy-y[int(W*.25):int(W*.95)])  .max()>H*.10 else 99)+abs(int(np.argmin(y))-sunx)*-.04)(ridge(hy-H*.015,H*.115,6,s,1.1)))
        mount(ridge(hy-H*.015,H*.115,6,best,1.1),P['m1'],0)
        mount(ridge(hy+H*.012,H*.07,5,23,1.1),P['m2'],0)
        ms=(Y>hy-H*.022)&(Y<hy+H*.03)&(T<np.clip(1-np.abs(Y-(hy+H*.006))/(H*.03),0,1)*.42);im[ms,:3]=P['mist']
    def hill(base,amp,ph,per,cols,bot,sh=1.):
        x=np.arange(W);y=base-amp*(.6*np.sin(x/per*2*math.pi+ph)+.4*np.sin(x/per*4.3*math.pi+ph*2.3));yy=np.round(y).astype(int);m=(Y>=yy[None,:])&(Y<bot)
        dep=Y-yy[None,:];v=.15+dep/(H*.045)+np.abs(X-sunx)/W*1.0*sh;v[dep==0]-=.9;dith(v,cols,m);return yy
    def treeb(x,y,r,cols=None):
        c=cols or P['tr']
        for a,b,q in((0,-r*.9,r),(-r*.55,-r*.5,r*.7),(r*.55,-r*.45,r*.72)):
            d=np.hypot(X-x-a,Y-y-b);m=d<q;l=(1 if sunx>x else -1);v=1.6+((Y-(y+b))/q*.9-(X-x-a)/q*l*.8);
            t=np.array(c)[np.clip(np.floor(v+T*.9-.3).astype(int),0,3)];im[m,:3]=t[m];im[m,3]=255
        w=max(1,int(r*.18));im[int(y):int(y+r*.5)+1,int(x-w//2):int(x-w//2)+w+ (r>6),:3]=P['tk'][1];im[int(y):int(y+r*.5)+1,int(x-w//2):int(x-w//2)+w+(r>6),3]=255
    def cyp(x,y,h):
        for k in range(h):
            w=max(0,int(round(math.sin(min(1,(k+1)/h*1.05)*math.pi*.62)*h*.17)))
            for q in range(-w,w+1):
                if 0<=x+q<W and 0<=y-h+k<H:im[y-h+k,x+q,:3]=P['tr'][1+ (q<0)+(1 if q==-w else 0) if sunx>x else 1+(q>0)+(1 if q==w else 0)];im[y-h+k,x+q,3]=255
    g1=hill(hy+H*.035,H*.016,1.1,W*.9 if W>200 else W*1.3,P['h1'],H)
    for k in range(int(W/9)):
        x=R.randint(W);treeb(x,g1[x]+1,R.choice([2,2.4,3]))
    g2=hill(hy+H*.072,H*.022,3.6,W*.75 if W>200 else W*1.5,P['h2'],H)
    for k in range(int(W/22)):
        x=R.randint(W)
        if abs(x-house*W)>H*.07 and abs(x-river[0]*W)>6:treeb(x,g2[x]+2,R.choice([3,3.6,4.4]))
    # the river
    y0=hy+int(H*.06);y1=int(H*.90);rs=np.random.RandomState(4);dash=np.repeat(rs.rand(H,W//4+1),4,1)[:,:W];dash=np.array([np.roll(d,rs.randint(4)) for d in dash])
    for y in range(y0,H):
        t=(y-y0)/(y1-y0);c=river[0]*W+(river[1]-river[0])*W*t+math.sin(t*math.pi*2.1)*river[2]*W*(.35+t);w=1+river[3]*W*t**1.5
        a,b=int(round(c-w)),int(round(c+w))
        for x in range(max(0,a),min(W,b+1)):
            if y<g2[x]:continue
            e=min(x-a,b-x);ref=abs(x-(c+ (sunx-c)*.15))<w*.34;th=dash[y,x]
            col=(P['wat'][0] if th<.5 else P['wat'][1]) if ref else P['wat'][1] if th<.10 else P['wat'][2] if th<.72 else P['wat'][3]
            if e==0:col=P['h2'][3]
            im[y,x,:3]=col;im[y,x,3]=255
    # a small white chapel with a red roof
    if house:
        s=max(1,round(H/245*(1.25 if W<200 else 1.35),2));hx=int(house*W);gy=g2[min(W-1,hx)]+int(4*s);w,h=int(15*s),int(9*s);r=int(6*s)
        def rect(x,y,a,b,c):im[max(0,y):y+b,max(0,x):x+a,:3]=c;im[max(0,y):y+b,max(0,x):x+a,3]=255
        rect(hx,gy-h,w,h,P['wood'][0]);rect(hx+w-int(3*s),gy-h,int(3*s),h,P['wood'][1])
        for k in range(r):rect(hx-1+k//2,gy-h-k,w+2-2*(k//2),1,P['wood'][2] if k<r-1 else P['wood'][3])
        rect(hx-1,gy-h,w+2,1,P['wood'][3]);tw=int(6*s);tx=hx-tw+1;th_=int(16*s);rect(tx,gy-th_,tw,th_,P['wood'][0]);rect(tx+tw-max(1,int(1.4*s)),gy-th_,max(1,int(1.4*s)),th_,P['wood'][1])
        for k in range(int(6*s)):
            q=max(1,int((tw+2)*(1-k/(6*s))));rect(tx-1+(tw+2-q)//2,gy-th_-k,q,1,P['wood'][2] if k else P['wood'][3])
        ct=gy-th_-int(6*s)-4;cx=tx+tw//2;rect(cx,ct,1,5,P['out']);rect(cx-1,ct+1,3,1,P['out'])
        lit=P['sun'][0] if night else P['wood'][4];rect(tx+tw//2-1,gy-th_+int(3*s),2,int(3*s),lit);rect(tx+tw//2-1,gy-int(4*s),2,int(4*s),P['wood'][4])
        for k in range(3):rect(hx+int((2.5+k*3.8)*s),gy-h+int(3*s),max(1,int(1.5*s)),int(3*s),lit)
        for dx,hh in((-int(10*s),int(15*s)),(-int(14*s),int(11*s)),(w+int(4*s),int(13*s))):cyp(hx+dx,gy+1,hh)
    # wheat, in rows that open toward you
    top=hy+H*.15;x=np.arange(W);fy=np.round(top-H*.022*np.sin(x/W*2*math.pi*(1.1 if W>200 else .8)+5.2)).astype(int)
    rv=np.zeros((H,W),bool)
    for y in range(y0,H):
        t=(y-y0)/(y1-y0);c=river[0]*W+(river[1]-river[0])*W*t+math.sin(t*math.pi*2.1)*river[2]*W*(.35+t);w=1+river[3]*W*t**1.5+2;rv[y]=(np.arange(W)>c-w)&(np.arange(W)<c+w)
    m=(Y>=fy[None,:])&~rv;dep=(Y-fy[None,:]).astype(float);z=dep+6;vx=W*.5;row=((X-vx)/z*1.9+ (X-vx)*.012);rw=np.abs((row%1)-.5)*2
    v=.35+rw*1.9+dep/(H*.3)*1.3;v[dep<1]=0;dith(v,P['wh'],m)
    tuft=m&(dep>3)&(((X*7+Y*13)%11)==0)&(T<.5);im[tuft,:3]=P['wh'][0]
    bank=(np.roll(rv,2,1)|np.roll(rv,-2,1)|np.roll(rv,1,1)|np.roll(rv,-1,1))&m;im[bank,:3]=P['h2'][2]
    # the big tree
    if tree:
        tx,tr_,ty=int(tree[0]*W),tree[1]*H,int(tree[2]*H);tw=max(3,int(tr_*.17))
        for y in range(int(ty-tr_*1.1),ty+1):
            w=tw*(1+.9*max(0,(y-ty+tr_*.25)/(tr_*.25))**2)/2
            for xx in range(int(tx-w),int(tx+w)+1):
                if 0<=xx<W and 0<=y<H:im[y,xx,:3]=P['tk'][0 if (xx<tx)==(sunx<tx) and abs(xx-tx)>w*.3 else 1];im[y,xx,3]=255
        r=np.random.RandomState(5);bl=[(0,-1.55,.62),(-.55,-1.25,.5),(.55,-1.25,.5),(-.28,-1.0,.45),(.3,-.98,.44),(-.85,-1.0,.33),(.85,-1.02,.33),(-.3,-1.85,.4),(.3,-1.85,.38)]
        l=1 if sunx>tx else -1
        for a,b,q in bl:
            cx,cy,rr=tx+a*tr_,ty+b*tr_,q*tr_;nz=np.random.RandomState(int(abs(cx*3+cy))).rand(H//2+1,W//2+1).repeat(2,0).repeat(2,1)[:H,:W]
            d=np.hypot(X-cx,Y-cy)+(nz-.5)*rr*.28;m=d<rr;v=1.55+((Y-cy)*.9-(X-cx)*l*.7)/rr*1.15+(nz-.5)*1.1;t=np.array(P['tr'])[np.clip(np.floor(v+T*.6-.3).astype(int),0,3)];im[m,:3]=t[m];im[m,3]=255
    # tall wheat at your feet
    r=np.random.RandomState(9)
    for k in range(int(W*.62)):
        xx=r.randint(W);hh=int(H*r.uniform(.045,.105)*(1.25 if abs(xx/W-.5)>.3 else .85));lean=r.uniform(-.14,.14)
        if rv[H-2,xx] and r.rand()<.55:continue
        for q in range(hh):
            px,py=int(round(xx+lean*q)),H-1-q
            if 0<=px<W:im[py,px,:3]=P['wh'][3 if q<hh*.6 else 2];im[py,px,3]=255
        for q in range(7):
            px,py=int(round(xx+lean*(hh+q))),H-1-hh-q
            if 0<=px<W and 0<=py:
                im[py,px,:3]=P['wh'][1];im[py,px,3]=255
                for s in(-1,1):
                    if q%2==0 and q<6 and 0<=px+s<W:im[py,px+s,:3]=P['wh'][0 if (s>0)==(sunx>px) else 2];im[py,px+s,3]=255
    if dove:
        dx,dy,dh=int(dove[0]*W),int(dove[1]*H),int(dove[2]*H)
        s=Image.open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'dove.png')).convert('RGBA');s=s.crop(s.getbbox());dw=round(s.width*dh/s.height);a=np.array(s).astype(float);a[...,:3]*=a[...,3:]/255
        q=np.array(Image.fromarray(a.astype('uint8')).resize((dw,dh),Image.BOX)).astype(float);al=q[...,3]/255;c=q[...,:3]/np.maximum(al,.01)[...,None]
        pc=np.array([rgb(h) for h in('#5E6E82','#2B3543','#FFFFFF','#D9E1EA','#B4C1CF','#DD8A55')]);ix=((c[:,:,None,:]-pc)**2).sum(-1).argmin(-1);c=pc[ix]
        if night:c=c*np.array([.72,.74,.92])+np.array([10,8,22])
        post=int(dh*.5);pw=max(3,int(dh*.2));px=dx+int(dw*.44)-pw//2
        im[dy:dy+post,px:px+pw,:3]=P['tk'][0];im[dy:dy+post,px+pw-1,:3]=P['tk'][1];im[dy,px:px+pw,:3]=P['wood'][1] if not night else P['tk'][0];im[dy:dy+post,px:px+pw,3]=255
        for yy in range(dh):
            for xx in range(dw):
                if al[yy,xx]>.45 and 0<=dy-dh+yy+1<H and 0<=dx+xx<W:im[dy-dh+yy+1,dx+xx,:3]=c[yy,xx];im[dy-dh+yy+1,dx+xx,3]=255
    return Image.fromarray(im.clip(0,255).astype('uint8'))
def save(i,n):
    a=np.array(i);al=a[...,3].min()==0
    if al:
        k=i.convert('RGB').quantize(63,Image.MEDIANCUT,dither=0);p=np.array(k)+1;p[a[...,3]==0]=0;o=Image.fromarray(p.astype('uint8'),'P');pl=k.getpalette()[:63*3];o.putpalette([0,0,0]+pl);o.save(n,optimize=True,transparency=0)
    else:i.convert('RGB').quantize(64,Image.MEDIANCUT,dither=0).save(n,optimize=True)
if __name__=='__main__':
    import os,sys
    out=sys.argv[1]
    for nm,pal,n in(('',DAY,False),('-night',NIGHT,True)):
        save(scene(156,264,pal,.665,90,17,(.60,.36,.09,.13),.17,None,(.60,.885,.125),n,clouds=((.82,.50,19),)),f'{out}/land-tall{nm}.png')
        save(scene(560,248,pal,.665,352,26,(.62,.50,.04,.055),.235,(.835,.19,.885),(.685,.885,.145),n,clouds=((.855,.27,44),(.645,.455,28),(.05,.47,30))),f'{out}/land-wide{nm}.png')
        save(scene(440,248,pal,.60,300,26,(.66,.50,.05,.07),.17,None,None,n,foot=True).crop((0,141,440,248)),f'{out}/land-foot{nm}.png')
    for f in sorted(os.listdir(out)):
        if f.startswith('land-'):print(f,os.path.getsize(f'{out}/{f}'))
