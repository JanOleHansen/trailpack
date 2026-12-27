// Friends list and friend profiles (only for mutual friends)
let friends=[];
const personIcon=p=>p.avatar?.startsWith('data:image/')?`<img class="face" src="${esc(p.avatar)}" alt="${esc(p.name)}" title="${esc(p.name)}">`:`<span class="face" title="${esc(p.name)}">${esc((p.name||'?')[0].toUpperCase())}</span>`;
const friendApi=async(url,data)=>{const r=await fetch(url,data&&{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const reply=await r.json().catch(()=>null);if(!r.ok)throw new Error(reply?.error||'That did not work. Restart server.py and try again.');return reply};
async function renderFriends(){$('friendProfile').innerHTML='';
 try{friends=await friendApi('/api/friends')}catch(e){$('friendList').textContent=e.message;return}
 const row=(f,buttons)=>`<div class="item">${personIcon(f)}<span>${esc(f.name)}</span>${buttons}</div>`,list=status=>friends.filter(f=>f.status==status),n=esc;
 $('friendList').innerHTML=list('incoming').map(f=>row(f,`<small>wants to be friends</small><button class="primary" data-friend="add" data-name="${n(f.name)}">Accept</button><button data-friend="remove" data-name="${n(f.name)}">Decline</button>`)).join('')+
  list('friend').map(f=>row(f,`<button data-profile="${+f.id}">View profile</button><button data-friend="remove" data-name="${n(f.name)}">Remove</button>`)).join('')+
  list('outgoing').map(f=>row(f,`<span class="chip pending">Pending</span><button data-friend="remove" data-name="${n(f.name)}">Cancel</button>`)).join('')||'<p class="mute">No friends yet. Add one by user name.</p>'}
async function showFriend(id){let p;try{p=await friendApi('/api/friends?id='+id)}catch(e){return alert(e.message)}
 const none='<p class="mute">Nothing here yet.</p>';
 $('friendProfile').innerHTML=`<div class="card"><div class="row">${personIcon(p)}<h3>${esc(p.name)}</h3></div></div>
 <div class="card"><h3>Done hikes</h3>${p.hikes.map(h=>`<div class="item"><span>${esc(h.title)}<br><small>${esc(h.date)} · ${(+h.km).toFixed(1)} km · ↑${Math.round(h.up)} m · ${+h.days} d</small></span>${h.shared?`<button data-fhike="${+h.id}">Open</button>`:''}</div>`).join('')||none}</div>
 <div class="card"><h3>Planned</h3>${p.planned.map(t=>`<div class="item"><span>${esc(t.name)}</span><small>${esc(t.date||'no date')} · ${+t.days} d</small></div>`).join('')||none}</div>
 <div class="card"><h3>Gear</h3>${[...p.gear].sort((a,b)=>String(a.cat).localeCompare(String(b.cat))).map(x=>`<div class="item">${/^(data:image\/|https?:)/.test(x.photo)?`<img src="${esc(x.photo)}" alt="">`:''}<span>${esc(x.name)} <small>${esc(x.cat)}</small></span><b>${fmt(+x.g||0)}</b></div>`).join('')||none}</div>`;
 $('friendProfile').scrollIntoView({behavior:'smooth'})}
$('friends').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.profile)showFriend(+d.profile);
 else if(d.fhike)openHike(d.fhike);
 else if(d.friend){if(d.friend=='remove'&&!confirm(`Remove ${d.name}?`))return;try{await friendApi('/api/friends',{action:d.friend,name:d.name})}catch(err){alert(err.message)}renderFriends()}});
$('addFriend').onsubmit=async e=>{e.preventDefault();try{await friendApi('/api/friends',{action:'add',name:new FormData(e.target).get('name')});e.target.reset();renderFriends()}catch(err){alert(err.message)}};
