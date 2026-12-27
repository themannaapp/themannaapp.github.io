import cairosvg,io
from PIL import Image,ImageFilter,ImageDraw,ImageFont,ImageChops
K='#15161A';AM='#FFC531';OR='#FF6A2B';W='#fff'
LOAF='M13 40.5V27.6C8.4 25.9 5.6 22.3 5.6 18.1 5.6 11.7 11.7 7 19.1 7h9.8c7.4 0 13.5 4.7 13.5 11.1 0 4.2-2.8 7.8-7.4 9.5v12.9a3.5 3.5 0 0 1-3.5 3.5H16.5a3.5 3.5 0 0 1-3.5-3.5z'
def P(d,**a): return '<path d="%s" %s/>'%(d,' '.join('%s="%s"'%(k.replace('_','-'),v) for k,v in a.items()))
def E(cx,cy,rx,ry,f,ex=''): return '<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="%s" %s/>'%(cx,cy,rx,ry,f,ex)
def tube(d,col,w=11,o=6): return P(d,fill='none',stroke=K,stroke_width=w+2*o,stroke_linecap='round',stroke_linejoin='round')+P(d,fill='none',stroke=col,stroke_width=w,stroke_linecap='round',stroke_linejoin='round')
def mitt(x,y,c,r=12): return E(x,y,r,r,c,'stroke="%s" stroke-width="6"'%K)
def cross(x,y,s,c): return P('M%s %sv%sM%s %sh%s'%(x,y-s*.62,s*1.34,x-s*.46,y-s*.2,s*.92),fill='none',stroke=c,stroke_width=s*.27,stroke_linecap='round')
def bell(y,x0=6,x1=194):
    o=P('M%s %sH%s'%(x0+8,y,x1-8),stroke=K,stroke_width=13,stroke_linecap='round')+P('M%s %sH%s'%(x0+8,y,x1-8),stroke='#DCE3E9',stroke_width=4)
    for x,c,h in((x0+2,OR,26),(x0+18,AM,38),(x1-34,AM,38),(x1-18,OR,26)): o+='<rect x="%s" y="%s" width="16" height="%s" rx="6" fill="%s" stroke="%s" stroke-width="6"/>'%(x,y-h,h*2,c,K)
    return o
def eyes(x,y,g,rx=7.5,ry=10,c=K):
    o=''
    for s in(-1,1): o+=E(x+s*g,y,rx,ry,c)+E(x+s*g+2.4,y-ry*.38,rx*.36,ry*.3,W)+E(x+s*g-2,y+ry*.42,rx*.2,ry*.16,W)
    return o
def grin(x,y,w,h,out=K,tongue='#FF7E6B'):
    d='M%s %sQ%s %s %s %sQ%s %s %s %sZ'%(x-w,y,x,y+h*.35,x+w,y,x+w*.72,y+h*1.25,x,y+h*1.25) if 0 else 'M%s %sH%sC%s %s %s %s %s %sC%s %s %s %s %s %sZ'%(x-w,y,x+w,x+w,y+h*.8,x+w*.5,y+h*1.15,x,y+h*1.15,x-w*.5,y+h*1.15,x-w,y+h*.8,x-w,y)
    return '<clipPath id="g"><path d="%s"/></clipPath>'%d+P(d,fill=out,stroke=out,stroke_width=4,stroke_linejoin='round')+'<g clip-path="url(#g)">'+E(x,y+h*1.2,w*.72,h*.55,tongue)+'</g>'
def cheeks(x,y,g,c='#FF9C84'): return E(x-g,y,8,5.5,c)+E(x+g,y,8,5.5,c)
# ---------- bodies
def loafbody(fill,edge,inner,shine):
    T='transform="translate(14 10) scale(3.6)"'
    s='<g %s>'%T+P(LOAF,fill=fill,stroke=K,stroke_width=1.95,stroke_linejoin='round')+'</g>'
    if inner:
        s+='<g transform="translate(14 10) scale(3.6)"><clipPath id="b"><path d="%s"/></clipPath><g clip-path="url(#b)">'%LOAF
        s+='<path d="%s" fill="%s" transform="translate(-1.1 -.7)"/>'%(LOAF,edge)
        s+='<path d="%s" fill="%s" transform="translate(24.4 26.2) scale(.835 .85) translate(-24 -25.5)"/></g>'%(LOAF,inner)
        s+=P(LOAF,fill='none',stroke=K,stroke_width=1.95,stroke_linejoin='round')+'</g>'
    return s
def A(pose):
    c='#E9A24A';limb='#E9A24A'
    leg=tube('M78 166V188M122 166V188',limb)+''.join('<path d="M%s 200a13 11 0 0 1 26 0z" fill="%s" stroke="%s" stroke-width="6" stroke-linejoin="round"/>'%(x,AM,K) for x in(62,112))
    face=E(100,0,0,0,'none')+eyes(100,84,24)+cheeks(100,100,40)+grin(100,97,11,13)
    b=loafbody('#C97B2B',c,'#FFE7B8',W)+P('M46 66Q50 52 66 48',fill='none',stroke=W,stroke_width=6,stroke_linecap='round')
    crumbs=E(82,126,2.6,2,'#E9B871')+E(118,134,2.6,2,'#E9B871')+E(104,146,2.2,1.8,'#E9B871')+E(76,60,2.4,1.9,'#E9B871')+E(128,62,2.4,1.9,'#E9B871')
    if pose=='hi': arms=tube('M62 122Q40 128 36 146',limb)+tube('M140 122Q172 118 181 84',limb); hands=mitt(36,150,limb)+mitt(182,76,limb)
    else: arms=tube('M58 112Q36 90 38 22',limb)+tube('M142 112Q164 90 162 22',limb); hands=mitt(38,12,limb)+mitt(162,12,limb)
    return leg+(bell(12) if pose!='hi' else '')+arms+b+crumbs+face+hands
def B(pose):
    leg=P('M80 164V190M120 164V190',stroke=K,stroke_width=13,stroke_linecap='round')+''.join('<path d="M%s 202a14 12 0 0 1 28 0z" fill="%s" stroke="%s" stroke-width="6" stroke-linejoin="round"/>'%(x,AM,K) for x in(62,110))
    b=loafbody(K,None,None,None)+P('M46 68Q50 52 68 47',fill='none',stroke='#4A4C55',stroke_width=6,stroke_linecap='round')
    face=''
    for s in(-1,1): face+=E(100+s*24,82,13,15,W)+E(100+s*24+s*-2,84,7,8.5,K)+E(100+s*24+1,80,2.6,3,W)
    face+=P('M89 104Q100 114 111 104',fill='none',stroke=W,stroke_width=6,stroke_linecap='round')+cheeks(100,104,34,AM)
    face+=cross(100,140,24,AM)
    if pose=='hi': arms='M62 124Q40 130 34 146','M136 126Q174 120 181 84'; h=mitt(33,152,AM,13)+mitt(182,76,AM,13)
    else: arms='M58 112Q34 90 38 20','M142 112Q166 90 162 20'; h=mitt(38,12,AM,13)+mitt(162,12,AM,13)
    return leg+(bell(12) if pose!='hi' else '')+''.join(P(a,fill='none',stroke=K,stroke_width=13,stroke_linecap='round') for a in arms)+b+face+h
def C(pose):
    body='M100 26C128 26 142 46 142 70C142 86 162 98 162 128C162 160 136 180 100 180C64 180 38 160 38 128C38 98 58 86 58 70C58 46 72 26 100 26Z'
    leg=P('M82 174V194M118 174V194',stroke=K,stroke_width=16,stroke_linecap='round')+P('M82 174V194M118 174V194',stroke='#FF8F7A',stroke_width=5,stroke_linecap='round')
    for x in(82,118): leg+=P('M%s 196L%s 204M%s 196V206M%s 196L%s 204'%(x,x-12,x,x,x+12),fill='none',stroke=K,stroke_width=15,stroke_linecap='round')+P('M%s 196L%s 204M%s 196V206M%s 196L%s 204'%(x,x-12,x,x,x+12),fill='none',stroke='#FF8F7A',stroke_width=5,stroke_linecap='round')
    tuft=P('M60 150Q30 164 8 158Q4 170 14 176Q8 186 20 190Q22 200 36 196Q60 190 76 170Z',fill='#E4E9F0',stroke=K,stroke_width=7,stroke_linejoin='round')
    b=P(body,fill='#E4E9F0',stroke=K,stroke_width=7)+'<clipPath id="d"><path d="%s"/></clipPath><g clip-path="url(#d)"><path d="%s" fill="#fff" transform="translate(-9 -7)"/></g>'%(body,body)+P(body,fill='none',stroke=K,stroke_width=7)
    face=eyes(100,66,21,7.5,9.5)+cheeks(100,81,30)
    sprig=P('M104 87Q130 104 156 86',fill='none',stroke=K,stroke_width=11,stroke_linecap='round')
    for x,y,r in((122,84,-50),(140,82,-35),(158,76,-20),(128,104,40),(147,101,20)): sprig+='<ellipse cx="0" cy="0" rx="11" ry="6.5" fill="#4FAE6A" stroke="%s" stroke-width="5" transform="translate(%s %s) rotate(%s)"/>'%(K,x,y,r)
    sprig+=P('M104 87Q130 104 156 86',fill='none',stroke='#2F7D48',stroke_width=4,stroke_linecap='round')
    face+='<g transform="translate(5 8)">'+sprig+'</g>'+P('M89 78Q100 70 111 78Q109 90 100 95Q91 90 89 78Z',fill=AM,stroke=K,stroke_width=6,stroke_linejoin='round')
    scarf=P('M52 104Q100 130 148 104L156 117Q130 136 100 136Q70 136 44 117Z',fill=OR,stroke=K,stroke_width=6,stroke_linejoin='round')+'<circle cx="100" cy="137" r="14" fill="%s" stroke="%s" stroke-width="6"/>'%(AM,K)+cross(100,136,13,K)
    wd='M150 112Q182 96 196 40Q206 58 198 80Q208 84 199 100Q202 108 190 118Q172 142 148 142Z';wl='M52 112Q32 120 18 140Q10 154 22 160Q24 170 36 166Q56 160 62 140Z'
    if pose=='hi': w=P(wl,fill=W,stroke=K,stroke_width=7,stroke_linejoin='round')+P(wd,fill=W,stroke=K,stroke_width=7,stroke_linejoin='round')
    else:
        up='M152 120Q182 96 176 22Q176 4 160 4Q148 8 150 24Q152 74 138 96Z'
        w=P(up,fill=W,stroke=K,stroke_width=7,stroke_linejoin='round')+'<g transform="translate(200 0) scale(-1 1)">'+P(up,fill=W,stroke=K,stroke_width=7,stroke_linejoin='round')+'</g>'
    top=(bell(12)+P('M152 22Q164 30 176 20M48 22Q36 30 24 20',fill='none',stroke=K,stroke_width=7,stroke_linecap='round')) if pose!='hi' else ''
    return leg+tuft+w+b+scarf+face+top
def D(pose):
    import math
    wool='#FFF4DC';sh='#EBD7B0'
    pts=[(60,60,22),(82,44,22),(108,42,23),(134,52,22),(150,74,22),(148,98,20),(50,84,22),(56,104,18),(66,126,20),(134,122,20),(136,144,19),(64,148,19),(84,160,20),(108,161,21),(126,156,18)]
    leg=''.join('<rect x="%s" y="164" width="22" height="38" rx="9" fill="%s"/>'%(x,K)+P('M%s 200h18'%(x+2),stroke=AM,stroke_width=7,stroke_linecap='round') for x in(70,108))
    b=''.join('<circle cx="%s" cy="%s" r="%s" fill="%s"/>'%(x,y,r+6.5,K) for x,y,r in pts)+''.join('<circle cx="%s" cy="%s" r="%s" fill="%s"/>'%(x,y,r,sh) for x,y,r in pts)+E(100,100,46,60,sh)+''.join('<circle cx="%s" cy="%s" r="%s" fill="%s"/>'%(x-3,y-3,r-2,wool) for x,y,r in pts)+E(98,98,46,58,wool)
    curl=P('M70 52q6-7 13-1M112 46q7-6 13 1M74 146q6 6 12 0M112 150q6 6 12 0',fill='none',stroke=sh,stroke_width=5,stroke_linecap='round')
    ear=P('M62 76Q36 68 28 84Q34 98 62 92Z',fill=K,stroke=K,stroke_width=6,stroke_linejoin='round')+P('M54 80Q40 78 37 85Q44 90 54 88Z',fill='#FF9C84')
    ears=ear+'<g transform="translate(200 0) scale(-1 1)">'+ear+'</g>'
    f='M100 58C126 58 138 74 136 94C134 116 120 130 100 130C80 130 66 116 64 94C62 74 74 58 100 58Z'
    face=P(f,fill=K)+P('M74 76Q78 68 88 65',fill='none',stroke='#4A4C55',stroke_width=5,stroke_linecap='round')
    for s in(-1,1): face+=E(100+s*17,88,10,12,W)+E(100+s*17-s*1.5,90,5.6,7,K)+E(100+s*17+1,86.500,2.2,2.6,W)
    face+=P('M95 104Q100 108 105 104',fill='none',stroke='#FF9C84',stroke_width=6,stroke_linecap='round')+P('M90 113Q100 121 110 113',fill='none',stroke=W,stroke_width=5,stroke_linecap='round')
    tag=P('M66 128Q100 152 134 128',fill='none',stroke=K,stroke_width=16,stroke_linecap='round')+P('M66 128Q100 152 134 128',fill='none',stroke=OR,stroke_width=6,stroke_linecap='round')+'<circle cx="100" cy="150" r="14" fill="%s" stroke="%s" stroke-width="6"/>'%(AM,K)+cross(100,149,13,K)
    if pose=='hi': arms='M52 122Q28 130 22 150','M146 128Q182 124 188 88'
    else: arms='M52 122Q18 90 30 14','M148 122Q182 90 170 14'
    a=''.join(P(d,fill='none',stroke=K,stroke_width=18,stroke_linecap='round') for d in arms)
    h=(mitt(20,156,AM)+mitt(190,80,AM)) if pose=='hi' else (mitt(30,12,AM)+mitt(170,12,AM))
    return leg+(bell(12,-6,206) if pose!='hi' else '')+a+h+b+curl+ears+face+tag
def ras(svg,px):
    s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -44 228 268">%s</svg>'%svg
    im=Image.open(io.BytesIO(cairosvg.svg2png(bytestring=s.encode(),output_width=px*2))).convert('RGBA')
    a=im.split()[3]; r=int(px*2*7/228)
    # white sticker edge: grow the shape in a round way
    big=a.filter(ImageFilter.GaussianBlur(r*.75)).point(lambda v:max(0,min(255,int((v-26)*40))))
    out=Image.new('RGBA',im.size,(255,255,255,0)); out.putalpha(big); out=Image.alpha_composite(out,im)
    return out.resize((px,int(px*268/228)),Image.LANCZOS)
