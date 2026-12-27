// Drag, insert and remove route points
async function editRoute(change){if(busy)return;busy=true;
 const t=track(),cum=t.length?measure(t).cum:[];
 const ends=S.ends.map(km=>t[cum.findIndex(c=>c>=km)]).filter(Boolean); // remember where days end
 const anchors=S.anchors.slice(),segs=S.segs.slice();$('msg').textContent='Updating route…';
 if(await change(anchors,segs)){S.anchors=anchors;S.segs=segs;
  const n=track(),m=n.length?measure(n).cum:[];
  S.ends=n.length?ends.map(p=>m[nearest(n,L.latLng(p[0],p[1]))]).sort((a,b)=>a-b):[];
  $('msg').textContent='Route updated.';save()}
 else $('msg').textContent='No path found there. The route is unchanged.';
 busy=false;plan()}
const movePoint=(i,ll)=>editRoute(async(a,s)=>{const p=[ll.lat,ll.lng];
 const before=i>0?await route(a[i-1],p):null,after=i<a.length-1?await route(p,a[i+1]):null;
 if((i>0&&!before)||(i<a.length-1&&!after))return false;
 if(before)s[i-1]=before;if(after)s[i]=after;a[i]=p;return true});
const removePoint=i=>editRoute(async(a,s)=>{
 if(i==0){a.shift();s.shift()}else if(i==a.length-1){a.pop();s.pop()}
 else{const seg=await route(a[i-1],a[i+1]);if(!seg)return false;s.splice(i-1,2,seg);a.splice(i,1)}return true});
function insertPoint(ll){let best=null;
 S.segs.forEach((s,i)=>{const j=nearest(s,ll),d=ll.distanceTo([s[j][0],s[j][1]]);if(!best||d<best.d)best={i,j,d}});
 if(!best)return;const{i,j}=best,s=S.segs[i];if(j<1||j>s.length-2)return;
 S.segs.splice(i,1,s.slice(0,j+1),s.slice(j));S.anchors.splice(i+1,0,[s[j][0],s[j][1]]);save();plan();
 $('msg').textContent='Point added. Drag it to change the route.'}
function lineClick(line){line.on('click',e=>{if($('mode').value!='route')return;L.DomEvent.stop(e);insertPoint(e.latlng)})}
function drawAnchors(){S.anchors.forEach((a,i)=>L.marker(a,{draggable:true,icon:L.divIcon({className:'anchor'+(i?'':' start'),iconSize:[16,16]})})
 .bindTooltip((i?'Route point':'Start')+': drag to move, right-click to remove')
 .on('dragend',e=>movePoint(i,e.target.getLatLng())).on('contextmenu',()=>removePoint(i)).addTo(layer))}
