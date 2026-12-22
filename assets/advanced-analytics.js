/* Optional, pseudonymous engagement snapshots. No account, animal, recipe, inventory or URL data. */
(function(root){'use strict';
 const KEYS=new Set(['tab_home','tab_animals','tab_recipes','tab_discover','tab_inventory','tab_planner','tab_backup','tab_about','farm_main','farm_sea','farm_space','farm_sky','plan_started','plan_recalculated','plan_completed','merge_step','different_result','discovery_marked','recommendation_opened','inventory_adjustment','quick_merge','standalone']);
 const day=ms=>new Date(ms).toISOString().slice(0,10);
 function makeSnapshot(session,now){return {session,day:day(now),active:0,activeMs:0,counts:{},dirty:true};}
 function increment(s,key,n=1){if(!KEYS.has(key)&&! /^(tab|plan|art)_timing_(n|ms)$/.test(key))return false;if(!Number.isSafeInteger(n)||n<0)return false;s.counts[key]=Math.min(key.endsWith('_ms')?86400000:100000,(s.counts[key]||0)+n);s.dirty=true;return true;}
 function timing(s,kind,ms){if(!['tab','plan','art'].includes(kind)||!Number.isFinite(ms)||ms<0)return;increment(s,kind+'_timing_n');increment(s,kind+'_timing_ms',Math.min(60000,Math.round(ms/10)*10));}
 const core={day,makeSnapshot,increment,timing};
 if(typeof module!=='undefined'&&module.exports){module.exports=core;return;}
 const CONSENT='petlings-engagement-consent-v2',TOKEN='petlings-engagement-token-v2',PENDING='petlings-engagement-delete-v2';
 const oldConsent='petlings-analytics-opt-in-v1',exclude='petlings-analytics-exclude-device-v1';
 const get=k=>{try{return localStorage.getItem(k)}catch(_){return null}};
 const put=(k,v)=>{try{localStorage.setItem(k,v);return localStorage.getItem(k)===v}catch(_){return false}};
 const del=k=>{try{localStorage.removeItem(k)}catch(_){}};
 const uuid=()=>root.crypto?.randomUUID?.();
 const ready=()=>typeof api!=='undefined'&&!!api;
 const wants=()=>!locallyDisabled&&get(CONSENT)==='yes'&&get(oldConsent)==='yes'&&get(exclude)!=='yes'&&!get(PENDING);
 let eligible=false,checking=false,snapshot=null,lastInput=Date.now(),lastTick=Date.now(),sending=false,queue=[],deleting=false,authEpoch=0,locallyDisabled=false,authIdentity=undefined,wasVisible=!document.hidden;
 const privacy=document.getElementById('analyticsPrivacy');if(!privacy)return;
 const ui=document.createElement('div');ui.innerHTML='<hr><h3>Optional audience analytics</h3><p class="muted">If you opt in, a random browser token recognizes repeat visits for up to 90 days of activity. We record coarse active time, farm and tab usage, general actions and timing totals, not your account, animal choices, inventory, IP address or precise location. We retain daily anonymous totals after 90 days. You can decline or delete your recent linked statistics here. Basic visit counts and the original optional feature counts are separate.</p><label class="inline"><input type="checkbox" class="check" id="petlingsEngagementConsent"> Share optional audience analytics</label><button type="button" class="secondary" id="petlingsEngagementForget">Turn off and delete my recent audience data</button><p class="muted small" id="petlingsEngagementStatus" aria-live="polite"></p>';
 privacy.append(ui);
 const check=ui.querySelector('input'),status=ui.querySelector('#petlingsEngagementStatus');
 function show(){check.checked=wants();check.disabled=get(oldConsent)!=='yes'||get(exclude)==='yes'||!!get(PENDING);status.textContent=get(PENDING)?'Deletion pending; tracking is off. Reconnect or press the delete button to retry.':wants()?'Audience analytics enabled for this browser.':check.disabled?'Audience analytics off. Enable optional feature analytics first if you wish to opt in.':'Audience analytics off.';}
 const prompt=document.createElement('dialog');prompt.innerHTML='<h2>Optional audience analytics</h2><p>Would you like to help us understand repeat visits and improve performance? A random browser token links your activity for up to 90 days. We collect general feature usage and approximate active time, not your animal choices or account identity. You can turn this off and delete recent linked data in Backup → Privacy &amp; Analytics.</p><div class="inline"><button type="button" id="engageYes">Yes, share audience analytics</button><button type="button" class="secondary" id="engageNo">No thanks</button></div>';document.body.append(prompt);
 function clearLocal(){snapshot=null;queue=[];lastTick=Date.now();}
 function optIn(){if(get(oldConsent)!=='yes'||get(exclude)==='yes'||get(PENDING))return;const token=get(TOKEN)||uuid();if(!token||!put(TOKEN,token)||!put(CONSENT,'yes')){status.textContent='Browser storage unavailable; tracking stays off.';return;}locallyDisabled=false;lastInput=lastTick=Date.now();if(eligible)roll(lastInput);verify();show();}
 function revoke(){locallyDisabled=true;const token=get(TOKEN);put(CONSENT,'no');if(token&&put(PENDING,token))del(TOKEN);clearLocal();show();forget();}
 async function forget(){const token=get(PENDING);if(!token||deleting||!ready())return;deleting=true;try{const r=await api.rpc('petlings_analytics_forget_v2',{p_browser:token});if(r.error)throw r.error;if(get(PENDING)===token)del(PENDING);if(get(TOKEN)===token)del(TOKEN);}catch(_){}finally{deleting=false;show();}}
 check.onchange=()=>check.checked?optIn():revoke();ui.querySelector('button').onclick=revoke;
 prompt.querySelector('#engageYes').onclick=()=>{prompt.close();optIn();};prompt.querySelector('#engageNo').onclick=()=>{put(CONSENT,'no');prompt.close();show();};prompt.addEventListener('cancel',()=>{put(CONSENT,'no');show();});
 function maybePrompt(){if(!eligible||document.hidden||get(CONSENT)||get(oldConsent)!=='yes'||get(exclude)==='yes'||get(PENDING)||document.getElementById('petlingsAnalyticsWelcome')?.open||prompt.open)return;try{prompt.showModal();}catch(_){}}
 async function verify(){if(checking||!ready()||get(oldConsent)!=='yes'||get(exclude)==='yes')return;checking=true;const epoch=authEpoch;try{const {data,error}=await api.auth.getUser();if(error&&!/session missing/i.test(error.message||''))throw error;let allowed=!data?.user;if(data?.user){const r=await api.rpc('is_petlings_admin');allowed=!r.error&&r.data===false;}if(epoch!==authEpoch)return;eligible=allowed;authIdentity=data?.user?.id||null;if(!allowed)clearLocal();else if(wants())roll(Date.now());maybePrompt();}catch(_){eligible=false;clearLocal();}finally{checking=false;if(epoch!==authEpoch)setTimeout(verify,0);}}
 const allowed=()=>eligible&&wants()&&!!get(TOKEN)&&!(typeof isAdmin!=='undefined'&&isAdmin===true);
 const currentTab=()=>document.querySelector('#tabs button.active')?.dataset.tab;
 const currentFarm=()=>root.PetlingsFarms?.current;
 function newSession(now){const id=uuid();if(!id)return null;const s=makeSnapshot(id,now);increment(s,'tab_'+currentTab());increment(s,'farm_'+currentFarm());if(root.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone)increment(s,'standalone');return s;}
 function roll(now){if(!allowed())return null;if(snapshot&&(snapshot.day!==day(now)||now-lastInput>=1800000)){if(snapshot.dirty){queue.push(snapshot);if(queue.length>4)queue.shift();}snapshot=null;}if(!snapshot&&!document.hidden&&now-lastInput<60000)snapshot=newSession(now);return snapshot;}
 function tick(now=Date.now()){const previous=lastTick,visible=wasVisible;lastTick=now;wasVisible=!document.hidden;if(!allowed()||!visible)return;const s=roll(now);if(!s||s.day!==day(previous))return;const elapsed=Math.max(0,Math.min(now,lastInput+60000)-previous);if(elapsed>0){s.activeMs=Math.min(86400000,s.activeMs+Math.min(15000,elapsed));const seconds=Math.floor(s.activeMs/1000);if(seconds!==s.active){s.active=seconds;s.dirty=true;}}}
 function record(key){if(!KEYS.has(key)||!allowed()||document.hidden)return;const now=Date.now();tick(now);lastInput=now;const s=roll(now);if(s)increment(s,key);}
 function measure(kind,ms){if(!allowed()||document.hidden)return;const s=roll(Date.now());if(s)timing(s,kind,ms);}
 root.PetlingsAdvancedAnalytics={record,measure};
 async function flush(){if(sending||!allowed()||!ready())return;tick();const token=get(TOKEN),batch=[...queue,...(snapshot?.dirty?[snapshot]:[])];if(!batch.length)return;sending=true;try{for(const s of batch){if(!allowed()||get(TOKEN)!==token)break;const counts={...s.counts},active=s.active;const r=await api.rpc('petlings_analytics_session_v2',{p_browser:token,p_session:s.session,p_day:s.day,p_active:active,p_counts:counts});if(r.error)break;if(s.active===active&&JSON.stringify(s.counts)===JSON.stringify(counts))s.dirty=false;queue=queue.filter(x=>x!==s);}}catch(_){}finally{sending=false;}}
 function input(){if(!allowed()||document.hidden)return;const now=Date.now();tick(now);lastInput=now;roll(now);}
 for(const e of ['pointerdown','keydown','touchstart','scroll'])document.addEventListener(e,input,{passive:true,capture:true});
 document.getElementById('tabs')?.addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(!b||!allowed())return;if(!KEYS.has('tab_'+b.dataset.tab))return;const t=performance.now();record('tab_'+b.dataset.tab);requestAnimationFrame(()=>requestAnimationFrame(()=>measure('tab',performance.now()-t)));},true);
 document.addEventListener('petlings:farm-changed',()=>record('farm_'+currentFarm()));
 document.addEventListener('click',e=>{if(e.target.closest('#homeStart'))record('recommendation_opened');});
 // Only aggregate resource durations; the URL is checked locally, never sent.
 if(root.PerformanceObserver)try{new PerformanceObserver(list=>{if(!allowed())return;for(const e of list.getEntries()){if(e.initiatorType==='img'&&e.name.includes('/storage/v1/object/public/petlings-animal-artwork/'))measure('art',e.duration);}}).observe({type:'resource'});}catch(_){}
 for(const id of ['analyticsConsent','analyticsExcludeDevice','petlingsAnalyticsAccept','petlingsAnalyticsBasic'])document.getElementById(id)?.addEventListener(id==='analyticsConsent'||id==='analyticsExcludeDevice'?'change':'click',()=>{if(get(oldConsent)!=='yes'||get(exclude)==='yes'){if(get(TOKEN)||get(CONSENT)==='yes')revoke();}else verify();show();});
 root.addEventListener('storage',e=>{if([CONSENT,TOKEN,PENDING,oldConsent,exclude].includes(e.key)){if(e.key===TOKEN||!wants())clearLocal();if((get(oldConsent)!=='yes'||get(exclude)==='yes')&&get(TOKEN))revoke();show();forget();}});
 if(ready())api.auth.onAuthStateChange?.((event,session)=>{const identity=session?.user?.id||null;if(event==='TOKEN_REFRESHED'||identity===authIdentity)return;authIdentity=identity;authEpoch++;eligible=false;clearLocal();setTimeout(verify,0);});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){flush();}else{lastTick=Date.now();wasVisible=true;verify();forget();}});
 root.addEventListener('pagehide',flush);root.addEventListener('online',()=>{forget();verify();});
 setInterval(()=>{tick();maybePrompt();},15000);setInterval(()=>{forget();flush();},60000);
 show();forget();verify();
})(typeof window!=='undefined'?window:globalThis);
