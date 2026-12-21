/* Public recipe calculations only. No network or persistent storage. */
importScripts('guided-engine.js?v=home1');
self.onmessage=({data:{animals,recipes,inventory}})=>{
 const candidates=animals.filter(a=>!a.discovered&&a.tier>1).sort((a,b)=>a.tier-b.tier||a.id.localeCompare(b.id));
 let best=null,checked=0,failed=0;
 for(const a of candidates){
  try{const p=PetlingsGuidedEngine.plan(animals,recipes,inventory,{type:'animal',target:a.id,quantity:1},'inventory');
   if(p.error)failed++;else{const n=p.missing.reduce((s,m)=>s+m.count,0),m=p.steps.length;
    if(!best||n<best.missing||(n===best.missing&&m<best.merges))best={id:a.id,missing:n,merges:m};}
  }catch(_){failed++;}
  checked++;self.postMessage({best,checked,total:candidates.length,failed,done:false});
 }
 self.postMessage({best,checked,total:candidates.length,failed,done:true});
};
