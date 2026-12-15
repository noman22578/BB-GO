// BB Go - ব্যাকপ্রেসার কিউ, টোকেন-বকেট চাপ নিয়ন্ত্রণ, নরমাল ইউজারের ডাটা লিক প্রতিরোধ ও নিরবচ্ছিন্ন প্রসেসিং ইঞ্জিন
export const BB_GO_RESILIENCE_AND_DATA_FORTRESS = {
  fortressConfig: {
    // নিজের গতিতে চলার জন্য একসাথে সক্রিয় প্রসেসিং স্লট ও কিউ সীমা (চাপ বাড়লে অতিরিক্তগুলো দ্রুত ডিসকার্ড করে সার্ভার বাঁচাবে)
    maxConcurrentJobs: 64,
    maxQueuedJobs: 500,
    jobTimeoutMs: 4000,

    // টোকেন বাকেট (প্রতি সেকেন্ডে নির্দিষ্ট টোকেন, অতিরিক্ত চাপ এলে ব্লক/থ্রটল)
    bucketCapacity: 120,
    refillTokensPerSecond: 60,

    // সংবেদনশীল ফিল্ড যা নরমাল ইউজার বা সাধারণ আউটপুটে কখনোই যাবে না
    sensitiveUserFields: [
      "password",
      "passwordHash",
      "passwordKey",
      "phone",
      "email",
      "privateChats",
      "userBoxes",
      "secretToken",
      "sessionKey"
    ]
  },

  // টোকেন বাকেট তৈরি ও হালনাগাদ
  createRateBucket(nowMs = Date.now()) {
    return {
      tokens: this.fortressConfig.bucketCapacity,
      lastRefillMs: nowMs
    };
  },

  consumeBucketToken(bucket, cost = 1, nowMs = Date.now()) {
    const cap = this.fortressConfig.bucketCapacity;
    const rate = this.fortressConfig.refillTokensPerSecond;
    const elapsedSec = Math.max(0, (nowMs - (bucket.lastRefillMs || nowMs)) / 1000);

    bucket.tokens = Math.min(cap, (bucket.tokens ?? cap) + elapsedSec * rate);
    bucket.lastRefillMs = nowMs;

    if (bucket.tokens < cost) {
      return {
        allowed: false,
        remainingTokens: Math.floor(bucket.tokens),
        reason: "অতিরিক্ত চাপ শনাক্ত; সার্ভার নিজের গতিতে চলতে সাময়িক থ্রটল সক্রিয় করেছে"
      };
    }

    bucket.tokens -= cost;
    return {
      allowed: true,
      remainingTokens: Math.floor(bucket.tokens)
    };
  },

  // ব্যাকপ্রেসার কন্ট্রোলার: প্রচণ্ড চাপ এলেও সার্ভার/অ্যাপকে ধসে পড়া থেকে বাঁচিয়ে নিজের গতিতে চালানো
  createBackpressureController() {
    return {
      activeCount: 0,
      queue: [],
      droppedCount: 0,
      processedCount: 0
    };
  },

  enqueueProtectedTask(ctrl, taskFn, nowMs = Date.now()) {
    if (typeof taskFn !== "function") {
      return { ok: false, status: "invalid_task" };
    }

    // কিউ ভরে গেলে নতুন অতিরিক্ত চাপ সাথে সাথে ফিরিয়ে দেবে (মেমোরি/সার্ভার ক্র্যাশ ঠেকাতে)
    if (ctrl.queue.length >= this.fortressConfig.maxQueuedJobs) {
      ctrl.droppedCount += 1;
      return {
        ok: false,
        status: "overload_shed",
        droppedCount: ctrl.droppedCount,
        reason: "চাপ সীমার বাইরে; সার্ভার সুরক্ষায় অতিরিক্ত রিকোয়েস্ট বাদ দেওয়া হয়েছে"
      };
    }

    ctrl.queue.push({ taskFn, enqueuedAt: nowMs });
    return this.drainQueue(ctrl);
  },

  drainQueue(ctrl) {
    const executed = [];
    while (
      ctrl.activeCount < this.fortressConfig.maxConcurrentJobs &&
      ctrl.queue.length > 0
    ) {
      const item = ctrl.queue.shift();
      ctrl.activeCount += 1;

      try {
        const output = item.taskFn();
        ctrl.processedCount += 1;
        executed.push({ ok: true, output });
      } catch (err) {
        executed.push({
          ok: false,
          recovered: true,
          error: String(err?.message || "task_error")
        });
      } finally {
        ctrl.activeCount = Math.max(0, ctrl.activeCount - 1);
      }
    }

    return {
      ok: true,
      activeCount: ctrl.activeCount,
      pendingInQueue: ctrl.queue.length,
      processedCount: ctrl.processedCount,
      droppedCount: ctrl.droppedCount,
      executed
    };
  },

  // নরমাল ইউজারের ব্যক্তিগত ডাটা সুরক্ষা: অন্য কারও হাতে বা পাবলিক ভিউতে কোনো গোপন তথ্য না যাওয়া
  sanitizePublicUserProfile(targetUser, requesterUser = null) {
    if (!targetUser || typeof targetUser !== "object") return null;

    const isSelf =
      requesterUser &&
      targetUser.id !== undefined &&
      String(requesterUser.id) === String(targetUser.id);

    const safeView = {
      id: targetUser.id,
      username: targetUser.username || "",
      name: targetUser.name || "",
      accountVisibility: targetUser.accountVisibility || "public",
      followersCount: targetUser.followersCount || 0,
      validViewsCount: targetUser.validViewsCount || 0,
      role: targetUser.role === "owner" ? "owner" : "user"
    };

    // নিজের প্রোফাইল হলেও পাসওয়ার্ড বা সিক্রেট কী কখনোই সরাসরি পাবলিক অবজেক্টে ফাঁস হবে না
    if (isSelf) {
      safeView.isSelf = true;
    }

    return safeView;
  },

  // কোনো অবজেক্ট থেকে সংবেদনশীল ফিল্ড গভীরভাবে মুছে ফেলা (Log/Response/Export সুরক্ষা)
  redactSensitiveData(data, depth = 0) {
    if (depth > 8 || data === null || typeof data !== "object") {
      return data;
    }

    if (Array.isArray(data)) {
      return data.map((entry) => this.redactSensitiveData(entry, depth + 1));
    }

    const cleanObj = {};
    for (const [key, val] of Object.entries(data)) {
      const lowerKey = String(key).toLowerCase();
      const isForbidden = this.fortressConfig.sensitiveUserFields.some(
        (f) => f.toLowerCase() === lowerKey
      );
      if (isForbidden) {
        cleanObj[key] = "[REDACTED]";
      } else {
        cleanObj[key] = this.redactSensitiveData(val, depth + 1);
      }
    }
    return cleanObj;
  },

  // কড়া ডাটা আইসোলেশন: শুধুমাত্র অনুমোদিত মালিকই নিজের ব্যক্তিগত ডাটা/বক্স/হিস্ট্রি দেখতে পারবে
  enforceStrictDataOwnership(requesterUser, ownerUserId, resourceData = null) {
    if (!requesterUser || !requesterUser.id) {
      return { allowed: false, data: null, reason: "লগইন ছাড়া ব্যক্তিগত ডাটা দেখা যাবে না" };
    }

    if (String(requesterUser.id) !== String(ownerUserId)) {
      return {
        allowed: false,
        data: null,
        reason: "অন্য ইউজারের ব্যক্তিগত ডাটা দেখার কোনো অনুমতি নেই"
      };
    }

    return {
      allowed: true,
      data: this.redactSensitiveData(resourceData)
    };
  }
};
