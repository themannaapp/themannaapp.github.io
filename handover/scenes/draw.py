#!/usr/bin/env python3
"""Draws img/scenes/NN.svg. Run: python3 handover/scenes/draw.py
Each scene is 390 by 260 and goes on to the left (x down to -660) for wide screens, where the card shows more of it.
The sky or wall is NOT in the file: the card paints it at once from the scene list in index.html (HSC).
Every color has two values, day and evening; .ev on the card switches. Light comes from one side and touches every edge.
Keep y above 156 almost empty: the words sit there."""
import math,os,random
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../img/scenes')
f=lambda v:('%.1f'%v).rstrip('0').rstrip('.') if '.' in '%.1f'%v else '%d'%v
def curve(p):
    """a smooth line through the points"""
    s='M%s %s'%(f(p[0][0]),f(p[0][1]))
    for i in range(len(p)-1):
        a,b,c,d=p[max(i-1,0)],p[i],p[i+1],p[min(i+2,len(p)-1)]
        s+='C%s %s %s %s %s %s'%tuple(map(f,(b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,c[0],c[1])))
    return s
def wave(y,amps,x0=-660,x1=400,n=66):
    """a hill line: y, then (height, length, shift) for each swell"""
    return [(x,y-sum(a*math.sin(x/l+s) for a,l,s in amps)) for x in range(x0,x1+n,n)]
def hill(*a,**k): return curve(wave(*a,**k))+'V270H-660Z'
def at(x,y,amps): return y-sum(a*math.sin(x/l+s) for a,l,s in amps)

class Scene:
    def __init__(s,n,pal,mv=''): s.n=n;s.pal=pal;s.mv=mv;s.d=[];s.b=[];s.k=0
    def grad(s,name,a,b,x1=0,y1=0,x2=0,y2=1):
        s.d.append('<linearGradient id="h%d%s" x1="%s" y1="%s" x2="%s" y2="%s"><stop class="%s"/><stop offset="1" class="%s"/></linearGradient>'%(s.n,name,x1,y1,x2,y2,a,b))
    def raw(s,x): s.b.append(x)
    def p(s,c,d,x=''): s.b.append('<path class="%s" d="%s"%s/>'%(c,d,' '+x if x else ''))
    def lit(s,rim,c,d,dx=0,dy=1.5):
        """the shape in its light color, then again a little lower: a lit edge"""
        s.k+=1;i='h%dp%d'%(s.n,s.k);s.d.append('<path id="%s" d="%s"/>'%(i,d))
        s.b.append('<use href="#%s" class="%s"/><use href="#%s" x="%s" y="%s" class="%s"/>'%(i,rim,i,dx,dy,c))
    def save(s):
        n='hs%02d'%s.n;css=''
        def rule(k,v): return ('fill:none;stroke:'+v) if k[0]=='_' else ('stop-color:'+v) if k[0]=='g' else 'fill:'+v
        # drawings that are repeated with <use> take their colors from variables: they reach inside it, class rules do not
        v=[k for k in s.pal if k[0]=='v']
        if v: css+='.%s{%s}.ev .%s{%s}'%(n,';'.join('--%s:%s'%(k,s.pal[k][0]) for k in v),n,';'.join('--%s:%s'%(k,s.pal[k][1]) for k in v))
        for k,(a,b) in s.pal.items():
            if k not in v: css+='.%s .%s{%s}'%(n,k,rule(k,a))
        for k,(a,b) in s.pal.items():
            if b!=a and k not in v: css+='.ev .%s .%s{%s}'%(n,k,rule(k,b))
        t='<svg xmlns="http://www.w3.org/2000/svg" class="%s" viewBox="0 0 390 260" preserveAspectRatio="xMaxYMax meet" stroke-linecap="round" stroke-linejoin="round"><style>%s%s</style><defs>%s</defs>%s</svg>\n'%(n,css,s.mv,''.join(s.d),''.join(s.b))
        open(os.path.join(OUT,'%02d.svg'%s.n),'w').write(t);print('%02d.svg'%s.n,len(t))

def wheat():
    """1. Wheat field at sunrise. The sun is low on the left; the dove stands on the near fence post at 312,226."""
    r=random.Random(4)
    s=Scene(1,{'gA':('#FFF3D2','#D98F72'),'gB':('#FFF3D200','#D98F7200'),'su':('#FFF6DE','#F6D3A4'),
      'cl':('#FFFFFF','#8C8FB0'),'fa':('#BCC6D3','#4A5273'),'fb':('#A9B8BC','#414B66'),'tr':('#7F9384','#2F3C4D'),'tl':('#C3C49A','#7D7770'),
      'wa':('#EFE3CC','#A8938A'),'wb':('#B99F87','#5D5262'),'ro':('#A9705A','#4E3C4E'),'rl':('#D49A78','#8E6A6A'),
      'ra':('#FBE7B4','#B89A7A'),'gC':('#EBCB87','#846D66'),'gD':('#D3A255','#57475A'),'_fu':('#B98743','#43384E'),
      'rb':('#F6D793','#94786B'),'ne':('#CDA05A','#46394E'),'vs':('#A07A45','#2E2940'),'va':('#DDB266','#74606A'),'vl':('#F8E0A8','#B4957C'),'_st':('#5E4C40','#1F1C2C'),
      'po':('#8A7362','#3A3446'),'pl':('#E3C8A2','#A38579'),'pd':('#6C5A50','#2B2738')},
      '.hs01 .mv{animation:hsw 9s ease-in-out 4 alternate both;transform-origin:195px 270px}@keyframes hsw{to{transform:skewX(-2.2deg)}}')
    s.d.append('<radialGradient id="h1s"><stop class="gA"/><stop offset="1" class="gB"/></radialGradient>')
    s.raw('<circle cx="86" cy="172" r="118" fill="url(#h1s)" opacity=".85"/><circle class="su" cx="86" cy="171" r="17"/>')
    s.raw('<g class="cl"><path opacity=".5" d="M214 137c14-7 30-6 40-3 12-5 30-2 36 3 10-1 18 1 22 4H200c3-3 8-4 14-4z"/><path opacity=".45" d="M-190 128c20-8 40-7 56-3 16-6 40-3 48 3 14-1 24 1 30 5h-160c5-4 14-5 26-5z"/></g>')
    s.lit('su','fa',hill(180,[(7,61,1.2),(4,27,.4)]),0,1.1)
    # the ridge with its trees and the farm
    m=[(5,95,2.1),(2.5,41,0)]
    s.lit('ra','fb',hill(188,m),0,1.2)
    tr=''
    for x in list(range(-640,-60,42))+[118,127,136,234,242,251,262,272,281,340,350,361,374,386]:
        x+=r.uniform(-3,3);y=at(x,188,m)+2;h=r.uniform(6,12);w=h*.42
        tr+='M%s %sq%s %s 0 %sq%s %s 0 %sz'%(f(x),f(y),f(-w*2),f(-h*.35),f(-h),f(w*2),f(h*.65),f(h))
    s.lit('tl','tr',tr,.9,.7)
    s.raw('<g transform="translate(-60 -55.500) scale(1.3)">');s.p('wa','M170 190V178l9-7 9 7v12z');s.p('wb','M188 190v-12l-9-7h21l8 7v12z');s.p('rl','M168 179l11-9 1 0-10 9z');s.p('ro','M179 170h21l9 9h-20z');s.p('pd','M176 190v-7h6v7z')
    s.p('wa','M212 190v-18q0-4 5-4v22z');s.p('wb','M216 190v-22q6 0 6 4v18z');s.p('ro','M211 173q1-8 6-8t6 8z');s.raw('</g>')
    # the field, rows running to one point under the sun
    s.grad('f','gC','gD');k=[(3,120,.6)]
    d=hill(196,k);s.p('ra',d);s.raw('<path fill="url(#h1f)" d="%s" transform="translate(0 1.4)"/>'%d)
    s.p('_fu',''.join('M%s %sQ%s %s %s 262'%(f(96+i*4.6),f(at(96+i*4.6,198,k)),f(96+i*13),f(214),f(96+i*33)) for i in range(-24,14) if abs(i)>0),'stroke-width="1.3" opacity=".42"')
    # a nearer swell of wheat
    q=[(5,88,3.6),(2,37,1)]
    s.lit('rb','ne',hill(232,q),0,1.6)
    # fence: posts get nearer to the right, two rails
    s.p('po','M-660 239Q100 232 306 238V242Q100 236-660 243ZM-660 251Q100 245 306 251V255Q100 249-660 255Z')
    s.p('pl','M-660 239Q100 232 306 238V239.300Q100 233.300-660 240.300ZM-660 251Q100 245 306 251V252.200Q100 246.200-660 252.200Z')
    for x,w,y in [(-560,9,229),(-440,9,229),(-320,9,228),(-200,9,228),(-88,9,227),(24,9,227),(128,10,227),(222,11,227)]:
        s.p('po','M%s 262V%sq%s-3 %s 0V262z'%(x,y,w/2,w));s.p('pl','M%s 262V%sq2-2 3-1V262z'%(x,y))
    s.p('po','M301 262V227q11-4 22 0V262z');s.p('pd','M315 262V226q5 0 8 1.500V262z');s.p('pl','M301 262V227q2-1.200 4-1.500V262z');s.p('rl','M301 227q11-4 22 0-11 3.500-22 0z')
    s.p('_st','M309 236v18M313 233q-1 12 1 24','stroke-width=".9" opacity=".5"')
    # the nearest ears
    s.d.append('<g id="h1e"><path style="fill:none;stroke:var(--vs)" stroke-width="1.5" d="M0 0Q1-16 0-26"/><path style="fill:var(--va)" d="M0-24q-5-3-4-8 4 2 4 6 0-4 4-6 1 5-4 8zM0-30q-5-3-4-8 4 2 4 6 0-4 4-6 1 5-4 8zM0-36q-4-3-3-7 3 1 3 5 0-4 3-5 1 4-3 7zM0-41q-2-4 0-8 2 4 0 8z"/><path style="fill:var(--vl)" d="M0-24q-5-3-4-8 3 2 4 8zM0-30q-5-3-4-8 3 2 4 8zM0-36q-4-3-3-7 2 1 3 7z"/></g>')
    e=''
    for x in list(range(-650,-10,64))+list(range(0,296,13))+[333,342,351,360,371,382]:
        x+=r.uniform(-6,6);e+='<use href="#h1e" transform="translate(%s %s) rotate(%s) scale(%s)"/>'%(f(x),f(268+r.uniform(0,6)),f(r.uniform(-3,11)),f(r.choice((.5,.6,.7,.8,.9))))
    s.raw('<g class="mv">'+e+'</g>');s.save()

def lake():
    """3. Still lake at dusk. The sun has just gone, left of the peaks; the dove drinks at the bank, feet at 316,232."""
    r=random.Random(9)
    s=Scene(3,{'gA':('#FFE9CF','#D58A78'),'gB':('#FFE9CF00','#D58A7800'),'cl':('#FFF4EC','#7F7698'),
      'fa':('#C3BFD6','#474A70'),'fr':('#FBE0CE','#A47C88'),'ma':('#8F93B8','#343B60'),'ml':('#E9BFAE','#8B6A84'),'mm':('#B79FB3','#5B5078'),'sn':('#FFF6EE','#D9BFC4'),'sd':('#C9CBE2','#6C6E98'),
      'hi':('#7D8AA3','#2B3354'),'hr':('#D5B4AE','#6E5A7A'),'tt':('#5F7385','#212A45'),'tl':('#A79A9F','#54506F'),
      'gC':('#F5CDB9','#7A5A74'),'gD':('#93A6C6','#27325A'),'_gl':('#FFF3E6','#E0B4A4'),'_g2':('#6F86AB','#1C2546'),
      'ba':('#7C8570','#2B3346'),'bl':('#D9C49C','#7A6A74'),'bd':('#5E6A5C','#1F2638'),'st':('#A6A6B0','#454C66'),'sl':('#E9D8CC','#8A7A8C'),'_rd':('#667560','#232B3E'),'_rl':('#C9B78E','#7A6A74'),'ct':('#94694C','#3D3140')},
      '.hs03 .mv{animation:hsg 8s ease-in-out 4 alternate both}@keyframes hsg{from{opacity:.95}to{opacity:.4;transform:translateX(-9px)}}')
    s.d.append('<radialGradient id="h3s"><stop class="gA"/><stop offset="1" class="gB"/></radialGradient>')
    s.raw('<ellipse cx="58" cy="198" rx="150" ry="74" fill="url(#h3s)" opacity=".9"/>')
    s.raw('<path class="cl" opacity=".55" d="M10 152c22-5 50-5 72-1 18-3 40-1 50 3-34 3-94 3-122-2zM-230 146c30-6 70-5 96-1 22-3 46-1 58 3-50 4-120 3-154-2z"/>')
    far=[(-660,186),(-600,172),(-540,182),(-470,168),(-410,180),(-330,170),(-260,183),(-190,173),(-130,182),(-70,176),(-20,186),(40,190),(80,184),(262,180),(300,170),(330,177),(362,166),(400,176)]
    fd='M'+'L'.join('%s %s'%p for p in far)+'V206H-660Z'
    s.lit('fr','fa',fd,1,1.4)
    # the peaks: each is a shape, a lit left face and snow
    def peak(x,y,l,q,j):
        """top at x,y; feet at l and q on the water line; j bends the ridge"""
        b=203;a='M%s %sL%s %sL%s %sL%s %sL%s %sL%s %sZ'%tuple(map(f,(l,b,l+(x-l)*.55,b-(b-y)*.5,l+(x-l)*.72,b-(b-y)*.62,x,y,x+(q-x)*.42,b-(b-y)*.55,q,b)))
        h=b-y;s.p('ma',a)
        s.p('ml','M%s %sL%s %sL%s %sL%s %sL%s %sL%s %sL%s %sL%s %sZ'%tuple(map(f,(l,b,l+(x-l)*.55,b-h*.5,l+(x-l)*.72,b-h*.62,x,y,x+j,y+h*.3,x-j*.7,y+h*.5,x+j*1.1,y+h*.74,x-j*.4,b))))
        s.p('mm','M%s %sL%s %sL%s %sL%s %sZ'%tuple(map(f,(l+(x-l)*.55,b-h*.5,l+(x-l)*.74,b-h*.3,l+(x-l)*.6,b,l,b))))
        s.p('sn','M%s %sL%s %sL%s %sL%s %sL%s %sL%s %sZ'%tuple(map(f,(x,y,x-(x-l)*.21,y+h*.29,x-(x-l)*.13,y+h*.27,x-(x-l)*.08,y+h*.4,x-j*.2,y+h*.26,x+j,y+h*.3))))
        s.p('sd','M%s %sL%s %sL%s %sL%s %sL%s %sZ'%tuple(map(f,(x,y,x+j,y+h*.3,x+(q-x)*.12,y+h*.24,x+(q-x)*.17,y+h*.33,x+(q-x)*.2,y+h*.21))))
    s.b,keep=[],s.b
    for a in [(-560,160,-650,-470,6),(-452,166,-520,-370,-5),(-300,158,-400,-190,6),(-180,168,-240,-110,5),(250,166,196,318,5),(108,164,40,170,-5),(182,146,96,268,7)]: peak(*a)
    m=''.join(s.b);s.b=keep
    s.raw(m)
    # wooded point in front of the peaks
    pt=[(-660,199),(-560,195),(-450,199),(-330,196),(-200,201),(-90,203),(20,204),(130,203.5),(210,200),(290,195),(400,190)]
    s.lit('hr','hi',curve(pt)+'V206H-660Z',0,1.2)
    t=''
    for x in list(range(-656,-190,17))+[214,223,231,240,247,257,265,274,282,292,300,309,318,328,336,347,356,366,377,387]:
        x+=r.uniform(-3,3);y=next(a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]) for a,b in zip(pt,pt[1:]) if a[0]<=x<=b[0])+2;h=r.uniform(9,16)+(4 if x>300 else 0);w=h*.23
        t+='M%s %sl%s %s %s %sz'%tuple(map(f,(x-w,y,w,-h,w,h)))
    s.p('tl',t,'transform="translate(-.9 0)"');s.p('tt',t)
    # the water: sky colors upside down, long quiet reflections
    s.grad('w','gC','gD');s.raw('<path fill="url(#h3w)" d="M-660 204.500H400V270H-660z"/>')
    s.p('ma','M96 205H268L236 219 206 226 182 238 160 226 128 216ZM40 205H96L120 214 108 226 88 216ZM196 205H400V212L330 216 262 222ZM-650 205H-110L-180 222-240 214-300 230-380 214-450 224-520 214-560 230Z','opacity=".34"')
    s.p('ml','M96 205H176L186 219 178 226 182 238 160 226 128 216Z','opacity=".45"')
    s.p('hi','M-660 205H400V207H-660z','opacity=".5"')
    s.p('_g2','M130 226h64M206 219h40M-520 222h90M-330 226h80M104 238h52M232 236h30M-120 230h70M-420 244h110','stroke-width="1.3" opacity=".4"')
    s.raw('<g class="mv">');s.p('_gl','M28 210h64M44 214h30M14 218h66M40 222.500h54M6 228h48M30 234h58M-30 214h26M-70 224h44M54 241h34M2 247h52M120 211h22M-200 214h34M-300 236h60','stroke-width="1.7"');s.raw('</g>')
    # rings where the beak touches
    s.raw('<g fill="none" class="_gl" stroke-width="1.2"><ellipse cx="283" cy="224.500" rx="8" ry="2"/><ellipse cx="282" cy="225" rx="17" ry="4" opacity=".65"/><ellipse cx="280" cy="225.500" rx="27" ry="6.300" opacity=".35"/></g>')
    # the near bank
    s.lit('bl','ba','M400 219C372 219 352 223 334 226C312 229 296 231 290 235C284 240 262 243 236 248C200 254 172 256 150 270H400Z',0,1.7)
    s.p('bd','M400 236C366 236 346 243 318 246C290 249 250 254 226 270H400Z','opacity=".55"')
    s.lit('sl','st','M236 252q2-9 13-9t15 8q0 5-14 5t-14-4zM262 256q1-6 9-6t10 6q0 3-10 3t-9-3zM206 260q1-5 8-5t9 5z',.5,1.3)
    s.p('_rd','M352 268Q352 232 345 208M358 268Q360 236 364 204M364 268Q368 240 377 214M370 268Q378 246 389 232M346 268Q342 246 334 236M376 268Q388 250 398 246','stroke-width="2"')
    s.p('_rl','M351 262Q351 232 344.300 208M357 262Q359 236 363 204','stroke-width=".8"')
    s.p('ct','M343 214q-3-9 1-16 5 6 3 15zM362 210q-1-10 4-16 4 7 0 16zM375.500 219q1-9 6-13 2 7-2.500 14z')
    s.save()

def gym():
    """4. Quiet gym in early light. The light comes in through the windows on the left; the dove stands on the platform at 300,238."""
    s=Scene(4,{'gA':('#FFF0D0','#D79A7C'),'gB':('#FFF0D000','#D79A7C00'),'wl':('#CFC9BF','#262B3A'),'wt':('#F6EFE2','#5A5464'),'wd':('#BDB6AB','#1D2230'),
      'gC':('#DCE8EE','#8C7490'),'gD':('#FFE3B4','#F0AE88'),'v1':('#C3CFC4','#94708A'),'v2':('#A3B6A8','#634E6C'),'vf':('#5F6872','#141926'),'vh':('#FBF3E4','#C79A8A'),'vr':('#B3ABA0','#1A1F2C'),
      'vm':('#69747F','#1A2030'),'vn':('#B9BFC3','#7B7280'),'vd':('#48525E','#10141F'),'me':('#6E7883','#222838'),'mh':('#CDD0D0','#8A7C86'),'md':('#48525E','#121724'),'ac':('#C98058','#8A5148'),'ah':('#F2BE98','#CF8F74'),
      'gE':('#D6B894','#45414F'),'gF':('#B8946F','#262838'),'_fl':('#A07F5E','#1B1E2B'),'lp':('#FFEDC9','#E0A283'),
      'wo':('#E6CBA5','#746162'),'wh':('#FAEBD0','#BD9682'),'wk':('#C4A27A','#4F4550'),'_wg':('#CBAB82','#584B54'),'ru':('#6A737D','#1D2231'),'rh':('#B4B8BA','#6E6674'),'re':('#48515C','#11151F'),
      'lf':('#7E977C','#2B3840'),'lh':('#C2CB9B','#8A7C74'),'ld':('#5C7763','#1C272F')},
      '.hs04 .mv{opacity:.6;animation:hsl 8s ease-in-out 4 alternate both}@keyframes hsl{from{opacity:.38}to{opacity:.66}}')
    v=lambda c,d,x='':'<path style="fill:var(--%s)" d="%s"%s/>'%(c,d,' '+x if x else '')
    s.d.append('<radialGradient id="h4s"><stop class="gA"/><stop offset="1" class="gB"/></radialGradient>')
    s.raw('<ellipse cx="96" cy="176" rx="190" ry="58" fill="url(#h4s)" opacity=".75"/>')
    s.p('wl','M-660 197H400V215H-660z');s.p('wt','M-660 195.600H400V197.200H-660z')
    # tall steel windows, three panes by five, trees in the morning haze outside
    s.grad('w','gC','gD')
    s.d.append('<g id="h4g">'+v('vr','M-1 144H44V207H-1z')+v('vf','M-2 142.500H42V206H-2z')+'<path fill="url(#h4w)" d="M0 144.500H40V204H0z"/>'
      +v('v1','M0 187q4-7 8-4 3-6 8-2 5-7 10-1 5-3 7 2 4-3 7 2v20H0z')+v('v2','M0 194q6-5 10-1 5-5 9 0 6-3 9 1 6-4 12-1v11H0z')
      +v('vf','M12.700 144.500h1.300V204h-1.300zM26 144.500h1.300V204h-1.300zM0 156h40v1.300H0zM0 168h40v1.300H0zM0 180h40v1.300H0zM0 192h40v1.300H0z')+v('vh','M-2 142.500h1.200V206h-1.200zM-4 206h48v2.600h-48z')+v('vr','M-4 208.600h48v1.400h-48z')+'</g>')
    X=list(range(-658,111,48))
    s.raw(''.join('<use href="#h4g" transform="translate(%d 0) scale(.8 1)"/>'%x for x in X))
    # floor, boards running to a point behind the wall
    s.grad('f','gE','gF');s.raw('<path fill="url(#h4f)" d="M-660 215H400V270H-660z"/>');s.p('wd','M-660 213.600H400V215.400H-660z')
    s.p('_fl',''.join('M%s 216L%s 266'%(f(195+i*19),f(195+i*36)) for i in range(-46,12)),'stroke-width=".9" opacity=".4"')
    # window light lying on the floor, leaning away from the glass
    s.raw('<g class="mv">');s.p('lp',''.join('M%d 217h11l22 15h-13zM%d 217h11l24 15h-13zM%d 217h11l26 15h-13zM%d 234h14l24 16h-17zM%d 234h14l26 16h-17zM%d 234h14l28 16h-17z'%(x+10,x+23,x+36,x+35,x+51,x+67) for x in X));s.raw('</g>')
    # dumbbells on their rack, seen from the end
    d=v('vm','M3 178h3.500l5 40H8zM55 178h3.500l5 40H60z')+v('vn','M3 178h1.200l5 40H8zM55 178h1.200l5 40H60z')
    for y,q in ((186,3.600),(199,4.200),(212,4.800)):
        d+=v('vm','M%d %dh56v3H%dz'%(3+(y-186)//8,y,3+(y-186)//8))+v('vn','M%d %dh56v1H%dz'%(3+(y-186)//8,y,3+(y-186)//8))
        for c,o in (('vn',0),('vd',.8)): d+=v(c,''.join('M%s %sa%s %s 0 1 0 %s 0a%s %s 0 1 0 %s 0z'%tuple(map(f,(x-q+o,y-q+o*.6,q-o/2,q-o/2,2*q-o,q-o/2,q-o/2,o-2*q))) for x in [10+(y-186)/8+k*10.6 for k in range(5)]))
    s.d.append('<g id="h4r">'+d+'</g>');s.raw(''.join('<use href="#h4r" x="%d"/>'%x for x in (180,)))
    # climbing bars on the far right
    s.p('wd','M341 150h47v66h-47z','opacity=".45"');s.p('wo',''.join('M338 %sh50v2.400h-50z'%y for y in range(155,214,8)));s.p('wh',''.join('M338 %sh50v.9h-50z'%y for y in range(155,214,8)))
    s.p('wk','M337 148h5v68h-5zM385 148h5v68h-5z');s.p('wh','M337 148h1.300v68H337zM385 148h1.300v68H385z')
    # the platform: rubber at the ends, wood where the dove stands
    s.p('re','M206 249H410V256H206z');s.p('ru','M206 249L236 228H380L410 249z');s.p('wo','M238 249L260 228H350L372 249z')
    s.p('_wg','M260 249L276 228.500M282 249L291 228.500M305 249V228.500M328 249L320 228.500M350 249L335 228.500','stroke-width=".8" opacity=".8"');s.p('rh','M206 249L236 228H380L381 229H237.500L209 249H410V250.200H206z')
    s.raw('<g transform="translate(2 -4)">')
    # nearest: a kettlebell and two plates, a plant in the corner
    s.raw('<path class="md" opacity=".18" d="M18 259q30-6 104-1-4 5-52 5t-52-4z"/>')
    s.p('ac','M58 236a11.500 11.500 0 0 1 0 23h-5v-23z');s.p('ah','M53 236a11.500 11.500 0 1 0 0 23 11.500 11.500 0 0 0 0-23z');s.p('ac','M54 237a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21z');s.p('ah','M53.500 243.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8z');s.p('md','M54 244.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6z')
    s.p('md','M20 260q-5-6-4-12t6-9q-3-10 8-10t8 10q5 3 6 9t-4 12zM26 238.500h8q1-5.500-4-5.500t-4 5.500z','fill-rule="evenodd"')
    s.p('mh','M20 260q-5-6-4-12t6-9q-3-10 8-10 3 0 5 1-10 0-9.500 9.500-6 3-7 9t3.500 11.500z');s.p('me','M38 242q4 7-2 16h3q4-5 3-10t-4-6z')
    s.raw('</g>');s.p('ld','M392 262q-14-19-36-18 9 16 36 22zM394 262q-6-30 4-46v46z');s.p('lf','M388 266q-22-26-15-49 16 17 18 49zM392 267q-25-13-29-29 20 4 33 28z');s.p('lh','M388 266q-22-26-15-49-1 22 17 49zM392 267q-25-13-29-29 8 14 31 28z')
    s.save()

if __name__=='__main__': wheat();lake();gym()
