let pendingAccountPhoto='';

function renderAccountPhoto(){
 const preview=$('accountPreview'),placeholder=$('accountPhotoPlaceholder');
 preview.hidden=!pendingAccountPhoto;
 placeholder.hidden=!!pendingAccountPhoto;
 $('removeAccountPhoto').hidden=!pendingAccountPhoto;
 if(pendingAccountPhoto)preview.src=pendingAccountPhoto;
 else preview.removeAttribute('src');
}

function updateAccountButton(){
 const account=S.account||DEFAULT_ACCOUNT,hasPhoto=!!account.photo;
 $('accountLabel').textContent=account.name||'Account';
 $('accountAvatar').hidden=!hasPhoto;
 $('accountIcon').hidden=hasPhoto;
 if(hasPhoto)$('accountAvatar').src=account.photo;
 else $('accountAvatar').removeAttribute('src');
}

function openAccountDialog(){
 const form=$('accountForm'),account=S.account;
 form.elements.namedItem('name').value=account.name;
 form.elements.namedItem('age').value=account.age;
 form.elements.namedItem('speed').value=account.speed;
 for(const key of['bodyKg','dailyKcal'])form.elements.namedItem(key).value=account[key]||'';
 $('accountPhotoInput').value='';
 $('accountPhotoError').textContent='';
 pendingAccountPhoto=account.photo;
 renderAccountPhoto();
 $('accountDlg').showModal();
}

$('editProfile').addEventListener('click',openAccountDialog);
$('language').addEventListener('change',e=>{
 S.account.language=e.target.value==='de'?'de':'en';
 save();
 applyLanguage(S.account.language);
});
$('accountPhotoInput').addEventListener('change',async e=>{
 const file=e.target.files?.[0];
 if(!file)return;
 $('accountPhotoError').textContent='';
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>30*1024*1024){
  $('accountPhotoError').textContent='Choose a JPEG, PNG, or WebP image under 30 MB.';
  e.target.value='';
  return;
 }
 let bitmap;
 try{
  bitmap=await createImageBitmap(file);
  const size=Math.min(bitmap.width,bitmap.height),canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=256;
  const context=canvas.getContext('2d');
  if(!context||!size){$('accountPhotoError').textContent='That photo could not be processed.';return}
  context.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,256,256);
  pendingAccountPhoto=canvas.toDataURL('image/jpeg',.82);
  renderAccountPhoto();
 }catch(error){
  if(!(error instanceof DOMException))throw error;
  $('accountPhotoError').textContent='That photo could not be loaded. Try a different image.';
 }finally{
  bitmap?.close();
  e.target.value='';
 }
});
$('removeAccountPhoto').addEventListener('click',()=>{
 pendingAccountPhoto='';
 $('accountPhotoInput').value='';
 $('accountPhotoError').textContent='';
 renderAccountPhoto();
});
$('accountForm').addEventListener('submit',e=>{
 e.preventDefault();
 const form=e.currentTarget,name=form.elements.namedItem('name').value.trim();
 const ageValue=form.elements.namedItem('age').value,speed=Number(form.elements.namedItem('speed').value);
 if(!Number.isFinite(speed)||speed<.5||speed>12){
  $('accountPhotoError').textContent='Walking speed must be between 0.5 and 12 km/h.';
  return;
 }
 S.account={...S.account,name,age:ageValue===''?'':Number(ageValue),speed,photo:pendingAccountPhoto,bodyKg:+form.elements.namedItem('bodyKg').value||'',dailyKcal:+form.elements.namedItem('dailyKcal').value||''};
 save();
 updateAccountButton();
 plan();
 if(!$('food').hidden)renderFood();
 if(!$('profilePage').hidden)showScreen('profilePage');
 $('accountDlg').close();
});
