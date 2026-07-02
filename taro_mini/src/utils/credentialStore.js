// src/utils/credentialStore.js
// 「记住密码」本地凭据存储。
//
// 合规要点：隐私政策承诺「密码经过加密处理后存储，不以明文形式保存」，故这里对密码做
// AES-CBC 加密后再落盘（学号不敏感，明文存）。
//
// ⚠ 安全边界：小程序没有安全密钥库，加密密钥只能内置在代码里，属于「混淆级」防护——
//   能挡住随手翻 Storage / 手机备份，但无法抵御对小程序包的逆向。切勿据此认为绝对安全。
import Taro from "@tarojs/taro";
import CryptoJS from "crypto-js";

const STORAGE_KEY = "remember_creds_v1";

// 与 casEncrypt 一致的随机串字符集（避免出现分隔符 ':'）
const CHARS = "ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678";
// 本地混淆密钥：SHA256 取前 32 字节 → AES-256
const KEY = CryptoJS.enc.Utf8.parse(
  CryptoJS.SHA256("mimini-kexu::local-cred::v1").toString().slice(0, 32),
);

function randomStr(len) {
  let s = "";
  for (let i = 0; i < len; i++) s += CHARS.charAt(Math.floor(Math.random() * CHARS.length));
  return s;
}

// 加密：返回 "iv:base64密文"（iv 为 16 位随机串，不含 ':'）
function enc(plain) {
  const ivStr = randomStr(16);
  const iv = CryptoJS.enc.Utf8.parse(ivStr);
  const ct = CryptoJS.AES.encrypt(String(plain), KEY, {
    iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  }).toString();
  return `${ivStr}:${ct}`;
}

function dec(payload) {
  try {
    const str = String(payload);
    const i = str.indexOf(":");
    if (i < 0) return "";
    const iv = CryptoJS.enc.Utf8.parse(str.slice(0, i));
    const bytes = CryptoJS.AES.decrypt(str.slice(i + 1), KEY, {
      iv,
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7,
    });
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch (_) {
    return "";
  }
}

/** 保存记住的凭据（密码加密后落盘） */
export function saveCredentials(stuId, password) {
  try {
    Taro.setStorageSync(STORAGE_KEY, {
      stuId: String(stuId || ""),
      pwd: enc(password || ""),
      remember: true,
    });
  } catch (_) {
    // 存储失败不影响主流程
  }
}

/** 读取记住的凭据；无 / 解密失败返回 null */
export function loadCredentials() {
  try {
    const data = Taro.getStorageSync(STORAGE_KEY);
    if (!data || !data.remember) return null;
    const password = dec(data.pwd);
    if (!data.stuId || !password) return null;
    return { stuId: data.stuId, password, remember: true };
  } catch (_) {
    return null;
  }
}

/** 清除记住的凭据 */
export function clearCredentials() {
  try {
    Taro.removeStorageSync(STORAGE_KEY);
  } catch (_) {
    // ignore
  }
}

/**
 * 读取原始存储对象（不解密）。用于在 clearStorage 前后「保护」凭据：
 * 登录起手/失败重来会清空整个 Storage，需先 peek 再 restore，避免误删记住的密码。
 */
export function peekRawCredentials() {
  try {
    return Taro.getStorageSync(STORAGE_KEY) || null;
  } catch (_) {
    return null;
  }
}

/** 把 peekRawCredentials 取出的原始对象原样写回 */
export function restoreRawCredentials(raw) {
  if (!raw) return;
  try {
    Taro.setStorageSync(STORAGE_KEY, raw);
  } catch (_) {
    // ignore
  }
}
