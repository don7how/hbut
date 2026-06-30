// casEncrypt.js —— 统一身份认证(金智 authserver) 密码加密
// 规则与官方前端一致：明文 = 随机64字符 + 密码；AES-CBC/PKCS7，key=pwdEncryptSalt，iv=随机16字符；输出 base64。
// （已用我们的 Java 版本验证过此方案能成功登录）
import CryptoJS from "crypto-js";

const CHARS = "ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678";

function randomStr(len) {
  let s = "";
  for (let i = 0; i < len; i++) s += CHARS.charAt(Math.floor(Math.random() * CHARS.length));
  return s;
}

/**
 * @param {string} password 明文密码
 * @param {string} salt      登录页里的 pwdEncryptSalt（16 位）
 * @returns {string} base64 密文；salt 为空时原样返回
 */
export function encryptCasPassword(password, salt) {
  if (!salt) return password;
  const key = CryptoJS.enc.Utf8.parse(salt);
  const iv = CryptoJS.enc.Utf8.parse(randomStr(16));
  const encrypted = CryptoJS.AES.encrypt(
    CryptoJS.enc.Utf8.parse(randomStr(64) + password),
    key,
    { iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }
  );
  return encrypted.toString(); // base64
}

export default encryptCasPassword;
