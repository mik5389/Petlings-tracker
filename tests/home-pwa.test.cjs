const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');const root=path.join(__dirname,'..');const src=f=>fs.readFileSync(path.join(root,f),'utf8');
test('recommendation worker ranks missing pets before merges, excludes discovered and reports failures',()=>{
 const messages=[];const c={self:{postMessage:m=>messages.push(m)},importScripts(){},PetlingsRanking:require('../assets/ranking-engine.js'),PetlingsGuidedEngine:require('../assets/guided-engine.js')};vm.createContext(c);vm.runInContext(src('assets/home-recommendation-worker.js'),c);
 const animals=[{id:'a1',tier:1,name:'Cat',discovered:true},{id:'a2',tier:1,name:'Bunny',discovered:true},{id:'a3',tier:2,name:'Tiger',discovered:false},{id:'a4',tier:2,name:'Duck',discovered:false},{id:'a5',tier:3,name:'Lion',discovered:false},{id:'a6',tier:2,name:'Unknown',discovered:false}];
 c.self.onmessage({data:{animals,recipes:[{parents:['a1','a1'],result:'a3'},{parents:['a2','a2'],result:'a4'},{parents:['a3','a3'],result:'a5'}],inventory:{a2:2}}});
 const final=messages.at(-1);assert.equal(final.done,true);assert.equal(final.best.id,'a4');assert.equal(final.best.missing,0);assert.equal(final.best.merges,1);assert.equal(final.checked,4);assert.equal(final.failed,1);
});
test('PWA manifest icons and all precached paths exist; auth/API requests are not intercepted',()=>{
 const manifest=JSON.parse(src('manifest.webmanifest'));assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');for(const icon of manifest.icons)assert.ok(fs.existsSync(path.join(root,icon.src)));
 const listeners={};const c={URL,self:{registration:{scope:'https://example.test/Petlings-tracker/'},addEventListener:(n,f)=>listeners[n]=f}};vm.createContext(c);vm.runInContext(src('sw.js'),c);
 const files=vm.runInContext('files',c);for(const f of files)assert.ok(fs.existsSync(path.join(root,f.split('?')[0])),f);
 for(const req of [{method:'GET',url:'https://cgsqwrptzxtvjdhogtzk.supabase.co/rest/v1/animals',destination:''},{method:'POST',url:'https://cgsqwrptzxtvjdhogtzk.supabase.co/rest/v1/rpc/petlings_save_progress'},{method:'GET',url:'https://cgsqwrptzxtvjdhogtzk.supabase.co/auth/v1/user',destination:''}])listeners.fetch({request:req,respondWith(){assert.fail('Private or API request intercepted')}});
});
test('home displays farm progress, hides unknown recommendation identity, and starts selected plan',()=>{
 const nodes=new Map(),events={},workers=[],calls=[];function node(){return {innerHTML:'',textContent:'',hidden:false,addEventListener(n,f){this[n]=f;}}}const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
 class Worker{constructor(){workers.push(this)}postMessage(m){this.input=m}terminate(){this.stopped=true}}
 const data={animals:[{id:'a1',tier:1,name:'Cat',discovered:true},{id:'a2',tier:2,name:'Secret',discovered:false}],recipes:[{result:'a2',parents:['a1','a1']}],inventory:{a1:2}};
 const c={data,remoteReady:true,changingFarm:false,Worker,PetlingsFarms:{current:'main',catalog:{main:['a1','a2'],sea:['a3'],space:[],sky:[]}},PetlingsGuided:{summary:null,openAnimal:id=>calls.push(id)},PetlingsArt:{pet:id=>data.animals.find(a=>a.id===id)?.discovered?'Cat':'???'},PetlingsSpoilers:{enabled:false},animal:id=>data.animals.find(a=>a.id===id),document:{getElementById:get,querySelector:()=>node(),addEventListener:(n,f)=>events[n]=f},localStorage:{getItem:()=>null},renderAll(){},setInterval(){},setTimeout(){return 1},clearTimeout(){},navigator:{userAgent:''},matchMedia:()=>({matches:false}),addEventListener(){}};c.window=c;vm.createContext(c);vm.runInContext(src('assets/home-ui.js'),c);
 assert.match(get('homeProgress').innerHTML,/1 \/ 2 discovered/);assert.match(get('homeProgress').innerHTML,/0 \/ 12 discovered/);assert.equal(workers.length,1);
 workers[0].onmessage({data:{best:{id:'a2',missing:0,merges:1},checked:1,total:1,failed:0,done:true}});
 assert.match(get('homeRecommendation').innerHTML,/\?\?\?/);assert.doesNotMatch(get('homeRecommendation').innerHTML,/Secret/);assert.equal(get('homeStart').hidden,false);get('homeStart').onclick();assert.deepEqual(calls,['a2']);
 c.PetlingsFarms.current='space';events['petlings:farm-changed']();assert.equal(get('homeRecommendationPanel').hidden,true);
});
