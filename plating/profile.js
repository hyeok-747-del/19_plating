const MEMBER_PROFILE_KEY = 'plating.profile.v1';
const profileForm = document.getElementById('profile-form');
const editProfileButton = document.getElementById('edit-profile');
const profileError = document.getElementById('profile-error');
const profileStatus = document.getElementById('profile-status');
const profileDeleteDialog = document.getElementById('remove-profile-dialog');

function loadMemberProfile(){
 try{
  return normalizeDeliveryContact(JSON.parse(localStorage.getItem(MEMBER_PROFILE_KEY)));
 }catch{
  return null;
 }
}

function renderMemberProfile(editing=false){
 const profile = loadMemberProfile();
 const showSummary = !!profile&&!editing;
 document.getElementById('profile-title').textContent=profile?(editing?'내 정보 수정':'내 정보'):'간편 가입';
 document.getElementById('save-profile').textContent=profile?'정보 저장':'가입하기';
 document.getElementById('cancel-profile-edit').hidden=!editing;
 document.getElementById('profile-consent').hidden=!!profile;
 document.getElementById('profile-summary').hidden=!showSummary;
 editProfileButton.hidden=!showSummary;
 profileForm.hidden=showSummary;
 profileForm.reset();
 profileForm.elements.consent.disabled=!!profile;
 if(editing)fillDeliveryContact(profileForm,profile);

 document.getElementById('profile-name').textContent=profile?.customer??'';
 document.getElementById('profile-phone').textContent=profile?.phone??'';
 document.getElementById('profile-address').textContent=profile?`${profile.complexName} ${profile.building}동 ${profile.unit}호`:'';
 profileError.textContent='';
 profileStatus.textContent='';
}

addDeliveryOptions(profileForm.elements.complex);
renderMemberProfile();

editProfileButton.addEventListener('click',()=>{
 renderMemberProfile(true);
 profileForm.elements.customer.focus();
});

document.getElementById('cancel-profile-edit').addEventListener('click',()=>{
 renderMemberProfile();
 editProfileButton.focus();
});

profileForm.addEventListener('submit',event=>{
 event.preventDefault();
 if(profileForm.hidden)return;
 const isMember = !!loadMemberProfile();
 const contact = readDeliveryContact(profileForm);
 if(!contact||(!isMember&&!profileForm.elements.consent.checked)){
  profileError.textContent='이름, 휴대전화 번호, 배송 주소와 저장 동의를 확인해 주세요.';
  return;
 }
 try{
  localStorage.setItem(MEMBER_PROFILE_KEY,JSON.stringify(contact));
 }catch{
  profileError.textContent='이 브라우저에 정보를 저장할 수 없어요. 저장소 설정을 확인해 주세요.';
  return;
 }
 renderMemberProfile();
 profileStatus.textContent=isMember?'내 정보를 수정했어요.':'가입 정보를 저장했어요.';
 editProfileButton.focus();
});

document.getElementById('remove-profile').addEventListener('click',()=>{
 profileDeleteDialog.returnValue='';
 profileDeleteDialog.showModal();
});

profileDeleteDialog.addEventListener('close',()=>{
 if(profileDeleteDialog.returnValue!=='delete')return;
 try{
  localStorage.removeItem(MEMBER_PROFILE_KEY);
 }catch{
  profileError.textContent='가입 정보를 지우지 못했어요. 다시 시도해 주세요.';
  return;
 }
 renderMemberProfile();
 profileStatus.textContent='저장한 가입 정보를 삭제했어요.';
 profileForm.elements.customer.focus();
});

window.addEventListener('storage',event=>{
 if(event.key!==MEMBER_PROFILE_KEY&&event.key!==null)return;
 renderMemberProfile();
 profileStatus.textContent='저장된 가입 정보를 새로 불러왔어요.';
});
