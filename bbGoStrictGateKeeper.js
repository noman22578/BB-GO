/**
 * bbGoStrictGateKeeper.js
 * লগইন ও সাইন-আপ ছাড়া প্রবেশ ঠেকানো এবং কড়া হার্ড-লেভেল অথেনটিকেশন গেট
 */

const BBGoStrictGateKeeper = (() => {
  const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000; // ৭২ ঘণ্টা = ৩ দিন
  const MAX_FAILS = 3;

  const KEYS = {
    USERS: "bbgo_strict_users_v1",
    SESSION: "bbgo_strict_session_v1",
    LOCKS: "bbgo_strict_locks_v1",
    AUDIT: "bbgo_strict_audit_v1"
  };

  const DANGEROUS_PATTERNS = [
    /<[^>]*>/,
    /javascript:/i,
    /on\w+\s*=/i,
    /\b(union\s+select|drop\s+table|insert\s+into|delete\s+from|or\s+1\s*=\s*1)\b/i,
    /('|"|;|--|\/\*|\*\/|\\)/,
    /\b(eval|function\s*\(|new\s+Function|document\.cookie|localStorage\.setItem|sessionStorage)\b/i
  ];

  function now() {
    return Date.now();
  }

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (_) {
      return false;
    }
  }

  function writeAudit(eventType, detail, actor = "guest") {
    const list = loadJSON(KEYS.AUDIT, []);
    list.unshift({
      id: "aud_" + now() + "_" + Math.random().toString(36).slice(2, 7),
      eventType,
      detail,
      actor: String(actor || "guest").slice(0, 80),
      ts: now(),
      iso: new Date().toISOString()
    });
    if (list.length > 250) list.length = 250;
    saveJSON(KEYS.AUDIT, list);
  }

  function digest(input) {
    const str = String(input ?? "");
    let a = 0xdeadbeef ^ str.length;
    let b = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      a = Math.imul(a ^ ch, 2654435761);
      b = Math.imul(b ^ ch, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16);
  }

  function hasULtapaltaOrAttackPattern(val) {
    if (val === null || val === undefined) return false;
    const str = String(val);
    return DANGEROUS_PATTERNS.some((rx) => rx.test(str));
  }

  function normalizeEmail(email) {
    return String(email ?? "").trim().toLowerCase();
  }

  function normalizePhone(phone) {
    return String(phone ?? "").trim().replace(/[^\d+]/g, "");
  }

  function isValidStrictEmail(email) {
    return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email);
  }

  function isValidStrictPhone(phone) {
    const digits = phone.replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15;
  }

  function isValidStrictPassword(pw) {
    if (typeof pw !== "string" || pw.length < 8) return false;
    return /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw);
  }

  function formatLeft(ms) {
    const rem = Math.max(0, ms);
    const sec = Math.floor(rem / 1000);
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${d} দিন ${h} ঘণ্টা ${m} মিনিট`;
  }

  function getActiveLock(key) {
    const locks = loadJSON(KEYS.LOCKS, {});
    const item = locks[key];
    if (!item) return null;
    if (item.until && now() >= item.until) {
      delete locks[key];
      saveJSON(KEYS.LOCKS, locks);
      return null;
    }
    return item;
  }

  function applyHardLock(keys, reason, actor) {
    const locks = loadJSON(KEYS.LOCKS, {});
    const until = now() + THREE_DAYS_MS;
    for (const k of keys) {
      if (!k) continue;
      locks[k] = {
        fails: MAX_FAILS,
        until,
        reason,
        lockedAt: now()
      };
    }
    saveJSON(KEYS.LOCKS, locks);
    localStorage.removeItem(KEYS.SESSION);
    writeAudit("HARD_LOCK_3D", `${reason} — ৩ দিনের জন্য লক`, actor);
    return {
      ok: false,
      locked: true,
      lockedUntil: until,
      remainingText: formatLeft(THREE_DAYS_MS),
      message: `কঠোর নিরাপত্তা লক সক্রিয়: ${reason}। ৩ দিন (${formatLeft(THREE_DAYS_MS)}) প্রবেশ ও চেষ্টা বন্ধ রাখা হয়েছে।`
    };
  }

  function recordFailure(keys, reason, actor) {
    const locks = loadJSON(KEYS.LOCKS, {});
    let triggeredLockUntil = 0;

    for (const k of keys) {
      if (!k) continue;
      const existing = locks[k] && (!locks[k].until || now() < locks[k].until)
        ? locks[k]
        : { fails: 0, until: 0 };

      existing.fails = (existing.fails || 0) + 1;
      existing.lastFailAt = now();
      existing.reason = reason;

      if (existing.fails >= MAX_FAILS) {
        existing.until = now() + THREE_DAYS_MS;
        if (existing.until > triggeredLockUntil) triggeredLockUntil = existing.until;
        writeAudit("HARD_LOCK_3D", `${reason} (${existing.fails} বার ভুল)`, actor);
      } else {
        writeAudit("AUTH_FAIL", `${reason} (${existing.fails}/${MAX_FAILS})`, actor);
      }
      locks[k] = existing;
    }

    saveJSON(KEYS.LOCKS, locks);

    if (triggeredLockUntil > 0) {
      localStorage.removeItem(KEYS.SESSION);
      const rem = triggeredLockUntil - now();
      return {
        ok: false,
        locked: true,
        lockedUntil: triggeredLockUntil,
        remainingText: formatLeft(rem),
        message: `পরপর ${MAX_FAILS} বার ভুল বা উল্টাপাল্টা চেষ্টার কারণে ৩ দিন (${formatLeft(rem)}) লগইন ও সাইন-আপ লক করা হয়েছে।`
      };
    }

    const left = Math.max(1, MAX_FAILS - ((locks[keys[0]] && locks[keys[0]].fails) || 1));
    return {
      ok: false,
      locked: false,
      message: `${reason}। আর ${left} বার ভুল করলে ৩ দিনের জন্য কড়া লক হয়ে যাবে।`
    };
  }

  function checkLocks(keys) {
    for (const k of keys) {
      if (!k) continue;
      const item = getActiveLock(k);
      if (item && item.until && now() < item.until) {
        const rem = item.until - now();
        return {
          locked: true,
          lockedUntil: item.until,
          remainingText: formatLeft(rem),
          message: `৩ দিনের কড়া লক চালু আছে। বাকি সময়: ${formatLeft(rem)}।`
        };
      }
    }
    return { locked: false };
  }

  function buildSessionToken(user) {
    const payload = `${user.id}|${user.email}|${user.phone}|${user.passHash}`;
    return digest(payload);
  }

  function issueSession(user) {
    const session = {
      userId: user.id,
      email: user.email,
      phone: user.phone,
      issuedAt: now(),
      expiresAt: now() + 24 * 60 * 60 * 1000,
      sig: buildSessionToken(user)
    };
    saveJSON(KEYS.SESSION, session);
    return session;
  }

  // ১. হার্ড-লেভেল সাইন-আপ
  function strictSignUp({ email, phone, password }) {
    const normEmail = normalizeEmail(email);
    const normPhone = normalizePhone(phone);
    const pw = String(password ?? "");

    if (hasULtapaltaOrAttackPattern(email) || hasULtapaltaOrAttackPattern(phone) || hasULtapaltaOrAttackPattern(pw)) {
      return applyHardLock(
        ["gate_global", normEmail ? `e:${normEmail}` : "", normPhone ? `p:${normPhone}` : ""],
        "সাইন-আপে উল্টাপাল্টা বা বিপজ্জনক ইনপুট পাওয়া গেছে",
        normEmail || normPhone
      );
    }

    const lockState = checkLocks(["gate_global", normEmail ? `e:${normEmail}` : "", normPhone ? `p:${normPhone}` : ""]);
    if (lockState.locked) {
      return { ok: false, locked: true, ...lockState };
    }

    if (!isValidStrictEmail(normEmail)) {
      return recordFailure(["gate_global"], "সঠিক জিমেইল ঠিকানা দিতে হবে", normEmail);
    }
    if (!isValidStrictPhone(normPhone)) {
      return recordFailure(["gate_global"], "সঠিক ফোন নম্বর (১০–১৫ সংখ্যা) দিতে হবে", normPhone);
    }
    if (!isValidStrictPassword(pw)) {
      return recordFailure(
        ["gate_global"],
        "পাসওয়ার্ডে অন্তত ৮ অক্ষর, বড় হাতের অক্ষর, ছোট হাতের অক্ষর, সংখ্যা ও চিহ্ন থাকতে হবে",
        normEmail
      );
    }

    const users = loadJSON(KEYS.USERS, []);
    const passHash = digest("pw::" + normEmail + "::" + pw);

    const alreadyUsed = users.find(
      (u) => u.email === normEmail || u.phone === normPhone || u.passHash === passHash
    );
    if (alreadyUsed) {
      writeAudit("DUPLICATE_BLOCKED", "আগে ব্যবহৃত ইমেইল/ফোন/পাসওয়ার্ড দিয়ে সাইন-আপ চেষ্টা", normEmail);
      return {
        ok: false,
        locked: false,
        message: "এই জিমেইল, ফোন নম্বর বা পাসওয়ার্ড আগে থেকেই ব্যবহৃত হয়েছে। নতুন ইউনিক তথ্য দিন।"
      };
    }

    const user = {
      id: "u_" + now() + "_" + Math.random().toString(36).slice(2, 8),
      email: normEmail,
      phone: normPhone,
      passHash,
      createdAt: now()
    };

    users.push(user);
    saveJSON(KEYS.USERS, users);
    issueSession(user);
    writeAudit("SIGNUP_OK", "কঠোর যাচাই শেষে অ্যাকাউন্ট তৈরি ও লগইন হয়েছে", normEmail);

    return {
      ok: true,
      message: "সাইন-আপ সফল হয়েছে এবং সেশন সক্রিয় রয়েছে।",
      user: { id: user.id, email: user.email, phone: user.phone }
    };
  }

  // ২. হার্ড-লেভেল লগইন (ইমেইল + ফোন + পাসওয়ার্ড হুবহু মিলতেই হবে)
  function strictLogin({ email, phone, password }) {
    const normEmail = normalizeEmail(email);
    const normPhone = normalizePhone(phone);
    const pw = String(password ?? "");

    if (hasULtapaltaOrAttackPattern(email) || hasULtapaltaOrAttackPattern(phone) || hasULtapaltaOrAttackPattern(pw)) {
      return applyHardLock(
        ["gate_global", normEmail ? `e:${normEmail}` : "", normPhone ? `p:${normPhone}` : ""],
        "লগইনে উল্টাপাল্টা বা বিপজ্জনক ইনপুট পাওয়া গেছে",
        normEmail || normPhone
      );
    }

    const lockKeys = ["gate_global", normEmail ? `e:${normEmail}` : "", normPhone ? `p:${normPhone}` : ""];
    const lockState = checkLocks(lockKeys);
    if (lockState.locked) {
      return { ok: false, locked: true, ...lockState };
    }

    if (!normEmail || !normPhone || !pw) {
      return recordFailure(lockKeys, "জিমেইল, ফোন নম্বর ও পাসওয়ার্ড তিনটিই বাধ্যতামূলক", normEmail || normPhone);
    }

    const users = loadJSON(KEYS.USERS, []);
    const passHash = digest("pw::" + normEmail + "::" + pw);

    const matched = users.find(
      (u) => u.email === normEmail && u.phone === normPhone && u.passHash === passHash
    );

    if (!matched) {
      return recordFailure(lockKeys, "লগইন তথ্য মেলেনি", `${normEmail}|${normPhone}`);
    }

    issueSession(matched);
    writeAudit("LOGIN_OK", "কঠোর লগইন সফল হয়েছে", normEmail);

    return {
      ok: true,
      message: "লগইন সফল হয়েছে।",
      user: { id: matched.id, email: matched.email, phone: matched.phone }
    };
  }

  // ৩. সক্রিয় সেশন যাচাই (লগইন বা সাইন-আপ ছাড়া বা টেম্পারড সেশন আটকাবে)
  function verifyActiveSession() {
    const lockState = checkLocks(["gate_global"]);
    if (lockState.locked) {
      return { valid: false, locked: true, message: lockState.message };
    }

    const session = loadJSON(KEYS.SESSION, null);
    if (!session || typeof session !== "object") {
      return { valid: false, locked: false, message: "লগইন বা সাইন-আপ ছাড়া প্রবেশ অনুমোদিত নয়।" };
    }

    if (!session.expiresAt || now() > session.expiresAt) {
      localStorage.removeItem(KEYS.SESSION);
      return { valid: false, locked: false, message: "সেশনের মেয়াদ শেষ হয়েছে। আবার লগইন করুন।" };
    }

    const users = loadJSON(KEYS.USERS, []);
    const user = users.find(
      (u) => u.id === session.userId && u.email === session.email && u.phone === session.phone
    );

    if (!user || session.sig !== buildSessionToken(user)) {
      return applyHardLock(
        ["gate_global", session.email ? `e:${session.email}` : ""],
        "সেশন তথ্য বিকৃত বা অবৈধভাবে পরিবর্তন করার চেষ্টা ধরা পড়েছে",
        session.email || "tampered"
      );
    }

    return {
      valid: true,
      locked: false,
      user: { id: user.id, email: user.email, phone: user.phone }
    };
  }

  // ৪. পেজ বা কনটেইনারে ঢোকার কড়া গেট (লগইন/সাইন-আপ ছাড়া ভেতরের কন্টেন্ট লুকাবে)
  function enforceGateOnElement(protectedElement, onBlockedCallback) {
    const check = verifyActiveSession();
    if (check.valid) {
      if (protectedElement) protectedElement.style.display = "";
      return check;
    }

    if (protectedElement) {
      protectedElement.style.display = "none";
    }
    if (typeof onBlockedCallback === "function") {
      onBlockedCallback(check);
    }
    return check;
  }

  // ৫. লগআউট
  function strictLogout() {
    const session = loadJSON(KEYS.SESSION, null);
    localStorage.removeItem(KEYS.SESSION);
    writeAudit("LOGOUT_OK", "সেশন বন্ধ করে লগআউট সম্পন্ন হয়েছে", session?.email || "guest");
    return {
      ok: true,
      message: "আপনি নিরাপদে লগআউট হয়েছেন।"
    };
  }

  return {
    strictSignUp,
    strictLogin,
    verifyActiveSession,
    enforceGateOnElement,
    strictLogout,
    THREE_DAYS_MS
  };
})();

if (typeof window !== "undefined") {
  window.BBGoStrictGateKeeper = BBGoStrictGateKeeper;
}
