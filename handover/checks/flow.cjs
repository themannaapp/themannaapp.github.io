const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
let html=fs.readFileSync(require('path').join(__dirname,'../../index.html'),'utf8');
// expose internals for the test only
html=html.replace('function weOpen(){','window.__T={S:function(){return S},ACT:ACT,weLocal:weLocal,weNow:weNow,weAreas:weAreas,WERED:WERED,sessW:sessW,wById:wById,refresh:refresh,wePrompt:wePrompt,WE:WE,sessTg:sessTg,prefSave:prefSave,lastLog:lastLog,WFI:function(){return WFI}};function weOpen(){');
module.exports=async function(ai,seed){
 const vc=new VirtualConsole();const errs=[];vc.on('jsdomError',e=>{if(!/Not implemented|Could not (load|parse)/.test(e.message))errs.push(e.message+' '+((e.detail&&e.detail.stack)||'').slice(0,300))});
 const calls=[];
 const d=new JSDOM(html,{runScripts:'dangerously',url:'https://themannaapp.vercel.app/#today',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.matchMedia=q=>({matches:false,media:q,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
  w.scrollTo=()=>{};w.Element.prototype.scrollTo=function(){};w.Element.prototype.scrollIntoView=function(){};
  w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};w.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
  w.fetch=async(u,o)=>{u=String(u);if(/api\/ai/.test(u)&&o&&o.method==='POST'){const b=JSON.parse(o.body);calls.push(b);if(b.prompt)return ai(b);return {ok:false,status:500,json:async()=>({ok:false})}}
    if(/version\.json/.test(u))return {ok:true,json:async()=>({v:300,name:'1.1.73'})};throw new Error('offline')};
  w.localStorage.setItem('manna.prefs.v1',JSON.stringify(Object.assign({onboarded:true,toured:true,name:'Sam',units:'lb',weight:68,height:168,age:31,goal:'lose',seenV:'300',hist:[]},seed||{})));w.localStorage.setItem('manna.landed','1');w.localStorage.setItem('manna.a2hs.v1','{"never":true}');
 }});
 const w=d.window,$=s=>w.document.querySelector(s),sleep=ms=>new Promise(r=>setTimeout(r,ms));await sleep(1500);
 const click=s=>{const e=typeof s==='string'?$(s):s;if(!e)throw new Error('no '+s);e.click()};
 return {w,$,sleep,click,errs,calls,T:w.__T};
};
