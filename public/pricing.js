'use strict';
// Shared by the calculator and the payment endpoint. All amounts are integer CAD cents.
(()=>{
const {services,roomRates,calculateBooking,visitOptions}=globalThis.FunPricing;
const choose=(key,label,list)=>({key,label,list:list.split('|'),start:0});
const count=(key,label,start,min,max,hint='')=>({key,label,start,min,max,hint});
const multi=(key,label,list)=>({key,label,list:list.split('|'),start:[],multi:true});
const group=(title,...fields)=>({title,fields});
const repeat=choose('repeat','Future visits','Just this visit|Interested in regular service');
const yard=choose('size','Yard area','Up to 2,000 ft²|2,001–4,000 ft²|Over 4,000 ft²');
const schema={
 cleaning:{
  hint:'Which areas need extra attention? Mention stains, pets or surfaces to avoid.',
  groups:[
   group('Cleaning type',choose('kind','Choose a clean','Standard|Deep clean|Move-out')),
   group('Rooms to clean',...roomRates.slice(0,6).map(([k,l,r,n,max])=>count(k,l,n,0,max,(n?'1 included · ':'')+'+$'+r/100+(n?' per extra':' each')))),
   group('Inside appliances & more',count('oven','Ovens',0,0,4,'+$35 each'),count('fridge','Fridges',0,0,4,'+$30 each'),multi('extras','Other tasks','Inside cabinets|Laundry')),
   group('About your home',choose('home','Property type','House|Condo|Townhouse'),choose('pets','Pets at home','No pets|Dog|Cat|Other'),repeat)
  ]},
 lawn:{
  hint:'Is there a narrow gate, a steep slope or a section to leave uncut?',
  groups:[group('Your lawn',yard,choose('length','Grass height','Under 4 in|4–8 in|Over 8 in')),
  group('Access & timing',multi('access','Where should we mow?','Front yard|Back yard|Side yard'),choose('gate','Equipment access','Open|Narrow gate|Steps'),repeat)]},
 windows:{
  hint:'Which rooms or windows? Note any ladders, locked gates or obstacles.',
  groups:[group('Glass & access',count('windows','Windows',1,1,200,'Count each window once, inside and out.'),count('floors','Floors with windows',1,1,10),choose('reach','Access','Easy to reach|Hard to reach')),
   group('Extras',multi('extras','Also wash','Screens|Tracks'))]},
 car:{
  hint:'Tell us the make, model and where to park. For several vehicles, list each one.',
  groups:[group('Your vehicles',count('vehicles','Vehicles',1,1,20),choose('size','Vehicle size','Car|SUV|Truck or van'),choose('level','Wash type','Standard wash|Full detailing')),
  group('Interior & access',multi('extras','What needs attention?','Pet hair|Heavy stains'),choose('park','Parking','Driveway|Garage|Parking lot'))]},
 snow:{
  hint:'Where should we pile the snow? Mention icy steps or anything under the snow.',
  groups:[group('Snow clearing',choose('width','Driveway width','1 car|2 cars|3+ cars'),choose('depth','Snow depth','Up to 5 cm|6–15 cm|Over 15 cm')),
   group('Additional work',multi('extras','Beyond the driveway and front path','Public sidewalk|Steps|Deck|Ice removal|De-icing'),choose('repeat','Future visits','Just this visit|Interested in winter service'))]},
 leaf:{
  hint:'Which areas should we rake? Where should we leave any bags?',
  groups:[group('Yard & leaves',yard,choose('cover','Leaf cover','Light|Moderate|Heavy'),choose('remove','After bagging','Leave bags here|Haul bags away')),
   group('Access',multi('access','Areas to clear','Front yard|Back yard|Side yard|Garden beds'),choose('gate','Access','Open|Narrow gate|Steps'))]}
};
const questions=id=>schema[id].groups.flatMap(g=>g.fields);
function initial(){
 return Object.fromEntries(Object.keys(schema).map(id=>[id,{...Object.fromEntries(questions(id).map(q=>[q.key,q.multi?[]:q.start])),notes:''}]));
}
const cityNames=['Edmonton','St. Albert','Sherwood Park','Spruce Grove','Stony Plain','Beaumont','Leduc','Fort Saskatchewan'];
function assert(c,msg){if(!c)throw new Error(msg)}
function validateVisit(f){
 for(const k of ['person','email','phone','city','street','postal','reply','slot'])assert(typeof f?.[k]==='string'&&f[k].trim().length>0&&f[k].length<=160,'Enter your visit and contact details.');
 assert(/\p{L}.*\p{L}/u.test(f.person)&&!/[<>0-9]/.test(f.person),'Enter your full name.');
 assert(/\d/.test(f.street)&&/\p{L}/u.test(f.street)&&f.street.trim().length>=5&&!/[<>]/.test(f.street),'Include a street name and building number.');
 assert(cityNames.includes(f.city),'Select a service area.');
 assert(['Text','WhatsApp','Email'].includes(f.reply),'Choose a contact method.');
 assert(/^T\d[ABCEGHJKLMNPRSTVWXYZ] ?\d[ABCEGHJKLMNPRSTVWXYZ]\d$/i.test(f.postal.trim()),'Enter an Alberta postal code.');
 assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()),'Check your email address.');
 assert(/^[+\d(). -]+$/.test(f.phone)&&/^1?[2-9]\d{2}[2-9]\d{6}$/.test(f.phone.replace(/\D/g,'')),'Enter a phone number with area code.');
}
function check(id,a){
 assert(Object.hasOwn(schema,id)&&a&&typeof a.notes==='string'&&a.notes.length<=800,'Check the service details.');
 const qs=questions(id);
 assert(Object.keys(a).length===qs.length+1,'Unexpected service details.');
 for(const q of qs){
  const v=a[q.key];
  const ok=x=>Number.isInteger(x)&&x>=0&&x<q.list.length;
  assert(q.list?(q.multi?Array.isArray(v)&&v.every(ok)&&new Set(v).size===v.length:ok(v)):Number.isInteger(v)&&v>=q.min&&v<=q.max,'Check '+q.label.toLowerCase()+'.');
 }
}
const mask=(a,n)=>Array.from({length:n},(_,i)=>a.includes(i)?1:0).join('');
function line(id,a,rush){
 check(id,a);
 const parts=[];
 const add=(label,amount)=>{if(amount)parts.push({label,amount})};
 const rates=globalThis.FunRates;
 let net,tax,amount;
 const label=services.find(s=>s.id===id).name;
 if(id==='cleaning'){
  const counts=Object.fromEntries(roomRates.map(([k])=>[k,a[k]]));
  const base=calculateBooking(counts,false);
  parts.push(...base.rows);
  const rooms=base.total-a.oven*3500-a.fridge*3000;
  add(['','Deep clean','Move-out'][a.kind],Math.round(rooms*[0,40,50][a.kind]/100));
  if(a.extras.includes(0))add('Inside cabinets',3500);
  if(a.extras.includes(1))add('Laundry',2000);
  if(rush)add('Arrival in under 24 hours',3500);
  amount=parts.reduce((n,k)=>n+k.amount,0);net=Math.round(amount*100/105);tax=amount-net;
 }else{
  if(id==='windows'){
   add('First 10 windows',14900);
   add('Additional windows',Math.max(0,a.windows-10)*900);
   add('Additional floors',(a.floors-1)*2000);
   if(a.reach)add('Difficult access',a.windows*300);
   if(a.extras.includes(0))add('Screens',a.windows*300);
   if(a.extras.includes(1))add('Tracks',a.windows*300);
  }else{
   const keys={lawn:['size','length'],snow:['width','depth','extras'],car:['size','level','extras'],leaf:['size','cover','remove']}[id];
   const table=rates[id];
   const multipliers=keys.flatMap(k=>k==='extras'?[...mask(a.extras,id==='snow'?5:2)].map((value,i)=>[questions(id).find(q=>q.key===k).list[i],+value]):[[questions(id).find(q=>q.key===k).list[a[k]],a[k]]]);
   const qty=id==='car'?a.vehicles:1;
   let key='0'.repeat(multipliers.length);
   add(id==='car'?qty+' × '+label:label,qty*table[key]);
   multipliers.forEach(([title,val],i)=>{
    if(!val)return;
    const next=key.slice(0,i)+val+key.slice(i+1);
    add(title,qty*(table[next]-table[key]));key=next;
   });
  }
  net=parts.reduce((n,k)=>n+k.amount,0);tax=Math.round(net*5/100);amount=net+tax;
 }
 assert(Number.isSafeInteger(amount)&&amount>0,'Check your service selection.');
 return {id,label,net,tax,amount,parts,qty:id==='car'?a.vehicles:1};
}
function quote(items,slot='',now=Date.now()){
 assert(Array.isArray(items)&&items.length<=6&&new Set(items.map(x=>x.id)).size===items.length,'Check the selected services.');
 const visit=slot?visitOptions(now).find(x=>x.id===slot):null;
 if(slot)assert(visit,'Choose a new arrival time.');
 const lines=items.map(({id,details})=>line(id,details,visit?.urgent));
 const sum=k=>lines.reduce((s,l)=>s+l[k],0);
 return {lines,net:sum('net'),tax:sum('tax'),total:sum('amount')};
}
// A uniform retail price for all payment methods. Round once per order.
function legacy(items,slot='',now=Date.now()){
 const bill=quote(items,slot,now);
 if(!bill.net)return bill;
 const gst=n=>Math.round(n*5/100);
 function finalNet(base){
  let n=base;
  for(let i=0;i<10;i++){
   const next=base+30+Math.round((n+gst(n))*29/1000);
   if(next===n)return n;
   n=next;
  }
  throw Error('Unable to confirm total.');
 }
 const net=finalNet(bill.net);
 // Show incremental option costs rather than redistributing the base price.
 function breakdown(l,amount){
  let current=0,last=0;
  const parts=l.parts.map(p=>{
   current+=p.amount;
   const subtotal=finalNet(l.id==='cleaning'?Math.round(current*100/105):current);
   const gross=subtotal+gst(subtotal),delta=gross-last;
   last=gross;
   return {label:p.label,amount:delta};
  });
  if(amount!==last)parts.push({label:'Combined visit adjustment',amount:amount-last});
  return parts;
 }
 // Proportional allocation with deterministic residual cents.
 function allocate(values,total){
  const sum=values.reduce((a,b)=>a+b,0);
  const parts=values.map(n=>Math.floor(total*n/sum));
  const rank=values.map((n,i)=>({i,r:total*n%sum})).sort((a,b)=>b.r-a.r||a.i-b.i);
  for(let i=0,left=total-parts.reduce((a,b)=>a+b,0);i<left;i++)parts[rank[i].i]++;
  return parts;
 }
 const nets=allocate(bill.lines.map(l=>l.net),net),tax=gst(net),taxes=allocate(nets,tax);
 const lines=bill.lines.map((l,i)=>({id:l.id,label:l.label,qty:l.qty,baseNet:l.net,net:nets[i],tax:taxes[i],amount:nets[i]+taxes[i],
  parts:breakdown(l,nets[i]+taxes[i])}));
 return {net,tax,total:net+tax,lines};
}
// Test catalogue. The single-service targets include GST. Retain v4 incremental
// amounts, per-order savings and the provider basis, including multi-vehicle visits.
const catalogue='v5-rounded-test';
const starts=Object.freeze({cleaning:13900,windows:16900,snow:7500,leaf:10900,lawn:7200,car:7200});
const base=initial();
const lift=Object.fromEntries(Object.entries(starts).map(([id,target])=>
 [id,target-legacy([{id,details:base[id]}]).total]));
function retail(items,slot='',now=Date.now()){
 const original=legacy(items,slot,now);
 if(!original.total)return original;
 const lines=original.lines.map(l=>{
  const delta=lift[l.id]*l.qty;
  const amount=l.amount+delta;
  const parts=l.parts.map((p,i)=>({...p,amount:p.amount+(i===0?delta:0)}));
  return {...l,amount,parts,tax:Math.floor(amount/21)};
 });
 const total=lines.reduce((s,l)=>s+l.amount,0);
 // Extract 5% GST from the inclusive price. Allocate any residual cents once.
 const tax=Math.round(total/21);
 const rest=tax-lines.reduce((s,l)=>s+l.tax,0);
 const rank=[...lines].sort((a,b)=>b.amount%21-a.amount%21||a.id.localeCompare(b.id));
 for(let i=0;i<rest;i++)rank[i].tax++;
 for(const l of lines)l.net=l.amount-l.tax;
 return {lines,total,tax,net:total-tax};
}
globalThis.FunOrder={schema,questions,initial,validateVisit,cityNames,quote,legacy,retail,catalogue};
})();
