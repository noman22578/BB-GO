// BB Go - সাইন-আপ ও লগইন ভ্যালিডেশন, নির্দিষ্ট ফিল্ড অনুযায়ী ত্রুটি বার্তা, ১৭ বার ব্যর্থতায় ৩ দিনের লক, Verified টিক ও স্প্ল্যাশ -> হোম ফ্লো
export const BB_GO_SIGNUP_AND_LOGIN_GUARD = {
  limits: {
    maxAttemptsBeforeLock: 17,
    lockDurationDays: 3,
    lockDurationMs: 3 * 24 * 60 * 60 * 1000
  },

  flowConfig: {
    verifiedBadgeStyle: {
      showCheckmark: true,
      label: "Verified",
      theme: "dark_or_light_badge"
    },
    splashBeforeHome: {
      enabled: true,
      backgroundColor: "#000000",
      blockCapCutLogo: true,
      nextScreen: "main_home_dashboard"
    }
  },

  // অপ্রয়োজনীয় বাড়তি গ্যাপ ছাড়া আসল মান যাচাই
  normalizeStrict(val) {
    return String(val ?? "").trim();
  },

  // লক চালু আছে কি না এবং ৩ দিন শেষ হয়েছে কি না যাচাই
  checkLockStatus(lockEntry, nowMs = Date.now()) {
    if (!lockEntry || !lockEntry.lockedUntil) {
      return { locked: false, remainingMs: 0, remainingDays: 0 };
    }

    if (nowMs >= lockEntry.lockedUntil) {
      // ৩ দিন পূর্ণ হলে লক স্বয়ংক্রিয়ভাবে খুলে যাবে ও কাউন্ট রিসেট হবে
      lockEntry.failedAttempts = 0;
      lockEntry.lockedUntil = null;
      return { locked: false, remainingMs: 0, remainingDays: 0 };
    }

    const remainingMs = lockEntry.lockedUntil - nowMs;
    const remainingDays = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
    return {
      locked: true,
      remainingMs,
      remainingDays,
      reason: `টানা ১৭ বার ভুল চেষ্টার কারণে ৩ দিনের জন্য সাময়িকভাবে বন্ধ রাখা হয়েছে (বাকি প্রায় ${remainingDays} দিন)`
    };
  },

  // ব্যর্থ চেষ্টা গণনা করে ১৭ বারে পৌঁছালে ৩ দিনের লক কার্যকর করা
  registerFailedAttempt(lockMap, key, nowMs = Date.now()) {
    const cleanKey = String(key || "anonymous").toLowerCase();
    lockMap[cleanKey] = lockMap[cleanKey] || {
      failedAttempts: 0,
      lockedUntil: null
    };

    const entry = lockMap[cleanKey];
    const currentLock = this.checkLockStatus(entry, nowMs);
    if (currentLock.locked) {
      return {
        lockedNow: true,
        failedAttempts: entry.failedAttempts,
        remainingDays: currentLock.remainingDays,
        reason: currentLock.reason
      };
    }

    entry.failedAttempts += 1;
    if (entry.failedAttempts >= this.limits.maxAttemptsBeforeLock) {
      entry.lockedUntil = nowMs + this.limits.lockDurationMs;
      return {
        lockedNow: true,
        failedAttempts: entry.failedAttempts,
        remainingDays: this.limits.lockDurationDays,
        reason: "টানা ১৭ বার ভুল দেওয়ায় ৩ দিনের জন্য সাময়িকভাবে বন্ধ করা হয়েছে; ৩ দিন পর আবার চেষ্টা করতে পারবেন"
      };
    }

    return {
      lockedNow: false,
      failedAttempts: entry.failedAttempts,
      attemptsLeftBeforeLock: this.limits.maxAttemptsBeforeLock - entry.failedAttempts
    };
  },

  // সাইন-আপ (Sign Up): সব নতুন হলে Verified + ওয়াটারমার্ক ভিডিও প্লে -> Home; পুরোনো থাকলে ঠিক সেই ফিল্ডের বার্তা
  handleSignUp(state, { email, phone, password }, nowMs = Date.now()) {
    state.accounts = state.accounts || [];
    state.usedEmails = state.usedEmails || {};
    state.usedPhones = state.usedPhones || {};
    state.usedPasswords = state.usedPasswords || {};
    state.signupLocks = state.signupLocks || {};

    const cleanEmail = this.normalizeStrict(email).toLowerCase();
    const cleanPhone = this.normalizeStrict(phone);
    const cleanPassword = this.normalizeStrict(password);

    const lockKey = cleanEmail || cleanPhone || "signup_guest";
    const lockCheck = this.checkLockStatus(state.signupLocks[lockKey], nowMs);
    if (lockCheck.locked) {
      return {
        ok: false,
        stage: "signup_locked_3_days",
        reason: lockCheck.reason,
        remainingDays: lockCheck.remainingDays
      };
    }

    if (!cleanEmail || !cleanPhone || !cleanPassword) {
      const failInfo = this.registerFailedAttempt(state.signupLocks, lockKey, nowMs);
      return {
        ok: false,
        stage: "signup_incomplete_fields",
        reason: "নতুন অ্যাকাউন্ট খুলতে জিমেইল, ফোন নম্বর এবং পাসওয়ার্ড—সবগুলোই দিতে হবে",
        lockInfo: failInfo
      };
    }

    const emailExists = Boolean(state.usedEmails[cleanEmail]);
    const phoneExists = Boolean(state.usedPhones[cleanPhone]);
    const passwordExists = Boolean(state.usedPasswords[cleanPassword]);

    if (emailExists || phoneExists || passwordExists) {
      const failInfo = this.registerFailedAttempt(state.signupLocks, lockKey, nowMs);
      const duplicateFields = [];
      let specificMessage = "";

      if (emailExists) duplicateFields.push("email");
      if (phoneExists) duplicateFields.push("phone");
      if (passwordExists) duplicateFields.push("password");

      if (emailExists && !phoneExists && !passwordExists) {
        specificMessage =
          "এই জিমেইল দিয়ে আগে অ্যাকাউন্ট খোলা হয়েছে; এই জিমেইল গ্রহণ করা যাবে না, নতুন জিমেইল দিন";
      } else if (phoneExists && !emailExists && !passwordExists) {
        specificMessage =
          "এই ফোন নম্বর দিয়ে আগে অ্যাকাউন্ট খোলা হয়েছে; এই নম্বর দিয়ে খোলা যাবে না, নতুন নম্বর দিন";
      } else if (passwordExists && !emailExists && !phoneExists) {
        specificMessage =
          "এই পাসওয়ার্ড দিয়ে আগে অ্যাকাউন্ট খোলা হয়েছে; এই পাসওয়ার্ড গ্রহণযোগ্য নয়, নতুন পাসওয়ার্ড দিন";
      } else {
        specificMessage =
          "দেওয়া জিমেইল, নম্বর বা পাসওয়ার্ডের মধ্যে আগে ব্যবহৃত তথ্য রয়েছে; সাইন-আপ করতে সবকিছু একদম নতুন হতে হবে";
      }

      return {
        ok: false,
        stage: "signup_rejected_existing",
        duplicateFields,
        reason: specificMessage,
        lockInfo: failInfo
      };
    }

    // সফলভাবে সব নতুন তথ্য দিয়ে অ্যাকাউন্ট তৈরি
    const newUser = {
      id: `usr_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
      email: cleanEmail,
      phone: cleanPhone,
      password: cleanPassword,
      createdAt: nowMs
    };

    state.accounts.push(newUser);
    state.usedEmails[cleanEmail] = newUser.id;
    state.usedPhones[cleanPhone] = newUser.id;
    state.usedPasswords[cleanPassword] = newUser.id;

    if (state.signupLocks[lockKey]) {
      state.signupLocks[lockKey].failedAttempts = 0;
      state.signupLocks[lockKey].lockedUntil = null;
    }

    const activeWatermarkVideo = state.adminWatermarkVideo || "assets/bb-go-logo.png";

    return {
      ok: true,
      stage: "signup_verified_then_splash_to_home",
      verified: {
        badge: true,
        checkmark: true,
        text: "Verified"
      },
      user: {
        id: newUser.id,
        email: newUser.email,
        phone: newUser.phone
      },
      nextFlow: {
        backgroundColor: this.flowConfig.splashBeforeHome.backgroundColor,
        playWatermarkVideo: activeWatermarkVideo,
        blockCapCutLogo: true,
        afterVideoGoTo: this.flowConfig.splashBeforeHome.nextScreen
      }
    };
  },

  // লগইন (Login): হুবহু মিললে Verified + ওয়াটারমার্ক ভিডিও প্লে -> Home; ভুল হলে ঠিক কী ভুল তা স্পষ্ট বার্তা
  handleLogin(state, { email, phone, password }, nowMs = Date.now()) {
    state.accounts = state.accounts || [];
    state.loginLocks = state.loginLocks || {};

    const cleanEmail = this.normalizeStrict(email).toLowerCase();
    const cleanPhone = this.normalizeStrict(phone);
    const cleanPassword = this.normalizeStrict(password);

    const lockKey = cleanEmail || cleanPhone || "login_guest";
    const lockCheck = this.checkLockStatus(state.loginLocks[lockKey], nowMs);
    if (lockCheck.locked) {
      return {
        ok: false,
        stage: "login_locked_3_days",
        reason: lockCheck.reason,
        remainingDays: lockCheck.remainingDays
      };
    }

    const matchedAccount = state.accounts.find(
      (acc) => acc.email === cleanEmail && acc.phone === cleanPhone && acc.password === cleanPassword
    );

    if (!matchedAccount) {
      const failInfo = this.registerFailedAttempt(state.loginLocks, lockKey, nowMs);
      const byEmail = state.accounts.find((acc) => acc.email === cleanEmail);
      const byPhone = state.accounts.find((acc) => acc.phone === cleanPhone);

      const wrongParts = [];
      if (!byEmail) wrongParts.push("email");
      if (!byPhone) wrongParts.push("phone");

      const referenceAccount = byEmail || byPhone || null;
      if (referenceAccount && referenceAccount.password !== cleanPassword) {
        wrongParts.push("password");
      }

      let specificError = "লগইন তথ্য মেলেনি; সঠিক জিমেইল, ফোন নম্বর এবং পাসওয়ার্ড দিন";
      if (wrongParts.length === 1 && wrongParts[0] === "phone") {
        specificError = "ফোন নম্বর ভুল হয়েছে; সঠিক ফোন নম্বর দিন";
      } else if (wrongParts.length === 1 && wrongParts[0] === "email") {
        specificError = "জিমেইল ভুল হয়েছে; সঠিক জিমেইল দিন";
      } else if (wrongParts.length === 1 && wrongParts[0] === "password") {
        specificError = "পাসওয়ার্ড ভুল হয়েছে; সঠিক পাসওয়ার্ড দিন";
      } else if (wrongParts.length > 1) {
        specificError = "একাধিক তথ্য (জিমেইল, নম্বর বা পাসওয়ার্ড) ভুল হয়েছে; সঠিক তথ্য দিয়ে আবার চেষ্টা করুন";
      }

      return {
        ok: false,
        stage: "login_rejected",
        wrongParts,
        reason: specificError,
        lockInfo: failInfo
      };
    }

    if (state.loginLocks[lockKey]) {
      state.loginLocks[lockKey].failedAttempts = 0;
      state.loginLocks[lockKey].lockedUntil = null;
    }

    const activeWatermarkVideo = state.adminWatermarkVideo || "assets/bb-go-logo.png";

    return {
      ok: true,
      stage: "login_verified_then_splash_to_home",
      verified: {
        badge: true,
        checkmark: true,
        text: "Verified"
      },
      user: {
        id: matchedAccount.id,
        email: matchedAccount.email,
        phone: matchedAccount.phone
      },
      nextFlow: {
        backgroundColor: this.flowConfig.splashBeforeHome.backgroundColor,
        playWatermarkVideo: activeWatermarkVideo,
        blockCapCutLogo: true,
        afterVideoGoTo: this.flowConfig.splashBeforeHome.nextScreen
      }
    };
  }
};
