// Screen switching, planner buttons and start-up
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 const screen={nPlan:'plan',nGear:'gear',nFood:'food',nGroup:'group',nFriends:'friends',homeFriends:'friends',nCommunity:'community',accountBtn:'profilePage'}[b.id];if(screen)showScreen(screen);
 if(d.openFood!==undefined)showScreen('food');
 if(d.editway)openWay(S.ways[d.editway]);
 if(d.end)toggleEnd(+d.end);
 if(d.unend){S.ends.splice(+d.unend,1);save();plan()}
 if(d.day){day=+d.day;plan()}
 if(d.type){type=d.type;plan()}
 if(d.delway){S.ways.splice(d.delway,1);save();plan()}});
if(!map)$('msg').textContent='The map could not load. Check your internet connection.';
if(map)new ResizeObserver(()=>map.invalidateSize()).observe($('map'));
