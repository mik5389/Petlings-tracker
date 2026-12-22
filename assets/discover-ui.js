// Personal animal-discovery checklist; shared recipe database remains read-only here.
(function () {
  'use strict';
  const mode = document.getElementById('discoveryMode');
  const tier = document.getElementById('discoverTier');
  const reveal = document.getElementById('discoveryReveal');
  const status = document.getElementById('discoveryStatus');
  const filter = document.getElementById('discoverFilter');
  const list = document.getElementById('discoverList');
  const stats = document.getElementById('discoverStats');
  const pager = document.getElementById('discoverPager');
  const markInput = document.getElementById('discoveryMarkAnimal');
  const markList = document.getElementById('discoveryAnimalNames');
  const revealKey = 'petlings-discovery-reveal-v1';
  const modeKey = 'petlings-discovery-mode-v1';
  const statusKey = 'petlings-discovery-status-v1';
  const pageSize = 60;
  let currentPage = 0;
  const section=document.getElementById('discover');
  const rankingCache=new Map();
  let job=null;
  function stopRanking(){if(job){job.worker?.terminate();clearTimeout(job.timer);job=null;}}
  function visiblePage(){return !section.hidden&&remoteReady&&!changingFarm&&window.PetlingsFarms?.current!=='space';}
  try { reveal.checked = localStorage.getItem(revealKey) === 'true'; mode.value = localStorage.getItem(modeKey) || 'animals'; status.value = localStorage.getItem(statusKey) || 'undiscovered'; } catch (_) {}
  function parentCount(parentTier) { return parentTier >= 7 ? 3 : 2; }
  function persist() { if (typeof personalSave === 'function') personalSave(); else save(); }
  function isKnownAnimal(a) { return a.discovered === true; }
  function setDiscovered(id, discovered) {
    const a = animal(id);
    if (!a || a.discovered === discovered) return;
    const undoBefore=window.PetlingsUndo?.capture();
    a.discovered = discovered;
    persist();window.PetlingsUndo?.commit(undoBefore,'Discovery status changed');
    if(discovered)window.PetlingsAdvancedAnalytics?.record('discovery_marked');
    toast(a.name + (discovered ? ' marked discovered!' : ' marked undiscovered!'));
    renderAll();
    updateMarkButton();
  }
  function makeRow(text, note, id, spoiler) {
    const row = document.createElement('div'); row.className = 'discovery-result';
    const heading = document.createElement('div'); heading.className = spoiler ? 'discovery-hidden' : '';
    heading.textContent = text; row.appendChild(heading);
    const subtitle = document.createElement('div'); subtitle.className = 'muted small'; subtitle.textContent = note; row.appendChild(subtitle);
    if (id) {
      const actions = document.createElement('div'); actions.className = 'discovery-actions';
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'secondary';
      const a = animal(id);
      btn.textContent = a?.discovered ? 'Mark undiscovered' : 'Mark discovered';
      btn.setAttribute('aria-label', btn.textContent + ': ' + (a?.name || 'animal'));
      btn.addEventListener('click', () => setDiscovered(id, !a?.discovered)); actions.appendChild(btn); row.appendChild(actions);
    }
    return row;
  }
  function updateMarkOptions() {
    const q = markInput.value.trim().toLocaleLowerCase();
    const options = data.animals.filter(a => PetlingsArt.visible(a)&&(!q || a.name.toLocaleLowerCase().includes(q)))
      .sort((a,b) => a.name.localeCompare(b.name)).slice(0,100);
    markList.replaceChildren(...options.map(a => {
      const opt = document.createElement('option'); opt.value = a.name; return opt;
    }));
  }
  function rankingKey(kind, extra) {
    return JSON.stringify([window.PetlingsFarms?.current,kind,extra,data.inventory,data.recipes,data.animals.map(a=>[a.id,a.name,a.tier,a.discovered]),data.tried]);
  }
  const rankCompare=(a,b)=>PetlingsRanking.compare(a,b)||a.sortName.localeCompare(b.sortName);
  function calculateRanked(key,items,groups,decorate,finished) {
    const paint=(ranks,refining)=>{if(!visiblePage())return;finished(ranks.map((r,i)=>decorate(items[i],r)).sort(rankCompare),refining);};
    if(rankingCache.has(key)){stopRanking();paint(rankingCache.get(key),false);return;}
    if(job?.key===key){job.paint=paint;if(job.ranks)paint(job.ranks,true);return;}
    stopRanking();
    if(!items.length){paint([],false);return;}
    stats.textContent='Estimating the easiest combinations using your inventory…';pager.replaceChildren();list.replaceChildren();
    const snapshot={animals:data.animals.map(({id,name,tier,discovered})=>({id,name,tier,discovered})),recipes:data.recipes,inventory:{...data.inventory},groups,kind:'discover'};
    const current={key,paint,ranks:null,worker:null,timer:null};job=current;
    function finish(ranks){if(job!==current)return;rankingCache.set(key,ranks);if(rankingCache.size>6)rankingCache.delete(rankingCache.keys().next().value);const draw=current.paint;stopRanking();draw(ranks,false);}
    function fallback(){if(job!==current)return;try{finish(current.ranks||PetlingsRanking.rank(snapshot.animals,snapshot.recipes,snapshot.inventory,groups));}catch(e){stopRanking();stats.textContent='Could not rank combinations: '+e.message;}}
    if(!window.Worker){fallback();return;}
    try{const w=new Worker('assets/home-recommendation-worker.js?v=rankfast1');current.worker=w;
      w.onmessage=e=>{if(job!==current||!visiblePage())return;const result=e.data;if(result.error){fallback();return;}current.ranks=result.ranks;if(result.done)finish(result.ranks);else current.paint(result.ranks,true);};
      w.onerror=fallback;current.timer=setTimeout(fallback,8000);w.postMessage(snapshot);
    }catch(_){fallback();}
  }
  function renderPersonal() {
    const t=Number(tier.value||1),targetTier=t+1;
    const allInTier=data.animals.filter(a=>Number(a.tier)===targetTier);
    const discoveredCount=allInTier.filter(a=>a.discovered===true).length;
    const candidates=allInTier.filter(a=>status.value==='all'||(status.value==='discovered'?a.discovered===true:a.discovered!==true));
    const recipesByResult=new Map();
    for(const r of data.recipes){if(!recipesByResult.has(r.result))recipesByResult.set(r.result,[]);recipesByResult.get(r.result).push(r);}
    const entries=candidates.map(a=>({a,recipes:recipesByResult.get(a.id)||[]}));
    const key=rankingKey('personal',[t,status.value]);
    const groups=entries.map(entry=>entry.recipes.map(r=>({type:'combination',parents:r.parents})));
    calculateRanked(key,entries,groups,(entry,rank)=>({...entry,...rank,bestRecipe:entry.recipes[rank.choice]||null,sortName:entry.a.name}),(ranked,refining)=>{
      list.replaceChildren();
      const selectedLabel=status.value==='all'?'All animals':status.value==='discovered'?'Discovered':'Undiscovered';
      stats.textContent=selectedLabel+': '+ranked.length+' shown · Tier '+targetTier+' · '+discoveredCount+' discovered · '+(allInTier.length-discoveredCount)+' undiscovered · estimated missing Tier 1 animals, then merges.'+(refining?' Refining top options…':'');
      currentPage=Math.min(currentPage,Math.max(0,Math.ceil(ranked.length/pageSize)-1));
      for(const entry of ranked.slice(currentPage*pageSize,(currentPage+1)*pageSize)){
        const {a,recipes,bestRecipe,missing,merges}=entry;
        const visible=PetlingsArt.visible(a);
        const title=visible?a.name+' (Tier '+a.tier+')':bestRecipe?bestRecipe.parents.map(name).join(' + '):'Undocumented animal';
        const readiness=Number.isFinite(missing)?(missing===0?(merges===0?'Ready to merge now':'Can merge with current inventory · '+merges+' merges'):'Estimated missing '+missing+' Tier 1 animals · '+merges+' merges'):'No complete path found by quick ranking';
        const note=(visible&&bestRecipe?'Best known recipe: '+bestRecipe.parents.map(name).join(' + ')+' · ':'')+readiness;
        const row=makeRow(title,note,visible?a.id:null,!visible);
        if(visible){row.firstChild.innerHTML=PetlingsArt.pet(a.id,'tile')+' <span class="pill">Tier '+a.tier+'</span>';if(bestRecipe)row.children[1].innerHTML='Best known recipe: '+PetlingsArt.combo(bestRecipe.parents,null,'inline')+' · '+esc(readiness);}
        else row.firstChild.innerHTML=bestRecipe?PetlingsArt.combo(bestRecipe.parents,a.id):PetlingsArt.pet(a.id,'tile');
        list.append(row);
        if(bestRecipe)attachPlan(row,bestRecipe.parents);
        if(visible&&recipes.length>1){
          const details=document.createElement('details'),summary=document.createElement('summary');
          summary.textContent='See all '+recipes.length+' known recipes';details.append(summary);
          details.addEventListener('toggle',()=>{if(!details.open||details.dataset.loaded)return;details.dataset.loaded='yes';for(const r of recipes){const line=document.createElement('div');line.className='small';line.innerHTML=PetlingsArt.combo(r.parents,null,'inline');details.append(line);}});
          row.append(details);
        }
      }
      if(!ranked.length)list.append(makeRow('No matching animals.','Try another tier or discovery filter.',null,false));
      renderPages(ranked.length);updateMarkOptions();
    });
  }
  function *allCombinations(ids, n) {
    if (n === 2) {
      for (let i=0;i<ids.length;i++) for (let j=i;j<ids.length;j++) yield [ids[i],ids[j]];
    } else {
      for (let i=0;i<ids.length;i++) for (let j=i;j<ids.length;j++) for (let k=j;k<ids.length;k++) yield [ids[i],ids[j],ids[k]];
    }
  }
  function renderMissing() {
    const t=Number(tier.value||1),names=new Map(data.animals.map(a=>[a.id,a.name]));
    const sort=(a,b)=>(names.get(a)||'Unknown').localeCompare(names.get(b)||'Unknown')||a.localeCompare(b);
    const ids=tierAnimals(t).map(a=>a.id).sort(sort);
    const known=new Set(data.recipes.map(r=>r.parents.slice().sort(sort).join('|'))),tried=new Set(data.tried),wanted=filter.value;
    const entries=[];
    for(const parents of allCombinations(ids,parentCount(t))){
      const key=parents.join('|');if(known.has(key))continue;
      const isTried=tried.has(key);
      if((wanted==='untried'&&isTried)||(wanted==='tried'&&!isTried))continue;
      entries.push({parents,key,isTried});
    }
    const key=rankingKey('missing',[t,wanted]);
    const groups=entries.map(entry=>[{type:'combination',parents:entry.parents}]);
    calculateRanked(key,entries,groups,(entry,rank)=>({...entry,...rank,sortName:entry.parents.map(id=>names.get(id)||'Unknown').join(' + ')}),(ranked,refining)=>{
      list.replaceChildren();
      stats.textContent=ranked.length+' undocumented combinations from Tier '+t+' parents · sorted by estimated missing Tier 1 animals, then preparation merges.'+(refining?' Refining top options…':'');
      currentPage=Math.min(currentPage,Math.max(0,Math.ceil(ranked.length/pageSize)-1));
      for(const entry of ranked.slice(currentPage*pageSize,(currentPage+1)*pageSize)){
        const {parents,key,isTried,missing,merges}=entry;
        const note=(isTried?'Marked tried · ':'')+(Number.isFinite(missing)?'Estimated missing '+missing+' Tier 1 animals · '+merges+' preparation merges':'No complete path found by quick ranking');
        const row=makeRow(parents.map(name).join(' + '),note,null,false);row.firstChild.innerHTML=PetlingsArt.combo(parents);
        const btn=document.createElement('button');btn.type='button';btn.className='secondary';
        btn.textContent=isTried?'Mark not tried':'Mark tried';
        btn.addEventListener('click',()=>{toggleTried(key);});
        row.append(btn);list.append(row);attachPlan(row,parents);
      }
      if(!ranked.length)list.append(makeRow('No matching undocumented combinations.','Try another tier or filter.',null,false));
      renderPages(ranked.length);
    });
  }
  function attachPlan(row,parents){
    if(!Array.isArray(parents)||!parents.length)return;
    const b=document.createElement('button');b.type='button';b.className='secondary discovery-plan-btn';
    b.textContent='Plan this combination';
    b.addEventListener('click',()=>{if(window.PetlingsGuided)window.PetlingsGuided.openCombination([...parents]);else toast('Planner is still loading. Please refresh.');});
    row.appendChild(b);
  }
  function renderPages(total) {
    const count = Math.max(1, Math.ceil(total/pageSize));
    const back = document.createElement('button'); back.type='button'; back.className='secondary'; back.textContent='Previous'; back.disabled=currentPage===0;
    back.addEventListener('click',()=>{currentPage--;renderDiscover();});
    const next = document.createElement('button'); next.type='button'; next.className='secondary'; next.textContent='Next'; next.disabled=currentPage>=count-1;
    next.addEventListener('click',()=>{currentPage++;renderDiscover();});
    const label = document.createElement('span'); label.textContent='Page '+(currentPage+1)+' of '+count;
    pager.replaceChildren(back,label,next); pager.className='discover-page-controls';
  }
  // Undocumented combinations are an administrator-only workspace.
  // Regular visitors retain the personal discovery checklist and spoiler toggle.
  function enforceDiscoveryAccess() {
    const admin = typeof isAdmin !== 'undefined' && isAdmin === true;
    const missingOption = mode.querySelector('option[value="missing"]');
    if (missingOption) {
      missingOption.hidden = !admin;
      missingOption.disabled = !admin;
    }
    if (!admin && mode.value !== 'animals') {
      mode.value = 'animals';
      currentPage = 0;
    }
    // Hide the complete View field (including its label and grid footprint).
    // Explicit display styling avoids layout gaps from competing CSS rules.
    const modeField = mode.parentElement;
    const fieldGrid = modeField?.parentElement;
    if (modeField) {
      modeField.hidden = !admin;
      if (admin) modeField.style.removeProperty('display');
      else modeField.style.setProperty('display', 'none', 'important');
    }
    if (fieldGrid && fieldGrid.classList.contains('fields')) {
      if (admin) fieldGrid.style.removeProperty('grid-template-columns');
      else fieldGrid.style.setProperty('grid-template-columns', 'minmax(0, 1fr)');
    }
    // The View selector remains available to administrators.
    mode.hidden = !admin;
  }
  renderDiscover = function () {
    enforceDiscoveryAccess();
    if(!visiblePage()){stopRanking();return;}
    const isPersonal = mode.value === 'animals';
    document.getElementById('discoveryPersonalControls').hidden = !isPersonal;
    document.getElementById('discoveryMissingControls').hidden = isPersonal;
    list.replaceChildren();
    if (isPersonal) renderPersonal(); else renderMissing();
  };
  function changeView() { currentPage=0; renderDiscover(); }
  mode.addEventListener('change',()=>{try{localStorage.setItem(modeKey,mode.value);}catch(_){} changeView();});
  tier.addEventListener('change',changeView);
  function onStatusChange() {
    try { localStorage.setItem(statusKey, status.value); } catch (_) {}
    currentPage = 0;
    renderDiscover();
  }
  status.addEventListener('change', onStatusChange);
  filter.addEventListener('change',changeView);
  // The shared spoiler control handles this checkbox after initialization.
  function updateMarkButton(){
    document.getElementById('discoveryMarkButton').textContent = 'Mark discovered';
  }
  markInput.addEventListener('input',()=>{updateMarkOptions();updateMarkButton();});
  document.getElementById('discoveryMarkButton').addEventListener('click',()=>{
    const text=markInput.value.trim().toLocaleLowerCase();
    const a=data.animals.find(a=>a.name.toLocaleLowerCase()===text);
    if (!a) {toast('Choose an existing animal name');return;}
    if (!a.discovered) setDiscovered(a.id, true);
    else toast('Animal already discovered');
    markInput.value=''; updateMarkOptions(); updateMarkButton();
  });
  markInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();document.getElementById('discoveryMarkButton').click();}});
  // When the user checks Discovered on the Animals page, refresh this checklist too.
  // The existing renderAll / Supabase refresh pipeline invokes renderDiscover dynamically.
  renderDiscover();
document.addEventListener('petlings:artwork-changed',()=>renderDiscover());
  document.addEventListener('petlings:farm-changed',()=>{stopRanking();currentPage=0;renderDiscover();});
  document.getElementById('tabs').addEventListener('click',()=>{if(section.hidden)stopRanking();});
})();