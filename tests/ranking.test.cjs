const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ranking=require('../assets/ranking-engine.js'),guided=require('../assets/guided-engine.js');
const animals=[['a',1],['b',1],['x',2],['y',2],['z',3],['u',3],['v',4]].map(([id,tier])=>({id,name:id,tier}));
const recipes=[{result:'x',parents:['a','a']},{result:'y',parents:['b','b']},{result:'z',parents:['x','x']},{result:'z',parents:['y','y']},{result:'u',parents:['x','y']},{result:'v',parents:['z','u']}];
const q=parents=>({type:'combination',parents});
test('uses inventory at lower tiers and does not double-count shared parents',()=>{
 const e=ranking.create(animals,recipes,{b:4});assert.deepEqual(e.estimate(['z']),{missing:0,merges:3});assert.equal(e.estimate(['z','z']).missing,4);
 const f=ranking.create(animals,recipes,{x:1});assert.deepEqual(f.estimate(['x','x']),{missing:2,merges:1});assert.deepEqual(f.estimate(['z','u']),{missing:6,merges:5});
});
test('three parents, invalid recipes and incomplete paths',()=>{
 const a=[{id:'p',tier:7},{id:'r',tier:8},{id:'bad',tier:8}];const e=ranking.create(a,[{result:'r',parents:['p','p','p']},{result:'bad',parents:['p','p']}],{p:3});
 assert.deepEqual(e.estimate(['r']),{missing:0,merges:1});assert.equal(e.estimate(['bad']).missing,Infinity);assert.equal(e.estimate(['r','r']).missing,Infinity);
});
test('ranks every group by missing pets then merges and chooses best recipe',()=>{
 const groups=[[q(['a','a'])],[q(['b','b'])],[q(['x','x']),q(['y','y'])],[q(['z'])]];
 const r=ranking.rank(animals,recipes,{b:4},groups);assert.equal(r[2].choice,1);assert.deepEqual(r.slice().sort(ranking.compare).map(x=>x.index),[1,2,3,0]);
});
test('refinement has a strict call cap and never replaces a cheaper estimate',()=>{
 const groups=Array.from({length:50},()=>[q(['a','a'])]);const r=ranking.rank(animals,recipes,{},groups);let calls=0;
 ranking.refine(r,groups,()=>{calls++;return {missing:[{count:99}],merges:0}},animals,recipes,{}, {limit:12});assert.equal(calls,12);assert.ok(r.every(x=>x.missing===2));
});
test('worker publishes all estimates before bounded refinement and keeps input unchanged',()=>{
 const groups=[[q(['z','z'])],[q(['x','x'])]],inventory={b:4};const messages=[];const c={self:{postMessage:m=>messages.push(structuredClone(m))},importScripts(){},PetlingsRanking:ranking,PetlingsGuidedEngine:guided};vm.createContext(c);vm.runInContext(fs.readFileSync(require.resolve('../assets/home-recommendation-worker.js'),'utf8'),c);c.self.onmessage({data:{animals,recipes,inventory,groups,kind:'discover'}});assert.equal(messages[0].done,false);assert.equal(messages[0].ranks.length,2);assert.equal(messages.at(-1).done,true);assert.deepEqual(inventory,{b:4});
});
test('Discover does not start a worker while hidden, reuses rankings and invalidates inventory changes',()=>{
 const nodes=new Map();function node(){return {hidden:false,value:'',checked:false,children:[],dataset:{},style:{setProperty(){},removeProperty(){}},classList:{contains:()=>false},append(...xs){this.children.push(...xs)},appendChild(x){this.children.push(x)},replaceChildren(...xs){this.children=xs},get firstChild(){return this.children[0]},addEventListener(n,f){this[n]=f},setAttribute(){},querySelector(){return null}}}
 const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};get('discover').hidden=true;get('discoveryMode').value='animals';get('discoverTier').value='1';get('discoveryStatus').value='undiscovered';get('discoverFilter').value='unresolved';
 const data={animals:animals.map(a=>({...a,discovered:a.tier===1})),recipes,inventory:{a:2},tried:[]};const workers=[];class Worker{constructor(){workers.push(this)}postMessage(input){this.input=input}terminate(){this.stopped=true}}
 const c={data,isAdmin:true,remoteReady:true,changingFarm:false,Worker,PetlingsRanking:ranking,PetlingsFarms:{current:'main'},PetlingsArt:{visible:a=>a.discovered,pet:id=>data.animals.find(a=>a.id===id).discovered?id:'???',combo:()=> 'masked'},animal:id=>data.animals.find(a=>a.id===id),name:id=>id,tierAnimals:t=>data.animals.filter(a=>a.tier===t),esc:s=>s,document:{getElementById:get,createElement:node,addEventListener(){}},localStorage:{getItem:()=>null,setItem(){}},renderDiscover(){},renderAll(){},toast(){},personalSave(){},setTimeout(){return 1},clearTimeout(){}};c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(require.resolve('../assets/discover-ui.js'),'utf8'),c);
 assert.equal(workers.length,0);get('discover').hidden=false;c.renderDiscover();assert.equal(workers.length,1);const w=workers[0],input=w.input;const ranks=ranking.rank(input.animals,input.recipes,input.inventory,input.groups);w.onmessage({data:{ranks,done:true}});assert.equal(get('discoverList').children.length,2);assert.match(get('discoverStats').textContent,/estimated missing/);
 get('discover').hidden=true;c.renderDiscover();get('discover').hidden=false;c.renderDiscover();assert.equal(workers.length,1);data.inventory={b:2};c.renderDiscover();assert.equal(workers.length,2);get('discover').hidden=true;c.renderDiscover();assert.equal(workers[1].stopped,true);
});
