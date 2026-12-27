// Draws emoji as line icons. Saved data keeps the emoji (hidden inside the icon), only the look changes.
(()=>{
const set={
 '⛺🏕':'M3 20 12 4l9 16zM9 20l3-6 3 6','💧🚰♨':'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z','🛒🏪':'M3 4h2l2 11h11l2-8H6M9 20h.01M17 20h.01',
 '🚉':'M6 4h12v12H6zM6 10h12M9 13h.01M15 13h.01M8 20l2-4M16 20l-2-4','🚌':'M4 5h16v12H4zM4 11h16M7 20v-3M17 20v-3','📍':'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0zM12 10h.01',
 '⛰🗺🌄':'M2 19 9 7l4 6 3-4 6 10z','🌳🌲':'M12 3 6 12h3l-4 5h14l-4-5h3zM12 17v4','🏠🛖':'M4 11l8-7 8 7v9H4zM10 20v-5h4v5','🏥':'M5 5h14v14H5zM12 8v8M8 12h8',
 '🥪🍽🍎':'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-4 3-4 10 0 11','⚠❗':'M12 4 2 20h20zM12 10v4M12 17h.01','🟤':'M3 15c3-3 5 3 9 0s6 3 9 0M7 9h.01M14 7h.01',
 '🐄':'M5 9h14l-2 8H7zM5 9 3 5M19 9l2-4M10 14h.01M14 14h.01','👏':'M7 11v9H4v-9zM7 11l4-7c3 0 2 4 2 5h6l-2 11H7','🥾':'M7 4h5v8l7 3v4H5zM5 16h14',
 '🛶':'M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0','📏':'M5 19 19 5M5 19h.01M19 5h.01','🏁🚩':'M6 21V4h12l-3 4 3 4H6','✏':'M4 20l1-4L16 5l3 3L8 19z',
 '🚻👥':'M9 8a3 3 0 1 0 0-.1M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 3 6','🛏':'M3 18V7M3 14h18v4M21 14a4 4 0 0 0-4-4h-6v4','🔥⛽':'M12 3c1 5 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 0 3 1 4 2 4 2-2 1-6 1-9z',
 '📷':'M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-.1','👕':'M8 4 3 8l3 3 1-1v10h10V10l1 1 3-3-5-4c-2 3-6 3-8 0z','♻':'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
 '✂':'M6 8a2 2 0 1 0 0-.1M6 18a2 2 0 1 0 0-.1M8 8l12 9M8 16 20 7','⛓':'M10 14l4-4M9 9 6 12a4 4 0 0 0 6 6l2-2M15 15l3-3a4 4 0 0 0-6-6l-2 2','🌧':'M7 14a4 4 0 0 1 0-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6zM8 18l-1 3M13 18l-1 3M18 18l-1 3',
 '💨':'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8','👁':'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 12h.01','☰':'M4 6h16M4 12h16M4 18h16','▦':'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'};
const paths=new Map();for(const[keys,d]of Object.entries(set))for(const c of keys)paths.set(c,d);
const find=new RegExp('('+[...paths.keys()].join('|')+')\\uFE0F?','gu');
function draw(node){const host=node.parentElement;if(!host||host.closest('.ico,script,style,textarea'))return;
 const parts=node.data.split(find);if(parts.length<2)return;
 if(host.tagName=='OPTION'){node.data=node.data.replace(find,'').trim();return}
 node.replaceWith(...parts.map((part,i)=>{if(!(i%2))return part;const el=document.createElement('i');el.className='ico';
  el.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths.get(part)}"/></svg><s hidden>${part}</s>`;return el}))}
function walk(root){if(root.nodeType==3)return draw(root);if(root.nodeType!=1)return;
 const w=document.createTreeWalker(root,4),all=[];while(w.nextNode())all.push(w.currentNode);all.forEach(draw)}
new MutationObserver(list=>list.forEach(m=>m.type=='characterData'?draw(m.target):m.addedNodes.forEach(walk))).observe(document.body,{childList:true,subtree:true,characterData:true});
walk(document.body);
})();
