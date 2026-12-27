// Walking time (DIN 33466): personal flat speed, 300 m/h up, 500 m/h down; larger part plus half the smaller
const walkHours=s=>{const flat=(s.km-(s.wkm||0))/(S.account.speed||DEFAULT_ACCOUNT.speed)+(s.wkm||0)/5,vert=(s.up-(s.wup||0))/300+(s.down-(s.wdown||0))/500;return(Math.max(flat,vert)+Math.min(flat,vert)/2)*(current().pace||1)};
const hm=h=>{const min=Math.round(h*60);return`${Math.floor(min/60)} h ${String(min%60).padStart(2,'0')} min`};
const daysHeader=()=>`<h3>Days<select id="pace" aria-label="Walking pace">${[['Fast',.8],['Normal pace',1],['Relaxed',1.25]].map(([l,v])=>`<option value="${v}"${(current().pace||1)==v?' selected':''}>${l}</option>`).join('')}</select></h3><small>Times are without breaks.</small>`;
$('dayList').addEventListener('change',e=>{if(e.target.id=='pace'){current().pace=+e.target.value;save();plan()}});

// Water, shops and campsites on the elevation profile
function addPois(box,t,m,from,to){const near=S.ways.filter(w=>w.type!='other').map(w=>{const i=nearest(t,L.latLng(w.lat,w.lon));return{...w,km:m.cum[i]}}).filter(w=>w.km>=from&&w.km<=to);
 const water=[from,...near.filter(w=>w.type=='water').map(w=>w.km).sort((a,b)=>a-b),to];
 const gap=Math.max(...water.slice(1).map((k,i)=>k-water[i]));
 box.querySelector('svg').insertAdjacentHTML('afterend',`<div class="pois">${near.map(w=>`<span style="left:${(w.km-from)/(to-from||1)*100}%" title="${esc(w.name)}, km ${w.km.toFixed(1)}">${esc(pointTypeIcon(w.type))}</span>`).join('')}</div>
  <small>${water.length>2?`Longest stretch without marked water: ${gap.toFixed(1)} km`:'No water spots marked on this stretch.'}</small>`)}

// Open-Meteo forecasts cover 16 days; farther dates use the same calendar date last year.
const wxCache=new Map();
const dateOnly=d=>d.toISOString().slice(0,10);
function priorYear(date){const d=new Date(`${date}T12:00:00Z`);d.setUTCFullYear(d.getUTCFullYear()-1);return dateOnly(d)}
function sleepSystemWeatherNote(overnightLow,source){
 const system=packedSleepSystem(),details=[];
 if(system.padCount)details.push(`${system.padCount} pad${system.padCount===1?'':'s'} · combined R ${system.padR.toFixed(1)}`);
 if(system.bagCount)details.push(`${system.bagCount} bag${system.bagCount===1?'':'s'} · coldest comfort ${system.bagLimit.toFixed(1)}°C`);
 if(!details.length)return'';
 const summary=`<small class="sleep-system-note">Packed sleep kit: ${details.join(' · ')}</small>`;
 if(system.bagLimit==null||!Number.isFinite(overnightLow)||overnightLow>=system.bagLimit)return summary;
 const context=source.includes('estimate')?'Historical estimate':source.includes('Observed')?'Observed overnight low':'Forecast overnight low';
 return summary+`<small class="sleep-warning" role="status">${context} ${overnightLow.toFixed(1)}°C is colder than your coldest packed sleeping-bag comfort rating (${system.bagLimit.toFixed(1)}°C). The sleep setup may be too cold.</small>`
}
function weatherCard(data,source,historicalDate){
 const d=data.daily,j=d.time.indexOf(historicalDate);
 if(j<0||d.temperature_2m_max[j]==null)return'<small class="mute">No weather data is available for this date.</small>';
 const rain=d.precipitation_probability_max?.[j],sunrise=d.sunrise?.[j]?.slice(11,16),sunset=d.sunset?.[j]?.slice(11,16);
 return`<div class="weather-line"><b class="weather-temperature">${Math.round(d.temperature_2m_min[j])}°–${Math.round(d.temperature_2m_max[j])}°C</b><small class="weather-source">${esc(source)}</small></div>
  <div class="weather-metrics"><span>Rain <b>${rain==null?'—':`${rain}%`} · ${d.precipitation_sum[j]} mm</b></span><span>Wind <b>${Math.round(d.wind_speed_10m_max[j])} km/h</b></span>${sunrise&&sunset?`<span>Daylight <b>${sunrise}–${sunset}</b></span>`:''}</div>${sleepSystemWeatherNote(d.temperature_2m_min[j],source)}`;
}
function loadWeather(cuts,m,t){const start=current().date;
 cuts.slice(1).forEach(async(end,i)=>{const el=$('wx'+i),show=html=>{if(el?.isConnected)el.innerHTML=html};
  if(!t.length)return show('<small class="mute">Add a route to see weather.</small>');
  if(!start)return show('<small class="mute">Set a start date under Trips to see the weather.</small>');
  const date=dateOnly(new Date(Date.parse(start)+i*864e5)),today=dateOnly(new Date()),forecastEnd=dateOnly(new Date(Date.now()+15*864e5));
  const observed=date<today,estimate=!observed&&date>forecastEnd,queryDate=estimate?priorYear(date):date,p=t[Math.max(0,m.cum.findIndex(c=>c>=end))];
  const base=observed||estimate?'https://archive-api.open-meteo.com/v1/archive':'https://api.open-meteo.com/v1/forecast';
  const daily='weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,sunrise,sunset'+(base.includes('/forecast')?',precipitation_probability_max':'');
  const url=`${base}?latitude=${p[0].toFixed(3)}&longitude=${p[1].toFixed(3)}${p[2]?'&elevation='+Math.round(p[2]):''}&daily=${daily}&timezone=auto&start_date=${queryDate}&end_date=${queryDate}`;
  try{if(!wxCache.has(url))wxCache.set(url,fetch(url).then(r=>{if(!r.ok)throw new Error(`Weather service returned ${r.status}`);return r.json()}));
   const data=await wxCache.get(url),source=estimate?`Last year's observed weather · ${queryDate} · estimate`:observed?`Observed weather · ${queryDate}`:'Forecast · Open-Meteo';
   show(weatherCard(data,source,queryDate))}
  catch(e){wxCache.delete(url);show('<small class="weather-error">Weather could not be loaded. Try again later.</small>')}})}

// LighterPack CSV import
function parseCSV(text){const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(quoted){if(c=='"'){if(text[i+1]=='"'){cell+='"';i++}else quoted=false}else cell+=c}
  else if(c=='"')quoted=true;else if(c==','){row.push(cell);cell=''}
  else if(c=='\n'){row.push(cell);rows.push(row);row=[];cell=''}else if(c!='\r')cell+=c}
 if(cell||row.length){row.push(cell);rows.push(row)}return rows}
const GRAMS={gram:1,g:1,kilogram:1000,kg:1000,ounce:28.3495,oz:28.3495,pound:453.592,lb:453.592};
let lpImportRows=[];
$('lpFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;
 try{
  const[head,...rows]=parseCSV((await file.text()).replace(/^\uFEFF/,''));e.target.value='';
  const col=Object.fromEntries((head||[]).map((h,i)=>[h.trim().toLowerCase(),i]));
  if(!('item name' in col&&'weight' in col)){alert('This is not a LighterPack CSV file.');return}
  const pending=[];
  lpImportRows=rows.map(r=>{const v=k=>(r[col[k]]||'').trim(),name=v('item name')||v('desc');if(!name)return null;
   const g=Math.round((parseFloat(v('weight'))||0)*(GRAMS[v('unit').toLowerCase()]||1)*10)/10,cat=v('category')||'Imported',n=v('qty')===''?1:Math.max(0,parseInt(v('qty'))||0);
   const existing=S.closet.find(x=>x.name==name&&x.cat==cat&&x.g==g),repeated=pending.find(x=>x.name==name&&x.cat==cat&&x.g==g);
   const item=existing||repeated||{id:uid(),name,cat,g,price:parseFloat(v('price'))||0,kind:v('worn')?'worn':v('consumable')?'consumable':'base',parts:[],photo:/^https?:/.test(v('url'))&&/\.(jpe?g|png|webp)$/i.test(v('url'))?v('url'):''};
   if(!existing&&!repeated)pending.push(item);
   return{item,name,cat,g,n,known:!!existing,repeated:!!repeated}
  }).filter(Boolean);
  if(!lpImportRows.length){alert('No gear items were found in that CSV.');return}
  $('lpImportSummary').textContent=`${lpImportRows.length} item rows found. Select which items to import.`;
  $('lpImportItems').innerHTML=lpImportRows.map((x,i)=>`<label class="lp-import-row"><input type="checkbox" data-lp-row="${i}" checked><span><b>${esc(x.name)}</b><small>${esc(x.cat)} · ${fmt(x.g)} · quantity ${x.n}</small></span><small class="import-match">${x.known?'Already in closet':x.repeated?'Repeated in file':'New item'}</small></label>`).join('');
  $('lpImportDlg').showModal()
 }catch(err){e.target.value='';alert('The LighterPack file could not be read.')}}
$('lpImportForm').onsubmit=e=>{e.preventDefault();const selected=[...$('lpImportItems').querySelectorAll('[data-lp-row]:checked')].map(box=>lpImportRows[+box.dataset.lpRow]);
 const addToTrip=e.target.elements.namedItem('pack').checked,added=new Set(),packed=new Map();
 selected.forEach(row=>{const item=row.item;if(!S.closet.includes(item)&&!added.has(item)){S.closet.push(item);added.add(item)}
  if(addToTrip&&row.n)packed.set(item,(packed.get(item)||0)+row.n)});
 packed.forEach((n,item)=>{S.trip[item.id]??={n:0,parts:{}};S.trip[item.id].n+=n});
 $('lpImportDlg').close();save();renderGear();
 $('lpImportStatus').textContent=`Imported ${added.size} new items; ${selected.length-added.size} selected rows matched existing items.`;
 $('lpImportStatus').hidden=false};
