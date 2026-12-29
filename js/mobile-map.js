// Phone planner: small buttons on a large map, everything else below. Layout is in mobile.css.
(()=>{
const phone=matchMedia('(max-width:760px)'),planner=$('plan'),aside=planner.querySelector(':scope>aside'),box=$('mapbox');
const names={route:'Add point',way:'Add waypoint',end:'End day here'};
const update=()=>{const mode=$('mode').dataset.value;box.classList.toggle('adding',!!mode);$('dAdd').textContent=names[mode]||'';
 if(phone.matches)$('msg').textContent=mode?'Move the map to the spot, then press the button.':''};
planner.addEventListener('modechange',update);
$('dAdd').onclick=()=>map?.fire('click',{latlng:map.getCenter(),originalEvent:{}});
$('dDone').onclick=()=>{setMode('');plan()};
// rail copies of undo and point editing
const rail=document.createElement('div');rail.id='rail';
const move='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg>';
for(const[id,label]of[['undo','Undo'],['redo','Redo'],['points','Edit points']]){
 const b=document.createElement('button'),source=$(id);b.type='button';b.innerHTML=id==='points'?move:source.innerHTML;b.setAttribute('aria-label',label);b.onclick=()=>source.click();
 const sync=()=>{b.disabled=source.disabled;b.classList.toggle('on',source.classList.contains('on'))};
 new MutationObserver(sync).observe(source,{attributes:true});sync();rail.append(b)}
// import, export and clear live in one small menu above the tracks
const menu=document.createElement('details');menu.className='routemenu';menu.innerHTML='<summary aria-label="Route options" title="Route options">⋯</summary>';
menu.addEventListener('click',e=>{if(e.target.closest('button'))menu.open=false});
// remember where each control lives on the desktop, so it can go back
const moved=['days','mode','snap','msg','profBtn','profile','planTools'].map($),marks=moved.map(el=>{const m=document.createComment('');el.before(m);return m});
const place=()=>{if(phone.matches){box.append($('days'),$('mode'),rail,$('snap'),$('msg'));$('stats').after($('profBtn'),$('profile'),menu);menu.append($('planTools'));if($('profile').hidden)$('profBtn').click()}
 else{moved.forEach((el,i)=>marks[i].after(el));rail.remove();menu.remove()}update()};
phone.addEventListener('change',place);place();
const header=document.querySelector('header');
new ResizeObserver(()=>document.documentElement.style.setProperty('--head',header.offsetHeight+'px')).observe(header);
})();
