/* Personal-only, farm-scoped undo. No shared encyclopedia writes. */
(function(){'use strict';
 const stacks=new Map(),limit=20;
 const farm=()=>window.PetlingsFarms?.current||'main';
 const farmNames={main:'Land Farm',sea:'Sea Farm',space:'Space Farm',sky:'Sky Farm'};
 const stack=()=>{if(!stacks.has(farm()))stacks.set(farm(),[]);return stacks.get(farm());};
 const ordered=o=>Object.entries(o||{}).sort(([a],[b])=>a.localeCompare(b));
 const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
 function capture(){if(!remoteReady||changingFarm)return null;return {farm:farm(),inventory:Object.fromEntries(data.animals.map(a=>[a.id,Number(data.inventory[a.id]||0)])),discovered:Object.fromEntries(data.animals.map(a=>[a.id,!!a.discovered])),tried:[...data.tried],plan:data.guidedPlan||null};}
 function matches(a,b){return !!a&&!!b&&a.farm===b.farm&&same(ordered(a.inventory),ordered(b.inventory))&&same(ordered(a.discovered),ordered(b.discovered))&&same(a.tried,b.tried)&&same(a.plan,b.plan);}
 const panel=document.createElement('details');panel.className='panel';panel.id='petlingsRecentChanges';panel.innerHTML='<summary>Recent changes &amp; undo</summary><p class="muted small">Last 20 personal actions in this farm during this browsing session. Undo works newest first. Shared animals and recipes are never deleted.</p><div id="petlingsUndoList"></div><button type="button" class="secondary" id="petlingsUndoLast">Undo latest change</button>';
 document.getElementById('inventory').append(panel);
 const notice=document.createElement('div');notice.id='petlingsUndoNotice';notice.hidden=true;notice.innerHTML='<span role="status"></span><button type="button" class="secondary" data-undo>Undo</button><button type="button" class="secondary" data-dismiss aria-label="Dismiss undo notification">×</button>';document.body.append(notice);
 let timer=null;
 function hide(){clearTimeout(timer);notice.hidden=true;}
 function notify(text){clearTimeout(timer);notice.querySelector('span').textContent=text;notice.hidden=false;timer=setTimeout(hide,10000);}
 function draw(){const rows=stack(),latest=rows.at(-1);const out=panel.querySelector('#petlingsUndoList');out.replaceChildren();if(!rows.length)out.textContent='No recent changes for '+farmNames[farm()]+'.';else for(const r of rows.slice().reverse()){const row=document.createElement('div');row.className='item';row.textContent=r.label;out.append(row);}panel.querySelector('#petlingsUndoLast').disabled=!latest;}
 function commit(before,label){const after=capture();if(!before||!after||before.farm!==after.farm||matches(before,after))return;const rows=stack();if(rows.length&&!matches(rows.at(-1).after,before))rows.length=0;rows.push({before,after,label});if(rows.length>limit)rows.shift();draw();notify(label);}
 function undo(){const rows=stack(),entry=rows.at(-1);if(!entry)return;const now=capture();if(!matches(now,entry.after)){hide();toast('Progress or the merge plan changed since this action. Undo is unavailable to protect your newer changes.');return;}
  const restore=s=>{data.inventory={...s.inventory};data.tried=[...s.tried];data.animals.forEach(a=>a.discovered=!!s.discovered[a.id]);data.guidedPlan=s.plan;};
  try{restore(entry.before);personalSave();}catch(e){restore(now);toast('Could not save undo. No changes were kept.');return;}
  rows.pop();hide();document.dispatchEvent(new CustomEvent('petlings:progress-loaded',{detail:{undo:true}}));renderAll();draw();toast('Undone: '+entry.label+'.');
 }
 notice.querySelector('[data-undo]').onclick=undo;notice.querySelector('[data-dismiss]').onclick=hide;panel.querySelector('#petlingsUndoLast').onclick=undo;
 document.addEventListener('petlings:farm-changed',()=>{hide();draw();});
 document.addEventListener('petlings:progress-loaded',e=>{if(e.detail?.cloud){stacks.clear();hide();}draw();});
 window.PetlingsUndo={capture,commit,undo};draw();
})();
