// Trip planner: map, route, days, waypoints, GPX
let day=0,type='camp',busy=false;
/* map and route */
let layerControl;
const map=window.L&&L.map('map',matchMedia('(pointer:coarse)').matches?{renderer:L.canvas({tolerance:8})}:{}).setView([47.27,11.4],11);
let layer;
if(map){
 const tile=(url,attribution,native,extra)=>L.tileLayer(url,{attribution,maxNativeZoom:native,maxZoom:19,...extra});
 const esri='https://server.arcgisonline.com/ArcGIS/rest/services/',osm='© OpenStreetMap contributors';
 const bases={'Hiking (contours)':tile('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',osm+', SRTM, OpenTopoMap (CC-BY-SA)',17),
  'Clear topographic':tile('https://sgx.geodatenzentrum.de/wmts_topplus_open/tile/1.0.0/web/default/WEBMERCATOR/{z}/{y}/{x}.png','© BKG (2026) dl-de/by-2-0',18),
  'Paths and cycleways':tile('https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',osm+', CyclOSM',19),
  'Satellite':tile(esri+'World_Imagery/MapServer/tile/{z}/{y}/{x}','Imagery © Esri, Maxar, Earthstar Geographics',18)};
 const overlays={'Marked hiking trails':tile('https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png','Trails © waymarkedtrails.org (CC-BY-SA)',18,{zIndex:6}),
  'Hill shading':tile(esri+'Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}','Hillshade © Esri',16,{zIndex:4,opacity:.3}),
  'Roads and names':tile(esri+'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}','Roads © Esri',18,{zIndex:5})};
 let saved={};try{saved=JSON.parse(localStorage.mapLayers)||{}}catch(e){}
 (bases[saved.base]||bases['Hiking (contours)']).addTo(map);(saved.over||[]).forEach(n=>overlays[n]?.addTo(map));
 layerControl=L.control.layers(bases,overlays).addTo(map);
 map.on('baselayerchange overlayadd overlayremove',e=>{if(e.type=='baselayerchange')saved.base=e.name;else saved.over=Object.keys(overlays).filter(n=>map.hasLayer(overlays[n]));try{localStorage.mapLayers=JSON.stringify(saved)}catch(err){}});
 layer=L.layerGroup().addTo(map);map.on('click',click)}
const track=()=>S.segs.flat();
function measure(t){let km=0,ekm=0,wkm=0,up=0,down=0,wup=0,wdown=0,ref=null;const cum=t.map((p,i)=>{
 if(i){const d=L.latLng(t[i-1][0],t[i-1][1]).distanceTo([p[0],p[1]])/1000;km+=d;ekm+=d/(p[5]||1);if(p[3])wkm+=d}
 if(p[2]!=null){ref??=p[2];const d=p[2]-ref;if(Math.abs(d)>5){if(d>0){up+=d;if(p[3])wup+=d}else{down-=d;if(p[3])wdown-=d}ref=p[2]}}return km});return{cum,km,ekm,wkm,up,down,wup,wdown}}
function nearest(t,ll){let best=0,d=1e12;t.forEach((p,i)=>{const x=ll.distanceTo([p[0],p[1]]);if(x<d){d=x;best=i}});return best}
async function click(e){const p=[e.latlng.lat,e.latlng.lng],mode=$('mode').dataset.value,t=track();
 if(!mode)return;
 if(mode==='way')return openWay(null,p);
 if(mode==='route')return addPoint(e);
 if(!t.length)return;routeEdit(()=>{S.ends.push(measure(t).cum[nearest(t,e.latlng)]);S.ends.sort((a,b)=>a-b)})}
function setMode(mode){
 $('mode').dataset.value=mode;
 $('mode').querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('on',b.dataset.mode===mode);b.setAttribute('aria-pressed',String(b.dataset.mode===mode))});
 if(mode!=='route'){pick=null;branch=null}
 stopPreview();map?.closePopup();$('plan').dispatchEvent(new Event('modechange'))}
$('mode').addEventListener('click',e=>{const b=e.target.closest('[data-mode]');if(!b)return;
 setMode($('mode').dataset.value===b.dataset.mode?'':b.dataset.mode);if($('mode').dataset.value==='route')drawing=true;plan()});
function plan(){fillElevation();renderTracks();const t=track(),m=t.length?measure(t):{cum:[],km:0,up:0,down:0};
 S.ends=S.ends.filter(x=>x>0&&x<m.km);
 const cuts=[0,...S.ends,m.km],count=cuts.length-1;if(day>count)day=0;
 $('days').innerHTML=['Whole',...Array.from({length:count},(_,i)=>'Day '+(i+1))].map((x,i)=>`<button data-day="${i}" class="${i==day?'on':''}">${x}</button>`).join('');
 const from=day?cuts[day-1]:0,to=day?cuts[day]:m.km;
 const part=t.filter((_,i)=>m.cum[i]>=from&&m.cum[i]<=to),s=part.length?measure(part):m;
 $('stats').innerHTML=[['Length',s.km.toFixed(1)+' km'],[day?'Walking time':'Duration',day?hm(walkHours(s)):count+(count>1?' days':' day')],['Ascent',Math.round(s.up)+' m'],['Descent',Math.round(s.down)+' m']].map(x=>`<div>${x[0]}<b>${x[1]}</b></div>`).join('');
 $('dayList').innerHTML=daysHeader()+cuts.slice(1).map((end,i)=>{const d=measure(t.filter((_,j)=>m.cum[j]>=cuts[i]&&m.cum[j]<=end));return`<div class="day-card" data-dcard="${i}"><div class="day-heading"><b>Day ${i+1}</b><span>${d.km.toFixed(1)} km</span>${i<count-1?`<button data-unend="${i}" aria-label="Remove end of day ${i+1}">×</button>`:''}</div><small class="day-elevation">↑ ${Math.round(d.up)} m ascent · ↓ ${Math.round(d.down)} m descent · about ${hm(walkHours(d))} walking</small><div class="weather-card" id="wx${i}"><small class="mute">Loading weather…</small></div></div>`}).join('')+(count>1?'':'<p class="mute">To split, press “End day here” on a waypoint.</p>');
 loadWeather(cuts,m,t);
 drawProfile(t,m,from,to);
 if(!pointType(type))type=pointTypeList()[0]?.id||'other';
 $('types').innerHTML=pointTypeList().map(t=>`<button data-type="${esc(t.id)}" class="${t.id==type?'on':''}">${esc(t.icon)} ${esc(t.name)}</button>`).join('')+'<button id="manageTypes" class="category-add" aria-label="Manage categories" title="Manage categories">+</button>';
 const ways=S.ways.map((w,i)=>{const j=t.length?nearest(t,L.latLng(w.lat,w.lon)):-1;return{...w,i,km:j<0?null:m.cum[j],dayEnd:j<0?false:endAt(m.cum[j])>=0}})
  .filter(w=>w.type==type&&(!day||w.km>=from&&w.km<=to)).sort((a,b)=>a.km-b.km);
 $('ways').innerHTML=ways.map(w=>`<div class="item way-card" data-wi="${w.i}"><div class="way-card-main"><div class="way-card-heading"><strong>${esc(w.name)}</strong>${w.km==null?'':`<small>${w.km.toFixed(1)} km</small>`}</div>${w.notes||w.url?`<div class="way-card-details">${w.notes?`<small>${esc(w.notes)}</small>`:''}${w.url?`<a href="${esc(w.url)}" target="_blank" rel="noopener">Website</a>`:''}</div>`:''}</div><div class="way-card-actions">${w.km>0&&w.km<m.km?`<button type="button" class="way-action day-end${w.dayEnd?' is-set':''}" data-end="${w.km}" aria-label="${w.dayEnd?'Remove day end':'Set day end'}" title="${w.dayEnd?'Remove day end':'Set day end'}" aria-pressed="${w.dayEnd}">🏁</button>`:''}<button type="button" class="way-action" data-editway="${w.i}" aria-label="Edit waypoint" title="Edit waypoint">✏️</button><button type="button" class="way-action" data-delway="${w.i}" aria-label="Remove waypoint" title="Remove waypoint">×</button></div></div>`).join('')||'<p class="mute">Nothing here yet. Add one on the map or search along your route.</p>';
 if(!map)return;layer.clearLayers();
 drawTracks(day);
 if(day&&part.length)L.polyline(part.map(p=>[p[0],p[1]]),{color:'#17181a',weight:3,interactive:false}).addTo(layer);
 if(t.length){
  S.ends.forEach((km,i)=>{const p=t[m.cum.findIndex(c=>c>=km)];L.circleMarker([p[0],p[1]],{radius:7,color:'#17302a',fillOpacity:1,fillColor:'#fff'}).bindTooltip('End of day '+(i+1)+' (click to remove)').on('click',e=>{if($('mode').dataset.value!=='end')return;L.DomEvent.stop(e);routeEdit(()=>S.ends.splice(i,1))}).addTo(layer)})}
 markers=S.ways.map((w,i)=>L.marker([w.lat,w.lon],{icon:L.divIcon({html:`<span>${esc(pointTypeIcon(w.type))}</span>`,className:'wp',iconSize:[26,26]})}).bindTooltip(esc(w.name)).bindPopup(()=>{const b=document.createElement('button'),km=t.length?m.cum[nearest(t,L.latLng(w.lat,w.lon))]:0;b.textContent=endAt(km)<0?'End day here':'Remove day end';b.onclick=()=>{map.closePopup();toggleEnd(km)};const d=document.createElement('div');d.innerHTML=`<b>${esc(w.name)}</b><br>${w.notes?esc(w.notes)+'<br>':''}${w.url?`<a href="${esc(w.url)}" target="_blank" rel="noopener">Website</a><br>`:''}`;d.append(b);return d}).on('mouseover',()=>hover(i,true)).on('mouseout',()=>hover(i,false)).addTo(layer))}
$('find').onclick=async()=>{const t=track(),filters={
 camp:['[tourism~"camp_site|wilderness_hut|alpine_hut"]'],
 water:['[~"^(amenity|natural)$"~"^(drinking_water|spring)$"]'],
 shop:['[shop~"supermarket|convenience|bakery"]'],
 train:['[railway~"^(station|halt)$"]','[public_transport=station][train=yes]'],
 bus:['[amenity=bus_station]','[highway=bus_stop]','[public_transport=platform][bus=yes]']
}[type];
 if(!t.length){$('msg').textContent='Plan or import a route first.';return}
 if(!filters){$('msg').textContent=`Route search is not available for ${pointType(type)?.name||'this'} yet. Add these points on the map.`;return}
 $('msg').textContent='Searching OpenStreetMap…';const step=Math.ceil(t.length/100),line=t.filter((_,i)=>i%step==0).map(p=>p[0]+','+p[1]).join();
 try{const query=filters.map(filter=>`nwr${filter}(around:${S.searchRadius||400},${line});`).join('');
  const r=await fetch('api/osm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:`[out:json];(${query});out center 100;`})});
  if(!r.ok)throw r.status;
  const found=await r.json();
  found.forEach(x=>{const lat=x.lat??x.center.lat,lon=x.lon??x.center.lon;if(!S.ways.some(w=>w.lat==lat&&w.lon==lon))S.ways.push({type,lat,lon,name:x.tags?.name||pointType(type).name.replace(/s$/,''),url:webUrl(x.tags?.website||x.tags?.['contact:website'])})});
  $('msg').textContent=`Found ${found.length} within ${S.searchRadius||400} m of the route.`;save();plan()}
 catch(e){$('msg').textContent='Search failed. The OpenStreetMap server may be busy, so try again in a minute.'}};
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
$('typeList').onclick=async e=>{const edit=e.target.dataset.editPointtype,remove=e.target.dataset.deletePointtype;
 if(edit){const t=pointType(edit);pointTypeEdit=edit;$('typeForm').elements.namedItem('name').value=t.name;setCategoryIcon(t.icon);$('typeForm').querySelector('button[type="submit"]').textContent='Save category';$('cancelTypeEdit').hidden=false;return}
 if(remove){if(pointTypeList().length<2){alert('Keep at least one waypoint category.');return}
  const target=pointTypeList().find(t=>t.id!=remove),old=pointType(remove);
  if(!(await uiConfirm(`Delete “${old.name}”? Its waypoints will move to “${target.name}”.`)))return;
  S.ways.forEach(w=>{if(w.type==remove)w.type=target.id});
  S.pointTypes=S.pointTypes.filter(t=>t.id!=remove);if(type==remove)type=target.id;
  resetPointTypeForm();renderPointTypes();save();plan()}}
const endAt=km=>S.ends.findIndex(x=>Math.abs(x-km)<.05);
function toggleEnd(km){routeEdit(()=>{const i=endAt(km);if(i<0){S.ends.push(km);S.ends.sort((a,b)=>a-b)}else S.ends.splice(i,1)})}

let markers=[];
function hover(i,on){markers[i]?.getElement()?.classList.toggle('hl',on);document.querySelector(`[data-wi="${i}"]`)?.classList.toggle('hl',on)}
for(const[ev,on]of[['mouseover',true],['mouseout',false]])$('ways').addEventListener(ev,e=>{const r=e.target.closest('[data-wi]');if(r)hover(+r.dataset.wi,on)});
