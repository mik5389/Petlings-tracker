// Farm selector: one set of tools, separate farm data.
(function(){'use strict';
 const nav=document.getElementById('tabs');if(!nav||!window.PetlingsFarms)return;
 const bar=document.createElement('div');bar.className='panel';bar.id='petlingsFarmBar';
 bar.innerHTML='<label for="petlingsFarmSelect">Current farm</label><select id="petlingsFarmSelect" style="max-width:350px"><option value="main">🌿 Land Farm</option><option value="sea">🌊 Sea Farm</option><option value="space">🚀 Space Farm</option><option value="sky">☁️ Sky Farm</option></select><p class="muted small">Land, Sea, and Sky support merging. Space tracks summoned pets and inventory.</p>';
 nav.before(bar);
 const select=bar.querySelector('select');select.value=window.PetlingsFarms.current;
 let busy=false;
 select.addEventListener('change',async()=>{
   if(busy)return;busy=true;select.disabled=true;
   const previous=window.PetlingsFarms.current;
   try{await window.PetlingsFarms.switchTo(select.value)}finally{select.value=window.PetlingsFarms.current;select.disabled=false;busy=false}
   if(previous!==window.PetlingsFarms.current){
     for(const id of ['guidedOutput','guidedSteps','reverseOutput','planOutput','craftableOutput','futureCombos']){
       const node=document.getElementById(id);if(node)node.replaceChildren();
     }
   }
 });
 const animalForm=document.getElementById('animalName')?.closest('.panel');
 if(animalForm){
   const field=document.createElement('div');field.className='fields';
   field.innerHTML='<div><label for="petlingsAdminFarm">Farm for new animal</label><select id="petlingsAdminFarm"><option value="main">Land Farm</option><option value="sea">Sea Farm</option><option value="space">Space Farm</option><option value="sky">Sky Farm</option></select></div>';
   animalForm.insertBefore(field,animalForm.querySelector('.fields'));
   const adminSelect=field.querySelector('select');adminSelect.value=select.value;
   adminSelect.addEventListener('change',()=>{select.value=adminSelect.value;select.dispatchEvent(new Event('change'))});
   document.addEventListener('petlings:farm-changed',()=>{adminSelect.value=window.PetlingsFarms.current});
 }
 // Space pets are summoned, not merged: keep collection and inventory only.
 const limitedTabs=['recipes','discover','planner'];
 function applySpaceView(){
   const space=window.PetlingsFarms.current==='space';
   const tierField=document.getElementById('animalTier')?.parentElement;
   const animalFilter=document.getElementById('animalFilter');
   const inventoryTier=document.getElementById('inventoryTier');
   if(tierField)tierField.hidden=space;
   if(animalFilter)animalFilter.hidden=space;
   if(inventoryTier)inventoryTier.parentElement.hidden=space;
   const help=document.getElementById('animalName')?.closest('.panel')?.querySelector('p.muted');
   if(help)help.textContent=space?'Add summoned space pets, including ones you have not unlocked.':'Add animals you know exist, including ones you haven’t unlocked. Recipes can only use animals already listed here.';
   for(const id of limitedTabs){
     const tab=nav.querySelector('[data-tab="'+id+'"]');
     if(tab)tab.hidden=space;
   }
   const now=document.getElementById('nowCombos')?.closest('.panel');
   const future=document.getElementById('futureCombos')?.closest('.panel');
   if(now)now.hidden=space;
   if(future)future.hidden=space;
   const heading=document.getElementById('petlingsSpaceNote');
   if(heading)heading.hidden=!space;
   skyNote.hidden=window.PetlingsFarms.current!=='sky';
   const active=nav.querySelector('button.active');
   if(space && active && limitedTabs.includes(active.dataset.tab))nav.querySelector('[data-tab="animals"]')?.click();
 }
 const note=document.createElement('p');note.id='petlingsSpaceNote';note.className='muted';note.textContent='Space pets are summoned using shards. Track the species you have discovered and the quantity you own; no merge recipes apply.';
 bar.append(note);
 const skyNote=document.createElement('p');skyNote.className='muted small';skyNote.id='petlingsSkyNote';skyNote.textContent='☁️ Sky Farm is coming soon. Its collection is empty until animals and recipes are confirmed.';bar.append(skyNote);
 document.addEventListener('petlings:farm-changed',applySpaceView);
 applySpaceView();

})();
