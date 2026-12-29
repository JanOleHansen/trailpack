// In-app messages and questions instead of the browser's pop-ups, and name suggestions while typing
function toast(message){let box=document.getElementById('toasts');if(!box){box=document.createElement('div');box.id='toasts';box.setAttribute('role','status')}
 // an open dialog covers the page, so the message has to sit inside it
 ([...document.querySelectorAll('dialog[open]')].pop()||document.body).append(box);
 const note=document.createElement('div');note.className='toast';note.textContent=message;box.append(note);setTimeout(()=>note.remove(),Math.max(4000,message.length*70))}
window.alert=toast;
const flash=message=>{try{sessionStorage.flash=message}catch(e){}};
try{if(sessionStorage.flash){const m=sessionStorage.flash;delete sessionStorage.flash;setTimeout(()=>toast(m),300)}}catch(e){}
function askDialog(message,input,value=''){return new Promise(done=>{const d=document.createElement('dialog'),form=document.createElement('form'),text=document.createElement('p'),field=document.createElement('input'),row=document.createElement('div');
 d.className='ask';form.method='dialog';text.textContent=message;field.value=value;field.maxLength=80;field.hidden=!input;field.setAttribute('aria-label',message);row.className='row';
 const danger=/^(delete|remove|uninvite|leave|end|clear)/i.test(message);
 row.innerHTML=`<button type="button">Cancel</button><button class="primary${danger?' danger':''}" value="ok">${input?'Save':danger?message.split(' ')[0]:'Continue'}</button>`;
 form.append(text,field,row);d.append(form);document.body.append(d);row.firstElementChild.onclick=()=>d.close();
 d.onclose=()=>{const ok=d.returnValue=='ok';d.remove();done(input?(ok?field.value:null):ok)};d.showModal();(input?field:row.lastElementChild).focus();if(input)field.select()})}
const uiConfirm=message=>askDialog(message,false);
const uiPrompt=(message,value)=>askDialog(message,true,value);

// Any <input data-people> suggests accounts from the second letter on
let peopleTimer,peopleList;
const closePeople=()=>{peopleList?.remove();peopleList=null};
document.addEventListener('input',e=>{const field=e.target;if(field.dataset?.people===undefined)return;clearTimeout(peopleTimer);const q=field.value.trim();if(q.length<2)return closePeople();
 peopleTimer=setTimeout(async()=>{const r=await fetch('/api/users?q='+encodeURIComponent(q)).catch(()=>null);if(!r?.ok||field.value.trim()!=q)return;const found=await r.json();closePeople();
  peopleList=document.createElement('div');peopleList.className='suggest';if(!found.length)peopleList.textContent='No one found';
  found.forEach(p=>{const b=document.createElement('button');b.type='button';const face=document.createElement(p.avatar?'img':'span');face.className='pic';if(p.avatar)face.src=p.avatar;else face.textContent=p.name[0].toUpperCase();
   const label=document.createElement('span');label.textContent=p.display&&p.display!=p.name?`${p.display} (@${p.name})`:p.name;b.append(face,label);
   b.onmousedown=ev=>ev.preventDefault();b.onclick=()=>{field.value=p.name;closePeople();field.focus()};peopleList.append(b)});
  field.after(peopleList);peopleList.style.top=field.offsetTop+field.offsetHeight+4+'px';peopleList.style.left=field.offsetLeft+'px';peopleList.style.minWidth=field.offsetWidth+'px'},200)});
document.addEventListener('keydown',e=>{if(!peopleList||e.target.dataset?.people===undefined)return;const all=[...peopleList.querySelectorAll('button')];let i=all.findIndex(b=>b.classList.contains('on'));
 if(e.key=='ArrowDown'||e.key=='ArrowUp'){e.preventDefault();i=(i+(e.key=='ArrowDown'?1:i<0?0:-1)+all.length)%all.length;all.forEach((b,j)=>b.classList.toggle('on',i==j))}
 else if(e.key=='Enter'&&i>=0){e.preventDefault();all[i].click()}else if(e.key=='Escape'){e.preventDefault();closePeople()}});
document.addEventListener('focusout',e=>{if(e.target.dataset?.people!==undefined)setTimeout(closePeople,150)});
