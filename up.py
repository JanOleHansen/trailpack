def sub(f,a,b):
    s=open(f).read(); assert a in s,(f,a); open(f,'w').write(s.replace(a,b,1))
f='js/route.js'
# Leaflet only accepts 2 or 3 values per point
sub(f,"const h=map.latLngToContainerPoint(latlng);let best={px:1e9};","const h=map.latLngToContainerPoint(latlng),at=p=>map.latLngToContainerPoint([p[0],p[1]]);let best={px:1e9};")
sub(f,"const a=map.latLngToContainerPoint(pts[i]),b=map.latLngToContainerPoint(pts[i+1]),","const a=at(pts[i]),b=at(pts[i+1]),")
sub(f,"let branch=null,joinFrom=null,menu=null;","let branch=null,joinFrom=null,menu=null,pick=null; // pick: waiting for a click on a track ({type,leg})")
# the two buttons arm a single click on the track
sub(f,'<button data-t="branch" data-leg="${l.id}">⑂ Alternative</button>','''<button data-t="branch" data-leg="${l.id}" class="${pick?.leg==l.id&&pick.type=='branch'?'on':''}">⑂ Alternative</button><button data-t="split" data-leg="${l.id}" class="${pick?.leg==l.id&&pick.type=='split'?'on':''}">✂ Split</button>''')
s=open(f).read(); i=s.index(" else if(t=='branch'){"); j=s.index(" else if(t=='join')",i)
s=s[:i]+''' else if(t=='branch'||t=='split'){pick={type:t,leg:l.id};branch=null;drawing=false;activeId=chosen(l).id;$('mode').querySelector('[data-mode=route]').click();map?.closePopup();plan();
  $('msg').textContent=t=='split'?'Click the track where you want to split it. Esc cancels.':'Click the track where the alternative should start. Esc cancels.'}
'''+s[j:]; open(f,'w').write(s)
sub(f,"if(branch)return addBranchPoint(e.latlng,mode);","""if(branch)return addBranchPoint(e.latlng,mode);
 if(pick)return pickPoint(e.latlng);""")
sub(f,"// ---------- positions on a track","""function pickPoint(latlng){const leg=legsOf(current()).find(l=>l.id==pick.leg),type=pick.type;if(!leg){pick=null;return}
 const at=onLine(chosen(leg).segs.flat(),latlng);if(at.px>20){$('msg').textContent='Click directly on the highlighted track.';return}
 pick=null;stopPreview();if(type=='split'){splitLeg(leg,at.point);plan()}else startBranch(leg,at)}

// ---------- positions on a track""")
sub(f,"if($('mode').dataset.value!='route'||branch)return;","if($('mode').dataset.value!='route'||branch||pick)return;")
# hover: show where a click would cut, or rejoin
sub(f,"function onHover(e){stopPreview();if(!isDrawing()||menu)return;","""const dot=(p,text)=>{L.circleMarker([p[0],p[1]],{radius:6,color:'#17181a',fillColor:'#fff',fillOpacity:1,interactive:false}).addTo(preview);L.tooltip({direction:'right',offset:[10,0]}).setLatLng([p[0],p[1]]).setContent(text).addTo(preview)};
function onHover(e){stopPreview();if(menu)return;
 if(pick){const leg=legsOf(current()).find(l=>l.id==pick.leg),at=leg&&onLine(chosen(leg).segs.flat(),e.latlng);if(at?.px<=20)dot(at.point,pick.type=='split'?'Split here':'Start here');return}
 if(branch){const at=onLine(branch.source.segs.flat(),e.latlng);if(at.px<14&&map.latLngToContainerPoint(e.latlng).distanceTo(map.latLngToContainerPoint(branch.draft.anchors[0]))>20)return dot(at.point,'Click to rejoin')}
 if(!isDrawing())return;""")
sub(f,"{drawing=false;branch=null;joinFrom=null;","{drawing=false;branch=null;joinFrom=null;pick=null;")
sub('js/trips.js','branch=null;joinFrom=null;','branch=null;joinFrom=null;pick=null;')

# ---------- food: separate Ingredients and Meals pages ----------
f='index.html'
s=open(f).read(); i=s.index('<button id="foodPantryTab"'); j=s.index('</div>',i)
s=s[:i]+'''<button type="button" role="tab" data-food-view="product" aria-selected="true" class="on">Ingredients</button><button type="button" role="tab" data-food-view="meal" aria-selected="false">Meals</button><button type="button" role="tab" data-food-view="plan" aria-selected="false">Meal plan</button>'''+s[j:]
open(f,'w').write(s)
sub(f,'>+ Product</button>','>+ Ingredient</button>')
f='js/food.js'
sub(f,"foodView='pantry'","foodView='product'")
sub(f,"const categories=[...new Set(S.recipes.map(foodItemCategory))]","const type=foodView==='meal'?'meal':'product',own=S.recipes.filter(item=>foodItemType(item)===type);\n const categories=[...new Set(own.map(foodItemCategory))]")
sub(f,"const entries=S.recipes.filter(","const entries=own.filter(")
sub(f,"'<p class=\"mute\">No Pantry items match this search.</p>'","`<p class=\"mute\">${own.length?'Nothing matches this search.':type==='meal'?'No meals yet. Combine ingredients with “+ Meal”.':'No ingredients yet. Start with “+ Ingredient”.'}</p>`")
sub(f,"$('foodCategories').innerHTML=categories","$('foodCategories').innerHTML=[...new Set(S.recipes.map(foodItemCategory))]")
sub(f,"return foodItemType(item)==='meal'?'Meal':'Product'","return foodItemType(item)==='meal'?'Meal':'Ingredient'")
sub(f,"const pantry=foodView==='pantry';","const pantry=foodView!=='plan';\n $('foodNewProduct').hidden=foodView!=='product';$('foodNewMeal').hidden=foodView!=='meal';\n $('foodSearch').placeholder=foodView==='meal'?'Search meals':'Search ingredients';")
s=open(f).read(); i=s.index(" $('foodPantryTab').classList"); j=s.index("\n}\nfunction renderFoodDays",i)
s=s[:i]+""" $('foodViewTabs').querySelectorAll('[data-food-view]').forEach(tab=>{const on=tab.dataset.foodView===foodView;tab.classList.toggle('on',on);tab.setAttribute('aria-selected',String(on))})"""+s[j:]; open(f,'w').write(s)
sub(f,"foodView=tab.dataset.foodView;renderFoodView()","foodView=tab.dataset.foodView;$('foodCategoryFilter').value='';renderFoodPantry();renderFoodView()")
sub(f,"selectedFoodRecipe=id;$('foodRecipeDlg').close();","selectedFoodRecipe=id;if(foodView!=='plan')foodView=type;$('foodRecipeDlg').close();")
