// Scenario analysis; no mutation, no network, EUR net of VAT.
export function simulate(analysis,id,scenario){
 const item=analysis?.items?.find(r=>r.id===id);
 const money=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e9;
 const volume=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e9;
 if(!item||!scenario||!money(item.net)||!money(item.cost)||!volume(item.sold)||!money(scenario.net)||!money(scenario.cost)||!volume(scenario.sold)||!Number.isFinite(analysis.contribution))throw Error('invalid_scenario');
 const calc=({net,cost,sold})=>({net,cost,sold,revenue:net*sold,foodCost:cost*sold,unitMargin:net-cost,contribution:(net-cost)*sold,foodCostPct:net>0?cost/net*100:null});
 const before=calc(item),after=calc(scenario),delta=after.contribution-before.contribution;
 // Minimum integer portions needed to preserve a strictly positive baseline contribution.
 let preserveVolume=null,preserveReason='nonpositive_baseline';
 if(before.contribution>0){
  preserveReason='nonpositive_margin';
  if(after.unitMargin>0){
   const q=before.contribution/after.unitMargin;
   preserveReason='outside_range';
   if(Number.isFinite(q)&&q<=1e9){
    let n=Math.ceil(q);
    if(n>0&&(n-1)*after.unitMargin>=before.contribution)n--;
    if(n*after.unitMargin<before.contribution)n++;
    if(n<=1e9){preserveVolume=n;preserveReason='available'}
   }
  }
 }
 return {id,before,after,delta,categoryBefore:analysis.contribution,categoryAfter:analysis.contribution+delta,preserveVolume,preserveReason,simulation:true};
}
