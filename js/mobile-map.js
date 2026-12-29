// Phone map editor: aim with the crosshair, then add with the thumb button. Layout is in style.css.
(()=>{
const phone=matchMedia('(max-width:760px)'),planner=$('plan'),aside=planner.querySelector(':scope>aside');
const panel=name=>{for(const[cls,button]of[['tools','dTools'],['details','dDetails']]){
 const open=cls===name&&!planner.classList.contains(cls);planner.classList.toggle(cls,open);$(button).classList.toggle('on',open);$(button).setAttribute('aria-expanded',open)}};
$('dTools').onclick=()=>panel('tools');$('dDetails').onclick=()=>panel('details');
const label=()=>{$('dAdd').textContent={route:'Add point',way:'Add waypoint',end:'End day here'}[$('mode').dataset.value]};
$('mode').addEventListener('click',()=>{label();if(phone.matches&&planner.classList.contains('tools'))panel()});label();
$('dUndo').onclick=()=>$('undo').click();
const syncUndo=()=>{$('dUndo').disabled=$('undo').disabled};
new MutationObserver(syncUndo).observe($('undo'),{attributes:true});syncUndo();
$('dAdd').onclick=()=>{if(!map)return;panel();
 if($('mode').dataset.value==='route'&&!drawing&&!branch&&!pick){drawing=true;plan()}
 map.fire('click',{latlng:map.getCenter(),originalEvent:{}})};
// choosing something to do on the map closes the sheet so the map is visible
$('tracks').addEventListener('click',e=>{if(phone.matches&&['new','separate','edit','branch','split'].includes(e.target.dataset.t))panel()});
let here;
$('locate').onclick=()=>map?.locate({setView:true,maxZoom:15,enableHighAccuracy:true});
map?.on('locationfound',e=>{here?.remove();here=L.circleMarker(e.latlng,{radius:8,color:'#fff',weight:3,fillColor:'#2563eb',fillOpacity:1,interactive:false}).addTo(map)});
map?.on('locationerror',()=>{$('msg').textContent='Your position is not available. Allow location access and try again.'});
// the elevation profile lives in the Details sheet on phones
const home=$('msg'),place=()=>{if(phone.matches){aside.prepend($('profBtn'),$('profile'));$('msg').textContent='Move the map, then press the button below.'}else home.before($('profBtn'),$('profile'));panel()};
phone.addEventListener('change',place);if(phone.matches)place();
const header=document.querySelector('header');
new ResizeObserver(()=>document.documentElement.style.setProperty('--head',header.offsetHeight+'px')).observe(header);
})();
