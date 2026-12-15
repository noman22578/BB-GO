// BB Go - ওনার এককালীন ব্যাজ সেট, ডিলিট/পুনরায় বসানো লক ও সবার দেখার নিয়ম
export const OWNER_BADGE = {
  ownerEmail: "mn7727051@gmail.com",
  defaultFallbackAsset: "assets/owner-crown-bbgo.png",

  // শুধু Owner-এর ভেতরেই ব্যাজ বসাতে পারবে; গ্যালারি থেকে একবারে সেট হলে আর বদল বা ডিলিট হবে না
  setOwnerBadgeOnceFromGallery(state, actorUser, galleryFileOrSrc) {
    const actorEmail = (actorUser?.email || "").trim().toLowerCase();
    const isRealOwner =
      actorUser?.role === "owner" && actorEmail === this.ownerEmail.toLowerCase();

    if (!isRealOwner) {
      return {
        ok: false,
        reason: "এই ব্যাজ সিস্টেম শুধুমাত্র Owner-এর ভেতরে সীমাবদ্ধ; অন্য কেউ বসাতে পারবে না"
      };
    }

    // ইতিমধ্যে একবার ব্যাজ বসানো হয়ে গেলে আর বসানো বা পরিবর্তন করা যাবে না
    if (state.ownerBadgeLocked || state.ownerBadgeImage) {
      return {
        ok: false,
        reason: "ওনার ব্যাজ ইতিমধ্যে একবারে লক করা আছে; নতুন করে বসানো যাবে না"
      };
    }

    const chosenSrc =
      typeof galleryFileOrSrc === "string" && galleryFileOrSrc.trim()
        ? galleryFileOrSrc.trim()
        : galleryFileOrSrc?.dataUrl || galleryFileOrSrc?.url || this.defaultFallbackAsset;

    state.ownerBadgeImage = chosenSrc;
    state.ownerBadgeLocked = true;
    state.ownerBadgeSetAt = Date.now();
    state.canDeleteBadge = false;
    state.canReassignBadge = false;

    return {
      ok: true,
      lockedOnce: true,
      canDelete: false,
      canReassign: false,
      badgeSrc: state.ownerBadgeImage,
      visibleToEveryone: true
    };
  },

  // ব্যাজ ডিলিট করার চেষ্টা করলে সবসময় আটকে দেবে
  deleteOwnerBadge() {
    return {
      ok: false,
      reason: "ওনার ব্যাজ একবার সেট হলে ডিলিট করা যাবে না"
    };
  },

  // সব ইউজারই ওনারের প্রোফাইল/ভিডিওতে ব্যাজ দেখতে পারবে
  getPublicBadgeForOwnerProfile(state) {
    const activeSrc = state.ownerBadgeImage || this.defaultFallbackAsset;
    return {
      visible: true,
      src: activeSrc,
      locked: Boolean(state.ownerBadgeLocked),
      deletable: false,
      reassignable: false
    };
  }
};
