// Online picture search, used for gear and trips (needs server.py)
function photoSearch(button,out,getQuery){
 let picked='';
 button.onclick=async()=>{const q=getQuery().trim();picked='';
  if(!q){out.textContent='Enter a name first.';return}
  out.textContent='Searching…';let urls;
  try{const r=await fetch('/api/images?q='+encodeURIComponent(q));
   if(r.status==404)throw 'This page comes from the old server. Stop every running server, then start “python3 server.py”.';
   if(!r.ok)throw 'The server could not reach the image search: '+r.statusText;
   urls=await r.json()}
  catch(e){out.textContent=typeof e=='string'?e:'No answer from the server. Is “python3 server.py” still running?';return}
  out.innerHTML=urls.map(u=>`<button type="button" class="thumb"><img src="${esc(u)}" alt="Picture option"></button>`).join('')||'Nothing found. Try another name.';
  const all=out.querySelectorAll('button');
  all.forEach((b,i)=>b.onclick=()=>{picked=urls[i];all.forEach(x=>x.classList.toggle('on',x==b))})};
 return{get:()=>picked,reset(){picked='';out.innerHTML=''}}}
