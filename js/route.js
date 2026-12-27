// Route planning. A trip has tracks (legs) that are joined in order. Each track can have alternatives;
// the chosen one counts for the main route. trip.legs=[{id,name,off,sel,options:[{id,name,anchors,segs,modes}]}]
const COLORS=['#c8342b','#2563eb','#7c3aed','#d97706','#0f766e','#be185d'];
let activeId=null,drawing=true,snap='trail',showPoints=false,livePreview=true;
let branch=null,joinFrom=null,menu=null,pick=null; // pick: waiting for a click on a track ({type,leg})

const legsOf=t=>t.legs??=[];
const chosen=l=>l.options.find(o=>o.id==l.sel)||l.options[0];
const mainSegs=t=>legsOf(t).filter(l=>!l.off).flatMap(l=>chosen(l).segs);
Object.defineProperty(S,'segs',{configurable:true,get:()=>mainSegs(current())});
// Turn the single route of older accounts into a first track
function migrateRoutes(){S.trips.forEach(t=>{if(!t.legs){t.legs=[];const anchors=t.anchors||[],segs=t.segs||[];
 if(anchors.length||segs.length){const o={id:uid(),name:'Route',anchors,segs,modes:segs.map(()=>'trail')};t.legs.push({id:uid(),name:'Track 1',sel:o.id,options:[o]})}}
 delete t.anchors;delete t.segs})}
migrateRoutes();

const newOption=(name,start)=>({id:uid(),name,anchors:start?[start]:[],segs:[],modes:[]});
const allOptions=()=>legsOf(current()).flatMap((leg,i)=>leg.options.map(o=>({leg,i,o})));
const active=()=>branch?{leg:branch.leg,o:branch.draft}:allOptions().find(x=>x.o.id==activeId)||allOptions().filter(x=>chosen(x.leg)==x.o).at(-1);
const endOf=o=>{const p=o.segs.at(-1)?.at(-1)||o.anchors.at(-1);return p&&[p[0],p[1]]};
function addLeg(chain=true){const legs=legsOf(current()),last=legs.filter(l=>!l.off).at(-1),o=newOption('Route',chain&&last?endOf(chosen(last)):null);
 legs.push({id:uid(),name:'Track '+(legs.length+1),sel:o.id,options:[o]});activeId=o.id;drawing=true}

// Changes to the main route keep day ends at the same places
function keepEnds(change){const before=track(),cum=before.length?measure(before).cum:[];
 const places=S.ends.map(km=>before[cum.findIndex(c=>c>=km)]).filter(Boolean);
 change();const after=track(),m=after.length?measure(after).cum:[];
 S.ends=after.length?[...new Set(places.map(p=>m[nearest(after,L.latLng(p[0],p[1]))]))].sort((a,b)=>a-b):[]}
const commit=change=>{keepEnds(change);save();plan()};

// ---------- finding a path between two points ----------
const dist=(a,b)=>L.latLng(a[0],a[1]).distanceTo([b[0],b[1]]);
function densify(pts,water){const out=[];pts.forEach((p,i)=>{if(i){const a=pts[i-1],n=Math.min(500,Math.floor(dist(a,p)/100));
  for(let k=1;k<=n;k++){const f=k/(n+1);out.push([a[0]+(p[0]-a[0])*f,a[1]+(p[1]-a[1])*f,null])}}out.push([p[0],p[1],null])});
 if(water)out.forEach(p=>p[3]=1);return out}
const straight=(a,b)=>densify([a,b]);
let profiles=['hiking-mountain','trekking'];
async function trailPath(a,b){for(const profile of profiles){try{
 const r=await fetch(`https://brouter.de/brouter?lonlats=${a[1]},${a[0]}|${b[1]},${b[0]}&profile=${profile}&alternativeidx=0&format=geojson`,{signal:AbortSignal.timeout(20000)});
 if(!r.ok)continue;const pts=(await r.json()).features[0].geometry.coordinates.map(c=>[c[1],c[0],c[2]]);
 profiles=[profile,...profiles.filter(x=>x!=profile)];return pts}catch(e){if(e.name=='TimeoutError')return}}}
// Rivers: load the waterways of an area once, then search the shortest way along them
const areas=[];
function waterArea(a,b){const s=Math.min(a[0],b[0]),n=Math.max(a[0],b[0]),w=Math.min(a[1],b[1]),e=Math.max(a[1],b[1]);
 if(n-s>.6||e-w>.8)return Promise.reject('far');
 const hit=areas.find(x=>s>=x.s&&n<=x.n&&w>=x.w&&e<=x.e);if(hit)return hit.graph;
 const box={s:s-.05,n:n+.05,w:w-.07,e:e+.07};
 box.graph=fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:`[out:json][timeout:25];way[waterway~"^(river|canal|stream|fairway)$"](${box.s},${box.w},${box.n},${box.e});out geom;`})})
  .then(r=>{if(!r.ok)throw r.status;return r.json()}).then(j=>{const graph=new Map(),node=p=>{const k=p.lat+','+p.lon;if(!graph.has(k))graph.set(k,{p:[p.lat,p.lon],next:[]});return graph.get(k)};
   j.elements.forEach(way=>way.geometry.forEach((p,i)=>{if(!i)return;const u=node(way.geometry[i-1]),v=node(p),d=dist(u.p,v.p);u.next.push([v,d]);v.next.push([u,d])}));return graph});
 box.graph.catch(()=>areas.splice(areas.indexOf(box),1));areas.push(box);return box.graph}
function shortest(graph,a,b){const near=p=>{let best,d=600;for(const n of graph.values()){const x=dist(p,n.p);if(x<d){d=x;best=n}}return best};
 const from=near(a),to=near(b);if(!from||!to||from==to)return;
 const cost=new Map([[from,0]]),prev=new Map(),heap=[[0,from]];
 const push=x=>{heap.push(x);for(let i=heap.length-1,p;i&&heap[p=(i-1)>>1][0]>heap[i][0];i=p)[heap[p],heap[i]]=[heap[i],heap[p]]};
 const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;for(let i=0,c;(c=2*i+1)<heap.length;i=c){if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[i][0]<=heap[c][0])break;[heap[c],heap[i]]=[heap[i],heap[c]]}}return top};
 while(heap.length){const[d,n]=pop();if(n==to){const path=[n.p];for(let x=to;x!=from;)path.unshift((x=prev.get(x)).p);return path}
  if(d>cost.get(n))continue;for(const[m,len]of n.next){const c=d+len;if(!cost.has(m)||c<cost.get(m)){cost.set(m,c);prev.set(m,n);push([c,m])}}}}

// Returns {pts, mode, note}. Falls back to a straight line and says why.
const cache=new Map();
function findPath(a,b,mode){if(mode=='straight')return Promise.resolve({pts:straight(a,b),mode});
 const key=mode+a+'>'+b;if(!cache.has(key))cache.set(key,(async()=>{let pts,note='No path found, straight line instead';
  if(mode=='trail')pts=await trailPath(a,b);
  else try{const found=shortest(await waterArea(a,b),a,b);if(found)pts=densify(found,true);else note='No connected river here, straight line instead'}
   catch(e){note=e=='far'?'Points too far apart for river snapping':'River data could not be loaded, straight line instead'}
  if(pts)return{pts,mode};cache.delete(key);return{pts:straight(a,b),mode:'straight',note}})());
 return cache.get(key)}

// ---------- drawing with live preview ----------
const preview=map&&L.layerGroup().addTo(map);
let hoverTimer,hoverId=0,previewBusy=false,waiting=null;
function stopPreview(){clearTimeout(hoverTimer);hoverId++;waiting=null;preview?.clearLayers()}
function magnet(latlng){const here=map.latLngToContainerPoint(latlng);
 for(const{o}of allOptions())for(const p of[o.anchors[0],endOf(o)])if(p&&map.latLngToContainerPoint(p).distanceTo(here)<12)return[p[0],p[1]];
 return[latlng.lat,latlng.lng]}
const isDrawing=()=>(drawing||branch)&&$('mode').dataset.value=='route';
function label(pts,note){const m=measure(pts);return`+${m.km.toFixed(2)} km${m.up?`, ↑${Math.round(m.up)} m`:''}${note?'<br>'+note:''}`}
async function runPreview(){if(previewBusy||!waiting)return;const{from,to,mode,id,line}=waiting;waiting=null;previewBusy=true;
 const r=await findPath(from,to,mode);previewBusy=false;
 if(id==hoverId){line.setLatLngs(r.pts.map(p=>[p[0],p[1]])).setStyle({weight:4,dashArray:'8 6',color:r.note?'#d97706':'#17181a'});
  L.tooltip({direction:'right',offset:[14,0]}).setLatLng(to).setContent(label(r.pts,r.note)).addTo(preview)}
 runPreview()}
const hintAt=(p,text)=>{L.circleMarker([p[0],p[1]],{radius:6,color:'#17181a',fillColor:'#fff',fillOpacity:1,interactive:false}).addTo(preview);L.tooltip({direction:'right',offset:[10,0]}).setLatLng([p[0],p[1]]).setContent(text).addTo(preview)};
function onHover(e){stopPreview();if(menu)return;
 if(pick){const leg=legsOf(current()).find(l=>l.id==pick.leg),at=leg&&onLine(chosen(leg).segs.flat(),e.latlng);if(at?.px<=20)hintAt(at.point,pick.type=='split'?'Split here':'Start here');return}
 if(branch){const at=onLine(branch.source.segs.flat(),e.latlng);if(at.px<14&&map.latLngToContainerPoint(e.latlng).distanceTo(map.latLngToContainerPoint(branch.draft.anchors[0]))>20)return hintAt(at.point,'Click to rejoin')}
 if(!isDrawing())return;const a=active(),from=a&&endOf(a.o);if(!from)return;
 const to=magnet(e.latlng),mode=e.originalEvent.shiftKey?'straight':snap,id=hoverId;
 const line=L.polyline([from,to],{color:'#17181a',weight:2,dashArray:'3 7',interactive:false}).addTo(preview);
 if(livePreview)hoverTimer=setTimeout(()=>{waiting={from,to,mode,id,line};runPreview()},mode=='straight'?0:220)}

// Draw a straight placeholder at once and swap in the real path when it arrives
function extend(o,to,mode){const from=endOf(o);if(!from){o.anchors.push(to);save();plan();return Promise.resolve()}
 const holder=straight(from,to);commit(()=>{o.anchors.push(to);o.segs.push(holder);o.modes.push('straight')});
 if(mode=='straight')return Promise.resolve();$('msg').textContent='Finding the path…';
 return findPath(from,to,mode).then(r=>{const k=o.segs.indexOf(holder);if(k<0)return;commit(()=>{o.segs[k]=r.pts;o.modes[k]=r.mode});$('msg').textContent=r.note||'Path added. Press Esc to stop drawing.'})}
function addPoint(e){if(menu){map.closePopup();return}const mode=e.originalEvent.shiftKey?'straight':snap;
 if(branch)return addBranchPoint(e.latlng,mode);
 if(pick)return pickPoint(e.latlng);
 if(!drawing)return;if(!active())addLeg();stopPreview();const{o}=active();activeId=o.id;extend(o,magnet(e.latlng),mode)}

function pickPoint(latlng){const leg=legsOf(current()).find(l=>l.id==pick.leg),type=pick.type;if(!leg){pick=null;return}
 const at=onLine(chosen(leg).segs.flat(),latlng);if(at.px>20){$('msg').textContent='Click directly on the highlighted track.';return}
 pick=null;stopPreview();if(type=='split'){splitLeg(leg,at.point);plan()}else startBranch(leg,at)}

// ---------- positions on a track, cutting and branching ----------
// Closest place on a track: {pos (vertex index + fraction), point, px}
function onLine(pts,latlng){const h=map.latLngToContainerPoint(latlng),at=p=>map.latLngToContainerPoint([p[0],p[1]]);let best={px:1e9};
 for(let i=0;i<pts.length-1;i++){const a=at(pts[i]),b=at(pts[i+1]),dx=b.x-a.x,dy=b.y-a.y;
  const f=Math.max(0,Math.min(1,((h.x-a.x)*dx+(h.y-a.y)*dy)/(dx*dx+dy*dy||1))),px=Math.hypot(a.x+dx*f-h.x,a.y+dy*f-h.y);
  if(px<best.px){const p=pts[i],q=pts[i+1];best={px,pos:i+f,point:[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,p[2]==null||q[2]==null?null:p[2]+(q[2]-p[2])*f,q[3]]}}}
 return best}
// Split a track at a point lying on it into two tracks
function split(o,point){let best;o.segs.forEach((s,k)=>{for(let j=0;j<s.length-1;j++){const extra=dist(s[j],point)+dist(point,s[j+1])-dist(s[j],s[j+1]);if(!best||extra<best.extra)best={extra,k,j}}});
 const{k,j}=best,s=o.segs[k],at=[point[0],point[1]],head=[...s.slice(0,j+1),point],tail=[point,...s.slice(j+1)];
 const A=newOption(o.name),B=newOption(o.name),long=x=>measure(x).km>.001;
 A.segs=[...o.segs.slice(0,k),...(long(head)?[head]:[])];A.modes=o.modes.slice(0,A.segs.length);A.anchors=[...o.anchors.slice(0,k+1),...(long(head)?[at]:[])];
 B.segs=[...(long(tail)?[tail]:[]),...o.segs.slice(k+1)];B.modes=o.modes.slice(o.modes.length-B.segs.length);B.anchors=[...(long(tail)?[at]:[]),...o.anchors.slice(k+1)];
 return[A,B]}
const legOf=(o,name)=>({id:uid(),name,sel:o.id,options:[o]});
function nextName(name){const base=name.replace(/ \(\d+\)$/,'');let n=2;while(legsOf(current()).some(l=>l.name==`${base} (${n})`))n++;return`${base} (${n})`}
function splitLeg(leg,point){if(leg.options.length>1){$('msg').textContent='Delete the alternatives before splitting this track.';return}
 const[A,B]=split(chosen(leg),point);if(!A.segs.length||!B.segs.length){$('msg').textContent='Pick a point further from the end.';return}
 const legs=legsOf(current());commit(()=>legs.splice(legs.indexOf(leg),1,legOf(A,leg.name),legOf(B,nextName(leg.name))));activeId=B.id;drawing=false;plan()}

function startBranch(leg,at){const source=chosen(leg),draft=newOption('Alternative',[at.point[0],at.point[1]]);
 branch={leg,source,draft,start:at,pending:[]};menu=null;map.closePopup();plan();$('msg').textContent='Draw the alternative, then click the track again where it should rejoin. Esc cancels.'}
async function addBranchPoint(latlng,mode){const b=branch;if(!b||b.done)return;stopPreview();
 const hit=onLine(b.source.segs.flat(),latlng),back=hit.px<14&&map.latLngToContainerPoint(latlng).distanceTo(map.latLngToContainerPoint(b.draft.anchors[0]))>20;
 b.pending.push(extend(b.draft,back?[hit.point[0],hit.point[1]]:[latlng.lat,latlng.lng],mode));
 if(!back)return;b.done=true;await Promise.all(b.pending);if(branch!=b)return;finishBranch(hit)}
function finishBranch(end){const{leg,source,draft,start}=branch;let a=start,z=end;
 if(z.pos<a.pos){[a,z]=[z,a];draft.anchors.reverse();draft.segs=draft.segs.reverse().map(s=>s.slice().reverse());draft.modes.reverse()}
 const[pre,rest]=split(source,a.point),[mid,post]=split(rest,z.point),legs=legsOf(current());branch=null;
 draft.name=prompt('Name of the alternative, e.g. North','Alternative')?.trim()||'Alternative';
 commit(()=>{if(leg.options.length==1){mid.name='Main';const middle=legOf(mid,leg.name+' · variant');middle.options.push(draft);
   legs.splice(legs.indexOf(leg),1,...[pre.segs.length&&legOf(pre,leg.name),middle,post.segs.length&&legOf(post,nextName(leg.name))].filter(Boolean))}
  else{const full=newOption(draft.name);for(const k of['segs','modes'])full[k]=[...pre[k],...draft[k],...post[k]];
   full.anchors=[...pre.anchors.slice(0,-1),...draft.anchors,...post.anchors.slice(1)];leg.options.push(full)}});
 activeId=null;drawing=false;plan();$('msg').textContent='Alternative added. Click the dashed line to use it.'}

// Connect two tracks with a new path between their closest ends
function reverse(leg){leg.options.forEach(o=>{o.anchors.reverse();o.segs=o.segs.reverse().map(s=>s.slice().reverse());o.modes.reverse()})}
async function combine(a,b){const oa=chosen(a),ob=chosen(b);if(!oa.segs.length||!ob.segs.length){$('msg').textContent='Both tracks need a path first.';return}
 $('msg').textContent='Looking for the best connection…';
 const tries=await Promise.all([[false,false],[true,false],[false,true],[true,true]].map(async([ra,rb])=>{
  const from=ra?oa.anchors[0]:endOf(oa),to=rb?endOf(ob):ob.anchors[0];return{ra,rb,from,to,gap:dist(from,to)}}));
 // only route the two most promising end pairs
 const best=(await Promise.all(tries.sort((x,y)=>x.gap-y.gap).slice(0,2).map(async t=>({...t,...await findPath(t.from,t.to,snap)}))))
  .sort((x,y)=>measure(x.pts).km*(x.ra||x.rb?1.05:1)-measure(y.pts).km*(y.ra||y.rb?1.05:1))[0];
 const legs=legsOf(current());commit(()=>{if(best.ra)reverse(a);if(best.rb)reverse(b);a.off=b.off=false;
  legs.splice(legs.indexOf(b),1);const at=legs.indexOf(a)+1;
  if(best.gap<15)legs.splice(at,0,b);else{const c=newOption('Route');Object.assign(c,{anchors:[[best.from[0],best.from[1]],[best.to[0],best.to[1]]],segs:[best.pts],modes:[best.mode]});legs.splice(at,0,legOf(c,'Connection'),b)}});
 $('msg').textContent=best.note||`Connected with ${measure(best.pts).km.toFixed(1)} km.`}

// Small menu when a track is clicked
function trackMenu(leg,o,latlng){const at=onLine(o.segs.flat(),latlng),box=document.createElement('div');box.className='trackmenu';
 const item=(text,run)=>{const b=document.createElement('button');b.textContent=text;b.onclick=ev=>{ev.stopPropagation();map.closePopup();menu=null;run()};box.append(b)};
 if(chosen(leg)!=o||leg.off)item('Use this way',()=>commit(()=>{leg.sel=o.id;leg.off=false}));
 else{item('✂ Split here',()=>splitLeg(leg,at.point));item('⑂ Alternative from here',()=>startBranch(leg,at));
  item('● Add drag point',()=>{activeId=o.id;showPoints=true;$('points').classList.add('on');insertPoint(latlng)});
  item('✏️ Continue this track',()=>{activeId=o.id;drawing=true;plan()})}
 stopPreview();menu=L.popup({closeOnClick:false}).setLatLng([at.point[0],at.point[1]]).setContent(box).openOn(map)}

// ---------- editing points of the active track ----------
async function editPoint(change){if(busy)return;busy=true;$('msg').textContent='Updating…';
 const{o}=active(),a=o.anchors.slice(),s=o.segs.slice(),m=o.modes.slice();await change(a,s,m);busy=false;
 commit(()=>Object.assign(o,{anchors:a,segs:s,modes:m}));$('msg').textContent='Track updated.'}
const movePoint=(i,ll)=>editPoint(async(a,s,m)=>{a[i]=magnet(ll);
 for(const k of[i-1,i])if(k>=0&&k<s.length){const r=await findPath(a[k],a[k+1],m[k]);s[k]=r.pts;m[k]=r.mode}});
const removePoint=i=>editPoint(async(a,s,m)=>{a.splice(i,1);
 if(i==0){s.shift();m.shift()}else if(i>=a.length){s.pop();m.pop()}
 else{const r=await findPath(a[i-1],a[i],m[i-1]);s.splice(i-1,2,r.pts);m.splice(i-1,2,r.mode)}});
function insertPoint(ll){const{o}=active();let best;
 o.segs.forEach((s,i)=>{const j=nearest(s,ll),d=ll.distanceTo([s[j][0],s[j][1]]);if(!best||d<best.d)best={i,j,d}});
 if(!best)return;const{i,j}=best,s=o.segs[i];if(j<1||j>s.length-2)return;
 o.segs.splice(i,1,s.slice(0,j+1),s.slice(j));o.modes.splice(i,0,o.modes[i]);showPoints=true;o.anchors.splice(i+1,0,[s[j][0],s[j][1]]);save();plan();
 $('msg').textContent='Point added. Drag it to change the track.'}

// All tracks on the map: chosen ones solid, alternatives dashed, the edited one with points
function drawTracks(dim){const a=active();
 allOptions().forEach(({leg,i,o})=>{const main=chosen(leg)==o&&!leg.off,mine=a?.o==o;
  o.segs.forEach(seg=>{const line=L.polyline(seg.map(p=>[p[0],p[1]]),{color:COLORS[i%6],weight:mine?6:4,opacity:main?(dim?.35:.95):.6,dashArray:main?null:'6 8'}).addTo(layer);
   line.bindTooltip(esc(`${leg.name}: ${o.name}${main?'':' (click to use)'}`),{sticky:true});
   line.on('click',e=>{if($('mode').dataset.value!='route'||branch||pick)return;
    const m=magnet(e.latlng);if(drawing&&(m[0]!=e.latlng.lat||m[1]!=e.latlng.lng))return; // near an end: join it
    L.DomEvent.stop(e);trackMenu(leg,o,e.latlng)})})});
 if(branch)branch.draft.segs.forEach(s=>L.polyline(s.map(p=>[p[0],p[1]]),{color:'#17181a',weight:5,interactive:false}).addTo(layer));
 if(!a)return;const last=a.o.anchors.length-1;
 a.o.anchors.forEach((p,i)=>{const end=i==0||i==last;if(!end&&!showPoints)return;
  const m=L.marker(p,{draggable:showPoints&&!branch,interactive:showPoints,icon:L.divIcon({className:'anchor'+(i?'':' start'),iconSize:[10,10]})}).addTo(layer);
  if(showPoints)m.bindTooltip('Drag to move, right-click to remove').on('dragstart',stopPreview).on('dragend',e=>movePoint(i,e.target.getLatLng())).on('contextmenu',()=>removePoint(i))})}

function renderTracks(){const legs=legsOf(current()),a=active();
 const info=o=>{const t=o.segs.flat();if(!t.length)return'empty';const m=measure(t);return`${m.km.toFixed(1)} km · ↑${Math.round(m.up)} ↓${Math.round(m.down)} m · ${hm(walkHours(m))}`};
 $('tracks').innerHTML='<h3>Tracks</h3>'+legs.map((l,i)=>`<div class="leg${l.off?' off':''}" style="--c:${COLORS[i%6]}">
  <div class="row"><input type="checkbox" data-t="use" data-leg="${l.id}"${l.off?'':' checked'} aria-label="Include in main route"><button class="legname" data-t="rename" data-leg="${l.id}" title="Rename">${esc(l.name)}</button>
   <button data-t="up" data-leg="${l.id}" aria-label="Move up"${i?'':' disabled'}>↑</button><button data-t="del" data-leg="${l.id}" aria-label="Delete track">×</button></div>
  <div class="row legtools"><button data-t="branch" data-leg="${l.id}" class="${pick?.leg==l.id&&pick.type=='branch'?'on':''}">⑂ Alternative</button><button data-t="split" data-leg="${l.id}" class="${pick?.leg==l.id&&pick.type=='split'?'on':''}">✂ Split</button><button data-t="join" data-leg="${l.id}">${joinFrom==l.id?'Cancel':joinFrom?'Connect to this':'⛓ Combine'}</button><button data-t="reverse" data-leg="${l.id}">⇄ Reverse</button></div>
  ${l.options.map(o=>`<div class="option${a?.o==o&&drawing?' editing':''}">${l.options.length>1?`<input type="radio" name="r${l.id}" data-t="pick" data-leg="${l.id}" data-opt="${o.id}"${chosen(l)==o?' checked':''} aria-label="Use ${esc(o.name)}">`:''}
   <span><b>${l.options.length>1?esc(o.name):''}</b> <small>${info(o)}</small></span><button data-t="edit" data-leg="${l.id}" data-opt="${o.id}">${a?.o==o&&drawing?'Done':'Draw'}</button>${l.options.length>1?`<button data-t="delopt" data-leg="${l.id}" data-opt="${o.id}" aria-label="Delete alternative">×</button>`:''}</div>`).join('')}</div>`).join('')+
  `<div class="row"><button class="primary" data-t="new">+ Continue</button><button data-t="separate">+ Start elsewhere</button></div>${legs.length?'':'<p class="mute">Or just click the map to start your first track.</p>'}`}

$('tracks').addEventListener('click',e=>{const{t,leg,opt}=e.target.dataset;if(!t)return;const legs=legsOf(current()),i=legs.findIndex(l=>l.id==leg),l=legs[i];stopPreview();
 if(t=='new'){addLeg();save();plan()}
 else if(t=='edit'){drawing=!(drawing&&active()?.o.id==opt);activeId=opt;plan()}
 else if(t=='pick'){activeId=opt;commit(()=>l.sel=opt)}
 else if(t=='use')commit(()=>l.off=!e.target.checked);
 else if(t=='up')commit(()=>legs.splice(i-1,0,...legs.splice(i,1)));
 else if(t=='rename'){const name=prompt('Track name',l.name)?.trim();if(name){l.name=name;save();plan()}}
 else if(t=='separate'){addLeg(false);save();plan();$('msg').textContent='Click anywhere to start the new track.'}
 else if(t=='branch'||t=='split'){pick={type:t,leg:l.id};branch=null;drawing=false;activeId=chosen(l).id;$('mode').querySelector('[data-mode=route]').click();map?.closePopup();plan();
  $('msg').textContent=t=='split'?'Click the track where you want to split it. Esc cancels.':'Click the track where the alternative should start. Esc cancels.'}
 else if(t=='join'){if(!joinFrom){joinFrom=l.id;$('msg').textContent='Now press “Connect to this” on the second track.'}
  else{const first=legs.find(x=>x.id==joinFrom);joinFrom=null;if(first&&first!=l)combine(first,l)}plan()}
 else if(t=='reverse')commit(()=>reverse(l));
 else if(t=='del'&&confirm(`Delete “${l.name}”?`))commit(()=>legs.splice(i,1));
 else if(t=='delopt'&&confirm('Delete this alternative?'))commit(()=>{l.options=l.options.filter(o=>o.id!=opt);l.sel=chosen(l).id})});
$('points').onclick=()=>{showPoints=!showPoints;$('points').classList.toggle('on',showPoints);plan()};
$('live').onclick=()=>{livePreview=!livePreview;$('live').classList.toggle('on',livePreview);stopPreview()};
if(map)map.on('popupclose',()=>menu=null);
$('snap').addEventListener('click',e=>{const b=e.target.closest('[data-snap]');if(!b)return;snap=b.dataset.snap;stopPreview();
 $('snap').querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x==b);x.setAttribute('aria-pressed',x==b)})});
if(map){map.on('mousemove',onHover);map.on('mouseout',stopPreview)}
addEventListener('keydown',e=>{if(e.key=='Escape'&&!$('plan').hidden&&!document.querySelector('dialog[open]')){drawing=false;branch=null;joinFrom=null;pick=null;map?.closePopup();stopPreview();plan()}});

$('undo').onclick=()=>{const a=active();if(!a||busy)return;stopPreview();commit(()=>{if(a.o.segs.length){a.o.segs.pop();a.o.modes.pop();a.o.anchors.pop()}else a.o.anchors.pop()})};
$('clear').onclick=()=>{if(confirm('Delete all tracks and day splits of this trip?')){current().legs=[];S.ends=[];day=0;activeId=null;drawing=true;stopPreview();save();plan()}};
$('gpx').onchange=async e=>{const f=e.target.files[0];if(!f)return;const x=new DOMParser().parseFromString(await f.text(),'text/xml');
 let q=[...x.querySelectorAll('trkpt')];if(!q.length)q=[...x.querySelectorAll('rtept')];
 const pts=q.map(p=>{const ele=p.querySelector('ele');return[+p.getAttribute('lat'),+p.getAttribute('lon'),ele?+ele.textContent:null]});e.target.value='';
 if(pts.length<2){$('msg').textContent='That file has no track or route in it.';return}
 const o={id:uid(),name:'Route',anchors:[pts[0],pts.at(-1)].map(p=>[p[0],p[1]]),segs:[pts],modes:['trail']};
 activeId=o.id;drawing=false;commit(()=>legsOf(current()).push({id:uid(),name:f.name.replace(/\.gpx$/i,''),sel:o.id,options:[o]}));map?.fitBounds(pts.map(p=>[p[0],p[1]]))};
$('exp').onclick=()=>{const trk=(name,pts)=>`<trk><name>${esc(name)}</name><trkseg>${pts.map(p=>`<trkpt lat="${p[0]}" lon="${p[1]}">${p[2]==null?'':`<ele>${p[2]}</ele>`}</trkpt>`).join('')}</trkseg></trk>`;
 const others=allOptions().filter(({leg,o})=>o.segs.length&&(leg.off||chosen(leg)!=o)).map(({leg,o})=>trk(`${leg.name}: ${o.name}`,o.segs.flat())).join('');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([`<?xml version="1.0"?><gpx version="1.1" creator="Trailpack" xmlns="http://www.topografix.com/GPX/1/1">${S.ways.map(w=>`<wpt lat="${w.lat}" lon="${w.lon}"><name>${esc(w.name)}</name></wpt>`).join('')}${trk('Main route',track())}${others}</gpx>`]));a.download='trip.gpx';a.click()};
