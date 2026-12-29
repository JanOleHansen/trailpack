// Gear closet and trip pack
let view='pack',baseOnly=false,editing=null;
const COL=['#c8342b','#2f7d5b','#2b6ca8','#d99a1e','#7a4fa3','#3a9ca0','#8a6a45'];
const FOOD_FOLDER='__trailpack_food__';
const fmt=g=>g>=1000?(g/1000).toFixed(2)+' kg':Math.round(g)+' g';
const find=id=>S.closet.find(x=>x.id==id);
const partCount=(t,p)=>t.parts[p.id]??p.count;
const partsCollapsed=x=>x.partsCollapsed!==false;
const warmthLabel=x=>x.warmthType==='pad'&&x.warmth!=null?`Pad R ${x.warmth}`:x.warmthType==='bag'&&x.warmth!=null?`Bag comfort ${x.warmth}°C`:'';
const packedWeight=x=>{const t=S.trip[x.id];return t?x.g*t.n+x.parts.reduce((a,p)=>a+p.g*partCount(t,p),0):0};
const ownedWeight=x=>x.g+x.parts.reduce((a,p)=>a+p.g*p.count,0);
const qty=(value,id,part,label)=>`<input type="number" min="0" value="${value}" data-qty="${id}" data-part="${part}" aria-label="${esc(label)} count" style="width:64px">`;

const img=x=>x.photo?`<img src="${esc(x.photo)}" alt="" loading="lazy">`:'<div class="noimg">No photo</div>';
const priceOf=x=>+(x.price+x.parts.reduce((a,p)=>a+p.price*p.count,0)).toFixed(2);
const KINDS={base:'Base weight',worn:'Worn',consumable:'Consumable',food:'Food',fuel:'Fuel',water:'Water'};
const KIND_ICONS={worn:'👕',consumable:'♻️',food:'🍎',fuel:'⛽',water:'💧'};
const kindSelect=x=>`<span class="kinds" role="group" aria-label="Label for ${esc(x.name)}">${Object.entries(KIND_ICONS).map(([k,icon])=>`<button type="button" class="${x.kind==k?'on':''}" data-setkind="${esc(x.id)}" data-k="${k}" title="${KINDS[k]}" aria-label="${KINDS[k]}" aria-pressed="${x.kind==k}">${icon}</button>`).join('')}</span>`;
function itemHtml(x){const t=S.trip[x.id];
 return`<div class="item"><span class="grip" title="Drag to move" aria-label="Drag to move">⋮⋮</span>${img(x)}<span class="gear-name"><span>${esc(x.name)}</span>${warmthLabel(x)?`<small>${esc(warmthLabel(x))}</small>`:''}${x.parts.length?`<button class="subtoggle" data-act="toggle-parts" data-id="${esc(x.id)}" aria-label="${partsCollapsed(x)?'Show':'Hide'} sub-items for ${esc(x.name)}" aria-expanded="${!partsCollapsed(x)}">${partsCollapsed(x)?'Show':'Hide'} sub-items (${x.parts.length})</button>`:''}</span>${kindSelect(x)}<b>${fmt(packedWeight(x))}</b>${x.g?qty(t.n,x.id,'',x.name):''}<button data-act="unpack" data-id="${esc(x.id)}" aria-label="Remove from trip">×</button></div>`+
  `<div class="gear-parts"${partsCollapsed(x)?' hidden':''}>${x.parts.map(p=>`<div class="item sub"><span>${esc(p.name)} <small>${fmt(p.g)} each</small></span>${qty(partCount(t,p),x.id,p.id,p.name)}</div>`).join('')}</div>`}
function cardHtml(x){return`<article class="card gearcard">${img(x)}<h3>${esc(x.name)}<span>${fmt(ownedWeight(x))}</span></h3>
 ${x.parts.length?`<div class="gear-name"><button class="subtoggle" data-act="toggle-parts" data-id="${esc(x.id)}" aria-label="${partsCollapsed(x)?'Show':'Hide'} sub-items for ${esc(x.name)}" aria-expanded="${!partsCollapsed(x)}">Sub-items (${x.parts.length}) · ${partsCollapsed(x)?'Show':'Hide'}</button></div><div class="gear-parts"${partsCollapsed(x)?' hidden':''}>${x.parts.map(p=>`<div class="item"><span>${esc(p.name)}</span><small>${p.count} × ${fmt(p.g)}</small></div>`).join('')}</div>`:''}
 <small>${esc(x.cat)}, ${KINDS[x.kind]}${warmthLabel(x)?` · ${esc(warmthLabel(x))}`:''}${priceOf(x)?`, €${priceOf(x)}`:''}</small>
 <div class="row"><button data-act="${S.trip[x.id]?'unpack':'pack'}" data-id="${x.id}">${S.trip[x.id]?'In trip ✓':'Add to trip'}</button><button data-act="edit" data-id="${x.id}">Edit</button><button data-act="del" data-id="${x.id}" aria-label="Delete">×</button></div></article>`}
function renderChoices(){const q=$('q').value.toLowerCase(),rest=S.closet.filter(x=>!S.trip[x.id]&&(x.name+' '+x.cat).toLowerCase().includes(q));
 $('choices').innerHTML=rest.map(x=>`<div class="item">${img(x)}<span>${esc(x.name)} <small>${esc(x.cat)}</small></span>${fmt(ownedWeight(x))}<button data-pick="${x.id}">Add</button></div>`).join('')||'<p class="mute">Nothing left to add here.</p>'}

function renderGear(animateChart=false){
 if(view=='closet'){const categories=closetCategories();
  $('list').innerHTML=categories.map((c,i)=>`<section class="gear-group card"><div class="group-heading"><button class="group-toggle" data-group-action="collapse-closet" data-group="${esc(c)}" aria-expanded="${!S.closetCollapsed?.[c]}">${S.closetCollapsed?.[c]?'▸':'▾'} ${esc(c)} <small>(${S.closet.filter(x=>x.cat==c).length})</small></button><div class="group-order"><button data-group-action="up-closet" data-group="${esc(c)}" aria-label="Move ${esc(c)} up"${i==0?' disabled':''}>↑</button><button data-group-action="down-closet" data-group="${esc(c)}" aria-label="Move ${esc(c)} down"${i==categories.length-1?' disabled':''}>↓</button></div></div>
  ${S.closetCollapsed?.[c]?'':`<div class="grid">${S.closet.filter(x=>x.cat==c).map(cardHtml).join('')}</div>`}</section>`).join('')||'<p class="mute">Your closet is empty.</p>'}
 else{const folders=sortIntoFolders();
  const foodGrams=foodFirstLegTotals(current()).grams;
  const packedFoodItems=S.closet.filter(item=>item.kind==='food'&&S.trip[item.id]&&packedWeight(item)>0);
  $('list').innerHTML=folders.map((f,i)=>{const it=folderItems(f.id);return`<div class="card folder" data-folder="${esc(f.id)}"><div class="folder-heading"><button class="group-toggle" data-group-action="collapse-folder" data-group="${esc(f.id)}" aria-expanded="${!f.collapsed}">${f.collapsed?'▸':'▾'} ${esc(f.name)}</button><b>${fmt(it.reduce((a,x)=>a+packedWeight(x),0))}</b><div class="group-order"><button data-act="rename" data-id="${esc(f.id)}" aria-label="Rename" title="Rename">✏️</button>${it.length?'':`<button data-act="rmfolder" data-id="${esc(f.id)}" aria-label="Delete folder" title="Delete folder">×</button>`}<button data-group-action="up-folder" data-group="${esc(f.id)}" aria-label="Move ${esc(f.name)} up"${i==0?' disabled':''}>↑</button><button data-group-action="down-folder" data-group="${esc(f.id)}" aria-label="Move ${esc(f.name)} down"${i==folders.length-1?' disabled':''}>↓</button></div></div>
   ${f.collapsed?'':`<div class="folder-body">${it.map(x=>`<div class="packitem" data-item="${esc(x.id)}">${itemHtml(x)}</div>`).join('')||'<p class="mute">Drag items here.</p>'}</div>`}</div>`}).join('')+
   (foodGrams?`<div class="card food-pack-summary"><span>Planned food · first leg</span><b>${fmt(foodGrams)}</b><small>From meals before the first resupply</small>${packedFoodItems.length?'<small class="food-double-count-warning">Packed gear tagged as food may be counted twice with this plan.</small>':''}<button type="button" data-open-food>Plan food</button></div>`:'')+
   '<button data-act="folder">+ New folder</button>'}

 const folders=sortIntoFolders();
 const by={},kinds={base:0,worn:0,consumable:0,food:0,fuel:0,water:0};
 S.closet.forEach(x=>{const w=packedWeight(x);if(!w)return;kinds[x.kind]+=w;if(!baseOnly||x.kind=='base'){const id=S.trip[x.id].folder;by[id]=(by[id]||0)+w}});
 const foodGrams=foodFirstLegTotals(current()).grams;kinds.food+=foodGrams;
 if(!baseOnly)by[FOOD_FOLDER]=foodGrams;
 const visible=[...folders,{id:FOOD_FOLDER,name:'Planned food'}].map((f,i)=>({name:f.name,weight:by[f.id]||0,color:COL[i%7]})).filter(f=>f.weight>0);
 const total=visible.reduce((sum,f)=>sum+f.weight,0);let at=0;
 const pie=$('pie');
 pie.style.background=total?`conic-gradient(${visible.map(f=>{const from=at;at+=f.weight/total*100;return`${f.color} ${from}% ${at}%`}).join(',')})`:'';
 if(animateChart){pie.classList.remove('chart-animate');void pie.offsetWidth;pie.classList.add('chart-animate')}
 $('sum').innerHTML=visible.map(f=>`<div class="item"><i style="width:12px;height:12px;background:${f.color}"></i><span>${esc(f.name)}</span>${fmt(f.weight)}</div>`).join('')+
  [['Base weight',kinds.base],['Food',kinds.food],['Consumables, fuel & water',kinds.consumable+kinds.fuel+kinds.water],['Carried in pack',Object.values(kinds).reduce((a,b)=>a+b)-kinds.worn],['Worn',kinds.worn]].map(([l,w])=>`<h3 style="margin-top:10px">${l}<span>${fmt(w)}</span></h3>`).join('')+
  `<h3 class="total">Total<span>${fmt(Object.values(kinds).reduce((a,b)=>a+b))}</span></h3>`}

function partRow(p={id:uid(),name:'',g:0,price:0,count:1}){const d=document.createElement('div');d.className='row part';d.dataset.id=p.id;
 d.innerHTML=`<input placeholder="Sub-item, e.g. Stake" value="${esc(p.name)}" required><label>g <input type="number" min="0" step="any" value="${p.g}"></label><label>€ <input type="number" min="0" step="0.01" value="${p.price}"></label><label>count <input type="number" min="0" value="${p.count}"></label><button type="button" aria-label="Remove sub-item">×</button>`;
 d.querySelector('button').onclick=()=>d.remove();$('parts').append(d)}

function updateWarmthField(clearValue=false){
 const form=$('form'),kind=form.elements.namedItem('warmthType').value,input=form.elements.namedItem('warmth');
 $('warmthValueWrap').hidden=!kind;
 $('warmthValueTitle').textContent=kind==='pad'?'Pad R-value':'Bag comfort temperature (°C)';
 input.required=!!kind;
 input.min=kind==='pad'?'0':kind==='bag'?'-100':'';
 input.max=kind==='bag'?'50':'';
 input.placeholder=kind==='pad'?'e.g. 4.8':kind==='bag'?'e.g. -5':'';
 if(clearValue)input.value='';
}
$('form').elements.namedItem('warmthType').addEventListener('change',()=>updateWarmthField(true));
function packedSleepSystem(){
 const system={padR:0,padCount:0,bagLimit:null,bagCount:0};
 S.closet.forEach(item=>{
  const packed=S.trip[item.id],rating=Number(item.warmth);
  if(!packed||!item.warmthType||item.warmth==null||item.warmth===''||!Number.isFinite(rating))return;
  const count=Math.max(0,Number(packed.n)||0);if(!count)return;
  if(item.warmthType==='pad'){system.padR+=rating*count;system.padCount+=count}
  else if(item.warmthType==='bag'){system.bagLimit=system.bagLimit==null?rating:Math.min(system.bagLimit,rating);system.bagCount+=count}
 });
 return system
}
function openEditor(x){editing=x||null;const f=$('form');f.reset();$('parts').innerHTML='';gearPhoto.reset();
 $('cats').innerHTML=[...new Set(S.closet.map(i=>i.cat))].map(c=>`<option value="${esc(c)}">`).join('');
 if(x){for(const k of['name','cat','kind','g','price','warmthType'])f.elements.namedItem(k).value=x[k]??'';f.elements.namedItem('warmth').value=x.warmth??'';x.parts.forEach(partRow)}
 updateWarmthField();
 $('edit').showModal()}

function openPicker(){$('q').value='';renderChoices();$('picker').showModal();$('q').focus()}
$('plus').onclick=()=>view=='closet'?openEditor():openPicker();
$('q').oninput=renderChoices;
$('done').onclick=()=>$('picker').close();
$('new').onclick=()=>{$('picker').close();openEditor()};
$('choices').onclick=e=>{const id=e.target.dataset.pick;if(!id)return;S.trip[id]={n:1,parts:{}};save();renderChoices();renderGear()};
const gearPhoto=photoSearch($('findPhoto'),$('results'),()=>$('form').elements.namedItem('name').value);
$('google').onclick=()=>$('google').href='https://www.google.com/search?tbm=isch&q='+encodeURIComponent($('form').elements.namedItem('name').value);
$('addPart').onclick=()=>partRow();
$('cancel').onclick=()=>$('edit').close();
$('form').onsubmit=async e=>{e.preventDefault();const d=new FormData(e.target),file=d.get('photo');let photo=d.get('url')||gearPhoto.get()||editing?.photo||'';
 if(file.size){try{const b=await createImageBitmap(file),c=document.createElement('canvas'),k=Math.min(1,600/Math.max(b.width,b.height));c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);photo=c.toDataURL('image/jpeg',.7)}catch(err){alert('That photo could not be read.')}}
 const parts=[...$('parts').children].map(r=>{const[name,g,price,count]=[...r.querySelectorAll('input')].map(i=>i.value);return{id:r.dataset.id,name,g:+g,price:+price,count:+count}});
 const warmthType=d.get('warmthType'),warmthValue=d.get('warmth'),warmth=warmthType?Number(warmthValue):null;
 if(warmthType&&!['pad','bag'].includes(warmthType)){alert('Choose a valid sleep gear type.');return}
 if(warmthType&&(!Number.isFinite(warmth)||(warmthType==='pad'&&warmth<0)||(warmthType==='bag'&&(warmth< -100||warmth>50)))){alert('Enter a valid sleep warmth rating.');return}
 const item={id:editing?.id||uid(),name:d.get('name'),cat:d.get('cat').trim(),kind:d.get('kind'),g:+d.get('g'),price:+d.get('price'),warmthType,warmth,photo,parts,partsCollapsed:editing?.partsCollapsed};
 if(editing)Object.assign(editing,item);else{S.closet.push(item);if(view=='pack'&&!$('gear').hidden)S.trip[item.id]={n:1,parts:{}}}
 $('edit').close();save();renderGear();if(!$('profilePage').hidden)renderLocker()};

$('gear').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const{act,id}=b.dataset;
 if(b.dataset.groupAction){groupAction(b.dataset.groupAction,b.dataset.group);return}
 if(b.id=='tPack'||b.id=='tCloset'){view=b.id=='tPack'?'pack':'closet';$('plus').textContent=view=='pack'?'+ Add gear':'+ New item';$('tPack').className=view=='pack'?'on':'';$('tCloset').className=view=='closet'?'on':''}
 else if(b.id=='all'||b.id=='base'){baseOnly=b.id=='base';$('all').className=baseOnly?'':'on';$('base').className=baseOnly?'on':'';renderGear(true);return}
 else if(act=='folder'){const name=(await uiPrompt('Folder name'))?.trim();if(!name)return;current().folders.push({id:uid(),name})}
 else if(act=='toggle-parts'){const item=find(id);item.partsCollapsed=!partsCollapsed(item);save();renderGear();return}
 else if(act=='rename'){const f=current().folders.find(f=>f.id==id),name=(await uiPrompt('Folder name',f.name))?.trim();if(!name)return;f.name=name}
 else if(act=='rmfolder')current().folders=current().folders.filter(f=>f.id!=id);
 else if(act=='pack')S.trip[id]={n:1,parts:{}};
 else if(act=='unpack')delete S.trip[id];
 else if(act=='edit')return openEditor(find(id));
 else if(act=='del'&&(await uiConfirm('Delete this item from your closet?'))){S.closet=S.closet.filter(x=>x.id!=id);delete S.trip[id]}
 else return;
 save();renderGear()});
$('gear').addEventListener('change',e=>{const{qty:id,part,kind}=e.target.dataset;if(kind){find(kind).kind=e.target.value;save();renderGear();return}if(!id)return;const v=Math.max(0,+e.target.value||0),t=S.trip[id];
 if(part)t.parts[part]=v;else t.n=v;save();renderGear()});

// Folders belong to a trip. Items without one go into a folder named after their category.
function sortIntoFolders(){const folders=current().folders??=[];let changed=false;
 for(const x of S.closet){const t=S.trip[x.id];if(!t||folders.some(f=>f.id==t.folder))continue;
  let f=folders.find(f=>f.name==x.cat);if(!f){f={id:uid(),name:x.cat};folders.push(f)}t.folder=f.id;changed=true}
 if(changed)save();return folders}
function closetCategories(){const available=[...new Set(S.closet.map(x=>x.cat))],order=S.closetOrder??=[];let changed=false;
 available.forEach(c=>{if(!order.includes(c)){order.push(c);changed=true}});
 for(let i=order.length-1;i>=0;i--)if(!available.includes(order[i])){order.splice(i,1);changed=true}
 if(changed)save();return order}
function groupAction(action,id){
 if(action=='collapse-closet'){S.closetCollapsed??={};S.closetCollapsed[id]=!S.closetCollapsed[id]}
 else if(action.endsWith('-closet')){const order=closetCategories(),i=order.indexOf(id),to=action.startsWith('up-')?i-1:i+1;if(i<0||to<0||to>=order.length)return;[order[i],order[to]]=[order[to],order[i]]}
 else{const folders=current().folders??=[],i=folders.findIndex(f=>f.id==id),folder=folders[i];if(!folder)return;
  if(action=='collapse-folder')folder.collapsed=!folder.collapsed;
  else{const to=action.startsWith('up-')?i-1:i+1;if(to<0||to>=folders.length)return;[folders[i],folders[to]]=[folders[to],folders[i]]}}
 save();renderGear()
}
const folderItems=id=>S.closet.filter(x=>S.trip[x.id]?.folder==id).sort((a,b)=>(S.trip[a.id].order??1e9)-(S.trip[b.id].order??1e9));

// Drag by the dots (pointer events, so it also works on touch screens)
let drag=null;
const clearMarks=()=>document.querySelectorAll('.over,.before').forEach(n=>n.classList.remove('over','before'));
$('list').addEventListener('pointerdown',e=>{const grip=e.target.closest('.grip');if(!grip)return;e.preventDefault();
 drag={row:grip.closest('.packitem'),folder:null,before:null};drag.row.classList.add('dragging');$('list').setPointerCapture(e.pointerId)});
$('list').addEventListener('pointermove',e=>{if(!drag)return;clearMarks();
 const under=document.elementFromPoint(e.clientX,e.clientY),folder=under?.closest('.folder'),row=under?.closest('.packitem');
 drag.folder=folder?.dataset.folder;drag.before=row&&row!=drag.row?row.dataset.item:null;
 folder?.classList.add('over');if(drag.before)row.classList.add('before');
 const box=$('list').parentElement,r=box.getBoundingClientRect();if(e.clientY<r.top+50)box.scrollTop-=15;if(e.clientY>r.bottom-50)box.scrollTop+=15});
function endDrag(drop){if(!drag)return;const{row,folder,before}=drag,id=row.dataset.item;drag=null;clearMarks();row.classList.remove('dragging');
 if(!drop||!folder)return;
 const ids=folderItems(folder).map(x=>x.id).filter(i=>i!=id),at=before?ids.indexOf(before):-1;
 ids.splice(at<0?ids.length:at,0,id);S.trip[id].folder=folder;ids.forEach((i,n)=>S.trip[i].order=n);save();renderGear()}
$('list').addEventListener('pointerup',()=>endDrag(true));
$('list').addEventListener('pointercancel',()=>endDrag(false));

$('gear').addEventListener('click',e=>{const b=e.target.closest('[data-setkind]');if(!b)return;const x=find(b.dataset.setkind);x.kind=x.kind==b.dataset.k?'base':b.dataset.k;save();renderGear()});
