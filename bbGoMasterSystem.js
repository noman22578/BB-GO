// BB Go - সম্পূর্ণ মাস্টার সিস্টেম (আগের ও পরের সব নিয়ম, নিরাপত্তা, ড্যাশবোর্ড, ওয়াটারমার্ক, ব্যাজ, মনিটাইজেশন ও চ্যাট একসাথে)
export const BB_GO_MASTER = {
  // ১. মূল পরিচয়, স্থায়ী Owner লক ও লোগো/ব্যাজ অ্যাসেট
  identity: {
    platformName: "BB Go",
    ownerEmail: "mn7727051@gmail.com",
    firstLoginLocksOwnerPermanently: true,
    appBrandLogo: "assets/bb-go-logo.png",
    ownerBadgeDefaultAsset: "assets/owner-crown-bbgo.png",
    splashBackground: "#000000"
  },

  // ২. ড্যাশবোর্ড, ৪ ট্যাব, + ক্রিয়েট মেনু, সার্চ ও বাফার সীমা
  dashboardConfig: {
    topSearchBar: {
      enabled: true,
      searchBy: ["username", "video_title", "drama_category", "tags"]
    },
    bottomFourTabs: ["home", "video_feed", "create_plus", "profile"],
    createPlusOptions: ["reels", "story_24h", "post", "long_video"],
    deletableOwnContentTypes: ["video", "reels", "post", "long_video", "story_24h"],
    buffers: {
      primaryFeedQueueMax: 1000,
      secondaryMediaQueueMax: 500
    }
  },

  // ৩. মনিটাইজেশন, কুলডাউন ও সোশ্যাল লিমিট
  limitsAndMonetization: {
    viewsPerTk: 1000,
    tkPerUnit: 1,
    minFollowersForMonetization: 2000,
    payoutResetDayOfMonth: 25,
    leaderboardTopCount: 7,
    usernameAndPaymentCooldownDays: 17,
    maxCommentsPerDay: 120,
    maxActiveChatSecondsPerDay: 3 * 60 * 60,
    callSystemEnabled: false,
    voiceAndTextChatEnabled: true,
    maxActionsPer10Seconds: 15,
    uniqueViewWindowHours: 24
  },

  // ৪. প্রোফাইল সেটিংসের অপশনসমূহ (মনিটাইজেশন চাপলে মনিটাইজেশন ফাইলে যাবে)
  userProfileSettingsMenu: [
    { id: "monetization", label: "Monetization", directOpen: false, targetFile: "monetizationAndSocial.js" },
    { id: "account_privacy", label: "Account Privacy (Public / Private)", directOpen: true },
    { id: "edit_profile", label: "Edit Profile", directOpen: true },
    { id: "username_payment", label: "Username & Payment Number (17d Cooldown)", directOpen: true },
    { id: "blocked_users", label: "Blocked Users", directOpen: true },
    { id: "reset_password", label: "Change / Reset Password", directOpen: true },
    { id: "view_credentials_by_phone", label: "View Phone / Email / Password (Phone Required)", directOpen: true },
    { id: "delete_account", label: "Delete Account", directOpen: true },
    { id: "logout", label: "Log Out", directOpen: true }
  ],

  // Owner যাচাই হেল্পার
  isVerifiedOwner(user) {
    if (!user) return false;
    const email = String(user.email || "").trim().toLowerCase();
    return user.role === "owner" && email === this.identity.ownerEmail.toLowerCase();
  },

  // রেট লিমিট / বট সুরক্ষা
  checkActionRateLimit(timestamps = [], nowMs = Date.now()) {
    const windowMs = 10 * 1000;
    const recent = timestamps.filter((ts) => nowMs - ts < windowMs);
    if (recent.length >= this.limitsAndMonetization.maxActionsPer10Seconds) {
      return {
        ok: false,
        reason: "খুব দ্রুত অ্যাকশন হচ্ছে; কয়েক সেকেন্ড পর আবার চেষ্টা করুন",
        timestamps: recent
      };
    }
    return {
      ok: true,
      timestamps: [...recent, nowMs]
    };
  },

  // ওনার ব্যাজ: শুধুমাত্র Owner একবার গ্যালারি থেকে সেট করতে পারবে; ডিলিট বা দ্বিতীয়বার সেট করা যাবে না; সবাই দেখতে পারবে
  setOwnerBadgeOnce(state, actorUser, galleryMediaInput) {
    if (!this.isVerifiedOwner(actorUser)) {
      return { ok: false, reason: "শুধুমাত্র Owner নিজের অ্যাকাউন্টে ব্যাজ বসাতে পারবে" };
    }
    if (state.ownerBadgeLocked || state.ownerBadgeImage) {
      return { ok: false, reason: "ওনার ব্যাজ ইতিমধ্যে একবারে লক করা আছে; আর বসানো বা বদলানো যাবে না" };
    }

    const src =
      typeof galleryMediaInput === "string"
        ? galleryMediaInput.trim()
        : galleryMediaInput?.dataUrl || galleryMediaInput?.url || this.identity.ownerBadgeDefaultAsset;

    state.ownerBadgeImage = src || this.identity.ownerBadgeDefaultAsset;
    state.ownerBadgeLocked = true;
    state.ownerBadgeDeletable = false;
    state.ownerBadgeReassignable = false;
    state.ownerBadgeSetAt = Date.now();

    return {
      ok: true,
      badgeSrc: state.ownerBadgeImage,
      lockedOnce: true,
      deletable: false,
      reassignable: false,
      visibleToEveryone: true
    };
  },

  deleteOwnerBadge() {
    return { ok: false, reason: "ওনার ব্যাজ একবার সেট হলে ডিলিট করা যাবে না" };
  },

  getPublicOwnerBadge(state) {
    return {
      visible: true,
      src: state.ownerBadgeImage || this.identity.ownerBadgeDefaultAsset,
      locked: Boolean(state.ownerBadgeLocked),
      deletable: false,
      reassignable: false
    };
  },

  // ওয়াটারমার্ক ভিডিও/মিডিয়া: Owner একবার সেট করলে অপশন লুকাবে, ডিলিট/বদল হবে না, অ্যাপ ঢোকার আগে ও ডাউনলোডে দেখাবে
  setWatermarkOnce(state, actorUser, watermarkMediaInput) {
    if (!this.isVerifiedOwner(actorUser)) {
      return { ok: false, reason: "শুধুমাত্র Owner ওয়াটারমার্ক সেট করতে পারবে" };
    }
    if (state.watermarkLocked || state.watermarkMedia) {
      return { ok: false, reason: "ওয়াটারমার্ক ইতিমধ্যে একবারে সেট ও লক করা আছে" };
    }

    const mediaRef =
      typeof watermarkMediaInput === "string"
        ? watermarkMediaInput.trim()
        : watermarkMediaInput?.url || watermarkMediaInput?.path || watermarkMediaInput?.name || "";

    if (!mediaRef) {
      return { ok: false, reason: "ওয়াটারমার্ক ভিডিও বা মিডিয়া প্রয়োজন" };
    }

    state.watermarkMedia = mediaRef;
    state.watermarkLocked = true;
    state.watermarkDeletable = false;
    state.watermarkEditable = false;
    state.watermarkOptionVisible = false;
    state.watermarkSetAt = Date.now();

    return {
      ok: true,
      watermarkMedia: state.watermarkMedia,
      lockedOnce: true,
      deletable: false,
      editable: false,
      optionVisible: false
    };
  },

  deleteWatermark() {
    return { ok: false, reason: "ওয়াটারমার্ক একবার সেট হলে ডিলিট বা পরিবর্তন করা যাবে না" };
  },

  getEntryAndDownloadWatermark(state) {
    const media = state.watermarkMedia || this.identity.appBrandLogo;
    return {
      splashBackground: this.identity.splashBackground,
      entrySplashMedia: media,
      downloadWatermarkMedia: media,
      lockedOnce: Boolean(state.watermarkLocked),
      deletable: false
    };
  },

  // সাধারণ ইউজার যেন অ্যাপের লোগো বা ওনার ব্যাজ প্রোফাইল ছবি হিসেবে না বসাতে পারে
  validateProfileAvatar(user, avatarCandidate) {
    const candidate = String(avatarCandidate || "").toLowerCase();
    const restrictedTokens = [
      this.identity.appBrandLogo.toLowerCase(),
      this.identity.ownerBadgeDefaultAsset.toLowerCase(),
      "bb-go-logo",
      "owner-crown-bbgo"
    ];

    if (!this.isVerifiedOwner(user) && restrictedTokens.some((t) => candidate.includes(t))) {
      return {
        ok: false,
        reason: "অ্যাপের লোগো বা ওনার ব্যাজ প্রোফাইল ছবি হিসেবে ব্যবহার করা যাবে না"
      };
    }

    return { ok: true, avatar: avatarCandidate };
  },

  // বৈধ ভিউ (নিজের ভিডিও নিজে দেখলে বা ২৪ ঘণ্টার মধ্যে আবার দেখলে ফেক ভিউ বাড়বে না)
  recordValidView(contentItem, viewerUserId, deviceId = "", nowMs = Date.now()) {
    if (!contentItem) return { counted: false, reason: "কনটেন্ট পাওয়া যায়নি" };
    if (viewerUserId && String(contentItem.creatorId) === String(viewerUserId)) {
      return { counted: false, reason: "নিজের কনটেন্ট নিজে দেখলে ভিউ যোগ হবে না" };
    }

    const key = `${viewerUserId || "guest"}::${deviceId || "default"}`;
    const windowMs = this.limitsAndMonetization.uniqueViewWindowHours * 60 * 60 * 1000;
    contentItem.recentViewers = contentItem.recentViewers || {};

    if (contentItem.recentViewers[key] && nowMs - contentItem.recentViewers[key] < windowMs) {
      return { counted: false, reason: "২৪ ঘণ্টার মধ্যে ডুপ্লিকেট ভিউ গণনা হবে না" };
    }

    contentItem.recentViewers[key] = nowMs;
    contentItem.viewsCount = (contentItem.viewsCount || 0) + 1;
    return { counted: true, viewsCount: contentItem.viewsCount };
  },

  // পাবলিক / প্রাইভেট অ্যাকাউন্ট অনুযায়ী রিলস/ভিডিও/পোস্ট দেখার অনুমতি
  canViewContent(viewerUser, creatorUser, contentItem, isApprovedFollower = false) {
    if (!creatorUser || !contentItem) return { allowed: false };
    if (viewerUser && String(viewerUser.id) === String(creatorUser.id)) return { allowed: true };

    const viewerBlocked = (viewerUser?.blockedUsers || []).map(String);
    const creatorBlocked = (creatorUser?.blockedUsers || []).map(String);
    if (
      viewerUser &&
      (viewerBlocked.includes(String(creatorUser.id)) ||
        creatorBlocked.includes(String(viewerUser.id)))
    ) {
      return { allowed: false, reason: "blocked" };
    }

    if (creatorUser.accountVisibility === "public" && contentItem.visibility !== "private") {
      return { allowed: true, reason: "public_account" };
    }

    if (creatorUser.accountVisibility === "private") {
      return isApprovedFollower
        ? { allowed: true, reason: "approved_follower" }
        : { allowed: false, reason: "private_account" };
    }

    return { allowed: false };
  },

  // ব্যক্তিগত চ্যাট বা পাসওয়ার্ড অন্য কেউ দেখতে পারবে না
  canAccessPrivateChatOrPassword(requesterUser, allowedUserIds = []) {
    if (!requesterUser) return { allowed: false };
    return { allowed: allowedUserIds.map(String).includes(String(requesterUser.id)) };
  },

  // চ্যাট: ভয়েস ও টেক্সট (কল নেই), সক্রিয় সময় যোগ হবে (টানা নয়, বিরতি দিলে থামবে), দিনে সর্বোচ্চ ৩ ঘণ্টা
  trackActiveChat(tracker, activeSecondsDelta = 0, nowMs = Date.now()) {
    const delta = Math.max(0, Number(activeSecondsDelta) || 0);
    const dayKey = new Date(nowMs).toISOString().slice(0, 10);
    const current =
      tracker && tracker.dayKey === dayKey
        ? tracker
        : { dayKey, usedSeconds: 0, lastActiveAt: null };

    const maxSec = this.limitsAndMonetization.maxActiveChatSecondsPerDay;
    const remainingBefore = Math.max(0, maxSec - current.usedSeconds);
    const addedSeconds = Math.min(delta, remainingBefore);

    current.usedSeconds += addedSeconds;
    current.lastActiveAt = nowMs;

    return {
      ok: true,
      tracker: current,
      addedSeconds,
      usedSecondsToday: current.usedSeconds,
      remainingSecondsToday: Math.max(0, maxSec - current.usedSeconds),
      limitReached: current.usedSeconds >= maxSec
    };
  },

  sendChatMessage(tracker, { senderId, receiverId, messageType, content }, nowMs = Date.now()) {
    if (messageType === "call" || !this.limitsAndMonetization.voiceAndTextChatEnabled) {
      return { ok: false, reason: "কল সিস্টেম নেই; শুধু ভয়েস ও বাংলা/ইংলিশ টেক্সট চ্যাট চালু আছে" };
    }
    if (!["text", "voice"].includes(messageType)) {
      return { ok: false, reason: "শুধুমাত্র টেক্সট বা ভয়েস মেসেজ পাঠানো যাবে" };
    }

    const timeCheck = this.trackActiveChat(tracker, 0, nowMs);
    if (timeCheck.limitReached) {
      return { ok: false, reason: "আজকের ৩ ঘণ্টার চ্যাট সীমা পূর্ণ হয়েছে", tracker: timeCheck.tracker };
    }

    return {
      ok: true,
      message: { senderId, receiverId, messageType, content, sentAt: nowMs, private: true },
      tracker: timeCheck.tracker
    };
  },

  // দিনে সর্বোচ্চ ১২০টি কমেন্ট
  canCommentToday(dailyCommentCount = 0) {
    const maxC = this.limitsAndMonetization.maxCommentsPerDay;
    if (dailyCommentCount >= maxC) {
      return { ok: false, reason: "দৈনিক ১২০টি কমেন্টের সীমা পূর্ণ হয়েছে" };
    }
    return { ok: true, remaining: maxC - dailyCommentCount };
  },

  // ফলো দেওয়া, ফলো উঠানো ও ফলো ব্যাক
  toggleFollow(actorUser, targetUser) {
    if (!actorUser || !targetUser || String(actorUser.id) === String(targetUser.id)) {
      return { ok: false, reason: "বৈধ ইউজার প্রয়োজন" };
    }
    actorUser.following = actorUser.following || [];
    targetUser.followers = targetUser.followers || [];

    const aId = String(actorUser.id);
    const tId = String(targetUser.id);
    const exists = actorUser.following.map(String).includes(tId);

    if (exists) {
      actorUser.following = actorUser.following.filter((id) => String(id) !== tId);
      targetUser.followers = targetUser.followers.filter((id) => String(id) !== aId);
      return { ok: true, status: "unfollowed", isFollowBack: false };
    }

    actorUser.following.push(targetUser.id);
    targetUser.followers.push(actorUser.id);
    const isFollowBack = (targetUser.following || []).map(String).includes(aId);
    return { ok: true, status: isFollowBack ? "follow_back" : "followed", isFollowBack };
  },

  // ইউজারনেম ও পেমেন্ট নম্বরে ১৭ দিনের কুলডাউন
  canChangeUsernameOrPayment(lastChangedAtMs, nowMs = Date.now()) {
    if (!lastChangedAtMs) return { ok: true, remainingDays: 0 };
    const cooldownMs = this.limitsAndMonetization.usernameAndPaymentCooldownDays * 24 * 60 * 60 * 1000;
    const diff = nowMs - lastChangedAtMs;
    if (diff < cooldownMs) {
      const remainingDays = Math.ceil((cooldownMs - diff) / (24 * 60 * 60 * 1000));
      return {
        ok: false,
        remainingDays,
        reason: `ইউজারনেম বা পেমেন্ট নম্বর বদলাতে আরও ${remainingDays} দিন অপেক্ষা করতে হবে`
      };
    }
    return { ok: true, remainingDays: 0 };
  },

  // ফোন নম্বর যাচাই ছাড়া পাসওয়ার্ড, নম্বর বা জিমেইল দেখাবে না
  revealCredentialsByPhone(userRecord, inputPhone) {
    if (!userRecord) return { ok: false, reason: "অ্যাকাউন্ট পাওয়া যায়নি" };
    const cleanIn = String(inputPhone || "").replace(/\s+/g, "");
    const cleanSaved = String(userRecord.phone || "").replace(/\s+/g, "");
    if (!cleanIn || cleanIn !== cleanSaved) {
      return { ok: false, reason: "সঠিক ফোন নম্বর না দিলে তথ্য দেখা যাবে না" };
    }
    return {
      ok: true,
      credentials: {
        phone: userRecord.phone,
        email: userRecord.email,
        password: userRecord.password || userRecord.passwordHash || ""
      }
    };
  },

  // মনিটাইজেশন: ২,০০০ ফলোয়ার, ১,০০০ ভিউ = ১ টাকা, টপ-৭ লিডারবোর্ড, ওনার Approve/Reject, মাসে ১ বার পেমেন্ট + স্ক্রিনশট + টিক লক ও ২৫ তারিখে রিসেট
  getMonetizationSummary(user, usersList = []) {
    const followers = user?.followersCount || 0;
    const validViews = user?.validViewsCount || 0;
    const eligible = followers >= this.limitsAndMonetization.minFollowersForMonetization;
    const earnedTk =
      Math.floor(validViews / this.limitsAndMonetization.viewsPerTk) *
      this.limitsAndMonetization.tkPerUnit;

    const top7 = [...usersList]
      .filter((u) => !u.isDeleted)
      .sort((a, b) => (b.validViewsCount || 0) - (a.validViewsCount || 0))
      .slice(0, this.limitsAndMonetization.leaderboardTopCount);

    return {
      followers,
      requiredFollowers: this.limitsAndMonetization.minFollowersForMonetization,
      eligible,
      validViews,
      earnedTk,
      payoutResetDay: this.limitsAndMonetization.payoutResetDayOfMonth,
      top7Leaderboard: top7
    };
  },

  // বাফার কিউ (১০০০ / ৫০০)
  pushToBuffer(list, item, maxSize) {
    const arr = Array.isArray(list) ? [...list, item] : [item];
    return arr.length > maxSize ? arr.slice(arr.length - maxSize) : arr;
  }
};
