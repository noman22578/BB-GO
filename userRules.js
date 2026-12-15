// BB Go - ইউজার, প্রাইভেট বক্স/হিস্ট্রি আইসোলেশন, ওনার লক ও লিমিট নিয়মাবলি
export const USER_RULES = {
  ownerEmail: "mn7727051@gmail.com",
  ownerBadgeAsset: "assets/owner-crown-bbgo.png",

  // প্রথমবার নির্ধারিত ইমেইলে সাইন-ইনে একমাত্র Owner লক
  claimOwnerOnFirstSignIn(state, email) {
    const cleanEmail = (email || "").trim().toLowerCase();
    if (!cleanEmail || cleanEmail !== this.ownerEmail.toLowerCase()) {
      return { ok: false, reason: "বৈধ ওনার ইমেইল প্রয়োজন" };
    }

    if (state.ownerClaimed) {
      return { ok: false, reason: "Owner ইতিমধ্যে লক করা আছে" };
    }

    state.ownerClaimed = true;
    state.ownerLockedEmail = cleanEmail;
    return { ok: true, role: "owner", badge: this.ownerBadgeAsset, lockedOnce: true };
  },

  // এক ইমেইল ও এক ফোন নম্বরে একবারই আইডি খোলার চেক
  canRegisterAccount(existingUsers, email, phone) {
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPhone = (phone || "").replace(/\s+/g, "");

    if (existingUsers.some((u) => (u.email || "").trim().toLowerCase() === cleanEmail)) {
      return { ok: false, reason: "এই জিমেইল দিয়ে ইতিমধ্যে আইডি খোলা হয়েছে" };
    }
    if (existingUsers.some((u) => (u.phone || "").replace(/\s+/g, "") === cleanPhone)) {
      return { ok: false, reason: "এই ফোন নম্বর দিয়ে ইতিমধ্যে আইডি খোলা হয়েছে" };
    }
    return { ok: true };
  },

  // যার যার বক্সের হিস্ট্রি শুধু সেই ইউজার (বা ওনার) দেখতে পারবে—অন্য কেউ নয়
  getUserBoxHistory(userBoxes, requesterUserId, targetBoxOwnerId, requesterRole = "user") {
    const isSelf = String(requesterUserId) === String(targetBoxOwnerId);
    const isOwner = requesterRole === "owner";

    if (!isSelf && !isOwner) {
      return { ok: false, reason: "অন্য ইউজারের বক্স বা হিস্ট্রি দেখার অনুমতি নেই", items: [] };
    }

    const box = userBoxes[targetBoxOwnerId] || { history: [] };
    return { ok: true, items: box.history };
  },

  // ইউজারনেম বা পেমেন্ট নম্বর পরিবর্তনের ১৭ দিনের কুলডাউন
  canChangeAfterCooldown(lastChangedAtMs, nowMs = Date.now()) {
    const cooldownMs = 17 * 24 * 60 * 60 * 1000;
    if (!lastChangedAtMs) return { allowed: true };
    const elapsed = nowMs - lastChangedAtMs;
    if (elapsed < cooldownMs) {
      return {
        allowed: false,
        remainingDays: Math.ceil((cooldownMs - elapsed) / (24 * 60 * 60 * 1000))
      };
    }
    return { allowed: true };
  },

  limits: {
    maxCommentsPerDay: 120,
    maxChatSecondsPerDay: 3 * 60 * 60,
    uniqueViewHours: 24
  }
};
