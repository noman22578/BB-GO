// BB Go - ওনার অথেনটিকেশন, প্রথম সাইন-ইনে লক ও পুনরায় লগইন লজিক
export const OWNER_AUTH = {
  ownerEmail: "mn7727051@gmail.com",
  ownerBadgeAsset: "assets/owner-crown-bbgo.png",
  restrictedForNormalUsers: true,

  // সাইন-ইন বা পুনরায় সক্রিয়করণ (ডিলিট করা অ্যাকাউন্ট পরে আবার লগইন করতে পারবে)
  signInAccount(usersList, { email, phone, isPasswordValid }) {
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPhone = (phone || "").replace(/\s+/g, "");

    if (!isPasswordValid) {
      return { ok: false, reason: "পাসওয়ার্ড সঠিক নয়" };
    }

    const user = usersList.find(
      (u) =>
        (cleanEmail && (u.email || "").trim().toLowerCase() === cleanEmail) ||
        (cleanPhone && (u.phone || "").replace(/\s+/g, "") === cleanPhone)
    );

    if (!user) {
      return { ok: false, reason: "অ্যাকাউন্ট পাওয়া যায়নি" };
    }

    if (user.isDeleted) {
      user.isDeleted = false;
      user.reactivatedAt = Date.now();
      return { ok: true, user, role: user.role || "user", reactivated: true };
    }

    return { ok: true, user, role: user.role || "user", reactivated: false };
  },

  // ওনার রোল নির্ধারণ ও প্রথমবার লক
  resolveOwnerAccess(state, inputEmail) {
    const cleanEmail = (inputEmail || "").trim().toLowerCase();
    if (cleanEmail !== this.ownerEmail.toLowerCase()) {
      return { ok: true, role: "user", hasOwnerBadge: false };
    }

    if (!state.ownerClaimed) {
      state.ownerClaimed = true;
      state.ownerLockedEmail = cleanEmail;
      return { ok: true, role: "owner", hasOwnerBadge: true, lockedOnce: true };
    }

    if (state.ownerLockedEmail === cleanEmail) {
      return { ok: true, role: "owner", hasOwnerBadge: true, existingOwner: true };
    }

    return { ok: false, reason: "Owner ইতিমধ্যে নির্ধারিত" };
  }
};
