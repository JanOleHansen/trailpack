// Instant routing like CalTopo: paths around the view are loaded once from OpenStreetMap and searched in the browser.
// Anything outside the loaded area still goes to BRouter / the river search in route.js.
const snapper=(()=>{
 const TILE=.05,CELL=.002,nodes=[],ids=new Map(),edges=[],grid=new Map(),ways=new Set(),tiles=new Map();
 let version=0,busy=false,retryAt=0,tree=null;
 const metres=(a,b)=>Math.hypot(a[0]-b[0],(a[1]-b[1])*Math.cos(a[0]*Math.PI/180))*111320;
 const cell=v=>Math.floor(v/CELL);
 const node=g=>{const k=g.lat+','+g.lon;if(!ids.has(k))ids.set(k,nodes.push({p:[g.lat,g.lon],e:[]})-1);return ids.get(k)};
 // lower is preferred: walkers should stay off big roads
 const COST={path:1,footway:1,bridleway:1,steps:1.1,pedestrian:1,track:1.05,tertiary:1.4,secondary:1.8,primary:2.5};
 function add(way){if(ways.has(way.id)||!way.geometry)return;const t=way.tags||{},water=!!t.waterway;
  if(!water&&(/^(motorway|motorway_link|trunk|trunk_link|construction|proposed|raceway)$/.test(t.highway)||/^(no|private)$/.test(t.foot)||/^(no|private)$/.test(t.access)&&!/^(yes|designated|permissive)$/.test(t.foot)))return;
  ways.add(way.id);const tags=Object.entries(t).map(x=>x.join('=')).join(' ');
  for(let i=1;i<way.geometry.length;i++){const a=node(way.geometry[i-1]),b=node(way.geometry[i]),len=metres(nodes[a].p,nodes[b].p);
   const id=edges.push({a,b,water,tags,w:len*(water?1:COST[t.highway]||1.15)})-1;nodes[a].e.push(id);nodes[b].e.push(id);
   const[p,q]=[nodes[a].p,nodes[b].p];
   for(let y=cell(Math.min(p[0],q[0]));y<=cell(Math.max(p[0],q[0]));y++)for(let x=cell(Math.min(p[1],q[1]));x<=cell(Math.max(p[1],q[1]));x++){const k=y+':'+x;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(id)}}}
 const tilesIn=(s,w,n,e)=>{const out=[];for(let y=Math.floor(s/TILE);y<=Math.floor(n/TILE);y++)for(let x=Math.floor(w/TILE);x<=Math.floor(e/TILE);x++)out.push([y,x]);return out};
 async function load(s,w,n,e){const need=tilesIn(s,w,n,e).filter(t=>!tiles.has(''+t));
  if(busy||!need.length||need.length>30||Date.now()<retryAt)return;busy=true;
  const ys=need.map(t=>t[0]),xs=need.map(t=>t[1]),box=[Math.min(...ys)*TILE,Math.min(...xs)*TILE,(Math.max(...ys)+1)*TILE,(Math.max(...xs)+1)*TILE].map(v=>v.toFixed(4)).join();
  $('msg').textContent='Loading paths for snapping…';
  try{const r=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:`[out:json][timeout:25];(way[highway](${box});way[waterway~"^(river|canal|stream|fairway)$"](${box}););out tags geom;`}),signal:AbortSignal.timeout(30000)});
   if(!r.ok)throw r.status;const j=await r.json();if(j.remark)throw j.remark;j.elements.forEach(add);need.forEach(t=>tiles.set(''+t,true));version++;$('msg').textContent='Paths loaded. Hover to snap.'}
  catch(err){retryAt=Date.now()+20000;$('msg').textContent='Snapping data could not be loaded. Routing still works, only slower.'}
  busy=false}
 // closest point on a loaded way
 function nearest(p,max,water){let best=null;const k=Math.cos(p[0]*Math.PI/180),ry=Math.ceil(max/111320/CELL),rx=Math.ceil(max/111320/k/CELL);
  for(let y=cell(p[0])-ry;y<=cell(p[0])+ry;y++)for(let x=cell(p[1])-rx;x<=cell(p[1])+rx;x++)for(const id of grid.get(y+':'+x)||[]){const ed=edges[id];if(ed.water!=water)continue;
   const a=nodes[ed.a].p,b=nodes[ed.b].p,dx=(b[1]-a[1])*k,dy=b[0]-a[0],f=Math.max(0,Math.min(1,((p[1]-a[1])*k*dx+(p[0]-a[0])*dy)/(dx*dx+dy*dy||1))),
    point=[a[0]+dy*f,a[1]+(b[1]-a[1])*f],d=metres(p,point);if(d<=max){max=d;best={ed,f,point}}}
  return best}
 // shortest paths from the start to everywhere: computed once, then every hover is just a lookup
 function search(from){const cost=new Float64Array(nodes.length).fill(Infinity),prev=new Int32Array(nodes.length).fill(-1),heap=[];
  const push=(d,n,p)=>{if(d>=cost[n])return;cost[n]=d;prev[n]=p;let i=heap.push([d,n])-1;for(let u;i&&heap[u=(i-1)>>1][0]>d;i=u)[heap[u],heap[i]]=[heap[i],heap[u]]};
  push(from.ed.w*from.f,from.ed.a,-1);push(from.ed.w*(1-from.f),from.ed.b,-1);
  while(heap.length){const[d,n]=heap[0],last=heap.pop();if(heap.length){heap[0]=last;for(let i=0,c;(c=2*i+1)<heap.length;i=c){if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[i][0]<=heap[c][0])break;[heap[c],heap[i]]=[heap[i],heap[c]]}}
   if(d>cost[n])continue;for(const id of nodes[n].e){const ed=edges[id];push(d+ed.w,ed.a==n?ed.b:ed.a,n)}}
  return{cost,prev}}
 function route(a,b,mode){if(mode=='straight')return null;const water=mode=='water';
  // only trust the result if the whole area between both ends is loaded
  if(tilesIn(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])).some(t=>!tiles.has(''+t)))return null;
  const from=nearest(a,40,water),to=nearest(b,5,water);if(!from||!to)return null;
  const key=[a,mode,version].join();if(tree?.key!=key)tree={key,...search(from)};
  const{ed,f}=to,viaA=tree.cost[ed.a]+ed.w*f,viaB=tree.cost[ed.b]+ed.w*(1-f),same=ed==from.ed?ed.w*Math.abs(f-from.f):Infinity;
  if(Math.min(viaA,viaB,same)==Infinity)return null;
  const path=[to.point];if(same>Math.min(viaA,viaB))for(let n=viaA<viaB?ed.a:ed.b;n>=0;n=tree.prev[n])path.push(nodes[n].p);
  path.push(from.point);path.reverse();
  return path.map((p,i)=>{const q=[p[0],p[1],null,water?1:0];if(!water&&typeof groundFactor=='function'){const u=path[i-1]||p,on=nearest([(u[0]+p[0])/2,(u[1]+p[1])/2],3,false);if(on)q[5]=groundFactor(on.ed.tags)}return q})}
 // pull the cursor onto a way within 20 screen pixels
 function snapAt(latlng,mode){if(mode=='straight')return null;const edge=map.containerPointToLatLng(map.latLngToContainerPoint(latlng).add([20,0]));
  return nearest([latlng.lat,latlng.lng],map.distance(latlng,edge),mode=='water')?.point}
 if(typeof map!='undefined'&&map){let wait;const view=()=>{clearTimeout(wait);wait=setTimeout(()=>{if($('plan').hidden||map.getZoom()<13)return;const b=map.getBounds();load(b.getSouth(),b.getWest(),b.getNorth(),b.getEast())},500)};map.on('moveend mousemove',view)}
 return{route,snapAt,add,markLoaded:(s,w,n,e)=>tilesIn(s,w,n,e).forEach(t=>tiles.set(''+t,true))}
})();
