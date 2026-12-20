'use strict';
const $=id=>document.getElementById(id), all=q=>[...document.querySelectorAll(q)];
const icon=name=>'<svg class="i" aria-hidden="true"><use href="#'+name+'"/></svg>';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const {roomRates,calculateBooking,visitOptions}=FunPricing;
const byId=Object.fromEntries(services.map(s=>[s.id,s]));
const areas=['Edmonton','St. Albert','Sherwood Park','Spruce Grove','Stony Plain','Beaumont','Leduc','Fort Saskatchewan','Other area'];
const fmt=opts=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Edmonton',...opts});
const day=fmt({weekday:'short',month:'short',day:'numeric'}),hour=fmt({hour:'numeric',minute:'2-digit'});
const month=+fmt({month:'numeric'}).format(Date.now());
const seasonal=month>10||month<4?'snow':month<6?'windows':month<9?'lawn':'leaf';
const ids=[...new Set(['cleaning',seasonal,'windows','car','lawn','leaf','snow'])];
const name=id=>id==='car'?'Mobile Car Wash':byId[id].name;
const group=id=>['cleaning','windows'].includes(id)?'Home':id==='car'?'Auto':'Yard';
const money=n=>'$'+(Number.isInteger(n)?n.toLocaleString('en-CA'):n.toFixed(2));
const popup=$('popup'),picked=new Set();
let slide=0,filter='All services',screen=0,detail=0,slots=[],toastTimer;
let answers,fields;
const {schema,initial,retail:quote,validateVisit}=FunOrder;
for(const s of services)s.from=(quote([{id:s.id,details:initial()[s.id]}]).total/100).toString();
const offline=!!document.documentElement.dataset.offline||location.protocol==='file:';
const demo=document.documentElement.dataset.release==='test';
let busy=false,version=0,attempt=null,payment=null;
const attribution=Object.fromEntries(['source','medium','campaign','content','term'].map(k=>'utm_'+k).map(k=>[k,new URLSearchParams(location.search).get(k)?.slice(0,96)]).filter(([,v])=>v));

function reset(){
 picked.clear();answers=initial();fields={city:'Edmonton',reply:'Text',date:'',slot:''};
 try{Object.assign(fields,JSON.parse(localStorage.getItem('funLiveContact')||'{}'))}catch{}
}
reset();
function notify(msg){$('toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',2400)}
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let paused=motion.matches,loop,visibleHero=true,renderCount=0;
const headlines={
 cleaning:['Clean home.','More free time.'], lawn:['Fresh lawn.','Free weekend.'],windows:['Clear glass.','More sunlight.'],
 snow:['Clear path.','Easier mornings.'],car:['Clean car.','Right at home.'],leaf:['Tidy yard.','Less raking.']
};
function scheduleSlide(){
 clearTimeout(loop);
 const running=!paused&&!document.hidden&&visibleHero&&!popup.open;
 $('playback').setAttribute('aria-label',paused?'Play slideshow':'Pause slideshow');
 $('playback').querySelector('path').setAttribute('d',paused?'M7 4L19 12L7 20Z':'M8 5v14M16 5v14');
 $('feature').setAttribute('aria-live',running?'off':'polite');
 if(running)loop=setTimeout(()=>go(slide+1),7500);
}
function go(n){
 slide=(n+ids.length)%ids.length;
 const id=ids[slide],s=byId[id],home=id==='cleaning',token=++renderCount;
 const art=document.querySelector('.hero-art'),img=$('scene');
 const src='assets/'+(home?'hero':id)+'.webp';
 if(img.getAttribute('src')!==src){
  const prior=img.cloneNode();prior.removeAttribute('id');prior.alt='';prior.className='prior';
  art.querySelector('.prior')?.remove();art.append(prior);
  img.src=src;
  img.decode().catch(()=>{}).then(()=>{
   if(token!==renderCount)return;
   if(motion.matches)return prior.remove();
   prior.animate([{opacity:1},{opacity:0}],{duration:600,fill:'forwards'}).onfinish=()=>prior.remove();
  });
 }
 img.dataset.photo=id;
 img.alt=home?'Sunlit living room with an olive sofa and wooden floors':s.desc;
 $('feature').innerHTML=name(id)+'<span>From $'+s.from+' / '+s.per+'</span>';
 $('feature').dataset.info=id;
 [$('line1').textContent,$('line2').textContent]=headlines[id];
 $('position').textContent=String(slide+1).padStart(2,'0')+' / 06';
 $('lead').innerHTML='<b>'+name(id)+' from $'+s.from+' incl. GST</b><br>'+(home?'See your total as you add rooms and extras.':s.desc);
 $('primary').firstElementChild.textContent='Get my price';
 $('primary').dataset.start=id;
 document.querySelector('.slide-track i').style.transform='translateX('+(slide*100)+'%)';
 if(token>1&&!motion.matches)for(const el of [$('line1'),$('line2'),$('lead'),$('feature')])el.animate([{opacity:.25,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:380,easing:'ease-out'});
 scheduleSlide();
}
function manualSlide(by){paused=true;go(slide+by)}
$('prev').onclick=()=>manualSlide(-1);$('next').onclick=()=>manualSlide(1);
$('playback').onclick=()=>{paused=!paused;scheduleSlide()};
$('hero').addEventListener('focusin',e=>{if(e.target.id!=='playback'&&e.target.matches(':focus-visible')){paused=true;scheduleSlide()}});
$('hero').addEventListener('pointerdown',()=>clearTimeout(loop));
$('hero').addEventListener('pointerup',scheduleSlide);
$('hero').addEventListener('pointercancel',scheduleSlide);
document.addEventListener('visibilitychange',scheduleSlide);
new MutationObserver(scheduleSlide).observe(popup,{attributes:true,attributeFilter:['open']});
new IntersectionObserver(([e])=>{visibleHero=e.isIntersecting;scheduleSlide()}).observe($('hero'));
motion.addEventListener('change',()=>{paused=motion.matches;scheduleSlide()});
let touch;
$('hero').addEventListener('touchstart',e=>touch=e.touches[0],{passive:true});
$('hero').addEventListener('touchend',e=>{if(!touch)return;const t=e.changedTouches[0],dx=t.clientX-touch.clientX;if(Math.abs(dx)>52&&Math.abs(dx)>1.6*Math.abs(t.clientY-touch.clientY))manualSlide(dx<0?1:-1);touch=null},{passive:true});
$('menu').innerHTML='<a href="#services">All services &amp; prices '+icon('arrow')+'</a>'+ids.map(id=>'<button data-info="'+id+'">'+name(id)+'<span>From $'+byId[id].from+'</span></button>').join('');
function menus(nav=false,sub=false){
 $('hamb').setAttribute('aria-expanded',nav);$('nav').classList.toggle('open',nav);
 $('svc').setAttribute('aria-expanded',sub);$('menu').hidden=!sub;
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')menus()});
$('filters').innerHTML=['All services','Home','Yard','Auto'].map(t=>'<button data-filter="'+t+'">'+t+'</button>').join('');
$('cards').innerHTML=ids.map(id=>`<article class="card" data-group="${group(id)}">
<button class="pick" data-pick="${id}"><span class="pic"><img loading="lazy" width="960" height="640" decoding="async" srcset="assets/${id}-sm.webp 384w, assets/${id}-md.webp 640w, assets/${id}.webp 960w" sizes="(max-width:740px) 90vw,(max-width:1000px) 44vw, (max-width:1440px) 29vw,425px" src="assets/${id}-md.webp" alt=""><span class="round"></span></span>
<strong>${name(id)}</strong><small>From <b>$${byId[id].from}</b> / ${byId[id].per}</small></button>
<button class="more" data-info="${id}" aria-label="What’s included in ${name(id)}">What’s included ${icon('rise')}</button></article>`).join('');
function sync(){
 all('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.filter===filter));
 all('.card').forEach(c=>c.hidden=filter!=='All services'&&c.dataset.group!==filter);
 all('[data-pick]').forEach(b=>{
  const on=picked.has(b.dataset.pick);
  b.setAttribute('aria-pressed',on);b.querySelector('.round').innerHTML=icon(on?'check':'plus');
 });
 $('dock').hidden=!picked.size||popup.open;
 $('dock').innerHTML='<button data-clear aria-label="Clear selection">'+icon('close')+'</button><span>'+picked.size+' service'+(picked.size===1?'':'s')+'</span><button data-open="quote" class="btn yellow">Continue '+icon('arrow')+'</button>';
}
function room(i){
 all('[data-room]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.room===i));
 all('[data-job]').forEach(el=>el.hidden=el.dataset.job!==i);
 $('slider').setAttribute('aria-label','Compare '+document.querySelector('[data-room="'+i+'"]').textContent+' before and after cleaning');
 $('slider').value=50;$('slider').oninput();
}
$('slider').oninput=()=>$('compare').style.setProperty('--pos',$('slider').value+'%');
popup.oncancel=e=>{if(busy)e.preventDefault()};
popup.onclose=()=>{payment?.element?.destroy();payment=null;version++;document.body.classList.remove('locked');sync()};
function show(markup,wide=false){
 popup.className=wide?'wide':'';
 popup.innerHTML=markup+'<button class="round close" data-close aria-label="Close">'+icon('close')+'</button>';
 if(!popup.open)popup.showModal();
 document.body.classList.add('locked');$('dock').hidden=true;
 $('title').focus({preventScroll:true});popup.scrollTop=0;
}
const heading=t=>'<h2 id="title" tabindex="-1">'+t+'</h2>';
function info(id){
 const s=byId[id];
 show(`<div class="info" data-photo="${id}"><img src="assets/${id}-md.webp" alt=""><div class="pad">${heading(name(id))}
 <p><b>From $${s.from} CAD / ${s.per}</b> · GST included</p>
 <h3>What’s included</h3><ul>${s.inc.map(x=>'<li>'+x+'</li>').join('')}</ul>
 <h3>May cost extra</h3><p>${s.extra.join(' · ')}</p><h3>What affects your price</h3><p>${s.dep}</p>
 <button class="btn" data-start="${id}">${picked.has(id)?'Continue':'Price & book'} ${icon('arrow')}</button></div></div>`);
}
function openPanel(key){
 if(key==='quote'){wizard(0);return}
 const panels={
 areas:['Where we work','<p>Choose your service area. Availability outside Edmonton depends on the service and provider.</p><div class="choices">'+areas.slice(0,-1).map(a=>'<button data-city="'+a+'">'+a+'</button>').join('')+'</div><a class="link-action" href="sms:+17802322199">Text us to check an area</a>'],
 privacy:['Privacy','<p>'+(demo?'Test mode stores a test order on the server. Use fictional contact information. No real payment or visit is made.':'We use your contact and visit details to coordinate your booking. Stripe processes payments. Fun Cleaning does not receive your card number.')+'</p><p>If you choose to save your contact details here, use “Forget me” or clear site data to remove them.</p><a class="link-action" href="mailto:funcleaningyeg@gmail.com">Email Fun Cleaning</a>'],
 guarantee:['Our free redo guarantee','<p>If something was missed, text us what needs attention. We’ll arrange a free redo with your provider.</p><a class="btn" href="sms:+17802322199">Message us</a>'],
 deposit:['Online payment','<p>Pay the full amount including applicable GST when you book. Review your selection and the full price first.</p><p>Payment is required to book.</p><button class="btn" data-open="quote">Plan a visit</button>']
 };
 if(panels[key])show('<div class="pad">'+heading(panels[key][0])+panels[key][1]+'</div>');
}
const opened=new Map();
popup.addEventListener('toggle',e=>{if(e.target.matches('.groups details')&&e.target.isConnected)opened.set(current()+e.target.querySelector('summary').textContent,e.target.open)},true);
const current=()=>[...picked][detail];
const items=()=>[...picked].map(id=>({id,details:answers[id]}));
const cash=c=>(c<0?'−$':'$')+(Math.abs(c)/100).toFixed(2);

function cost(){
 try{return quote(items(),fields.slot)}
 catch(e){return {error:e.message,total:0}}
}
const art={
 lock:'<rect x="4.5" y="10" width="15" height="11.5" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
 card:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2 10h20M6 16h4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 11h18"/>',
 edit:'<path d="m3 21 4.5-1 13-13a2.8 2.8 0 0 0-4-4l-13 13ZM14 6l4 4"/>',
 minus:'<path d="M5 12h14"/>'
};
const glyph=k=>'<svg viewBox="0 0 24 24" class="i" aria-hidden="true">'+art[k]+'</svg>';
const steps=['Services','Details','Visit','Review'];
function topbar(){
 return `<div class="topbar"><button class="circle" aria-label="Go back" data-back ${screen?'':'style="visibility:hidden"'}>${icon('arrow')}</button><div class="formlogo"><img src="assets/mark.svg" alt="">Fun Cleaning${demo?'<small class="testMark">Test</small>':''}</div></div>
 <nav class="progress" aria-label="Booking steps">${steps.map((t,j)=>`<button data-stage="${j}" class="${j<screen?'past':j===screen?'now':''}" ${j===screen?'aria-current="step"':''}><span aria-hidden="true">${j<screen?icon('check'):j+1}</span>${t}</button>`).join('')}</nav>`;
}
function chooseView(){
 return '<div class="headline">'+heading('Choose your services')+'<img src="assets/sun.svg" alt=""></div><p class="helper">Pick one or more. Your total updates as you go.</p><div class="servicegrid">'+ids.map(id=>{

 return `<button class="tile" data-pick="${id}"><img src="assets/${id}-sm.webp" alt=""><span class="round"></span><span class="tilecopy"><b>${name(id)}</b><small>From $${byId[id].from}</small></span></button>`
 }).join('')+'</div>';
}
function question(id,q,solo){
 const v=answers[id][q.key],key=q.key;
 if(!q.list)return `<div class="unit"><div>${q.label}${q.hint&&!q.hint.includes('$')?'<small>'+q.hint+'</small>':''}</div><div class="counter">
 <button data-key="${key}" data-step="-1" aria-label="Fewer ${q.label}" ${v<=q.min?'disabled':''}>${glyph('minus')}</button>
 <output id="count-${key}">${v}</output>
 <button data-key="${key}" data-step="1" aria-label="More ${q.label}" ${v>=q.max?'disabled':''}>${icon('plus')}</button></div></div>`;
 const pressed=i=>q.multi?v.includes(i):i===v;
 return `<fieldset class="field ${solo?'solo':''}"><legend>${q.label}</legend><div class="opts ${q.multi?'multi':''}">${q.list.map((o,i)=>`<button data-q="${key}" data-index="${i}" aria-pressed="${pressed(i)}">${q.multi?'<span>'+icon('check')+'</span>':''}${o}</button>`).join('')}</div></fieldset>`;
}
function detailsView(){
 const id=current(),model=schema[id];
 return `<div class="svcHeading"><img alt="" src="assets/${id}-sm.webp"><div>${picked.size>1?'<small>Service '+(detail+1)+' of '+picked.size+'</small>':''}${heading(name(id))}</div></div>
 <p class="helper">${byId[id].desc}</p>
 <div class="groups">${model.groups.map((g,j)=>{
 const content=g.fields.map(q=>question(id,q,g.fields.length===1)).join('');
 const accordion=id==='cleaning'&&j>1;
 return accordion?'<details class="block"><summary>'+g.title+'</summary>'+content+'</details>':
 '<section class="block"><h3>'+g.title+'</h3>'+content+'</section>';
 }).join('')}</div>
 <div class="jobnote"><label for="notes">What should we know?</label><textarea id="notes" rows="3" maxlength="800" placeholder="${esc(model.hint)}">${esc(answers[id].notes)}</textarea><small>Notes guide your pro. Only the options above change your price.</small></div>
 ${answers[id].repeat===1?'<p class="helper">This booking covers one visit.</p>':''}`;
}
let addressTimer,searchSerial=0,requestController;
function stopSearch(){
 clearTimeout(addressTimer);searchSerial++;
 requestController?.abort();requestController=null;
}
function postalStatus(message,kind=''){
 const el=$('postalStatus');if(!el)return;
 el.textContent=message;el.dataset.state=kind;
}
function locatePostal(changed=false){
 stopSearch();
 const input=$('f-postal');
 if(!input)return;
 const street=fields.street||'',city=fields.city;
 const ref=city+'|'+Postal.key(street);
 if(changed&&fields.postalKey!==ref){
  fields.postal='';input.value='';fields.postalSource='';
  input.removeAttribute('aria-invalid');
 }
 fields.postalKey=ref;
 if(fields.postal){
  if(fields.postalSource==='manual')postalStatus('You can edit your postal code here.');
  else postalStatus('Postal code found. Check it and edit if needed.','ok');
  return;
 }
 if(!/^\d/.test(street)||street.length<5){postalStatus('Enter your address or fill in your postal code.');return}
 const serial=searchSerial;
 postalStatus('Checking your address…');
 addressTimer=setTimeout(async()=>{
  let code='';
  const fresh=()=>serial===searchSerial&&input.isConnected&&fields.postalKey===ref&&!input.value.trim();
  try{
   code=await Postal.lookup(city,street);
   if(!fresh())return;
   if(!code&&document.documentElement.dataset.postal==='canadapost'){
    requestController=new AbortController();
    const currentRequest=requestController;
    const timer=setTimeout(()=>currentRequest.abort(),4500);
    try{
     const r=await fetch('/api/postal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({city,street}),signal:requestController.signal});
     if(r.ok)code=Postal.pretty((await r.json()).postal);
    }finally{clearTimeout(timer)}
   }
  }catch{}
  if(!fresh())return;
  if(!code){postalStatus('No exact match. Enter your postal code manually.');return}
  fields.postal=input.value=code;fields.postalSource='lookup';
  input.removeAttribute('aria-invalid');
  if($('error'))$('error').textContent='';
  postalStatus('Postal code found. Check it and edit if needed.','ok');
 },350);
}
popup.addEventListener('focusout',e=>{
 if(e.target.id==='f-postal'&&Postal.pretty(e.target.value))fields.postal=e.target.value=Postal.pretty(e.target.value);
});

const field=(k,label,attrs='',wide=false)=>`<label for="f-${k}" class="${wide?'stretch':''}">${label}<input id="f-${k}" data-field="${k}" required maxlength="${k==='postal'?7:150}" value="${esc(fields[k])}" ${attrs}></label>`;
const select=(k,label,values)=>`<label for="f-${k}">${label}<select id="f-${k}" data-field="${k}">${values.map(v=>'<option '+(v===fields[k]?'selected':'')+'>'+v+'</option>').join('')}</select></label>`;
const days=()=>[...new Set(slots.map(s=>day.format(s.starts)))];
const times=()=>slots.filter(s=>day.format(s.starts)===fields.date).map(s=>`<button data-slot="${s.id}" aria-pressed="${s.id===fields.slot}">${hour.format(s.starts).replaceAll('.','').toUpperCase()}${s.urgent&&picked.has('cleaning')?'<small>Rush visit</small>':''}</button>`).join('');
function visitView(){
 slots=visitOptions();
 if(!slots.some(s=>s.id===fields.slot))fields.slot='';
 if(!days().includes(fields.date))fields.date=days()[0];
 return heading('Plan your visit')+`<p class="helper">Times are shown in Edmonton time. We’ll confirm availability.</p>
 <h3>Preferred day</h3>
 <div class="daytray">${days().map((d,i)=>{const t=slots.find(s=>day.format(s.starts)===d).starts;return '<button data-date="'+i+'" aria-label="'+d+'" aria-pressed="'+(d===fields.date)+'">'+fmt({weekday:'short'}).format(t)+'<b>'+fmt({day:'numeric'}).format(t)+'</b>'+fmt({month:'short'}).format(t)+'</button>'}).join('')}</div>
 <div id="times" class="opts">${times()}</div>
 <h3>Where should we come?</h3>
 <div class="inputgrid">${field('street','Street address & unit','autocomplete="street-address"',true)}${select('city','City',FunOrder.cityNames)}${field('postal','Postal code','autocomplete="postal-code" autocapitalize="characters" spellcheck="false" aria-describedby="postalStatus"')}</div>
 <p class="addressHelp" id="postalStatus" role="status" aria-live="polite"></p>
 <small class="attribution">Address data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>${document.documentElement.dataset.postal==='canadapost'?' · Unmatched addresses are checked with Canada Post.':''}</small>
 <h3>How can we reach you?</h3>
 <div class="inputgrid">${field('person','Full name','autocomplete="name"',true)}${field('phone','Mobile number','type="tel" autocomplete="tel"')}${select('reply','Reply by',['Text','Email','WhatsApp'])}${field('email','Email for your receipt','type="email" autocomplete="email"',true)}</div>
 <label class="optin"><input type="checkbox" data-field="remember" ${fields.remember?'checked':''}> Remember my contact details on this device</label>
 ${fields.saved?'<button class="text-link" data-forget>Forget me</button>':''}
 ${demo?'<p class="testnote">Test mode · Use fictional details. Test orders are saved on the server.</p>':''}`;

}
function describe(id){
 const a=answers[id];
 return FunOrder.questions(id).map(q=>{
 const v=a[q.key];
 if(!q.list)return v?q.label+' × '+v:'';
 if(q.multi)return v.map(i=>q.list[i]).join(', ');
 return q.list[v];
 }).filter(Boolean).join(' · ')+(a.notes?'\n'+a.notes:'');
}
function receipt(t,editable=false){
 return t.lines.map(({id,amount,parts},i)=>`<details class="receiptLine" ${parts.length>1?"open":""}><summary><span>${name(id)}</span><b>${cash(amount)}</b>${icon('down')}</summary>
 <small>All amounts include GST</small>
 ${parts.map(row=>'<div class="priceRow"><span>'+row.label+'</span><b>'+cash(row.amount)+'</b></div>').join('')}
 <p>${esc(describe(id))}</p>${editable?'<button class="edit" data-edit="'+i+'">Edit details '+glyph('edit')+'</button>':''}</details>`).join('')+
 `<div class="sumRows"><div class="priceRow"><span>Before tax</span><span>${cash(t.net)}</span></div><div class="priceRow"><span>GST (5%)</span><span>${cash(t.tax)}</span></div><div class="priceRow grand"><b>Total · CAD</b><b>${cash(t.total)}</b></div></div>`;
}
function reviewView(){
 const t=cost(),s=slots.find(x=>x.id===fields.slot);
 lastShown=t.total;const amount=cash(t.total);
 return `<section class="reveal">${heading('Your total')}<div class="bigmoney" aria-label="${amount} Canadian dollars" role="img"><div aria-hidden="true">${[...amount].map((c,i)=>'<span style="--delay:'+(i*46)+'ms">'+c+'</span>').join('')}</div></div>
 <p>CAD · Includes ${cash(t.tax)} GST</p><i>${icon('spark')}${icon('spark')}${icon('spark')}</i><img src="assets/sun.svg" alt=""></section>
 <div class="receipt">${receipt(t,true)}</div><h3>Your visit</h3>
 <section class="visitCard">${glyph('calendar')}<div><b>${fields.date} · ${hour.format(s.starts)}</b><small>Preferred arrival · Edmonton time</small>
 <p>${esc(fields.street)}, ${esc(fields.city)}, ${esc(fields.postal.toUpperCase())}</p><p>${esc(fields.person)} · ${esc(fields.phone)}<br>${esc(fields.email)}</p></div>
 <button data-visit aria-label="Edit visit">${glyph('edit')}</button></section>
 <h3>Payment method</h3>
 ${demo&&!offline?'<p class="testnote">Test · Use a Stripe test card only. No real charges or visits.</p>':''}
 <div id="payment" role="status">Loading secure payment…</div>
 <p class="sidenote">We’ll contact you to confirm your time. By paying, you agree to be contacted about this visit.</p>`;
}
function wizard(n,i=0){
 stopSearch();version++;payment?.element?.destroy();payment=null;
 screen=n;detail=i;
 const view=[chooseView,detailsView,visitView,reviewView][n]();
 show(`<div class="order">${topbar()}<div class="flow"><div class="stagebody">${view}</div></div>
 <div class="bottom"><p id="error" role="alert"></p><div class="buy"><div id="stepHint" aria-live="polite"></div><button class="btn" id="forward"></button></div></div></div>`,true);
 sync();refresh();
 if(n===2){locatePostal(fields.postalKey&&fields.postalKey!==fields.city+'|'+Postal.key(fields.street||''));const el=document.querySelector('[data-date][aria-pressed=true]');el.parentElement.scrollLeft=el.offsetLeft-10}
 if(n===1)for(const el of all('.groups details'))el.open=opened.get(current()+el.querySelector('summary').textContent)||false;
 if(n===3)mountStripe(version);
}
function refresh(){
 const has=picked.size>0;
 const t=has?cost():null;
 if(screen<2&&t?.error&&fields.slot&&t.error.includes('arrival time')){fields.slot='';return refresh()}
 const last=detail+1===picked.size;
 const n=picked.size;
 const next=['Continue',last?'Plan visit':'Next service','Review price',t?(demo?'Test pay ':'Pay ')+cash(t.total):''][screen];
 const message=['<b>'+n+(n===1?' service':' services')+'</b>Selected', '<b>'+ (detail+1)+' of '+n+'</b>Service details','<b>One step left</b>See your total','<b>Full payment</b>GST included'];
 $('stepHint').innerHTML=screen<3&&t&&!t.error?'<b>'+cash(t.total)+'</b>CAD · incl. GST':message[screen];
 
 $('forward').innerHTML=(screen===3?glyph('lock'):'')+next+(screen!==3?icon('arrow'):'');
 $('forward').disabled=busy||!has||(screen===3&&(!!t?.error||!payment?.ready));
 $('error').textContent=t?.error||'';
}
function jump(n){
 if(n===screen&&n!==1)return;
 if(!n)return wizard(0);
 if(!picked.size)return fail('Choose a service first.');
 if(n===1)return wizard(1);
 if(picked.has('cleaning')&&!roomRates.slice(0,6).some(([k])=>answers.cleaning[k])){
  wizard(1,[...picked].indexOf('cleaning'));return fail('Select at least one room.');
 }
 if(n===2)return wizard(2);
 if(screen!==2)wizard(2);
 advance();
}
function fail(message,el){
 $('error').textContent=message;
 if(el){el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby',el.id==='f-postal'?'postalStatus error':'error');el.focus({preventScroll:true});el.scrollIntoView({block:'center'})}
}
function advance(){
 if(busy)return;
 if(!screen){if(!picked.size)return fail('Choose a service first.');return wizard(1)}
 if(screen===1){
  if(current()==='cleaning'&&!roomRates.slice(0,6).some(([k])=>answers.cleaning[k]))return fail('Select at least one room.');
  return detail+1<picked.size?wizard(1,detail+1):wizard(2);
 }
 if(screen===2){
  if(!fields.slot)return fail('Choose a preferred arrival time.',document.querySelector('[data-slot]'));
  if(!fields.postal&&fields.street){
   const m=document.querySelector('[data-field="postal"]');
   const n=FunOrder.cityNames.indexOf(fields.city);
   if(n>=0&&fields.postalSource!=='manual'){
    const ref=fields.postalKey;
    $('forward').disabled=true;
    Postal.lookup(fields.city,fields.street).then(code=>{
     if(!m.isConnected)return; $('forward').disabled=false;if(ref!==fields.postalKey)return;
     if(m.value.trim()&&fields.postal)return advance();
     if(!code||fields.postalSource==='manual')return fail('Enter the postal code for your address.',m);
     fields.postal=m.value=code;fields.postalSource='lookup';
     advance();
    });return
   }
  }
  for(const el of all('[data-field][required]')){
   if(!el.checkValidity()||!el.value.trim())return fail('Check '+el.parentElement.firstChild.textContent.toLowerCase()+'.',el);
  }
  try{validateVisit(fields)}catch(e){return fail(e.message,document.querySelector('[data-field="'+(e.message.includes('postal')?'postal':e.message.includes('phone')?'phone':e.message.includes('street')?'street':e.message.includes('name')?'person':'email')+'"]'))}
  if(cost().error){fields.slot='';wizard(2);return fail('Choose a new arrival time.')}
  return wizard(3);
 }
 pay();
}
let stripeScript;
async function api(path,body){
 let response;
 try{response=await fetch('/api/'+path,{signal:AbortSignal.timeout(18000),method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}catch{throw Error('Connection interrupted. Check your connection and try again.')}
 const x=await response.json().catch(()=>({}));
 if(response.status===409&&path==='create')attempt=null;
 if(!response.ok)throw new Error(x.message||'Payment is unavailable. Try again shortly.');
 return x;
}
async function mountStripe(v){
 try{
  if(offline){
   $('payment').innerHTML='<p class="testnote">Open this page on the Fun Cleaning website to pay securely.</p>';return;
  }
  const cfg=await api('config',{});
  if(v!==version)return;
  if(demo||cfg.test!==false||cfg.catalogue!==FunOrder.catalogue)throw Error('Configuration mismatch');
  if(!cfg.key?.startsWith(demo?'pk_test_':'pk_live_'))throw Error('Wrong mode');
  stripeScript??=new Promise((ok,bad)=>{
   const script=document.createElement('script');script.src='https://js.stripe.com/endive/stripe.js';script.onload=ok;script.onerror=()=>{stripeScript=null;bad()};document.head.append(script);
  });
  const loading=stripeScript;
  const timeout=setTimeout(()=>{if(v===version&&!payment?.ready){if(loading===stripeScript)stripeScript=null;unavailable()}},18000);
  await loading;if(v!==version){clearTimeout(timeout);return}
  const stripe=Stripe(cfg.key),amount=lastShown;
  const elements=stripe.elements({mode:'payment',amount,currency:'cad',allowedPaymentMethodTypes:['card'],appearance:{theme:'stripe',variables:{colorPrimary:'#00624f',borderRadius:'12px'}}});
  const element=elements.create('payment');
  payment={stripe,elements,element,ready:false,amount};
  $('payment').textContent='';
  element.on('ready',()=>{clearTimeout(timeout);if(v===version){payment.ready=true;refresh()}});
  element.on('loaderror',()=>{clearTimeout(timeout);if(v===version)unavailable()});
  element.mount('#payment');
 }catch(e){if(v===version)unavailable()}
}
function unavailable(){
 version++;payment?.element?.destroy();payment=null;refresh();
 $('payment').innerHTML='<p>Online payment is unavailable. Your details are still here.</p><a class="link-action" href="sms:+17802322199">Text Fun Cleaning</a> <button type="button" class="edit" id="reconnect">Retry payment setup</button>';
 $('reconnect').onclick=()=>wizard(3);
 fail('Payment unavailable. Please try again later.');
}
function setBusy(value){
 busy=value;all('#popup button').forEach(b=>b.disabled=value);
 if(!value)refresh();
}
function complete(amount,id){
 const copy=items().map(({id})=>name(id)+'\n'+describe(id)).join('\n\n')+'\n'+fields.date+' · '+fields.street+'\nTotal CAD '+cash(amount);
 try{
  if(fields.remember){
   const {person,email,phone,reply}=fields;
   localStorage.setItem('funLiveContact',JSON.stringify({person,email,phone,reply,saved:true,remember:true}));
  }else localStorage.removeItem('funLiveContact');
 }catch{}
 busy=false;payment?.element?.destroy();payment=null;attempt=null;reset();
 show('<div class="pad success"><div class="tick">'+icon('check')+'</div>'+heading(demo?'Test payment received':'Payment received')+'<h3>'+cash(amount)+' CAD</h3><p class="ref">Order '+esc(id.slice(0,8).toUpperCase())+'</p><p>'+(demo?'Your test order was recorded. No money was taken and no visit was booked.':'Your visit is paid in full. We’ll contact you to confirm your time.')+'</p><button class="btn" data-close>Done</button><button class="edit" data-copy="'+esc(copy)+'">Copy details '+icon('copy')+'</button></div>');
}
function awaiting(id){
 busy=false;
 show('<div class="pad">'+heading('Checking payment')+'<p>We haven’t confirmed your payment yet. Please check its status before trying again.</p><button class="btn" id="retryStatus">Check status</button><p id="statusMsg" role="status"></p></div>');
 $('retryStatus').onclick=()=>verify(id);$('statusMsg').textContent='Order '+id.slice(0,8).toUpperCase()+' · Text us if the payment is still pending.';
}
async function verify(id){
 busy=true;
 try{
  const state=await api('status',{id});
  if(['refunded','partially_refunded'].includes(state.status)){
   try{sessionStorage.removeItem('pendingVisitLive')}catch{}
   busy=false;show('<div class="pad">'+heading('Refund update')+'<p>'+cash(state.refunded)+' CAD refunded.</p></div>');return
  }
  if(state.status==='paid'){
   if(!Number.isSafeInteger(state.amount)||(attempt?.id===id&&state.amount!==JSON.parse(attempt.payload).expected))throw Error('Amount mismatch');
   try{sessionStorage.removeItem('pendingVisitLive')}catch{}
   if(fields.street&&attempt?.id===id)complete(state.amount,id);
   else {busy=false;show('<div class="pad">'+heading(demo?'Test payment received':'Payment received')+'<p>Order '+esc(id.slice(0,8).toUpperCase())+' · '+cash(state.amount)+' CAD</p><p>'+(demo?'No real payment or visit.':'We’ll contact you to confirm your visit time.')+'</p><button class="btn" data-close>Done</button></div>')}
   return;
  }
  if(state.status==='failed'){
   try{sessionStorage.removeItem('pendingVisitLive')}catch{}
   if($('forward')){setBusy(false);fail('Payment wasn’t completed. Check your card and try again.');return}
   busy=false;show('<div class="pad">'+heading('Payment incomplete')+'<p>Your visit hasn’t been booked.</p><button class="btn" data-open="quote">Choose services</button></div>');return
  }
 }catch{}
 awaiting(id);
}
async function pay(){
 const t=cost();
 if(t.error||t.total!==lastShown){fields.slot='';wizard(2);fail('Your price or time has changed. Review your visit again.');return}
 setBusy(true);$('forward').textContent='Processing…';

 let confirming=false;
 try{
  const {stripe,elements,amount}=payment;
  if(t.total!==amount)throw Error('Please review your total again.');
  const check=await elements.submit();
  if(check.error)throw Error(check.error.message);
  let prior;try{prior=sessionStorage.getItem('pendingVisitLive')}catch{}
  if(prior&&/^[a-f0-9-]{36}$/.test(prior))return verify(prior);
  const order={items:items(),fields,attribution,expected:t.total};
  const payload=JSON.stringify(order);
  if(attempt?.payload!==payload)attempt={id:crypto.randomUUID(),payload};
  const intent=await api('create',{...order,id:attempt.id});
  if(intent.amount!==t.total||(!intent.paid&&!intent.pending&&!intent.secret))throw Error('Review your total again.');

  try{sessionStorage.setItem('pendingVisitLive',attempt.id)}catch{}
  if(intent.paid||intent.pending)return verify(attempt.id);
  confirming=true;
  const result=await stripe.confirmPayment({elements,clientSecret:intent.secret,confirmParams:{return_url:location.origin+'/?order='+attempt.id},redirect:'if_required'});
  if(result.error?.type==='validation_error'||result.error?.type==='card_error'){
   confirming=false;try{sessionStorage.removeItem('pendingVisitLive')}catch{}
   throw Error(result.error.message);
  }
  await verify(attempt.id);
 }catch(e){
  if(confirming)return verify(attempt.id);
  setBusy(false);fail(e.message||'Payment failed. Please try again.');
 }
}
popup.addEventListener('input',e=>{
 const b=e.target,k=b.dataset.field;
 if(b.id==='notes')answers[current()].notes=b.value;
 if(k){
  fields[k]=b.type==='checkbox'?b.checked:b.value.trim();
  b.removeAttribute('aria-invalid');
  if(k==='street'||k==='city')locatePostal(true);
  if(k==='postal'){
   stopSearch();fields.postalSource='manual';
   fields.postalKey=fields.city+'|'+Postal.key(fields.street||'');
   postalStatus('Use the postal code for this address.');
  }
 }
 if($('error'))$('error').textContent='';
});
async function copyText(t,b){
 try{await navigator.clipboard.writeText(t);if(popup.open)b.textContent='Copied';else notify('Number copied')}
 catch{window.prompt('Copy this text',t)}
}
document.addEventListener('click',e=>{
 if(busy)return;

 const b=e.target.closest('button,a');
 if(!b){if(e.target===popup){const r=popup.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)popup.close()} menus();return}
 const d=b.dataset;
 if(b.id==='hamb'){menus(!$('nav').classList.contains('open'));return}
 if(b.id==='svc'){menus($('nav').classList.contains('open'),$('menu').hidden);return}
 menus();
 if('close'in d)popup.close();
 else if(d.info)info(d.info);
 else if(d.open)openPanel(d.open);
 else if(d.start){e.preventDefault();picked.add(d.start);wizard(picked.size===1?1:0)}
 else if(d.city){fields.city=d.city;fields.slot='';wizard(0)}
 else if(d.filter){filter=d.filter;sync()}
 else if(d.room)room(d.room);
 else if(d.copy)copyText(d.copy,b);
 else if('clear'in d){reset();sync()}
 else if(d.pick){
  if(picked.has(d.pick))picked.delete(d.pick);else picked.add(d.pick);
  sync();if(popup.open)refresh();
 }
 else if(d.step){
  const k=d.key,a=answers[current()],q=FunOrder.questions(current()).find(x=>x.key===k);
  a[k]=Math.max(q.min,Math.min(q.max,a[k]+Number(d.step)));
  $('count-'+k).textContent=a[k];
  all('[data-key="'+k+'"]').forEach(x=>x.disabled=a[k]===(x.dataset.step==='1'?q.max:q.min));
  refresh();
 }
 else if(d.q){
  const id=current(),q=FunOrder.questions(id).find(x=>x.key===d.q),j=Number(d.index),a=answers[id];
  if(q.multi){const v=new Set(a[q.key]);if(v.has(j))v.delete(j);else v.add(j);a[q.key]=[...v]}
  else a[q.key]=j;
  all('[data-q="'+q.key+'"]').forEach(x=>x.setAttribute('aria-pressed',q.multi?a[q.key].includes(+x.dataset.index):x===b));
  refresh();
 }
 else if('date'in d){
  fields.date=days()[+d.date];fields.slot='';
  all('[data-date]').forEach(x=>x.setAttribute('aria-pressed',x===b));
  b.scrollIntoView({block:'nearest',inline:'center'});$('times').innerHTML=times();refresh();
 }
 else if(d.slot){fields.slot=d.slot;all('[data-slot]').forEach(x=>x.setAttribute('aria-pressed',x===b));refresh()}
 else if('forget'in d){try{localStorage.removeItem('funLiveContact')}catch{};['person','phone','email','remember','saved'].forEach(k=>delete fields[k]);wizard(2)}
 else if('back'in d){if(!screen)popup.close();else if(screen===1&&detail)wizard(1,detail-1);else wizard(screen-1,screen===2?picked.size-1:0)}
 else if('edit'in d)wizard(1,+d.edit);
 else if('visit'in d)wizard(2);
 else if('stage'in d)jump(Number(d.stage));
 else if(b.id==='forward')advance();
});
function route(){
 const hash=location.hash.slice(1),q=new URLSearchParams(location.search);
 const service=[hash,q.get('service')].find(id=>ids.includes(id));
 if(service){paused=true;go(ids.indexOf(service));picked.add(service);sync()}
 if(hash==='book'||hash==='quote'||hash==='request'){
  if(hash==='book'&&!picked.size)picked.add('cleaning');
  wizard(picked.size===1?1:0)
 }
 else if(hash==='terms')$('terms').open=true;
 else if(q.get('pay')==='deposit')openPanel('deposit');
 else if(['privacy','areas','deposit'].includes(hash))openPanel(hash);
}
let lastShown=0;
go(0);sync();
let pending=new URLSearchParams(location.search).get('order');
if(!offline&&!pending){try{pending=sessionStorage.getItem('pendingVisitLive')}catch{}}
if(!offline&&pending&&/^[0-9a-f-]{36}$/.test(pending)){history.replaceState(null,'','/');verify(pending)}
else route();
window.addEventListener('hashchange',()=>{if(!busy)route()});
