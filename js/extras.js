// Walking time (DIN 33466): 4 km/h flat, 300 m/h up, 500 m/h down; larger part plus half the smaller
const walkHours=s=>{const flat=s.km/4,vert=s.up/300+s.down/500;return(Math.max(flat,vert)+Math.min(flat,vert)/2)*(current().pace||1)};
const hm=h=>{const min=Math.round(h*60);return`${Math.floor(min/60)} h ${String(min%60).padStart(2,'0')} min`};
const daysHeader=()=>`<h3>Days<select id="pace" aria-label="Walking pace">${[['Fast',.8],['Normal pace',1],['Relaxed',1.25]].map(([l,v])=>`<option value="${v}"${(current().pace||1)==v?' selected':''}>${l}</option>`).join('')}</select></h3><small>Times are without breaks.</small>`;
$('dayList').addEventListener('change',e=>{if(e.target.id=='pace'){current().pace=+e.target.value;save();plan()}});

// Water, shops and campsites on the elevation profile
function addPois(box,t,m,from,to){const near=S.ways.filter(w=>w.type!='other').map(w=>{const i=nearest(t,L.latLng(w.lat,w.lon));return{...w,km:m.cum[i]}}).filter(w=>w.km>=from&&w.km<=to);
 const water=[from,...near.filter(w=>w.type=='water').map(w=>w.km).sort((a,b)=>a-b),to];
 const gap=Math.max(...water.slice(1).map((k,i)=>k-water[i]));
 box.querySelector('svg').insertAdjacentHTML('afterend',`<div class="pois">${near.map(w=>`<span style="left:${(w.km-from)/(to-from||1)*100}%" title="${esc(w.name)}, km ${w.km.toFixed(1)}">${TYPES[w.type][1]}</span>`).join('')}</div>
  <small>${water.length>2?`Longest stretch without marked water: ${gap.toFixed(1)} km`:'No water spots marked on this stretch.'}</small>`)}

// Forecast for the end point of each day (Open-Meteo, free for non-commercial use)
const wxCache=new Map(),SKY=code=>code==0?'☀️':code<=3?'⛅':code<=48?'🌫️':code<=67?'🌧️':code<=77?'🌨️':code<=82?'🌦️':code<=86?'🌨️':'⛈️';
function loadWeather(cuts,m,t){const start=current().date;
 cuts.slice(1).forEach(async(end,i)=>{const show=text=>{const el=$('wx'+i);if(el)el.textContent=text};
  if(!t.length)return;if(!start)return show('Set a start date under Trips to see the weather.');
  const date=new Date(Date.parse(start)+i*864e5).toISOString().slice(0,10),p=t[Math.max(0,m.cum.findIndex(c=>c>=end))];
  const url=`https://api.open-meteo.com/v1/forecast?latitude=${p[0].toFixed(3)}&longitude=${p[1].toFixed(3)}${p[2]?'&elevation='+Math.round(p[2]):''}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset&timezone=auto&forecast_days=16`;
  try{if(!wxCache.has(url))wxCache.set(url,fetch(url).then(r=>{if(!r.ok)throw r.status;return r.json()}));
   const d=(await wxCache.get(url)).daily,j=d.time.indexOf(date);
   if(j<0||d.temperature_2m_max[j]==null)return show(`${date}: no forecast (available up to 16 days ahead).`);
   show(`${SKY(d.weather_code[j])} ${Math.round(d.temperature_2m_min[j])} to ${Math.round(d.temperature_2m_max[j])} °C, rain ${d.precipitation_probability_max[j]??'?'} % (${d.precipitation_sum[j]} mm), wind ${Math.round(d.wind_speed_10m_max[j])} km/h, sun ${d.sunrise[j].slice(11)} to ${d.sunset[j].slice(11)}. Open-Meteo`)}
  catch(e){wxCache.delete(url);show('Weather could not be loaded.')}})}

// LighterPack CSV import
function parseCSV(text){const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(quoted){if(c=='"'){if(text[i+1]=='"'){cell+='"';i++}else quoted=false}else cell+=c}
  else if(c=='"')quoted=true;else if(c==','){row.push(cell);cell=''}
  else if(c=='\n'){row.push(cell);rows.push(row);row=[];cell=''}else if(c!='\r')cell+=c}
 if(cell||row.length){row.push(cell);rows.push(row)}return rows}
const GRAMS={gram:1,g:1,kilogram:1000,kg:1000,ounce:28.3495,oz:28.3495,pound:453.592,lb:453.592};
$('lpFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;const[head,...rows]=parseCSV((await file.text()).replace(/^\uFEFF/,''));e.target.value='';
 const col=Object.fromEntries((head||[]).map((h,i)=>[h.trim().toLowerCase(),i]));
 if(!('item name' in col&&'weight' in col))return alert('This is not a LighterPack CSV file.');
 const pack=confirm('Also add these items to the current trip’s pack?\nOK: closet and trip. Cancel: closet only.');let added=0,known=0;
 for(const r of rows){const v=k=>(r[col[k]]||'').trim(),name=v('item name')||v('desc');if(!name)continue;
  const g=Math.round((parseFloat(v('weight'))||0)*(GRAMS[v('unit').toLowerCase()]||1)*10)/10,cat=v('category')||'Imported',n=v('qty')===''?1:Math.max(0,parseInt(v('qty'))||0);
  let x=S.closet.find(x=>x.name==name&&x.cat==cat&&x.g==g);
  if(x)known++;else{x={id:uid(),name,cat,g,price:parseFloat(v('price'))||0,kind:v('worn')?'worn':v('consumable')?'consumable':'base',parts:[],photo:/^https?:/.test(v('url'))&&/\.(jpe?g|png|webp)$/i.test(v('url'))?v('url'):''};S.closet.push(x);added++}
  if(pack&&n)S.trip[x.id]??={n,parts:{}}}
 save();renderGear();alert(`Imported ${added} items. ${known} were already in your closet.`)};
