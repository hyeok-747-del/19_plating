const MEMBER_PROFILE_KEY = 'plating.profile.v1';
const MEMBER_SESSION_KEY = 'plating.member-session.v1';
const authForm = document.getElementById('member-auth-form');
const authButton = document.getElementById('submit-member-auth');
const profileForm = document.getElementById('profile-form');
const editProfileButton = document.getElementById('edit-profile');
const signOutButton = document.getElementById('sign-out');
const profileError = document.getElementById('profile-error');
const profileStatus = document.getElementById('profile-status');
const profileDeleteDialog = document.getElementById('remove-profile-dialog');

function loadMemberData(){
 try{
  const stored = JSON.parse(localStorage.getItem(MEMBER_PROFILE_KEY));
  return {account:stored?.account??null,contact:normalizeDeliveryContact(stored?.account?stored.contact:stored)};
 }catch{
  return {account:null,contact:null};
 }
}

function isMemberSignedIn(account=loadMemberData().account){
 try{
  return !!account?.id&&sessionStorage.getItem(MEMBER_SESSION_KEY)===account.id;
 }catch{
  return false;
 }
}

function loadMemberProfile(){
 const {account,contact} = loadMemberData();
 return isMemberSignedIn(account)?contact:null;
}

function renderMemberProfile(editing=false){
 const {account,contact} = loadMemberData();
 const signedIn = isMemberSignedIn(account);
 const profile = signedIn?contact:null;
 const showSummary = !!profile&&!editing;
 document.getElementById('profile-title').textContent=signedIn?'내 정보':account?'로그인':'간편 가입';
 const note = document.getElementById('profile-note');
 if(signedIn)note.textContent='저장한 기본 배송 정보는 다음 예약에 자동으로 입력됩니다.';
 else if(account)note.textContent='배송 정보를 입력하려면 이 브라우저에 만든 계정으로 로그인해 주세요.';
 else if(contact)note.textContent='저장된 배송 정보를 계속 쓰려면 기존 휴대전화 번호로 비밀번호를 설정해 주세요.';
 else note.textContent='휴대전화 번호와 비밀번호로 이 브라우저에서 사용할 계정을 만들 수 있어요.';

 authForm.hidden=signedIn;
 authForm.reset();
 authForm.elements.password.autocomplete=account?'current-password':'new-password';
 authForm.elements.consent.disabled=!!account;
 document.getElementById('member-auth-consent').hidden=!!account;
 document.getElementById('member-password-hint').hidden=!!account;
 authButton.textContent=account?'로그인':'가입하고 로그인';
 signOutButton.hidden=!signedIn;
 document.getElementById('member-profile-actions').hidden=!signedIn;
 document.getElementById('cancel-profile-edit').hidden=!editing;
 document.getElementById('profile-consent').hidden=!!profile;
 document.getElementById('profile-summary').hidden=!showSummary;
 editProfileButton.hidden=!showSummary;
 profileForm.hidden=!signedIn||showSummary;
 profileForm.reset();
 profileForm.elements.consent.disabled=!!profile;
 if(editing)fillDeliveryContact(profileForm,profile);

 document.getElementById('profile-name').textContent=profile?.customer??'';
 document.getElementById('profile-phone').textContent=profile?.phone??'';
 document.getElementById('profile-address').textContent=profile?`${profile.complexName} ${profile.building}동 ${profile.unit}호`:'';
 profileError.textContent='';
 profileStatus.textContent='';
}

function updateMemberView(message=''){
 renderMemberProfile();
 profileStatus.textContent=message;
 (isMemberSignedIn()?signOutButton:authForm.elements.loginPhone).focus();
 window.dispatchEvent(new Event('plating-member-change'));
}

function phoneDigits(phone){
 return phone.replaceAll('-','');
}

async function passwordHash(password,salt){
 const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const params = {name:'PBKDF2',salt:Uint8Array.from(atob(salt),character=>character.charCodeAt(0)),iterations:600_000,hash:'SHA-256'};
 const bits = await crypto.subtle.deriveBits(params,key,256);
 return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

addDeliveryOptions(profileForm.elements.complex);
renderMemberProfile();

authForm.addEventListener('submit',async event=>{
 event.preventDefault();
 if(authForm.hidden||authButton.disabled)return;
 const {account,contact} = loadMemberData();
 const {loginPhone,password,consent} = authForm.elements;
 const phone = phoneDigits(loginPhone.value.trim());
 const secret = password.value;
 profileError.textContent='';
 if(!/^01[016789][0-9]{7,8}$/.test(phone)||secret.length<15||secret.length>128||(!account&&!consent.checked)){
  profileError.textContent='휴대전화 번호와 비밀번호를 확인해 주세요.';
  return;
 }
 if(!account&&contact&&phone!==phoneDigits(contact.phone)){
  profileError.textContent='기존 가입에 사용한 휴대전화 번호를 입력해 주세요.';
  return;
 }
 authButton.disabled=true;
 try{
  const salt = account?.salt??btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const hash = await passwordHash(secret,salt);
  const current = loadMemberData();
  if(current.account?.id!==account?.id){
   renderMemberProfile();
   profileError.textContent='다른 탭에서 계정 정보가 변경됐어요. 다시 시도해 주세요.';
   return;
  }
  if(account&&(account.phone!==phone||account.hash!==hash)){
   password.value='';
   profileError.textContent='휴대전화 번호 또는 비밀번호가 맞지 않아요.';
   password.focus();
   return;
  }
  const member = account??{id:crypto.randomUUID(),phone,salt,hash};
  sessionStorage.setItem(MEMBER_SESSION_KEY,member.id);
  if(!account)localStorage.setItem(MEMBER_PROFILE_KEY,JSON.stringify({account:member,contact:current.contact}));
  updateMemberView(account?'로그인했어요.':'가입하고 로그인했어요.');
 }catch{
  profileError.textContent='로그인을 완료하지 못했어요. 브라우저 설정을 확인해 주세요.';
 }finally{
  authButton.disabled=false;
 }
});

signOutButton.addEventListener('click',()=>{
 sessionStorage.removeItem(MEMBER_SESSION_KEY);
 updateMemberView('로그아웃했어요.');
});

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
 const {account,contact:previous} = loadMemberData();
 if(profileForm.hidden||!isMemberSignedIn(account))return;
 const contact = readDeliveryContact(profileForm);
 if(!contact||(!previous&&!profileForm.elements.consent.checked)){
  profileError.textContent='이름, 휴대전화 번호, 배송 주소와 저장 동의를 확인해 주세요.';
  return;
 }
 try{
  localStorage.setItem(MEMBER_PROFILE_KEY,JSON.stringify({account,contact}));
 }catch{
  profileError.textContent='이 브라우저에 정보를 저장할 수 없어요. 저장소 설정을 확인해 주세요.';
  return;
 }
 renderMemberProfile();
 profileStatus.textContent='기본 배송 정보를 저장했어요.';
 editProfileButton.focus();
});

document.getElementById('remove-profile').addEventListener('click',()=>{
 if(!isMemberSignedIn())return;
 profileDeleteDialog.returnValue='';
 profileDeleteDialog.showModal();
});

profileDeleteDialog.addEventListener('close',()=>{
 if(profileDeleteDialog.returnValue!=='delete'||!isMemberSignedIn())return;
 try{
  localStorage.removeItem(MEMBER_PROFILE_KEY);
 }catch{
  profileError.textContent='가입 정보를 지우지 못했어요. 다시 시도해 주세요.';
  return;
 }
 sessionStorage.removeItem(MEMBER_SESSION_KEY);
 updateMemberView('저장한 가입 정보를 삭제했어요.');
});

window.addEventListener('storage',event=>{
 if(event.key!==MEMBER_PROFILE_KEY&&event.key!==null)return;
 renderMemberProfile();
 profileStatus.textContent='저장된 가입 정보를 새로 불러왔어요.';
 window.dispatchEvent(new Event('plating-member-change'));
});
