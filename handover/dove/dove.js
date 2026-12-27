/* 1.1.73: the dove. One drawing kit, a pose for each page. Shapes only: decorative, never read out */
var DOVE=(function(){
  var K='#15161A',A='#FFC531',O='#FF6A2B',W='#fff',G='#E4E9F0',C='#FF8F7A',PK='#FFA08C';
  function n(d,f,w,s){return {d:d,f:f,w:w==null?7:w,s:s||K}}
  function ln(d,c,w){return [{d:d,f:'none',w:w+11,s:K,l:1},{d:d,f:'none',w:w,s:c,x:1}]}
  function el(x,y,a,b,f,w){return n('M'+(x-a)+' '+y+'a'+a+' '+b+' 0 1 0 '+2*a+' 0a'+a+' '+b+' 0 1 0 '+-2*a+' 0z',f,w||0)}
  function g(c,k,t){return {c:c,k:[].concat.apply([],k),t:t}}
  function out(a){return a.map(function(p){return n(p.d,K,14)})}
  function fil(a){return a.map(function(p){return n(p.d,p.f,0)})}
  function draw(t,h){return t.map(function(p){
    if(p.k){var i=draw(p.k,h);return i?'<g'+(p.c?' class="'+p.c+'"':'')+(p.t?' transform="'+p.t+'"':'')+'>'+i+'</g>':''}
    if(h){if(!p.w||p.x)return '';return '<path d="'+p.d+'" fill="'+(p.f==='none'?'none':W)+'" stroke="#fff" stroke-width="'+(p.w+15)+'"/>'}
    return '<path d="'+p.d+'" fill="'+p.f+'"'+(p.w?' stroke="'+p.s+'" stroke-width="'+p.w+'"':'')+'/>'}).join('')}
  function svg(t,w){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(w||240)+' 240" stroke-linejoin="round" stroke-linecap="round"><g transform="translate(20 28)"><g>'+draw(t,1)+'</g><g>'+draw(t)+'</g></g></svg>'}
  function cross(x,y,s,c){return {d:'M'+x+' '+(y-s)+'v'+2*s+'M'+(x-s*.7)+' '+(y-s*.32)+'h'+1.4*s,f:'none',w:s*.44,s:c,x:1}}
  /* ---- facing you ---- */
  var BODY=n('M100 58C126 58 134 84 146 102C164 130 154 180 100 180C46 180 36 130 54 102C66 84 74 58 100 58Z',W),HEAD=n('M100 24C125 24 141 42 141 65C141 88 124 104 100 104C76 104 59 88 59 65C59 42 75 24 100 24Z',W);
  function legs(){return g('dv-l',[ln('M83 172V192M117 172V192',C,6),ln('M72 200L83 192L94 200M106 200L117 192L128 200',C,6)])}
  function tail(){return n('M62 146Q36 160 12 152Q8 164 20 170Q14 180 28 184Q32 194 46 188Q66 180 80 160Z',G)}
  function eyes(m){var o=[];[-1,1].forEach(function(s){var x=100+s*20;
      if(m==='shut')o.push({d:'M'+(x-8)+' 66q8 8 16 0',f:'none',w:6,s:K,x:1});
      else if(m==='joy')o.push({d:'M'+(x-8)+' 68q8 -12 16 0',f:'none',w:6,s:K,x:1});
      else{var y=m==='down'?70:64;o.push(el(x,y,7.6,9.6,K),el(x+2.6,y-3.6,2.9,3.2,W),el(x-2,y+4,1.6,1.7,W))}});return g('dv-e',[o])}
  function face(m){return [eyes(m),el(72,80,7.5,5,PK),el(128,80,7.5,5,PK)].concat(m==='joy'?[n('M90 76Q100 70 110 76Q109 96 100 98Q91 96 90 76Z','#C8402F',6),n('M88 76Q100 66 112 76Q106 83 100 83Q94 83 88 76Z',A,6)]:[n('M89 77Q100 68 111 77Q108 88 100 92Q92 88 89 77Z',A,6)])}
  function scarf(c){return [n('M56 100Q100 124 144 100L153 114Q130 134 100 134Q70 134 47 114Z',c||O,6),el(100,134,13,13,A,6),cross(100,134,7,K)]}
  function torso(m,up,extra){var sh=n('M58 118C50 146 64 172 100 174C136 172 150 146 142 118C156 146 148 180 100 180C52 180 44 146 58 118Z',G,0);
    return [n(BODY.d,K,14),g('dv-h',[out([HEAD])]),n(BODY.d,W,0),sh].concat(up||[],[g('dv-h',[fil([HEAD]),face(m),extra||[]])])}
  function fold(r){var p=n('M54 110C34 122 24 142 28 158Q32 168 42 162Q46 172 56 164Q74 148 72 122Z',W);return g(r?'dv-r':'dv-w',[p],r?'translate(200 0) scale(-1 1)':'')}
  /* a wing held up: shoulder at 54,114, three feather tips */
  function raise(r){var p=n('M66 128C42 124 14 100 6 62Q4 48 16 50Q12 32 27 36Q30 22 42 32C46 58 58 76 74 92Z',W);return g(r?'dv-r':'dv-w',[p],r?'translate(200 0) scale(-1 1)':'')}
  function sprig(){var o=ln('M106 88Q130 104 158 88','#2F7D48',4);[[124,86,-50],[142,85,-35],[160,80,-20],[130,106,40],[149,104,20]].forEach(function(q){o.push(g('',[el(0,0,11,6.500,'#4FAE6A',5)],'translate('+q[0]+' '+q[1]+') rotate('+q[2]+')'))});return o}
  function bar(){var o=ln('M-4 6H204','#DCE3E9',5);[[-12,26,O],[6,38,A],[178,38,A],[196,26,O]].forEach(function(q){o.push(n('M'+(q[0]+5)+' '+(6-q[1])+'h6q5 0 5 5v'+(2*q[1]-10)+'q0 5 -5 5h-6q-5 0 -5 -5v-'+(2*q[1]-10)+'q0 -5 5 -5z',q[2],6))});return o}
  function arm(r){return g('',[n('M70 132C40 128 22 100 26 64C27 44 30 26 32 8H56C54 40 56 74 80 98Z',W)],r?'translate(200 0) scale(-1 1)':'')}
  function grip(r){return g('',[n('M27 -2Q27 -10 35 -10Q42 -10 43 -4Q46 -10 53 -9Q61 -8 60 1V10Q60 18 52 18H35Q27 18 27 10Z',W,6),{d:'M43 -3V9',f:'none',w:5,s:K,x:1}],r?'translate(200 0) scale(-1 1)':'')}
  /* ---- from the side, looking left ---- */
  function side(o){o=o||{};var sc=o.scarf||O,
      bd='M96 84C132 82 156 104 170 116C186 112 200 104 212 92Q222 100 214 112Q224 118 214 128Q218 140 204 142C186 172 150 184 116 182C76 180 58 152 62 126C64 104 74 86 96 84Z',
      hd='M80 34C104 34 118 52 116 74C116 100 100 122 80 122C58 120 46 98 46 74C46 50 58 34 80 34Z',
      hf=[n('M50 72Q34 70 20 82Q34 92 52 88Z',A,6),{d:'M24 82H46',f:'none',w:4,s:K,x:1}],
      hs=[g('dv-e',[o.shut?[{d:'M60 68q8 8 16 0',f:'none',w:6,s:K,x:1}]:[el(68,66,7.8,9.8,K),el(65.500,62,3,3.3,W),el(70,70.500,1.6,1.7,W)]]),el(84,84,8,5.5,PK),n('M50 104Q78 126 116 96L122 110Q104 136 70 132Q54 128 46 116Z',sc,6)];
    return [g('dv-l',[ln('M104 176V194M134 174V194',C,6),ln('M90 200L104 194L114 202M120 200L134 194L144 202',C,6)]),n(bd,K,14),g('dv-h',[[n(hd,K,14)],hf]),n(bd,W,0),n('M66 140C74 168 104 176 138 170C170 162 190 144 206 140C190 172 150 184 116 182C84 180 66 164 66 140Z',G,0),g('dv-h',[[n(hd,W,0)],hf,hs]),
      g('dv-w',[n('M112 112C140 104 166 116 190 134Q192 144 180 146Q180 156 166 156Q160 166 146 162C120 160 104 140 112 112Z',W)])]}
  function bowl(k){var o=[];if(k==='w')o=[n('M-12 152H76C76 184 60 200 32 200C4 200 -12 184 -12 152Z','#3F9BE8'),n('M-6 170Q32 182 70 170L66 180Q32 192 -2 180Z',W,0),el(32,152,44,11,'#BFE4FF',7),g('dv-p',[[{d:'M14 152q8 4 16 0M38 154q8 4 14 -1',f:'none',w:4,s:W,x:1}]])];
    else{o=[g('dv-p',[[el(32,144,30,15,'#E9A24A',7)].concat([[14,140],[26,135],[39,134],[50,141],[32,143],[21,147],[44,148]].map(function(q,i){return el(q[0],q[1],5,3.6,i%3===1?'#C97B2B':'#FFD98A')}))]),n('M-12 152H76C76 184 60 200 32 200C4 200 -12 184 -12 152Z',O),n('M-6 170Q32 182 70 170L66 180Q32 192 -2 180Z',A,0)]}return g('dv-b',[o])}
  function book(){return g('dv-b',[n('M34 126Q68 116 100 130Q132 116 166 126V180Q132 170 100 184Q68 170 34 180Z','#7A3E1D'),n('M42 124Q72 114 100 128V174Q72 162 42 172Z','#FFF6E2',0),n('M158 124Q128 114 100 128V174Q128 162 158 172Z','#FFF6E2',0),{d:'M52 136q20 -5 38 3M52 148q20 -5 38 3M52 160q20 -5 38 3M148 136q-20 -5 -38 3M148 148q-20 -5 -38 3M148 160q-20 -5 -38 3',f:'none',w:4,s:'#D8C7A2',x:1},{d:'M100 128V182',f:'none',w:5,s:K,x:1},g('dv-pg',[n('M158 124Q128 114 100 128V174Q128 162 158 172Z','#FFFDF6',4)])])}
  function tip(r){return g(r?'dv-r':'dv-w',[n('M44 112C22 122 14 146 24 164Q34 172 42 164Q52 168 54 158Q56 150 48 146Q58 128 60 118Z',W)],r?'translate(200 0) scale(-1 1)':'')}
  function hat(){return [n('M72 34V18Q54 16 56 0Q60 -14 76 -10Q84 -26 100 -24Q116 -26 124 -10Q140 -14 144 0Q146 16 128 18V34Q100 42 72 34Z',W),{d:'M74 22Q100 30 126 22',f:'none',w:5,s:'#C9D2DC',x:1}]}
  var P={
    hi:function(){return [legs(),tail(),fold(),torso('',scarf(),sprig()),raise(1)]},
    cook:function(){return [legs(),tail(),fold(),torso('',scarf(),hat()),g('dv-r',[ln('M190 96L176 20','#C97B2B',6),el(173,8,11,16,'#C97B2B',6)]),raise(1)]},
    lift:function(){return [legs(),g('dv-u',[[tail()],[g('dv-a',[[arm(),arm(1)]])],torso('',scarf()),[g('dv-p',[bar(),[grip(),grip(1)]])]])]},
    joy:function(){return [g('dv-c',[[[8,8,O],[40,-12,A],[158,-14,'#3F9BE8'],[194,10,A],[208,70,O],[-6,76,'#3F9BE8']].map(function(q,i){return i%2?el(q[0],q[1],5,5,q[2]):n('M'+q[0]+' '+q[1]+'l9 -4l3 8l-9 4z',q[2],0)})]),g('dv-u',[[legs(),tail(),raise(),raise(1)],torso('joy',scarf())])]},
    read:function(){return [legs(),tail(),torso('down',scarf()),book(),tip(),tip(1)]},
    rest:function(){return [n('M14 190H186Q196 190 196 199T186 208H14Q4 208 4 199T14 190Z','#3F9BE8'),g('dv-u',[[tail(),fold(),fold(1)],torso('shut',scarf())]),g('dv-z',[[{d:'M150 34h16l-16 18h16',f:'none',w:6,s:K,l:1},{d:'M176 4h20l-20 22h20',f:'none',w:7,s:K,l:1}]])]},
    drink:function(){return [side(),bowl('w')]},
    eat:function(){return [side(),bowl('f')]},
    duo:function(){return [g('dv-1',[side()],'translate(148 0)'),g('dv-2',[side({scarf:'#3F9BE8'})],'translate(180 0) scale(-1 1)')]}
  };
  function flat(a){return a.reduce(function(o,x){return o.concat(Array.isArray(x)?flat(x):x&&x.k?[{c:x.c,t:x.t,k:flat(x.k)}]:x?[x]:[])},[])}
  return function(k){return svg(flat(P[k]()),k==='duo'?400:240)};
})();
