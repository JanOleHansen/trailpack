// Shared helpers and saved data
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const TRANSIT_POINT_TYPES=[
 {id:'train',name:'Train stations',icon:'🚉'},
 {id:'bus',name:'Bus stations',icon:'🚌'}
];
const DEFAULT_POINT_TYPES=[
 {id:'camp',name:'Campsites',icon:'⛺'},
 {id:'water',name:'Water',icon:'💧'},
 {id:'shop',name:'Shops',icon:'🛒'},
 ...TRANSIT_POINT_TYPES,
 {id:'other',name:'Other',icon:'📍'}
];
const DEFAULT_ACCOUNT={name:'',age:'',speed:4,photo:'',language:'en'};

// closet: every item you own. trip: what is packed, as {itemId:{n, parts:{partId:count}}}
let S={account:{...DEFAULT_ACCOUNT},anchors:[],segs:[],ends:[],ways:[],trip:{},closet:[
 {id:'pack',name:'Rab Muon 50',cat:'Backpack',g:700,price:0,kind:'base',parts:[{id:'brain',name:'Brain (lid)',g:100,price:0,count:1}]},
 {id:'bag',name:'Food bag 5 L',cat:'Backpack',g:90,price:0,kind:'base',parts:[]}]};
// data from the earlier browser-only version is imported into the first account
try{const old=localStorage.trailpackImported?null:JSON.parse(localStorage.trailpack);
 if(old){if(old.gear){ // convert data from the first draft
   old.closet=old.gear.map(({n,...x})=>({...x,id:String(x.id),parts:[]}));
   old.trip=Object.fromEntries(old.gear.filter(x=>x.n).map(x=>[x.id,{n:x.n,parts:{}}]));delete old.gear}
  S=old}}catch(e){}
function normalizeAccount(){
  const raw=S.account&&typeof S.account==='object'&&!Array.isArray(S.account)?S.account:{};
  const age=Number(raw.age),speed=Number(raw.speed);
  S.account={...DEFAULT_ACCOUNT,...raw,
   name:typeof raw.name==='string'?raw.name.slice(0,80):'',
   age:raw.age===''||raw.age==null||!Number.isInteger(age)||age<0||age>120?'':age,
   speed:Number.isFinite(speed)&&speed>=.5&&speed<=12?speed:DEFAULT_ACCOUNT.speed,
   photo:typeof raw.photo==='string'&&raw.photo.startsWith('data:image/')?raw.photo:'',
   language:raw.language==='de'?'de':'en',
   bodyKg:+raw.bodyKg>=35&&+raw.bodyKg<=200?+raw.bodyKg:'',
   dailyKcal:+raw.dailyKcal>=1000&&+raw.dailyKcal<=9000?+raw.dailyKcal:''};
}
normalizeAccount();
if(!Array.isArray(S.recipes))S.recipes=[];
if(!Array.isArray(S.pointTypes)||!S.pointTypes.length)S.pointTypes=structuredClone(DEFAULT_POINT_TYPES);
function migratePointTypes(){
 if(Number(S.pointTypeDefaultsVersion)>=1)return false;
 const ids=new Set(S.pointTypes.map(t=>t.id));
 S.pointTypes.push(...TRANSIT_POINT_TYPES.filter(t=>!ids.has(t.id)).map(t=>({...t})));
 S.pointTypeDefaultsVersion=1;return true
}
const pointTypeList=()=>S.pointTypes;
const pointType=id=>pointTypeList().find(t=>t.id==id);
const pointTypeIcon=id=>pointType(id)?.icon||'📍';
// every trip has its own route, waypoints and pack; the closet is shared
const TRIPKEYS=['ends','ways','trip'],OLDKEYS=['anchors','segs',...TRIPKEYS];
if(!S.trips){const first={id:uid(),name:'My first trip',date:'',notes:'',photo:''};OLDKEYS.forEach(k=>{first[k]=S[k];delete S[k]});S.trips=[first];S.cur=first.id}
const current=()=>S.trips.find(t=>t.id==S.cur);
TRIPKEYS.forEach(k=>Object.defineProperty(S,k,{get:()=>current()[k],set:v=>{current()[k]=v}}));
// saving: changes are collected and sent to the server one request at a time
let version=0,ready=false,dirty=false,sending=false,timer,accountName='';
// a copy of the signed-in user's data for offline start-up (sw.js reads the same cache)
const DATA_CACHE='trailpack-data';
const cacheState=data=>self.caches?.open(DATA_CACHE).then(c=>c.put('api/state',new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}}))).catch(()=>{});
const forgetData=async()=>{try{await self.caches?.delete(DATA_CACHE)}catch(e){}};
const status=text=>{$('saveState').textContent=text};
function save(){if(!ready)return;dirty=true;status('Saving…');clearTimeout(timer);timer=setTimeout(flush,600)}
async function flush(){if(sending||!dirty)return;sending=true;dirty=false;
 try{const body=JSON.stringify({state:S,version});const r=await fetch('api/state',{method:'PUT',headers:{'Content-Type':'application/json'},body});
  if(r.status==409){ready=false;flash('Your data was changed in another tab or device. The page reloads with that version.');return location.reload()}
  if(r.status==401){ready=false;flash('You were signed out. Please sign in again.');return location.reload()}
  if(!r.ok)throw r.status;version=(await r.json()).version;cacheState({state:JSON.parse(body).state,version,accountName});status(dirty?'Saving…':'Saved')}
 catch(e){dirty=true;status('Not saved. Retrying…');clearTimeout(timer);timer=setTimeout(flush,5000)}
 finally{sending=false}
 if(dirty&&$('saveState').textContent=='Saving…')flush()}
addEventListener('beforeunload',e=>{if(dirty||sending)e.preventDefault()});
