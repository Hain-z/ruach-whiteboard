// Signup validation and password hashing (Web Crypto, browser and Node).
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");

export const newSalt = () => hex(globalThis.crypto.getRandomValues(new Uint8Array(16)));

export async function hashPassword(password, salt) {
  const key = await globalThis.crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await globalThis.crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
  return hex(new Uint8Array(bits));
}

const text = value => (typeof value === "string" ? value : "");
export const normalizeEmail = value => text(value).trim().toLowerCase();
export const normalizePhone = value => text(value).replace(/[\s-]/g, "");
/** Adds hyphens while a mobile number is being typed. */
export function formatPhone(value) {
  const d = text(value).replace(/\D/g, "").slice(0, 11);
  if (d.length < 4) return d;
  if (d.length < 8) return `${d.slice(0, 3)}-${d.slice(3)}`;
  const middle = d.length === 11 ? 7 : 6;
  return `${d.slice(0, 3)}-${d.slice(3, middle)}-${d.slice(middle)}`;
}

export function emailError(value) {
  const email = normalizeEmail(value);
  if (!email) return "이메일을 입력하세요.";
  if (email.length > 254 || !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) return "이메일 형식을 확인하세요.";
  return "";
}

export function passwordRules(value) {
  const password = text(value), bytes = new TextEncoder().encode(password).length;
  return [
    { label: "8자 이상", met: password.length >= 8 && bytes <= 72 },
    { label: "영문 포함", met: /[A-Za-z]/.test(password) },
    { label: "숫자 포함", met: /[0-9]/.test(password) },
  ];
}

function nameError(value) {
  const name = text(value).trim().normalize("NFC");
  if (!name) return "이름을 입력하세요.";
  if (Array.from(name).length > 80 || /[\u0000-\u001f\u007f]/.test(name)) return "이름을 확인하세요.";
  return "";
}
function birthError(value) {
  const birth = text(value);
  if (!birth) return "생년월일을 입력하세요.";
  const date = new Date(birth + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== birth || birth < "1900-01-01" || birth > new Date().toISOString().slice(0, 10)) return "생년월일을 확인하세요.";
  return "";
}
function passwordError(value) {
  if (!text(value)) return "비밀번호를 입력하세요.";
  if (new TextEncoder().encode(value).length > 72) return "비밀번호가 너무 깁니다.";
  return passwordRules(value).every(r => r.met) ? "" : "8자 이상이며 영문과 숫자를 포함해야 합니다.";
}

/** Returns one message per invalid field; an empty object means the input is valid. */
export function signupErrors(b = {}) {
  const errors = {
    email: emailError(b.email),
    password: passwordError(b.password),
    password_confirm: !text(b.password_confirm) ? "비밀번호를 한 번 더 입력하세요." : b.password !== b.password_confirm ? "비밀번호가 일치하지 않습니다." : "",
    name: nameError(b.name),
    birth_date: birthError(b.birth_date),
    phone: !normalizePhone(b.phone) ? "휴대전화 번호를 입력하세요." : /^01[016789][0-9]{7,8}$/.test(normalizePhone(b.phone)) ? "" : "휴대전화 번호를 확인하세요.",
    agree_terms: b.agree_terms === true ? "" : "이용약관에 동의해야 합니다.",
    agree_privacy: b.agree_privacy === true ? "" : "개인정보 수집·이용에 동의해야 합니다.",
  };
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
}

export function validateSignup(b) {
  const first = Object.values(signupErrors(b ?? {}))[0];
  if (first) throw Error(first);
  return {
    email: normalizeEmail(b.email), password: b.password, name: b.name.trim().normalize("NFC"),
    birth_date: b.birth_date, phone: normalizePhone(b.phone), agree_marketing: b.agree_marketing === true,
  };
}
