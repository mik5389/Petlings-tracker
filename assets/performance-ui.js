/* Local-only render scheduling. No network calls, inventory writes or planner changes. */
(function(){'use strict';
 const tabs=['animals','recipes','inventory','planner','discover','home','about','backup','analytics'];
 const dirty=new Set(tabs), samples=[];let painting=0;
 const visible=id=>{const node=document.getElementById(id);return !!node&&!node.hidden;};
 const active=()=>tabs.find(visible);
 function invalidate(){for(const id of tabs)dirty.add(id);}
 function guard(id,fn){return function(...args){if(!visible(id)){if(!painting)dirty.add(id);return;}return fn.apply(this,args);};}
 renderAnimals=guard('animals',renderAnimals);
 renderRecipes=guard('recipes',renderRecipes);
 renderInventory=guard('inventory',renderInventory);
 renderInventoryCombos=guard('inventory',renderInventoryCombos);
 const originalSave=personalSave;
 personalSave=function(...args){invalidate();return originalSave.apply(this,args);};
 const originalRender=renderAll;
 function paint(){const id=active();painting++;try{const result=originalRender();if(id&&visible(id))dirty.delete(id);return result;}finally{painting--;}}
 renderAll=function(){invalidate();return paint();};
 // Discover may have cancelled an in-progress ranking when it was hidden.
 // Its existing ranking cache makes revisiting a completed result inexpensive.
 function navigate(id){if(dirty.has(id)||id==='discover')return paint();}
 window.PetlingsPerformance={navigate,invalidate};
 for(const event of ['petlings:farm-changed','petlings:artwork-changed','petlings:spoilers-changed','petlings:inventory-reset'])document.addEventListener(event,invalidate);
 // Timing is local to this browser session and only displayed to administrators.
 const analytics=document.getElementById('analytics');
 if(!analytics)return;
 const panel=document.createElement('div');panel.className='panel';panel.id='petlingsLocalPerformance';
 panel.innerHTML='<h2>Local tab performance</h2><p class="muted small">Approximate click-to-paint time on this device only. Not uploaded or included in visitor analytics. Excludes later background calculations and image downloads.</p><div id="petlingsPerfRows"></div><button type="button" class="secondary" id="petlingsPerfClear">Clear timings</button>';
 analytics.append(panel);
 const out=panel.querySelector('#petlingsPerfRows');
 function show(){panel.hidden=typeof isAdmin==='undefined'||!isAdmin;if(panel.hidden)return;out.replaceChildren();if(!samples.length){out.textContent='Switch tabs to collect local timings.';return;}for(const s of samples.slice().reverse()){const row=document.createElement('div');row.className='item';const label=document.createElement('span'),value=document.createElement('strong');label.textContent=s.tab;value.textContent=s.ms+' ms';row.append(label,value);out.append(row);}}
 panel.querySelector('#petlingsPerfClear').onclick=()=>{samples.length=0;show();};
 document.getElementById('tabs').addEventListener('click',event=>{const tab=event.target.closest('button[data-tab]');if(!tab||!isAdmin)return;const start=performance.now(),id=tab.dataset.tab;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!isAdmin||document.hidden)return;samples.push({tab:id,ms:Math.round(performance.now()-start)});if(samples.length>20)samples.shift();if(visible('analytics'))show();}));},true);
 show();
})();
