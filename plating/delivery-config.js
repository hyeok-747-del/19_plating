const DELIVERY_COMPLEXES = [
  {id:'artverus-1', name:'용계역 푸르지오 아츠베르 1단지', address:'대구광역시 동구 화랑로108길 42'},
  {id:'artverus-2', name:'용계역 푸르지오 아츠베르 2단지', address:'대구광역시 동구 화랑로108길 46'},
];

const DELIVERY_CONTACT_FIELDS = ['customer','phone','complex','building','unit'];

function normalizeDeliveryContact(values){
  const contact = Object.fromEntries(DELIVERY_CONTACT_FIELDS.map(name=>[
    name,typeof values?.[name]==='string'?values[name].trim():''
  ]));
  const {customer,phone,complex,building,unit} = contact;
  const destination = DELIVERY_COMPLEXES.find(option=>option.id===complex);
  if(!destination||!customer||customer.length>40||!/^01[016789]-?[0-9]{3,4}-?[0-9]{4}$/.test(phone)||
     !/^\d{1,4}$/.test(building)||!/^\d{1,5}$/.test(unit))return null;
  return {...contact,complexName:destination.name};
}

function readDeliveryContact(form){
  return normalizeDeliveryContact(Object.fromEntries(
    DELIVERY_CONTACT_FIELDS.map(name=>[name,form.elements[name].value])
  ));
}

function fillDeliveryContact(form,contact){
  DELIVERY_CONTACT_FIELDS.forEach(name=>form.elements[name].value=contact?.[name]??'');
}

function addDeliveryOptions(select){
  DELIVERY_COMPLEXES.forEach(option=>select.add(new Option(option.name,option.id)));
}
