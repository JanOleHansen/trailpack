// Sign-in, then load this user's data and start the app
async function post(url,data){return fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})}
async function boot(){let r;
 try{r=await fetch('api/state')}catch(e){r=null}
 if(r?.status==401){await forgetData();if(!$('login').open)$('login').showModal();return}
 if(!r?.ok){$('loginMsg').textContent='Cannot reach the server. Check your connection and reload.';$('login').showModal();return}
 const d=await r.json();version=d.version;accountName=d.accountName;cacheState(d);if(d.state)Object.assign(S,d.state);
 const needsAccountMigration=!d.state?.account;normalizeAccount();migrateRoutes();applyPrefs();applyLanguage(S.account.language);loadGroups();
 if(!S.account.name&&d.accountName)S.account.name=d.accountName;
 const pointTypesMigrated=migratePointTypes();
 ready=true;$('login').close();
 updateAccountButton();
 if(!d.state||needsAccountMigration||pointTypesMigrated){save();if(!d.state)try{localStorage.trailpackImported=1}catch(e){}}
 showScreen('trips');
 plan();renderGear();$('curName').textContent=current().name;
 const linked=/^#hike=(\d+)$/.exec(location.hash);if(linked)openHike(linked[1])}
$('login').addEventListener('cancel',e=>e.preventDefault());
$('logout').onclick=async()=>{await flush();if((dirty||sending)&&!(await uiConfirm('Some changes are not saved yet. Sign out anyway?')))return;const unsaved=dirty;ready=false;dirty=false;
 try{if(!(await post('api/logout',{})).ok)throw 0}catch(e){ready=true;if(unsaved)save();return alert('Signing out needs a connection.')}
 await forgetData();location.reload()};
boot();
