// Login IDs, signup validation and password hashing (Web Crypto, browser and Node).
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
const randomHex = size => hex(globalThis.crypto.getRandomValues(new Uint8Array(size)));

export const newLoginId = () => "rw-" + randomHex(10);
export const newSalt = () => randomHex(16);

export function validateLoginId(loginId) {
  if (typeof loginId !== "string" || !/^rw-[0-9a-f]{20}$/.test(loginId)) throw Error("로그인 ID를 확인하세요.");
  return loginId;
}

export async function hashPassword(password, salt) {
  const key = await globalThis.crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await globalThis.crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
  return hex(new Uint8Array(bits));
}

export function validateSignup(b) {
  if (!b || typeof b !== "object" || typeof b.name !== "string" || typeof b.birth_date !== "string" || typeof b.phone_last4 !== "string" || typeof b.password !== "string") throw Error("입력값을 확인하세요.");
  const name = b.name.trim().normalize("NFC");
  if (!name || Array.from(name).length > 80 || /[\u0000-\u001f\u007f]/.test(name)) throw Error("이름을 확인하세요.");
  const date = new Date(b.birth_date + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.birth_date) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== b.birth_date || b.birth_date < "1900-01-01" || b.birth_date > new Date().toISOString().slice(0, 10)) throw Error("생년월일을 확인하세요.");
  if (!/^[0-9]{4}$/.test(b.phone_last4)) throw Error("휴대전화 뒤 4자리를 숫자로 입력하세요.");
  const bytes = new TextEncoder().encode(b.password).length;
  if (bytes < 8 || bytes > 72) throw Error("비밀번호는 8~72바이트로 입력하세요.");
  if (b.password !== b.password_confirm) throw Error("비밀번호 확인이 일치하지 않습니다.");
  if (b.consent !== true) throw Error("개인정보 처리 안내에 동의해야 합니다.");
  return { name, birth_date: b.birth_date, phone_last4: b.phone_last4, password: b.password };
}
