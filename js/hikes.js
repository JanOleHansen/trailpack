// Logged hikes: profile, community, hike page, photos and trail notes
const PINS=[['🌳','Fallen tree'],['🥪','Lunch spot'],['💧','Water'],['⛺','Camp spot'],['🌄','View'],['⚠️','Hazard'],['🟤','Mud'],['🐄','Animals']];
let hike=null,hikeDay=0,placing=null,pinAt=null,pinEdit=null,photoAt=0,logEdit=null;
const maps={};

async function api(path,method='GET',body){
 const r=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body&&JSON.stringify(body)});
 if(!r.ok)throw new Error(r.status==404?'This hike is not available.':r.status==401?'Please sign in again.':'The server could not do that.');
 return r.json()}
const fail=e=>alert(e.message);
function hikeLeaflet(id){if(!window.L)return;
 if(!maps[id]){const m=L.map(id).setView([47.27,11.4],6);
  L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© OpenStreetMap contributors, SRTM, OpenTopoMap (CC-BY-SA)'}).addTo(m);
  maps[id]={m,layer:L.layerGroup().addTo(m)};
  if(id=='hikeMap')m.on('click',hikeClick)}
 maps[id].m.invalidateSize();maps[id].layer.clearLayers();return maps[id]}
const fit=(m,pts)=>{if(pts.length)m.fitBounds(pts,{padding:[30,30],maxZoom:15})};

// ---------- lists ----------
const dateText=h=>h.date?new Date(h.date+'T00:00').toLocaleDateString():'No date';
const stats=h=>[['Distance',h.km?h.km.toFixed(1)+' km':'—'],['Moving time',h.secs?hm(h.secs/3600):'—'],['Avg speed',h.km&&h.secs?(h.km/(h.secs/3600)).toFixed(1)+' km/h':'—'],['Ascent',h.km?Math.round(h.up)+' m':'—'],['Duration',h.count+(h.count>1?' days':' day')]].map(([a,b])=>`<div><small>${a}</small><b>${b}</b></div>`).join('');
// The route drawn on its own, scaled to fit
function outline(lines){const all=lines.flat();if(all.length<2)return'';
 const k=Math.cos(all[0][0]*Math.PI/180),xs=all.map(p=>p[1]*k),ys=all.map(p=>-p[0]),min=a=>a.reduce((m,v)=>Math.min(m,v)),max=a=>a.reduce((m,v)=>Math.max(m,v));
 const x0=min(xs),y0=min(ys),w=max(xs)-x0,h=max(ys)-y0,z=Math.min(360/(w||1e-9),160/(h||1e-9));
 const at=p=>[20+(360-w*z)/2+(p[1]*k-x0)*z,20+(160-h*z)/2+(-p[0]-y0)*z].map(v=>v.toFixed(1));
 const dot=(p,c)=>{const[x,y]=at(p);return`<circle cx="${x}" cy="${y}" r="5" class="${c}"/>`};
 return`<svg class="outline" viewBox="0 0 400 200" role="img" aria-label="Route outline">${lines.map(l=>`<polyline points="${l.map(p=>at(p).join(',')).join(' ')}"/>`).join('')}${dot(all[0],'start')}${dot(all.at(-1),'finish')}</svg>`}
const face=(name,photo)=>photo?`<img class="face" src="${esc(photo)}" alt="">`:`<span class="face" aria-hidden="true">${esc((name||'?').slice(0,1).toUpperCase())}</span>`;
const feedCard=h=>{const route=outline(h.line),cover=h.cover?`<div class="post-cover"><img src="/api/photos/${h.cover}" alt="" loading="lazy"></div>`:'';
 return`<article class="card post" data-hike="${h.id}">
 <div class="post-by">${face(h.author,h.avatar)}<div><b>${esc(h.author)}</b><small>Hiked ${esc(dateText(h))}</small></div>${h.cheers?`<small class="post-cheers">👏 ${h.cheers}</small>`:''}</div>
 <div class="post-media${cover&&route?'':' solo'}">${cover}${route}${cover||route?'':'<div class="post-none">⛰️</div>'}</div>
 <div class="post-body"><h3><button data-hike="${h.id}">${esc(h.title)}</button></h3><div class="post-stats">${stats(h)}</div></div></article>`};
const ownActions=h=>`<div class="row own"><button data-hedit="${h.id}">Edit</button><button data-hshare="${h.id}">${h.shared?'Make private':'Make public'}</button><button data-hdrop="${h.id}">Delete</button></div>`;
const hikeCard=h=>`<article class="card"><h3>${esc(h.title)}</h3><small>${h.shared?'Public':'Only you'}, ${esc(dateText(h))}</small>
 <p>${h.km?`${h.km.toFixed(1)} km, ${Math.round(h.up)} m ascent, `:''}${h.count} ${h.count>1?'days':'day'}${h.secs?`, ${hm(h.secs/3600)}`:''}${h.cheers?`, 👏 ${h.cheers}`:''}</p><div class="row own"><button data-hike="${h.id}">View hike</button></div>${ownActions(h)}</article>`;
// Newest post first
function fillFeed(id,list){const posts=list.filter(h=>h.shared).sort((a,b)=>b.posted-a.posted||b.id-a.id);
 $(id).innerHTML=posts.map(feedCard).join('')||'<p class="mute">No shared hikes yet. Log a hike and make it public.</p>'}
async function renderFeed(id){try{fillFeed(id,await api('hikes'))}catch(e){$(id).innerHTML=`<p class="mute">${esc(e.message)}</p>`}}
// Landing page: your profile and completed hikes, then everyone's posts
async function renderHome(){const a=S.account;$('homeProfile').innerHTML=`${face(a.name,a.photo)}<h2>${esc(a.name||'Your profile')}</h2>`;
 try{const all=await api('hikes'),mine=all.filter(h=>h.mine),sum=k=>mine.reduce((n,h)=>n+h[k],0);
  $('homeTotals').innerHTML=[['Hikes',mine.length],['Days out',sum('count')],['Distance',sum('km').toFixed(0)+' km'],['Ascent',Math.round(sum('up'))+' m']].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('');
  $('homeDone').innerHTML=mine.map(h=>`<div class="done-item"><button class="done-row" data-hike="${h.id}">${h.cover?`<img src="/api/photos/${h.cover}" alt="" loading="lazy">`:'<span class="noimg">🥾</span>'}<span><b>${esc(h.title)}</b><small>${esc(dateText(h))}${h.km?`, ${h.km.toFixed(1)} km`:''}, ${h.count} ${h.count>1?'days':'day'}${h.secs?`, ${hm(h.secs/3600)}`:''}, ${h.shared?'Public':'Only you'}</small></span></button>${ownActions(h)}</div>`).join('')||'<p class="mute">No completed hikes yet. Log one, or mark a planned trip as done.</p>';
  fillFeed('homeFeed',all)}catch(e){$('homeFeed').innerHTML=`<p class="mute">${esc(e.message)}</p>`}}
$('homeLog').onclick=()=>openLog();
$('homeAll').onclick=()=>showScreen('profilePage');
async function renderProfile(){$('profileName').textContent=S.account.name||'Your hikes';renderLocker();
 try{const list=(await api('hikes')).filter(h=>h.mine),sum=k=>list.reduce((a,h)=>a+h[k],0);
  $('totals').innerHTML=[['Hikes',list.length],['Days out',sum('count')],['Distance',sum('km').toFixed(0)+' km'],['Ascent',Math.round(sum('up'))+' m'],['Longest',Math.max(0,...list.map(h=>h.km)).toFixed(0)+' km']].map(([a,b])=>`<div><small>${a}</small><b>${b}</b></div>`).join('');
  $('myHikes').innerHTML=list.map(hikeCard).join('')||'<p class="mute">No hikes yet. Log one with a GPS track, or mark a trip as done.</p>'}catch(e){fail(e)}}
for(const id of['homeFeed','homeDone','myHikes'])$(id).onclick=async e=>{const b=e.target.closest('[data-hike],[data-hedit],[data-hshare],[data-hdrop]');if(!b)return;const{hike:view,hedit,hshare,hdrop}=b.dataset;
 try{if(view)return openHike(view);
  if(hdrop)return await dropHike(+hdrop);
  const h=await api('hikes/'+(hedit||hshare));if(hedit)return openLog(h);
  if(!h.shared&&!(await uiConfirm('Make this hike public? Other users will see it.')))return;
  await api('hikes/'+h.id,'PUT',{shared:!h.shared,data:h.data});refresh()}catch(err){fail(err)}};
const refresh=()=>{if(!$('profilePage').hidden)renderProfile();else{renderTrips();renderHome()}};
async function dropHike(id){if(!(await uiConfirm('Delete this hike with its photos and notes?')))return;
 await api('hikes/'+id,'DELETE');S.trips.forEach(t=>{if(t.done==id)delete t.done});save();
 if($('hike').hidden)return refresh();history.replaceState(null,'',location.pathname);showScreen('profilePage')}

// ---------- gear locker on the profile (the same closet the trips pack from) ----------
function renderLocker(){const cats=closetCategories();
 $('lockerSum').textContent=`${S.closet.length} items, ${fmt(S.closet.reduce((a,x)=>a+ownedWeight(x),0))}`;
 $('locker').innerHTML=cats.map(c=>`<h3 class="locker-cat">${esc(c)}</h3><div class="grid">${S.closet.filter(x=>x.cat==c).map(x=>`<article class="card gearcard">${img(x)}<h3>${esc(x.name)}<span>${fmt(ownedWeight(x))}</span></h3><small>${esc(KINDS[x.kind])}${x.parts.length?`, ${x.parts.length} sub-items`:''}${warmthLabel(x)?`, ${esc(warmthLabel(x))}`:''}${priceOf(x)?`, €${priceOf(x)}`:''}</small><div class="row"><button data-gearedit="${esc(x.id)}">Edit</button><button data-geardrop="${esc(x.id)}" aria-label="Delete ${esc(x.name)}">×</button></div></article>`).join('')}</div>`).join('')||'<p class="mute">Your locker is empty. Add your first item.</p>'}
function profileTab(locker){$('hikesTab').hidden=locker;$('lockerTab').hidden=!locker;$('tabHikes').className=locker?'':'on';$('tabLocker').className=locker?'on':''}
$('tabHikes').onclick=()=>profileTab(false);$('tabLocker').onclick=()=>profileTab(true);
$('lockerAdd').onclick=()=>openEditor();
$('locker').onclick=async e=>{const{gearedit,geardrop}=e.target.dataset;if(gearedit)openEditor(find(gearedit));
 if(geardrop&&(await uiConfirm('Delete this item from your locker and all trips?'))){S.closet=S.closet.filter(x=>x.id!=geardrop);S.trips.forEach(t=>delete t.trip[geardrop]);save();renderLocker()}};

// ---------- logging a hike ----------
const localDate=ms=>new Date(ms-new Date(ms).getTimezoneOffset()*60000).toISOString().slice(0,10);
const thin=d=>{const step=Math.ceil(d.length/2000)||1;return d.filter((_,i)=>i%step==0||i==d.length-1).map(p=>[p[0],p[1],p[2]??null])};
// Track times are not uploaded; they stay in this browser for placing photos by time
async function readGpx(files){const parts=[];
 for(const file of files){const x=new DOMParser().parseFromString(await file.text(),'application/xml');
  let nodes=[...x.querySelectorAll('trkpt')];if(!nodes.length)nodes=[...x.querySelectorAll('rtept')];
  const pts=nodes.map(n=>{const ele=n.querySelector('ele'),time=n.querySelector('time');return[+n.getAttribute('lat'),+n.getAttribute('lon'),ele?+ele.textContent:null,time?Date.parse(time.textContent):null]}).filter(p=>Number.isFinite(p[0])&&Number.isFinite(p[1]));
  if(!pts.length)throw new Error(`No track found in ${file.name}.`);parts.push(pts)}
 parts.sort((a,b)=>(a[0][3]||0)-(b[0][3]||0));
 const all=parts.flat();if(!all.every(p=>p[3]))return{days:parts,date:''};
 const byDate=new Map();all.forEach(p=>{const d=localDate(p[3]);if(!byDate.has(d))byDate.set(d,[]);byDate.get(d).push(p)});
 return{days:[...byDate.values()],date:[...byDate.keys()][0]}}
// Time spent walking: gaps over 5 minutes and near standstill don't count
const movingSecs=days=>days.reduce((sum,d)=>sum+d.reduce((a,p,i)=>{if(!i||!p[3]||!d[i-1][3])return a;const s=(p[3]-d[i-1][3])/1000;return s>0&&s<=300&&L.latLng(d[i-1][0],d[i-1][1]).distanceTo([p[0],p[1]])/s>=.3?a+s:a},0),0);
function tripDays(t){const pts=mainSegs(t).flat();if(!pts.length)return[];const m=measure(pts),cuts=[0,...t.ends,m.km];
 return cuts.slice(1).map((end,i)=>pts.filter((_,j)=>m.cum[j]>=cuts[i]&&m.cum[j]<=end)).filter(d=>d.length)}
function fillFromTrip(id){const t=S.trips.find(x=>x.id==id),f=$('logForm').elements;if(!t)return;
 f.namedItem('title').value=t.name;f.namedItem('date').value=t.date;f.namedItem('count').value=tripDays(t).length||t.ends.length+1}
function openLog(edit,tripId){logEdit=edit;const form=$('logForm'),f=form.elements;form.reset();$('logError').textContent='';
 $('logTitle').textContent=edit?'Edit hike':'Log a hike';$('logSource').hidden=!!edit;
 f.namedItem('trip').innerHTML='<option value="">None</option>'+S.trips.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
 if(tripId){f.namedItem('trip').value=tripId;fillFromTrip(tripId)}
 if(edit){for(const k of['title','date','notes','count'])f.namedItem(k).value=edit.data[k];f.namedItem('shared').checked=edit.shared;f.namedItem('hideEnds').checked=edit.data.hideEnds;const min=Math.round((edit.data.secs||0)/60);f.namedItem('hours').value=min?Math.floor(min/60):'';f.namedItem('mins').value=min?min%60:'';for(const k of['km','up'])f.namedItem(k).value=edit.data[k]?+edit.data[k].toFixed(k=='km'?2:0):''}
 $('logDlg').showModal()}
$('logHike').onclick=()=>openLog();
$('logForm').elements.namedItem('trip').onchange=e=>fillFromTrip(e.target.value);
$('logForm').onsubmit=async e=>{e.preventDefault();const f=e.target.elements,val=k=>f.namedItem(k).value,button=e.submitter;button.disabled=true;
 try{let data=logEdit?.data,times=[];
  if(!data){const files=[...f.namedItem('gpx').files],trip=S.trips.find(t=>t.id==val('trip'));
   const got=files.length?await readGpx(files):{days:trip?tripDays(trip):[],date:''};
   const stats=got.days.map(measure);times=files.length?got.days.flat().filter(p=>p[3]).map(p=>[p[0],p[1],p[3]]):[];
   data={days:got.days.map(thin),pins:[],secs:files.length?movingSecs(got.days):0,km:stats.reduce((a,s)=>a+s.km,0),up:stats.reduce((a,s)=>a+s.up,0)};
   if(got.date&&!val('date'))f.namedItem('date').value=got.date;
   if(files.length)f.namedItem('count').value=Math.max(got.days.length,+val('count'))}
  Object.assign(data,{title:val('title'),date:val('date'),notes:val('notes'),count:+val('count'),hideEnds:f.namedItem('hideEnds').checked});
  if(val('hours')||val('mins'))data.secs=val('hours')*3600+val('mins')*60;else if(logEdit)data.secs=0;
  for(const k of['km','up'])if(val(k))data[k]=+val(k);else if(logEdit)data[k]=0;
  const body={data,shared:f.namedItem('shared').checked};
  const id=logEdit?(await api('hikes/'+logEdit.id,'PUT',body),logEdit.id):(await api('hikes','POST',body)).id;
  if(times.length)try{const step=Math.ceil(times.length/3000);localStorage['times'+id]=JSON.stringify(times.filter((_,i)=>i%step==0))}catch(err){}
  const planned=!logEdit&&S.trips.find(t=>t.id==val('trip'));if(planned){planned.done=id;save()}
  $('logDlg').close();if(logEdit&&$('hike').hidden)refresh();else openHike(id)}
 catch(err){$('logError').textContent=err.message}finally{button.disabled=false}};

// ---------- one hike ----------
async function openHike(id){try{const next=await api('hikes/'+id);hike=next;hikeDay=0;placing=null;history.replaceState(null,'','#hike='+hike.id);showScreen('hike');renderHike(true)}catch(e){fail(e)}}
const reload=async()=>{hike=await api('hikes/'+hike.id);renderHike()};
// Which day a position belongs to: the day whose track passes closest
function dayOf(lat,lon){let best=0,d=1e12;hike.data.days.forEach((day,i)=>day.forEach(p=>{const x=(p[0]-lat)**2+((p[1]-lon)*.7)**2;if(x<d){d=x;best=i+1}}));return best}
const inDay=(lat,lon)=>!hikeDay||lat==null||dayOf(lat,lon)==hikeDay;
function renderHike(zoom){const d=hike.data,mine=hike.mine;
 $('hikeDays').innerHTML=d.days.length>1?['Whole',...d.days.map((_,i)=>'Day '+(i+1))].map((x,i)=>`<button data-hikeday="${i}" class="${i==hikeDay?'on':''}">${x}</button>`).join(''):'';
 const s=hikeDay?measure(d.days[hikeDay-1]):d;
 $('hikeInfo').innerHTML=`<h3>${esc(d.title)}</h3><small>${mine?'':esc(hike.author)+', '}${esc(dateText(d))}, ${d.count} ${d.count>1?'days':'day'}</small>
  ${d.days.length?`<p>${s.km.toFixed(1)} km, ${Math.round(s.up)} m ascent${!hikeDay&&d.secs?`, ${hm(d.secs/3600)} moving, ${(d.km/(d.secs/3600)).toFixed(1)} km/h`:''}</p>`:'<p class="mute">No GPS track for this hike.</p>'}<p class="pre">${esc(d.notes)}</p>
  <div class="row"><button data-act="cheer" aria-pressed="${hike.cheered}" class="${hike.cheered?'on':''}">👏 Cheer ${hike.cheers||''}</button>
  ${d.days.length?'<button data-act="plan">Plan this hike</button><button data-act="gpx">Download GPX</button>':''}
  ${hike.shared?'<button data-act="link">Copy link</button>':''}${mine?'<button data-act="edit">Edit</button><button data-act="delete">Delete hike</button>':''}</div>`;
 const photos=hike.photos.map((p,i)=>({...p,i})).filter(p=>inDay(p.lat,p.lon));
 $('hikePhotos').innerHTML=photos.map(p=>`<button class="shot" data-photo="${p.i}" aria-label="Open photo ${p.i+1}"><img src="${esc(p.thumb)}" alt="">${p.lat==null?'<small>Not on map</small>':''}</button>`).join('')||'<p class="mute">No photos yet.</p>';
 const pins=d.pins.map((p,i)=>({...p,i})).filter(p=>inDay(p.lat,p.lon));
 $('hikePins').innerHTML=pins.map(p=>`<div class="item"><span>${esc(p.icon)} ${esc(p.text)}</span>${mine?`<button data-pinedit="${p.i}">Edit</button><button data-pindrop="${p.i}" aria-label="Delete note">×</button>`:''}</div>`).join('')||'<p class="mute">No notes yet.</p>';
 $('hikeComments').innerHTML=hike.comments.map(c=>`<p><b>${esc(c.author)}</b> ${esc(c.text)}</p>`).join('');
 $('addPhotos').hidden=$('addPin').hidden=!mine;$('commentForm').hidden=!hike.shared;
 const v=hikeLeaflet('hikeMap');if(!v)return;const all=[];
 d.days.forEach((day,i)=>{if(!day.length||hikeDay&&hikeDay!=i+1)return;const line=day.map(p=>[p[0],p[1]]);all.push(...line);L.polyline(line,{color:COLORS[i%COLORS.length],weight:4}).bindTooltip('Day '+(i+1),{sticky:true}).addTo(v.layer)});
 pins.forEach(p=>{all.push([p.lat,p.lon]);L.marker([p.lat,p.lon],{icon:L.divIcon({html:`<span>${esc(p.icon)}</span>`,className:'wp',iconSize:[26,26]})}).bindPopup(`${esc(p.icon)} ${esc(p.text)}`).addTo(v.layer)});
 photos.filter(p=>p.lat!=null).forEach(p=>{all.push([p.lat,p.lon]);L.marker([p.lat,p.lon],{icon:L.divIcon({html:`<img src="${esc(p.thumb)}" alt="Photo">`,className:'photo-pin',iconSize:[44,44]})}).on('click',()=>showPhoto(p.i)).addTo(v.layer)});
 if(zoom)fit(v.m,all)}
$('hikeDays').onclick=e=>{const d=e.target.dataset.hikeday;if(d!==undefined){hikeDay=+d;renderHike(true)}};
$('hikeInfo').onclick=async e=>{const act=e.target.dataset.act;if(!act)return;const d=hike.data;try{
 if(act=='cheer'){await api(`hikes/${hike.id}/cheer`,'POST',{});await reload()}
 if(act=='edit')openLog(hike);
 if(act=='delete')await dropHike(hike.id);
 if(act=='link'){await navigator.clipboard.writeText(location.href);$('hikeMsg').textContent='Link copied. People need to sign in to open it.'}
 if(act=='gpx'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([`<?xml version="1.0"?><gpx version="1.1" creator="Trailpack" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(d.title)}</name>${d.days.map(day=>`<trkseg>${day.map(p=>`<trkpt lat="${p[0]}" lon="${p[1]}">${p[2]==null?'':`<ele>${p[2]}</ele>`}</trkpt>`).join('')}</trkseg>`).join('')}</trk></gpx>`],{type:'application/gpx+xml'}));a.download='hike.gpx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 if(act=='plan'){const days=d.days.filter(x=>x.length>1);if(!days.length)return;
  const segs=days.map(x=>x.map(p=>[p[0],p[1],p[2],0])),o={id:uid(),name:'Route',segs,modes:segs.map(()=>'trail'),anchors:[segs[0][0],...segs.map(s=>s.at(-1))].map(p=>[p[0],p[1]])};
  const t={id:uid(),name:d.title,date:'',notes:'',photo:'',legs:[{id:uid(),name:'Track 1',sel:o.id,options:[o]}],ends:[],ways:[],trip:{}};
  let km=0;t.ends=segs.slice(0,-1).map(s=>km+=measure(s).km);S.trips.push(t);openTrip(t.id)}
}catch(err){fail(err)}};
$('commentForm').onsubmit=async e=>{e.preventDefault();const form=e.target;try{await api(`hikes/${hike.id}/comments`,'POST',{text:form.elements.namedItem('text').value});form.reset();await reload()}catch(err){fail(err)}};

// ---------- photos ----------
function resize(img,max,quality){const k=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,img.naturalWidth*k);c.height=Math.max(1,img.naturalHeight*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',quality)}
// Without GPS in the photo, use where the track was at the time it was taken (within 15 minutes)
function byTime(when){try{const t=JSON.parse(localStorage['times'+hike.id]);let best,d=15*60000;for(const p of t){const x=Math.abs(p[2]-when);if(x<d){d=x;best=p}}return best}catch(e){}}
$('photoFiles').onchange=async e=>{const files=[...e.target.files];let done=0,unplaced=0;const bad=[];
 for(const file of files){$('hikeMsg').textContent=`Uploading ${++done} of ${files.length}…`;const url=URL.createObjectURL(file);
  try{let meta={};try{meta=await window.exifr?.parse(file)||{}}catch(err){}
   const img=new Image();img.src=url;await img.decode();
   const when=meta.DateTimeOriginal,at=Number.isFinite(meta.latitude)?[meta.latitude,meta.longitude]:when&&byTime(+when);if(!at)unplaced++;
   // re-encoding drops the original metadata
   await api(`hikes/${hike.id}/photos`,'POST',{image:resize(img,1600,.82).split(',')[1],thumb:resize(img,160,.7),lat:at?at[0]:null,lon:at?at[1]:null,taken:when?new Date(when).toISOString():''})}
  catch(err){bad.push(file.name)}finally{URL.revokeObjectURL(url)}}
 e.target.value='';await reload().catch(fail);
 $('hikeMsg').textContent=[unplaced&&`${unplaced} without a location: open the photo and choose “Place on map”.`,bad.length&&`Could not upload: ${bad.join(', ')}`].filter(Boolean).join(' ')||'Photos added.'};
function showPhoto(i){const n=hike.photos.length;if(!n)return $('photoDlg').close();photoAt=(i+n)%n;const p=hike.photos[photoAt];
 $('bigPhoto').src='/api/photos/'+p.id;$('photoWhen').textContent=p.taken?new Date(p.taken).toLocaleString():'';
 $('movePhoto').hidden=$('dropPhoto').hidden=!hike.mine;if(!$('photoDlg').open)$('photoDlg').showModal()}
$('hikePhotos').onclick=e=>{const b=e.target.closest('[data-photo]');if(b)showPhoto(+b.dataset.photo)};
$('prevPhoto').onclick=()=>showPhoto(photoAt-1);$('nextPhoto').onclick=()=>showPhoto(photoAt+1);
$('dropPhoto').onclick=async()=>{if(!(await uiConfirm('Delete this photo?')))return;try{await api('photos/'+hike.photos[photoAt].id,'DELETE');$('photoDlg').close();await reload()}catch(e){fail(e)}};
function startPlacing(what,text){placing=what;$('hikeMsg').textContent=text;$('hikeMap').scrollIntoView({block:'nearest'})}
$('movePhoto').onclick=()=>{$('photoDlg').close();startPlacing(hike.photos[photoAt].id,'Tap the map where this photo was taken.')};

// ---------- trail notes ----------
const savePins=async()=>{await api('hikes/'+hike.id,'PUT',{shared:hike.shared,data:hike.data});await reload()};
async function hikeClick(e){if(placing==null||!hike.mine)return;const what=placing,{lat,lng}=e.latlng;placing=null;$('hikeMsg').textContent='';
 if(what=='pin'){pinAt=[lat,lng];return openPin()}
 try{await api('photos/'+what,'PUT',{lat,lon:lng});await reload()}catch(err){fail(err)}}
function openPin(i){pinEdit=i??null;const form=$('pinForm'),p=hike.data.pins[i];form.reset();form.elements.namedItem('icon').value=p?.icon||'📍';form.elements.namedItem('text').value=p?.text||'';$('pinDlg').showModal()}
$('pinIcons').innerHTML=PINS.map(([i,n])=>`<button type="button" data-icon="${i}">${i} ${n}</button>`).join('');
$('pinIcons').onclick=e=>{const b=e.target.closest('[data-icon]');if(!b)return;const f=$('pinForm').elements;f.namedItem('icon').value=b.dataset.icon;if(!f.namedItem('text').value)f.namedItem('text').value=PINS.find(p=>p[0]==b.dataset.icon)[1]};
$('addPin').onclick=()=>startPlacing('pin','Tap the map where the note belongs.');
$('pinForm').onsubmit=async e=>{e.preventDefault();const f=e.target.elements,v={icon:f.namedItem('icon').value,text:f.namedItem('text').value};
 if(pinEdit==null)hike.data.pins.push({lat:pinAt[0],lon:pinAt[1],...v});else Object.assign(hike.data.pins[pinEdit],v);
 $('pinDlg').close();try{await savePins()}catch(err){fail(err)}};
$('hikePins').onclick=async e=>{const{pinedit,pindrop}=e.target.dataset;if(pinedit!==undefined)openPin(+pinedit);
 if(pindrop!==undefined&&(await uiConfirm('Delete this note?'))){hike.data.pins.splice(+pindrop,1);try{await savePins()}catch(err){fail(err)}}};
