// BB Go - আল্ট্রা সিকিউরিটি ও ক্র্যাশ শিল্ড (Prototype Pollution গার্ড, ডিপ ইনজেকশন ফিল্টার, পে-লোড ডেপথ চেক, ডাবল-এক্সটেনশন ব্লক ও হেলথ রিকভারি)
export const BB_GO_ULTRA_SECURITY_SHIELD = {
  shieldConfig: {
    maxPayloadDepth: 6,
    maxTextLength: 4000,
    maxJsonBytes: 2_000_000,
    maxMediaSizeBytes: 250 * 1024 * 1024, // ২৫০ MB ডিফল্ট সীমা
    blockedExecutableExtensions: [
      ".exe",
      ".bat",
      ".cmd",
      ".sh",
      ".bash",
      ".ps1",
      ".vbs",
      ".vbe",
      ".scr",
      ".apk",
      ".msi",
      ".jar",
      ".php",
      ".phtml",
      ".jsp",
      ".asp",
      ".aspx",
      ".dll",
      ".so",
      ".dylib"
    ],
    dangerousKeys: ["__proto__", "constructor", "prototype"],
    suspiciousPatterns: [
      /<\s*script\b[^>]*>/i,
      /<\s*\/\s*script\s*>/i,
      /<\s*(iframe|object|embed|link|meta|base)\b[^>]*>/i,
      /javascript\s*:/i,
      /data\s*:\s*text\/html/i,
      /vbscript\s*:/i,
      /on[a-z]+\s*=/i,
      /(\beval\s*\(|\bnew\s+Function\s*\()/i,
      /(document\.cookie|window\.location|localStorage|sessionStorage)/i,
      /(\bunion\b\s+(all\s+)?\bselect\b|\bdrop\b\s+\b(table|database)\b|\binsert\b\s+\binto\b|\bdelete\b\s+\bfrom\b|\balter\b\s+\btable\b)/i,
      /(\.\.\/|\.\.\\)/g
    ],
    circuitBreakerThreshold: 15,
    circuitResetMs: 30 * 1000
  },

  // ক্র্যাশ না করে নিরাপদে ফাংশন চালানো (Sync ও Promise/Async উভয়ই নিরাপদে ধরে)
  safeRun(fn, fallbackValue = null, contextLabel = "bb_go_ultra_operation") {
    try {
      if (typeof fn !== "function") {
        return {
          ok: false,
          recovered: true,
          context: contextLabel,
          data: fallbackValue,
          reason: "অবৈধ অপারেশন; সিস্টেম ক্র্যাশ না করে নিরাপদ অবস্থায় রাখা হয়েছে"
        };
      }

      const result = fn();

      if (result && typeof result.then === "function") {
        return result.catch((asyncErr) => ({
          ok: false,
          recovered: true,
          context: contextLabel,
          data: fallbackValue,
          reason: "অ্যাসিঙ্ক ত্রুটি ধরা পড়েছে; সিস্টেম ক্র্যাশ ঠেকাতে নিরাপদে রিকভার করা হয়েছে",
          errorMessage: String(asyncErr?.message || "async_unknown_error")
        }));
      }

      return {
        ok: true,
        recovered: false,
        context: contextLabel,
        data: result
      };
    } catch (err) {
      return {
        ok: false,
        recovered: true,
        context: contextLabel,
        data: fallbackValue,
        reason: "অপ্রত্যাশিত ত্রুটি ধরা পড়েছে; সার্ভার/অ্যাপ ক্র্যাশ ঠেকাতে সেফ মোডে রিকভার করা হয়েছে",
        errorMessage: String(err?.message || "unknown_error")
      };
    }
  },

  // নেস্টেড অবজেক্টের গভীরতা ও বিপজ্জনক কী (__proto__, constructor, prototype) পরীক্ষা
  inspectPayloadStructure(input, currentDepth = 0, seen = new WeakSet()) {
    if (input === null || typeof input !== "object") {
      return { safe: true, depth: currentDepth, issues: [] };
    }

    if (seen.has(input)) {
      return { safe: false, depth: currentDepth, issues: ["circular_reference_detected"] };
    }

    if (currentDepth > this.shieldConfig.maxPayloadDepth) {
      return {
        safe: false,
        depth: currentDepth,
        issues: ["max_payload_depth_exceeded"]
      };
    }

    seen.add(input);
    const issues = [];

    for (const key of Object.keys(input)) {
      if (this.shieldConfig.dangerousKeys.includes(String(key).toLowerCase())) {
        issues.push(`dangerous_key:${key}`);
        continue;
      }

      const childRes = this.inspectPayloadStructure(input[key], currentDepth + 1, seen);
      if (!childRes.safe) {
        issues.push(...childRes.issues);
      }
    }

    return {
      safe: issues.length === 0,
      depth: currentDepth,
      issues
    };
  },

  // XSS, Script/SQL ইনজেকশন, Path Traversal ও অতিরিক্ত বড় টেক্সট থেকে ইনপুট পরিষ্কার করা
  sanitizeInput(rawInput, maxLen = null) {
    const limit = maxLen || this.shieldConfig.maxTextLength;
    if (rawInput === null || rawInput === undefined) return "";

    let cleaned = String(rawInput).replace(/\0/g, "");
    if (cleaned.length > limit) {
      cleaned = cleaned.slice(0, limit);
    }

    cleaned = cleaned.replace(/(\.\.\/|\.\.\\)/g, "");
    cleaned = cleaned.replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, "");
    cleaned = cleaned.replace(/<\s*(iframe|object|embed)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
    cleaned = cleaned.replace(/<\s*(iframe|object|embed|link|meta|base)\b[^>]*\/?>/gi, "");
    cleaned = cleaned.replace(/(javascript|vbscript)\s*:/gi, "");
    cleaned = cleaned.replace(/data\s*:\s*text\/html[^,]*,/gi, "");
    cleaned = cleaned.replace(/\bon[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");

    return cleaned.trim();
  },

  // হ্যাকিং বা ম্যালওয়্যার পেলোড শনাক্তকরণ
  detectMaliciousPayload(input) {
    const hits = [];

    if (input && typeof input === "object") {
      const structCheck = this.inspectPayloadStructure(input);
      if (!structCheck.safe) {
        hits.push(...structCheck.issues);
      }
    }

    let text = "";
    try {
      text = typeof input === "string" ? input : JSON.stringify(input || {});
    } catch {
      hits.push("unserializable_or_circular_payload");
      return {
        suspicious: true,
        threatCount: hits.length,
        threats: hits
      };
    }

    for (const pattern of this.shieldConfig.suspiciousPatterns) {
      if (pattern.test(text)) {
        hits.push(String(pattern));
      }
    }

    if (text.length > this.shieldConfig.maxTextLength * 4) {
      hits.push("oversized_payload_flood");
    }

    return {
      suspicious: hits.length > 0,
      threatCount: hits.length,
      threats: hits
    };
  },

  // আপলোড বা মিডিয়া ফাইলে ক্ষতিকর এক্সটেনশন, ডাবল এক্সটেনশন ও সাইজ যাচাই
  validateSafeMediaFile(fileMeta) {
    const rawName = String(fileMeta?.name || fileMeta?.path || fileMeta?.url || "").trim();
    const name = rawName.toLowerCase();

    if (!name) {
      return { safe: false, reason: "ফাইলের নাম বা পাথ পাওয়া যায়নি" };
    }

    const threatCheck = this.detectMaliciousPayload(name);
    if (threatCheck.suspicious) {
      return {
        safe: false,
        reason: "সন্দেহজনক কোড, স্ক্রিপ্ট বা পাথ শনাক্ত হওয়ায় ফাইলটি ব্লক করা হয়েছে"
      };
    }

    // সরাসরি ক্ষতিকর এক্সটেনশন চেক
    const directBlocked = this.shieldConfig.blockedExecutableExtensions.some((ext) =>
      name.endsWith(ext)
    );
    if (directBlocked) {
      return {
        safe: false,
        reason: "এক্সিকিউটেবল বা সম্ভাব্য ক্ষতিকর ফাইল ফরম্যাট অনুমোদিত নয়"
      };
    }

    // ডাবল এক্সটেনশন (যেমন video.mp4.exe বা pic.jpg.php) চেক
    const parts = name.split("?")[0].split(".");
    if (parts.length > 2) {
      for (let i = 1; i < parts.length - 1; i++) {
        const midExt = `.${parts[i]}`;
        if (this.shieldConfig.blockedExecutableExtensions.includes(midExt)) {
          return {
            safe: false,
            reason: "সন্দেহজনক ডাবল-এক্সটেনশন ফাইল ব্লক করা হয়েছে"
          };
        }
      }
    }

    // ফাইল সাইজ সীমা চেক (যদি size দেওয়া থাকে)
    if (typeof fileMeta?.size === "number") {
      if (fileMeta.size <= 0) {
        return { safe: false, reason: "খালি ফাইল গ্রহণযোগ্য নয়" };
      }
      if (fileMeta.size > this.shieldConfig.maxMediaSizeBytes) {
        return { safe: false, reason: "ফাইলের সাইজ অনুমোদিত সর্বোচ্চ সীমা অতিক্রম করেছে" };
      }
    }

    return { safe: true, fileName: name };
  },

  // সার্কিট ব্রেকার: অতিরিক্ত ত্রুটি বা চাপ বাড়লে সিস্টেমকে ধসে পড়া থেকে বাঁচানো
  evaluateCircuitBreaker(breakerState, isErrorEvent = false, nowMs = Date.now()) {
    breakerState.errorTimestamps = breakerState.errorTimestamps || [];
    breakerState.openUntil = breakerState.openUntil || null;

    if (breakerState.openUntil && nowMs < breakerState.openUntil) {
      return {
        circuitOpen: true,
        retryAfterMs: breakerState.openUntil - nowMs,
        reason: "সার্ভার ও সিস্টেমকে ক্র্যাশ থেকে বাঁচাতে সাময়িক সার্কিট সুরক্ষা সক্রিয় আছে"
      };
    }

    if (breakerState.openUntil && nowMs >= breakerState.openUntil) {
      breakerState.openUntil = null;
      breakerState.errorTimestamps = [];
    }

    if (isErrorEvent) {
      breakerState.errorTimestamps.push(nowMs);
      breakerState.errorTimestamps = breakerState.errorTimestamps.filter(
        (ts) => nowMs - ts < this.shieldConfig.circuitResetMs
      );

      if (breakerState.errorTimestamps.length >= this.shieldConfig.circuitBreakerThreshold) {
        breakerState.openUntil = nowMs + this.shieldConfig.circuitResetMs;
        return {
          circuitOpen: true,
          retryAfterMs: this.shieldConfig.circuitResetMs,
          reason: "অতিরিক্ত ত্রুটির চাপ শনাক্ত হওয়ায় সিস্টেম সুরক্ষার জন্য সাময়িক বিরতি নেওয়া হয়েছে"
        };
      }
    }

    return {
      circuitOpen: false,
      recentErrors: breakerState.errorTimestamps.length
    };
  },

  // স্ন্যাপশট ব্যাকআপ ও ক্র্যাশ-পরবর্তী স্টেট রিকভারি
  createSafeSnapshot(stateObj, nowMs = Date.now()) {
    try {
      const structCheck = this.inspectPayloadStructure(stateObj || {});
      if (!structCheck.safe) {
        return { ok: false, reason: "অনিরাপদ স্টেট কাঠামো শনাক্ত হওয়ায় স্ন্যাপশট নেওয়া হয়নি" };
      }

      const serialized = JSON.stringify(stateObj || {});
      if (serialized.length > this.shieldConfig.maxJsonBytes) {
        return { ok: false, reason: "স্ন্যাপশট সাইজ নির্ধারিত সীমার বাইরে" };
      }

      return {
        ok: true,
        snapshot: {
          savedAt: nowMs,
          payload: serialized
        }
      };
    } catch {
      return { ok: false, reason: "স্ন্যাপশট তৈরি করা যায়নি" };
    }
  },

  restoreFromSnapshot(snapshot, fallbackState = {}) {
    if (!snapshot || typeof snapshot.payload !== "string" || !snapshot.payload) {
      return { ok: false, restored: false, state: fallbackState };
    }

    if (snapshot.payload.length > this.shieldConfig.maxJsonBytes) {
      return {
        ok: false,
        restored: false,
        state: fallbackState,
        reason: "স্ন্যাপশট সাইজ অতিরিক্ত বড়; নিরাপদ ফলব্যাক স্টেট লোড করা হয়েছে"
      };
    }

    try {
      const parsed = JSON.parse(snapshot.payload);
      const structCheck = this.inspectPayloadStructure(parsed);
      if (!structCheck.safe) {
        return {
          ok: false,
          restored: false,
          state: fallbackState,
          reason: "স্ন্যাপশটে সন্দেহজনক ডেটা পাওয়ায় ফলব্যাক স্টেটে রিকভার করা হয়েছে"
        };
      }

      return {
        ok: true,
        restored: true,
        restoredAt: snapshot.savedAt,
        state: parsed
      };
    } catch {
      return {
        ok: false,
        restored: false,
        state: fallbackState,
        reason: "স্ন্যাপশট ক্ষতিগ্রস্ত; নিরাপদ ফলব্যাক স্টেট লোড করা হয়েছে"
      };
    }
  },

  // সিস্টেম হেলথ ও সুরক্ষা অবস্থা দেখা
  getSystemHealthReport(breakerState = {}, snapshot = null, nowMs = Date.now()) {
    const breakerStatus = this.evaluateCircuitBreaker(breakerState, false, nowMs);
    return {
      healthy: !breakerStatus.circuitOpen,
      circuitBreaker: breakerStatus,
      hasBackupSnapshot: Boolean(snapshot && snapshot.payload),
      lastSnapshotAt: snapshot?.savedAt || null
    };
  }
};
