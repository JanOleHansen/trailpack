// Trip planner: map, route, days, waypoints, GPX
let day=0,type='camp',busy=false;
/* map and route */
const map=window.L&&L.map('map').setView([47.27,11.4],11);
let layer;
if(map){
 const topo=L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© OpenStreetMap contributors, SRTM, OpenTopoMap (CC-BY-SA)'}).addTo(map);
 const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:18,attribution:'Imagery © Esri, Maxar, Earthstar Geographics'});
 const roads=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',{maxZoom:18,zIndex:5,attribution:'Roads © Esri'});
 const trails=L.tileLayer('https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png',{maxZoom:18,zIndex:6,attribution:'Trails © waymarkedtrails.org (CC-BY-SA)'});
 L.control.layers({'Topographic':topo,'Satellite':sat},{'Roads':roads,'Hiking trails':trails}).addTo(map);
 layer=L.layerGroup().addTo(map);map.on('click',click)}
const track=()=>S.segs.flat();
function measure(t){let km=0,up=0,down=0,ref=t[0]?.[2];const cum=t.map((p,i)=>{
 if(i)km+=L.latLng(t[i-1][0],t[i-1][1]).distanceTo([p[0],p[1]])/1000;
 const d=p[2]-ref;if(Math.abs(d)>5){d>0?up+=d:down-=d;ref=p[2]}return km});return{cum,km,up,down}}
function nearest(t,ll){let best=0,d=1e12;t.forEach((p,i)=>{const x=ll.distanceTo([p[0],p[1]]);if(x<d){d=x;best=i}});return best}
async function route(a,b){for(const profile of['hiking-mountain','trekking']){try{
 const r=await fetch(`https://brouter.de/brouter?lonlats=${a[1]},${a[0]}|${b[1]},${b[0]}&profile=${profile}&alternativeidx=0&format=geojson`);
 if(r.ok)return(await r.json()).features[0].geometry.coordinates.map(c=>[c[1],c[0],c[2]])}catch(e){}}}
async function click(e){const p=[e.latlng.lat,e.latlng.lng],mode=$('mode').dataset.value,t=track();
 if(mode==='way')return openWay(null,p)
 else if(mode==='end'){if(!t.length)return;S.ends.push(measure(t).cum[nearest(t,e.latlng)]);S.ends.sort((a,b)=>a-b)}
 else{if(busy)return;const last=S.anchors.at(-1);
  if(last){busy=true;$('msg').textContent='Finding a path…';const seg=await route(last,p);busy=false;
   if(!seg){$('msg').textContent='No path found. Try a point closer to a trail, or check your connection.';return}
   S.segs.push(seg);$('msg').textContent='Path added.'}
  S.anchors.push(p)}
 save();plan()}
$('mode').addEventListener('click',e=>{const selected=e.target.closest('[data-mode]');if(!selected)return;
 $('mode').dataset.value=selected.dataset.mode;
 $('mode').querySelectorAll('[data-mode]').forEach(button=>{const active=button===selected;button.classList.toggle('on',active);button.setAttribute('aria-pressed',String(active))})});
function plan(){const t=track(),m=t.length?measure(t):{cum:[],km:0,up:0,down:0};
 S.ends=S.ends.filter(x=>x>0&&x<m.km);
 const cuts=[0,...S.ends,m.km],count=cuts.length-1;if(day>count)day=0;
 $('days').innerHTML=['Whole',...Array.from({length:count},(_,i)=>'Day '+(i+1))].map((x,i)=>`<button data-day="${i}" class="${i==day?'on':''}">${x}</button>`).join('');
 const from=day?cuts[day-1]:0,to=day?cuts[day]:m.km;
 const part=t.filter((_,i)=>m.cum[i]>=from&&m.cum[i]<=to),s=part.length?measure(part):m;
 $('stats').innerHTML=[['Length',s.km.toFixed(1)+' km'],[day?'Walking time':'Duration',day?hm(walkHours(s)):count+(count>1?' days':' day')],['Ascent',Math.round(s.up)+' m'],['Descent',Math.round(s.down)+' m']].map(x=>`<div>${x[0]}<b>${x[1]}</b></div>`).join('');
 $('dayList').innerHTML=daysHeader()+cuts.slice(1).map((end,i)=>{const d=measure(t.filter((_,j)=>m.cum[j]>=cuts[i]&&m.cum[j]<=end));return`<div class="day-card"><div class="day-heading"><b>Day ${i+1}</b><span>${d.km.toFixed(1)} km</span>${i<count-1?`<button data-unend="${i}" aria-label="Remove end of day ${i+1}">×</button>`:''}</div><small class="day-elevation">↑ ${Math.round(d.up)} m ascent · ↓ ${Math.round(d.down)} m descent · about ${hm(walkHours(d))} walking</small><div class="weather-card" id="wx${i}"><small class="mute">Loading weather…</small></div></div>`}).join('')+(count>1?'':'<p class="mute">To split, press “End day here” on a waypoint.</p>');
 loadWeather(cuts,m,t);
 drawProfile(t,m,from,to);
 if(!pointType(type))type=pointTypeList()[0]?.id||'other';
 $('types').innerHTML=pointTypeList().map(t=>`<button data-type="${esc(t.id)}" class="${t.id==type?'on':''}">${esc(t.icon)} ${esc(t.name)}</button>`).join('')+'<button id="manageTypes" class="category-add" aria-label="Manage categories" title="Manage categories">+</button>';
 const ways=S.ways.map((w,i)=>{const j=t.length?nearest(t,L.latLng(w.lat,w.lon)):-1;return{...w,i,km:j<0?null:m.cum[j]}})
  .filter(w=>w.type==type&&(!day||w.km>=from&&w.km<=to)).sort((a,b)=>a.km-b.km);
 $('ways').innerHTML=ways.map(w=>`<div class="item" data-wi="${w.i}"><span>${esc(w.name)}${w.url?` <a href="${esc(w.url)}" target="_blank" rel="noopener">Website</a>`:''}${w.notes?`<br><small>${esc(w.notes)}</small>`:''}</span><select data-waytype="${w.i}" aria-label="Category for ${esc(w.name)}">${pointTypeList().map(t=>`<option value="${esc(t.id)}"${t.id==w.type?' selected':''}>${esc(t.icon)} ${esc(t.name)}</option>`).join('')}</select><b>${w.km==null?'':'km '+w.km.toFixed(1)}</b>${w.km>0&&w.km<m.km?`<button data-end="${w.km}">${endAt(w.km)<0?'End day here':'Ends day '+(endAt(w.km)+1)+' ✓'}</button>`:''}<button data-editway="${w.i}">Edit</button><button data-delway="${w.i}" aria-label="Remove">×</button></div>`).join('')||'<p class="mute">Nothing here yet. Add one on the map or search along your route.</p>';
 if(!map)return;layer.clearLayers();
 if(t.length){lineClick(L.polyline(t.map(p=>[p[0],p[1]]),{color:'#c8342b',weight:day?3:5,opacity:day?.35:1}).addTo(layer));
  if(day)lineClick(L.polyline(part.map(p=>[p[0],p[1]]),{color:'#c8342b',weight:6}).addTo(layer));
  S.ends.forEach((km,i)=>{const p=t[m.cum.findIndex(c=>c>=km)];L.circleMarker([p[0],p[1]],{radius:7,color:'#17302a',fillOpacity:1,fillColor:'#fff'}).bindTooltip('End of day '+(i+1)+' (click to remove)').on('click',()=>{S.ends.splice(i,1);save();plan()}).addTo(layer)})}
 drawAnchors();
 markers=S.ways.map((w,i)=>L.marker([w.lat,w.lon],{icon:L.divIcon({html:`<span>${esc(pointTypeIcon(w.type))}</span>`,className:'wp',iconSize:[26,26]})}).bindTooltip(esc(w.name)).bindPopup(()=>{const b=document.createElement('button'),km=t.length?m.cum[nearest(t,L.latLng(w.lat,w.lon))]:0;b.textContent=endAt(km)<0?'End day here':'Remove day end';b.onclick=()=>{map.closePopup();toggleEnd(km)};const d=document.createElement('div');d.innerHTML=`<b>${esc(w.name)}</b><br>${w.notes?esc(w.notes)+'<br>':''}${w.url?`<a href="${esc(w.url)}" target="_blank" rel="noopener">Website</a><br>`:''}`;d.append(b);return d}).on('mouseover',()=>hover(i,true)).on('mouseout',()=>hover(i,false)).addTo(layer))}
$('find').onclick=async()=>{const t=track(),q={camp:'[tourism~"camp_site|wilderness_hut|alpine_hut"]',water:'[~"^(amenity|natural)$"~"^(drinking_water|spring)$"]',shop:'[shop~"supermarket|convenience|bakery"]'}[type];
 if(!t.length){$('msg').textContent='Plan or import a route first.';return}
 if(!q){$('msg').textContent=`Route search is not available for ${pointType(type)?.name||'this'} yet. Add these points on the map.`;return}
 $('msg').textContent='Searching OpenStreetMap…';const step=Math.ceil(t.length/100),line=t.filter((_,i)=>i%step==0).map(p=>p[0]+','+p[1]).join();
 try{const r=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:`[out:json];nwr${q}(around:400,${line});out center 100;`})});
  const found=(await r.json()).elements;
  found.forEach(x=>{const lat=x.lat??x.center.lat,lon=x.lon??x.center.lon;if(!S.ways.some(w=>w.lat==lat&&w.lon==lon))S.ways.push({type,lat,lon,name:x.tags.name||pointType(type).name.replace(/s$/,''),url:webUrl(x.tags.website||x.tags['contact:website'])})});
  $('msg').textContent=`Found ${found.length} within 400 m of the route.`;save();plan()}
 catch(e){$('msg').textContent='Search failed. The OpenStreetMap server may be busy, so try again in a minute.'}};
$('ways').addEventListener('change',e=>{const i=e.target.dataset.waytype;if(i===undefined)return;S.ways[+i].type=e.target.value;type=e.target.value;save();plan()});
$('types').addEventListener('click',e=>{if(!e.target.closest('#manageTypes'))return;renderPointTypes();$('typeDlg').showModal()});
let pointTypeEdit=null;
const POINT_ICONS=['📍','⛺','🏕️','🏠','💧','🚰','🛒','🍽️','🚻','🅿️','🚉','🚌','🛏️','🔥','♨️','🌄','⛰️','🌲','🛖','🚩','📷','❗','⭐','🏥','🏪','🗺️'];
const setCategoryIcon=icon=>{ $('typeForm').elements.namedItem('icon').value=icon;$('iconPickerTrigger').innerHTML=`<span aria-hidden="true">${esc(icon)}</span> Choose emoji`};
$('emojiPicker').innerHTML=POINT_ICONS.map(icon=>`<button type="button" data-icon="${esc(icon)}" aria-label="${esc(icon)}">${esc(icon)}</button>`).join('');
$('iconPickerTrigger').onclick=()=>{const picker=$('emojiPicker');picker.hidden=!picker.hidden;$('iconPickerTrigger').setAttribute('aria-expanded',String(!picker.hidden))};
$('emojiPicker').onclick=e=>{const button=e.target.closest('[data-icon]');if(!button)return;setCategoryIcon(button.dataset.icon);$('emojiPicker').hidden=true;$('iconPickerTrigger').setAttribute('aria-expanded','false');$('iconPickerTrigger').focus()};
$('typeDlg').addEventListener('click',e=>{if(!e.target.closest('.icon-field')){$('emojiPicker').hidden=true;$('iconPickerTrigger').setAttribute('aria-expanded','false')}});
function renderPointTypes(){
 $('typeList').innerHTML=pointTypeList().map(t=>`<div class="item category-row"><span>${esc(t.icon)} ${esc(t.name)}</span><button data-edit-pointtype="${esc(t.id)}">Edit</button><button data-delete-pointtype="${esc(t.id)}" aria-label="Delete ${esc(t.name)}">Delete</button></div>`).join('');
}
function resetPointTypeForm(){pointTypeEdit=null;$('typeForm').reset();setCategoryIcon('📍');$('emojiPicker').hidden=true;$('iconPickerTrigger').setAttribute('aria-expanded','false');$('typeForm').querySelector('button[type="submit"]').textContent='Add category';$('cancelTypeEdit').hidden=true}
$('typeForm').onsubmit=e=>{e.preventDefault();const d=new FormData(e.target),name=d.get('name').trim(),icon=d.get('icon').trim();
 if(!name||!icon){alert('Enter both a category name and an icon.');return}
 if(pointTypeList().some(t=>t.name.toLocaleLowerCase()==name.toLocaleLowerCase()&&t.id!=pointTypeEdit)){alert('A category with that name already exists.');return}
 if(pointTypeEdit){Object.assign(pointType(pointTypeEdit),{name,icon})}else S.pointTypes.push({id:uid(),name,icon});
 resetPointTypeForm();renderPointTypes();save();plan()};
$('cancelTypeEdit').onclick=resetPointTypeForm;
$('typeList').onclick=e=>{const edit=e.target.dataset.editPointtype,remove=e.target.dataset.deletePointtype;
 if(edit){const t=pointType(edit);pointTypeEdit=edit;$('typeForm').elements.namedItem('name').value=t.name;setCategoryIcon(t.icon);$('typeForm').querySelector('button[type="submit"]').textContent='Save category';$('cancelTypeEdit').hidden=false;return}
 if(remove){if(pointTypeList().length<2){alert('Keep at least one waypoint category.');return}
  const target=pointTypeList().find(t=>t.id!=remove),old=pointType(remove);
  if(!confirm(`Delete “${old.name}”? Its waypoints will move to “${target.name}”.`))return;
  S.ways.forEach(w=>{if(w.type==remove)w.type=target.id});
  S.pointTypes=S.pointTypes.filter(t=>t.id!=remove);if(type==remove)type=target.id;
  resetPointTypeForm();renderPointTypes();save();plan()}}
$('undo').onclick=()=>{S.anchors.pop();S.segs.pop();if(!S.segs.length)S.anchors=S.anchors.slice(0,1);save();plan()};
$('clear').onclick=()=>{if(confirm('Clear the route and day splits?')){S.anchors=[];S.segs=[];S.ends=[];day=0;save();plan()}};
$('gpx').onchange=async e=>{const f=e.target.files[0];if(!f)return;const x=new DOMParser().parseFromString(await f.text(),'text/xml');
 let q=[...x.querySelectorAll('trkpt')];if(!q.length)q=[...x.querySelectorAll('rtept')];
 const pts=q.map(p=>[+p.getAttribute('lat'),+p.getAttribute('lon'),+(p.querySelector('ele')?.textContent||0)]);e.target.value='';
 if(pts.length<2){$('msg').textContent='That file has no track or route in it.';return}
 S.segs=[pts];S.anchors=[pts[0],pts.at(-1)];S.ends=[];day=0;save();plan();map?.fitBounds(pts.map(p=>[p[0],p[1]]))};
$('exp').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([`<?xml version="1.0"?><gpx version="1.1" creator="Trailpack" xmlns="http://www.topografix.com/GPX/1/1">${S.ways.map(w=>`<wpt lat="${w.lat}" lon="${w.lon}"><name>${esc(w.name)}</name></wpt>`).join('')}<trk><trkseg>${track().map(p=>`<trkpt lat="${p[0]}" lon="${p[1]}"><ele>${p[2]||0}</ele></trkpt>`).join('')}</trkseg></trk></gpx>`]));a.download='trip.gpx';a.click()};


const endAt=km=>S.ends.findIndex(x=>Math.abs(x-km)<.05);
function toggleEnd(km){const i=endAt(km);if(i<0){S.ends.push(km);S.ends.sort((a,b)=>a-b)}else S.ends.splice(i,1);save();plan()}

let markers=[];
function hover(i,on){markers[i]?.getElement()?.classList.toggle('hl',on);document.querySelector(`[data-wi="${i}"]`)?.classList.toggle('hl',on)}
for(const[ev,on]of[['mouseover',true],['mouseout',false]])$('ways').addEventListener(ev,e=>{const r=e.target.closest('[data-wi]');if(r)hover(+r.dataset.wi,on)});
