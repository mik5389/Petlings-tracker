const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const src=f=>fs.readFileSync(path.join(__dirname,'../assets',f),'utf8');
function setup(){
 const nodes=new Map(),listeners=new Map(),created=[];
 function node(){return {innerHTML:'',textContent:'',value:'',hidden:false,children:[],style:{},dataset:{},classList:{remove(){}},append(...x){this.children.push(...x)},prepend(){},before(){},replaceChildren(){this.innerHTML='';this.children=[]},querySelectorAll(){return []},querySelector(){return node()},addEventListener(n,f){this[n]=f},setAttribute(){},scrollIntoView(){},dispatchEvent(){},click(){},showModal(){this.open=true},close(){this.open=false}}}
 const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
 const animals=[{id:'a1',name:'Cat',tier:1,discovered:true},{id:'a2',name:'Bunny',tier:1,discovered:true},{id:'a3',name:'Tiger',tier:2,discovered:false},{id:'a4',name:'Lion',tier:3,discovered:false},{id:'a5',name:'Chinchilla',tier:2,discovered:false}].map(a=>({...a,artwork_path:'main/'+a.id.slice(1)+'/12345678-1234-1234-1234-123456789abc.png'}));
 const data={animals,recipes:[{result:'a3',parents:['a1','a1']},{result:'a4',parents:['a3','a3']}],inventory:{a1:8,a2:2},tried:[]};
 let enabled=false,images=[];
 const c={console,data,isAdmin:false,remoteReady:true,changingFarm:false,activeFarm:'main',localStorage:{getItem(){return null},setItem(){}},api:{storage:{from(){return {getPublicUrl(p){images.push(p);return {data:{publicUrl:'https://example.test/'+p}}}}}}},document:{getElementById:get,createElement(){const n=node();created.push(n);return n},body:node(),head:node(),addEventListener(n,f){listeners.set(n,f)},querySelectorAll(){return []},querySelector(){return node()}},animal:id=>animals.find(a=>a.id===id),esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),tierAnimals:t=>animals.filter(a=>a.tier===t),comboKey:ids=>[...ids].sort().join('|'),renderAnimals(){},renderRecipes(){},renderInventory(){},renderInventoryCombos(){},renderAll(){},personalSave(){},toast(){},confirm:()=>true,Event:class{},PetlingsGuidedEngine:require('../assets/guided-engine.js'),PetlingsQuickMerge:require('../assets/quick-merge-engine.js'),PetlingsFarms:{current:'main'},PetlingsSpoilers:{get enabled(){return enabled},visible:a=>enabled||a?.discovered===true}};
 c.window=c;vm.createContext(c);vm.runInContext(src('animal-artwork.js'),c);get('animalFilter').value='all';get('guidedMode').value='inventory';get('guidedQty').value='1';return {c,get,data,images,created,listeners,setEnabled:v=>enabled=v,run:f=>vm.runInContext(src(f),c)};
}
test('masked cards and combinations do not request hidden artwork; reveal follows discovery',()=>{const {c,data,images,setEnabled}=setup();const hidden=c.PetlingsArt.pet('a3','card');assert.match(hidden,/\?\?\?/);assert.doesNotMatch(hidden,/Tiger|<img|example.test/);assert.equal(images.length,0);const combo=c.PetlingsArt.combo(['a1','a1'],'a3');assert.match(combo,/Cat.*Cat.*→.*\?\?\?/);assert.equal(images.length,2);data.animals[2].discovered=true;assert.match(c.PetlingsArt.pet('a3'),/Tiger/);setEnabled(true);assert.match(c.PetlingsArt.pet('a4'),/Lion/);});
test('collection includes all five animals, with hidden artwork and name-search protection',()=>{const {c,get,setEnabled,run}=setup();run('06-collection.js');const list=get('animalList');assert.equal((list.innerHTML.match(/pet-art-collection/g)||[]).length,5);assert.doesNotMatch(list.innerHTML,/Tiger|Lion|Chinchilla/);assert.equal((list.innerHTML.match(/<img/g)||[]).length,2);get('animalSearch').value='Tiger';c.renderAnimals();assert.doesNotMatch(list.innerHTML,/pet-art-collection/);get('animalSearch').value='';setEnabled(true);c.renderAnimals();assert.match(list.innerHTML,/Tiger/);assert.equal((list.innerHTML.match(/<img/g)||[]).length,5);});
test('documented final merge masks result then consumes parents and discovers result',async()=>{const {c,get,data,run}=setup();run('guided-ui.js');c.PetlingsGuided.openCombination(['a1','a1']);const html=get('guidedOutput').innerHTML;assert.match(html,/Cat.*Cat.*→.*\?\?\?/);assert.doesNotMatch(html,/Tiger|guidedFinalResult/);await get('guidedFinish').onclick();assert.equal(data.inventory.a1,6);assert.equal(data.inventory.a3,1);assert.equal(data.animals[2].discovered,true);assert.equal(get('guidedOutput').innerHTML,'');});
test('undocumented final merge requires explicit result identification without exposing unknown choices',async()=>{const {c,get,data,run}=setup();run('guided-ui.js');c.PetlingsGuided.openCombination(['a1','a2']);assert.match(get('guidedOutput').innerHTML,/guidedIdentifyResult/);assert.doesNotMatch(get('guidedOutput').innerHTML,/Chinchilla|Tiger/);get('guidedIdentifyResult').onclick();assert.doesNotMatch(get('guidedOutput').innerHTML,/Chinchilla|Tiger/);get('guidedActualName').value='Chinchilla';get('guidedUseActualName').onclick();await get('guidedFinish').onclick();assert.equal(data.inventory.a1,7);assert.equal(data.inventory.a2,1);assert.equal(data.inventory.a5,1);assert.equal(data.animals[4].discovered,true);});
test('intermediate merge reveals its result and final result stays masked until completion',async()=>{const {c,get,data,run}=setup();run('guided-ui.js');c.PetlingsGuided.openCombination(['a3','a3']);assert.doesNotMatch(get('guidedOutput').innerHTML,/Tiger|Lion/);get('guidedNext').onclick();assert.equal(data.animals[2].discovered,true);assert.match(get('guidedOutput').innerHTML,/Tiger/);assert.doesNotMatch(get('guidedOutput').innerHTML,/Lion/);get('guidedNext').onclick();await get('guidedFinish').onclick();assert.equal(data.inventory.a4,1);assert.equal(data.animals[3].discovered,true);});

test('different Tier 3 result consumes actual parents once, discovers actual pet, and replans original target',()=>{
 const {c,get,data,created,run}=setup();run('guided-ui.js');c.PetlingsGuided.openAnimal('a3');
 assert.match(get('guidedOutput').innerHTML,/Different result/);get('guidedDifferent').onclick();
 const dialog=created.find(n=>n.id==='guidedDifferentDialog');assert.equal(dialog.open,true);assert.doesNotMatch(get('guidedDifferentKnown').innerHTML,/Lion|Tiger|Chinchilla/);
 get('guidedDifferentName').value='Lion';dialog.click({target:{id:'guidedDifferentSave'}});
 assert.equal(data.inventory.a1,6);assert.equal(data.inventory.a4,1);assert.equal(data.inventory.a3||0,0);assert.equal(data.animals[3].discovered,true);assert.equal(c.PetlingsGuided.summary.target,'a3');assert.equal(c.PetlingsGuided.summary.remaining,1);
 dialog.click({target:{id:'guidedDifferentSave'}});assert.equal(data.inventory.a1,6);
 get('guidedNext').onclick();assert.equal(data.inventory.a1,4);assert.equal(data.inventory.a3,1);assert.equal(c.PetlingsGuided.summary,null);
});
test('different result for documented experimental final completes actual merge without changing shared recipe',()=>{
 const {c,get,data,created,run}=setup();run('guided-ui.js');c.PetlingsGuided.openCombination(['a1','a1']);get('guidedDifferent').onclick();
 const dialog=created.find(n=>n.id==='guidedDifferentDialog');get('guidedDifferentName').value='Chinchilla';dialog.click({target:{id:'guidedDifferentSave'}});
 assert.equal(data.inventory.a1,6);assert.equal(data.inventory.a5,1);assert.equal(data.inventory.a3||0,0);assert.equal(data.recipes[0].result,'a3');assert.equal(c.PetlingsGuided.summary,null);
});
test('invalid different result leaves inventory and plan unchanged',()=>{
 const {c,get,data,created,run}=setup();run('guided-ui.js');c.PetlingsGuided.openAnimal('a3');get('guidedDifferent').onclick();
 const dialog=created.find(n=>n.id==='guidedDifferentDialog');get('guidedDifferentName').value='Bunny';dialog.click({target:{id:'guidedDifferentSave'}});
 assert.equal(data.inventory.a1,8);assert.equal(data.inventory.a2,2);assert.equal(c.PetlingsGuided.summary.target,'a3');assert.match(get('guidedDifferentError').textContent,/No matching animal/);
});

test('admin can record a newly discovered bonus animal without creating a false recipe',async()=>{
 const {c,get,data,created,run}=setup();c.isAdmin=true;c.mustAdmin=()=>true;c.idOf=n=>'a'+n;c.dbId=id=>Number(id.slice(1));
 const writes=[];c.query=async(table,method,body)=>{if(method==='select')return [];writes.push({table,body});return [{id:99,name:body.name,tier:body.tier,farm:body.farm}];};
 run('guided-ui.js');c.PetlingsGuided.openAnimal('a3');get('guidedDifferent').onclick();const dialog=created.find(n=>n.id==='guidedDifferentDialog');
 get('guidedDifferentName').value='New Bonus';get('guidedDifferentNew').checked=true;get('guidedDifferentTier').value='3';await dialog.click({target:{id:'guidedDifferentSave'}});
 assert.equal(writes.length,1);assert.equal(writes[0].table,'animals');assert.equal(writes[0].body.farm,'main');assert.equal(data.inventory.a99,1);assert.equal(data.inventory.a1,6);assert.equal(data.animals.find(a=>a.id==='a99').discovered,true);assert.equal(c.PetlingsGuided.summary.target,'a3');
});
test('large checklist renders nearby steps by default and full list on demand',()=>{
 const {c,get,run}=setup();c.PetlingsGuidedEngine={plan:()=>({steps:Array.from({length:150},()=>({parents:['a1','a1'],result:'a3'})),missing:[],mode:'inventory'})};run('guided-ui.js');c.PetlingsGuided.openAnimal('a3');
 const out=get('guidedOutput');assert.match(out.innerHTML,/Showing steps 1–50 of 150/);assert.equal((out.innerHTML.match(/class="guided-step /g)||[]).length,50);assert.match(out.innerHTML,/guidedNext/);get('guidedToggleChecklist').onclick();assert.equal((out.innerHTML.match(/class="guided-step /g)||[]).length,150);get('guidedToggleChecklist').onclick();assert.equal((out.innerHTML.match(/class="guided-step /g)||[]).length,50);assert.equal(c.PetlingsGuided.summary.remaining,150);
});


test('saved guided plan restores progress and does not consume inventory on reload',()=>{
 const first=setup();first.run('guided-ui.js');first.c.PetlingsGuided.openAnimal('a4');first.get('guidedNext').onclick();
 assert.equal(first.c.PetlingsGuided.summary.remaining,2);assert.equal(first.data.inventory.a3,1);
 const second=setup();second.data.inventory=JSON.parse(JSON.stringify(first.data.inventory));second.data.guidedPlan=JSON.parse(JSON.stringify(first.data.guidedPlan));second.data.animals[2].discovered=true;
 second.run('guided-ui.js');second.listeners.get('petlings:progress-loaded')();assert.equal(second.c.PetlingsGuided.summary.remaining,2);assert.equal(second.data.inventory.a3,1);
 second.get('guidedNext').onclick();assert.equal(second.data.inventory.a3,2);second.get('guidedNext').onclick();assert.equal(second.data.inventory.a4,1);assert.equal(second.data.guidedPlan,null);
});
test('saved plan is farm-specific and detects inventory changes',()=>{
 const {c,data,run,listeners}=setup();run('guided-ui.js');c.PetlingsGuided.openAnimal('a4');const saved=JSON.parse(JSON.stringify(data.guidedPlan));
 c.PetlingsFarms.current='sea';data.guidedPlan=null;listeners.get('petlings:farm-changed')();assert.equal(c.PetlingsGuided.summary,null);
 c.PetlingsFarms.current='main';data.guidedPlan=saved;data.inventory.a1+=2;listeners.get('petlings:farm-changed')();assert.equal(c.PetlingsGuided.summary.remaining,3);assert.equal(c.PetlingsGuided.summary.stale,true);
});
test('saved plan with changed recipes retains goal for recalculation',()=>{
 const {c,data,run,listeners}=setup();run('guided-ui.js');c.PetlingsGuided.openAnimal('a4');data.recipes=[];listeners.get('petlings:progress-loaded')();assert.equal(c.PetlingsGuided.summary.target,'a4');assert.equal(c.PetlingsGuided.summary.remaining,null);assert.equal(c.PetlingsGuided.summary.stale,true);
});
