/* 1.1.74: the dove. One body, one head, one pair of wings; a pose moves all of it. Decorative, never read out.
   DOVE(pose) gives a moving SVG, DOVE(pose,1) the same drawing held still. */
var DOVE=(function(){
  var K='#15161A',A='#FFC531',O='#FF6A2B',W='#fff',G='#E1E7EE',C='#FF8F7A',B='#3F9BE8',T='#C97B2B';
  /* a shape: outline 7 wide unless told otherwise. l: a line with an outline of its own. x: left out of the white sticker edge */
  function n(d,f,w){return {d:d,f:f,w:w==null?7:w,s:K}}
  function pen(d,c,w){return {d:d,f:'none',w:w,s:c,x:1}}
  function rod(d,c,w){return [{d:d,f:'none',w:w+11,s:K},pen(d,c,w)]}
  function el(x,y,a,b,f,w){return n('M'+(x-a)+' '+y+'a'+a+' '+b+' 0 1 0 '+2*a+' 0a'+a+' '+b+' 0 1 0 '+-2*a+' 0z',f,w||0)}
  function g(c,k,t){return {c:c,k:k,t:t}}
  function mir(k){return g('',k,'translate(240 0) scale(-1 1)')}
  function draw(t,edge){return t.map(function(p){
    if(Array.isArray(p))return draw(p,edge);
    if(p.k){var i=draw(p.k,edge);return i?'<g'+(p.c==='dv-d'?' opacity="0"':'')+(p.c?' class="'+p.c+'"':'')+(p.t?' transform="'+p.t+'"':'')+'>'+i+'</g>':''}
    if(edge)return !p.w||p.x?'':'<path d="'+p.d+'" fill="'+(p.f==='none'?'none':W)+'" stroke="#fff" stroke-width="'+(p.w+14)+'"/>';
    return '<path d="'+p.d+'" fill="'+p.f+'"'+(p.w?' stroke="'+p.s+'" stroke-width="'+p.w+'"':'')+'/>'}).join('')}

  /* ---- the rig: shoulders at 80,134 and 160,134, neck at 120,114, feet on 220 ---- */
  var BODY='M120 92C148 92 159 112 167 132C179 168 164 208 120 208C76 208 61 168 73 132C81 112 92 92 120 92Z',
      HEAD='M118 38C145 36 160 56 160 79C160 103 143 118 120 118C97 118 80 103 80 80C80 57 95 39 118 38Z';
  function feet(s){s=s||0;return g('dv-l',[rod('M'+(104-s)+' 200V213M'+(136+s)+' 200V213',C,6),rod('M'+(92-s)+' 221L'+(104-s)+' 213L'+(115-s)+' 221M'+(125+s)+' 221L'+(136+s)+' 213L'+(148+s)+' 221',C,6)])}
  function tail(t){return g('dv-t',[n('M146 178Q174 158 204 160Q213 169 202 177Q214 184 203 193Q208 204 193 206Q166 210 144 198Z',G),pen('M172 180L196 177M172 190L194 192',K,4)],t)}
  function eyes(m){return g('dv-e',[-1,1].map(function(s){var x=120+s*18,y=82;
    if(m==='shut')return pen('M'+(x-9)+' 81q9 9 18 0',K,6);
    if(m==='joy')return pen('M'+(x-9)+' 86q9 -13 18 0',K,6);
    if(m==='down')return [pen('M'+(x-9)+' 82q9 8 18 0',K,6),pen('M'+(x+s*7)+' 85l'+s*5+' 4',K,4)];
    return [el(x,y,8.5,10.5,K),el(x+3,y-4,3.2,3.6,W),el(x-2.5,y+4.500,1.8,1.9,W)].concat(m==='try'?pen('M'+(x-s*9)+' 70L'+(x+s*10)+' 63',K,6):[])}))}
  function face(m){return [eyes(m),el(91,97,7.5,5,'#FFA08C'),el(149,97,7.5,5,'#FFA08C'),
    m==='joy'?[n('M110 95Q120 88 130 95Q129 113 120 115Q111 113 110 95Z','#C8402F',6),n('M107 94Q120 82 133 94Q127 101 120 101Q113 101 107 94Z',A,6)]:n('M108 94Q120 84 132 94Q129 106 120 111Q111 106 108 94Z',A,6)]}
  function head(m,extra,t){return g('',[g('dv-h',[n('M113 42Q104 32 109 23Q117 26 119 34Q123 26 130 27Q131 36 124 42Z',W,6),n(HEAD,W),pen('M150 66Q156 90 138 107',G,6),face(m),extra||[]])],t)}
  function scarf(c,up){return [n('M80 113Q120 136 160 113L168 128Q146 149 120 149Q94 149 72 128Z',c||O,6),g('',[el(120,149,13,13,A,6),pen('M120 142V157M115 147H125',K,5)],up?'rotate('+up+' 120 149)':'')]}
  function body(c,up){return [n(BODY,W),n('M168 142C176 178 160 204 122 204C104 204 92 198 84 188C104 196 150 194 168 142Z',G,0),scarf(c,up)]}
  /* the same three-feathered wing, shut, open or bent in front */
  function shut(){return g('dv-w',[n('M85 126C62 134 50 158 54 181Q60 192 70 183Q75 194 86 185Q95 172 97 152Z',W)])}
  function open(){return g('dv-w',[n('M76 148C52 140 27 112 23 76Q23 61 36 66Q35 48 49 54Q56 42 65 55C67 80 78 98 98 114Z',W)])}
  function hold(){return g('dv-w',[n('M82 124C58 134 46 156 58 176Q66 186 77 178Q88 184 92 174Q96 164 86 160Q92 148 98 142Z',W)])}
  function shadow(w,o){return {d:el(120,222,w,6,K).d,f:'rgba(21,22,26,'+(o||.16)+')',w:0}}

  /* ---- things it holds ---- */
  function bowl(kind){var rim=el(74,178,45,11,kind==='w'?'#BFE4FF':'#FFE3A3',7),cup=n('M27 178H121C121 206 104 221 74 221C44 221 27 206 27 178Z',kind==='w'?B:O);
    return kind==='w'?[cup,n('M33 196Q74 209 115 196L110 207Q74 218 38 207Z',W,0),rim,g('dv-p',[pen('M54 178q7 4 14 0M80 181q7 3 13 -1',W,4)])]
      :[cup,n('M33 196Q74 209 115 196L110 207Q74 218 38 207Z',A,0),rim,g('dv-p',[[48,177],[60,172],[73,170],[87,172],[99,177],[66,180],[82,180]].map(function(q,i){return el(q[0],q[1],6,4.5,i%2?T:'#F2B04E')}))]}
  function plate(x,h,c){return n('M'+x+' '+(12-h)+'h9q5 0 5 5v'+(2*h-10)+'q0 5 -5 5h-9q-5 0 -5 -5v-'+(2*h-10)+'q0 -5 5 -5z',c,6)}
  function book(){return [n('M52 150Q88 138 120 153Q152 138 188 150V204Q154 193 120 208Q86 193 52 204Z','#7A3E1D'),n('M60 148Q92 138 120 152V198Q90 186 60 196Z','#FFF6E2',0),n('M180 148Q148 138 120 152V198Q150 186 180 196Z','#FFF6E2',0),
    pen('M71 160q20 -5 38 3M71 173q20 -5 38 3M169 160q-20 -5 -38 3M169 173q-20 -5 -38 3','#D8C7A2',4),g('dv-pg',[n('M178 149Q148 139 121 152V197Q150 186 178 195Z','#FFFDF6',3)]),pen('M120 153V206',K,5)]}
  function specs(){return [102,138].map(function(x){return pen('M'+(x-14)+' 83a14 14 0 1 0 28 0a14 14 0 1 0 -28 0z','#7A3E1D',5)}).concat(pen('M116 81q4 -3 8 0','#7A3E1D',5))}
  function sprig(){return g('dv-s',[rod('M116 103Q92 118 62 108','#2F7D48',4),[[98,104,40],[84,121,-30],[74,102,35],[58,112,-5]].map(function(q){return g('',[el(0,0,11,6.5,'#4FAE6A',5)],'translate('+q[0]+' '+q[1]+') rotate('+q[2]+')')})])}
  function hat(){return [n('M88 50V31Q69 29 71 13Q76 -1 92 3Q101 -13 118 -11Q136 -13 146 3Q163 -1 168 13Q170 29 151 31V50Q120 59 88 50Z',W),pen('M91 39Q120 47 148 39','#C9D2DC',5)]}

  var P={
    hi:function(){return [shadow(62),tail(),feet(),g('dv-u',[body(),shut(),mir([open()]),head('',sprig(),'rotate(-6 120 114)')])]},
    lift:function(){return [shadow(78),feet(14),g('dv-u',[tail(),
        g('dv-a',[[0,1].map(function(r){var a=[n('M96 146C64 146 46 120 46 84C46 56 47 34 47 12H75C75 42 74 76 100 104Z',W)];return r?mir(a):g('',a)})]),body(),head('try',0,'translate(0 6)'),
        g('dv-p',[rod('M4 12Q120 4 236 12','#DCE3E9',5),plate(-8,27,O),plate(11,38,A),plate(220,38,A),plate(239,27,O),
          [0,1].map(function(r){var a=[n('M42 5Q42 -4 50 -4Q56 -5 59 0Q63 -5 70 -4Q79 -3 78 6V17Q77 25 69 25H51Q43 25 42 17Z',W,6),pen('M60 2V13',K,5)];return r?mir(a):g('',a)})])])]},
    rep:function(){return P.lift()},
    joy:function(){return [shadow(40,.1),g('dv-c',[[22,44,O,1],[52,18,A],[92,10,B,1],[150,10,A,1],[190,18,O],[222,44,B,1]].map(function(q){return q[3]?n('M'+q[0]+' '+q[1]+'l9 -4l4 8l-9 4z',q[2],0):el(q[0],q[1],5.5,5.5,q[2])})),
        g('',[g('dv-u',[tail(),g('',[feet(-3)],'translate(0 -5)'),body(),open(),mir([open()]),head('joy')])],'translate(120 200) scale(.96 1.02) translate(-120 -212)')]},
    read:function(){return [shadow(70),tail(),feet(),body(),head('down',specs(),'translate(0 9)'),book(),hold(),mir([hold()])]},
    rest:function(){return [n('M30 207H210Q222 207 222 216T210 225H30Q18 225 18 216T30 207Z',B),g('',[g('dv-u',[tail('translate(0 -6)'),body(),shut(),mir([shut()]),head('shut',0,'translate(0 13) rotate(-7 120 114)')])],'translate(120 208) scale(1.1 .9) translate(-120 -208)'),
        rod('M98 207q-12 -9 -18 1M142 207q12 -9 18 1',C,6),g('dv-z',[rod('M170 62h15l-15 17h15',W,5),rod('M194 24h20l-20 23h20',W,6)])]},
    drink:function(){return bow('w')},
    eat:function(){return bow('f')},
    cook:function(){return [shadow(62),tail(),feet(),g('dv-u',[body(),shut(),mir([g('dv-w',[rod('M36 128L22 34',T,6),el(20,22,12,17,T,6),open()])]),head('',hat(),'rotate(-5 120 114)')])]},
    duo:function(){function one(c){return [shadow(62),tail(),feet(),g('dv-u',[body(c),mir([shut()]),head('joy',0,'rotate(5 120 114)'),open()])]}
      return [g('dv-1',[mir([one()])],'translate(-24 0)'),g('dv-2',[one(B)],'translate(172 0)')]}
  };
  /* bowing to a bowl: the whole body tips, the tail goes up, the head goes down to the food or water */
  function bow(k){return [shadow(92),g('',[feet(-2)],'translate(22 0)'),g('',[g('',[tail('translate(-6 -6)'),body(0,47),mir([shut()])],'rotate(-47 120 190)')],'translate(38 -8) translate(120 190) scale(.96 1) translate(-120 -190)'),bowl(k),head(k==='w'?'down':'joy',0,'translate(-46 58) rotate(-9 120 114)'),g('dv-d',k==='w'?[el(74,196,4,6,'#BFE4FF',4)]:[el(44,162,4,3,'#F2B04E'),el(106,160,4,3,T)])]}

  /* ---- movement: one short action when a page opens, once more a while later, then still ---- */
  function kf(k,s){return '@keyframes dv-'+k+'{'+s+'}'}
  function an(sel,k,t,ox,oy){return '.dv-m '+sel+'{animation:dv-'+k+' '+(t||7)+'s cubic-bezier(.45,0,.2,1) .5s 2 both;transform-origin:'+(ox||120)+'px '+(oy||114)+'px}'}
  var BL=kf('blink','0%,46%,50%,to{transform:none}48%{transform:scaleY(.12)}'),blink=an('.dv-e','blink',7,120,82);
  var M={
    hi:kf('wave','0%,24%,to{transform:none}4%,12%{transform:rotate(-15deg)}8%,16%{transform:rotate(11deg)}')+an('.dv-u>g:not([class]) .dv-w','wave',7,82,134)+BL+blink,
    lift:kf('sq','0%,30%,to{transform:none}7%{transform:translateY(13px)}15%{transform:translateY(-2px)}22%{transform:translateY(9px)}')+kf('bar','0%,30%,to{transform:none}7%{transform:translateY(30px)}15%{transform:none}22%{transform:translateY(24px)}')+kf('arm','0%,30%,to{transform:none}7%{transform:scaleY(.776)}15%{transform:none}22%{transform:scaleY(.82)}')+an('.dv-u','sq')+an('.dv-p','bar')+an('.dv-a','arm',7,120,146),
    rep:kf('sq','0%,to{transform:none}45%{transform:translateY(13px)}')+kf('bar','0%,to{transform:none}45%{transform:translateY(30px)}')+kf('arm','0%,to{transform:none}45%{transform:scaleY(.776)}')+['.dv-u|sq','.dv-p|bar','.dv-a|arm'].map(function(x){x=x.split('|');return '.dv-m '+x[0]+'{animation:dv-'+x[1]+' .55s cubic-bezier(.45,0,.2,1) .08s both;transform-origin:120px 146px}'}).join(''),
    joy:kf('hop','0%,28%,to{transform:none}6%,18%{transform:translateY(8px) scale(1.04,.94)}12%,24%{transform:translateY(-9px) scale(.98,1.03)}')+kf('flap','0%,28%,to{transform:none}6%,18%{transform:rotate(-24deg)}12%,24%{transform:rotate(5deg)}')+kf('pop','0%{transform:translateY(26px) scale(.6);opacity:0}8%,to{transform:none;opacity:1}')+an('.dv-u','hop',7,120,208)+an('.dv-w','flap',7,82,134)+an('.dv-c','pop',7,120,60),
    read:kf('turn','0%,8%{transform:none}22%,to{transform:scaleX(-1)}')+kf('scan','0%,24%,60%,to{transform:none}32%{transform:rotate(3deg)}44%{transform:rotate(-3deg)}')+an('.dv-pg','turn',7,120,170)+an('.dv-h','scan'),
    rest:kf('air','0%,to{transform:none}45%{transform:scale(1.025,1.035)}')+kf('zz','0%{opacity:0;transform:translate(-8px,10px)}35%,to{opacity:1;transform:none}')+an('.dv-u','air',3.6,120,208)+an('.dv-z','zz',3.6,170,70),
    drink:kf('sip','0%,30%,to{transform:none}7%{transform:translate(8px,-34px) rotate(9deg)}13%{transform:translate(8px,-31px) rotate(9deg)}17%{transform:translate(8px,-34px) rotate(9deg)}')+kf('rip','0%,30%,62%,to{transform:none}33%,48%{transform:scaleX(1.35)}')+kf('drop','0%,4%,22%,to{opacity:0}8%{opacity:1;transform:translateY(-34px)}17%{opacity:1;transform:translateY(-14px)}19%{opacity:0;transform:translateY(-14px)}')+an('.dv-h','sip')+an('.dv-p','rip',7,74,178)+an('.dv-d','drop',7,74,196),
    eat:kf('peck','0%,26%,to{transform:none}4%,12%,20%{transform:translate(3px,-15px) rotate(4deg)}8%,16%{transform:translateY(2px)}')+kf('crumb','0%,6%,26%,to{opacity:0;transform:none}10%,18%{opacity:1;transform:translateY(-13px)}14%,22%{opacity:1;transform:translateY(-3px)}')+an('.dv-h','peck')+an('.dv-d','crumb'),
    cook:kf('stir','0%,26%,to{transform:none}5%,15%{transform:rotate(-9deg)}10%,20%{transform:rotate(8deg)}')+an('.dv-w .dv-w,.dv-m .dv-u>g:not([class])>.dv-w','stir',7,82,134)+BL+blink,
    duo:kf('five','0%,24%,to{transform:none}6%,16%{transform:rotate(-20deg)}11%{transform:rotate(5deg)}')+an('.dv-w:last-child','five',7,82,134)
  };
  M.cook=M.cook.replace('.dv-w .dv-w,.dv-m ','');
  return function(k,still){var t=P[k](),w=k==='duo'?412:240;
    /* the bar and the hat need headroom: the figure stays whole and the frame stays the same */
    var fit={rep:'translate(17 44) scale(.83)',lift:'translate(17 44) scale(.83)',cook:'translate(12 24) scale(.9)',joy:'translate(10 12) scale(.92)',hi:'translate(5 5) scale(.96)',eat:'translate(2 5) scale(.96)',drink:'translate(2 5) scale(.96)',duo:'translate(6 5) scale(.96)'}[k]||'translate(5 4) scale(.96)';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' 240" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+(still?'':'<style>'+M[k]+'@media (prefers-reduced-motion:reduce){.dv-m *{animation:none!important}}</style>')+'<g class="'+(still?'dv-s0':'dv-m')+'" transform="'+fit+'"><g>'+draw(t,1)+'</g><g>'+draw(t)+'</g></g></svg>'};
})();
