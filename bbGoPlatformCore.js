// BB Go - ৪ ট্যাব, + ক্রিয়েট অপশন, ফেক ভিউ সুরক্ষা, প্রোফাইল স্ট্যাটস ও এককালীন ওয়াটারমার্ক লক
export const BB_GO_CORE = {
  ownerEmail: "mn7727051@gmail.com",
  appBrandLogo: "assets/bb-go-logo.png",
  ownerBadgeAsset: "assets/owner-crown-bbgo.png",

  // নিচের ৪টি মূল ট্যাব
  bottomNavigationTabs: ["home", "video_feed", "create_plus", "profile"],

  // '+' বাটনে চাপলে যে ৪টি কনটেন্ট ছাড়ার অপশন খুলবে
  createPlusOptions: ["reels", "story_24h", "post", "long_video"],

  // সার্চ ক্যাটাগরি
  searchCategories: ["users", "videos_dramas"],

  // অফলাইন/বাফার কিউ সাইজ
  buffers: {
    primaryFeedQueueMax: 1000,
    secondaryMediaQueueMax: 500
  },

  // বৈধ ভিউ গণনা: নিজের ভিডিও নিজে দেখলে বা ২৪ ঘণ্টার মধ্যে একই ইউজার/ডিভাইস দেখলে ফেক ভিউ বাড়বে না
  recordValidView(contentItem, viewerUserId, deviceId = "", nowMs = Date.now()) {
    if (!contentItem) {
      return { counted: false, reason: "কনটেন্ট পাওয়া যায়নি" };
    }

    // নিজের ভিডিও নিজে দেখলে ভিউ গণনা হবে না
    if (viewerUserId && String(contentItem.creatorId) === String(viewerUserId)) {
      return { counted: false, reason: "নিজের কনটেন্ট নিজে দেখলে ভিউ যোগ হয় না" };
    }

    const viewerKey = `${viewerUserId || "guest"}::${deviceId || "default"}`;
    const windowMs = 24 * 60 * 60 * 1000;
    const seenMap = contentItem.recentViewers || {};
    const lastSeenAt = seenMap[viewerKey];

    // ২৪ ঘণ্টার মধ্যে একই ব্যক্তি/ডিভাইস থেকে আবার দেখলে ফেক ভিউ হিসেবে বাদ যাবে
    if (lastSeenAt && nowMs - lastSeenAt < windowMs) {
      return { counted: false, reason: "২৪ ঘণ্টার মধ্যে ডুপ্লিকেট ভিউ গ্রহণযোগ্য নয়" };
    }

    seenMap[viewerKey] = nowMs;
    contentItem.recentViewers = seenMap;
    contentItem.viewsCount = (contentItem.viewsCount || 0) + 1;

    return {
      counted: true,
      viewsCount: contentItem.viewsCount
    };
  },

  // নিজের প্রোফাইলে ইউজারের নিজস্ব পোস্ট, ভিডিও, বড় ভিডিও, লাইক ও বৈধ ভিউজ দেখাবে
  getOwnProfileSummary(user, allContents = []) {
    if (!user) {
      return { ok: false, reason: "ইউজার পাওয়া যায়নি" };
    }

    const ownItems = allContents.filter(
      (item) => String(item.creatorId) === String(user.id)
    );

    const totalLikes = ownItems.reduce((sum, item) => sum + (item.likesCount || 0), 0);
    const totalViews = ownItems.reduce((sum, item) => sum + (item.viewsCount || 0), 0);

    return {
      ok: true,
      profile: {
        id: user.id,
        name: user.name,
        username: user.username,
        bio: user.bio || "",
        avatar: user.avatar,
        isOwner: user.role === "owner",
        totalLikes,
        totalViews,
        reels: ownItems.filter((i) => i.type === "reels"),
        stories24h: ownItems.filter((i) => i.type === "story_24h"),
        posts: ownItems.filter((i) => i.type === "post"),
        longVideos: ownItems.filter((i) => i.type === "long_video")
      }
    };
  },

  // Owner একবার ওয়াটারমার্ক ভিডিও/মিডিয়া সেট করলে আর ডিলিট বা পরিবর্তন হবে না
  setWatermarkVideoOnce(state, actorUser, watermarkMediaInput) {
    const actorEmail = (actorUser?.email || "").trim().toLowerCase();
    const isOwner =
      actorUser?.role === "owner" && actorEmail === this.ownerEmail.toLowerCase();

    if (!isOwner) {
      return { ok: false, reason: "শুধুমাত্র Owner ওয়াটারমার্ক সেট করতে পারবে" };
    }

    if (state.watermarkLocked || state.watermarkMedia) {
      return {
        ok: false,
        reason: "ওয়াটারমার্ক ইতিমধ্যে একবারে লক করা আছে; আর পরিবর্তন বা ডিলিট করা যাবে না"
      };
    }

    const mediaRef =
      typeof watermarkMediaInput === "string"
        ? watermarkMediaInput.trim()
        : watermarkMediaInput?.url || watermarkMediaInput?.path || watermarkMediaInput?.name || "";

    if (!mediaRef) {
      return { ok: false, reason: "ওয়াটারমার্ক ভিডিও বা মিডিয়া রেফারেন্স আবশ্যক" };
    }

    state.watermarkMedia = mediaRef;
    state.watermarkLocked = true;
    state.watermarkOptionHidden = true;
    state.watermarkSetAt = Date.now();

    return {
      ok: true,
      watermarkMedia: state.watermarkMedia,
      lockedOnce: true,
      canDelete: false,
      canEdit: false,
      showSetOption: false
    };
  },

  // ওয়াটারমার্ক ডিলিট করার চেষ্টা সবসময় আটকে দেবে
  deleteWatermarkVideo() {
    return {
      ok: false,
      reason: "ওয়াটারমার্ক একবার সেট হলে ডিলিট করা যাবে না"
    };
  },

  // অ্যাপে ঢোকার আগে এবং ডাউনলোডের সময় নির্ধারিত ওয়াটারমার্ক দেখাবে
  getEntryAndDownloadWatermark(state) {
    return {
      introSplashMedia: state.watermarkMedia || this.appBrandLogo,
      downloadWatermarkMedia: state.watermarkMedia || this.appBrandLogo,
      enforced: true,
      removable: false
    };
  },

  // অ্যাপের লোগো বা ওনার ব্যাজ প্রোফাইল পিক হিসেবে ব্যবহার নিষিদ্ধ
  canSetProfileAvatar(user, avatarCandidate) {
    const candidate = String(avatarCandidate || "").toLowerCase();
    const blockedAssets = [
      this.appBrandLogo.toLowerCase(),
      this.ownerBadgeAsset.toLowerCase(),
      "bb-go-logo",
      "owner-crown-bbgo"
    ];

    const isRestrictedAsset = blockedAssets.some((item) => candidate.includes(item));
    if (isRestrictedAsset && user?.role !== "owner") {
      return {
        ok: false,
        reason: "অ্যাপের লোগো বা ওনার ব্যাজ প্রোফাইল ছবি হিসেবে ব্যবহার করা যাবে না"
      };
    }

    return { ok: true, avatar: avatarCandidate };
  },

  // বাফার লিস্টকে নির্ধারিত সীমায় (১০০০ / ৫০০) রাখা
  pushWithCap(list, item, maxSize) {
    const next = Array.isArray(list) ? [...list, item] : [item];
    if (next.length > maxSize) {
      return next.slice(next.length - maxSize);
    }
    return next;
  }
};
