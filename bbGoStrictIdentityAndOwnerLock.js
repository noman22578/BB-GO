// BB Go - কঠোর এক-জিমেইল / এক-নম্বর / এক-পাসওয়ার্ড অ্যাকাউন্ট লক ও প্রথম সাইন-আপে চিরস্থায়ী Owner লক
export const BB_GO_STRICT_IDENTITY_AND_OWNER_LOCK = {
  ownerConfig: {
    designatedOwnerEmail: "mn7727051@gmail.com",
    singleOwnerOnly: true,
    permanentAfterFirstSignup: true,
    allowRoleTransfer: false,
    allowSecondAdmin: false
  },

  accountUniquenessRules: {
    oneAccountPerEmail: true,
    oneAccountPerPhone: true,
    oneAccountPerPassword: true,
    maxAccountsPerIdentity: 1
  },

  // অভ্যন্তরীণ নরমালাইজেশন হেল্পার
  normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  },

  normalizePhone(phone) {
    return String(phone || "").replace(/[^\d+]/g, "").trim();
  },

  normalizePasswordKey(passwordOrHash) {
    return String(passwordOrHash || "").trim();
  },

  // প্রথম যে নির্ধারিত Owner জিমেইল দিয়ে সাইন-আপ করবে, সে-ই চিরস্থায়ী Owner হবে; আর কেউ কখনো Admin পাবে না
  lockPermanentOwnerOnFirstSignup(lockState, candidateUser) {
    lockState.permanentOwner = lockState.permanentOwner || {
      locked: false,
      ownerEmail: this.normalizeEmail(this.ownerConfig.designatedOwnerEmail),
      ownerUserId: null,
      lockedAt: null,
      sealedForever: false
    };

    const candidateEmail = this.normalizeEmail(candidateUser?.email);
    const expectedOwnerEmail = this.normalizeEmail(this.ownerConfig.designatedOwnerEmail);

    // নির্ধারিত জিমেইল না হলে কখনোই Owner বা Admin হবে না
    if (candidateEmail !== expectedOwnerEmail) {
      return {
        ok: false,
        grantedOwner: false,
        reason: "শুধুমাত্র নির্ধারিত Owner জিমেইল দিয়ে প্রথম সাইন-আপেই Admin/Owner লক হতে পারে; অন্য কেউ Admin পাবে না"
      };
    }

    // ইতিমধ্যে একবার লক হয়ে গেলে অন্য কেউ বা দ্বিতীয় কোনো চেষ্টায় আর Owner পাওয়া যাবে না
    if (lockState.permanentOwner.locked || lockState.permanentOwner.sealedForever) {
      const isSameLockedOwner =
        lockState.permanentOwner.ownerUserId &&
        String(lockState.permanentOwner.ownerUserId) === String(candidateUser?.id);

      if (isSameLockedOwner) {
        return {
          ok: true,
          grantedOwner: true,
          alreadyPermanentlyLockedToYou: true,
          role: "owner",
          ownerEmail: expectedOwnerEmail
        };
      }

      return {
        ok: false,
        grantedOwner: false,
        reason: "Owner অধিকার ইতিমধ্যে চিরস্থায়ীভাবে লক করা আছে; আর কোনোভাবেই অন্য কাউকে Admin দেওয়া যাবে না"
      };
    }

    // প্রথমবার সফল সাইন-আপে চিরস্থায়ীভাবে সিল করা
    lockState.permanentOwner.locked = true;
    lockState.permanentOwner.sealedForever = true;
    lockState.permanentOwner.ownerUserId = candidateUser?.id || `owner_${Date.now()}`;
    lockState.permanentOwner.lockedAt = Date.now();

    return {
      ok: true,
      grantedOwner: true,
      newlyLockedForever: true,
      role: "owner",
      ownerEmail: expectedOwnerEmail,
      canEverBeReassigned: false
    };
  },

  // যেকোনো সময় রোল বদল বা Admin দেওয়ার চেষ্টা কঠোরভাবে আটকে দেওয়া
  enforceStrictAdminAccess(lockState, actorUser, requestedRole = "user") {
    const expectedOwnerEmail = this.normalizeEmail(this.ownerConfig.designatedOwnerEmail);
    const actorEmail = this.normalizeEmail(actorUser?.email);
    const isLocked = Boolean(lockState?.permanentOwner?.locked && lockState?.permanentOwner?.sealedForever);
    const isSameOwnerId =
      lockState?.permanentOwner?.ownerUserId &&
      String(lockState.permanentOwner.ownerUserId) === String(actorUser?.id);

    if (requestedRole === "owner" || requestedRole === "admin") {
      if (!isLocked || actorEmail !== expectedOwnerEmail || !isSameOwnerId) {
        return {
          allowed: false,
          assignedRole: "user",
          reason: "কঠোর নিয়ম: Admin বা Owner ক্ষমতা শুধুমাত্র প্রথম লক হওয়া Owner-এর; অন্য কেউ পাবে না"
        };
      }
      return {
        allowed: true,
        assignedRole: "owner",
        permanent: true
      };
    }

    return {
      allowed: true,
      assignedRole:
        isLocked && actorEmail === expectedOwnerEmail && isSameOwnerId ? "owner" : "user"
    };
  },

  // কঠোর এক-জিমেইল, এক-নম্বর এবং এক-পাসওয়ার্ড অ্যাকাউন্ট রেজিস্ট্রেশন
  registerStrictSingleAccount(registry, { email, phone, passwordOrHash, userId = null }) {
    registry.byEmail = registry.byEmail || {};
    registry.byPhone = registry.byPhone || {};
    registry.byPassword = registry.byPassword || {};
    registry.accounts = registry.accounts || [];

    const cleanEmail = this.normalizeEmail(email);
    const cleanPhone = this.normalizePhone(phone);
    const cleanPassword = this.normalizePasswordKey(passwordOrHash);

    if (!cleanEmail || !cleanPhone || !cleanPassword) {
      return {
        ok: false,
        reason: "অ্যাকাউন্ট খুলতে জিমেইল, ফোন নম্বর এবং পাসওয়ার্ড—তিনটিই আবশ্যক"
      };
    }

    if (registry.byEmail[cleanEmail]) {
      return {
        ok: false,
        reason: "এই জিমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট খোলা আছে; দ্বিতীয় অ্যাকাউন্ট খোলা যাবে না"
      };
    }

    if (registry.byPhone[cleanPhone]) {
      return {
        ok: false,
        reason: "এই ফোন নম্বর দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট খোলা আছে; দ্বিতীয় অ্যাকাউন্ট খোলা যাবে না"
      };
    }

    if (registry.byPassword[cleanPassword]) {
      return {
        ok: false,
        reason: "এই পাসওয়ার্ড দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট খোলা আছে; একই পাসওয়ার্ডে দ্বিতীয় অ্যাকাউন্ট খোলা যাবে না"
      };
    }

    const createdId = userId || `acc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const newAccount = {
      id: createdId,
      email: cleanEmail,
      phone: cleanPhone,
      passwordKey: cleanPassword,
      role: "user",
      createdAt: Date.now(),
      strictSingleAccount: true
    };

    registry.byEmail[cleanEmail] = createdId;
    registry.byPhone[cleanPhone] = createdId;
    registry.byPassword[cleanPassword] = createdId;
    registry.accounts.push(newAccount);

    return {
      ok: true,
      account: newAccount
    };
  }
};
