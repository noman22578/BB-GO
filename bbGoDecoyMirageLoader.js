/**
 * bbGoDecoyMirageLoader.js
 * ১. bbGoHardAuthFortress.js ও bbGoHoneypotAndDecoyShield.js লোড করার কোড যুক্ত
 * ২. মূল ইউজারদের স্বাভাবিক কাজ বজায় রাখা
 * ৩. সন্দেহজনক/বট/হ্যাকার আচরণে উল্টাপাল্টা নকল ফাইল ও কোড দেখানো
 */

const BBGoDecoyMirageLoader = (() => {
  const TARGET_SCRIPTS = [
    "./bbGoHardAuthFortress.js",
    "./bbGoHoneypotAndDecoyShield.js"
  ];

  const DECOY_FILES_AND_CODE = [
    {
      fakeFile: "phantom_vault_override_99.js",
      fakeCode: "const bypass = false; // void_signal: 0xDEADBEEF; return null;"
    },
    {
      fakeFile: "mirage_key_cache_x01.json",
      fakeCode: "{\"status\":\"rotated\",\"key\":\"null_mirage_0000\",\"active\":false}"
    },
    {
      fakeFile: "echo_gateway_dummy.ts",
      fakeCode: "export function ping(){ return '0x00_ECHO_LOOP'; }"
    },
    {
      fakeFile: "scrambled_route_map_v0.js",
      fakeCode: "const routes = ['/void/a', '/null/b', '/loop/c']; // decoy only"
    }
  ];

  // ওই দুইটা ফাইল/কোড ডাইনামিকভাবে যুক্ত করার অংশ
  function attachCoreSecurityScripts() {
    if (typeof document === "undefined") return;

    TARGET_SCRIPTS.forEach((srcPath) => {
      const exists = Array.from(document.scripts || []).some(
        (s) => s.getAttribute("src") === srcPath
      );
      if (!exists) {
        const tag = document.createElement("script");
        tag.src = srcPath;
        tag.defer = true;
        document.body ? document.body.appendChild(tag) : document.head.appendChild(tag);
      }
    });
  }

  function looksLikeHackerOrBot(inputText = "", rapidCount = 0) {
    const sample = String(inputText || "");
    const suspicious =
      /<script/i.test(sample) ||
      /javascript:/i.test(sample) ||
      /union\s+select/i.test(sample) ||
      /drop\s+table/i.test(sample) ||
      /or\s+1\s*=\s*1/i.test(sample) ||
      /\b(eval|document\.cookie|localStorage\.clear)\b/i.test(sample) ||
      rapidCount >= 3;

    return suspicious;
  }

  // মূল ইউজার স্বাভাবিক কাজ করলে সাধারণ/স্বাভাবিক অবস্থা দেয়;
  // সন্দেহজনক/বট/হ্যাকার হলে উল্টাপাল্টা নকল ফাইল ও কোড দেয়
  function evaluateAccess({ isTrustedUser = true, sampleInput = "", rapidAttempts = 0 } = {}) {
    if (isTrustedUser && !looksLikeHackerOrBot(sampleInput, rapidAttempts)) {
      return {
        mode: "NORMAL_USER",
        allowNormalFlow: true,
        message: "স্বাভাবিক ব্যবহারকারী হিসেবে কাজ চালিয়ে যাওয়া যাবে।"
      };
    }

    const shuffled = [...DECOY_FILES_AND_CODE].sort(() => Math.random() - 0.5);
    return {
      mode: "DECOY_MIRAGE",
      allowNormalFlow: false,
      message: "অস্বাভাবিক বা সন্দেহজনক আচরণ ধরা পড়েছে—নকল ফাইল ও বিভ্রান্তিকর কোড সক্রিয় করা হয়েছে।",
      decoyFiles: shuffled
    };
  }

  // পেজে কোনো বক্স/কন্টেইনার দিলে সেখানে উল্টাপাল্টা নকল ফাইল ও কোড দেখানোরhelper
  function renderDecoyView(containerElement, sampleInput = "", rapidAttempts = 0) {
    if (!containerElement) return null;
    const result = evaluateAccess({
      isTrustedUser: false,
      sampleInput,
      rapidAttempts
    });

    containerElement.innerHTML = "";
    const box = document.createElement("div");
    box.style.fontFamily = "monospace";
    box.style.padding = "12px";
    box.style.border = "1px dashed #888";

    const title = document.createElement("div");
    title.textContent = result.message;
    box.appendChild(title);

    result.decoyFiles.forEach((item) => {
      const line = document.createElement("pre");
      line.textContent = `[${item.fakeFile}] -> ${item.fakeCode}`;
      box.appendChild(line);
    });

    containerElement.appendChild(box);
    return result;
  }

  // শুরুতেই দুইটা স্ক্রিপ্ট যুক্ত করার চেষ্টা
  if (typeof window !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", attachCoreSecurityScripts);
    } else {
      attachCoreSecurityScripts();
    }
    window.BBGoDecoyMirageLoader = BBGoDecoyMirageLoader;
  }

  return {
    attachCoreSecurityScripts,
    looksLikeHackerOrBot,
    evaluateAccess,
    renderDecoyView
  };
})();
