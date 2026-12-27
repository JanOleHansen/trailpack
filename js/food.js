const FOOD_SLOTS=['Breakfast','Lunch','Dinner','Snack','Drink'];
const FOOD_NUTRIENTS=['kcal','protein','carbs','fat','sugars'];
const FOOD_SCHEMA_VERSION=1;
let selectedFoodDay=1,selectedFoodRecipe=null,editingFoodRecipe=null,showAllFoodDays=false,foodSlotManual=false;
const foodNumber=(value)=>Number.isFinite(+value)?Math.max(0,+value):0;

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
  return{grams,...Object.fromEntries(FOOD_NUTRIENTS.map(key=>[key,foodNumber(entry.nutritionPer100g?.[key])*grams/100])),waterMl:foodNumber(entry.hotWaterMlPerPortion)}
 }
 if(entry.type==='meal'){
  const totals={grams:0,kcal:0,protein:0,carbs:0,fat:0,sugars:0,waterMl:0},products=new Map(S.recipes.map(item=>[item.id,item]));
  (entry.components||[]).forEach(component=>{
   const product=products.get(component.productId);if(!product)return;
   const grams=foodNumber(component.grams),portion=foodNumber(product.portionGrams);
   totals.grams+=grams;
   FOOD_NUTRIENTS.forEach(key=>totals[key]+=foodNumber(product.nutritionPer100g?.[key])*grams/100);
   if(portion)totals.waterMl+=foodNumber(product.hotWaterMlPerPortion)*grams/portion
  });
  return totals
 }
 return{grams:foodNumber(entry.grams),kcal:foodNumber(entry.kcal),protein:foodNumber(entry.protein),carbs:foodNumber(entry.carbs),fat:foodNumber(entry.fat),sugars:foodNumber(entry.sugars),waterMl:foodNumber(entry.waterMl)}
}

function foodPlan(trip=current()){
 migrateFoodData();
 trip.foodPlan??={days:Math.max(1,(trip.ends||[]).length+1),meals:[],resupplies:[],checked:{},fuelRate:12,fuelReserve:25,canisterSize:110};
 const plan=trip.foodPlan;
 if(!Array.isArray(plan.meals))plan.meals=[];
 if(!Array.isArray(plan.resupplies))plan.resupplies=[];
 if(!plan.checked||typeof plan.checked!=='object')plan.checked={};
 plan.days=Math.min(60,Math.max(1,Math.floor(+plan.days)||Math.max(1,(trip.ends||[]).length+1)));
 plan.fuelRate=Math.min(50,Math.max(.1,foodNumber(plan.fuelRate)||12));
 plan.fuelReserve=Math.min(100,Math.max(0,foodNumber(plan.fuelReserve)));
 plan.canisterSize=Math.min(1000,Math.max(1,foodNumber(plan.canisterSize)||110));
 return plan
}

function foodDayCount(trip=current()){
 const plan=foodPlan(trip),routeDays=Math.max(1,(trip.ends||[]).length+1);
 const mealDays=plan.meals.reduce((max,meal)=>Math.max(max,Math.floor(+meal.day)||1),1);
 const resupplyDays=plan.resupplies.reduce((max,stop)=>Math.max(max,Math.floor(+stop.day)||1),1);
 return Math.min(60,Math.max(routeDays,plan.days,mealDays,resupplyDays))
}

function foodPlanTotals(trip=current()){
 const totals={grams:0,kcal:0,protein:0,carbs:0,fat:0,sugars:0,waterMl:0};
 const plan=foodPlan(trip),recipes=new Map(S.recipes.map(recipe=>[recipe.id,recipe]));
 plan.meals.forEach(meal=>{
  const recipe=recipes.get(meal.foodId||meal.recipeId),servings=foodNumber(meal.servings);
  if(!recipe||!servings)return;
  const portion=foodEntryPerServing(recipe);
  totals.grams+=portion.grams*servings;
  FOOD_NUTRIENTS.forEach(key=>totals[key]+=portion[key]*servings);
  totals.waterMl+=portion.waterMl*servings;
 });
 return totals
}

function parseFoodIngredients(text){
 const lines=text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean),ingredients=[];
 for(const line of lines){
  const match=line.match(/^(.+?)\s*\|\s*(\d+(?:[.,]\d+)?)\s*$/);
  if(!match)return null;
  const name=match[1].trim(),grams=Number(match[2].replace(',','.'));
  if(!name||!Number.isFinite(grams)||grams<=0)return null;
  ingredients.push({name,grams});
 }
 return ingredients
}

function foodShoppingItems(trip=current()){
 const plan=foodPlan(trip),recipes=new Map(S.recipes.map(recipe=>[recipe.id,recipe])),items=new Map();
 const add=(name,grams,servings=1)=>{
  const label=name.trim(),key=label.toLocaleLowerCase();if(!key)return;
  const item=items.get(key)||{key,name:label,grams:0};
  item.grams+=foodNumber(grams)*servings;items.set(key,item)
 };
 plan.meals.forEach(meal=>{
  const recipe=recipes.get(meal.foodId||meal.recipeId),servings=foodNumber(meal.servings);
  if(!recipe||!servings)return;
  if(recipe.type==='product')add(recipe.name,foodEntryPerServing(recipe).grams,servings);
  else if(recipe.type==='meal'&&recipe.components?.length)recipe.components.forEach(component=>add(recipes.get(component.productId)?.name||'',component.grams,servings));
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

function renderFoodRecipeList(){
 const search=$('foodSearch').value.trim().toLocaleLowerCase();
 const recipes=S.recipes.filter(recipe=>`${recipe.name} ${recipe.kind}`.toLocaleLowerCase().includes(search));
 $('foodRecipeCount').textContent=`${recipes.length} item${recipes.length===1?'':'s'}`;
 $('foodRecipeList').innerHTML=recipes.map(recipe=>`<article class="food-recipe-row${recipe.id===selectedFoodRecipe?' selected':''}">
  <button type="button" data-food-select="${esc(recipe.id)}" class="food-recipe-select"><b>${esc(recipe.name)}</b><small>${esc(recipe.kind)} · ${foodNumber(recipe.grams)} g · ${foodNumber(recipe.kcal)} kcal per serving</small></button>
  <button type="button" data-food-add="${esc(recipe.id)}" aria-label="Add ${esc(recipe.name)} to day ${selectedFoodDay}">Add</button>
 </article>`).join('')||'<p class="mute">No saved food yet. Add a homemade meal, packaged meal, snack, or drink.</p>';
 if(!recipes.some(recipe=>recipe.id===selectedFoodRecipe)){
  selectedFoodRecipe=recipes[0]?.id||null;
  const recipe=S.recipes.find(item=>item.id===selectedFoodRecipe);
  if(!foodSlotManual&&FOOD_SLOTS.includes(recipe?.kind))$('foodAddSlot').value=recipe.kind
 }
 renderFoodRecipeDetail()
}

function renderFoodRecipeDetail(){
 const recipe=S.recipes.find(item=>item.id===selectedFoodRecipe);
 const box=$('foodRecipeDetail');
 if(!recipe){box.innerHTML='<p class="mute">Choose food to see its ingredients and nutrition, or add a new item.</p>';return}
 const ingredients=recipe.ingredients||[];
 box.innerHTML=`<div class="food-detail-heading"><div><small>${esc(recipe.kind)}</small><h3>${esc(recipe.name)}</h3></div>
  <div class="row"><button type="button" data-food-edit="${esc(recipe.id)}">Edit</button><button type="button" data-food-delete="${esc(recipe.id)}">Delete</button></div></div>
  <div class="food-nutrition-grid"><div><b>${foodNumber(recipe.grams)} g</b><small>per serving</small></div><div><b>${foodNumber(recipe.kcal)} kcal</b><small>energy</small></div><div><b>${foodNumber(recipe.waterMl)} ml</b><small>hot water</small></div></div>
  <div class="food-macro-list"><span>Protein <b>${foodNumber(recipe.protein)} g</b></span><span>Carbs <b>${foodNumber(recipe.carbs)} g</b></span><span>Fat <b>${foodNumber(recipe.fat)} g</b></span><span>Sugars <b>${foodNumber(recipe.sugars)} g</b></span></div>
  <h4>Ingredients per serving</h4>${ingredients.length?`<ul>${ingredients.map(item=>`<li>${esc(item.name)} <b>${foodNumber(item.grams)} g</b></li>`).join('')}</ul>`:'<small class="mute">No ingredient breakdown. Add ingredients to include this food in the shopping list.</small>'}
  <button type="button" class="primary" data-food-add="${esc(recipe.id)}">Add to Day ${selectedFoodDay}</button>`
}

function updateFoodAddLabels(){
 document.querySelectorAll('#foodRecipeList [data-food-add], #foodRecipeDetail [data-food-add]').forEach(button=>{
  const recipe=S.recipes.find(item=>item.id===button.dataset.foodAdd);if(!recipe)return;
  button.setAttribute('aria-label',`Add ${recipe.name} to day ${selectedFoodDay}`);
  if(button.closest('#foodRecipeDetail'))button.textContent=`Add to Day ${selectedFoodDay}`
 })
}

function renderFoodDays(){
 const plan=foodPlan(),days=foodDayCount();
 selectedFoodDay=Math.min(selectedFoodDay,days);
 updateFoodAddLabels();
 $('foodDaysCount').value=days;
 $('foodDaysCount').min=Math.max(1,(current().ends||[]).length+1);
 $('foodDaysHelp').textContent=`${days} day${days===1?'':'s'} in this plan. Route day splits set the minimum.`;
 $('foodAddHint').textContent=`New food goes to Day ${selectedFoodDay}; use All days to review the full plan.`;
 $('foodDayTabs').innerHTML=Array.from({length:days},(_,index)=>index+1).map(day=>`<button type="button" role="tab" data-food-day="${day}" aria-selected="${!showAllFoodDays&&day===selectedFoodDay}" class="${!showAllFoodDays&&day===selectedFoodDay?'on':''}">Day ${day}</button>`).join('')+
  `<button type="button" role="tab" data-food-day="all" aria-selected="${showAllFoodDays}" class="${showAllFoodDays?'on':''}">All days</button>`;
 renderFoodDayMeals();
}

function renderFoodDayMeals(){
 const plan=foodPlan(),meals=foodTripDayMeals(selectedFoodDay);
 if(showAllFoodDays){
  $('foodDayMeals').innerHTML=Array.from({length:foodDayCount()},(_,index)=>`<section class="food-slot"><h3>Day ${index+1}</h3>${foodTripDayMeals(index+1).map(meal=>{const recipe=S.recipes.find(item=>item.id===meal.recipeId);return recipe?`<div class="food-plan-row"><b>${esc(recipe.name)} <small>${esc(meal.slot)} · ${foodNumber(meal.servings)} serving${meal.servings==1?'':'s'}</small></b><span>${fmt(foodNumber(recipe.grams)*foodNumber(meal.servings))} · ${Math.round(foodNumber(recipe.kcal)*foodNumber(meal.servings))} kcal</span></div>`:''}).join('')||'<small class="mute">Nothing planned.</small>'}</section>`).join('');
  renderFoodSummary();
  return
 }
 const groups=FOOD_SLOTS.map(slot=>{
  const rows=meals.filter(meal=>meal.slot===slot);
  if(!rows.length)return'';
  return`<section class="food-slot"><h3>${slot}</h3>${rows.map(meal=>{
   const recipe=S.recipes.find(item=>item.id===meal.recipeId);
   if(!recipe)return'';
   return`<div class="food-plan-row"><div><b>${esc(recipe.name)}</b><small>${foodNumber(recipe.grams)} g · ${foodNumber(recipe.kcal)} kcal per serving</small></div><label>Servings<input type="number" min="0.1" max="99" step="0.1" value="${foodNumber(meal.servings)}" data-food-servings="${esc(meal.id)}" aria-label="${esc(recipe.name)} servings"></label><button type="button" data-food-remove="${esc(meal.id)}" aria-label="Remove ${esc(recipe.name)}">×</button></div>`
  }).join('')}</section>`
 }).join('');
 $('foodDayMeals').innerHTML=groups||'<p class="mute">No food planned for this day yet. Add items from your library above.</p>';
 renderFoodSummary()
}

function renderFoodSummary(){
 const plan=foodPlan(),days=foodDayCount(),all=foodPlanTotals(),today=foodTripDayMeals(selectedFoodDay);
 if(showAllFoodDays){
  $('foodSummary').innerHTML=`<h3>Trip nutrition summary</h3><div class="food-stat-grid"><div><small>Trip energy</small><b>${Math.round(all.kcal)} kcal</b></div><div><small>Food weight</small><b>${fmt(all.grams)}</b></div></div><p class="mute">${days} days · averages below are per planned day.</p><div class="food-average-grid"><span>Energy <b>${Math.round(all.kcal/days)} kcal</b></span><span>Food <b>${fmt(all.grams/days)}</b></span><span>Protein <b>${(all.protein/days).toFixed(1)} g</b></span><span>Carbs <b>${(all.carbs/days).toFixed(1)} g</b></span><span>Fat <b>${(all.fat/days).toFixed(1)} g</b></span><span>Sugars <b>${(all.sugars/days).toFixed(1)} g</b></span></div>`;
  $('foodFuelRate').value=plan.fuelRate;$('foodFuelReserve').value=plan.fuelReserve;$('foodCanisterSize').value=plan.canisterSize;
  const fuel=foodFuelEstimate();
  $('foodFuelResult').innerHTML=`<div class="food-fuel-total"><span>Hot water planned</span><b>${fuel.liters.toFixed(2)} L</b></div><div class="food-fuel-total"><span>Fuel incl. ${plan.fuelReserve}% reserve</span><b>${fuel.grams.toFixed(1)} g</b></div><div class="food-fuel-total"><span>Canisters to pack</span><b>${fuel.canisters} × ${plan.canisterSize} g</b></div>`;
  return
 }
 const dayTotals={grams:0,kcal:0,protein:0,carbs:0,fat:0,sugars:0};
 today.forEach(meal=>{
  const recipe=S.recipes.find(item=>item.id===meal.recipeId),servings=foodNumber(meal.servings);
  if(!recipe)return;
  dayTotals.grams+=foodNumber(recipe.grams)*servings;
  FOOD_NUTRIENTS.forEach(key=>dayTotals[key]+=foodNumber(recipe[key])*servings)
 });
 $('foodSummary').innerHTML=`<h3>Day ${selectedFoodDay} nutrition</h3><div class="food-stat-grid"><div><small>Energy planned</small><b>${Math.round(dayTotals.kcal)} kcal</b></div><div><small>Food weight</small><b>${fmt(dayTotals.grams)}</b></div></div>
  <h4>Trip average per day</h4><div class="food-average-grid"><span>Energy <b>${Math.round(all.kcal/days)} kcal</b></span><span>Food <b>${fmt(all.grams/days)}</b></span><span>Protein <b>${(all.protein/days).toFixed(1)} g</b></span><span>Carbs <b>${(all.carbs/days).toFixed(1)} g</b></span><span>Fat <b>${(all.fat/days).toFixed(1)} g</b></span><span>Sugars <b>${(all.sugars/days).toFixed(1)} g</b></span></div>
  `;
 $('foodFuelRate').value=plan.fuelRate;
 $('foodFuelReserve').value=plan.fuelReserve;
 $('foodCanisterSize').value=plan.canisterSize;
 const fuel=foodFuelEstimate();
 $('foodFuelResult').innerHTML=`<div class="food-fuel-total"><span>Hot water planned</span><b>${fuel.liters.toFixed(2)} L</b></div><div class="food-fuel-total"><span>Fuel incl. ${plan.fuelReserve}% reserve</span><b>${fuel.grams.toFixed(1)} g</b></div><div class="food-fuel-total"><span>Canisters to pack</span><b>${fuel.canisters} × ${plan.canisterSize} g</b></div>`
}

function renderFoodShopping(){
 const plan=foodPlan(),items=foodShoppingItems();
 $('foodShoppingList').innerHTML=items.map(item=>`<label class="food-shopping-row"><input type="checkbox" data-food-checked="${esc(item.key)}"${plan.checked[item.key]?' checked':''}><span>${esc(item.name)}</span><b>${fmt(item.grams)}</b></label>`).join('')||'<p class="mute">Plan meals with ingredient amounts to generate a shopping list.</p>';
}

function renderFoodResupplies(){
 const plan=foodPlan(),shops=foodShops();
 $('foodShopSelect').innerHTML='<option value="">Choose a mapped shop</option>'+shops.map(({way,index,type})=>`<option value="${index}">${esc(way.name||type)}${type?` · ${esc(type)}`:''}</option>`).join('');
 $('foodAddShop').disabled=!shops.length;
 $('foodResupplyList').innerHTML=plan.resupplies.map(stop=>`<div class="food-resupply-row"><span>${esc(stop.name)}</span><label>Day <select data-food-resupply-day="${esc(stop.id)}">${Array.from({length:foodDayCount()},(_,index)=>`<option value="${index+1}"${index+1===stop.day?' selected':''}>${index+1}</option>`).join('')}</select></label><button type="button" data-food-resupply-remove="${esc(stop.id)}" aria-label="Remove ${esc(stop.name)}">×</button></div>`).join('')||'<small class="mute">No resupply stops planned.</small>'
}

function renderFood(){
 if(!Array.isArray(S.recipes))S.recipes=[];
 foodPlan();
 if(!S.recipes.some(recipe=>recipe.id===selectedFoodRecipe))selectedFoodRecipe=S.recipes[0]?.id||null;
 renderFoodRecipeList();
 renderFoodDays();
 renderFoodShopping();
 renderFoodResupplies()
}

function openFoodRecipe(recipe=null){
 editingFoodRecipe=recipe;
 const form=$('foodRecipeForm');
 form.reset();
 $('foodRecipeFormTitle').textContent=recipe?'Edit food':'Add food';
 $('foodFormError').textContent='';
 const values=recipe||{name:'',kind:'Dinner',grams:0,kcal:0,waterMl:0,protein:0,carbs:0,fat:0,sugars:0,ingredients:[]};
 ['name','kind','grams','kcal','waterMl','protein','carbs','fat','sugars'].forEach(key=>form.elements.namedItem(key).value=values[key]??0);
 form.elements.namedItem('ingredients').value=(values.ingredients||[]).map(item=>`${item.name} | ${item.grams}`).join('\n');
 $('foodRecipeDlg').showModal()
}

function addFoodToDay(recipeId){
 const recipe=S.recipes.find(item=>item.id===recipeId);
 if(!recipe)return;
 const plan=foodPlan();
 plan.meals.push({id:uid(),recipeId:recipe.id,day:selectedFoodDay,slot:$('foodAddSlot').value,servings:1});
 save();
 renderFood();
 renderGear()
}

$('foodNewRecipe').addEventListener('click',()=>openFoodRecipe());
$('foodSearch').addEventListener('input',renderFoodRecipeList);
$('foodRecipeList').addEventListener('click',e=>{
 const add=e.target.closest('[data-food-add]'),select=e.target.closest('[data-food-select]');
 if(add){addFoodToDay(add.dataset.foodAdd);return}
 if(select){
  selectedFoodRecipe=select.dataset.foodSelect;
  const recipe=S.recipes.find(item=>item.id===selectedFoodRecipe);
  if(!foodSlotManual&&FOOD_SLOTS.includes(recipe?.kind))$('foodAddSlot').value=recipe.kind;
  renderFoodRecipeList()
 }
});
$('foodRecipeDetail').addEventListener('click',e=>{
 const add=e.target.closest('[data-food-add]'),edit=e.target.closest('[data-food-edit]'),remove=e.target.closest('[data-food-delete]');
 if(add){addFoodToDay(add.dataset.foodAdd);return}
 if(edit){openFoodRecipe(S.recipes.find(recipe=>recipe.id===edit.dataset.foodEdit));return}
 if(remove){
  const recipe=S.recipes.find(item=>item.id===remove.dataset.foodDelete);
  if(!recipe||!confirm(`Delete “${recipe.name}” from the food library and all trip plans?`))return;
  S.recipes=S.recipes.filter(item=>item.id!==recipe.id);
  S.trips.forEach(trip=>{if(trip.foodPlan)trip.foodPlan.meals=trip.foodPlan.meals.filter(meal=>meal.recipeId!==recipe.id)});
  selectedFoodRecipe=null;save();renderFood();renderGear()
 }
});
$('foodRecipeForm').addEventListener('submit',e=>{
 e.preventDefault();
 const form=e.currentTarget,data=new FormData(form),ingredientsText=data.get('ingredients').trim(),ingredients=parseFoodIngredients(ingredientsText);
 if(ingredients===null){$('foodFormError').textContent='Use one ingredient per line in “Name | grams” format.';return}
 const recipe={id:editingFoodRecipe?.id||uid(),name:data.get('name').trim(),kind:data.get('kind'),grams:foodNumber(data.get('grams')),kcal:foodNumber(data.get('kcal')),waterMl:foodNumber(data.get('waterMl')),protein:foodNumber(data.get('protein')),carbs:foodNumber(data.get('carbs')),fat:foodNumber(data.get('fat')),sugars:foodNumber(data.get('sugars')),ingredients};
 if(editingFoodRecipe)Object.assign(editingFoodRecipe,recipe);else S.recipes.push(recipe);
 selectedFoodRecipe=recipe.id;foodSlotManual=false;if(FOOD_SLOTS.includes(recipe.kind))$('foodAddSlot').value=recipe.kind;$('foodRecipeDlg').close();save();renderFood();renderGear()
});
$('foodAddSlot').addEventListener('change',()=>{foodSlotManual=true});
$('foodDayTabs').addEventListener('click',e=>{
 const button=e.target.closest('[data-food-day]');if(!button)return;
 showAllFoodDays=button.dataset.foodDay==='all';
 if(!showAllFoodDays)selectedFoodDay=+button.dataset.foodDay;
 renderFoodDays()
});
$('foodDayMeals').addEventListener('change',e=>{
 const servings=e.target.dataset.foodServings;
 if(servings){const meal=foodPlan().meals.find(item=>item.id===servings);if(meal){meal.servings=Math.max(.1,foodNumber(e.target.value));save();renderFood();renderGear()}return}
});
$('foodDayMeals').addEventListener('click',e=>{
 const remove=e.target.closest('[data-food-remove]');if(!remove)return;
 foodPlan().meals=foodPlan().meals.filter(meal=>meal.id!==remove.dataset.foodRemove);
 save();renderFood();renderGear()
});
$('foodDaysCount').addEventListener('change',e=>{
 const minimum=Math.max(1,(current().ends||[]).length+1),days=Math.min(60,Math.max(minimum,Math.floor(+e.target.value)||minimum));
 foodPlan().days=days;selectedFoodDay=Math.min(selectedFoodDay,foodDayCount());save();renderFood()
});
$('foodFuelRate').addEventListener('change',e=>{foodPlan().fuelRate=Math.min(50,Math.max(.1,+e.target.value||12));save();renderFoodSummary()});
$('foodFuelReserve').addEventListener('change',e=>{foodPlan().fuelReserve=Math.min(100,Math.max(0,+e.target.value||0));save();renderFoodSummary()});
$('foodCanisterSize').addEventListener('change',e=>{foodPlan().canisterSize=Math.min(1000,Math.max(1,+e.target.value||110));save();renderFoodSummary()});
$('foodShoppingList').addEventListener('change',e=>{
 const key=e.target.dataset.foodChecked;if(key===undefined)return;
 foodPlan().checked[key]=e.target.checked;save()
});
$('foodCopyShopping').addEventListener('click',async()=>{
 const list=foodShoppingItems().map(item=>`${foodPlan().checked[item.key]?'[x]':'[ ]'} ${item.name}: ${Math.round(item.grams)} g`).join('\n');
 try{await navigator.clipboard.writeText(list||'No ingredients planned.');$('foodShoppingList').dataset.copyStatus='Shopping list copied.'}
 catch{$('foodShoppingList').dataset.copyStatus='Clipboard access unavailable. Select and copy the list instead.'}
 $('foodShoppingStatus').textContent=$('foodShoppingList').dataset.copyStatus
});
$('foodAddShop').addEventListener('click',()=>{
 const index=+$('foodShopSelect').value;if(!Number.isInteger(index)||!S.ways[index])return;
 const way=S.ways[index],plan=foodPlan();
 plan.resupplies.push({id:uid(),name:way.name||pointType(way.type)?.name||'Shop',day:selectedFoodDay,lat:way.lat,lon:way.lon});
 save();renderFoodResupplies()
});
$('foodAddManual').addEventListener('click',()=>{
 const input=$('foodManualStop'),name=input.value.trim();if(!name){input.focus();return}
 foodPlan().resupplies.push({id:uid(),name,day:selectedFoodDay});
 input.value='';save();renderFoodResupplies()
});
$('foodResupplyList').addEventListener('change',e=>{
 const id=e.target.dataset.foodResupplyDay;if(!id)return;
 const stop=foodPlan().resupplies.find(item=>item.id===id);if(!stop)return;
 stop.day=+e.target.value;save()
});
$('foodResupplyList').addEventListener('click',e=>{
 const button=e.target.closest('[data-food-resupply-remove]');if(!button)return;
 foodPlan().resupplies=foodPlan().resupplies.filter(stop=>stop.id!==button.dataset.foodResupplyRemove);
 save();renderFoodResupplies()
});
