// Unified breeding planner and step-by-step inventory updates.
(function(){
'use strict';
const planner=document.getElementById('planner');
if(!planner||!window.PetlingsGuidedEngine||!window.PetlingsQuickMerge)return;
// Preserve legacy tools in source for compatibility, but remove their duplicate panels from the interface.
// Keep legacy DOM nodes for core renderAll() compatibility; hide redundant interfaces.
for(const oldPanel of planner.querySelectorAll(':scope > .panel'))oldPanel.hidden=true;
const inventory=document.getElementById('inventory');
const inventoryPanels=inventory.querySelectorAll(':scope > .panel');
if(inventoryPanels[2])inventoryPanels[2].hidden=true;
const quick=document.getElementById('quickMergePanel');if(quick)quick.hidden=true;
const panel=document.createElement('div');panel.className='panel';panel.id='guidedPlanner';
panel.innerHTML=`<h2>Breeding Planner</h2><p class="muted">One plan, two ways to calculate. Follow the highlighted step while playing; complete merges here to update your personal inventory.</p>
<div class="fields"><div><label for="guidedMode">Calculate using</label><select id="guidedMode"><option value="inventory">My current inventory</option><option value="scratch">From scratch (Tier 1)</option></select></div><div><label for="guidedType">Plan for</label><select id="guidedType"><option value="animal">An animal</option><option value="combination">An experimental combination</option></select></div></div>
<div id="guidedAnimalFields"><div class="fields"><div><label for="guidedSearch">Target animal</label><input id="guidedSearch" type="search" autocomplete="off" placeholder="Type an animal name…" role="combobox" aria-expanded="false"><div id="guidedSuggestions" class="guided-suggestions" hidden></div></div><div><label for="guidedQty">Quantity</label><input id="guidedQty" type="number" min="1" max="10" value="1"></div></div></div>
<div id="guidedCombinationFields" hidden><p class="muted">Choose same-tier parents. Documented combinations use their known result. For undocumented combinations, identify the animal you receive.</p><div class="fields"><div><label for="guidedParentTier">Parent tier</label><select id="guidedParentTier"></select></div><div><label for="guidedParents">Parents</label><div id="guidedParents"></div></div></div></div>
<div class="inline"><button type="button" id="guidedCalculate">Build breeding plan</button><button type="button" class="secondary" id="guidedRecalculate">Recalculate using latest inventory</button><button type="button" class="secondary" id="guidedClear">Clear plan</button></div>
<div id="guidedOutput" aria-live="polite"></div>`;
planner.prepend(panel);
const guidedStyle=document.createElement('style');
guidedStyle.textContent='.guided-step-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.guided-step-actions button{font-size:.9rem}.guided-step-actions p{flex-basis:100%;margin:0}.guided-finish{margin-top:18px;padding-top:14px;border-top:1px solid #f1d5e3}.guided-finish button:disabled{opacity:.45;cursor:not-allowed}.guided-step.current{outline:2px solid #d94f91;outline-offset:-2px}';
document.head.append(guidedStyle);
const el=id=>document.getElementById(id);
const search=el('guidedSearch'),suggestions=el('guidedSuggestions'),tier=el('guidedParentTier');
let selected='',matches=[],active=-1,current=null,index=0,history=[],requestForPlan=null,planFarm=null,finalChoice='',finalName='',finalTier=null,saveRecipe=true,finishing=false,identifyResult=false;
const label=id=>PetlingsArt.displayName(id);
const safe=s=>esc(String(s));
let planInventory=null;
const compactPlans=new WeakMap();
function compactPlan(plan){if(!plan)return null;if(!compactPlans.has(plan))compactPlans.set(plan,{...plan,steps:plan.steps.map(s=>[s.result,...s.parents])});return compactPlans.get(plan);}
function snapshotPlan(){return requestForPlan?{v:2,farm:planFarm,request:requestForPlan,plan:compactPlan(current),index,history:history.map(h=>h.wasDiscovered===false?0:1),inventory:planInventory}:null;}
function expandHistory(steps,flags){return flags.map((flag,i)=>{const s=steps[i],delta={};for(const id of s.parents)delta[id]=(delta[id]||0)-1;delta[s.result]=(delta[s.result]||0)+1;return {delta,result:s.result,wasDiscovered:flag!==0};});}
function persist(){data.guidedPlan=snapshotPlan();if(typeof personalSave==='function')personalSave();else localStorage.setItem(KEY,JSON.stringify(data))}
function savePlan(){planInventory=inventoryFingerprint();persist();}
function restorePlan(event){
 if(finishing&&!event?.force)return;
 const saved=data.guidedPlan;discardPlan();selected='';search.value='';suggestions.hidden=true;
 if(!saved||saved.v!==2||saved.farm!==currentFarm()||currentFarm()==='space'||!saved.request)return;
 const req=saved.request;if(!['animal','combination'].includes(req.type))return;const ids=req.type==='combination'?req.parents:[req.target];
 if(!Array.isArray(ids)||!ids.length||ids.some(id=>!animal(id)))return;
 requestForPlan=req;planFarm=saved.farm;planInventory=saved.inventory||null;
 el('guidedMode').value=saved.plan?.mode||'inventory';el('guidedType').value=req.type;el('guidedType').dispatchEvent(new Event('change'));
 if(req.type==='animal'){choose(req.target);el('guidedQty').value=String(req.quantity||1);}else{fillTiers();tier.value=String(animal(ids[0]).tier);fillParents(ids);}
 const packed=saved.plan;const plan=packed&&Array.isArray(packed.steps)&&packed.steps.every(s=>Array.isArray(s)&&s.length>=3)?{...packed,steps:packed.steps.map(([result,...parents])=>({result,parents}))}:null;
 if(plan&&Array.isArray(plan.steps)&&Array.isArray(plan.missing)&&Number.isInteger(saved.index)&&saved.index>=0&&saved.index<=plan.steps.length){
  const known=new Set(data.recipes.map(r=>comboKey(r.parents)+'>'+r.result));
  if(plan.steps.every(s=>animal(s.result)&&s.parents.every(id=>animal(id)))&&plan.steps.slice(saved.index).every(s=>known.has(comboKey(s.parents)+'>'+s.result))&&plan.missing.every(m=>animal(m.id))){current=plan;index=saved.index;history=Array.isArray(saved.history)&&saved.history.length===index?expandHistory(plan.steps,saved.history):[];}
 }
 if(!planner.hidden)drawSaved();
}
function drawSaved(){if(current)draw();else if(requestForPlan)el('guidedOutput').innerHTML='<p class="notice">Saved goal restored. Recalculate using latest inventory to rebuild the checklist.</p>';}

function syncInventory(){renderInventory();renderInventoryCombos();}
function choose(id){selected=id;search.value=label(id);suggestions.hidden=true;search.setAttribute('aria-expanded','false')}
function showSuggestions(){const q=search.value.trim().toLowerCase();matches=data.animals.filter(a=>PetlingsArt.visible(a)&&a.name.toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,45);active=-1;suggestions.replaceChildren();matches.forEach((a,i)=>{const b=document.createElement('button');b.type='button';b.innerHTML=PetlingsArt.suggestion(a.id,'(Tier '+a.tier+')');b.addEventListener('pointerdown',e=>e.preventDefault());b.addEventListener('click',()=>choose(a.id));suggestions.append(b)});suggestions.hidden=!matches.length;search.setAttribute('aria-expanded',String(!suggestions.hidden))}
search.addEventListener('input',()=>{selected='';showSuggestions()});search.addEventListener('focus',()=>{search.select();showSuggestions()});search.addEventListener('blur',()=>setTimeout(()=>suggestions.hidden=true,160));
search.addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key))return;e.preventDefault();if(e.key==='Escape'){suggestions.hidden=true;return}if(suggestions.hidden)showSuggestions();if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!matches.length)return;active=e.key==='ArrowDown'?(active+1)%matches.length:(active<0?matches.length-1:(active-1+matches.length)%matches.length);Array.from(suggestions.children).forEach((b,i)=>b.classList.toggle('active',i===active));suggestions.children[active]?.scrollIntoView({block:'nearest'})}else if(matches.length)choose(matches[active<0?0:active].id)});
function fillTiers(){const old=tier.value;tier.innerHTML=Array.from({length:9},(_,i)=>'<option value="'+(i+1)+'">Tier '+(i+1)+' → '+(i+2)+'</option>').join('');if(old)tier.value=old;fillParents()}
function fillParents(requested){const t=Number(tier.value||1),n=t>=7?3:2;const box=el('guidedParents');const previous=Array.isArray(requested)?requested:Array.from(box.querySelectorAll('select')).map(s=>s.value);const arr=tierAnimals(t).filter(a=>PetlingsArt.visible(a)||previous.includes(a.id));box.innerHTML=Array.from({length:n},(_,i)=>'<select class="guided-parent" aria-label="Parent '+(i+1)+'">'+arr.map(a=>'<option value="'+safe(a.id)+'">'+safe(label(a.id))+'</option>').join('')+'</select>').join('');box.querySelectorAll('select').forEach((s,i)=>{if(previous[i]&&arr.some(a=>a.id===previous[i]))s.value=previous[i]})}
tier.addEventListener('change',fillParents);
el('guidedType').addEventListener('change',()=>{const experimental=el('guidedType').value==='combination';el('guidedAnimalFields').hidden=experimental;el('guidedCombinationFields').hidden=!experimental});
// Revert only the inventory changes caused by a guided merge. Other manual
// adjustments (including newly hatched animals) are preserved.
function reverseMerge(inv,entry){
  const next={...inv};
  const delta=entry.delta;
  for(const [id,change] of Object.entries(delta)){
    const updated=Number(next[id]||0)-change;
    if(!Number.isFinite(updated)||updated<0)return null;
    next[id]=updated;
  }
  return next;
}
function reverseHistory(inv){
  let next={...inv};
  for(let i=history.length-1;i>=0;i--){
    next=reverseMerge(next,history[i]);
    if(!next)return null;
  }
  return next;
}
let showFullChecklist=false;
function discardPlan(){planInventory=null;showFullChecklist=false;current=null;index=0;history=[];requestForPlan=null;planFarm=null;finalChoice='';finalName='';finalTier=null;saveRecipe=true;identifyResult=false;el('guidedOutput').replaceChildren()}
function currentFarm(){return window.PetlingsFarms?.current||'main'}
function planIsReady(){return current&&planFarm===currentFarm()&&remoteReady&&!changingFarm}
function showMessage(text){const message=el('guidedMessage');if(message)message.textContent=text;else toast(text)}
document.addEventListener('petlings:inventory-reset',()=>{discardPlan();data.guidedPlan=null;});
document.addEventListener('petlings:farm-changed',restorePlan);
document.addEventListener('petlings:progress-loaded',restorePlan);
function clearPlan(){
  if(finishing)return;
  if(!current){discardPlan();persist();return;}
  if(!planIsReady()){toast('Wait for this farm to finish loading.');return;}
  if(!confirm('Clear this breeding plan and reverse its recorded merges? Animals hatched or added separately will be kept.'))return;
  const restored=reverseHistory(data.inventory);
  if(!restored){
    alert('Some animals produced by this plan are no longer in inventory. The plan cannot safely undo all merges. Nothing was changed.');
    return;
  }
  const undoBefore=window.PetlingsUndo?.capture();data.inventory=restored;discardPlan();persist();syncInventory();window.PetlingsUndo?.commit(undoBefore,'Plan cleared and merges reversed');toast('Plan cleared. Guided merges reversed; other inventory changes kept.');
}
el('guidedClear').addEventListener('click',clearPlan);
function makeRequest(){if(el('guidedType').value==='combination')return {type:'combination',parents:[...document.querySelectorAll('.guided-parent')].map(s=>s.value)};return {type:'animal',target:selected,quantity:Number(el('guidedQty').value)}}
function calculate(request,analyticsReason='plan_started'){
  if(finishing)return;
  if(!remoteReady||changingFarm){toast('Wait for this farm to finish loading.');return;}
  // Recalculation always uses CURRENT quantities. Do not restore the starting
  // snapshot: that would discard animals hatched while following the plan.
  if(current&&history.length&&!confirm('Recalculate from your current inventory? Completed merges and newly hatched animals will be kept. The old checklist and its Undo history will be replaced.'))return;
  const analyticsStart=typeof performance!=='undefined'?performance.now():0;
  const result=PetlingsGuidedEngine.plan(data.animals,data.recipes,data.inventory,request,el('guidedMode').value);
  if(typeof performance!=='undefined')window.PetlingsAdvancedAnalytics?.measure('plan',performance.now()-analyticsStart);
  if(result.error){el('guidedOutput').innerHTML='<p class="notice">'+safe(result.error)+'</p>';return;}
  discardPlan();current=result;requestForPlan={...request};planFarm=currentFarm();savePlan();window.PetlingsAdvancedAnalytics?.record(analyticsReason);draw();
}
el('guidedCalculate').addEventListener('click',()=>calculate(makeRequest()));
el('guidedRecalculate').addEventListener('click',()=>calculate(requestForPlan||makeRequest(),'plan_recalculated'));
function draw(){const out=el('guidedOutput');if(!current||finishing)return;const steps=current.steps,done=index===steps.length;const missing=current.missing.map(m=>m.count+' × '+label(m.id));let html='<div class="guided-summary"><strong>'+index+' / '+steps.length+' preparation merges completed</strong><p class="muted">'+(current.mode==='scratch'?'From scratch':'Using your inventory at calculation time')+' · '+steps.length+' known merges</p>'+(missing.length?'<p class="notice"><strong>Additional Tier 1 animals needed:</strong> '+current.missing.map(m=>m.count+' × '+PetlingsArt.pet(m.id)).join(', ')+'. Add these to your inventory before completing dependent steps.</p>':'<p class="muted">No additional Tier 1 animals needed for the calculated path.</p>')+'</div>';
if(planInventory!==null&&planInventory!==inventoryFingerprint())html+='<p class="notice">Inventory has changed since this checklist was saved. Recalculate using latest inventory for a fresh route, or continue if you have the required parents.</p>';
html+='<div class="guided-progress"><div style="width:'+(steps.length?Math.round(index/steps.length*100):100)+'%"></div></div>';
const compact=steps.length>60&&!showFullChecklist,first=compact?Math.max(0,index-10):0,last=compact?Math.min(steps.length,index+50):steps.length;
if(steps.length>60)html+='<div class="inline"><span class="muted small">'+(compact?'Showing steps '+(first+1)+'–'+last+' of '+steps.length:'Showing all '+steps.length+' steps')+'</span><button id="guidedToggleChecklist" type="button" class="secondary">'+(compact?'Show full checklist':'Show nearby steps')+'</button></div>';
html+='<div class="guided-steps">';
steps.slice(first,last).forEach((s,j)=>{const i=first+j;const state=i<index?'done':i===index?'current':'upcoming';html+='<div class="guided-step '+state+'"><span class="guided-step-number">'+(i+1)+'.</span><div><strong>'+PetlingsArt.combo(s.parents,s.result)+'</strong><div class="muted small">'+(state==='done'?'Completed':state==='current'?'Current merge':'Coming up')+'</div>'+(state==='current'?'<div class="guided-step-actions"><button id="guidedNext" type="button">'+(i===steps.length-1&&!current.experiment?'Complete merge &amp; finish plan':'Complete merge &amp; next step →')+'</button><button id="guidedDifferent" type="button" class="secondary">Different result</button><button id="guidedUndo" type="button" class="secondary" '+(!history.length?'disabled':'')+'>Undo last merge</button><p id="guidedMessage" class="muted small" aria-live="polite"></p></div>':'')+'</div></div>'});html+='</div>';
if(current.experiment){
  const parents=current.experiment.parents,parentTier=animal(parents[0])?.tier;
  const known=knownFinal(parents);
  html+='<div class="notice"><strong>Final merge:</strong> '+PetlingsArt.combo(parents,known?.result||'__undocumented__');
  if(done&&!known&&!identifyResult&&!window.PetlingsSpoilers?.enabled){
    html+='<p class="muted small">This combination is undocumented. Perform it in the game before identifying the result.</p><button type="button" id="guidedIdentifyResult" class="secondary">I have merged — identify result</button>';
  }
  if(done&&!known&&(identifyResult||window.PetlingsSpoilers?.enabled)){
    const candidates=data.animals.filter(a=>validResultTier(a.tier,parentTier)).sort((a,b)=>a.tier-b.tier||a.name.localeCompare(b.name));
    if(finalChoice==='__unknown__'&&!isAdmin)finalChoice='';
    if(finalChoice&&finalChoice!=='__unknown__'&&!candidates.some(a=>a.id===finalChoice))finalChoice='';
    html+='<div style="margin-top:10px"><label for="guidedFinalResult">Animal received in the game</label><select id="guidedFinalResult"><option value="">Choose the result…</option>'+candidates.filter(a=>PetlingsArt.visible(a)||a.id===finalChoice).map(a=>'<option value="'+safe(a.id)+'"'+(finalChoice===a.id?' selected':'')+'>'+safe(a.name)+' (Tier '+a.tier+')</option>').join('')+(isAdmin?'<option value="__unknown__"'+(finalChoice==='__unknown__'?' selected':'')+'>Add new animal to encyclopedia (admin)</option>':'')+'</select></div>';
    if(!window.PetlingsSpoilers?.enabled)html+='<div class="inline" style="margin-top:8px"><input id="guidedActualName" type="text" autocomplete="off" placeholder="Exact name of the animal received" style="width:auto;flex:1;min-width:140px"><button type="button" id="guidedUseActualName" class="secondary">Use this animal</button></div><p class="muted small">Enter the name you saw in the game to avoid revealing other undiscovered species.</p>';
    if(isAdmin&&finalChoice==='__unknown__'){
      if(!validResultTier(finalTier,parentTier))finalTier=parentTier+1;
      html+='<div style="margin-top:10px"><label for="guidedNewAnimalName">New animal name</label><input id="guidedNewAnimalName" type="text" autocomplete="off" value="'+safe(finalName)+'" placeholder="Enter the animal name"><p class="muted small">'+safe(farmName(currentFarm()))+' · Tier '+finalTier+'</p>';
      if(parentTier===1)html+='<label for="guidedNewAnimalTier">Actual result tier</label><select id="guidedNewAnimalTier"><option value="2"'+(finalTier===2?' selected':'')+'>Tier 2 (normal)</option><option value="3"'+(finalTier===3?' selected':'')+'>Tier 3 (bonus)</option></select>';
      html+='</div>';
    }
    const chosenTier=finalChoice==='__unknown__'?finalTier:animal(finalChoice)?.tier;
    if(isAdmin&&finalChoice){
      if(chosenTier===parentTier+1)html+='<label class="inline" style="margin-top:10px"><input class="check" type="checkbox" id="guidedSaveRecipe" '+(saveRecipe?'checked':'')+'> Save this combination as a confirmed recipe</label>';
      else html+='<p class="muted small">Bonus Tier 3 results can be recorded in your inventory, but cannot be saved as a normal Tier 2 recipe.</p>';
    }
    html+='<p class="muted small">Completing the merge removes these parents, adds the actual result and marks it discovered.'+(isAdmin?' New species are saved to the shared encyclopedia first.':'')+'</p>';
  }
  html+='</div>';
}
if(done){
  const documented=current.experiment&&knownFinal(current.experiment.parents);
  html+='<p class="notice">'+(current.experiment?'All preparation merges are complete. Perform the final merge in the game, then record it here.':'You already have the requested target quantity. Complete the plan to mark it discovered.')+'</p><div class="guided-step-actions"><button id="guidedUndo" type="button" class="secondary" '+(!history.length?'disabled':'')+'>Undo last merge</button><p id="guidedMessage" class="muted small" aria-live="polite"></p></div>';
  html+='<div class="guided-finish">'+(documented?'<button id="guidedDifferent" type="button" class="secondary">Different result</button> ':'')+'<button id="guidedFinish" type="button" '+(current.experiment&&!documented&&(!finalChoice||(finalChoice==='__unknown__'&&!finalName.trim()))?'disabled':'')+'>'+(current.experiment?(finalChoice==='__unknown__'&&!documented?'Add animal &amp; complete merge':'Complete merge &amp; finish plan'):'Complete plan')+'</button></div>';
}
html+='<p class="muted small">Completing keeps your inventory changes. Clear Plan reverses only guided merges and keeps separately hatched animals. Recalculate starts a new checklist from current inventory.</p>';
out.innerHTML=html;
if(el('guidedToggleChecklist'))el('guidedToggleChecklist').onclick=()=>{showFullChecklist=!showFullChecklist;draw();};
if(el('guidedIdentifyResult'))el('guidedIdentifyResult').onclick=()=>{identifyResult=true;draw();};
if(el('guidedNext'))el('guidedNext').onclick=complete;
if(el('guidedDifferent'))el('guidedDifferent').onclick=openDifferent;
if(el('guidedUndo'))el('guidedUndo').onclick=undo;
if(el('guidedFinish'))el('guidedFinish').onclick=finishPlan;
if(el('guidedUseActualName'))el('guidedUseActualName').onclick=()=>{const text=el('guidedActualName').value.trim().toLowerCase();const t=animal(current.experiment.parents[0])?.tier;const a=data.animals.find(a=>validResultTier(a.tier,t)&&a.name.toLowerCase()===text);if(!a){showMessage('No exact matching animal in this farm and result tier.'+(isAdmin?' Use Add new animal if needed.':''));return;}finalChoice=a.id;saveRecipe=true;draw();};
if(el('guidedActualName'))el('guidedActualName').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el('guidedUseActualName').click();}};
if(el('guidedFinalResult'))el('guidedFinalResult').onchange=e=>{finalChoice=e.target.value;saveRecipe=true;draw();};
if(el('guidedNewAnimalName'))el('guidedNewAnimalName').oninput=e=>{finalName=e.target.value;el('guidedFinish').disabled=!finalName.trim();};
if(el('guidedNewAnimalTier'))el('guidedNewAnimalTier').onchange=e=>{finalTier=Number(e.target.value);draw();};
if(el('guidedSaveRecipe'))el('guidedSaveRecipe').onchange=e=>{saveRecipe=e.target.checked;};
}
function farmName(farm){return ({main:'Land Farm',sea:'Sea Farm',sky:'Sky Farm',space:'Space Farm'})[farm]||farm;}
function validResultTier(t,parentTier){return Number.isInteger(parentTier)&&parentTier>=1&&parentTier<=9&&(t===parentTier+1||(parentTier===1&&t===3));}
function knownFinal(parents){return data.recipes.find(r=>comboKey(r.parents)===comboKey(parents));}
function validateParents(parents){
  const t=animal(parents[0])?.tier;
  if(!Number.isInteger(t)||t<1||t>9||parents.length!==(t>=7?3:2)||parents.some(id=>animal(id)?.tier!==t))throw Error('The final parents are no longer valid. Recalculate the plan.');
  return t;
}
function targetResult(after){
  const result=animal(requestForPlan?.target);
  if(!result)throw Error('The target animal is no longer in this farm. Recalculate the plan.');
  const required=Math.max(1,Math.min(10,Math.floor(Number(requestForPlan.quantity)||1)));
  if(Number(after[result.id]||0)<required)throw Error('The target quantity is not in your inventory yet. Update inventory or recalculate before completing.');
  return result;
}
function commitFinish(result,after,merged=false){
  const undoBefore=window.PetlingsUndo?.capture(),before=data.inventory,wasDiscovered=result.discovered,oldPlan=snapshotPlan();
  data.inventory=after;result.discovered=true;discardPlan();
  try{persist();}catch(e){data.inventory=before;result.discovered=wasDiscovered;data.guidedPlan=oldPlan;restorePlan({force:true});throw e;}
  window.PetlingsAdvancedAnalytics?.record('plan_completed');if(merged)window.PetlingsAdvancedAnalytics?.record('merge_step');
  renderAll();window.PetlingsUndo?.commit(undoBefore,'Plan completed');
  toast(wasDiscovered?'Plan complete. Inventory updated.':'Plan complete! '+result.name+' marked discovered.');
}
// A modal prevents switching farms or editing inventory while shared writes are pending.
// Recheck the plan and inventory after every await, including cloud changes.
const pendingDialog=document.createElement('dialog');
pendingDialog.id='guidedSavePending';pendingDialog.style.cssText='width:min(420px,calc(100vw - 24px));padding:18px';
pendingDialog.innerHTML='<h2>Saving final merge</h2><p class="muted" role="status">Saving to the shared encyclopedia. Please wait…</p>';
pendingDialog.addEventListener('cancel',e=>e.preventDefault());document.body.append(pendingDialog);
function inventoryFingerprint(){return JSON.stringify(Object.entries(data.inventory).sort(([a],[b])=>a.localeCompare(b)));}
function validateRow(row,farm,tier){return row&&Number.isSafeInteger(Number(row.id))&&Number(row.id)>0&&(row.farm||'main')===farm&&Number(row.tier)===tier&&typeof row.name==='string';}
function cacheAnimal(row){
  const id=idOf(row.id),existing=animal(id);
  if(existing){if(existing.tier!==Number(row.tier)||existing.name!==row.name)throw Error('The animal changed in the shared encyclopedia. Refresh before retrying.');return existing;}
  const a={id,name:row.name,tier:Number(row.tier),artwork_path:row.artwork_path||null,discovered:false};data.animals.push(a);return a;
}
function cacheRecipe(row){
  if(!data.recipes.some(r=>String(r.dbid)===String(row.id)))data.recipes.push({dbid:row.id,result:idOf(row.result_id),parents:row.parent_ids.map(idOf)});
}
async function saveAdminResult(parents,parentTier,choice,addName,addTier,wantRecipe){
  const farm=currentFarm(),plan=current,initialData=data,initialInventory=inventoryFingerprint();
  const check=()=>{if(!planIsReady()||current!==plan||data!==initialData||currentFarm()!==farm||!isAdmin||inventoryFingerprint()!==initialInventory)throw Error('Farm, inventory, account or plan changed during saving. No parents were consumed. Refresh and review the merge before retrying.');};
  const key=comboKey(parents);
  const sameCombo=row=>(row.farm||'main')===farm&&Array.isArray(row.parent_ids)&&comboKey(row.parent_ids.map(idOf))===key;
  const readRecipe=async()=>{const rows=await query('recipes','select');check();return rows.filter(sameCombo);};
  let result=choice==='__unknown__'?null:animal(choice);
  // Check the live recipe before creating a species, avoiding an obvious conflict.
  if(wantRecipe){const rows=await readRecipe();if(rows.some(r=>!result||idOf(r.result_id)!==result.id)){
    // A previous attempt may have saved both records but lost its response. Resolve by name below.
    if(result)throw Error('This combination is already documented with a different result. Refresh shared recipes and verify the result.');
    const all=await query('animals','select');check();const match=all.find(a=>(a.farm||'main')===farm&&String(a.name).toLowerCase()===addName.toLowerCase()&&Number(a.tier)===addTier);
    if(!match||rows.some(r=>String(r.result_id)!==String(match.id)))throw Error('This combination was already documented. Refresh shared recipes and verify the result.');
  }}
  if(choice==='__unknown__'){
    const all=await query('animals','select');check();
    let row=all.find(a=>(a.farm||'main')===farm&&String(a.name).toLowerCase()===addName.toLowerCase());
    if(row&&Number(row.tier)!==addTier)throw Error('That animal name already exists in a different tier. Choose the existing animal or correct its tier.');
    if(!row){
      const inserted=await query('animals','insert',{name:addName,tier:addTier,farm});check();
      if(!Array.isArray(inserted)||inserted.length!==1)throw Error('The database did not confirm the new animal. Refresh before retrying.');row=inserted[0];
    }
    if(!validateRow(row,farm,addTier)||row.name.toLowerCase()!==addName.toLowerCase())throw Error('The database returned an unexpected animal. Refresh before retrying.');
    result=cacheAnimal(row);finalChoice=result.id; // retry with this species if recipe saving fails
  }
  if(!result||!validResultTier(result.tier,parentTier))throw Error('Choose a valid result.');
  if(wantRecipe){
    if(result.tier!==parentTier+1)throw Error('Bonus results cannot be saved as normal recipes.');
    const rows=await readRecipe();
    if(rows.some(r=>idOf(r.result_id)!==result.id))throw Error('This combination already has a different documented result. Refresh and verify it.');
    let row=rows[0];
    if(!row){
      const inserted=await query('recipes','insert',{result_id:dbId(result.id),parent_ids:sortIds(parents).map(dbId),farm});check();
      if(!Array.isArray(inserted)||inserted.length!==1)throw Error('The database did not confirm the recipe. Refresh before retrying.');row=inserted[0];
    }
    if(!sameCombo(row)||idOf(row.result_id)!==result.id||!Number.isSafeInteger(Number(row.id)))throw Error('The database returned an unexpected recipe. Refresh before retrying.');
    cacheRecipe(row);
  }
  check();return result;
}
async function finishPlan(){
  if(finishing||!planIsReady()||index!==current.steps.length)return;
  let error=null,sharedWrite=false;
  try{
    if(!current.experiment){commitFinish(targetResult(data.inventory),data.inventory);return;}
    const parents=current.experiment.parents,parentTier=validateParents(parents),known=knownFinal(parents);
    if(known){
      const result=animal(known.result);
      if(!result||result.tier!==parentTier+1)throw Error('The documented result is no longer valid. Refresh shared recipes and recalculate.');
      commitFinish(result,PetlingsQuickMerge.apply(data.inventory,parents,result.id,1),true);return;
    }
    const choice=finalChoice,addName=finalName.trim(),addTier=finalTier;
    const selectedResult=animal(choice);
    if(choice==='__unknown__'){
      if(!isAdmin)throw Error('Administrator access required to add a new species.');
      if(!addName||!validResultTier(addTier,parentTier))throw Error('Enter the new animal name and valid tier.');
    }else if(!selectedResult||!validResultTier(selectedResult.tier,parentTier))throw Error('Choose the actual result of the final merge.');
    const wantRecipe=isAdmin&&saveRecipe&&(choice==='__unknown__'?addTier:selectedResult.tier)===parentTier+1;
    // Validate quantities BEFORE making any shared database writes.
    PetlingsQuickMerge.apply(data.inventory,parents,selectedResult?.id||'__validation_only__',1);
    let result=selectedResult;
    if(choice==='__unknown__'||wantRecipe){
      if(!mustAdmin())return;
      finishing=true;sharedWrite=true;pendingDialog.showModal();
      result=await saveAdminResult(parents,parentTier,choice,addName,addTier,wantRecipe);
    }
    commitFinish(result,PetlingsQuickMerge.apply(data.inventory,parents,result.id,1),true);
  }catch(e){error=e.message||'Could not complete the merge.';}
  finally{
    if(sharedWrite){finishing=false;if(pendingDialog.open)pendingDialog.close();if(current){renderAll();draw();}}
    if(error)showMessage(error+(sharedWrite?' If the species or recipe saved before the error, it may already be in the encyclopedia; review before retrying.':'') );
  }
}
function complete(){
  if(finishing||!planIsReady()||index>=current.steps.length)return;
  const s=current.steps[index];
  try{
    const before={...data.inventory},after=PetlingsQuickMerge.apply(before,s.parents,s.result,1);
    // Known-target final step is the final inventory transaction and closes the plan.
    if(!current.experiment&&index===current.steps.length-1){commitFinish(targetResult(after),after,true);return;}
    const delta={};
    for(const id of new Set([...Object.keys(before),...Object.keys(after)])){
      const change=Number(after[id]||0)-Number(before[id]||0);
      if(change)delta[id]=change;
    }
    const undoBefore=window.PetlingsUndo?.capture(),result=animal(s.result),wasDiscovered=result?.discovered,oldFingerprint=planInventory;
    data.inventory=after;if(result)result.discovered=true;history.push({delta,result:s.result,wasDiscovered:!!wasDiscovered});index++;
    try{savePlan();}catch(e){data.inventory=before;if(result)result.discovered=wasDiscovered;history.pop();index--;planInventory=oldFingerprint;data.guidedPlan=snapshotPlan();throw e;}
    window.PetlingsAdvancedAnalytics?.record('merge_step');syncInventory();renderAnimals();renderRecipes();draw();window.PetlingsUndo?.commit(undoBefore,'Merge completed');
  }catch(e){showMessage(e.message+'. Add the required animals to inventory, then recalculate or try again.');}
}
// Unexpected outcomes are real inventory transactions, not edits to shared recipes.
const differentDialog=document.createElement('dialog');differentDialog.id='guidedDifferentDialog';
differentDialog.innerHTML='<form method="dialog"><h2>Record a different result</h2><p class="muted">Enter the exact name you received in the game. Other undiscovered animals stay hidden.</p><label for="guidedDifferentName">Actual animal name</label><input id="guidedDifferentName" autocomplete="off" type="text"><div id="guidedDifferentKnown"></div><div id="guidedDifferentAdmin" hidden><label class="inline"><input type="checkbox" class="check" id="guidedDifferentNew"> Add this new species to the encyclopedia (admin)</label><label for="guidedDifferentTier">Actual tier</label><select id="guidedDifferentTier"></select></div><p id="guidedDifferentError" role="status" class="muted"></p><div class="inline"><button type="button" id="guidedDifferentSave">Record result &amp; recalculate</button><button type="submit" class="secondary">Cancel</button></div></form>';
document.body.append(differentDialog);
let differentContext=null;
function openDifferent(){
  if(finishing||!planIsReady())return;
  const final=index===current.steps.length&&!!current.experiment;
  const step=final?{parents:current.experiment.parents,result:knownFinal(current.experiment.parents)?.result}:current.steps[index];
  if(!step?.result)return;
  try{const t=validateParents(step.parents);PetlingsQuickMerge.apply(data.inventory,step.parents,step.result,1);
    differentContext={plan:current,index,farm:currentFarm(),parents:[...step.parents],expected:step.result,t,final};
    el('guidedDifferentName').value='';el('guidedDifferentError').textContent='';el('guidedDifferentNew').checked=false;el('guidedDifferentAdmin').hidden=!isAdmin;
    el('guidedDifferentTier').innerHTML='<option value="'+(t+1)+'">Tier '+(t+1)+'</option>'+(t===1?'<option value="3">Tier 3 (bonus)</option>':'');
    el('guidedDifferentKnown').innerHTML='<label for="guidedDifferentSelect">Or choose a visible animal</label><select id="guidedDifferentSelect"><option value="">Choose…</option>'+data.animals.filter(a=>validResultTier(a.tier,t)&&PetlingsArt.visible(a)).sort((a,b)=>a.name.localeCompare(b.name)).map(a=>'<option value="'+safe(a.id)+'">'+safe(a.name)+'</option>').join('')+'</select>';
    el('guidedDifferentSelect').onchange=e=>{const a=animal(e.target.value);if(a)el('guidedDifferentName').value=a.name;};
    el('guidedDifferentSave').textContent=final?'Record result & finish plan':'Record result & recalculate';differentDialog.showModal();
  }catch(e){showMessage(e.message);}
}
differentDialog.addEventListener('cancel',e=>{if(finishing)e.preventDefault();});
async function recordDifferent(){
  const c=differentContext;if(finishing||!c||!planIsReady()||current!==c.plan||index!==c.index||currentFarm()!==c.farm)return;
  const error=el('guidedDifferentError'),text=el('guidedDifferentName').value.trim();let shared=false;
  try{
    if(!text)throw Error('Enter the exact name of the animal you received.');
    let result=data.animals.find(a=>a.name.toLowerCase()===text.toLowerCase()&&validResultTier(a.tier,c.t));
    PetlingsQuickMerge.apply(data.inventory,c.parents,result?.id||'__validation_only__',1);
    if(!result){
      if(!isAdmin||!el('guidedDifferentNew').checked)throw Error('No matching animal in this farm and result tier. Check the name.'+(isAdmin?' Or select Add this new species.':''));
      const actualTier=Number(el('guidedDifferentTier').value);if(!validResultTier(actualTier,c.t))throw Error('Choose the actual tier.');
      if(!mustAdmin())return;
      finishing=true;shared=true;el('guidedDifferentSave').disabled=true;
      result=await saveAdminResult(c.parents,c.t,'__unknown__',text,actualTier,false);
    }
    if(!planIsReady()||current!==c.plan||index!==c.index||currentFarm()!==c.farm)throw Error('The plan changed. No inventory was consumed.');
    const after=PetlingsQuickMerge.apply(data.inventory,c.parents,result.id,1);
    if(c.final){commitFinish(result,after,true);window.PetlingsAdvancedAnalytics?.record('different_result');differentDialog.close();return;}
    const undoBefore=window.PetlingsUndo?.capture(),before=data.inventory,was=result.discovered,request={...requestForPlan};
    data.inventory=after;result.discovered=true;const oldPlan=snapshotPlan();
    discardPlan();requestForPlan=request;planFarm=c.farm;
    try{savePlan();}catch(e){data.inventory=before;result.discovered=was;data.guidedPlan=oldPlan;restorePlan({force:true});throw e;}
    window.PetlingsAdvancedAnalytics?.record('merge_step');window.PetlingsAdvancedAnalytics?.record('different_result');
    // The actual merge and earlier real merges stay committed; do not reverse them on replan.
    el('guidedMode').value='inventory';
    differentDialog.close();finishing=false;renderAll();
    const analyticsStart=typeof performance!=='undefined'?performance.now():0;
    let next;try{next=PetlingsGuidedEngine.plan(data.animals,data.recipes,data.inventory,request,'inventory');}catch(e){next={error:e.message};}
    if(typeof performance!=='undefined')window.PetlingsAdvancedAnalytics?.measure('plan',performance.now()-analyticsStart);
    if(next.error){el('guidedOutput').innerHTML='<p class="notice">Actual result saved. Could not recalculate: '+safe(next.error)+'. Use Recalculate using latest inventory to retry.</p>';window.PetlingsUndo?.commit(undoBefore,'Different result recorded');return;}
    current=next;savePlan();window.PetlingsUndo?.commit(undoBefore,'Different result recorded');window.PetlingsAdvancedAnalytics?.record('plan_recalculated');draw();toast('Actual result recorded. Remaining plan recalculated; earlier merges kept.');
  }catch(e){error.textContent=e.message||'Could not record the result.';}
  finally{if(shared){finishing=false;el('guidedDifferentSave').disabled=false;if(current)draw();}}
}
// Delegate on the dialog so the input exists when the handler is used.
differentDialog.addEventListener('click',e=>{if(e.target.id==='guidedDifferentSave')return recordDifferent();});
differentDialog.addEventListener('submit',e=>{if(finishing)e.preventDefault();});

function undo(){
  if(finishing||!planIsReady())return;
  const last=history[history.length-1];if(!last)return;
  const restored=reverseMerge(data.inventory,last);
  if(!restored){
    const message=el('guidedMessage');
    if(message)message.textContent='Cannot undo safely: an animal produced by this merge is no longer available. No inventory changes were made.';
    return;
  }
  const undoBefore=window.PetlingsUndo?.capture(),unchanged=planInventory===inventoryFingerprint();data.inventory=restored;history.pop();index=Math.max(0,index-1);if(unchanged&&last.result&&last.wasDiscovered===false&&Number(restored[last.result]||0)===0&&animal(last.result))animal(last.result).discovered=false;savePlan();syncInventory();renderAnimals();draw();window.PetlingsUndo?.commit(undoBefore,'Guided merge reversed');
}
// Discover can open the guided planner without duplicating its calculation logic.
window.PetlingsGuided={get summary(){if(!requestForPlan||planFarm!==currentFarm()||!remoteReady||changingFarm)return null;return {target:requestForPlan?.target||null,parents:current?.experiment?.parents||requestForPlan?.parents||null,remaining:current?current.steps.length-index:null,missing:current?current.missing.reduce((n,m)=>n+m.count,0):null,mode:current?.mode||'inventory',stale:!current||planInventory!==inventoryFingerprint()};},resume(){if(requestForPlan&&planFarm===currentFarm()&&remoteReady&&!changingFarm){go();drawSaved();}},openCombination(parents){el('guidedType').value='combination';el('guidedType').dispatchEvent(new Event('change'));const t=animal(parents[0])?.tier;if(t)tier.value=String(t);fillParents(parents);document.querySelectorAll('.guided-parent').forEach((s,i)=>s.value=parents[i]||'');go();calculate({type:'combination',parents})},openAnimal(id){el('guidedMode').value='inventory';el('guidedQty').value='1';el('guidedType').value='animal';el('guidedType').dispatchEvent(new Event('change'));choose(id);go();calculate({type:'animal',target:id,quantity:1})}};
function go(){document.querySelector('#tabs button[data-tab="planner"]')?.click();panel.scrollIntoView({block:'start',behavior:'smooth'})}
// Keep the planner stable when inventory changes, but refresh tier choices after shared data loads.
const oldRender=renderAll;renderAll=function(){oldRender();if(!document.getElementById('planner').hidden){fillTiers();if(requestForPlan&&planFarm===currentFarm()&&remoteReady&&!changingFarm)drawSaved()}};fillTiers();
document.addEventListener('petlings:spoilers-changed',()=>{if(selected)search.value=label(selected);suggestions.hidden=true;search.setAttribute('aria-expanded','false');if(!window.PetlingsSpoilers.enabled){identifyResult=false;finalChoice='';finalName='';}if(current&&!finishing)draw();});
document.addEventListener('petlings:artwork-changed',()=>{if(current&&!finishing)draw()});
})();