/* The dove on the page. Each pose is a picture in a style variable (--dv-hi, --dv-lift and so on); opening a page plays its pose again. */
(function(){
  var de=document.documentElement,n=0,ALL=['hi','lift','rep','eat','drink','read','rest','joy','cook','duo'],
    AT={today:'hi',eat:'eat',drink:'drink',meals:'eat',foods:'cook',workouts:'lift',scripture:'read',friends:'duo',settings:'hi'};
  function calm(){return /(^|\s)(rm|lite)(\s|$)/.test(de.className)}
  window.doveSet=function(k){de.style.setProperty('--dv-'+k,'url("data:image/svg+xml,'+encodeURIComponent(DOVE(k,calm()).replace('</svg>','<!--'+(++n)+'--></svg>'))+'")')};
  window.doveGo=function(view){if(AT[view]&&!calm())doveSet(AT[view])};
  /* a set was logged: one very quick rep. The rest card carries its own dove; without a rest it stands in the empty part of the slide, or not at all */
  window.doveRep=function(){if(calm())return;doveSet('rep');doveSet('rest');setTimeout(function(){
    if(document.querySelector('.wr'))return;var i=typeof WFI==='number'?WFI:0,s=document.querySelector('.fi-sl[data-i="'+i+'"]'),up=s&&s.querySelector('.fi-up'),dn=s&&s.querySelector('.fi-down'),l=up&&up.lastElementChild;if(!l||!dn)return;
    var room=dn.getBoundingClientRect().top-l.getBoundingClientRect().bottom;if(room<92)return;
    var d=document.createElement('i');d.className='dv-pop';d.setAttribute('aria-hidden','true');s.appendChild(d);d.style.top=(l.getBoundingClientRect().bottom-s.getBoundingClientRect().top+(room-88)/2)+'px';setTimeout(function(){d.remove()},900)},40)};
  ALL.forEach(doveSet);
  var was=calm();new MutationObserver(function(){if(calm()!==was){was=calm();ALL.forEach(doveSet)}}).observe(de,{attributes:true,attributeFilter:['class']});
})();
