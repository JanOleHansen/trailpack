// Estimates for calories, water, ground speed, plus map helpers for the day panel and footpaths
// How much slower or faster than a normal trail a piece of way is
function groundFactor(tags){const has=r=>r.test(tags);
 if(has(/surface=sand/))return.6;if(has(/sac_scale=(demanding|alpine|difficult)/))return.65;
 if(has(/surface=(mud|scree|rock|pebblestone)|sac_scale=mountain/))return.8;
 if(has(/surface=(asphalt|paved|concrete|paving_stones)|highway=(primary|secondary|tertiary|residential|cycleway)/))return 1.2;return 1}
// BRouter lists the way tags per section: note the factor on each point (p[5])
function addGround(points,messages){if(!messages)return points;const head=messages[0],lo=head.indexOf('Longitude'),la=head.indexOf('Latitude'),tg=head.indexOf('WayTags');let k=1;
 points.forEach(p=>{const row=messages[k];if(!row)return;p[5]=groundFactor(row[tg]);if(Math.abs(row[lo]/1e6-p[1])<2e-6&&Math.abs(row[la]/1e6-p[0])<2e-6)k++});return points}

function routeDay(day){const t=track();if(!t.length)return null;const m=measure(t),cuts=[0,...S.ends,m.km];if(day>=cuts.length)return null;
 return measure(t.filter((_,i)=>m.cum[i]>=cuts[day-1]&&m.cum[i]<=cuts[day]))}
// Calories: resting and camp need plus walking with the pack. Water: drinking plus cooking.
function dayEstimate(day,days){const plan=foodPlan(),body=S.account?.bodyKg||75,r=routeDay(day)||{km:0,up:0},hours=r.km?walkHours(r):0;
 const pack=S.closet.reduce((a,x)=>a+(x.kind=='worn'?0:packedWeight(x)),0)/1000+4;
 const share=plan.share?.[day]??(day==1||day==days?.66:1),full=body*32+(body+pack)*(r.km*.6+r.up*.0095);
 const meals=foodTripDayMeals(day).map(meal=>{const item=S.recipes.find(x=>x.id==(meal.foodId||meal.recipeId));return item&&{per:foodEntryPerServing(item),n:foodNumber(meal.servings)}}).filter(Boolean);
 const cooking=meals.reduce((a,x)=>a+(x.per.waterMl||0)*x.n,0)/1000,unknown=meals.some(x=>x.per.kcal==null);
 return{share,need:Math.round(full*share/50)*50,have:meals.reduce((a,x)=>a+(x.per.kcal||0)*x.n,0),unknown,drink:(1.5+hours*.45)*share,cooking}}
function estimateHtml(day,days){const e=dayEstimate(day,days),pct=Math.round(e.have/e.need*100);
 const state=pct>=90?['ok','Enough']:pct>=75?['low','A bit short']:['short','Not enough'];
 return`<div class="estimate ${state[0]}"><div class="row between"><b>${state[1]}</b><span>${Math.round(e.have)} of about ${e.need} kcal</span></div><progress max="100" value="${Math.min(100,pct)}"></progress>
 <div class="row between"><span>💧 ${(e.drink+e.cooking).toFixed(1)} L <small>(${e.cooking.toFixed(1)} L cooking)</small></span>
 <select data-share="${day}" aria-label="How much of day ${day} you eat from your pack">${[[1,'Full day'],[.66,'Partial day'],[.33,'One meal']].map(([v,l])=>`<option value="${v}"${v==e.share?' selected':''}>${l}</option>`).join('')}</select></div>${e.unknown?'<small>Some food has no kcal entered.</small>':''}</div>`}
$('food').addEventListener('change',e=>{const day=e.target.dataset.share;if(day){(foodPlan().share??={})[day]=+e.target.value;save();renderFoodDays()}
 if(e.target.id=='bodyKg'){S.account.bodyKg=Math.min(200,Math.max(35,+e.target.value||75));save();renderFoodDays()}});

// Day panel: hovering a day highlights it on the map, clicking shows it
let dayMark=null;
function dayPoints(i){const t=track(),m=measure(t),cuts=[0,...S.ends,m.km];return t.filter((_,j)=>m.cum[j]>=cuts[i]&&m.cum[j]<=cuts[i+1]).map(p=>[p[0],p[1]])}
const unmark=()=>{dayMark?.remove();dayMark=null};
$('dayList').addEventListener('mouseover',e=>{const card=e.target.closest('[data-dcard]');unmark();if(card&&map)dayMark=L.polyline(dayPoints(+card.dataset.dcard),{color:'#facc15',weight:11,opacity:.7,interactive:false}).addTo(map)});
$('dayList').addEventListener('mouseleave',unmark);
$('dayList').addEventListener('click',e=>{const card=e.target.closest('[data-dcard]');if(!card||e.target.closest('button,select,a'))return;unmark();day=+card.dataset.dcard+1;plan();map?.fitBounds(dayPoints(day-1),{padding:[30,30]})});

// Footpaths overlay: every path and track in the visible area, from OpenStreetMap
if(map){const paths=L.layerGroup();let loaded='';layerControl.addOverlay(paths,'Footpaths (zoom in)');
 const load=async()=>{if(!map.hasLayer(paths)||map.getZoom()<13)return;const b=map.getBounds(),box=[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].map(x=>x.toFixed(3)).join();if(box==loaded)return;loaded=box;
  try{const r=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:`[out:json][timeout:20];way[highway~"^(path|footway|track|bridleway|steps)$"](${box});out geom 3000;`})});if(!r.ok)throw r.status;
   const found=(await r.json()).elements;if(box!=loaded)return;paths.clearLayers();found.forEach(w=>L.polyline(w.geometry.map(p=>[p.lat,p.lon]),{color:'#f97316',weight:2,dashArray:'4 4',interactive:false}).addTo(paths))}
  catch(e){loaded='';$('msg').textContent='Footpaths could not be loaded. Try again in a moment.'}};
 map.on('moveend overlayadd',load)}

// Search distance and gear picture size
$('radius').onchange=e=>{S.searchRadius=+e.target.value;save()};
function applyPrefs(){$('radius').value=S.searchRadius||400;$('gear').dataset.size=S.iconSize||'m';$('gear').dataset.layout=S.packLayout||'grid';
 for(const[id,key,value]of[['iconSize','size',S.iconSize||'m'],['layout','layout',S.packLayout||'grid']])$(id).querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b.dataset[key]==value);b.setAttribute('aria-pressed',b.dataset[key]==value)});$('bodyKg').value=S.account?.bodyKg||75}
