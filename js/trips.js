// Trip overview, and the dialogs for trips and waypoints
const webUrl=u=>!u?'':/^https?:\/\//i.test(u)?u:'https://'+u;
async function shrink(file){const b=await createImageBitmap(file),c=document.createElement('canvas'),k=Math.min(1,600/Math.max(b.width,b.height));c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.7)}

let wayAt=null,wayEdit=null,tripEdit=null;
function openWay(w,pos){wayEdit=w;wayAt=pos;const f=$('wayForm');f.reset();
 f.elements.namedItem('type').innerHTML=pointTypeList().map(t=>`<option value="${esc(t.id)}">${esc(t.icon)} ${esc(t.name)}</option>`).join('');
 for(const k of['name','type','url','notes'])f.elements.namedItem(k).value=w?.[k]??(k=='type'?type:'');
 $('wayDlg').showModal()}
$('wayForm').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));d.url=webUrl(d.url.trim());
 if(wayEdit)Object.assign(wayEdit,d);else S.ways.push({...d,lat:wayAt[0],lon:wayAt[1]});
 type=d.type;$('wayDlg').close();save();plan()};

function renderTrips(){$('curName').textContent=current().name;
 $('futureOnly').checked=!!S.futureOnly;const today=new Date().setHours(0,0,0,0);
 // upcoming includes trips under way and trips without a date
 const list=S.trips.filter(t=>!S.futureOnly||!t.date||new Date(t.date+'T00:00').setDate(new Date(t.date+'T00:00').getDate()+t.ends.length)>=today);
 $('tripList').innerHTML=list.sort((a,b)=>(a.date||'9').localeCompare(b.date||'9')).map(t=>{
  const pts=mainSegs(t).flat(),m=pts.length?measure(pts):null,days=Math.ceil((new Date(t.date)-new Date().setHours(0,0,0,0))/864e5);
  const base=S.closet.filter(x=>x.kind=='base'&&t.trip[x.id]).reduce((a,x)=>{const p=t.trip[x.id];return a+x.g*p.n+x.parts.reduce((s,q)=>s+q.g*(p.parts[q.id]??q.count),0)},0);
  const dateLabel=t.date?`${new Date(t.date+'T00:00:00').toLocaleDateString()}${days>0?` · in ${days} days`:''}`:'No date set';
  return`<article class="card trip-card${t.id==S.cur?' active':''}">${t.photo?`<img class="cover" src="${esc(t.photo)}" alt="">`:'<div class="noimg">No picture yet</div>'}
  <div class="trip-card-body"><div class="trip-card-heading"><h3>${esc(t.name)}</h3><small>${esc(dateLabel)}</small></div>
  <div class="trip-metrics"><div><small>Route</small><b>${m?`${m.km.toFixed(1)} km`:'—'}</b></div><div><small>Ascent</small><b>${m?`${Math.round(m.up)} m`:'—'}</b></div><div><small>Days</small><b>${m?t.ends.length+1:'—'}</b></div><div><small>Base weight</small><b>${fmt(base)}</b></div></div>
  ${t.notes?`<p class="trip-notes">${esc(t.notes)}</p>`:''}
  <div class="row trip-actions"><button class="primary" data-open="${t.id}">Open trip</button><button data-edit="${t.id}">Edit</button><button data-done="${t.id}">Mark as done</button><button data-copy="${t.id}">Duplicate</button>${S.trips.length>1?`<button data-drop="${t.id}" aria-label="Delete trip">×</button>`:''}</div></div></article>`}).join('')||'<p class="mute">No upcoming trips. Plan a new one.</p>'}

function showScreen(name){
 for(const id of['trips','plan','gear','food','community','profilePage','hike'])$(id).hidden=id!=name;
 for(const[id,screen]of[['nPlan','plan'],['nGear','gear'],['nFood','food'],['nCommunity','community']])$(id).className=screen==name?'on':'';
 const inTrip=['plan','gear','food'].includes(name);for(const id of['nPlan','nGear','nFood','curName'])$(id).hidden=!inTrip;
 $('tripNav').hidden=name=='trips';document.querySelector('nav').hidden=name=='trips';
 if(name=='trips'){renderTrips();renderHome()}if(name=='plan'){plan();map?.invalidateSize()}if(name=='gear')renderGear();if(name=='food')renderFood();if(name=='community')renderFeed('communityList');if(name=='profilePage')renderProfile()}
$('tripNav').onclick=()=>showScreen('trips');
function openTrip(id){S.cur=id;day=0;activeId=null;drawing=true;branch=null;joinFrom=null;pick=null;stopPreview();save();showScreen('plan');renderGear();$('curName').textContent=current().name;
 const pts=S.segs.flat();if(pts.length)map?.fitBounds(pts.map(p=>[p[0],p[1]]))}
function editTrip(t){tripEdit=t;const f=$('tripForm');f.reset();tripPhoto.reset();if(t)for(const k of['name','date','notes'])f.elements.namedItem(k).value=t[k];$('tripDlg').showModal()}
const tripPhoto=photoSearch($('tripFind'),$('tripResults'),()=>$('tripForm').elements.namedItem('name').value);
$('newTrip').onclick=()=>editTrip(null);
$('tripForm').onsubmit=async e=>{e.preventDefault();const d=new FormData(e.target),file=d.get('photo');let photo=tripEdit?.photo||'';
 if(file.size)try{photo=await shrink(file)}catch(err){alert('That picture could not be read.')}
 let found=d.get('url')||tripPhoto.get();if(found.includes('th?id='))found+='&w=900';if(found)photo=found;
 const info={name:d.get('name'),date:d.get('date'),notes:d.get('notes'),photo};
 $('tripDlg').close();
 if(tripEdit){Object.assign(tripEdit,info);save();renderTrips()}
 else{const t={id:uid(),...info,legs:[],ends:[],ways:[],trip:{}};S.trips.push(t);openTrip(t.id)}};
$('tripList').onclick=e=>{const d=e.target.dataset,find=id=>S.trips.find(t=>t.id==id);
 if(d.open)openTrip(d.open);
 if(d.done)openLog(null,d.done);
 if(d.edit)editTrip(find(d.edit));
 if(d.copy){const t=structuredClone(find(d.copy));t.id=uid();t.name+=' (copy)';S.trips.push(t);save();renderTrips()}
 if(d.drop&&confirm('Delete this trip with its route and pack list?')){S.trips=S.trips.filter(t=>t.id!=d.drop);if(!current())S.cur=S.trips[0].id;save();plan();renderGear();renderTrips()}};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
