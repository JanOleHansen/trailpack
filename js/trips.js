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

const isUpcoming=t=>{if(t.done)return false;if(!t.date)return true;const end=new Date(t.date+'T00:00');end.setDate(end.getDate()+t.ends.length);return end>=new Date().setHours(0,0,0,0)};
function renderTrips(){$('curName').textContent=current().name;
 $('showAll').className=S.futureOnly?'':'on';$('showUpcoming').className=S.futureOnly?'on':'';
 $('tripList').innerHTML=S.trips.filter(t=>!S.futureOnly||isUpcoming(t)).sort((a,b)=>(a.date||'9').localeCompare(b.date||'9')).map(t=>{
  const pts=mainSegs(t).flat(),m=pts.length?measure(pts):null,days=Math.ceil((new Date(t.date+'T00:00')-new Date().setHours(0,0,0,0))/864e5);
  const when=t.date?new Date(t.date+'T00:00').toLocaleDateString()+(days>1?`, in ${days} days`:days==1?', tomorrow':days==0?', today':''):'No date yet';
  const route=m?`${m.km.toFixed(1)} km, ${Math.round(m.up)} m ascent, ${t.ends.length+1} ${t.ends.length?'days':'day'}`:'No route yet';
  return`<article class="trip">
  <button class="trip-main" data-open="${t.id}">${t.photo?`<img src="${esc(t.photo)}" alt="">`:'<span class="thumb-empty">⛰️</span>'}<span><b>${esc(t.name)}</b><small>${esc(when)}${t.done?' <em>Done</em>':''}</small><small>${route}</small>${tripFaces(t)}</span></button>
  <div class="trip-buttons">${t.done?`<button data-view="${esc(t.done)}">View hike</button>`:`<button data-done="${t.id}">Mark as done</button>`}
  <details class="more"><summary>More</summary><div class="row"><button data-edit="${t.id}">Edit details</button><button data-copy="${t.id}">Duplicate</button>${S.trips.length>1?`<button data-drop="${t.id}">Delete</button>`:''}</div></details></div></article>`}).join('')||'<p class="mute">No upcoming hikes. Plan a new one.</p>'}

let screenNow='trips',hikeFrom='trips',reopenFriend=0;
function showScreen(name){
 if(name=='hike'&&screenNow!='hike')hikeFrom=screenNow;screenNow=name;
 $('tripNav').textContent=name=='hike'&&hikeFrom!='trips'?'← Back':'← Trips';
 for(const id of['trips','plan','gear','food','profilePage','hike','group','friends'])$(id).hidden=id!=name;
 for(const[id,screen]of[['nPlan','plan'],['nGear','gear'],['nFood','food'],['nGroup','group']])$(id).className=screen==name?'on':'';
 const inTrip=['plan','gear','food','group'].includes(name);if(name=='group')refreshGroup();if(name=='trips')loadGroups();if(name=='friends')renderFriends();for(const id of['nPlan','nGear','nFood','nGroup','curName'])$(id).hidden=!inTrip;
 $('accountBtn').hidden=name=='trips';
 $('tripNav').hidden=name=='trips';document.querySelector('nav').hidden=!inTrip;
 if(name=='trips'){renderTrips();renderHome()}if(name=='plan'){setMode('');plan();map?.invalidateSize()}if(name=='gear')renderGear();if(name=='food')renderFood();if(name=='profilePage'){renderProfile();$('language').value=S.account.language}}
$('tripNav').onclick=()=>{if(screenNow!='hike')return showScreen('trips');
 history.replaceState(null,'',location.pathname);showScreen(hikeFrom);
 if(hikeFrom=='friends'&&reopenFriend)showFriend(reopenFriend)};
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
$('tripList').onclick=async e=>{const d=e.target.closest('button')?.dataset||{},find=id=>S.trips.find(t=>t.id==id);
 if(d.open)openTrip(d.open);
 if(d.done)openLog(null,d.done);
 if(d.view)openHike(d.view);
 if(d.edit)editTrip(find(d.edit));
 if(d.copy){const t=structuredClone(find(d.copy));t.id=uid();t.name+=' (copy)';delete t.done;delete t.group;S.trips.push(t);save();renderTrips()}
 if(d.drop&&(await uiConfirm('Delete this trip with its route and pack list?'))){S.trips=S.trips.filter(t=>t.id!=d.drop);if(!current())S.cur=S.trips[0].id;save();plan();renderGear();renderTrips()}};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());

$('showAll').onclick=()=>{S.futureOnly=false;save();renderTrips()};
$('showUpcoming').onclick=()=>{S.futureOnly=true;save();renderTrips()};
