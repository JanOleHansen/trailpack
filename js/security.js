// Sign-in forms and account settings
let loginMode='login';
const sendJSON=(url,data)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
const reloadHome=async()=>{await forgetData();history.replaceState(null,'',location.pathname);location.reload()};
function setLoginMode(mode){loginMode=mode;const f=$('loginForm');f.querySelectorAll('[data-for]').forEach(el=>{const on=el.dataset.for.includes(mode);el.hidden=!on;if(el.tagName=='INPUT')el.required=on&&el.name!='email'});
 const title={login:'Sign in',register:'Create account',recover:'Reset password'}[mode];$('loginTitle').textContent=title;$('loginGo').textContent=title;$('loginMsg').textContent='';
 f.elements.namedItem('password').placeholder=mode=='recover'?'New password':'Password';f.querySelectorAll('[data-mode-to]').forEach(b=>b.hidden=b.dataset.modeTo==mode)}
$('loginForm').addEventListener('click',e=>{const mode=e.target.dataset.modeTo;if(mode)setLoginMode(mode)});
// shows a recovery code and waits until it has been noted
function showRecovery(code){$('recoveryCode').textContent=code;$('recoveryDlg').showModal();return new Promise(done=>$('recoveryDone').onclick=()=>{$('recoveryDlg').close();done()})}
$('recoveryDlg').addEventListener('cancel',e=>e.preventDefault());
$('loginForm').onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));
 if(loginMode!='login'&&data.password!=data.repeat){$('loginMsg').textContent='The two passwords differ.';return}
 try{const r=await sendJSON('api/'+loginMode,data),reply=await r.json().catch(()=>null);
  if(!r.ok){$('loginMsg').textContent=reply?.error||'That did not work.';return}
  if(reply?.recovery){$('login').close();await showRecovery(reply.recovery)}reloadHome()}
 catch(err){$('loginMsg').textContent='Cannot reach the server.'}};
setLoginMode('login');

$('openSecurity').onclick=()=>{$('securityForm').reset();$('securityMsg').textContent='';$('securityDlg').showModal()};
$('securityClose').onclick=()=>$('securityDlg').close();
$('securityForm').onsubmit=async e=>{e.preventDefault();const action=e.submitter?.value,data=Object.fromEntries(new FormData(e.target)),say=text=>$('securityMsg').textContent=text;
 if(!action)return;if(action=='delete'&&!(await uiConfirm('Delete your account, trips, gear, hikes and photos for good? Export first if you want a copy.')))return;
 if(action=='delete'||action=='export')await flush();
 const r=await sendJSON('api/account/'+action,data),reply=await r.json().catch(()=>null);
 if(!r.ok)return say(reply?.error||'That did not work.');
 if(action=='password'){e.target.reset();say('Password changed. Other devices are signed out.')}
 if(action=='recovery'){$('securityDlg').close();await showRecovery(reply.recovery)}
 if(action=='export'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(reply)],{type:'application/json'}));a.download='trailpack-export.json';a.click();say('Export downloaded.')}
 if(action=='delete'){ready=false;dirty=false;try{delete localStorage.trailpack}catch(err){}reloadHome()}};
