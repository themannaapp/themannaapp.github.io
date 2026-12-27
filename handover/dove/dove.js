/* The dove, drawn from the side like a real one: small head, long body, layered wing, light from the top left. Decorative, never read out.
   White, one grey, one accent, a thin soft outline. DOVE(pose) gives a moving SVG, DOVE(pose,1) the same drawing held still,
   DOVE(pose,still,1) leaves out the ground shadow and the bowl, for standing in a scene. */
var DOVE=(function(){
  var K='#5E6E82',I='#2B3543',W='#fff',G='#D9E1EA',L='#B4C1CF',A='#DD8A55',S='#8494A7',D='#66778B';
  function n(d,f){return {d:d,f:f||W}}
  function pen(d,c,w){return {d:d,f:'none',s:c,w:w}}
  function el(x,y,a,b,f){return n('M'+(x-a)+' '+y+'a'+a+' '+b+' 0 1 0 '+2*a+' 0a'+a+' '+b+' 0 1 0 '+-2*a+' 0z',f)}
  function box(x,y,w,h,r,f){return n('M'+(x+r)+' '+y+'h'+(w-2*r)+'q'+r+' 0 '+r+' '+r+'v'+(h-2*r)+'q0 '+r+' '+-r+' '+r+'h'+-(w-2*r)+'q'+-r+' 0 '+-r+' '+-r+'v'+-(h-2*r)+'q0 '+-r+' '+r+' '+-r+'z',f)}
  function g(c,k,t){return {c:c,k:k,t:t}}
  /* one outline round everything inside: first all shapes with a line, then all shapes without. Pens are drawn once, on top */
  function u(k){return {u:k}}
  function draw(t,m){return t.map(function(p){
    if(!p)return '';if(Array.isArray(p))return draw(p,m);
    if(p.u)return m?draw(p.u,m):draw(p.u,1)+draw(p.u,2);
    if(p.k){var i=draw(p.k,m);return i?'<g'+(p.c==='dv-d'?' opacity="0"':'')+(p.c?' class="'+p.c+'"':'')+(p.t?' transform="'+p.t+'"':'')+'>'+i+'</g>':''}
    if(p.s)return m===1?'':'<path d="'+p.d+'" fill="none" stroke="'+p.s+'" stroke-width="'+p.w+'"/>';
    return '<path d="'+p.d+'" fill="'+(m===1?K:p.f)+'"'+(m===1?' stroke="'+K+'" stroke-width="6.4"':'')+(p.o?' opacity="'+p.o+'"':'')+'/>'}).join('')}

  /* ---- the bird, facing left: shoulder at 132,116, neck at 108,104, feet on 219 ---- */
  function leg(x,t){return g('',[pen('M'+x+' 186L'+(x-3)+' 214',A,5.5),pen('M'+(x+9)+' 219L'+(x-3)+' 214L'+(x-19)+' 219M'+(x-3)+' 214L'+(x-9)+' 220.500',A,4.5)],t)}
  function legs(s){s=s||0;return g('dv-l',[leg(144+s),leg(118-s)])}
  function tail(){return g('dv-t',[n('M150 146C176 164 202 184 226 209Q229 216 220 217Q217 222 209 219Q203 222 196 217C174 211 152 200 134 184Z',G),pen('M172 182C190 191 206 203 219 215M166 190C182 198 196 207 208 217',L,2.6)])}
  function torso(f){return [n('M96 88C74 104 62 130 72 158C81 184 108 197 138 193C158 190 172 186 186 182C185 152 172 124 150 104C138 93 124 86 110 84Z',f)]}
  function shade(f){return [n('M73 160C84 185 109 197 138 193C158 190 172 186 186 182C164 183 140 182 120 177C100 172 86 167 73 160Z',f||G)]}
  /* the eye: open, shut, glad or looking down */
  function eye(m){return g('dv-e',m==='shut'?[pen('M91 55q6 5 12 0',I,3.2)]:m==='joy'?[pen('M91 57q6 -8 12 0',I,3.2)]:[el(97,m==='down'?55.500:54,4.100,m==='down'?4:4.800,I),el(95.600,m==='down'?54:52.200,1.300,1.400,W)])}
  function beak(o){return o?[n('M80 51C71 49 64 51 58 56C66 60 74 60 81 59Z',A),n('M81 60C75 61 69 63 66 67C72 70 79 69 84 66Z',A)]:[n('M82 51.500C75 51 67 54 61 61C68 64 76 64.500 83 62.500Z',A),pen('M66 60C72 59.500 77 58.500 81 57.500','#B0683C',1.600)]}
  function head(m,f,o){return g('dv-h',[beak(o),n('M130 112C124 94 128 80 125 62C123 45 113 36 101 36C88 36 79 46 79 58C80 74 83 92 78 118Z',f)])}
  function facing(m,sh,more){return g('dv-h',[sh===0?0:n('M124 104C119 88 122 74 118 52C130 68 124 88 136 108Z',sh||G),eye(m),more])}
  /* a whole bird. p: eye, f: feathers, sh: shade, t: how the body leans, h: how the head turns, o: beak open */
  function bird(p){p=p||{};function T(k,t){return t?g('',[k],t):k}
    return T([u([tail(),torso(p.f),T(head(p.eye,p.f,p.o),p.h)]),shade(p.sh),T(facing(p.eye,p.flat?0:p.sh,p.more),p.h)],p.t)}
  /* the wing, shut along the back */
  function shut(f,sh){return g('dv-w',[n('M98 118C106 98 134 98 154 120C172 140 186 166 208 194C182 194 150 188 126 170C106 155 94 138 98 118Z',f),
    n('M126 170C150 188 182 194 208 194L198 181C178 182 152 174 134 158C120 146 108 146 100 134C102 148 112 160 126 170Z',sh||G),
    pen('M122 146C140 160 162 170 190 175M130 134C146 148 160 156 178 160',L,2.600),pen('M100 112C94 134 106 155 126 170C150 188 182 194 208 194C201 184 194 174 187 163',K,3.200)])}
  /* the wing, open and lifted. The far wing is grey */
  function open(c,f,sh){return g(c||'dv-v',[u([n('M112 136C116 104 134 66 172 22Q181 15 184 26L183 34Q194 28 197 39L194 48Q205 45 206 56L201 65Q211 65 210 76L203 84Q212 87 207 97C192 118 176 142 148 156C130 162 112 154 112 136Z',f)]),
    n('M150 154C176 142 192 118 207 97Q212 87 203 84L196 90C182 110 164 126 142 134Z',sh||G),
    pen('M183 36C170 54 160 68 150 88M194 50C180 66 170 80 160 98M201 67C188 82 178 92 166 108',L,2.600)])}
  function shadow(x,w){return {d:el(x,220,w,5).d,f:'rgba(43,53,67,.15)',sh:1}}

  /* ---- things it holds ---- */
  function bowl(w){return [u([n('M18 182H106C105 206 92 219 62 219C32 219 19 206 18 182Z',S),el(62,182,44,9,w?'#CFE3F2':'#EFE3CE')]),n('M70 219C92 217 104 204 106 188C98 202 84 212 62 213Z',D),
    w?g('dv-p',[pen('M42 183q8 3 17 0M66 180q7 3 13 0',W,2.600)]):g('dv-p',[[40,181],[51,177],[63,175],[75,177],[85,181],[57,183],[70,183]].map(function(q,i){return el(q[0],q[1],5.200,4,i%2?A:'#C9A777')}))]}
  function plates(){return [box(-8,-10,9,44,3,S),box(3,-20,10,64,3.500,A),box(227,-20,10,64,3.500,A),box(239,-10,9,44,3,S)]}
  function hold(){return [u([n('M155 8Q157 1 163 3Q168 -1 173 3Q180 1 182 8Q184 21 174 21H162Q153 21 155 8Z')]),pen('M164 7V13M173 7V13',L,2.200)]}
  function book(){return [u([n('M8 142Q38 128 66 142Q94 128 122 142V198Q94 185 66 199Q38 185 8 198Z',S)]),n('M14 141Q40 131 65 144V193Q40 181 14 191Z','#FBF8F1'),n('M118 141Q92 131 67 144V193Q92 181 118 191Z','#FBF8F1'),n('M67 144Q76 138 84 137V184Q75 187 67 193Z','#E6E2D8'),
    pen('M24 151q15 -4 31 2M24 162q15 -4 31 2M24 173q15 -4 31 2M108 151q-10 -3 -19 -1M108 162q-10 -3 -19 -1M108 173q-10 -3 -19 -1','#C6CDD6',2.600),g('dv-pg',[n('M117 142Q92 132 67 145V192Q92 180 117 190Z','#F4F0E6')])]}
  function hat(){return [u([n('M80 40L78 20Q62 16 66 2Q72 -10 86 -5Q94 -18 109 -12Q124 -14 127 0Q139 5 133 18Q129 24 122 24L123 42Q101 34 80 40Z')]),n('M122 40L121 24Q133 22 133 10Q135 5 127 0Q128 14 114 20L115 38Z',G),pen('M92 30L91 20M106 30L107 18',L,2.600)]}
  function cushion(){return [u([n('M36 196Q120 184 208 196Q222 198 222 208Q222 220 206 220H38Q20 220 20 208Q20 198 36 196Z',S)]),n('M206 220Q222 220 222 208Q222 200 214 197Q212 210 190 212H40Q28 212 22 204Q18 220 38 220Z',D)]}
  function bit(x,y,c){return n('M'+x+' '+y+'q6 -5 11 -1q-3 6 -11 1z',c)}

  var P={
    hi:function(){return [shadow(132,62),legs(),g('dv-u',[bird(),open()])]},
    lift:function(){return [shadow(124,72),legs(9),g('dv-u',[g('',[u([tail()])],'rotate(8 130 150)')]),
      g('dv-a',[u([n('M112 128C82 122 58 84 60 14H82C84 54 96 82 124 96Z',G)]),pen('M70 34C72 66 82 92 98 108',L,2.600)]),
      g('dv-u',[bird({t:'translate(8 6) rotate(6 124 150)'})]),
      g('dv-a',[u([n('M114 138C126 108 152 70 156 14H181C186 72 176 128 146 154C128 164 110 154 114 138Z')]),n('M146 154C176 128 186 72 181 14H174C174 66 160 116 130 146Z',G),pen('M166 40C164 70 156 94 144 116',L,2.600)]),
      g('dv-p',[u([box(-2,8,248,7,3,'#C3CDD8'),plates()]),hold(),g('',[hold()],'translate(-98 0)')])]},
    rep:function(){return P.lift()},
    joy:function(){return [shadow(130,42),g('dv-c',[bit(24,66,A),bit(48,22,S),bit(104,8,A),bit(150,14,S),bit(222,92,A),bit(30,120,S)]),
      g('',[g('dv-u',[legs(),g('',[open('dv-w',G,L)],'translate(214 6) scale(-1 1) rotate(-14 132 116)'),bird({eye:'joy',o:1,h:'rotate(8 108 104)'}),open('dv-w')])],'translate(0 -6)')]},
    read:function(){return [shadow(118,90),legs(-3),bird({eye:'down',h:'translate(4 4) rotate(-20 108 104)',t:'translate(14 0)'}),book(),
      g('dv-w',[u([n('M124 142C110 124 118 108 138 109C158 110 170 128 172 146C176 166 150 178 122 180Q104 182 104 173Q98 166 108 162C122 159 131 152 124 142Z')]),n('M122 180C150 178 176 166 172 146C160 160 140 168 106 170Q106 181 122 180Z',G),pen('M108 171C122 171 134 168 144 163',L,2.600)])]},
    rest:function(){return [shadow(121,104),cushion(),g('dv-u',[bird({eye:'shut',t:'translate(0 10) rotate(-9 124 170)',h:'translate(8 16) rotate(-10 108 104)'}),g('',[shut()],'translate(0 10) rotate(-9 124 170)')]),g('dv-z',[pen('M44 60h13l-13 15h13',S,4),pen('M18 26h17l-17 19h17',S,4.500)])]},
    drink:function(b){return bow(1,b)},
    eat:function(b){return bow(0,b)},
    cook:function(){return [shadow(132,62),legs(),g('dv-u',[g('dv-v',[u([n('M202 -8L208 -6L186 74L179 72Z','#C9A777'),n('M196 -14Q199 -34 214 -31Q226 -26 217 -8Q209 2 202 0Q194 -4 196 -14Z','#C9A777')]),open('',G,L)]),bird({h:'rotate(3 108 104)'}),shut(),g('',[hat()],'rotate(3 108 104)')])]},
    duo:function(){function one(f,s){return [shadow(132,62),legs(),g('dv-u',[bird({eye:'joy',f:f,sh:s}),shut(f,s)])]}
      return [g('',[one('#E9EEF4','#C6D1DD')],'translate(256 0) scale(-1 1)'),g('',[one()],'translate(168 0)')]}
  };
  /* bowing to a bowl, or to the water's edge in a scene */
  function bow(w,bare){var t=bare?'translate(34 5) rotate(-42 128 186)':'translate(34 2) rotate(-30 128 186)';return [shadow(130,96),g('',[legs(-2)],'translate(30 0)'),bare?0:bowl(w),
    g('',[g('dv-b',[bird({eye:w?'down':'',h:(bare?'translate(4 6) rotate(-60 108 104)':'translate(-2 0) rotate(-62 108 104)'),flat:1}),shut()])],t),
    g('dv-d',w?[el(60,196,3,4.500,'#CFE3F2')]:[el(40,166,3.500,2.600,A),el(80,164,3.500,2.600,'#C9A777')])]}

  /* ---- movement: one short action when a page opens, once more a while later, then still ---- */
  function kf(k,s){return '@keyframes dv-'+k+'{'+s+'}'}
  function an(sel,k,t,ox,oy){return '.dv-m '+sel+'{animation:dv-'+k+' '+(t||7)+'s cubic-bezier(.45,0,.2,1) .5s 2 both;transform-origin:'+(ox||108)+'px '+(oy||104)+'px}'}
  var BL=kf('blink','0%,46%,50%,to{transform:none}48%{transform:scaleY(.12)}')+an('.dv-e','blink',7,97,54);
  var M={
    hi:kf('wave','0%,24%,to{transform:none}4%,12%{transform:rotate(-11deg)}8%,16%{transform:rotate(8deg)}')+an('.dv-v','wave',7,132,140)+BL,
    lift:kf('sq','0%,30%,to{transform:none}7%{transform:translateY(13px)}15%{transform:translateY(-2px)}22%{transform:translateY(9px)}')+kf('bar','0%,30%,to{transform:none}7%{transform:translateY(30px)}15%{transform:none}22%{transform:translateY(24px)}')+kf('arm','0%,30%,to{transform:none}7%{transform:scaleY(.776)}15%{transform:none}22%{transform:scaleY(.82)}')+an('.dv-u','sq')+an('.dv-p','bar')+an('.dv-a','arm',7,120,146),
    rep:kf('sq','0%,to{transform:none}45%{transform:translateY(13px)}')+kf('bar','0%,to{transform:none}45%{transform:translateY(30px)}')+kf('arm','0%,to{transform:none}45%{transform:scaleY(.776)}')+['.dv-u|sq','.dv-p|bar','.dv-a|arm'].map(function(x){x=x.split('|');return '.dv-m '+x[0]+'{animation:dv-'+x[1]+' .55s cubic-bezier(.45,0,.2,1) .08s both;transform-origin:120px 146px}'}).join(''),
    joy:kf('hop','0%,28%,to{transform:none}6%,18%{transform:translateY(6px)}12%,24%{transform:translateY(-6px)}')+kf('flap','0%,28%,to{transform:none}6%,18%{transform:rotate(16deg)}12%,24%{transform:rotate(-4deg)}')+kf('pop','0%{transform:translateY(20px);opacity:0}8%,to{transform:none;opacity:1}')+an('.dv-u','hop',7,120,208)+an('.dv-w','flap',7,132,140)+an('.dv-c','pop',7,120,60),
    read:kf('turn','0%,8%{transform:none}22%,to{transform:scaleX(-1)}')+kf('scan','0%,24%,60%,to{transform:none}32%{transform:rotate(3deg)}44%{transform:rotate(-3deg)}')+an('.dv-pg','turn',7,67,166)+an('.dv-h','scan'),
    rest:kf('air','0%,to{transform:none}45%{transform:scale(1.012,1.025)}')+kf('zz','0%{opacity:0;transform:translate(8px,10px)}35%,to{opacity:1;transform:none}')+an('.dv-u','air',3.6,124,204)+an('.dv-z','zz',3.6,60,70),
    drink:kf('sip','0%,30%,to{transform:none}7%,17%{transform:rotate(14deg)}12%{transform:rotate(12deg)}')+kf('rip','0%,30%,62%,to{transform:none}33%,48%{transform:scaleX(1.3)}')+an('.dv-b','sip',7,128,186)+an('.dv-p','rip',7,60,182),
    eat:kf('peck','0%,26%,to{transform:none}4%,12%,20%{transform:rotate(7deg)}8%,16%{transform:rotate(-1deg)}')+kf('crumb','0%,6%,26%,to{opacity:0;transform:none}10%,18%{opacity:1;transform:translateY(-10px)}14%,22%{opacity:1;transform:translateY(-3px)}')+an('.dv-b','peck',7,128,186)+an('.dv-d','crumb'),
    cook:kf('stir','0%,26%,to{transform:none}5%,15%{transform:rotate(-7deg)}10%,20%{transform:rotate(6deg)}')+an('.dv-v','stir',7,132,140)+BL,
    duo:kf('nod','0%,24%,to{transform:none}6%,16%{transform:rotate(-7deg)}11%{transform:rotate(2deg)}')+an('.dv-h','nod')
  };
  return function(k,still,bare){var t=P[k](bare),w=k==='duo'?412:240;
    if(bare)t=t.filter(function(p){return !p.sh});
    /* the bar and the hat need headroom: the figure stays whole and the frame stays the same */
    var fit={rep:'translate(18 42) scale(.83)',lift:'translate(18 42) scale(.83)',cook:'translate(6 42) scale(.84)',eat:'translate(0 28) scale(.86)',drink:'translate(0 28) scale(.86)'}[k]||'translate(5 6) scale(.96)';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' 240" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+(still?'':'<style>'+M[k]+'@media (prefers-reduced-motion:reduce){.dv-m *{animation:none!important}}</style>')+'<g class="'+(still?'dv-s0':'dv-m')+'" transform="'+fit+'">'+draw(t)+'</g></svg>'};
})();
