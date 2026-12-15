// BB Go - ওয়েব/অ্যাপ এন্ট্রি, সাইন-ইন/লগইন পরবর্তী ভিডিও প্লে -> হোম স্ক্রিন, ১০০% ডাউনলোড ও এককালীন ওয়াটারমার্ক লক
export const BB_GO_FULL_FLOW = {
  ownerEmail: "mn7727051@gmail.com",
  brandName: "BB Go",
  fallbackLogo: "assets/bb-go-logo.png",
  splashBackground: "#000000",

  isVerifiedOwner(user) {
    if (!user) return false;
    const email = String(user.email || "").trim().toLowerCase();
    return user.role === "owner" && email === this.ownerEmail.toLowerCase();
  },

  // অ্যাডমিন ইয়ায় একবার ওয়াটারমার্ক ভিডিও সেট করা (দ্বিতীয়বার পরিবর্তন বা ডিলিট করা যাবে না)
  lockAdminWatermarkVideoOnce(state, actorUser, videoInput) {
    if (!this.isVerifiedOwner(actorUser)) {
      return {
        ok: false,
        reason: "শুধুমাত্র Owner অ্যাডমিন প্যানেল থেকে ওয়াটারমার্ক ভিডিও সেট করতে পারবে"
      };
    }

    if (state.adminWatermarkLocked || state.adminWatermarkVideo) {
      return {
        ok: false,
        reason: "ওয়াটারমার্ক ভিডিও ইতিমধ্যে একবারে সেট ও লক করা আছে; দ্বিতীয়বার পরিবর্তন বা ডিলিট করা যাবে না"
      };
    }

    const videoRef =
      typeof videoInput === "string"
        ? videoInput.trim()
        : videoInput?.url || videoInput?.path || videoInput?.name || "";

    if (!videoRef) {
      return {
        ok: false,
        reason: "ওয়াটারমার্ক ভিডিও ফাইল বা লিংক/পাথ প্রয়োজন"
      };
    }

    state.adminWatermarkVideo = videoRef;
    state.adminWatermarkLocked = true;
    state.adminWatermarkEditable = false;
    state.adminWatermarkDeletable = false;
    state.adminWatermarkOptionVisible = false;
    state.adminWatermarkSetAt = Date.now();

    return {
      ok: true,
      watermarkVideo: state.adminWatermarkVideo,
      lockedOnce: true,
      canChangeAgain: false,
      canDelete: false,
      optionVisible: false
    };
  },

  // ওয়েব লিংক, ক্রোম বা শর্টকাট অ্যাপে চাপলে কালো ব্যাকগ্রাউন্ডে ভিডিও প্লে করে মূল স্ক্রিনে নেওয়া
  openAppOrWebWithSplash(state, source = "web_or_shortcut") {
    const activeVideo = state?.adminWatermarkVideo || this.fallbackLogo;
    return {
      ok: true,
      entrySource: source,
      splashScreen: {
        backgroundColor: this.splashBackground,
        videoSrc: activeVideo,
        autoPlay: true,
        playsInline: true,
        lockedWatermark: true,
        canRemoveWatermark: false
      },
      afterVideoEndsRoute: "main_home_dashboard"
    };
  },

  // সাইন ইন বা লগইন সম্পন্ন হওয়ার পরও সামনে ভিডিও প্লে হয়ে তারপর হোম স্ক্রিনে যাওয়া
  afterSignInOrLoginPlayVideoThenHome(state, authAction = "login", user = null) {
    const activeVideo = state?.adminWatermarkVideo || this.fallbackLogo;
    return {
      ok: true,
      authAction,
      userId: user?.id || null,
      preHomeVideoScreen: {
        backgroundColor: this.splashBackground,
        videoSrc: activeVideo,
        autoPlay: true,
        playsInline: true,
        lockedWatermark: true
      },
      nextScreen: "main_home_dashboard"
    };
  },

  // ভিডিও ডাউনলোডের ০% থেকে ১০০% লোডিং চলাকালীন ও গ্যালারিতে সেভ হওয়া ফাইলে ওয়াটারমার্ক যুক্ত করা
  trackDownloadWithWatermark(state, videoItem, loadingPercent = 0) {
    const progress = Math.max(0, Math.min(100, Number(loadingPercent) || 0));
    const activeVideo = state?.adminWatermarkVideo || this.fallbackLogo;

    return {
      ok: true,
      videoId: videoItem?.id || null,
      videoTitle: videoItem?.title || "BB Go Video",
      loadingPercent: progress,
      loadingVideoActive: progress < 100,
      downloadCompleted: progress >= 100,
      galleryWatermark: {
        enabled: true,
        brand: this.brandName,
        watermarkVideo: activeVideo,
        lockedOnce: true,
        canRemove: false
      }
    };
  }
};
