const MEMBER_PROFILE_KEY = 'plating.profile.v1';
const MEMBER_SESSION_KEY = 'plating.member-session.v1';
const authForm = document.getElementById('member-auth-form');
const authButton = document.getElementById('submit-member-auth');
const profileForm = document.getElementById('profile-form');
const saveProfileButton = document.getElementById('save-profile');
const editProfileButton = document.getElementById('edit-profile');
const signOutButton = document.getElementById('sign-out');
const profileError = document.getElementById('profile-error');
const profileStatus = document.getElementById('profile-status');
const profileDeleteDialog = document.getElementById('remove-profile-dialog');
const phoneVerificationStatus = document.getElementById('member-phone-status');
const addressDialog = document.getElementById('additional-address-dialog');
const addressForm = document.getElementById('additional-address-form');
const addressError = document.getElementById('additional-address-error');
let signupMode = false;
let addressDialogAccount = null;
let addressDialogCallback = null;

function loadMemberData(){
 try{
  const stored = JSON.parse(localStorage.getItem(MEMBER_PROFILE_KEY));
  const contact = normalizeDeliveryContact(stored?.account?stored.contact:stored);
  const addresses = [];
  if(stored?.account&&contact&&Array.isArray(stored.addresses)){
   for(const entry of stored.addresses){
    const delivery = normalizeDeliveryContact({...contact,complex:entry?.complex,building:entry?.building,unit:entry?.unit});
    if(!delivery||typeof entry.id!=='string'||!entry.id||entry.id==='default'||entry.id==='previous'||addresses.some(address=>address.id===entry.id))continue;
    addresses.push({id:entry.id,label:typeof entry.label==='string'?entry.label.trim().slice(0,24):'',complex:delivery.complex,building:delivery.building,unit:delivery.unit});
   }
  }
  return {account:stored?.account??null,contact,alimtalkConsent:stored?.alimtalkConsent===true,addresses};
 }catch{
  return {account:null,contact:null,alimtalkConsent:false,addresses:[]};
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

function sameDeliveryAddress(a,b){
 return !!a&&!!b&&a.complex===b.complex&&Number(a.building)===Number(b.building)&&Number(a.unit)===Number(b.unit);
}

function memberDeliveryAddresses(){
 const {account,contact,addresses} = loadMemberData();
 if(!isMemberSignedIn(account)||!contact)return [];
 return [{id:'default',label:'기본배송지',contact},...addresses.map(address=>({
  id:address.id,label:address.label||'추가배송지',contact:normalizeDeliveryContact({...contact,...address})
 }))];
}

function deliveryAddressText(contact){
 return `${contact.complexName} ${contact.building}동 ${contact.unit}호`;
}

function memberAlimtalkConsentFor(phone){
 const {account,contact,alimtalkConsent} = loadMemberData();
 return isMemberSignedIn(account)&&!!contact&&alimtalkConsent&&phoneDigits(contact.phone)===phoneDigits(phone);
}

function renderMemberProfile(mode='default'){
 const {account,contact,alimtalkConsent} = loadMemberData();
 const signedIn = isMemberSignedIn(account);
 const editing = signedIn&&mode==='edit';
 signupMode=!signedIn&&mode==='signup';
 const profile = signedIn?contact:null;
 const showSummary = !!profile&&!editing;
 document.getElementById('profile-title').textContent=signedIn?'내 정보':signupMode?'간편 가입':'로그인';
 const note = document.getElementById('profile-note');
 if(signedIn)note.textContent='기본배송지는 주문할 때 자동으로 선택됩니다. 다른 곳으로 받으려면 추가배송지를 등록해 주세요.';
 else if(signupMode&&!account&&contact)note.textContent='기존에 사용한 휴대전화 번호로 배송 정보를 등록하고 비밀번호를 설정해 주세요.';
 else if(signupMode)note.textContent='배송과 로그인에 필요한 정보를 입력해 주세요.';
 else note.textContent='휴대전화 번호와 비밀번호로 로그인해 주세요.';

 authForm.hidden=signedIn||signupMode;
 authForm.reset();
 signOutButton.hidden=!signedIn;
 document.getElementById('member-profile-actions').hidden=!signedIn;
 document.getElementById('cancel-profile-edit').hidden=!editing;
 document.getElementById('profile-consent').hidden=!!profile;
 document.getElementById('profile-summary').hidden=!showSummary;
 editProfileButton.hidden=!showSummary;
 profileForm.hidden=!(signupMode||signedIn&&!showSummary);
 profileForm.reset();
 profileForm.elements.consent.disabled=!!profile;
 profileForm.elements.password.disabled=!signupMode;
 profileForm.elements.alimtalkConsent.checked=signedIn&&alimtalkConsent;
 document.getElementById('member-signup-password').hidden=!signupMode;
 document.getElementById('member-phone-verification').hidden=!signupMode;
 document.getElementById('back-member-login').hidden=!signupMode;
 saveProfileButton.textContent=signupMode?'가입하기':'배송 정보 저장';
 phoneVerificationStatus.textContent='본인인증 서비스 연동 예정';
 if(editing)fillDeliveryContact(profileForm,profile);

 document.getElementById('profile-name').textContent=profile?.customer??'';
 document.getElementById('profile-phone').textContent=profile?.phone??'';
 document.getElementById('profile-phone-state').textContent=profile?(account?.phoneVerified&&account.phone===phoneDigits(profile.phone)?'본인인증 완료':'미인증 · 본인인증 연동 예정'):'';
 document.getElementById('profile-address').textContent=profile?`${profile.complexName} ${profile.building}동 ${profile.unit}호`:'';
 document.getElementById('profile-alimtalk').textContent=profile?(alimtalkConsent?'동의함':'동의하지 않음'):'';
 const additional = memberDeliveryAddresses().slice(1);
 document.getElementById('profile-address-list').innerHTML=additional.length?additional.map(({id,label,contact})=>
  `<div class="saved-address-row"><div><strong>${escapeHTML(label)}</strong><p>${escapeHTML(deliveryAddressText(contact))}</p></div><button type="button" class="text-button danger" data-remove-address="${escapeHTML(id)}" aria-label="${escapeHTML(label)} 삭제">삭제</button></div>`
 ).join(''):'<p class="small muted">등록된 추가배송지가 없어요.</p>';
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
addDeliveryOptions(addressForm.elements.complex);
renderMemberProfile();

function openAdditionalAddress(onClose=null){
 const {account,contact}=loadMemberData();
 if(!isMemberSignedIn(account)||!contact||addressDialog.open)return;
 addressDialogAccount=account.id;
 addressDialogCallback=onClose;
 addressForm.reset();
 addressError.textContent='';
 addressDialog.returnValue='';
 addressDialog.showModal();
}

document.getElementById('add-profile-address').addEventListener('click',()=>openAdditionalAddress());
document.getElementById('cancel-add-address').addEventListener('click',()=>addressDialog.close());
addressDialog.addEventListener('close',()=>{
 const callback=addressDialogCallback;
 addressDialogCallback=null;
 addressDialogAccount=null;
 if(callback)callback(addressDialog.returnValue);
});

addressForm.addEventListener('submit',event=>{
 event.preventDefault();
 const member=loadMemberData();
 if(!addressDialog.open||!isMemberSignedIn(member.account)||member.account.id!==addressDialogAccount){addressDialog.close();return;}
 const {label,complex,building,unit}=addressForm.elements;
 const contact=normalizeDeliveryContact({...member.contact,complex:complex.value,building:building.value,unit:unit.value});
 if(!contact){addressError.textContent='단지, 동, 호수를 확인해 주세요.';return;}
 if(memberDeliveryAddresses().some(address=>sameDeliveryAddress(address.contact,contact))){
  addressError.textContent='이미 등록된 배송지입니다.';return;
 }
 const id=crypto.randomUUID();
 member.addresses.push({id,label:label.value.trim().slice(0,24),complex:contact.complex,building:contact.building,unit:contact.unit});
 try{
  localStorage.setItem(MEMBER_PROFILE_KEY,JSON.stringify(member));
 }catch{addressError.textContent='배송지를 저장하지 못했어요. 다시 시도해 주세요.';return;}
 renderMemberProfile();
 profileStatus.textContent='추가배송지를 등록했어요.';
 window.dispatchEvent(new Event('plating-member-change'));
 addressDialog.close(id);
});

document.getElementById('profile-address-list').addEventListener('click',event=>{
 const button=event.target.closest('[data-remove-address]');
 const member=loadMemberData();
 if(!button||!isMemberSignedIn(member.account))return;
 const addresses=member.addresses.filter(address=>address.id!==button.dataset.removeAddress);
 try{
  localStorage.setItem(MEMBER_PROFILE_KEY,JSON.stringify({...member,addresses}));
 }catch{profileError.textContent='배송지를 삭제하지 못했어요.';return;}
 renderMemberProfile();
 profileStatus.textContent='추가배송지를 삭제했어요.';
 document.getElementById('add-profile-address').focus();
 window.dispatchEvent(new Event('plating-member-change'));
});

authForm.addEventListener('submit',async event=>{
 event.preventDefault();
 if(authForm.hidden||authButton.disabled)return;
 const {account} = loadMemberData();
 const {loginPhone,password} = authForm.elements;
 const phone = phoneDigits(loginPhone.value.trim());
 const secret = password.value;
 profileError.textContent='';
 if(!/^01[016789][0-9]{7,8}$/.test(phone)||secret.length<password.minLength||secret.length>password.maxLength){
  profileError.textContent='휴대전화 번호와 비밀번호를 확인해 주세요.';
  return;
 }
 if(!account){
  profileError.textContent='가입한 계정이 없어요. 아래 간편 가입하기를 눌러 주세요.';
  return;
 }
 authButton.disabled=true;
 try{
  const hash = await passwordHash(secret,account.salt);
  const current = loadMemberData();
  if(current.account?.id!==account?.id){
   renderMemberProfile();
   profileError.textContent='다른 탭에서 계정 정보가 변경됐어요. 다시 시도해 주세요.';
   return;
  }
  if(account.phone!==phone||account.hash!==hash){
   password.value='';
   profileError.textContent='휴대전화 번호 또는 비밀번호가 맞지 않아요.';
   password.focus();
   return;
  }
  sessionStorage.setItem(MEMBER_SESSION_KEY,account.id);
  updateMemberView('로그인했어요.');
 }catch{
  profileError.textContent='로그인을 완료하지 못했어요. 브라우저 설정을 확인해 주세요.';
 }finally{
  authButton.disabled=false;
 }
});

document.getElementById('open-member-signup').addEventListener('click',()=>{
 renderMemberProfile('signup');
 profileForm.elements.customer.focus();
});
document.getElementById('back-member-login').addEventListener('click',()=>{
 renderMemberProfile();
 authForm.elements.loginPhone.focus();
});
document.getElementById('verify-member-phone').addEventListener('click',()=>{
 if(!signupMode||!profileForm.elements.phone.reportValidity())return;
 phoneVerificationStatus.textContent='통신사 본인인증 서비스 연결 후 인증할 수 있어요. 현재 입력한 번호는 미인증 상태입니다.';
});
profileForm.elements.phone.addEventListener('input',()=>{
 phoneVerificationStatus.textContent='본인인증 서비스 연동 예정';
 profileForm.elements.alimtalkConsent.checked=false;
});

signOutButton.addEventListener('click',()=>{
 sessionStorage.removeItem(MEMBER_SESSION_KEY);
 updateMemberView('로그아웃했어요.');
});

editProfileButton.addEventListener('click',()=>{
 renderMemberProfile('edit');
 profileForm.elements.customer.focus();
});

document.getElementById('cancel-profile-edit').addEventListener('click',()=>{
 renderMemberProfile();
 editProfileButton.focus();
});

profileForm.addEventListener('submit',async event=>{
 event.preventDefault();
 const {account,contact:previous} = loadMemberData();
 const signedIn = isMemberSignedIn(account);
 const creating = signupMode&&!signedIn;
 if(profileForm.hidden||saveProfileButton.disabled||(!creating&&!signedIn))return;
 profileError.textContent='';
 if(creating&&account){
  profileError.textContent='이 브라우저에 가입한 계정이 있어요. 기존 계정으로 로그인해 주세요.';
  return;
 }
 const contact = readDeliveryContact(profileForm);
 if(!contact||((creating||!previous)&&!profileForm.elements.consent.checked)){
  profileError.textContent='이름, 휴대전화 번호, 배송 주소와 저장 동의를 확인해 주세요.';
  return;
 }
 const {password,alimtalkConsent} = profileForm.elements;
 const agreed = alimtalkConsent.checked;
 if(creating&&previous&&phoneDigits(previous.phone)!==phoneDigits(contact.phone)){
  profileError.textContent='기존 가입에 사용한 휴대전화 번호를 입력해 주세요.';
  return;
 }
 if(creating&&(password.value.length<password.minLength||password.value.length>password.maxLength)){
  profileError.textContent='비밀번호는 8자 이상으로 설정해 주세요.';
  return;
 }
 saveProfileButton.disabled=true;
 try{
  if(creating){
   const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
   const hash = await passwordHash(password.value,salt);
   if(loadMemberData().account){
    renderMemberProfile();
    profileError.textContent='다른 탭에서 계정이 만들어졌어요. 로그인해 주세요.';
    return;
   }
   const member = {id:crypto.randomUUID(),phone:phoneDigits(contact.phone),salt,hash,phoneVerified:false};
   sessionStorage.setItem(MEMBER_SESSION_KEY,member.id);
   localStorage.setItem(MEMBER_PROFILE_KEY,JSON.stringify({account:member,contact,alimtalkConsent:agreed,addresses:[]}));
   updateMemberView('가입하고 로그인했어요.');
  }else{
   localStorage.setItem(MEMBER_PROFILE_KEY,JSON.stringify({...loadMemberData(),account,contact,alimtalkConsent:agreed}));
   renderMemberProfile();
   profileStatus.textContent='기본 배송 정보를 저장했어요.';
   editProfileButton.focus();
   window.dispatchEvent(new Event('plating-member-change'));
  }
 }catch{
  profileError.textContent='이 브라우저에 정보를 저장할 수 없어요. 저장소 설정을 확인해 주세요.';
 }finally{
  saveProfileButton.disabled=false;
 }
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
