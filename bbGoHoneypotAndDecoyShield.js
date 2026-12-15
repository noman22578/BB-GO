/**
 * bbGoHoneypotAndDecoyShield.js
 * হানিপট ফাঁদ, ভুয়া (Decoy) রেসপন্স ও সন্দেহজনক বট/হ্যাকার আচরণ প্রতিরোধ
 */

const BBGoHoneypotAndDecoyShield = (() => {
  const TRAP_STORAGE_KEY = "bbgo_honeypot_traps_v1";
  const MIN_SUBMIT_GAP_MS = 1200; // ১.২ সেকেন্ডের কম সময়ে পরপর ফর্ম সাবমিট করলে সন্দেহজনক

  let lastAttemptAt = 0;

  function readTraps() {
    try {
      const raw = localStorage.getItem(TRAP_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function writeTraps(list) {
    try {
      localStorage.setItem(TRAP_STORAGE_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  function generateFakeDecoyPayload(reasonCode = "DECOY_TRIG") {
    const fakeHex = Array.from({ length: 16 }, (_, i) =>
      ((Date.now() + i * 37) % 16).toString(16)
    ).join("");

    return {
      ok: false,
      decoy: true,
      code: reasonCode,
      fakeSessionToken: "decoy_tok_" + fakeHex,
      fakeVaultRef: "vault_null_" + fakeHex.slice(0, 8),
      message: "অনুমোদন যাচাই ব্যর্থ হয়েছে। নিরাপত্তা নিয়ম অনুযায়ী অনুরোধটি আটকে দেওয়া হয়েছে।"
    };
  }

  function logTrapHit(kind, details, identifier = "unknown") {
    const traps = readTraps();
    traps.unshift({
      id: "trap_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      kind,
      details,
      identifier: String(identifier || "unknown").slice(0, 80),
      at: new Date().toISOString()
    });
    if (traps.length > 200) traps.length = 200;
    writeTraps(traps);

    // যদি BBGoHardAuthFortress যুক্ত থাকে, তাহলে সন্দেহজনক চেষ্টায় ৩ দিনের লক সক্রিয় করবে
    if (typeof window !== "undefined" && window.BBGoHardAuthFortress) {
      const targetId = identifier && identifier !== "unknown" ? `threat:${identifier}` : "threat:honeypot";
      // login/signUp-এর মাধ্যমেও লক হয়; এখানে সরাসরি অবৈধ ইনপুট দিয়ে লক ট্রিগার করা হচ্ছে
      window.BBGoHardAuthFortress.login({
        email: "<script>trap</script>",
        phone: "0000000000",
        password: "trap"
      });
      void targetId;
    }
  }

  // ফর্মের লুকানো হানিপট ঘরে কিছু লেখা হয়েছে কি না যাচাই
  function inspectHoneypotField(trapValue, identifier = "unknown") {
    const cleaned = String(trapValue ?? "").trim();
    if (cleaned.length > 0) {
      logTrapHit("HONEYPOT_FILLED", "লুকানো হানিপট ঘরে ইনপুট পাওয়া গেছে", identifier);
      return {
        triggered: true,
        decoyResponse: generateFakeDecoyPayload("HP_TRAP_01")
      };
    }
    return { triggered: false };
  }

  // খুব দ্রুত বা সন্দেহজনকভাবে ফর্ম সাবমিট করা হচ্ছে কি না যাচাই
  function inspectSubmissionPace(identifier = "unknown") {
    const now = Date.now();
    const diff = now - lastAttemptAt;
    lastAttemptAt = now;

    if (diff > 0 && diff < MIN_SUBMIT_GAP_MS) {
      logTrapHit("RAPID_BOT_BURST", `অস্বাভাবিক দ্রুত রিকোয়েস্ট (${diff}ms ব্যবধানে)`, identifier);
      return {
        triggered: true,
        decoyResponse: generateFakeDecoyPayload("RATE_TRAP_02")
      };
    }
    return { triggered: false };
  }

  // ফর্মের ভেতরে অদৃশ্য হানিপট ইনপুট ঘর তৈরি করারhelper
  function attachHoneypotToForm(formElement, fieldName = "bbgo_verify_trap") {
    if (!formElement || typeof document === "undefined") return null;

    let trapInput = formElement.querySelector(`input[name="${fieldName}"]`);
    if (!trapInput) {
      trapInput = document.createElement("input");
      trapInput.type = "text";
      trapInput.name = fieldName;
      trapInput.autocomplete = "off";
      trapInput.tabIndex = -1;
      trapInput.setAttribute("aria-hidden", "true");
      trapInput.style.position = "absolute";
      trapInput.style.left = "-9999px";
      trapInput.style.width = "1px";
      trapInput.style.height = "1px";
      trapInput.style.opacity = "0";
      trapInput.style.pointerEvents = "none";
      formElement.appendChild(trapInput);
    }
    return trapInput;
  }

  // ফর্ম সাবমিটের আগে হানিপট + গতি + BBGoHardAuthFortress একসাথে চালানো
  function guardAuthAction({ actionType = "login", payload = {}, trapValue = "" }) {
    const identifier = payload.email || payload.phone || "unknown";

    const paceCheck = inspectSubmissionPace(identifier);
    if (paceCheck.triggered) {
      return paceCheck.decoyResponse;
    }

    const hpCheck = inspectHoneypotField(trapValue, identifier);
    if (hpCheck.triggered) {
      return hpCheck.decoyResponse;
    }

    if (typeof window !== "undefined" && window.BBGoHardAuthFortress) {
      if (actionType === "signup") {
        return window.BBGoHardAuthFortress.signUp(payload);
      }
      if (actionType === "logout") {
        return window.BBGoHardAuthFortress.logout();
      }
      return window.BBGoHardAuthFortress.login(payload);
    }

    return generateFakeDecoyPayload("AUTH_MISSING");
  }

  function getTrapLogs() {
    return readTraps();
  }

  return {
    attachHoneypotToForm,
    inspectHoneypotField,
    inspectSubmissionPace,
    guardAuthAction,
    generateFakeDecoyPayload,
    getTrapLogs
  };
})();

if (typeof window !== "undefined") {
  window.BBGoHoneypotAndDecoyShield = BBGoHoneypotAndDecoyShield;
}
