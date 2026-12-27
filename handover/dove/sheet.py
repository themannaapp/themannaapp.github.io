import subprocess,json,io,cairosvg
from PIL import Image,ImageDraw
js=open('dove.js').read()+"\nvar o={};['hi','lift','drink','eat','read','rest','joy','cook','duo'].forEach(function(k){o[k]=DOVE(k)});console.log(JSON.stringify(o))"
o=json.loads(subprocess.run(['node','-e',js],capture_output=True,text=True,check=True).stdout)
S=Image.new('RGB',(1640,680),'#8CC4F5')
for i,(k,v) in enumerate(o.items()):
    print(k,len(v)); w=533 if k=='duo' else 320
    if k=='read': v=v
    im=Image.open(io.BytesIO(cairosvg.svg2png(bytestring=v.encode(),output_width=w))).convert('RGBA')
    x,y=(i%5)*325,(i//5)*335
    if i==4: ImageDraw.Draw(S).rectangle((x,0,1640,335),fill='#101012')
    S.paste(im,(x,y),im)
S.save('sheet.png')
