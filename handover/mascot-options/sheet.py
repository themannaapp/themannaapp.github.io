from draw import *
import glob,sys
FB=None
def font(z,w=600):
    f=ImageFont.truetype('j400.ttf' if w<500 else 'j600.ttf',z)
    try:f.set_variation_by_axes([w])
    except Exception:pass
    return f
CW=520;PAD=40;Hh=150;WW=PAD+4*(CW+20)+PAD-20;HH=1230
im=Image.new('RGB',(WW,HH),'#FAF4E6');d=ImageDraw.Draw(im)
logo=Image.open(io.BytesIO(cairosvg.svg2png(bytestring=('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#FFC531"/><path transform="translate(24 25.500) scale(.8) translate(-24 -25.500)" fill="#15161A" fill-rule="evenodd" d="%sM22.25 14.6a1.75 1.75 0 0 1 3.5 0v3.9h3.900a1.75 1.75 0 0 1 0 3.5h-3.900v9.400a1.75 1.75 0 0 1-3.500 0V22h-3.900a1.75 1.75 0 0 1 0-3.500h3.900z"/></svg>'%LOAF).encode(),output_width=92))).convert('RGBA')
im.paste(logo,(PAD,36),logo)
d.text((PAD+116,34),'Which one is Manna?',font=font(52,700),fill='#15161A');d.text((PAD+118,98),'Each one waving, lifting, and at the small size the app uses.',font=font(27,400),fill='#5D564A')
N=[('1','Loaf, redrawn','Same toast, chunkier and brighter',A,'#BFE0FA'),('2','Logo loaf','Your logo, come to life',B,'#FFC531'),('3','Dove','New: brings the good news',C,'#FFB9CF'),('4','Lamb','New: wool shaped like the loaf',D,'#CDE8B5')]
for i,(n,t,s,fn,bg) in enumerate(N):
    x=PAD+i*(CW+20);y=Hh+20
    d.rounded_rectangle((x,y,x+CW,HH-PAD),36,fill='#FFFEFA')
    d.rounded_rectangle((x+16,y+16,x+CW-16,y+546),26,fill=bg)
    a=ras(fn('hi'),440);im.paste(a,(x+40,y+22),a)
    d.ellipse((x+34,y+34,x+92,y+92),fill='#15161A');d.text((x+63,y+62),n,font=font(34,700),fill='#fff',anchor='mm')
    d.text((x+28,y+566),t,font=font(40,700),fill='#15161A');d.text((x+28,y+616),s,font=font(25,400),fill='#5D564A')
    d.rounded_rectangle((x+16,y+668,x+300,y+1004),26,fill='#FF8A52');b=ras(fn('lift'),262);im.paste(b,(x+27,y+684),b)
    for j,(c,z) in enumerate((('#F6EFDF',104),('#15161A',76),('#FFC531',50))):
        yy=y+668+[0,142,250][j];hh=[130,96,86][j]
        d.rounded_rectangle((x+316,yy,x+CW-16,yy+hh),22,fill=c);q=ras(fn('hi'),z);im.paste(q,(x+316+(188-z)//2,yy+(hh-q.size[1])//2),q)
    
im.save('sheet.png')
