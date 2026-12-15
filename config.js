// BB Go - মূল সেটিংস ও নিয়মাবলি
export const BB_GO_CONFIG = {
  appName: "BB Go",
  isPrivateRepo: true,

  // মনিটাইজেশন ও ভিউ
  viewsPerBDT: 1000,            // ১০০০ বৈধ ভিউ = ১ টাকা
  minFollowersForApply: 2000, // আবেদনের জন্য ২০০০ ফলোয়ার
  lockMonetizationBeforeApproval: true,
  ownerManualApprovalRequired: true,

  // পেমেন্ট ও রিসেট
  payoutsPerMonth: 1,
  autoResetDayOfMonth: 25,    // প্রতি মাসের ২৫ তারিখে রিসেট
  topLeaderboardCount: 7,     // টপ-৭ লিডারবোর্ড

  // লিমিট ও সুরক্ষা
  maxCommentsPerDay: 120,     // দিনে সর্বোচ্চ ১২০ কমেন্ট
  maxChatHoursPerDay: 3,      // দিনে সর্বোচ্চ ৩ ঘণ্টা চ্যাট
  uniqueViewWindowHours: 24,  // ২৪ ঘণ্টায় ১ ইউজার ১ ভিউ
  cooldownDays: 17,           // ১৭ দিনের কুলডাউন

  // মিডিয়া ও ওনার সুরক্ষা
  downloadWatermarkBrand: "BB Go",
  blockOwnerBadgeForUsers: true,
  blockOwnerLogoAsUserAvatar: true
};
