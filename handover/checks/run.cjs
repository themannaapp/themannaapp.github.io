const boot=require('./flow.cjs'),assert=require('assert');
const rep=o=>({ok:true,status:200,json:async()=>o});
async function start(x,id){x.w.location.hash='workouts';await x.sleep(100);const b=x.w.document.createElement('button');b.dataset.act='wstart';b.dataset.id=id;x.w.document.body.appendChild(b);b.click();await x.sleep(200);x.click('[data-act=pstart]');await x.sleep(200);
 const cd=x.$('.cdown');assert(cd,'count-in');assert.equal(cd.querySelectorAll('button').length,0);assert.equal(cd.textContent,'3');await x.sleep(3300);assert(!x.$('.cdown:not(.out)'));}
(async()=>{
 let mode='ok';
 const x=await boot(async b=>{if(mode==='ok')return rep({ok:true,data:{stop:false,mins:8,note:'Swapped to moves you can do standing.',items:[{name:'Dead bug',rx:'2x8'},{name:'Standing march',rx:'3×20'},{name:'Crunch',rx:'1×12'}]}});if(mode==='busy')return rep({ok:false,code:'rate_limited'});if(mode==='stop')return rep({ok:true,data:{stop:true,items:[]}});if(mode==='bad')return rep({ok:true,data:{items:[]}});throw new Error('net')});
 const T=x.T;assert(T,'exposed');
 const all=[];x.w.eval('0');
 const cb=T.wById('b4')||null;
 // find Core Blast
 let id=null;for(const p of ['b','c','g','h','m','r'])for(let i=1;i<40;i++){const q=T.wById(p+i);if(q&&q.name==='Core Blast')id=q.id}
 assert(id);const orig=JSON.stringify(T.wById(id));
 await start(x,id);
 // log 1 set of crunch and 3 sets of dead bug? log set 1
 x.click('.fi-sl[data-i="0"] [data-act=setadd]');await x.sleep(50);
 assert(x.$('.wr .wr-t'),'rest card');console.log('rest:',x.$('.wr').textContent);
 assert.equal(x.w.document.querySelectorAll('.wr button').length,2);
 x.click('[data-act=restadd]');await x.sleep(20);console.log('after +15',x.$('#rest-t').textContent);
 for(let i=0;i<34;i++)x.click('[data-act=restadd]');console.log('long',x.$('#rest-t').textContent,x.$('#rest-t').className);
 x.click('[data-act=spause]');await x.sleep(20);assert(!x.$('.wr'));x.click('[data-act=spause]');await x.sleep(20);assert(/Next: set 2 of Crunch/.test(x.$('.wr').textContent),'next kept after pause');
 // edit
 x.click('.lw-top [data-act=weopen]');await x.sleep(50);console.log('ASK:',x.$('#x7m-card').textContent);
 x.click('[data-act=wepick][data-i="0"]');assert(x.$('#wed-in').value);x.click('[data-act=wego]');assert(/Changing/.test(x.$('#x7m-card').textContent));await x.sleep(100);
 console.log('SHOW:',x.$('.we-l').textContent);console.log(x.calls.filter(c=>c.prompt)[0].prompt);
 const S=T.S();const before=JSON.stringify([S.sets,S.sess.tg]);
 x.click('[data-act=weuse]');await x.sleep(300);
 let w=T.sessW();console.log('NEW',JSON.stringify(w.ex),JSON.stringify(S.sess.tg),JSON.stringify(S.sets),'mins',w.mins,'wfi',T.WFI(),'rest',JSON.stringify(S.rest));
 assert.equal(w.ex[0][0],'Crunch');assert.equal(S.sets[id+'|0'].length,1);assert.equal(S.sess.tg[0].s,2);
 assert.equal(JSON.stringify(T.wById(id)),orig,'saved workout untouched');
 assert.equal(x.w.document.querySelectorAll('.fi-sl').length,4);
 T.prefSave();const saved=JSON.parse(x.w.localStorage.getItem('manna.prefs.v1'));assert.equal(saved.sess.ex.length,3);
 // undo
 x.click('.mt-act');await x.sleep(100);assert.equal(T.sessW().ex.length,6);assert.equal(JSON.stringify([S.sets,S.sess.tg]),before,'undo');
 // server busy -> built in
 const ask=async(why,m)=>{mode=m;if(!x.$('#x7m').hidden)await x.sleep(500);x.click('.lw-top [data-act=weopen]');x.$('#wed-in').value=why;x.click('[data-act=wego]');await x.sleep(150);return x.$('#x7m-card').textContent};
 console.log('BUSY:',await ask('My knee hurts','busy'));
 console.log('OFF:',await ask('I only have 5 minutes left','off'));
 console.log('OFF2:',await ask('I want to do something purple','off'));
 console.log('BAD:',await ask('too hard','bad'));
 const n=x.calls.length;console.log('RED:',await ask('I feel chest pain and dizzy','ok'));assert.equal(x.calls.length,n,'red flag never reaches the AI');
 console.log('STOP:',await ask('mareado y me duele el pecho','stop'));
 // limit reached
 x.w.localStorage.setItem('manna.ai.v1',JSON.stringify({d:(new Date()).toISOString().slice(0,10),n:99}));
 console.log('LIMIT:',await ask('my wrist hurts','ok'));
 x.click('[data-act=weuse]');await x.sleep(300);console.log('after wrist',JSON.stringify(T.sessW().ex),JSON.stringify(S.sets));
 // log then finish
 const f=T.WFI();x.click('.fi-sl[data-i="'+f+'"] [data-act=setadd]');await x.sleep(50);
 const b=x.w.document.createElement('button');b.dataset.act='sfinish';b.dataset.force='1';x.w.document.body.appendChild(b);b.click();await x.sleep(200);
 const h=S.hist[S.hist.length-1];console.log('HIST',JSON.stringify(h.log),h.name);assert.equal(Object.keys(S.sets).length,0);assert.equal(S.sess,null);
 console.log('ERRS',x.errs);
 // local table
 const mk=(n,rx,k,L,left)=>({n,rx,k,L,left,r:(rx.match(/×(\d+)/)||[])[1]});
 const C=[['Bench press','3×8','reps',1,2],['Dumbbell row','3×10','reps',0,3],['Back squat','4×5','reps',0,4],['Plank','3×40 s','sec',0,3],['Easy run','10 min','min',0,1]].map((a,i)=>Object.assign(mk(...a),{i}));
 for(const q of ["The bench is taken and I only have dumbbells","no barbell today","I'm at home with no equipment","I just have a kettlebell","my shoulder hurts","something hurts","lower back is sore","I only have 12 minutes left","too easy","this is too hard and I have 10 min","I dont like this","hurts my elbow and im short on time","the rack is busy","leg press machine is broken"]){const r=T.weLocal(q,C,T.weAreas(q));console.log('\n'+q,'\n  ',r?r.L.map(z=>z.n+' '+z.rx).join('; ')+' | '+r.note+' | '+r.mins+' min':null)}
 for(const q of ['chest day is too hard','I am out of breath','my chest hurts','feeling light headed','I have a pop quiz','no chest press machine','pressure in my chest','the push-ups are hard','heard a pop in my knee',"can't breathe",'my arm is numb'])console.log(q,T.WERED.test(q));
 process.exit(0)
})().catch(e=>{console.error('FAIL',e);process.exit(1)});
