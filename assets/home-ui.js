/* Home dashboard. All personal data stays in the browser; recommendations run in a worker. */
(function(){'use strict';
 const home=document.getElementById('home');if(!home)return;
 const names={main:'Land Farm',sea:'Sea Farm',space:'Space Farm',sky:'Sky Farm'};
 const keys={main:'petlings-personal-v2',sea:'petlings-personal-sea-v1',space:'petlings-personal-space-v1',sky:'petlings-personal-sky-v1'};
 home.innerHTML='<div class="panel home-welcome"><p class="home-kicker">YOUR FARM COMPANION</p><h2>Welcome to your collection</h2><p class="muted">Discover new pets, manage your inventory and find your next merge.</p><div class="inline"><button type="button" data-home-go="animals">My collection</button><button type="button" class="secondary" data-home-go="inventory">My inventory</button><button type="button" class="secondary" data-home-go="about">Getting started</button></div></div><div class="panel"><h2>Collection progress</h2><div id="homeProgress" class="home-farm-grid"></div><p class="muted small">Counts use the current shared encyclopedia and your saved discoveries. Space Farm has 12 pets.</p></div><div class="panel" id="homePlanPanel" hidden><h2>Continue your merge plan</h2><div id="homePlan"></div><button type="button" id="homeResume">Continue plan</button></div><div class="panel" id="homeRecommendationPanel"><h2>Recommended next discovery</h2><div id="homeRecommendation" aria-live="polite"></div><div class="inline"><button type="button" id="homeStart" hidden>Start merge plan</button><button type="button" id="homeRefresh" class="secondary">Refresh recommendation</button></div></div><div class="panel" id="homeInstall"><h2>Take Petlings with you</h2><p id="homeInstallText" class="muted">Install the tracker from your browser menu for quick access. Internet is needed to load shared data and sync.</p><button id="homeInstallButton" type="button" hidden>Install app</button><button id="homeUpdate" type="button" class="secondary" hidden>Update app &amp; reload</button></div>';
 const el=id=>document.getElementById(id),go=id=>document.querySelector('#tabs button[data-tab="'+id+'"]')?.click();
 const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(_){return null}};
 const farm=()=>window.PetlingsFarms.current;
 let worker=null,timer=null,job=null,lastData=null,lastKey='',state=null,paintKey='',planPaintKey='',pendingInstall=null;
 function stop(){if(worker)worker.terminate();worker=null;clearTimeout(timer);timer=null;job=null;}
 function snapshotKey(){return JSON.stringify([farm(),data.inventory,data.animals.map(a=>[a.id,a.tier,a.discovered]),data.recipes]);}
 function progress(){const catalog=window.PetlingsFarms.catalog;if(!catalog||!remoteReady||changingFarm)return '<p class="muted">Loading collection progress…</p>';
  return Object.keys(names).map(f=>{const ids=catalog[f]||[],saved=read(keys[f]),known=f===farm()?data.animals.filter(a=>a.discovered).length:ids.filter(id=>saved?.discovered?.[id]===true).length,total=f==='space'?12:ids.length,pct=total?Math.min(100,100*known/total):0;
   return '<button type="button" class="secondary home-farm-card'+(f===farm()?' home-farm-active':'')+'" data-home-farm="'+f+'"><strong>'+names[f]+'</strong><span>'+known+' / '+total+' discovered</span><span class="home-meter"><span style="width:'+pct+'%"></span></span><span class="small">'+(total?pct.toFixed(1)+'%':'Not populated yet')+'</span></button>';}).join('');}
 function paint(){if(home.hidden)return;
  const p=progress();if(el('homeProgress').innerHTML!==p)el('homeProgress').innerHTML=p;
  const plan=window.PetlingsGuided?.summary;el('homePlanPanel').hidden=!plan||farm()==='space';
  const planKey=JSON.stringify([plan,window.PetlingsSpoilers?.enabled,plan?.target?animal(plan.target)?.discovered:(plan?.parents||[]).map(id=>animal(id)?.discovered)]);if(plan&&planKey!==planPaintKey){planPaintKey=planKey;const title=plan.target?PetlingsArt.pet(plan.target,'tile'):PetlingsArt.combo(plan.parents||[]);el('homePlan').innerHTML='<div class="home-recommend-row">'+title+'<div><strong>'+(plan.remaining===null?'Saved goal — recalculate to resume':plan.remaining+' preparation merges remaining')+' </strong><p class="muted small">'+(plan.missing===null?'':plan.missing+' additional Tier 1 pets at last calculation. ')+(plan.stale?'Inventory changed or checklist needs rebuilding. Recalculate before continuing.':'Checklist saved for this farm.')+'</p></div></div>';}
  const panel=el('homeRecommendationPanel'),out=el('homeRecommendation'),start=el('homeStart');panel.hidden=farm()==='space';if(panel.hidden)return;
  const key=JSON.stringify([state,window.PetlingsSpoilers?.enabled,remoteReady,changingFarm]);if(key===paintKey)return;paintKey=key;
  start.hidden=true;
  if(!remoteReady||changingFarm){out.textContent='Waiting for this farm to load…';return;}
  if(!state){out.textContent='Finding a merge path using your inventory…';return;}
  const {best,checked=0,total=0,failed=0,done,limited,error}=state;
  if(error){out.textContent=error;return;}
  const note=done?(limited?'Time limit reached; '+checked+' of '+total+' candidates checked.':checked+' candidates ranked.'):'Quick ranking complete; refining top options…';
  if(!best){out.innerHTML='<p class="muted">'+(done?(limited?'No merge path found before the time limit.':'No merge path found for an undiscovered animal.'):'Calculating…')+'</p><p class="muted small">'+note+'</p>';return;}
  out.innerHTML='<div class="home-recommend-row">'+PetlingsArt.pet(best.id,'tile')+'<div><strong>Tier '+Number(animal(best.id)?.tier||0)+'</strong><p>'+best.missing+' additional Tier 1 pets · '+best.merges+' merges</p></div></div><p class="muted small">'+note+(failed?' '+failed+' had no complete path or reached the search limit.':'')+' Bounded planner estimates, not a guaranteed optimum.</p>';
  start.hidden=!done;
 }
 function refresh(force=false){if(home.hidden)return;
  if(!remoteReady||changingFarm||farm()==='space'){stop();state=null;lastData=null;lastKey='';paint();return;}
  const key=snapshotKey();if(!force&&lastData===data&&key===lastKey){paint();return;}
  stop();lastData=data;lastKey=key;state=null;paintKey='';paint();
  if(!window.Worker){state={error:'Background calculation is not supported in this browser. Use Discover to find a merge path.'};paint();return;}
  const token={};job=token;
  try{worker=new Worker('assets/home-recommendation-worker.js?v=rankfast1');worker.onmessage=e=>{if(job!==token||lastData!==data||lastKey!==snapshotKey())return;state=e.data;if(state.done)stop();paint();};worker.onerror=()=>{if(job!==token)return;stop();state={error:'Could not calculate the recommendation. Try refreshing.'};paint();};
   worker.postMessage({animals:data.animals.map(({id,tier,discovered,name})=>({id,tier,discovered,name})),recipes:data.recipes,inventory:data.inventory});
   timer=setTimeout(()=>{if(job!==token)return;state={total:data.animals.filter(a=>!a.discovered&&a.tier>1).length,...(state||{}),done:true,limited:true};stop();paint();},8000);
  }catch(_){stop();state={error:'Could not start background calculation.'};paint();}
 }
 home.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.homeGo)go(b.dataset.homeGo);if(b.dataset.homeFarm&&b.dataset.homeFarm!==farm()){const select=el('petlingsFarmSelect');if(select&&!select.disabled){select.value=b.dataset.homeFarm;select.dispatchEvent(new Event('change'));}}});
 el('homeResume').onclick=()=>window.PetlingsGuided.resume();
 el('homeRefresh').onclick=()=>refresh(true);
 el('homeStart').onclick=()=>{if(!state?.done||!state.best||lastData!==data||lastKey!==snapshotKey()){refresh(true);return;}window.PetlingsGuided.openAnimal(state.best.id);};
 const previousRender=renderAll;renderAll=function(...args){const result=previousRender.apply(this,args);if(!home.hidden)refresh();return result;};
 document.querySelector('#tabs [data-tab="home"]')?.addEventListener('click',()=>refresh());
 document.getElementById('tabs')?.addEventListener('click',()=>{if(home.hidden&&worker){stop();lastData=null;}});
 document.addEventListener('petlings:farm-changed',()=>{stop();lastData=null;refresh();});
 document.addEventListener('petlings:spoilers-changed',()=>{paintKey='';paint();});
 document.addEventListener('petlings:artwork-changed',()=>{paintKey='';planPaintKey='';paint();});
 // Inventory edits do not always call renderAll. Recheck only while Home is visible.
 setInterval(()=>{if(home.hidden){if(worker){stop();lastData=null;}return;}refresh();},1000);
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pendingInstall=e;el('homeInstallButton').hidden=false;});
 el('homeInstallButton').onclick=async()=>{if(!pendingInstall)return;const p=pendingInstall;pendingInstall=null;el('homeInstallButton').hidden=true;try{await p.prompt();}catch(_){}};
 window.addEventListener('appinstalled',()=>{el('homeInstallButton').hidden=true;el('homeInstallText').textContent='Petlings is installed. Internet is still needed for shared data and sync.';});
 if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)el('homeInstallText').textContent='You are using the installed app. Internet is needed for shared data and sync.';
 else if(/iPhone|iPad|iPod/.test(navigator.userAgent))el('homeInstallText').textContent='On iPhone or iPad, open in Safari, tap Share, then Add to Home Screen. Internet is needed for shared data and sync.';
 if('serviceWorker' in navigator){navigator.serviceWorker.register('./sw.js').then(reg=>{const show=()=>{el('homeUpdate').hidden=!reg.waiting;};show();reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',show));let reload=false;el('homeUpdate').onclick=()=>{if(!reg.waiting||!confirm('Reload to update? Your saved merge checklist and inventory will be kept.'))return;reload=true;reg.waiting.postMessage({type:'SKIP_WAITING'});};navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reload)location.reload();});}).catch(()=>{});}
 refresh();
})();
