import sys
src,out=sys.argv[1:3]
import os;W=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'wrapper.txt'),encoding='utf8',newline='').read().split('\n')[0]
t=open(src,encoding='utf8',newline='').read()
for n in('web-3216f216be','wj-eec434b4d5','food-5541a484b6'):
    assert t.count(f"data/{n}.bin'")==1; t=t.replace(f"data/{n}.bin'",f"data/{n}.wasm'")
L=t.split('\n'); i=[k for k,l in enumerate(L) if l.startswith('var TESTV=')]; assert len(i)==1; L[i[0]]='var TESTV=false;'
assert L[-1]==''; L[-1]='</body></html>'
open(out,'w',encoding='utf8',newline='').write(W+'\n'+'\n'.join(L))
