const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const path=require('node:path');const root=path.join(__dirname,'..');const src=f=>fs.readFileSync(path.join(root,f),'utf8');
test('hidden render calls are deferred; unchanged tabs reuse DOM; saves invalidate all views',()=>{
 const ids=['animals','recipes','inventory','planner','discover','home','about','backup'];const nodes=Object.fromEntries(ids.map(id=>[id,{hidden:id!=='animals'}]));const events={};const calls={all:0,animals:0,recipes:0,inventory:0,combos:0,save:0};
 const c={document:{getElementById:id=>nodes[id],addEventListener:(n,f)=>events[n]=f},renderAnimals(){calls.animals++},renderRecipes(){calls.recipes++},renderInventory(){calls.inventory++},renderInventoryCombos(){calls.combos++},personalSave(){calls.save++}};
 c.renderAll=()=>{calls.all++;c.renderAnimals();c.renderRecipes();c.renderInventory();c.renderInventoryCombos();};c.window=c;vm.createContext(c);vm.runInContext(src('assets/performance-ui.js'),c);
 const go=id=>{for(const k of ids)nodes[k].hidden=k!==id;c.PetlingsPerformance.navigate(id);};
 go('animals');assert.equal(calls.animals,1);assert.equal(calls.recipes,0);assert.equal(calls.inventory,0);
 go('recipes');assert.equal(calls.recipes,1);go('animals');go('recipes');assert.equal(calls.all,2);
 c.personalSave();assert.equal(calls.save,1);go('animals');assert.equal(calls.animals,2);go('inventory');assert.equal(calls.inventory,1);assert.equal(calls.combos,1);
 c.renderRecipes();assert.equal(calls.recipes,1);go('recipes');assert.equal(calls.recipes,2);
 events['petlings:farm-changed']();go('animals');assert.equal(calls.animals,3);
 go('discover');go('animals');go('discover');assert.equal(calls.all,8);
});
test('recipe groups do not generate rows or artwork until expanded, and clear rows when collapsed',()=>{
 const a=[{id:'a1',name:'Cat',tier:1},{id:'a2',name:'Tiger',tier:2}];const data={animals:a,recipes:Array.from({length:1000},()=>({result:'a2',parents:['a1','a1']}))};let combos=0,legacy=0;const events={};
 const body={innerHTML:'',dataset:{},replaceChildren(){this.innerHTML=''}};const details={dataset:{animal:'a2'},open:false,matches:()=>true,querySelector:()=>body};
 const list={innerHTML:'',closest:()=>({insertBefore(){}}),querySelectorAll:()=>[],addEventListener:(n,f)=>events[n]=f};const search={value:'',addEventListener(){}},tier={value:'all',addEventListener(){}},count={};
 const nodes={recipeList:list,recipeBrowserSearch:search,recipeBrowserTier:tier,recipeCount:count,recipes:{hidden:false}};
 const c={data,isAdmin:false,document:{getElementById:id=>nodes[id],createElement:()=>({})},renderRecipes(){legacy++},animal:id=>a.find(x=>x.id===id),name:id=>a.find(x=>x.id===id).name,esc:String,PetlingsArt:{pet:()=>'<span>pet</span>',combo:()=>{combos++;return '<span>combo</span>'}}};c.window=c;vm.createContext(c);vm.runInContext(src('assets/05-recipe-browser.js'),c);
 assert.equal(legacy,0);assert.equal(combos,0);assert.equal(count.textContent,'(1000)');assert.match(list.innerHTML,/1000 recipes/);assert.doesNotMatch(list.innerHTML,/class="item"/);
 details.open=true;events.toggle({target:details});assert.equal(combos,1000);assert.match(body.innerHTML,/combo/);events.toggle({target:details});assert.equal(combos,1000);
 details.open=false;events.toggle({target:details});assert.equal(body.innerHTML,'');assert.equal(body.dataset.loaded,undefined);
});
test('performance script and changed versioned assets are in PWA shell',()=>{const html=src('index.html'),sw=src('sw.js');assert.match(html,/performance-ui\.js\?v=tabperf1/);assert.match(sw,/shell-companion1/);for(const [,file] of html.matchAll(/src="(assets\/[^" ]+\?v=tabperf1)"/g))assert.ok(sw.includes(file),file);});
