// Fast, bounded breeding planner. Pure calculation: never writes inventory or recipes.
(function(root){
'use strict';
function legacyPlan(animals,recipes,inventory,request,mode='inventory'){
 const byId=new Map(animals.map(a=>[a.id,a]));
 const byResult=new Map();
 for(const r of recipes){
  const result=byId.get(r.result);
  if(!result||!Array.isArray(r.parents)||r.parents.length!==(result.tier>=8?3:2)||
     r.parents.some(p=>byId.get(p)?.tier!==result.tier-1))continue;
  if(!byResult.has(r.result))byResult.set(r.result,[]);
  byResult.get(r.result).push(r);
 }
 const needs=request.type==='combination'?(Array.isArray(request.parents)?request.parents.slice():[]):
  Array.from({length:Math.max(1,Math.min(10,Math.floor(Number(request.quantity)||1)))},()=>request.target);
 if(!needs.length||needs.some(id=>!byId.has(id)))return {error:'Choose a valid animal or combination.'};
 const start=mode==='scratch'?{}:{...inventory};
 // Memoized lower-cost recipe estimates. This is a heuristic, not an exhaustive search.
 const estimates=new Map();
 function estimate(id){
  if(estimates.has(id))return estimates.get(id);
  const a=byId.get(id);
  if(!a)return Infinity;
  if(a.tier===1){estimates.set(id,1);return 1;}
  let best=Infinity;
  for(const r of byResult.get(id)||[]){
   const cost=r.parents.reduce((s,p)=>s+estimate(p),0);
   if(cost<best)best=cost;
  }
  estimates.set(id,best);return best;
 }
 // Score recipes by available inventory and estimated work. Limit search to a small
 // number of promising alternatives rather than exploring the full recipe tree.
 const LIMIT=25000;let calls=0;
 const scoreRecipe=(r,state)=>{
  const counts=new Map();for(const p of r.parents)counts.set(p,(counts.get(p)||0)+1);
  let missing=0,work=0;
  for(const [p,n] of counts){
   const owned=Math.max(0,Number(state.inv[p])||0);
   const deficit=Math.max(0,n-owned);
   const estimateCost=estimate(p);
   missing+=deficit*estimateCost;
   work+=deficit;
  }
  return missing*100+work;
 };
 function obtain(id,state){
  if(++calls>LIMIT)return null;
  const a=byId.get(id);if(!a)return null;
  const have=Math.max(0,Number(state.inv[id])||0);
  if(have>0){state.inv[id]=have-1;return state;}
  if(a.tier===1){state.missing[id]=(state.missing[id]||0)+1;return state;}
  const options=byResult.get(id)||[];
  if(!options.length)return null;
  const ranked=options.map((r,i)=>({r,i,score:scoreRecipe(r,state)}))
   .sort((a,b)=>a.score-b.score||a.i-b.i).slice(0,8);
  for(const {r} of ranked){
   const candidate={inv:{...state.inv},missing:{...state.missing},steps:state.steps.slice()};
   let valid=true;
   let working=candidate;
   for(const p of r.parents){working=obtain(p,working);if(!working){valid=false;break;}}
   if(!valid)continue;
   working.steps.push({parents:[...r.parents],result:id});
   return working;
  }
  return null;
 }
 let state={inv:{...start},missing:{},steps:[]};
 for(const id of needs){
  const next=obtain(id,state);
  if(!next)return {error:calls>=LIMIT?'Calculation limit reached. Try another breeding target.':'No complete confirmed recipe chain is available for these parents yet.'};
  state=next;
 }
 const missing=Object.entries(state.missing).filter(([,n])=>n>0)
  .map(([id,count])=>({id,count})).sort((a,b)=>(byId.get(a.id)?.name||'').localeCompare(byId.get(b.id)?.name||''));
 return {steps:state.steps,missing,merges:state.steps.length,
  experiment:request.type==='combination'?{parents:needs,result:request.result||null}:null,mode};
}
// Joint, top-down demand search. All demands at a tier are resolved before
// lower tiers, so inventory cannot be allocated twice. Beam pruning is heuristic.
function plan(animals,recipes,inventory,request,mode='inventory'){
 const baseline=legacyPlan(animals,recipes,inventory,request,mode);
 const ids=animals.map(a=>a.id), idx=new Map(ids.map((id,i)=>[id,i]));
 const tiers=animals.map(a=>Number(a.tier));
 const stock=ids.map(id=>mode==='scratch'?0:Math.max(0,Math.floor(Number(inventory[id])||0)));
 const needs=request.type==='combination'?request.parents:Array.from({length:Math.max(1,Math.min(10,Math.floor(Number(request.quantity)||1)))},()=>request.target);
 if(!Array.isArray(needs)||!needs.length||needs.some(id=>!idx.has(id)))return baseline;
 const options=ids.map(()=>[]);
 for(const r of recipes){const i=idx.get(r.result);if(i===undefined||!Array.isArray(r.parents)||r.parents.length!==(tiers[i]>=8?3:2))continue;
  const ps=r.parents.map(p=>idx.get(p));if(ps.some(p=>p===undefined||tiers[p]!==tiers[i]-1))continue;options[i].push(ps);}
 const order=ids.map((_,i)=>i).sort((a,b)=>tiers[b]-tiers[a]||a-b);
 // Estimate lower-level requirements using the actual stock, not empty inventory.
 // Shared stock can make these estimates optimistic; final candidates are scored exactly.
 const est=ids.map(()=>Infinity), work=ids.map(()=>Infinity);
 for(const i of order.slice().reverse()){
  if(tiers[i]===1){est[i]=1;work[i]=0;continue;}
  for(const ps of options[i]){let e=0,w=1;const used=new Map();for(const j of ps){const n=(used.get(j)||0)+1;used.set(j,n);if(n>stock[j]){e+=est[j];w+=work[j];}}
   if(e<est[i]||(e===est[i]&&w<work[i])){est[i]=e;work[i]=w;}}
 }
 const initial=ids.map(()=>0);for(const id of needs)initial[idx.get(id)]++;
 const score=s=>{let m=0,w=s.count;for(let i=0;i<ids.length;i++){const n=Math.max(0,s.d[i]-stock[i]);if(!n)continue;m+=n*est[i];w+=n*work[i];}return [m,w];};
 const cmp=(a,b)=>a.rank[0]===b.rank[0]?a.rank[1]===b.rank[1]?0:a.rank[1]<b.rank[1]?-1:1:a.rank[0]<b.rank[0]?-1:1;
 let beam=[{d:initial,chain:null,count:0}], complete=[], expansions=0, pruned=false;
 const WIDTH=12,LIMIT=12000;
 for(let round=0;beam.length&&round<25000;round++){
  const next=new Map();let stopped=false;
  for(const s of beam){const i=order.find(j=>tiers[j]>1&&s.d[j]>stock[j]);
   if(i===undefined){complete.push(s);continue;}
   for(const ps of options[i]){
    if(++expansions>LIMIT){stopped=true;break;}
    const d=s.d.slice();d[i]--;for(const j of ps)d[j]++;
    const candidate={d,count:s.count+1,chain:{i,ps,prev:s.chain}};
    candidate.rank=score(candidate);if(!Number.isFinite(candidate.rank[0]))continue;
    const key=d.join(',');const old=next.get(key);if(!old||candidate.count<old.count)next.set(key,candidate);
   }if(stopped)break;
  }
  if(stopped){pruned=true;break;}
  const ranked=[...next.values()].sort(cmp);if(ranked.length>WIDTH)pruned=true;beam=ranked.slice(0,WIDTH);
 }
 const total=r=>r.missing.reduce((n,x)=>n+x.count,0);
 let best=baseline.error?null:baseline;
 for(const s of complete){const missing=ids.map((id,i)=>({id,count:tiers[i]===1?Math.max(0,s.d[i]-stock[i]):0})).filter(x=>x.count).sort((a,b)=>animals[idx.get(a.id)].name.localeCompare(animals[idx.get(b.id)].name));
  const steps=[];for(let c=s.chain;c;c=c.prev)steps.push({result:ids[c.i],parents:c.ps.map(j=>ids[j])});
  // Reverse chronological expansion already gives lower tiers first.
  const candidate={steps,missing,merges:steps.length,experiment:request.type==='combination'?{parents:needs,result:request.result||null}:null,mode};
  if(!best||total(candidate)<total(best)||(total(candidate)===total(best)&&candidate.merges<best.merges))best=candidate;
 }
 if(!best)return pruned?{error:'Search limit reached; no complete merge path found yet.'}:baseline;
 // Schedule available merges first, then add the missing pets only when blocked.
 const available=Object.fromEntries(ids.map((id,i)=>[id,stock[i]])), pending=best.steps.slice(), ordered=[];
 const can=s=>s.parents.every(id=>s.parents.filter(p=>p===id).length<=(available[id]||0));
 let added=false;
 while(pending.length){let k=pending.findIndex(can);if(k<0&&!added){for(const m of best.missing)available[m.id]=(available[m.id]||0)+m.count;added=true;k=pending.findIndex(can);}if(k<0)return {...best,optimization:'bounded'};
  const [s]=pending.splice(k,1);for(const id of s.parents)available[id]--;available[s.result]=(available[s.result]||0)+1;ordered.push(s);
 }
 return {...best,steps:ordered,optimization:'bounded'};
}
root.PetlingsGuidedEngine={plan};
if(typeof module!=='undefined'&&module.exports)module.exports={plan};
})(typeof globalThis!=='undefined'?globalThis:this);
