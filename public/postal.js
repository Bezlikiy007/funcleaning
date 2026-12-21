// Offline matches use only uniquely tagged address records. No centroids or postal prefixes.
globalThis.Postal=(()=>{
 const abbr={STREET:'ST',AVENUE:'AVE',ROAD:'RD',DRIVE:'DR',BOULEVARD:'BLVD',SQUARE:'SQ',PLACE:'PL',CRESCENT:'CRES',COURT:'CT',NORTHWEST:'NW',NORTHEAST:'NE',SOUTHWEST:'SW',SOUTHEAST:'SE',TRAIL:'TRL',LANE:'LN',TERRACE:'TERR',HIGHWAY:'HWY',PARKWAY:'PKWY'};
 const key=s=>s.normalize('NFKC').toUpperCase().replace(/[.]/g,'').replace(/\s+/g,' ').trim().split(' ').map(w=>abbr[w]||w).join(' ');
 const pretty=raw=>{
  const v=String(raw||'').replace(/\s/g,'').toUpperCase();
  return /^T\d[ABCEGHJKLMNPRSTVWXYZ]\d[ABCEGHJKLMNPRSTVWXYZ]\d$/.test(v)?v.slice(0,3)+' '+v.slice(3):'';
 };
 const tables={},loading={};
 const data=(n,rows)=>{tables[n]=rows};
 async function lookup(city,street){
  const n=FunOrder.cityNames.indexOf(city);
  if(n<0)return '';
  if(!tables[n]){
   loading[n]??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.onload=resolve;script.onerror=reject;script.src='assets/locality-'+n+'.js';document.head.append(script)
   });
   try{await loading[n]}catch{delete loading[n];return ''}
  }
  const k=key(street);
  if(!Object.hasOwn(tables[n]||{},k))return '';
  return pretty(tables[n][k]);
 }
 return {key,pretty,data,lookup};
})();
