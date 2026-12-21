/* Shared ranking worker. No network requests or personal storage. */
importScripts('ranking-engine.js?v=rankfast1','guided-engine.js?v=home1');
self.onmessage=({data:{animals,recipes,inventory,groups,kind}})=>{
 try{
  const discover=kind==='discover';
  const candidates=discover?[]:animals.filter(a=>!a.discovered&&a.tier>1).sort((a,b)=>a.tier-b.tier||String(a.id).localeCompare(String(b.id)));
  const requests=discover?groups:candidates.map(a=>[{type:'animal',target:a.id,quantity:1}]);
  const ranks=PetlingsRanking.rank(animals,recipes,inventory,requests);
  function send(done,refined=0){
   if(discover){self.postMessage({ranks,done,refined});return;}
   const sorted=ranks.slice().sort((a,b)=>PetlingsRanking.compare(a,b)||a.index-b.index),first=sorted.find(r=>Number.isFinite(r.missing));
   const best=first?{id:candidates[first.index].id,missing:first.missing,merges:first.merges,refined:first.refined}:null;
   self.postMessage({best,checked:candidates.length,total:candidates.length,failed:ranks.filter(r=>!Number.isFinite(r.missing)).length,done,refined});
  }
  send(false);
  const calls=PetlingsRanking.refine(ranks,requests,PetlingsGuidedEngine.plan,animals,recipes,inventory);
  send(true,calls);
 }catch(e){self.postMessage({error:'Could not rank merge options: '+(e?.message||'Unknown error'),done:true});}
};
