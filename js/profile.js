// Elevation profile under the map. Follows the Whole / Day tabs.
let prof=null,dot=null;
function drawProfile(t,m,from,to){prof={t,m,from,to};const box=$('profile');if(box.hidden)return;
 const idx=t.map((_,i)=>i).filter(i=>m.cum[i]>=from&&m.cum[i]<=to&&t[i][2]!=null);
 if(idx.length<2||!idx.some(i=>t[i][2])){box.innerHTML='<p class="mute">No elevation data yet. Plan a route or import a GPX file with heights.</p>';return}
 const ele=idx.map(i=>t[i][2]||0),lo=ele.reduce((a,b)=>Math.min(a,b)),hi=ele.reduce((a,b)=>Math.max(a,b));
 const x=km=>(km-from)/(to-from||1)*1000,y=e=>140-(e-lo)/(hi-lo||1)*125;
 const line=idx.map(i=>`${x(m.cum[i]).toFixed(1)},${y(t[i][2]||0).toFixed(1)}`).join(' ');
 box.innerHTML=`<div class="row between"><small>${Math.round(lo)} to ${Math.round(hi)} m</small><small id="at">Hover to inspect</small><small>km ${from.toFixed(1)} to ${to.toFixed(1)}</small></div>
 <svg viewBox="0 0 1000 150" preserveAspectRatio="none"><polygon points="0,150 ${line} 1000,150"/><polyline points="${line}"/>${S.ends.filter(k=>k>from&&k<to).map(k=>`<line class="end" x1="${x(k)}" x2="${x(k)}" y1="0" y2="150"/>`).join('')}<line id="cur" y1="0" y2="150"/></svg>`;
 addPois(box,t,m,from,to);
 const svg=box.querySelector('svg');
 svg.onpointermove=e=>{const r=svg.getBoundingClientRect(),km=from+Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))*(to-from);
  const i=idx.find(j=>m.cum[j]>=km)??idx.at(-1),p=t[i];
  $('cur').setAttribute('x1',x(m.cum[i]));$('cur').setAttribute('x2',x(m.cum[i]));
  $('at').textContent=`km ${m.cum[i].toFixed(1)}, ${Math.round(p[2]||0)} m`;
  if(map){dot??=L.circleMarker([0,0],{radius:7,color:'#fff',fillColor:'#17302a',fillOpacity:1,interactive:false});dot.setLatLng([p[0],p[1]]).addTo(map)}};
 svg.onpointerleave=()=>dot?.remove()}
$('profBtn').onclick=()=>{const b=$('profile');b.hidden=!b.hidden;$('profBtn').className=b.hidden?'':'on';$('profBtn').setAttribute('aria-expanded',!b.hidden);if(prof)drawProfile(prof.t,prof.m,prof.from,prof.to);map?.invalidateSize()};
