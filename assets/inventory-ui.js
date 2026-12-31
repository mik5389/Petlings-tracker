// Petlings inventory controls: personal-only, no shared database writes.
(function(){
  'use strict';
  const section=document.getElementById('inventory');
  const list=document.getElementById('inventoryList');
  if(!section||!list)return;
  const panel=list.closest('.panel');
  const tools=document.createElement('div');
  tools.className='inventory-tools';
  tools.innerHTML=`<div class="inventory-heading"><div><strong id="inventoryOwnedCount">0 animals owned</strong><p class="muted">Only your browser's inventory changes here.</p></div><button type="button" class="danger" id="inventoryReset">Reset inventory to 0</button></div>
  <div id="inventoryTierTotals" class="inventory-tier-totals" role="group" aria-label="Inventory totals by tier"></div>
  <div class="inventory-filter-grid"><div><label for="inventorySearch">Find animal</label><input type="search" id="inventorySearch" placeholder="Start typing an animal…" autocomplete="off"></div><div><label for="inventoryTier">Tier</label><select id="inventoryTier"><option value="all">All tiers</option>${Array.from({length:10},(_,i)=>`<option value="${i+1}">Tier ${i+1}</option>`).join('')}</select></div><div><label for="inventoryDisplay">Show</label><select id="inventoryDisplay"><option value="owned">Owned only</option><option value="all">All animals</option></select></div></div>
  <p class="muted" id="inventoryHint">Search for an animal to add it, or select All animals.</p>`;
  panel.insertBefore(tools,list);
  const search=document.getElementById('inventorySearch');
  const tier=document.getElementById('inventoryTier');
  const display=document.getElementById('inventoryDisplay');
  const hint=document.getElementById('inventoryHint');
  const count=document.getElementById('inventoryOwnedCount');
  const reset=document.getElementById('inventoryReset');
  function quantity(id){return Math.max(0,Math.floor(Number(data.inventory[id])||0));}
  const farmName=()=>({main:'Land Farm',sea:'Sea Farm',space:'Space Farm',sky:'Sky Farm'}[window.PetlingsFarms?.current]||'current farm');
  const totals=document.getElementById('inventoryTierTotals');
  const palette=['#886547','#B9C1CC','#76CEF3','#C18AF4','#FFD65B','#86D6B6','#F4A0A0','#315BC9','#DC2089','#ED923F','#D10A40'];
  const ink=['#50321E','#626D7A','#087FA9','#9146BF','#99720B','#26876C','#C64440','#315BC9','#C01B78','#B86B24','#A70936'];
  function updateCount(){
    reset.textContent='Reset '+farmName()+' inventory';
    const owned=data.animals.filter(a=>quantity(a.id)>0);
    const total=owned.reduce((n,a)=>n+quantity(a.id),0);
    count.textContent=owned.length+' animal types owned · '+total+' total animals';
    const space=window.PetlingsFarms?.current==='space';
    totals.hidden=space;
    if(space){totals.innerHTML='';return;}
    const counts=Array(11).fill(0);counts[0]=total;
    for(const a of owned){const t=Number(a.tier);if(Number.isInteger(t)&&t>=1&&t<=10)counts[t]+=quantity(a.id);}
    if(!totals.children.length)totals.innerHTML=[1,2,3,4,5,6,7,8,9,10,0].map(t=>`<button type="button" data-tier-total="${t}" style="--tier-fill:${palette[t]};--tier-ink:${ink[t]};--tier-number:${[0,7,8,10].includes(t)?'#fff':'#50321e'}"><span>${t?'T'+t:'All'}</span><strong></strong></button>`).join('');
    for(const b of totals.children){const t=Number(b.dataset.tierTotal),active=tier.value===(t?String(t):'all');b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',`${t?'Tier '+t:'All tiers'}: ${counts[t]} pets`);b.querySelector('strong').textContent=counts[t].toLocaleString();}
  }
  function draw(){
    updateCount();
    const q=search.value.trim().toLocaleLowerCase();
    const space=window.PetlingsFarms?.current==='space';
    const selected=space?'all':tier.value;
    const rows=data.animals.filter(a=>(selected==='all'||a.tier===Number(selected))&&(PetlingsArt.visible(a)?a.name.toLocaleLowerCase().includes(q):q?a.name.toLocaleLowerCase()===q:true)&&(display.value==='all'||q||quantity(a.id)>0)).sort((a,b)=>(space?0:a.tier-b.tier)||a.name.localeCompare(b.name));
    hint.textContent=display.value==='owned'&&!q?'Showing animals you own. Enter the exact name of a new pet to add it without spoilers.':'Use + / − or type a quantity. Changes save automatically.';
    list.innerHTML=rows.map(a=>{const explicit=!!q&&a.name.toLocaleLowerCase()===q;const shown=PetlingsArt.visible(a)||explicit;const label=shown?a.name:'???';return `<div class="item inventory-row" data-animal-id="${esc(a.id)}"><div>${PetlingsArt.pet(a.id,'inline',!explicit||PetlingsArt.visible(a),explicit)} ${space?'':`<span class="pill">Tier ${a.tier}</span>`}</div><div class="inventory-stepper"><button type="button" class="secondary" data-step="-1" ${shown?'':'disabled'} aria-label="Remove one ${esc(label)}">−</button><input type="number" min="0" max="999999" step="1" inputmode="numeric" ${shown?'':'disabled'} value="${quantity(a.id)}" aria-label="Quantity of ${esc(label)}"><button type="button" class="secondary" data-step="1" ${shown?'':'disabled'} aria-label="Add one ${esc(label)}">+</button></div></div>`}).join('')||'<p class="muted">No matching animals. Try searching by name or selecting All animals.</p>';
  }
  // Override only the inventory list display; other inventory calculators stay intact.
  renderInventory=draw;
  const priorSet=setInventory;
  setInventory=function(id,v){
    if(!remoteReady||changingFarm||!animal(id)){toast('Wait for this farm to finish loading.');return;}
    const undoBefore=window.PetlingsUndo?.capture(),before=quantity(id);
    priorSet(id,Math.max(0,Math.min(999999,Math.floor(Number(v)||0))));
    if(quantity(id)!==before){window.PetlingsAdvancedAnalytics?.record('inventory_adjustment');window.PetlingsUndo?.commit(undoBefore,'Inventory quantity changed');}
    draw();
  };
  list.addEventListener('click',e=>{
    const button=e.target.closest('button[data-step]');
    if(!button)return;
    const row=button.closest('[data-animal-id]');
    if(!row)return;
    const id=row.dataset.animalId;
    setInventory(id,quantity(id)+Number(button.dataset.step));
  });
  list.addEventListener('change',e=>{
    if(!e.target.matches('input[type="number"]'))return;
    const row=e.target.closest('[data-animal-id]');
    if(row)setInventory(row.dataset.animalId,e.target.value);
  });
  totals.addEventListener('click',e=>{const b=e.target.closest('button[data-tier-total]');if(!b||totals.hidden)return;tier.value=b.dataset.tierTotal==='0'?'all':b.dataset.tierTotal;draw();});
  [search,tier,display].forEach(el=>el.addEventListener(el===search?'input':'change',draw));
  reset.addEventListener('click',()=>{
    if(!remoteReady||changingFarm){toast('Wait for this farm to finish loading.');return;}
    const farm=farmName();
    if(!confirm('Reset inventory quantities to 0 for '+farm+' only? Other farms, shared recipes and discoveries will be kept. Any active merge checklist for this farm will be closed. If sync is enabled, the reset will sync to your account.'))return;
    const undoBefore=window.PetlingsUndo?.capture();
    // Explicit zeros prevent old local inventory values from reappearing on reload.
    data.inventory={};
    for(const a of data.animals)data.inventory[a.id]=0;
    // Preserve tried/discovered status; use existing personal storage format.
    document.dispatchEvent(new CustomEvent('petlings:inventory-reset',{detail:{farm:window.PetlingsFarms?.current}}));
    if(typeof personalSave==='function')personalSave();
    else localStorage.setItem(KEY,JSON.stringify(data));
    window.PetlingsUndo?.commit(undoBefore,'Inventory reset');
    renderInventory();
    renderInventoryCombos();
    const summary=document.getElementById('futureSummary');
    const future=document.getElementById('futureCombos');
    if(summary)summary.textContent='Inventory reset. Calculate again to refresh plans.';
    if(future)future.innerHTML='';
    toast(farm+' inventory reset to 0. Other farms kept.');
  });
  document.addEventListener('petlings:farm-changed',()=>{search.value='';if(!section.hidden)draw();});
  draw();
})();
