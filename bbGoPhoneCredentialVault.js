// BB Go - প্রোফাইল সেটিংস থেকে সঠিক ফোন নম্বর যাচাই সাপেক্ষে কঠোরভাবে ফোন, ইমেইল ও পাসওয়ার্ড দেখানোর ভল্ট
export const BB_GO_PHONE_CREDENTIAL_VAULT = {
  vaultConfig: {
    settingsOptionId: "verify_phone_show_credentials",
    settingsOptionLabel: "Account Info & Credentials (Phone Required)",
    maxWrongPhoneAttemptsBeforeLock: 17,
    lockDurationMs: 3 * 24 * 60 * 60 * 1000,
    strictExactMatchOnly: true
  },

  normalizePhoneStrict(phone) {
    // অপ্রয়োজনীয় বাড়তি স্পেস/গ্যাপ বাদ দিয়ে আসল নম্বর মিলানো
    return String(phone ?? "").replace(/\s+/g, "").trim();
  },

  // প্রোফাইল সেটিংসে ওই অপশনে ট্যাপ করলে ফোন নম্বর চাওয়ার প্রম্পট স্টেট তৈরি
  openPhoneVerificationPrompt(requesterUser, targetAccount) {
    if (!requesterUser || !requesterUser.id || !targetAccount || !targetAccount.id) {
      return {
        ok: false,
        stage: "unauthorized",
        reason: "লগইন ছাড়া এই অপশন ব্যবহার করা যাবে না"
      };
    }

    // অন্য কারও অ্যাকাউন্টের তথ্য নিজের প্রোফাইল থেকে দেখা যাবে না
    if (String(requesterUser.id) !== String(targetAccount.id)) {
      return {
        ok: false,
        stage: "forbidden_other_user",
        reason: "অন্য ইউজারের অ্যাকাউন্টের তথ্য দেখার কোনো অনুমতি নেই"
      };
    }

    return {
      ok: true,
      stage: "awaiting_registered_phone",
      optionId: this.vaultConfig.settingsOptionId,
      label: this.vaultConfig.settingsOptionLabel,
      promptMessage: "ইমেইল, ফোন নম্বর ও পাসওয়ার্ড দেখতে আপনার অ্যাকাউন্টে দেওয়া সঠিক ফোন নম্বর লিখুন",
      revealsBeforePhoneMatch: false
    };
  },

  // প্রদত্ত ফোন নম্বর হুবহু মিললে তবেই ফোন, ইমেইল ও পাসওয়ার্ড দেখাবে; নইলে কঠোরভাবে আটকে দেবে
  revealCredentialsWithStrictPhone(
    vaultState,
    requesterUser,
    targetAccount,
    submittedPhone,
    nowMs = Date.now()
  ) {
    vaultState.phoneVerifyLocks = vaultState.phoneVerifyLocks || {};

    if (!requesterUser || !requesterUser.id || !targetAccount || !targetAccount.id) {
      return {
        ok: false,
        revealed: false,
        reason: "বৈধ লগইন প্রয়োজন"
      };
    }

    if (String(requesterUser.id) !== String(targetAccount.id)) {
      return {
        ok: false,
        revealed: false,
        reason: "কঠোর নিয়ম: অন্য কারও তথ্য কোনোভাবেই দেখানো যাবে না"
      };
    }

    const lockKey = String(targetAccount.id);
    const lockEntry = vaultState.phoneVerifyLocks[lockKey] || {
      wrongAttempts: 0,
      lockedUntil: null
    };
    vaultState.phoneVerifyLocks[lockKey] = lockEntry;

    if (lockEntry.lockedUntil && nowMs < lockEntry.lockedUntil) {
      const remainingDays = Math.ceil((lockEntry.lockedUntil - nowMs) / (24 * 60 * 60 * 1000));
      return {
        ok: false,
        revealed: false,
        locked: true,
        remainingDays,
        reason: `অতিরিক্ত ভুল ফোন নম্বর দেওয়ায় ৩ দিনের জন্য সাময়িকভাবে বন্ধ রাখা হয়েছে (বাকি প্রায় ${remainingDays} দিন)`
      };
    }

    if (lockEntry.lockedUntil && nowMs >= lockEntry.lockedUntil) {
      lockEntry.wrongAttempts = 0;
      lockEntry.lockedUntil = null;
    }

    const cleanSubmitted = this.normalizePhoneStrict(submittedPhone);
    const cleanRegistered = this.normalizePhoneStrict(targetAccount.phone);

    if (!cleanSubmitted || !cleanRegistered || cleanSubmitted !== cleanRegistered) {
      lockEntry.wrongAttempts += 1;

      if (lockEntry.wrongAttempts >= this.vaultConfig.maxWrongPhoneAttemptsBeforeLock) {
        lockEntry.lockedUntil = nowMs + this.vaultConfig.lockDurationMs;
        return {
          ok: false,
          revealed: false,
          locked: true,
          remainingDays: 3,
          reason: "টানা ১৭ বার ভুল ফোন নম্বর দেওয়ায় ৩ দিনের জন্য সাময়িকভাবে বন্ধ করা হয়েছে"
        };
      }

      return {
        ok: false,
        revealed: false,
        wrongAttempts: lockEntry.wrongAttempts,
        attemptsLeft: this.vaultConfig.maxWrongPhoneAttemptsBeforeLock - lockEntry.wrongAttempts,
        reason: "ফোন নম্বর মেলেনি; সঠিক ফোন নম্বর না দিলে ইমেইল, নম্বর বা পাসওয়ার্ড দেখাবে না"
      };
    }

    // সঠিক নম্বর মিললে কাউন্ট রিসেট করে কঠোরভাবে শুধুমাত্র ফোন, ইমেইল ও পাসওয়ার্ড ফেরত দেওয়া
    lockEntry.wrongAttempts = 0;
    lockEntry.lockedUntil = null;

    return {
      ok: true,
      revealed: true,
      strictlyPhoneVerified: true,
      credentials: {
        phone: targetAccount.phone,
        email: targetAccount.email,
        password: targetAccount.password ?? targetAccount.passwordKey ?? ""
      }
    };
  }
};
