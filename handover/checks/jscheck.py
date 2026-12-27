import re,subprocess,sys,concurrent.futures as f
t=open(sys.argv[1],encoding='utf8').read(); S=[(m.start(),m.group(2)) for m in re.finditer(r'<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>',t,re.S) if 'json' not in m.group(1)]
def c(x):
    p=subprocess.run(['node','--check','-'],input=x[1],capture_output=True,text=True); return p.returncode,x[0],p.stderr[:600]
with f.ThreadPoolExecutor(8) as e: R=list(e.map(c,S))
bad=[r for r in R if r[0]]; print(len(R),'scripts',len(bad),'bad'); [print(b) for b in bad]
