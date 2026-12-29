const FOOD_SLOTS=['Breakfast','Lunch','Dinner','Snack','Drink'];
const FOOD_NUTRIENTS=['kcal','protein','carbs','fat','sugars'];
const FOOD_SCHEMA_VERSION=2;
let selectedFoodRecipe=null,editingFoodRecipe=null,foodView='product',foodPickerTarget=null,openFoodTile=null;
const foodPhone=matchMedia('(max-width:760px)');
foodPhone.addEventListener('change',()=>renderFoodPantry());
const foodNumber=(value)=>Number.isFinite(+value)?Math.max(0,+value):0;
const foodNutrientLabel=(value,key)=>value==null?'—':`${Math.round(value)}${key==='kcal'?' kcal':' g'}`;

function migrateFoodData(){
 if((+S.foodSchemaVersion||0)>=FOOD_SCHEMA_VERSION)return;
 if(!Array.isArray(S.recipes))S.recipes=[];
 const existing=[...S.recipes],products=new Map();
 existing.filter(entry=>entry.type==='product').forEach(product=>products.set(product.name.trim().toLocaleLowerCase(),product));
 existing.forEach(entry=>{
  if(entry.type)return;
  const grams=foodNumber(entry.grams);
  entry.category??=entry.kind||'Other';
  entry.photo??='';
  entry.legacyNutrition={grams,kcal:foodNumber(entry.kcal),protein:foodNumber(entry.protein),carbs:foodNumber(entry.carbs),fat:foodNumber(entry.fat),sugars:foodNumber(entry.sugars),waterMl:foodNumber(entry.waterMl)};
  entry.nutritionMode='legacy-manual';
  if(Array.isArray(entry.ingredients)&&entry.ingredients.length){
   entry.type='meal';
   entry.components=entry.ingredients.map(ingredient=>{
    const name=ingredient.name.trim(),key=name.toLocaleLowerCase();
    let product=products.get(key);
    if(!product){
     product={id:uid(),type:'product',name,kind:'Other',category:'Legacy ingredient',photo:'',packGrams:null,price:null,portionGrams:foodNumber(ingredient.grams),hotWaterMlPerPortion:0,nutritionPer100g:{kcal:null,protein:null,carbs:null,fat:null,sugars:null},nutritionMode:'calculated'};
     products.set(key,product);S.recipes.push(product)
    }
    return{id:uid(),productId:product.id,grams:foodNumber(ingredient.grams)}
   })
  }else{
   entry.type='product';
   entry.packGrams=null;
   entry.price=null;
   entry.portionGrams=grams;
   entry.hotWaterMlPerPortion=foodNumber(entry.waterMl);
   entry.nutritionPer100g=Object.fromEntries(FOOD_NUTRIENTS.map(key=>[key,grams?foodNumber(entry[key])*100/grams:null]))
  }
 });
 S.trips.forEach(trip=>trip.foodPlan?.resupplies?.forEach(stop=>{
  stop.afterDay??=Math.max(1,Math.floor(+stop.day)||1)
 }));
 S.foodSchemaVersion=FOOD_SCHEMA_VERSION;
 save()
}

function foodEntryPerServing(entry){
 if(entry.nutritionMode==='legacy-manual'&&entry.legacyNutrition)return{...entry.legacyNutrition};
 if(entry.type==='product'){
  const grams=foodNumber(entry.portionGrams);
  return{grams,...Object.fromEntries(FOOD_NUTRIENTS.map(key=>[key,entry.nutritionPer100g?.[key]==null?null:foodNumber(entry.nutritionPer100g[key])*grams/100])),waterMl:foodNumber(entry.hotWaterMlPerPortion)}
 }
 if(entry.type==='meal'){
  const totals={grams:0,kcal:0,protein:0,carbs:0,fat:0,sugars:0,waterMl:0},products=new Map(S.recipes.map(item=>[item.id,item]));
  (entry.components||[]).forEach(component=>{
   const product=products.get(component.productId);if(!product)return;
   const grams=foodNumber(component.grams),portion=foodNumber(product.portionGrams);
   totals.grams+=grams;
   FOOD_NUTRIENTS.forEach(key=>{if(product.nutritionPer100g?.[key]==null)totals[key]=null;else if(totals[key]!==null)totals[key]+=foodNumber(product.nutritionPer100g[key])*grams/100});
   if(portion)totals.waterMl+=foodNumber(product.hotWaterMlPerPortion)*grams/portion
  });
  return totals
 }
 return{grams:foodNumber(entry.grams),kcal:foodNumber(entry.kcal),protein:foodNumber(entry.protein),carbs:foodNumber(entry.carbs),fat:foodNumber(entry.fat),sugars:foodNumber(entry.sugars),waterMl:foodNumber(entry.waterMl)}
}

function foodPlan(trip=current()){
 migrateFoodData();
 trip.foodPlan??={days:Math.max(1,(trip.ends||[]).length+1),meals:[],resupplies:[],checked:{},kcalTargets:{},fuelRate:12,fuelReserve:25,canisterSize:110};
 const plan=trip.foodPlan;
 if(!Array.isArray(plan.meals))plan.meals=[];
 if(!Array.isArray(plan.resupplies))plan.resupplies=[];
 if(!plan.checked||typeof plan.checked!=='object')plan.checked={};
 if(!plan.kcalTargets||typeof plan.kcalTargets!=='object')plan.kcalTargets={};
 plan.days=Math.min(60,Math.max(1,Math.floor(+plan.days)||Math.max(1,(trip.ends||[]).length+1)));
 plan.fuelRate=Math.min(50,Math.max(.1,foodNumber(plan.fuelRate)||12));
 plan.fuelReserve=Math.min(100,Math.max(0,foodNumber(plan.fuelReserve)));
 plan.canisterSize=Math.min(1000,Math.max(1,foodNumber(plan.canisterSize)||110));
 return plan
}

function foodDayCount(trip=current()){
 const plan=foodPlan(trip),routeDays=Math.max(1,(trip.ends||[]).length+1);
 const mealDays=plan.meals.reduce((max,meal)=>Math.max(max,Math.floor(+meal.day)||1),1);
 const resupplyDays=plan.resupplies.reduce((max,stop)=>Math.max(max,Math.floor(+(stop.afterDay??stop.day))||1),1);
 return Math.min(60,Math.max(routeDays,mealDays,resupplyDays))
}

function foodPlanTotals(trip=current()){
 const totals={grams:0,kcal:0,protein:0,carbs:0,fat:0,sugars:0,waterMl:0};
 const plan=foodPlan(trip),recipes=new Map(S.recipes.map(recipe=>[recipe.id,recipe]));
 plan.meals.forEach(meal=>{
  const recipe=recipes.get(meal.foodId||meal.recipeId),servings=foodNumber(meal.servings);
  if(!recipe||!servings)return;
  const portion=foodEntryPerServing(recipe);
  totals.grams+=portion.grams*servings;
  FOOD_NUTRIENTS.forEach(key=>{if(portion[key]==null)totals[key]=null;else if(totals[key]!==null)totals[key]+=portion[key]*servings});
  totals.waterMl+=portion.waterMl*servings;
 });
 return totals
}

function foodTotalsForDays(startDay,endDay,trip=current()){
 const totals={grams:0,kcal:0,protein:0,carbs:0,fat:0,sugars:0,waterMl:0},plan=foodPlan(trip),recipes=new Map(S.recipes.map(recipe=>[recipe.id,recipe]));
 plan.meals.filter(meal=>(+meal.day||1)>=startDay&&(+meal.day||1)<=endDay).forEach(meal=>{
  const item=recipes.get(meal.foodId||meal.recipeId),servings=foodNumber(meal.servings);if(!item||!servings)return;
  const portion=foodEntryPerServing(item);
  totals.grams+=portion.grams*servings;FOOD_NUTRIENTS.forEach(key=>{if(portion[key]==null)totals[key]=null;else if(totals[key]!==null)totals[key]+=portion[key]*servings});totals.waterMl+=portion.waterMl*servings
 });
 return totals
}

function foodLegs(trip=current()){
 const days=foodDayCount(trip),cuts=[...new Set(foodPlan(trip).resupplies.map(stop=>Math.floor(+(stop.afterDay??stop.day))).filter(day=>day>=1&&day<days))].sort((a,b)=>a-b);
 let startDay=1;
 return[...cuts,days].map((endDay,index)=>{
  const leg={id:`leg-${index+1}`,number:index+1,startDay,endDay,afterDay:endDay<days?endDay:null};
  startDay=endDay+1;return leg
 })
}

function foodFirstLegTotals(trip=current()){
 const leg=foodLegs(trip)[0];return leg?foodTotalsForDays(leg.startDay,leg.endDay,trip):{grams:0,kcal:0,protein:0,carbs:0,fat:0,sugars:0,waterMl:0}
}

function foodHeaviestLeg(trip=current()){
 return foodLegs(trip).map(leg=>({...leg,...foodTotalsForDays(leg.startDay,leg.endDay,trip)})).sort((a,b)=>b.grams-a.grams)[0]
}

function foodShoppingItems(trip=current(),leg=null){
 const plan=foodPlan(trip),recipes=new Map(S.recipes.map(recipe=>[recipe.id,recipe])),items=new Map();
 const add=(name,grams,servings=1,productId='')=>{
  const label=name.trim(),key=productId||label.toLocaleLowerCase();if(!key)return;
  const item=items.get(key)||{key,name:label,grams:0};
  item.grams+=foodNumber(grams)*servings;items.set(key,item)
 };
 plan.meals.filter(meal=>!leg||((+meal.day||1)>=leg.startDay&&(+meal.day||1)<=leg.endDay)).forEach(meal=>{
  const recipe=recipes.get(meal.foodId||meal.recipeId),servings=foodNumber(meal.servings);
  if(!recipe||!servings)return;
  if(foodItemType(recipe)==='product')add(recipe.name,foodEntryPerServing(recipe).grams,servings,recipe.id);
  else if(recipe.components?.length)recipe.components.forEach(component=>{const product=recipes.get(component.productId);if(product)add(product.name,component.grams,servings,product.id)});
  else if(recipe.ingredients?.length)recipe.ingredients.forEach(ingredient=>add(ingredient.name,ingredient.grams,servings));
  else add(recipe.name,foodEntryPerServing(recipe).grams,servings)
 });
 return[...items.values()].sort((a,b)=>a.name.localeCompare(b.name))
}

function foodFuelEstimate(trip=current()){
 const plan=foodPlan(trip),totals=foodPlanTotals(trip),liters=totals.waterMl/1000;
 const grams=liters*plan.fuelRate*(1+plan.fuelReserve/100);
 return{liters,grams,canisters:grams?Math.ceil(grams/plan.canisterSize):0}
}

function foodShops(){
 return S.ways.map((way,index)=>({way,index,type:pointType(way.type)?.name||''}))
  .filter(shop=>shop.way.type==='shop'||/\b(shop|market|grocery|store|resupply|refuel)\b/i.test(shop.type))
}

function foodTripDayMeals(day){
 return foodPlan().meals.filter(meal=>(+meal.day||1)===day)
}

function foodItemType(item){return item.type==='meal'?'meal':'product'}
function foodItemKind(item){return foodItemType(item)==='meal'?'Meal':'Ingredient'}
function foodItemCategory(item){return item.category||item.kind||'Other'}
function renderFoodPantry(){
 const search=$('foodSearch').value.trim().toLocaleLowerCase(),category=$('foodCategoryFilter').value;
 const type=foodView==='meal'?'meal':'product',own=S.recipes.filter(item=>foodItemType(item)===type);
 const categories=[...new Set(own.map(foodItemCategory))].sort((a,b)=>a.localeCompare(b));
 $('foodCategoryFilter').innerHTML='<option value="">All categories</option>'+categories.map(value=>`<option value="${esc(value)}">${esc(value)}</option>`).join('');
 if(!categories.includes(category))$('foodCategoryFilter').value='';
 else $('foodCategoryFilter').value=category;
 $('foodCategories').innerHTML=[...new Set(S.recipes.map(foodItemCategory))].map(value=>`<option value="${esc(value)}">`).join('');
 const entries=own.filter(item=>(!category||foodItemCategory(item)===category)&&`${item.name} ${foodItemCategory(item)} ${foodItemKind(item)}`.toLocaleLowerCase().includes(search));
 if(!entries.some(item=>item.id===selectedFoodRecipe))selectedFoodRecipe=entries[0]?.id||null;
 $('foodPantryGrid').innerHTML=entries.map(item=>{
  const portion=foodEntryPerServing(item),photo=item.photo?`<img src="${esc(item.photo)}" alt="" loading="lazy">`:'<div class="food-no-photo">Food</div>';
  const size=foodItemType(item)==='product'?`Portion ${fmt(portion.grams)} · Pack ${item.packGrams==null?'—':fmt(foodNumber(item.packGrams))}`:`${fmt(portion.grams)} per serving`;
  return`<article class="food-pantry-card${item.id===selectedFoodRecipe?' selected':''}">${photo}<button type="button" class="food-pantry-select" data-food-select="${esc(item.id)}" aria-pressed="${item.id===selectedFoodRecipe}"><small>${foodItemKind(item)} · ${esc(foodItemCategory(item))}</small><b>${esc(item.name)}</b><span>${size}</span><span>${foodNutrientLabel(portion.kcal,'kcal')} per portion</span></button><div class="food-pantry-actions"><button type="button" data-food-edit="${esc(item.id)}">Edit</button><button type="button" data-food-delete="${esc(item.id)}" aria-label="Delete ${esc(item.name)}">×</button></div></article>`
 }).join('')||`<p class="mute">${own.length?'Nothing matches this search.':type==='meal'?'No meals yet. Combine ingredients with “+ Meal”.':'No ingredients yet. Start with “+ Ingredient”.'}</p>`;
 renderFoodRecipeDetail()
}

function renderFoodRecipeDetail(){
 const item=S.recipes.find(entry=>entry.id===selectedFoodRecipe),box=$('foodRecipeDetail');
 if(!item){box.innerHTML='<p class="mute">Select an item to see its details.</p>';return}
 const portion=foodEntryPerServing(item),macros=FOOD_NUTRIENTS.map(key=>`<span>${key==='kcal'?'Energy':key[0].toUpperCase()+key.slice(1)} <b>${foodNutrientLabel(portion[key],key)}</b></span>`).join('');
 const components=(item.components||[]).map(component=>{const product=S.recipes.find(entry=>entry.id===component.productId);return product?`<li>${esc(product.name)} <b>${fmt(foodNumber(component.grams))}</b></li>`:''}).join('');
 const productFacts=foodItemType(item)==='product'?`<div class="food-product-facts"><span>Pack ${item.packGrams==null?'—':fmt(foodNumber(item.packGrams))}</span><span>Price ${item.price==null?'—':`€${foodNumber(item.price).toFixed(2)}`}</span><span>Hot water ${foodNumber(item.hotWaterMlPerPortion)} ml / portion</span></div><small>Nutrition per 100 g</small><div class="food-macro-list">${FOOD_NUTRIENTS.map(key=>`<span>${key==='kcal'?'Energy':key[0].toUpperCase()+key.slice(1)} <b>${foodNutrientLabel(item.nutritionPer100g?.[key],key)}</b></span>`).join('')}</div>`:'';
 box.innerHTML=`<div class="food-detail-heading"><div><small>${foodItemKind(item)} · ${esc(foodItemCategory(item))}</small><h3>${esc(item.name)}</h3></div><div class="row"><button type="button" data-food-edit="${esc(item.id)}">Edit</button><button type="button" data-food-delete="${esc(item.id)}" aria-label="Delete ${esc(item.name)}">×</button></div></div>
  ${item.photo?`<img class="food-detail-photo" src="${esc(item.photo)}" alt="">`:''}
  ${productFacts}<h4>${foodItemType(item)==='product'?'Per portion':'Calculated per serving'}</h4><div class="food-nutrition-grid"><div><b>${fmt(portion.grams)}</b><small>weight</small></div><div><b>${Math.round(portion.kcal)} kcal</b><small>energy</small></div><div><b>${foodNumber(portion.waterMl)} ml</b><small>hot water</small></div></div><div class="food-macro-list">${macros}</div>
  ${foodItemType(item)==='meal'?`<h4>Products</h4>${components?`<ul>${components}</ul>`:'<small class="mute">No products in this meal.</small>'}`:''}
  ${item.nutritionMode==='legacy-manual'?'<small class="mute">Using saved manual nutrition from the previous food library.</small>':''}`;
 const tile=$('foodPantryGrid').querySelector('.food-pantry-card.selected');
 if(foodPhone.matches&&tile&&openFoodTile===item.id){tile.classList.add('open');tile.querySelector('[data-food-select]').setAttribute('aria-expanded','true');tile.insertAdjacentHTML('beforeend',`<div class="food-expand">${box.innerHTML}</div>`)}
}

function renderFoodView(){
 const pantry=foodView!=='plan';
 $('foodNewProduct').hidden=foodView!=='product';$('foodNewMeal').hidden=foodView!=='meal';
 $('foodSearch').placeholder=foodView==='meal'?'Search meals':'Search ingredients';
 $('foodPantryView').hidden=!pantry;$('foodMealPlanView').hidden=pantry;
 $('foodRecipeDetail').hidden=!pantry;$('foodPlanSidebar').hidden=pantry;
 $('foodViewTabs').querySelectorAll('[data-food-view]').forEach(tab=>{const on=tab.dataset.foodView===foodView;tab.classList.toggle('on',on);tab.setAttribute('aria-selected',String(on))})
}

function foodWalkingTime(day){
 if(typeof track!=='function'||typeof measure!=='function'||typeof walkHours!=='function'||typeof hm!=='function')return'—';
 const ends=current().ends||[];if(day>ends.length+1)return'—';
 const points=track();if(points.length<2)return'—';
 const route=measure(points),from=day===1?0:(ends[day-2]||0),to=ends[day-1]??route.km;
 const part=points.filter((_,index)=>route.cum[index]>=from&&route.cum[index]<=to);
 return part.length>1?hm(walkHours(measure(part))):'—'
}

function renderFoodDays(){
 const plan=foodPlan(),days=foodDayCount(),legs=foodLegs();
 $('foodDaysHelp').textContent=`${days} days · Drag meals to move them, or use Move on touch screens.`;
 $('foodDayColumns').innerHTML=Array.from({length:days},(_,index)=>{
  const day=index+1,totals=foodTotalsForDays(day,day),target=plan.kcalTargets[day],markers=plan.resupplies.filter(stop=>(+stop.afterDay||+stop.day)===day);
  const slots=FOOD_SLOTS.map(slot=>{
   const meals=foodTripDayMeals(day).filter(meal=>meal.slot===slot);
   return`<section class="food-slot" data-food-slot-target="${day}:${slot}"><div class="food-slot-heading"><h4>${slot}</h4><button type="button" data-food-picker="${day}" data-food-slot="${slot}" aria-label="Add ${slot} to day ${day}">+</button></div>${meals.map(meal=>{
    const item=S.recipes.find(entry=>entry.id===(meal.foodId||meal.recipeId));if(!item)return'';
    const portion=foodEntryPerServing(item);
    return`<article class="food-plan-row" draggable="true" data-food-meal="${esc(meal.id)}"><div><b>${esc(item.name)}</b><small>${fmt(portion.grams*foodNumber(meal.servings))} · ${foodNutrientLabel(portion.kcal==null?null:portion.kcal*foodNumber(meal.servings),'kcal')}</small></div><label>Servings<input type="number" min="0.1" max="99" step="0.1" value="${foodNumber(meal.servings)}" data-food-servings="${esc(meal.id)}" aria-label="${esc(item.name)} servings"></label><button type="button" data-food-move="${esc(meal.id)}" aria-expanded="false">Move</button><button type="button" data-food-remove="${esc(meal.id)}" aria-label="Remove ${esc(item.name)}">×</button><div class="food-move-controls" data-food-move-controls="${esc(meal.id)}" hidden><label>Day<select data-move-day>${Array.from({length:days},(_,i)=>`<option value="${i+1}"${i+1===day?' selected':''}>${i+1}</option>`).join('')}</select></label><label>Slot<select data-move-slot>${FOOD_SLOTS.map(name=>`<option${name===slot?' selected':''}>${name}</option>`).join('')}</select></label><button type="button" data-food-move-apply="${esc(meal.id)}">Move meal</button></div></article>`
   }).join('')||'<small class="mute">Empty</small>'}</section>`
  }).join('');
  const nextLeg=legs.find(leg=>leg.afterDay===day);
  const markersHtml=markers.map(stop=>`<span class="food-resupply-marker">Resupply: ${esc(stop.name)}</span>`).join('');
  return`<article class="food-day-card card" data-food-day-card="${day}"><header><div><h3>Day ${day}</h3><small>${foodWalkingTime(day)} walking</small></div><div class="food-day-stats"><b>${fmt(totals.grams)}</b><span>${foodNutrientLabel(totals.kcal,'kcal')} / ${target!=null?`${foodNumber(target)} target`:'target unset'}</span><label class="food-target-input"><span class="sr-only">Day ${day} kcal target</span><input type="number" min="0" step="50" placeholder="Set kcal target" value="${target??''}" data-food-kcal-target="${day}"></label></div><button type="button" data-copy-day="${day}"${day>=60?' disabled':''}>Copy to next day</button></header>${estimateHtml(day,days)}${slots}<div class="food-day-footer">${markersHtml}${nextLeg?`<span class="food-leg-marker">Leg ${nextLeg.number} ends · ${esc(foodLegResupplyNames(nextLeg))}</span>`:''}</div></article>`
 }).join('');
 renderFoodSummary();renderFoodShopping();renderFoodResupplies()
}

function foodLegResupplyNames(leg){
 return foodPlan().resupplies.filter(stop=>(+stop.afterDay||+stop.day)===leg.afterDay).map(stop=>stop.name).join(', ')||`after day ${leg.afterDay}`
}

function renderFoodSummary(){
 const plan=foodPlan(),total=foodPlanTotals(),first=foodFirstLegTotals(),heaviest=foodHeaviestLeg(),days=foodDayCount();
 $('foodSummary').innerHTML=`<h3>Food weight by resupply leg</h3><div class="food-stat-grid"><div><small>Trip total · ${days} days</small><b>${fmt(total.grams)}</b></div><div><small>First leg · Days 1–${foodLegs()[0]?.endDay||days}</small><b>${fmt(first.grams)}</b></div></div><p>Heaviest: Leg ${heaviest.number} · Days ${heaviest.startDay}–${heaviest.endDay} · ${fmt(heaviest.grams)} · ${foodNutrientLabel(heaviest.kcal,'kcal')}</p><small>Food is packed per leg; Gear uses the first leg.</small>`;
 $('foodFuelRate').value=plan.fuelRate;$('foodFuelReserve').value=plan.fuelReserve;$('foodCanisterSize').value=plan.canisterSize;
 const fuel=foodFuelEstimate();
 $('foodFuelResult').innerHTML=`<div class="food-fuel-total"><span>Hot water planned</span><b>${fuel.liters.toFixed(2)} L</b></div><div class="food-fuel-total"><span>Fuel incl. ${plan.fuelReserve}% reserve</span><b>${fuel.grams.toFixed(1)} g</b></div><div class="food-fuel-total"><span>Canisters to pack</span><b>${fuel.canisters} × ${plan.canisterSize} g</b></div>`
}

function renderFoodShopping(){
 const plan=foodPlan(),legs=foodLegs(),select=$('foodShoppingLeg'),previous=select.value;
 select.innerHTML=legs.map(leg=>`<option value="${leg.id}">Leg ${leg.number} · Days ${leg.startDay}–${leg.endDay}</option>`).join('');
 if(legs.some(leg=>leg.id===previous))select.value=previous;
 const leg=legs.find(item=>item.id===select.value)||legs[0],items=foodShoppingItems(current(),leg);
 $('foodShoppingList').innerHTML=items.map(item=>{const key=`${leg.id}:${item.key}`;return`<label class="food-shopping-row"><input type="checkbox" data-food-checked="${esc(key)}"${plan.checked[key]?' checked':''}><span>${esc(item.name)}</span><b>${fmt(item.grams)}</b></label>`}).join('')||'<p class="mute">No food planned for this resupply leg.</p>';
}

function renderFoodResupplies(){
 const plan=foodPlan(),shops=foodShops(),days=foodDayCount();
 $('foodShopSelect').innerHTML='<option value="">Choose a mapped shop</option>'+shops.map(({way,index,type})=>`<option value="${index}">${esc(way.name||type)}${type?` · ${esc(type)}`:''}</option>`).join('');
 $('foodAddShop').disabled=!shops.length;
 $('foodResupplyAfterDay').innerHTML=Array.from({length:days},(_,index)=>`<option value="${index+1}">${index+1}</option>`).join('');
 $('foodResupplyList').innerHTML=plan.resupplies.map(stop=>{const afterDay=+stop.afterDay||+stop.day||1;return`<div class="food-resupply-row"><span>${esc(stop.name)}</span><label>After day <select data-food-resupply-day="${esc(stop.id)}">${Array.from({length:days},(_,index)=>`<option value="${index+1}"${index+1===afterDay?' selected':''}>${index+1}</option>`).join('')}</select></label><button type="button" data-food-resupply-remove="${esc(stop.id)}" aria-label="Remove ${esc(stop.name)}">×</button></div>`}).join('')||'<small class="mute">No resupply stops planned.</small>'
}

function renderFood(){
 if(!Array.isArray(S.recipes))S.recipes=[];
 foodPlan();
 if(!S.recipes.some(recipe=>recipe.id===selectedFoodRecipe))selectedFoodRecipe=S.recipes[0]?.id||null;
 renderFoodPantry();
 renderFoodDays();
 renderFoodView()
}

function foodComponentRow(component={id:uid(),productId:'',grams:0}){
 const products=S.recipes.filter(item=>foodItemType(item)==='product').sort((a,b)=>a.name.localeCompare(b.name)),row=document.createElement('div');
 row.className='food-component-row';row.dataset.id=component.id||uid();
 row.innerHTML=`<select data-component-product aria-label="Meal product"><option value="">Choose a Pantry product</option>${products.map(product=>`<option value="${esc(product.id)}">${esc(product.name)}</option>`).join('')}</select><label>g <input data-component-grams type="number" min="0.1" step="0.1" value="${foodNumber(component.grams)||''}" required></label><button type="button" data-component-remove aria-label="Remove product">×</button>`;
 row.querySelector('[data-component-product]').value=component.productId||'';
 $('foodComponents').append(row)
}

function openFoodRecipe(type='product',item=null){
 editingFoodRecipe=item;
 const form=$('foodRecipeForm'),kind=item?foodItemType(item):type;
 form.reset();$('foodFormError').textContent='';$('foodComponents').innerHTML='';
 $('foodRecipeFormTitle').textContent=`${item?'Edit':'Add'} ${kind}`;
 form.elements.namedItem('type').value=kind;
 form.elements.namedItem('name').value=item?.name||'';
 form.elements.namedItem('category').value=item?foodItemCategory(item):kind==='product'?'Other':'Meals';
 $('foodProductFields').hidden=kind!=='product';$('foodMealFields').hidden=kind!=='meal';
 $('foodProductFields').querySelectorAll('input').forEach(input=>input.disabled=kind!=='product');
 $('foodNutritionModeLabel').hidden=!(item?.legacyNutrition);
 if(kind==='product'){
  const nutrition=item?.nutritionPer100g||{};
  for(const key of['packGrams','price','portionGrams','hotWaterMlPerPortion'])form.elements.namedItem(key).value=item?.[key]??'';
  FOOD_NUTRIENTS.forEach(key=>form.elements.namedItem(key).value=nutrition[key]??'');
 }else{
  form.elements.namedItem('nutritionMode').value=item?.nutritionMode||'calculated';
  (item?.components||[]).forEach(foodComponentRow)
 }
 $('foodRecipeDlg').showModal()
}

function addFoodToDay(recipeId,day=1,slot='Breakfast'){
 const item=S.recipes.find(entry=>entry.id===recipeId);if(!item)return;
 foodPlan().meals.push({id:uid(),recipeId:item.id,foodId:item.id,day,slot,servings:1});
 save();renderFood();renderGear()
}

function openFoodPicker(day,slot){
 foodPickerTarget={day,slot};$('foodPickerTitle').textContent=`Add ${slot} · Day ${day}`;$('foodPickerSearch').value='';
 renderFoodPicker();$('foodPickerDlg').showModal();$('foodPickerSearch').focus()
}

function renderFoodPicker(){
 const query=$('foodPickerSearch').value.trim().toLocaleLowerCase();
 const matches=S.recipes.filter(item=>`${item.name} ${foodItemCategory(item)} ${foodItemKind(item)}`.toLocaleLowerCase().includes(query));
 $('foodPickerResults').innerHTML=matches.map(item=>{const portion=foodEntryPerServing(item);return`<button type="button" class="food-picker-result" data-picker-food="${esc(item.id)}"><span><b>${esc(item.name)}</b><small>${foodItemKind(item)} · ${esc(foodItemCategory(item))}</small></span><span>${fmt(portion.grams)} · ${foodNutrientLabel(portion.kcal,'kcal')}</span></button>`}).join('')||'<p class="mute">No Pantry items match.</p>'
}

function moveFoodMeal(id,day,slot){
 const meal=foodPlan().meals.find(item=>item.id===id);if(!meal)return;
 meal.day=day;meal.slot=slot;save();renderFood();renderGear()
}

function copyFoodDay(day){
 const plan=foodPlan(),target=day+1;
 if(target>60)return;
 const source=foodTripDayMeals(day);
 if(!source.length){$('foodDaysHelp').textContent=`Day ${day} has no meals to copy.`;return}
 plan.days=Math.max(plan.days,target);
 source.forEach(meal=>plan.meals.push({...meal,id:uid(),day:target}));
 if(plan.kcalTargets[day]!=null)plan.kcalTargets[target]=plan.kcalTargets[day];
 save();renderFood();renderGear()
}

async function deleteFoodItem(id){
 const item=S.recipes.find(entry=>entry.id===id);if(!item)return;
 const inMeal=S.recipes.some(entry=>entry.type==='meal'&&entry.components?.some(component=>component.productId===id));
 if(inMeal){alert('This product is used in a meal. Remove it from those meals before deleting it.');return}
 if(!(await uiConfirm(`Delete “${item.name}” from the Pantry and all trip plans?`)))return;
 S.recipes=S.recipes.filter(entry=>entry.id!==id);
 S.trips.forEach(trip=>{if(trip.foodPlan)trip.foodPlan.meals=trip.foodPlan.meals.filter(meal=>(meal.foodId||meal.recipeId)!==id)});
 selectedFoodRecipe=null;save();renderFood();renderGear()
}

$('foodNewProduct').addEventListener('click',()=>openFoodRecipe('product'));
$('foodNewMeal').addEventListener('click',()=>openFoodRecipe('meal'));
$('foodViewTabs').addEventListener('click',e=>{
 const tab=e.target.closest('[data-food-view]');if(!tab)return;
 foodView=tab.dataset.foodView;$('foodCategoryFilter').value='';renderFoodPantry();renderFoodView()
});
$('foodSearch').addEventListener('input',renderFoodPantry);
$('foodCategoryFilter').addEventListener('change',renderFoodPantry);
$('foodPantryGrid').addEventListener('click',e=>{
 const select=e.target.closest('[data-food-select]'),edit=e.target.closest('[data-food-edit]'),remove=e.target.closest('[data-food-delete]');
 if(select){const id=select.dataset.foodSelect;openFoodTile=openFoodTile===id?null:id;selectedFoodRecipe=id;renderFoodPantry();return}
 if(edit){openFoodRecipe(undefined,S.recipes.find(item=>item.id===edit.dataset.foodEdit));return}
 if(remove)deleteFoodItem(remove.dataset.foodDelete)
});
$('foodRecipeDetail').addEventListener('click',e=>{
 const edit=e.target.closest('[data-food-edit]'),remove=e.target.closest('[data-food-delete]');
 if(edit)openFoodRecipe(undefined,S.recipes.find(item=>item.id===edit.dataset.foodEdit));
 else if(remove)deleteFoodItem(remove.dataset.foodDelete)
});
$('foodAddComponent').addEventListener('click',()=>{
 if(!S.recipes.some(item=>foodItemType(item)==='product')){$('foodFormError').textContent='Add a Pantry product before building a meal.';return}
 foodComponentRow()
});
$('foodComponents').addEventListener('click',e=>{if(e.target.closest('[data-component-remove]'))e.target.closest('.food-component-row').remove()});
$('foodRecipeForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const form=e.currentTarget,data=new FormData(form),type=data.get('type'),name=data.get('name').trim(),category=data.get('category').trim(),file=data.get('photo');
 let photo=editingFoodRecipe?.photo||'';
 if(type==='product'&&file.size){try{photo=await shrink(file)}catch(error){$('foodFormError').textContent='The selected photo could not be read.';return}}
 const base=editingFoodRecipe||{},id=base.id||uid();
 let item;
 if(type==='product'){
  const nutritionPer100g=Object.fromEntries(FOOD_NUTRIENTS.map(key=>[key,data.get(key)===''?null:foodNumber(data.get(key))]));
  item={...base,id,type,name,category,photo,packGrams:data.get('packGrams')===''?null:foodNumber(data.get('packGrams')),price:data.get('price')===''?null:foodNumber(data.get('price')),nutritionPer100g,portionGrams:foodNumber(data.get('portionGrams')),hotWaterMlPerPortion:foodNumber(data.get('hotWaterMlPerPortion')),nutritionMode:'calculated'}
 }else{
  const components=[...$('foodComponents').children].map(row=>({id:row.dataset.id,productId:row.querySelector('[data-component-product]').value,grams:foodNumber(row.querySelector('[data-component-grams]').value)})).filter(component=>component.productId&&component.grams>0);
  if(!components.length){$('foodFormError').textContent='Add at least one Pantry product and its grams.';return}
  item={...base,id,type,name,category,components,nutritionMode:base.legacyNutrition?data.get('nutritionMode'):'calculated'}
 }
 if(editingFoodRecipe)Object.assign(editingFoodRecipe,item);else S.recipes.push(item);
 selectedFoodRecipe=id;if(foodView!=='plan')foodView=type;$('foodRecipeDlg').close();save();renderFood();renderGear()
});
$('foodPickerSearch').addEventListener('input',renderFoodPicker);
$('foodPickerResults').addEventListener('click',e=>{
 const button=e.target.closest('[data-picker-food]');if(!button||!foodPickerTarget)return;
 addFoodToDay(button.dataset.pickerFood,foodPickerTarget.day,foodPickerTarget.slot);
 foodPickerTarget=null;$('foodPickerDlg').close()
});
$('foodDayColumns').addEventListener('click',e=>{
 const add=e.target.closest('[data-food-picker]'),remove=e.target.closest('[data-food-remove]'),move=e.target.closest('[data-food-move]'),apply=e.target.closest('[data-food-move-apply]'),copy=e.target.closest('[data-copy-day]');
 if(add){openFoodPicker(+add.dataset.foodPicker,add.dataset.foodSlot);return}
 if(remove){foodPlan().meals=foodPlan().meals.filter(meal=>meal.id!==remove.dataset.foodRemove);save();renderFood();renderGear();return}
 if(move){const controls=move.closest('[data-food-meal]').querySelector('.food-move-controls');controls.hidden=!controls.hidden;move.setAttribute('aria-expanded',String(!controls.hidden));return}
 if(apply){const panel=e.target.closest('.food-move-controls'),day=+panel.querySelector('[data-move-day]').value,slot=panel.querySelector('[data-move-slot]').value;moveFoodMeal(apply.dataset.foodMoveApply,day,slot);return}
 if(copy)copyFoodDay(+copy.dataset.copyDay)
});
$('foodDayColumns').addEventListener('change',e=>{
 const servings=e.target.dataset.foodServings,target=e.target.dataset.foodKcalTarget;
 if(servings){const meal=foodPlan().meals.find(item=>item.id===servings);if(meal){meal.servings=Math.max(.1,foodNumber(e.target.value));save();renderFood();renderGear()}return}
 if(target){const value=e.target.value===''?null:Math.max(0,foodNumber(e.target.value));if(value===null)delete foodPlan().kcalTargets[target];else foodPlan().kcalTargets[target]=value;save();renderFoodDays()}
});
$('foodDayColumns').addEventListener('dragstart',e=>{
 const meal=e.target.closest('[data-food-meal]');if(!meal)return;
 e.dataTransfer.setData('text/plain',meal.dataset.foodMeal);e.dataTransfer.effectAllowed='move'
});
$('foodDayColumns').addEventListener('dragover',e=>{if(e.target.closest('[data-food-slot-target]')){e.preventDefault();e.dataTransfer.dropEffect='move'}});
$('foodDayColumns').addEventListener('drop',e=>{
 const slot=e.target.closest('[data-food-slot-target]');if(!slot)return;
 e.preventDefault();const[idDay,slotName]=slot.dataset.foodSlotTarget.split(':');
 moveFoodMeal(e.dataTransfer.getData('text/plain'),+idDay,slotName)
});
$('foodFuelRate').addEventListener('change',e=>{foodPlan().fuelRate=Math.min(50,Math.max(.1,+e.target.value||12));save();renderFoodSummary()});
$('foodFuelReserve').addEventListener('change',e=>{foodPlan().fuelReserve=Math.min(100,Math.max(0,+e.target.value||0));save();renderFoodSummary()});
$('foodCanisterSize').addEventListener('change',e=>{foodPlan().canisterSize=Math.min(1000,Math.max(1,+e.target.value||110));save();renderFoodSummary()});
$('foodShoppingLeg').addEventListener('change',renderFoodShopping);
$('foodShoppingList').addEventListener('change',e=>{
 const key=e.target.dataset.foodChecked;if(key===undefined)return;
 foodPlan().checked[key]=e.target.checked;save()
});
$('foodCopyShopping').addEventListener('click',async()=>{
 const leg=foodLegs().find(item=>item.id===$('foodShoppingLeg').value),items=foodShoppingItems(current(),leg);
 const list=items.map(item=>`${foodPlan().checked[`${leg.id}:${item.key}`]?'[x]':'[ ]'} ${item.name}: ${Math.round(item.grams)} g`).join('\n');
 try{await navigator.clipboard.writeText(list||'No ingredients planned.');$('foodShoppingList').dataset.copyStatus='Shopping list copied.'}
 catch{$('foodShoppingList').dataset.copyStatus='Clipboard access unavailable. Select and copy the list instead.'}
 $('foodShoppingStatus').textContent=$('foodShoppingList').dataset.copyStatus
});
$('foodAddShop').addEventListener('click',()=>{
 const index=+$('foodShopSelect').value;if(!Number.isInteger(index)||!S.ways[index])return;
 const way=S.ways[index],plan=foodPlan(),afterDay=+$('foodResupplyAfterDay').value||1;
 plan.resupplies.push({id:uid(),name:way.name||pointType(way.type)?.name||'Shop',day:afterDay,afterDay,lat:way.lat,lon:way.lon});
 save();renderFood()
});
$('foodAddManual').addEventListener('click',()=>{
 const input=$('foodManualStop'),name=input.value.trim();if(!name){input.focus();return}
 const afterDay=+$('foodResupplyAfterDay').value||1;
 foodPlan().resupplies.push({id:uid(),name,day:afterDay,afterDay});
 input.value='';save();renderFood()
});
$('foodResupplyList').addEventListener('change',e=>{
 const id=e.target.dataset.foodResupplyDay;if(!id)return;
 const stop=foodPlan().resupplies.find(item=>item.id===id);if(!stop)return;
 stop.day=+e.target.value;stop.afterDay=stop.day;save();renderFood()
});
$('foodResupplyList').addEventListener('click',e=>{
 const button=e.target.closest('[data-food-resupply-remove]');if(!button)return;
 foodPlan().resupplies=foodPlan().resupplies.filter(stop=>stop.id!==button.dataset.foodResupplyRemove);
 save();renderFood()
});
