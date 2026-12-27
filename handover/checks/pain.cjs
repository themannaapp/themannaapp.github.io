const mk=require('./flow.cjs');(async()=>{const x=await mk(async()=>({ok:false,status:500,json:async()=>({})}));const T=x.T;
const W=(x.w.eval&&0)||null;
const mkC=ex=>ex.map((e,i)=>({i,n:e[0],rx:e[1],k:/ s\b/.test(e[1])?'sec':/min/.test(e[1])?'min':'reps',L:i===0?1:0,r:10,left:/^\d+×/.test(e[1])?parseInt(e[1])-(i===0?1:0):1}));
const wk={stretch:[['Hamstring stretch','2×30 s per side'],['Hip flexor stretch','2×30 s per side'],['Thoracic rotations','2×8 per side'],["Child's pose",'2×30 s']],legs:[['Back squat','4×8'],['Romanian deadlift','3×10'],['Leg press','3×12'],['Leg curl','3×12'],['Standing calf raise','4×15']],push:[['Bench press','4×8'],['Overhead press','3×8'],['Lateral raise','3×12'],['Triceps pushdown','3×12']],hoops:[['Jump rope','3×60 s'],['Layup finishes','3×10'],['Defensive slides','3×30 s'],['Free throws','3×10']]};
T.S().sess=T.S().sess||null;let bad=0;
for(const a of ['knee','shoulder','lower back','ankle','wrist','elbow','hip','hamstring','thigh','leg','quad','pec','abs','neck','arm','calf'])for(const k in wk){const C=mkC(wk[k]),t='It hurts in my '+a,ar=T.weAreas(t),R=T.weLocal(t,C,ar);
 if(!ar.length||!R||!R.L.length){bad++;console.log('EMPTY',a,k,ar);continue}
 if(k==='stretch'||a==='hamstring'||a==='leg')console.log(a,'|',k,'|',R.note,'|',R.L.map(y=>y.n+' '+y.rx).join('; '))}
console.log('bad',bad,'errs',x.errs);process.exit(0)})().catch(e=>{console.log(e);process.exit(1)});
