// Friends list and friend profiles (only for mutual friends)
let friends=[];
const personIcon=p=>p.avatar?.startsWith('data:image/')?`<img class="face" src="${esc(p.avatar)}" alt="${esc(p.name)}" title="${esc(p.name)}">`:`<span class="face" title="${esc(p.name)}">${esc((p.name||'?')[0].toUpperCase())}</span>`;
const friendApi=async(url,data)=>{const r=await fetch(url,data&&{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const reply=await r.json().catch(()=>null);if(!r.ok)throw new Error(reply?.error||'That did not work. Restart server.py and try again.');return reply};
async function renderFriends(){
 try{friends=await friendApi('/api/friends')}catch(e){$('friendList').textContent=e.message;return}
 const row=(f,buttons)=>`<div class="item">${personIcon(f)}<span>${esc(f.name)}</span>${buttons}</div>`,list=status=>friends.filter(f=>f.status==status),n=esc;
 $('friendList').innerHTML=list('incoming').map(f=>row(f,`<small>wants to be friends</small><button class="primary" data-friend="add" data-name="${n(f.name)}">Accept</button><button data-friend="remove" data-name="${n(f.name)}">Decline</button>`)).join('')+
  list('friend').map(f=>`<div class="item"><button class="personrow" data-profile="${+f.id}">${personIcon(f)}<span><b>${n(f.name)}</b><small>See gear and hikes</small></span><span aria-hidden="true">›</span></button></div>`).join('')+
  list('outgoing').map(f=>row(f,`<span class="chip pending">Pending</span><button data-friend="remove" data-name="${n(f.name)}">Cancel</button>`)).join('')||'<p class="mute">No friends yet. Add one by user name.</p>'}
// Gear grouped by category, heaviest category first
function gearList(items){const cats={};for(const x of items)(cats[x.cat||'Other']??=[]).push(x);
 const sum=a=>a.reduce((n,x)=>n+(+x.g||0),0);
 return Object.entries(cats).sort((a,b)=>sum(b[1])-sum(a[1])).map(([cat,list])=>`<details class="gearcat" open><summary><span>${esc(cat)} <small>${list.length}</small></span><b>${fmt(sum(list))}</b></summary>${list.sort((a,b)=>b.g-a.g).map(x=>`<div class="item">${/^(data:image\/|https?:)/.test(x.photo)?`<img src="${esc(x.photo)}" alt="">`:''}<span>${+x.qty>1?+x.qty+'× ':''}${esc(x.name)}${x.kind=='worn'?' <small>worn</small>':''}${x.for?.length?`<small class="brings">Brings for the group: ${esc(x.for.join(', '))}</small>`:''}</span><b>${fmt(+x.g||0)}</b></div>`).join('')}</details>`).join('')||'<p class="mute">No gear here yet.</p>'}
const tiles=list=>`<div class="totals">${list.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;
function openPerson(p,sub,body){$('personBody').innerHTML=`<div class="person-head">${personIcon(p)}<div><h2 id="personName">${esc(p.name)}</h2><small>${esc(sub)}</small></div></div>${body}`;
 if(!$('personDlg').open)$('personDlg').showModal();$('personDlg').scrollTop=0}
function showMember(m){const pack=m.pack;
 openPerson(m,`Pack for ${current().name}`,pack?tiles([['Base weight',fmt(+pack.base||0)],['Pack total',fmt(+pack.total||0)],['Items',pack.items.length]])+gearList(pack.items)
  :'<p class="mute">No pack shared yet. It appears once they open the Group tab of this trip.</p>')}
async function showFriend(id){let p;try{p=await friendApi('/api/friends?id='+id)}catch(e){return alert(e.message)}
 reopenFriend=id;const none='<p class="mute">Nothing here yet.</p>';
 const hikes=p.hikes.map(h=>`<div class="item"><span><b>${esc(h.title)}</b><small class="brings">${esc(h.date)} · ${(+h.km).toFixed(1)} km · ↑${Math.round(h.up)} m · ${+h.days} d</small></span>${h.shared?`<button data-fhike="${+h.id}">View hike</button>`:''}</div>`).join('')||none;
 const planned=p.planned.map(t=>`<div class="item"><span>${esc(t.name)}</span><small>${esc(t.date||'no date')} · ${+t.days} d</small></div>`).join('')||none;
 openPerson(p,'Friend',tiles([['Hikes',p.hikes.length],['Distance',p.hikes.reduce((a,h)=>a+(+h.km||0),0).toFixed(0)+' km'],['Gear items',p.gear.length]])+
  `<div class="segment" role="group" aria-label="Profile section">${[['gear','Gear'],['hikes','Hikes'],['planned','Planned']].map(([k,l],i)=>`<button data-tab="${k}" class="${i?'':'on'}">${l}</button>`).join('')}</div>
  <div data-pane="gear">${gearList(p.gear)}</div><div data-pane="hikes" hidden>${hikes}</div><div data-pane="planned" hidden>${planned}</div>
  <button class="unfriend" data-unfriend="${esc(p.name)}">Remove friend</button>`)}
$('personDlg').addEventListener('click',async e=>{const dlg=$('personDlg'),b=e.target.closest('button');
 if(!b){const r=dlg.getBoundingClientRect();if(e.target==dlg&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dlg.close();return}
 const d=b.dataset;
 if(d.tab){dlg.querySelectorAll('[data-tab]').forEach(x=>x.className=x==b?'on':'');dlg.querySelectorAll('[data-pane]').forEach(x=>x.hidden=x.dataset.pane!=d.tab)}
 if(d.fhike){dlg.close();openHike(d.fhike)}
 if(d.unfriend&&(await uiConfirm(`Remove ${d.unfriend}?`)))try{await friendApi('/api/friends',{action:'remove',name:d.unfriend});dlg.close();renderFriends()}catch(err){alert(err.message)}});
$('friends').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.profile)showFriend(+d.profile);
 else if(d.friend){if(d.friend=='remove'&&!(await uiConfirm(`Remove ${d.name}?`)))return;try{await friendApi('/api/friends',{action:d.friend,name:d.name})}catch(err){alert(err.message)}renderFriends()}});
$('addFriend').onsubmit=async e=>{e.preventDefault();try{await friendApi('/api/friends',{action:'add',name:new FormData(e.target).get('name')});e.target.reset();renderFriends()}catch(err){alert(err.message)}};
