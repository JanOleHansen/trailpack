// Planning with friends: invitations, who brings the shared gear, pack weights
let groups=[];
const post_=async data=>{const r=await fetch('api/groups',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const reply=await r.json().catch(()=>({}));if(!r.ok)throw new Error(reply?.error||'That did not work. Is the new server.py running?');return reply};
const myGroup=()=>groups.find(g=>g.id==current().group&&g.status=='joined');
const snapshot=()=>{const t=current();return{date:t.date||'',notes:t.notes||'',legs:t.legs||[],ends:t.ends||[],ways:t.ways||[]}};
const matches=(x,item)=>{const text=`${x.name} ${x.cat}`.toLowerCase();return item.keywords.toLowerCase().split(',').some(w=>w.trim()&&text.includes(w.trim()))};
// Which of my packed items stand for a shared position: my own choice, otherwise matched by name
const assigned=item=>S.closet.filter(x=>S.trip[x.id]&&(current().shared?.[item.name]?current().shared[item.name].includes(x.id):matches(x,item)));
function packSummary(){const list=myGroup()?.items||[];const items=S.closet.filter(x=>S.trip[x.id]).map(x=>({for:list.filter(s=>assigned(s).includes(x)).map(s=>s.name),name:x.name,cat:x.cat,qty:S.trip[x.id].n,g:Math.round(packedWeight(x)),kind:x.kind}));
 const sum=f=>items.filter(f).reduce((a,x)=>a+x.g,0);return{items,base:sum(x=>x.kind=='base'),total:sum(x=>x.kind!='worn')}}
async function loadGroups(){const r=await fetch('api/groups');if(r.ok)groups=await r.json();
 renderInvites()}
async function refreshGroup(){try{await loadGroups();if(current().group&&myGroup()){await post_({action:'sync',id:current().group,pack:packSummary(),name:current().name,snapshot:snapshot()});await loadGroups()}renderGroup()}catch(e){$('groupBody').textContent=e.message}}
function tripFaces(t){const g=groups.find(g=>g.id==t.group&&g.status=='joined');const others=(g?.members||[]).filter(m=>m.status=='joined'&&!m.me);return others.length?`<span class="faces">${others.map(personIcon).join('')}</span>`:''}
function renderInvites(){if(!$('trips').hidden)renderTrips();$('invites').innerHTML=groups.filter(g=>g.status=='pending').map(g=>`<div class="card row between"><span><b>${esc(g.members.find(m=>m.organiser)?.name||'Someone')}</b> invited you to <b>${esc(g.name)}</b><br><small>Joining shows the members your user name and this trip’s pack list.</small></span><span class="row"><button class="primary" data-join="${esc(g.id)}">Join</button><button data-decline="${esc(g.id)}">Decline</button></span></div>`).join('')}

// Who brings what from the shared list
const bringers=(g,item)=>g.members.flatMap(m=>(m.pack?.items||[]).filter(x=>x.for?.includes(item.name)).map(x=>({who:m.name,what:x.name,qty:+x.qty||1,g:+x.g||0})));
function setAssigned(item,ids){(current().shared??={})[item.name]=ids;save();act(()=>post_({action:'sync',id:current().group,pack:packSummary(),name:current().name,snapshot:snapshot()}))}
function assignRow(item,i){const mine=assigned(item),rest=S.closet.filter(x=>S.trip[x.id]&&!mine.includes(x));
 return`<div class="row mine">${mine.map(x=>`<button data-unassign="${i}" data-gid="${esc(x.id)}" title="Remove from this position">${esc(x.name)} ×</button>`).join('')}<select data-assign="${i}" aria-label="Assign my gear to ${esc(item.name)}"><option value="">+ Assign from my pack</option>${rest.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div>`}
function renderGroup(){const box=$('groupBody'),g=myGroup();
 if(!g){box.innerHTML=`<div class="card"><h3>Plan this trip with friends</h3><p class="mute">Invite them by user name. You see who joins, who brings the shared gear and how heavy each pack is.</p><button class="primary" data-create>Start planning together</button></div>`;return}
 const joined=g.members.filter(m=>m.status=='joined'),max=Math.max(1,...joined.map(m=>+m.pack?.total||0));
 const rows=g.items.map((item,i)=>{const found=bringers(g,item),count=found.reduce((a,x)=>a+x.qty,0),state=!count?['short','Nobody brings this']:count>1?['low',`${count}× packed, could you drop ${count-1}?`]:['ok','Covered'];
  return`<div class="estimate ${state[0]}"><div class="row between"><b>${esc(item.name)}</b><span>${state[1]}</span><button data-dropitem="${i}" aria-label="Remove ${esc(item.name)} from the shared list">×</button></div><small>${found.map(x=>`${esc(x.who)}: ${x.qty>1?x.qty+'× ':''}${esc(x.what)} (${fmt(x.g)})`).join(' · ')}</small>${assignRow(item,i)}</div>`}).join('');
 const head=(title,form,label)=>`<div class="row between"><h3>${title}</h3><button type="button" class="category-add" data-reveal="${form}" aria-label="${label}" title="${label}">+</button></div>`;
 box.innerHTML=`<div class="card">${head('Who is coming','inviteForm','Invite')}<form id="inviteForm" class="row" hidden><input name="name" data-people autocomplete="off" placeholder="Friend’s user name" required><button class="primary">Invite</button></form>${g.members.map((m,i)=>{const who=`${personIcon(m)}<span><b>${esc(m.name)}</b><small>${m.organiser?'organiser':m.status=='joined'?'See gear':''}</small></span>`;
  return`<div class="item">${m.status=='joined'?`<button class="personrow" data-member="${i}">${who}</button>`:`<div class="personrow">${who}</div>`}<span class="chip ${m.status}">${{joined:'Joined',pending:'Pending',declined:'Declined'}[m.status]||''}</span>${g.owner&&!m.me?`<button data-kick="${i}">${m.status=='pending'?'Uninvite':'Remove'}</button>`:''}</div>`}).join('')}
   <div class="row">${g.owner?'':'<button data-route>Get the organiser’s latest route</button>'}<button data-leave>${g.owner?'End group planning':'Leave group'}</button></div></div>
  <div class="card"><h3>Pack weight</h3>${joined.map(m=>`<div class="weightrow"><span>${esc(m.name)}</span><progress max="${max}" value="${+m.pack?.total||0}"></progress><b>${m.pack?fmt(+m.pack.total||0):'not shared yet'}</b><small>${m.pack?'base '+fmt(+m.pack.base||0):''}</small></div>`).join('')}</div>
  <div class="card">${head('Shared gear','itemForm','Add item')}<form id="itemForm" class="row" hidden><input name="name" placeholder="Add item, e.g. Water bag" required><input name="keywords" placeholder="Also match words (comma separated)"><button>Add</button></form>${rows}</div>`}

function tripFrom(g){const s=g.snapshot||{};return{date:s.date||'',notes:s.notes||'',legs:s.legs||[],ends:(s.ends||[]).map(Number),ways:s.ways||[]}}
async function act(run){try{await run();await loadGroups();renderGroup();if(!$('trips').hidden)renderInvites()}catch(e){alert(e.message)}}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset,g=myGroup();
 if(d.reveal){const form=$(d.reveal);form.hidden=!form.hidden;if(!form.hidden)form.querySelector('input').focus()}
 else if(d.create!==undefined)act(async()=>{const r=await post_({action:'create',name:current().name,snapshot:snapshot()});current().group=r.id;save();await post_({action:'sync',id:r.id,pack:packSummary(),name:current().name,snapshot:snapshot()})});
 else if(d.join)act(async()=>{await post_({action:'respond',id:d.join,accept:true});await loadGroups();const found=groups.find(x=>x.id==d.join);
  if(found&&!S.trips.some(t=>t.group==d.join))S.trips.push({id:uid(),name:found.name,photo:'',trip:{},group:found.id,...tripFrom(found)});save();const t=S.trips.find(t=>t.group==d.join);if(t){openTrip(t.id);showScreen('group')}});
 else if(d.decline)act(()=>post_({action:'respond',id:d.decline,accept:false}));
 else if(d.route!==undefined&&(await uiConfirm('Replace your route, days and waypoints of this trip with the organiser’s?')))act(async()=>{Object.assign(current(),tripFrom(g));save();plan()});
 else if(d.leave!==undefined&&(await uiConfirm(g.owner?'End group planning for everyone?':'Leave this group?')))act(async()=>{await post_({action:'leave',id:g.id});delete current().group;save()});
 else if(d.member!==undefined)showMember(g.members[d.member]);
 else if(d.kick!==undefined){const m=g.members[d.kick];if((await uiConfirm(`${m.status=='pending'?'Uninvite':'Remove'} ${m.name}?`)))act(()=>post_({action:'remove',id:g.id,name:m.name}))}
 else if(d.unassign!==undefined){const item=g.items[d.unassign];setAssigned(item,assigned(item).map(x=>x.id).filter(id=>id!=d.gid))}
 else if(d.dropitem!==undefined)act(()=>post_({action:'items',id:g.id,items:g.items.filter((_,i)=>i!=d.dropitem)}))});
$('group').addEventListener('change',e=>{const i=e.target.dataset.assign;if(i===undefined||!e.target.value)return;const item=myGroup().items[i];setAssigned(item,[...assigned(item).map(x=>x.id),e.target.value])});
$('group').addEventListener('submit',e=>{e.preventDefault();const g=myGroup(),data=Object.fromEntries(new FormData(e.target));
 if(e.target.id=='inviteForm')act(()=>post_({action:'invite',id:g.id,name:data.name}));
 else act(()=>post_({action:'items',id:g.id,items:[...g.items,{name:data.name,keywords:[data.name,data.keywords].filter(Boolean).join(',')}]}))});

// Picture size and list or grid layout for the pack
function setGear(key,value){S[key]=value;save();applyPrefs()}
$('iconSize').onclick=e=>{const b=e.target.closest('[data-size]');if(b)setGear('iconSize',b.dataset.size)};
$('layout').onclick=e=>{const b=e.target.closest('[data-layout]');if(b)setGear('packLayout',b.dataset.layout)};
