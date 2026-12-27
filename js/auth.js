// Sign-in, then load this user's data and start the app
async function post(url,data){return fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})}
async function boot(){let r;
 try{r=await fetch('/api/state')}catch(e){r=null}
 if(r?.status==401){if(!$('login').open)$('login').showModal();return}
 if(!r?.ok){$('loginMsg').textContent='Cannot reach the server. Start it with “python3 server.py” and reload.';$('login').showModal();return}
 const d=await r.json();version=d.version;if(d.state)Object.assign(S,d.state);
 const needsAccountMigration=!d.state?.account;normalizeAccount();migrateRoutes();applyPrefs();applyLanguage(S.account.language);loadGroups();
 if(!S.account.name&&d.accountName)S.account.name=d.accountName;
 if(!Array.isArray(S.pointTypes)||!S.pointTypes.length)S.pointTypes=structuredClone(DEFAULT_POINT_TYPES);
 ready=true;$('login').close();
 updateAccountButton();
 if(!d.state||needsAccountMigration){save();if(!d.state)try{localStorage.trailpackImported=1}catch(e){}}
 showScreen('trips');
 plan();renderGear();$('curName').textContent=current().name;
 const linked=/^#hike=(\d+)$/.exec(location.hash);if(linked)openHike(linked[1])}
$('login').addEventListener('cancel',e=>e.preventDefault());
$('loginForm').onsubmit=async e=>{e.preventDefault();const url=e.submitter?.value=='register'?'/api/register':'/api/login';
 try{const r=await post(url,Object.fromEntries(new FormData(e.target)));
  if(!r.ok){$('loginMsg').textContent=(await r.json())?.error||'Sign-in failed.';return}
  history.replaceState(null,'',location.pathname);location.reload()}catch(err){$('loginMsg').textContent='Cannot reach the server.'}};
$('logout').onclick=async()=>{await flush();if((dirty||sending)&&!confirm('Some changes are not saved yet. Sign out anyway?'))return;ready=false;dirty=false;await post('/api/logout',{});location.reload()};
boot();
