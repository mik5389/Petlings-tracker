// Fast, read-only inventory-aware ranking. A feasible estimate, not an exact optimizer.
(function(root){'use strict';
 const compare=(a,b)=>a.missing===b.missing?(a.merges===b.merges?0:a.merges<b.merges?-1:1):a.missing<b.missing?-1:1;
 const impossible=()=>({missing:Infinity,merges:Infinity});
 function create(animals,recipes,inventory){
  const idx=new Map(animals.map((a,i)=>[a.id,i])),tiers=animals.map(a=>Number(a.tier));
  const stock=animals.map(a=>Math.max(0,Math.floor(Number(inventory[a.id])||0)));
  const order=animals.map((_,i)=>i).sort((a,b)=>tiers[b]-tiers[a]||a-b),options=animals.map(()=>[]);
  for(const r of recipes){const i=idx.get(r.result);if(i===undefined||!Array.isArray(r.parents)||r.parents.length!==(tiers[i]>=8?3:2))continue;
   const ps=r.parents.map(p=>idx.get(p));if(ps.some(p=>p===undefined||tiers[p]!==tiers[i]-1))continue;options[i].push(ps);}
  // Build two reusable routes per species: stock-aware and from-scratch. The latter
  // provides a fallback if several branches compete for the same owned animal.
  function routes(useStock){const costs=animals.map(()=>Infinity),work=animals.map(()=>Infinity),chosen=animals.map(()=>null);
   for(let k=order.length-1;k>=0;k--){const i=order[k];if(tiers[i]===1){costs[i]=1;work[i]=0;continue;}
    for(const ps of options[i]){let missing=0,merges=1;for(let j=0;j<ps.length;j++){const p=ps[j];let count=1;for(let l=0;l<j;l++)if(ps[l]===p)count++;
      if(useStock&&count<=stock[p])continue;missing+=costs[p];merges+=work[p];}
     if(missing<costs[i]||(missing===costs[i]&&merges<work[i])){costs[i]=missing;work[i]=merges;chosen[i]=ps;}}
   }return chosen;}
  const strategies=[routes(true),routes(false)],memo=new Map();
  function estimate(ids){const indices=ids.map(id=>idx.get(id));if(!indices.length||indices.some(i=>i===undefined))return impossible();
   const key=indices.slice().sort((a,b)=>a-b).join(',');if(memo.has(key))return memo.get(key);
   let best=impossible();
   for(const chosen of strategies){const demand=new Float64Array(animals.length);for(const i of indices)demand[i]++;
    let missing=0,merges=0,valid=true;
    // Aggregate all demands before consuming stock. Each owned pet is counted once,
    // including duplicate parents and resources shared by different recipe branches.
    for(const i of order){const n=Math.max(0,demand[i]-stock[i]);if(!n)continue;if(tiers[i]===1){missing+=n;continue;}
     const ps=chosen[i];if(!ps){valid=false;break;}merges+=n;for(const p of ps)demand[p]+=n;}
    if(valid&&compare({missing,merges},best)<0)best={missing,merges};
   }memo.set(key,best);return best;
  }return {estimate};
 }
 function rank(animals,recipes,inventory,groups){const engine=create(animals,recipes,inventory);
  return groups.map((choices,index)=>{let best={...impossible(),choice:-1,index,refined:false};for(let j=0;j<choices.length;j++){const q=choices[j],score=engine.estimate(q.type==='animal'?[q.target]:q.parents);if(compare(score,best)<0)best={...score,choice:j,index,refined:false};}return best;});}
 function refine(ranks,groups,planner,animals,recipes,inventory,{limit=12,budgetMs=2500,now=()=>Date.now()}={}){
  const start=now(),ordered=ranks.slice().sort((a,b)=>compare(a,b)||a.index-b.index);let calls=0;
  for(const row of ordered){if(calls>=limit||now()-start>=budgetMs)break;
   if(row.missing===0&&row.merges===0)continue;
   const choices=groups[row.index];if(!choices.length)continue;
   // For an unrankable group try its first recipe; otherwise refine its best estimated recipe.
   const j=row.choice<0?0:row.choice;calls++;
   try{const p=planner(animals,recipes,inventory,choices[j],'inventory');if(!p||p.error)continue;
    const score={missing:p.missing.reduce((n,x)=>n+x.count,0),merges:p.merges};
    if(compare(score,row)<=0)Object.assign(row,score,{choice:j,refined:true});
   }catch(_){}
  }return calls;
 }
 root.PetlingsRanking={create,rank,refine,compare};if(typeof module!=='undefined'&&module.exports)module.exports=root.PetlingsRanking;
})(typeof globalThis!=='undefined'?globalThis:this);
