import re,sys
import os;H=os.path.dirname(os.path.abspath(__file__));f=os.path.join(H,'../../index.html')
s=open(f,encoding='utf8').read()
css=open(os.path.join(H,'mix.css'),encoding='utf8').read()
N8=':not(#_)'*8
css=css.replace('@8',N8).replace('@P{','html[data-vtheme=paper]:root:root{').replace('\n@N{--sky:color-mix(in srgb,var(--sky) 100%,transparent)}','')
css=re.sub(r'(?<![\w#.-])H (?=[\w#.:*])','html'+N8+' ',css)
blk='<style id="ui-mix">'+css+'</style>\n<!-- end ui-mix -->\n'
D=''.join(open(os.path.join(H,'../dove',n),encoding='utf8').read() for n in('dove.js','run.js'))
blk+='<script id="dove-js">\n'+D+'</script>\n<!-- end dove -->\n'
s=re.sub(r'<script id="dove-js">.*?<!-- end dove -->\n','',s,flags=re.S)
s=re.sub(r'<style id="ui-mix">.*?<!-- end ui-mix -->\n','',s,flags=re.S)
a='<!-- end ui-sys -->\n'; assert s.count(a)==1
s=s.replace(a,a+blk)
open(f,'w',encoding='utf8').write(s); print(len(css), css.count('{')==css.count('}'))
