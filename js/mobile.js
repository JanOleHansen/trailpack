// Phone extras: take a photo straight from any picture field, and show where you are on the map
if(matchMedia('(pointer:coarse)').matches)document.querySelectorAll('input[type=file][accept*="image"]').forEach(input=>{
 const take=document.createElement('button'),preview=document.createElement('img');
 take.type='button';take.className='camera';take.textContent='Take photo';preview.className='shot-preview';preview.hidden=true;
 (input.closest('label')||input).after(take);
 take.onclick=()=>{input.setAttribute('capture',input.id=='accountPhotoInput'?'user':'environment');input.click();setTimeout(()=>input.removeAttribute('capture'))};
 if(input.name!='photo')return; // these fields only save later, so show what was taken
 take.after(preview);
 input.addEventListener('change',()=>{URL.revokeObjectURL(preview.src);preview.hidden=!input.files[0];if(input.files[0])preview.src=URL.createObjectURL(input.files[0])});
 input.form.addEventListener('reset',()=>preview.hidden=true)});
if(map){const Locate=L.Control.extend({options:{position:'topleft'},onAdd(){const b=L.DomUtil.create('button','locate');b.type='button';b.title='My location';b.setAttribute('aria-label','My location');
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
  L.DomEvent.disableClickPropagation(b);b.onclick=()=>{$('msg').textContent='Looking for your location…';map.locate({setView:true,maxZoom:15,enableHighAccuracy:true,timeout:15000})};return b}});
 map.addControl(new Locate());let here;
 map.on('locationfound',e=>{here?.remove();here=L.circleMarker(e.latlng,{radius:8,color:'#fff',weight:3,fillColor:'#2563eb',fillOpacity:1,interactive:false}).addTo(map);$('msg').textContent='This is where you are.'});
 map.on('locationerror',()=>$('msg').textContent='Your location is not available. Allow location access for this site.')}
// On-screen keyboard: lift dialogs above it and keep the field being typed in visible
if(window.visualViewport&&matchMedia('(pointer:coarse)').matches){
 const view=visualViewport,root=document.documentElement.style;
 const typing=()=>!!document.activeElement?.matches('textarea,input:not([type=checkbox],[type=radio],[type=file],[type=range],[type=color],[type=button],[type=submit])');
 const fit=()=>{root.setProperty('--kb',Math.max(0,innerHeight-view.height-view.offsetTop)+'px');root.setProperty('--vvh',view.height+'px');document.body.classList.toggle('typing',typing())};
 const reveal=()=>{if(typing())document.activeElement.scrollIntoView({block:'center'})};
 view.addEventListener('resize',()=>{fit();reveal()});view.addEventListener('scroll',fit);
 addEventListener('focusin',()=>{fit();setTimeout(reveal,300)});addEventListener('focusout',()=>setTimeout(fit,100));fit()}
