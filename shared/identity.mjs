export function authAddress(loginId){
  if(typeof loginId!=="string"||!/^rw-[0-9a-f]{20}$/.test(loginId))throw Error("로그인 ID를 확인하세요.");
  return loginId+"@accounts.ruach.invalid";
}
export function validateSignup(b){
  if(!b||typeof b!=="object"||typeof b.name!=="string"||typeof b.birth_date!=="string"||typeof b.phone_last4!=="string"||typeof b.password!=="string"||b.password!==b.password_confirm||b.consent!==true)throw Error("Invalid fields");
  const name=b.name.trim().normalize("NFC");
  if(!name||Array.from(name).length>80||/[\u0000-\u001f\u007f]/.test(name))throw Error("Invalid name");
  const date=new Date(b.birth_date+"T00:00:00Z");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(b.birth_date)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==b.birth_date||b.birth_date<"1900-01-01"||b.birth_date>new Date().toISOString().slice(0,10))throw Error("Invalid date");
  const bytes=new TextEncoder().encode(b.password).length;
  if(!/^[0-9]{4}$/.test(b.phone_last4)||bytes<8||bytes>72)throw Error("Invalid credentials");
  return {name,birth_date:b.birth_date,phone_last4:b.phone_last4,password:b.password};
}
