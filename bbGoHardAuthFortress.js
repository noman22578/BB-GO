/**
 * bbGoHardAuthFortress.js
 * কড়া সাইন-আপ, লগইন, লগআউট ও ৩ দিনের (৭২ ঘণ্টা) ব্লক/লক সিস্টেম
 */

const BBGoHardAuthFortress = (() => {
  const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000; // ৭২ ঘণ্টা = ৩ দিন
  const MAX_FAILED_ATTEMPTS = 3; // পরপর ৩ বার ভুল করলে ৩ দিনের লক

  const STORAGE_KEYS = {
    USERS: "bbgo_hard_users_v1",
    LOCKOUTS: "bbgo_hard_lockouts_v1",
    SESSION: "bbgo_hard_session_v1",
    SECURITY_LOGS: "bbgo_hard_security_logs_v1"
  };

  // সন্দেহজনক / ইনজেকশন / স্ক্রিপ্ট বা হ্যাকার-ধরনের প্যাটার্ন
  const SUSPICIOUS_PATTERNS = [
    /<script/i,
    /<\/script>/i,
    /javascript:/i,
    /onerror\s*=/i,
    /onload\s*=/i,
    /union\s+select/i,
    /drop\s+table/i,
    /or\s+1\s*=\s*1/i,
    /'\s*or\s*'/i,
    /--/,
    /\b(eval|function\s*\(|document\.cookie|localStorage\.clear)\b/i
  ];

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function nowMs() {
    return Date.now();
  }

  function recordSecurityEvent(type, detail, identifier = "unknown") {
    const logs = readJSON(STORAGE_KEYS.SECURITY_LOGS, []);
    logs.unshift({
      id: "sec_" + nowMs() + "_" + Math.random().toString(36).slice(2, 7),
      type,
      detail,
      identifier: String(identifier || "unknown").slice(0, 80),
      at: new Date().toISOString(),
      ts: nowMs()
    });
    if (logs.length > 200) logs.length = 200;
    writeJSON(STORAGE_KEYS.SECURITY_LOGS, logs);
  }

  function hasSuspiciousInput(input) {
    if (typeof input !== "string") return false;
    return SUSPICIOUS_PATTERNS.some((rx) => rx.test(input));
  }

  function cleanText(value) {
    return String(value ?? "").trim();
  }

  function normalizeEmail(email) {
    return cleanText(email).toLowerCase();
  }

  function normalizePhone(phone) {
    return cleanText(phone).replace(/[^\d+]/g, "");
  }

  // পাসওয়ার্ডের জন্য দ্রুত deterministic hash (ব্রাউজারের ভেতর সরাসরি plain text না রাখতে)
  function hashCredential(text) {
    const str = String(text);
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      h1 ^= code;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= code + i;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
  }

  function formatRemainingTime(remainingMs) {
    const safeMs = Math.max(0, remainingMs);
    const totalSeconds = Math.floor(safeMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    return `${days} দিন ${hours} ঘণ্টা ${minutes} মিনিট`;
  }

  function getLockRecord(key) {
    const lockouts = readJSON(STORAGE_KEYS.LOCKOUTS, {});
    const entry = lockouts[key];
    if (!entry) return null;

    if (entry.lockedUntil && nowMs() >= entry.lockedUntil) {
      delete lockouts[key];
      writeJSON(STORAGE_KEYS.LOCKOUTS, lockouts);
      return null;
    }
    return entry;
  }

  function lockForThreeDays(key, reason, identifier) {
    const lockouts = readJSON(STORAGE_KEYS.LOCKOUTS, {});
    const lockedUntil = nowMs() + THREE_DAYS_MS;
    lockouts[key] = {
      failedCount: MAX_FAILED_ATTEMPTS,
      lockedUntil,
      lockedAt: nowMs(),
      reason
    };
    writeJSON(STORAGE_KEYS.LOCKOUTS, lockouts);
    recordSecurityEvent("THREE_DAY_LOCK", `${reason} — ৩ দিনের জন্য লক করা হয়েছে।`, identifier);
    return {
      ok: false,
      locked: true,
      lockedUntil,
      remainingText: formatRemainingTime(THREE_DAYS_MS),
      message: `কড়া নিরাপত্তা সক্রিয়: ${reason}। অ্যাকাউন্ট/ডিভাইস ৩ দিন (${formatRemainingTime(THREE_DAYS_MS)}) বন্ধ রাখা হয়েছে।`
    };
  }

  function registerFailedAttempt(keys, reason, identifier) {
    const lockouts = readJSON(STORAGE_KEYS.LOCKOUTS, {});
    let maxLockedUntil = 0;

    for (const key of keys) {
      if (!key) continue;
      const current = lockouts[key] && (!lockouts[key].lockedUntil || nowMs() < lockouts[key].lockedUntil)
        ? lockouts[key]
        : { failedCount: 0, lockedUntil: 0 };

      current.failedCount = (current.failedCount || 0) + 1;
      current.lastFailedAt = nowMs();
      current.reason = reason;

      if (current.failedCount >= MAX_FAILED_ATTEMPTS) {
        current.lockedUntil = nowMs() + THREE_DAYS_MS;
        if (current.lockedUntil > maxLockedUntil) {
          maxLockedUntil = current.lockedUntil;
        }
        recordSecurityEvent("THREE_DAY_LOCK", `${reason} (${current.failedCount} বার ব্যর্থ)`, identifier);
      } else {
        recordSecurityEvent("FAILED_AUTH", `${reason} (${current.failedCount}/${MAX_FAILED_ATTEMPTS})`, identifier);
      }

      lockouts[key] = current;
    }

    writeJSON(STORAGE_KEYS.LOCKOUTS, lockouts);

    if (maxLockedUntil > 0) {
      const rem = maxLockedUntil - nowMs();
      return {
        ok: false,
        locked: true,
        lockedUntil: maxLockedUntil,
        remainingText: formatRemainingTime(rem),
        message: `পরপর ${MAX_FAILED_ATTEMPTS} বার ভুল/অবৈধ চেষ্টার কারণে ৩ দিন (${formatRemainingTime(rem)}) লগইন ও সাইন-আপ সাময়িকভাবে বন্ধ করা হয়েছে।`
      };
    }

    const left = Math.max(1, MAX_FAILED_ATTEMPTS - ((lockouts[keys[0]] && lockouts[keys[0]].failedCount) || 1));
    return {
      ok: false,
      locked: false,
      message: `${reason}। আর ${left} বার ভুল করলে ৩ দিনের জন্য সাময়িকভাবে বন্ধ হয়ে যাবে।`
    };
  }

  function clearLockKeys(keys) {
    const lockouts = readJSON(STORAGE_KEYS.LOCKOUTS, {});
    let changed = false;
    for (const key of keys) {
      if (key && lockouts[key]) {
        delete lockouts[key];
        changed = true;
      }
    }
    if (changed) writeJSON(STORAGE_KEYS.LOCKOUTS, lockouts);
  }

  function checkAnyLock(keys) {
    for (const key of keys) {
      if (!key) continue;
      const entry = getLockRecord(key);
      if (entry && entry.lockedUntil && nowMs() < entry.lockedUntil) {
        const rem = entry.lockedUntil - nowMs();
        return {
          locked: true,
          lockedUntil: entry.lockedUntil,
          remainingText: formatRemainingTime(rem),
          message: `এই তথ্য বা সেশনে ৩ দিনের কড়া লক সক্রিয় রয়েছে। বাকি সময়: ${formatRemainingTime(rem)}।`
        };
      }
    }
    return { locked: false };
  }

  function validateStrongPassword(password) {
    if (typeof password !== "string" || password.length < 8) {
      return { valid: false, message: "পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।" };
    }
    const hasLetter = /[A-Za-z]/.test(password);
    const hasNumber = /\d/.test(password);
    const hasSymbol = /[^A-Za-z0-9]/.test(password);
    if (!hasLetter || !hasNumber || !hasSymbol) {
      return {
        valid: false,
        message: "শক্তিশালী পাসওয়ার্ডে অন্তত একটি বড়/ছোট হাতের অক্ষর, একটি সংখ্যা এবং একটি চিহ্ন (@, #, !, $ ইত্যাদি) থাকতে হবে।"
      };
    }
    return { valid: true };
  }

  function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  }

  function validatePhone(phone) {
    const digitsOnly = phone.replace(/\D/g, "");
    return digitsOnly.length >= 10 && digitsOnly.length <= 15;
  }

  // ১. কঠোর সাইন-আপ
  function signUp({ email, phone, password }) {
    const normEmail = normalizeEmail(email);
    const normPhone = normalizePhone(phone);
    const rawPass = String(password ?? "");

    if (hasSuspiciousInput(email) || hasSuspiciousInput(phone) || hasSuspiciousInput(rawPass)) {
      return lockForThreeDays(
        `threat:${normEmail || normPhone || "session"}`,
        "সন্দেহজনক কোড বা হ্যাকার-ধরনের ইনপুট সনাক্ত হয়েছে",
        normEmail || normPhone
      );
    }

    const lockCheck = checkAnyLock([
      "global_session",
      normEmail ? `email:${normEmail}` : "",
      normPhone ? `phone:${normPhone}` : "",
      `threat:${normEmail || normPhone || "session"}`
    ]);
    if (lockCheck.locked) {
      return { ok: false, locked: true, ...lockCheck };
    }

    if (!validateEmail(normEmail)) {
      return registerFailedAttempt(["global_session"], "সঠিক জিমেইল ঠিকানা দিন", normEmail);
    }
    if (!validatePhone(normPhone)) {
      return registerFailedAttempt(["global_session"], "সঠিক ফোন নম্বর দিন (১০ থেকে ১৫ সংখ্যা)", normPhone);
    }

    const passCheck = validateStrongPassword(rawPass);
    if (!passCheck.valid) {
      return registerFailedAttempt(["global_session"], passCheck.message, normEmail);
    }

    const users = readJSON(STORAGE_KEYS.USERS, []);
    const passHash = hashCredential(rawPass);

    // আগে ব্যবহৃত জিমেইল, ফোন নম্বর বা পাসওয়ার্ড দিয়ে নতুন অ্যাকাউন্ট আটকাবে
    const duplicate = users.find(
      (u) => u.email === normEmail || u.phone === normPhone || u.passHash === passHash
    );
    if (duplicate) {
      recordSecurityEvent("DUPLICATE_SIGNUP", "আগে ব্যবহৃত তথ্য দিয়ে সাইন-আপ চেষ্টা", normEmail);
      return {
        ok: false,
        locked: false,
        message: "এই জিমেইল, ফোন নম্বর বা পাসওয়ার্ডটি আগে থেকেই ব্যবহৃত হয়েছে। আলাদা নতুন তথ্য দিন।"
      };
    }

    const newUser = {
      id: "usr_" + nowMs() + "_" + Math.random().toString(36).slice(2, 8),
      email: normEmail,
      phone: normPhone,
      passHash,
      createdAt: new Date().toISOString()
    };

    users.push(newUser);
    writeJSON(STORAGE_KEYS.USERS, users);

    const session = {
      userId: newUser.id,
      email: newUser.email,
      phone: newUser.phone,
      verifiedAt: new Date().toISOString(),
      token: hashCredential(newUser.id + ":" + nowMs())
    };
    writeJSON(STORAGE_KEYS.SESSION, session);
    clearLockKeys(["global_session", `email:${normEmail}`, `phone:${normPhone}`]);
    recordSecurityEvent("SIGNUP_SUCCESS", "নতুন অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে", normEmail);

    return {
      ok: true,
      message: "কঠোর যাচাই শেষে নতুন অ্যাকাউন্ট সফলভাবে তৈরি ও লগইন হয়েছে।",
      user: { id: newUser.id, email: newUser.email, phone: newUser.phone }
    };
  }

  // ২. কঠোর লগইন (ইমেইল + ফোন + পাসওয়ার্ড হুবহু মিলতে হবে)
  function login({ email, phone, password }) {
    const normEmail = normalizeEmail(email);
    const normPhone = normalizePhone(phone);
    const rawPass = String(password ?? "");

    if (hasSuspiciousInput(email) || hasSuspiciousInput(phone) || hasSuspiciousInput(rawPass)) {
      return lockForThreeDays(
        `threat:${normEmail || normPhone || "session"}`,
        "সন্দেহজনক ইনপুট বা অননুমোদিত প্রবেশের চেষ্টা ধরা পড়েছে",
        normEmail || normPhone
      );
    }

    const lockKeys = [
      "global_session",
      normEmail ? `email:${normEmail}` : "",
      normPhone ? `phone:${normPhone}` : "",
      `threat:${normEmail || normPhone || "session"}`
    ];

    const lockCheck = checkAnyLock(lockKeys);
    if (lockCheck.locked) {
      return { ok: false, locked: true, ...lockCheck };
    }

    if (!normEmail || !normPhone || !rawPass) {
      return registerFailedAttempt(lockKeys, "জিমেইল, ফোন নম্বর ও পাসওয়ার্ড—সবগুলো ঘর পূরণ করুন", normEmail || normPhone);
    }

    const users = readJSON(STORAGE_KEYS.USERS, []);
    const passHash = hashCredential(rawPass);

    const matchedUser = users.find(
      (u) => u.email === normEmail && u.phone === normPhone && u.passHash === passHash
    );

    if (!matchedUser) {
      return registerFailedAttempt(
        lockKeys,
        "জিমেইল, ফোন নম্বর বা পাসওয়ার্ড মেলেনি",
        `${normEmail} | ${normPhone}`
      );
    }

    const session = {
      userId: matchedUser.id,
      email: matchedUser.email,
      phone: matchedUser.phone,
      verifiedAt: new Date().toISOString(),
      token: hashCredential(matchedUser.id + ":" + nowMs())
    };
    writeJSON(STORAGE_KEYS.SESSION, session);
    clearLockKeys(lockKeys);
    recordSecurityEvent("LOGIN_SUCCESS", "সফলভাবে লগইন সম্পন্ন হয়েছে", normEmail);

    return {
      ok: true,
      message: "লগইন সফল হয়েছে।",
      user: { id: matchedUser.id, email: matchedUser.email, phone: matchedUser.phone }
    };
  }

  // ৩. লগআউট
  function logout() {
    const current = readJSON(STORAGE_KEYS.SESSION, null);
    localStorage.removeItem(STORAGE_KEYS.SESSION);
    recordSecurityEvent("LOGOUT", "ব্যবহারকারী লগআউট করেছেন", current?.email || "unknown");
    return {
      ok: true,
      message: "আপনি নিরাপদে লগআউট হয়েছেন।"
    };
  }

  function getActiveSession() {
    return readJSON(STORAGE_KEYS.SESSION, null);
  }

  function getSecurityLogs() {
    return readJSON(STORAGE_KEYS.SECURITY_LOGS, []);
  }

  return {
    signUp,
    login,
    logout,
    getActiveSession,
    getSecurityLogs,
    THREE_DAYS_MS
  };
})();

if (typeof window !== "undefined") {
  window.BBGoHardAuthFortress = BBGoHardAuthFortress;
}
