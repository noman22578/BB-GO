import React, { useEffect, useState } from "react";

import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  deleteUser,
  GoogleAuthProvider,
  signInWithRedirect,
  getRedirectResult
} from "firebase/auth";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  runTransaction,
  where,
  Timestamp
} from "firebase/firestore";

import {
  Home,
  Clapperboard,
  PlusSquare,
  MessageCircle,
  UserRound,
  Heart,
  Send,
  LogOut,
  Bell,
  Bookmark,
  Search,
  Trash2,
  Eye,
  EyeOff,
  HelpCircle,
  Mail,
  LockKeyhole,
  UserPlus,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  X,
  Image as ImageIcon,
  Video,
  MoreHorizontal
} from "lucide-react";

import { auth, db } from "./firebase";
import BottomNavigation from "./components/BottomNavigation";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,24}$/;
const MAX_POST_TEXT = 2000;
const MAX_COMMENT = 1000;
const MAX_MESSAGE = 4000;

const navigation = [
  { id: "home", label: "হোম", icon: Home },
  { id: "shorts", label: "শর্টস", icon: Clapperboard },
  { id: "create", label: "তৈরি", icon: PlusSquare },
  { id: "chat", label: "চ্যাট", icon: MessageCircle },
  { id: "profile", label: "প্রোফাইল", icon: UserRound }
];

const AUTH_STYLES = `
.auth-screen {
  position:relative; isolation:isolate; overflow:hidden;
  min-height:100vh; min-height:100svh; width:100%;
  display:flex; justify-content:center; align-items:center;
  padding:28px 18px; background:#03030a; color:#fff;
}
.auth-screen::before,.auth-screen::after {
  content:""; position:absolute; z-index:-1; pointer-events:none;
  width:75vw; height:230px; border-radius:50%;
  filter:blur(35px); opacity:.5;
}
.auth-screen::before {
  top:-145px; left:-20%; transform:rotate(-18deg);
  background:linear-gradient(90deg,#b000ff,#154dff,#00d9ff);
}
.auth-screen::after {
  bottom:-170px; right:-18%; transform:rotate(-15deg);
  background:linear-gradient(90deg,#b000ff,#154dff,#00d9ff);
}
.auth-glow {
  position:absolute; z-index:-1; pointer-events:none;
  width:75%; height:3px; left:12.5%;
  background:linear-gradient(90deg,transparent,#c000ff,#087dff,#00e5ff,transparent);
  filter:blur(2px); opacity:.8;
}
.auth-glow.top {top:13%}
.auth-glow.bottom {bottom:12%}
.auth-card {
  width:min(100%,470px); position:relative; padding:10px 0;
  border:0; border-radius:0; background:transparent; box-shadow:none;
}
.auth-help-row {display:flex; justify-content:flex-end; margin-bottom:22px}
.auth-help {
  display:inline-flex; align-items:center; gap:9px;
  border:1px solid transparent; border-radius:30px;
  padding:10px 18px; color:#fff; background:
  linear-gradient(#070713,#070713) padding-box,
  linear-gradient(100deg,#d000ff,#087dff) border-box;
  font-size:14px; font-weight:700;
}
.auth-brand {text-align:center; margin:8px 0 28px}
.auth-brand-name {
  font-size:clamp(54px,14vw,78px); line-height:1;
  font-weight:950; letter-spacing:-4px; font-style:italic;
}
.auth-brand-name b {color:#fff}
.auth-brand-name span {
  background:linear-gradient(100deg,#bd00ff,#315bff,#00d9ff);
  -webkit-background-clip:text; background-clip:text; color:transparent;
}
.auth-tagline {margin-top:12px;color:#ddd;font-size:16px;letter-spacing:.4px}
.auth-brand-line {
  width:65%;height:2px;margin:15px auto 0;
  background:linear-gradient(90deg,transparent,#c900ff,#087dff,#00dfff,transparent);
}
.auth-heading {text-align:center;margin-bottom:28px}
.auth-heading h1 {font-size:clamp(27px,7vw,36px);font-weight:850;line-height:1.25}
.auth-heading h1 span {
  background:linear-gradient(100deg,#bd00ff,#315bff,#00d9ff);
  -webkit-background-clip:text;background-clip:text;color:transparent;
}
.auth-heading p {margin-top:10px;color:#a9a9b7;font-size:17px}
.auth-tabs {
  display:grid;grid-template-columns:1fr 1fr;gap:0;
  border:2px solid #343452;border-radius:50px;overflow:hidden;
  margin-bottom:26px;background:rgba(16,16,31,.72);
}
.auth-tabs button {
  min-height:58px;border:0;border-radius:50px;
  display:flex;align-items:center;justify-content:center;gap:12px;
  color:#f4f4fb;background:transparent;font-size:19px;font-weight:800;
}
.auth-tabs button.active {
  color:#fff;background:linear-gradient(105deg,#ca00ef,#3d20ff);
  box-shadow:0 0 22px rgba(160,0,255,.45);
}
.auth-form {display:grid;grid-template-columns:1fr;gap:16px;width:100%}
.auth-input-wrap {
  position:relative;display:flex;align-items:center;
  min-height:62px;border:2px solid #383653;border-radius:22px;
  background:linear-gradient(110deg,rgba(40,22,60,.62),rgba(10,13,32,.78));
  transition:border-color .2s,box-shadow .2s;
}
.auth-input-wrap:focus-within {
  border-color:#8b42ff;box-shadow:0 0 0 3px rgba(139,66,255,.12);
}
.auth-input-wrap svg {flex:0 0 auto;margin-left:20px;color:#fff}
.auth-input-wrap input {
  min-width:0;flex:1;height:58px;border:0!important;outline:0!important;
  background:transparent!important;box-shadow:none!important;
  color:#fff!important;padding:0 16px!important;font-size:17px;
}
.auth-input-wrap input::placeholder {color:#aaa9b8}
.auth-input-wrap button {
  display:grid;place-items:center;width:48px;height:48px;
  border:0;background:transparent;color:#eee;margin-right:6px;
}
.auth-links {
  display:flex;align-items:center;justify-content:space-between;
  gap:12px;margin:2px 8px 4px;
}
.auth-links button {
  border:0;background:transparent;color:#00c9ff;
  font-size:15px;font-weight:750;text-decoration:underline;
  text-underline-offset:5px;
}
.auth-links .help-link {color:#d000ff}
.auth-primary {
  min-height:68px;width:100%;border:0;border-radius:45px;
  color:#fff;font-size:21px;font-weight:850;
  background:linear-gradient(100deg,#c400ef 0%,#3828ff 52%,#00bfff 100%);
  box-shadow:0 8px 28px rgba(0,128,255,.2),0 0 24px rgba(180,0,255,.18);
  display:flex;align-items:center;justify-content:center;gap:14px;
}
.auth-primary:disabled {opacity:.55;cursor:not-allowed}
.auth-divider {
  display:flex;align-items:center;gap:16px;margin:24px 8px 18px;
  color:#fff;font-size:18px;font-weight:850;
}
.auth-divider::before,.auth-divider::after {
  content:"";height:2px;flex:1;background:#85858d;
}
.google-login-button {
  width:100%;min-height:62px;border:2px solid #eee;border-radius:40px;
  display:flex;align-items:center;justify-content:center;gap:15px;
  color:#fff;background:rgba(0,0,0,.45);font-size:18px;font-weight:750;
}
.google-g {
  font-size:33px;font-weight:950;line-height:1;
  font-family:Arial,sans-serif;
  background:conic-gradient(from -45deg,#4285f4 0 25%,#34a853 25% 50%,#fbbc05 50% 75%,#ea4335 75%);
  -webkit-background-clip:text;background-clip:text;color:transparent;
}
.auth-bottom-text {text-align:center;color:#bdbdc8;margin:25px 0 0;font-size:16px}
.auth-bottom-text button {
  display:block;margin:8px auto 0;border:0;background:transparent;
  color:#d000ff;font-size:19px;font-weight:850;
}
.auth-footer {
  display:flex;align-items:center;justify-content:center;gap:14px;
  color:#aaa9b8;margin:50px 0 0;font-size:15px;
}
.auth-footer::before,.auth-footer::after {
  content:"";height:1px;flex:1;background:#494956;
}
.auth-message {
  margin:16px 0 0!important;padding:12px!important;
  border:1px solid rgba(0,210,255,.3);border-radius:12px;
  color:#dceaff!important;background:rgba(25,45,90,.3);
  font-size:14px;line-height:1.5;text-align:center;
  overflow-wrap:anywhere;
}
.auth-message.error {border-color:rgba(255,90,120,.4);color:#ffb5c2!important}
.auth-modal-backdrop {
  position:fixed;inset:0;z-index:200;display:grid;place-items:center;
  padding:20px;background:rgba(0,0,0,.78);
}
.auth-modal {
  width:min(100%,380px);border:1px solid #48406b;border-radius:18px;
  padding:22px;background:#10101d;color:#fff;
}
.auth-modal-head {display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
.auth-modal-head button {border:0;background:transparent;color:#fff}
.auth-modal p {color:#bbb;line-height:1.6}
.auth-modal a {color:#00d5ff}
@media(max-width:380px) {
  .auth-screen{padding:22px 14px}
  .auth-brand{margin-bottom:22px}
  .auth-heading{margin-bottom:22px}
  .auth-tabs button{font-size:16px;min-height:52px}
  .auth-input-wrap{min-height:56px}
  .auth-input-wrap input{height:52px;font-size:15px}
  .auth-primary{min-height:60px}
  .auth-links button{font-size:13px}
}
`;

function formatDate(value) {
  if (!value?.toDate) return "";
  return value.toDate().toLocaleString("bn-BD");
}

function errorMessage(error) {
  console.error("BB GO AUTH ERROR:", error);

  const code = error?.code || "unknown";
  const message = error?.message || "কোনো বিস্তারিত পাওয়া যায়নি";

  const messages = {
    "auth/invalid-email": "ইমেইল ঠিক নয়।",
    "auth/user-not-found": "এই অ্যাকাউন্ট পাওয়া যায়নি।",
    "auth/wrong-password": "পাসওয়ার্ড ভুল।",
    "auth/invalid-credential": "ইমেইল অথবা পাসওয়ার্ড ভুল।",
    "auth/email-already-in-use": "এই ইমেইল আগে ব্যবহার করা হয়েছে।",
    "auth/weak-password": "কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।",
    "auth/too-many-requests": "অনেকবার চেষ্টা হয়েছে। পরে আবার চেষ্টা করুন।",
    "auth/network-request-failed": "ইন্টারনেট সংযোগ পরীক্ষা করুন।",
    "auth/unauthorized-domain": "Firebase-এ এই ডোমেইন অনুমোদন করতে হবে।",
    "auth/popup-blocked": "Google লগইন চালু করা যায়নি। আবার চেষ্টা করুন।",
    "permission-denied": "Firestore Rules অনুমতি দেয়নি।",
    "unavailable": "Firebase সার্ভার পাওয়া যাচ্ছে না।"
  };

  return `${messages[code] || "সমস্যা হয়েছে।"} [${code}] ${message}`;
}

function AuthPanel() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    getRedirectResult(auth).catch((error) => {
      setMessage(errorMessage(error));
      setMessageType("error");
    });
  }, []);

  function notify(text, type = "") {
    setMessage(text);
    setMessageType(type);
  }

  function changeMode(nextMode) {
    setMode(nextMode);
    setMessage("");
    setMessageType("");
    setPassword("");
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    notify("");

    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();
    const cleanName = displayName.trim();

    try {
      if (mode === "reset") {
        await sendPasswordResetEmail(auth, cleanEmail);
        notify("পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে।");
        return;
      }

      if (mode === "signup") {
        if (!USERNAME_PATTERN.test(cleanUsername)) {
          throw new Error("ইউজারনেম ৩-২৪ অক্ষরের হতে হবে। ইংরেজি অক্ষর, সংখ্যা ও _ ব্যবহার করুন।");
        }

        const credential = await createUserWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );

        try {
          await runTransaction(db, async (transaction) => {
            const usernameRef = doc(db, "usernames", cleanUsername);
            const profileRef = doc(db, "profiles", credential.user.uid);
            const existing = await transaction.get(usernameRef);

            if (existing.exists()) {
              throw new Error("এই ইউজারনেম আগে থেকেই নেওয়া হয়েছে।");
            }

            transaction.set(usernameRef, {
              uid: credential.user.uid,
              username: cleanUsername,
              createdAt: serverTimestamp()
            });

            transaction.set(profileRef, {
              uid: credential.user.uid,
              username: cleanUsername,
              displayName: cleanName || cleanUsername,
              bio: "",
              photoURL: "",
              followersCount: 0,
              followingCount: 0,
              isPrivate: false,
              status: "active",
              createdAt: serverTimestamp()
            });
          });

          await updateProfile(credential.user, {
            displayName: cleanName || cleanUsername
          });

          notify("অ্যাকাউন্ট তৈরি হয়েছে।");
        } catch (profileError) {
          try {
            await deleteUser(credential.user);
          } catch {
            await signOut(auth);
          }
          throw profileError;
        }
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  }

  async function googleLogin() {
    if (busy) return;
    setBusy(true);
    notify("");

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithRedirect(auth, provider);
    } catch (error) {
      notify(errorMessage(error), "error");
      setBusy(false);
    }
  }

  return (
    <>
      <style>{AUTH_STYLES}</style>

      <main className="auth-screen">
        <div className="auth-glow top" />
        <div className="auth-glow bottom" />

        <section className="auth-card">
          <div className="auth-help-row">
            <button
              type="button"
              className="auth-help"
              onClick={() => setHelpOpen(true)}
            >
              <HelpCircle size={20} />
              Need Help?
            </button>
          </div>

          <header className="auth-brand">
            <div className="auth-brand-name">
              <b>BB</b> <span>GO</span>
            </div>
            <p className="auth-tagline">Connect · Share · Enjoy</p>
            <div className="auth-brand-line" />
          </header>

          <header className="auth-heading">
            <h1>
              Welcome to <span>BB GO</span>
            </h1>
            <p>
              {mode === "signup"
                ? "Create your account to get started"
                : mode === "reset"
                  ? "Reset your password"
                  : "Sign in to continue"}
            </p>
          </header>

          <div className="auth-tabs">
            <button
              type="button"
              className={mode !== "signup" ? "active" : ""}
              onClick={() => changeMode("login")}
            >
              <UserRound size={22} />
              Login
            </button>

            <button
              type="button"
              className={mode === "signup" ? "active" : ""}
              onClick={() => changeMode("signup")}
            >
              <UserPlus size={23} />
              Sign Up
            </button>
          </div>

          <form className="auth-form" onSubmit={submit}>
            {mode === "signup" && (
              <>
                <label className="auth-input-wrap">
                  <UserRound size={23} />
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    autoComplete="username"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="Unique Username"
                  />
                </label>

                <label className="auth-input-wrap">
                  <UserPlus size={23} />
                  <input
                    type="text"
                    maxLength={60}
                    autoComplete="name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder="Your Name"
                  />
                </label>
              </>
            )}

            <label className="auth-input-wrap">
              <Mail size={23} />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Email Address"
              />
            </label>

            {mode !== "reset" && (
              <label className="auth-input-wrap">
                <LockKeyhole size={23} />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Password"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখান"}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? <EyeOff size={22} /> : <Eye size={22} />}
                </button>
              </label>
            )}

            {mode === "login" && (
              <div className="auth-links">
                <button type="button" onClick={() => changeMode("reset")}>
                  Forgot Password?
                </button>
                <button
                  type="button"
                  className="help-link"
                  onClick={() => setHelpOpen(true)}
                >
                  Need Help?
                </button>
              </div>
            )}

            <button className="auth-primary" type="submit" disabled={busy}>
              {busy ? (
                "Please wait..."
              ) : mode === "signup" ? (
                <>
                  <UserPlus size={24} /> Create Account
                </>
              ) : mode === "reset" ? (
                <>
                  <Mail size={24} /> Send Reset Link
                </>
              ) : (
                <>
                  <ArrowRight size={25} /> Login
                </>
              )}
            </button>
          </form>

          {mode === "login" && (
            <>
              <div className="auth-divider">OR</div>

              <button
                type="button"
                className="google-login-button"
                onClick={googleLogin}
                disabled={busy}
              >
                <span className="google-g">G</span>
                Continue with Google
              </button>

              <p className="auth-bottom-text">
                Don’t have an account?
                <button type="button" onClick={() => changeMode("signup")}>
                  Create Account <ArrowRight size={20} />
                </button>
              </p>
            </>
          )}

          {mode === "signup" && (
            <p className="auth-bottom-text">
              Already have an account?
              <button type="button" onClick={() => changeMode("login")}>
                Login
              </button>
            </p>
          )}

          {mode === "reset" && (
            <p className="auth-bottom-text">
              Remember your password?
              <button type="button" onClick={() => changeMode("login")}>
                <ArrowLeft size={18} /> Back to Login
              </button>
            </p>
          )}

          {message && (
            <p className={`auth-message ${messageType}`} role="alert">
              {message}
            </p>
          )}

          <footer className="auth-footer">
            BB GO&nbsp; · &nbsp;Share Your World
          </footer>
        </section>
      </main>

      {helpOpen && (
        <div
          className="auth-modal-backdrop"
          onClick={() => setHelpOpen(false)}
        >
          <section
            className="auth-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-help-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="auth-modal-head">
              <h2 id="auth-help-title">Need Help?</h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setHelpOpen(false)}
              >
                <X size={22} />
              </button>
            </div>
            <p>
              লগইন করতে সমস্যা হলে ইমেইল ঠিক আছে কি না এবং পাসওয়ার্ড সঠিক কি না
              পরীক্ষা করুন। পাসওয়ার্ড ভুলে গেলে Forgot Password ব্যবহার করুন।
            </p>
            <p style={{ marginTop: 12 }}>
              Google দিয়ে প্রবেশ করতে Firebase Authentication-এ Google provider
              চালু এবং আপনার ওয়েব ডোমেইন অনুমোদিত থাকতে হবে।
            </p>
          </section>
        </div>
      )}
    </>
  );
}

function ProfileSetup({ user }) {
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState(user.displayName || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (busy) return;

    const cleanUsername = username.trim().toLowerCase();
    const cleanName = displayName.trim() || cleanUsername;

    if (!USERNAME_PATTERN.test(cleanUsername)) {
      setMessage("ইউজারনেম ৩-২৪ অক্ষরের হতে হবে।");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      await runTransaction(db, async (transaction) => {
        const usernameRef = doc(db, "usernames", cleanUsername);
        const profileRef = doc(db, "profiles", user.uid);
        const existing = await transaction.get(usernameRef);

        if (existing.exists()) {
          throw new Error("এই ইউজারনেম আগে থেকেই নেওয়া হয়েছে।");
        }

        transaction.set(usernameRef, {
          uid: user.uid,
          username: cleanUsername,
          createdAt: serverTimestamp()
        });

        transaction.set(profileRef, {
          uid: user.uid,
          username: cleanUsername,
          displayName: cleanName,
          bio: "",
          photoURL: "",
          followersCount: 0,
          followingCount: 0,
          isPrivate: false,
          status: "active",
          createdAt: serverTimestamp()
        });
      });

      await updateProfile(user, { displayName: cleanName });
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-screen">
      <style>{AUTH_STYLES}</style>
      <section className="auth-card">
        <header className="auth-brand">
          <div className="auth-brand-name"><b>BB</b> <span>GO</span></div>
          <p className="auth-tagline">Connect · Share · Enjoy</p>
        </header>

        <header className="auth-heading">
          <h1>Complete Your Profile</h1>
          <p>আপনার ইউনিক ইউজারনেম তৈরি করুন</p>
        </header>

        <form className="auth-form" onSubmit={submit}>
          <label className="auth-input-wrap">
            <UserRound size={22} />
            <input
              required
              minLength={3}
              maxLength={24}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Unique Username"
            />
          </label>

          <label className="auth-input-wrap">
            <UserPlus size={22} />
            <input
              maxLength={60}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Display Name"
            />
          </label>

          <button className="auth-primary" disabled={busy}>
            {busy ? "Please wait..." : "Save Profile"}
          </button>
        </form>

        {message && <p className="auth-message error">{message}</p>}
      </section>
    </main>
  );
}

function PostCard({ post, user, onDelete }) {
  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(post.likesCount || 0);
  const [comments, setComments] = useState([]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLikes(post.likesCount || 0);
  }, [post.likesCount]);

  useEffect(() => {
    if (!user) return undefined;

    const likeRef = doc(db, "posts", post.id, "likes", user.uid);
    return onSnapshot(
      likeRef,
      (snapshot) => setLiked(snapshot.exists()),
      (error) => console.error("Like listener:", error)
    );
  }, [post.id, user]);

  useEffect(() => {
    const commentsQuery = query(
      collection(db, "posts", post.id, "comments"),
      orderBy("createdAt", "asc"),
      limit(100)
    );

    return onSnapshot(
      commentsQuery,
      (snapshot) => {
        setComments(snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data()
        })));
      },
      (error) => console.error("Comment listener:", error)
    );
  }, [post.id]);

  async function toggleLike() {
    if (!user || busy) return;
    setBusy(true);

    try {
      const likeRef = doc(db, "posts", post.id, "likes", user.uid);
      const postRef = doc(db, "posts", post.id);

      await runTransaction(db, async (transaction) => {
        const likeSnapshot = await transaction.get(likeRef);
        const postSnapshot = await transaction.get(postRef);

        if (!postSnapshot.exists()) return;

        const currentCount = postSnapshot.data().likesCount || 0;

        if (likeSnapshot.exists()) {
          transaction.delete(likeRef);
          transaction.update(postRef, {
            likesCount: Math.max(0, currentCount - 1)
          });
        } else {
          transaction.set(likeRef, {
            uid: user.uid,
            createdAt: serverTimestamp()
          });
          transaction.update(postRef, {
            likesCount: currentCount + 1
          });
        }
      });
    } catch (error) {
      alert(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function addComment(event) {
    event.preventDefault();
    const text = comment.trim();
    if (!text || !user) return;

    try {
      const profile = await getDoc(doc(db, "profiles", user.uid));
      if (!profile.exists()) throw new Error("প্রোফাইল পাওয়া যায়নি।");

      await addDoc(collection(db, "posts", post.id, "comments"), {
        uid: user.uid,
        username: profile.data().username,
        text: text.slice(0, MAX_COMMENT),
        createdAt: serverTimestamp()
      });

      setComment("");
    } catch (error) {
      alert(errorMessage(error));
    }
  }

  return (
    <article className="post-card">
      <header className="post-header">
        <strong>@{post.username || "user"}</strong>
        <small>{formatDate(post.createdAt)}</small>

        {user?.uid === post.uid && (
          <button
            type="button"
            aria-label="পোস্ট মুছুন"
            onClick={() => onDelete(post.id)}
          >
            <Trash2 size={18} />
          </button>
        )}
      </header>

      {post.text && <p>{post.text}</p>}

      {post.mediaUrl && (
        post.mediaType === "video" ? (
          <video
            className="post-media"
            src={post.mediaUrl}
            controls
            playsInline
            preload="metadata"
          />
        ) : (
          <img
            className="post-media"
            src={post.mediaUrl}
            alt="পোস্ট"
            loading="lazy"
          />
        )
      )}

      <div className="post-actions">
        <button type="button" disabled={busy} onClick={toggleLike}>
          <Heart size={19} fill={liked ? "currentColor" : "none"} />
          {likes}
        </button>
        <span>{comments.length} মন্তব্য</span>
      </div>

      <form className="comment-form" onSubmit={addComment}>
        <input
          value={comment}
          maxLength={MAX_COMMENT}
          onChange={(event) => setComment(event.target.value)}
          placeholder="মন্তব্য লিখুন..."
        />
        <button type="submit" disabled={!comment.trim()}>
          <Send size={18} />
        </button>
      </form>

      <div className="comment-list">
        {comments.map((item) => (
          <p key={item.id}>
            <strong>@{item.username}</strong> {item.text}
          </p>
        ))}
      </div>
    </article>
  );
}

function Feed({ posts, user, onDelete }) {
  if (!posts.length) {
    return <section className="empty-state">এখনো কোনো পোস্ট নেই।</section>;
  }

  return (
    <section className="feed">
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          user={user}
          onDelete={onDelete}
        />
      ))}
    </section>
  );
}

function CreatePost({ user, onCreated }) {
  const [text, setText] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaType, setMediaType] = useState("video");
  const [visibility, setVisibility] = useState("public");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();

    if (!text.trim() && !mediaUrl.trim()) {
      alert("লেখা অথবা মিডিয়া URL দিন।");
      return;
    }

    if (mediaUrl.trim()) {
      try {
        const url = new URL(mediaUrl.trim());
        if (url.protocol !== "https:") {
          throw new Error("HTTPS URL প্রয়োজন।");
        }
      } catch {
        alert("সঠিক HTTPS মিডিয়া URL দিন।");
        return;
      }
    }

    setBusy(true);

    try {
      const profileSnapshot = await getDoc(doc(db, "profiles", user.uid));
      if (!profileSnapshot.exists()) throw new Error("প্রোফাইল পাওয়া যায়নি।");

      await addDoc(collection(db, "posts"), {
        uid: user.uid,
        username: profileSnapshot.data().username,
        text: text.trim().slice(0, MAX_POST_TEXT),
        mediaUrl: mediaUrl.trim(),
        mediaType: mediaUrl.trim() ? mediaType : "",
        visibility,
        likesCount: 0,
        viewsCount: 0,
        createdAt: serverTimestamp()
      });

      setText("");
      setMediaUrl("");
      setMediaType("video");
      setVisibility("public");
      onCreated();
      alert("পোস্ট প্রকাশ হয়েছে।");
    } catch (error) {
      alert(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="composer">
      <h2>নতুন পোস্ট</h2>

      <form onSubmit={submit}>
        <textarea
          value={text}
          maxLength={MAX_POST_TEXT}
          onChange={(event) => setText(event.target.value)}
          placeholder="আপনার মনের কথা লিখুন..."
        />

        <input
          type="url"
          value={mediaUrl}
          onChange={(event) => setMediaUrl(event.target.value)}
          placeholder="ভিডিও বা ছবির HTTPS URL"
        />

        <div className="composer-options">
          <label>
            মিডিয়ার ধরন
            <select
              value={mediaType}
              onChange={(event) => setMediaType(event.target.value)}
            >
              <option value="video">ভিডিও</option>
              <option value="image">ছবি</option>
            </select>
          </label>

          <label>
            পোস্টের গোপনীয়তা
            <select
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
            >
              <option value="public">Public</option>
              <option value="private">Private</option>
            </select>
          </label>
        </div>

        <p>মিডিয়া অন্য Hosting-এ আপলোড করে HTTPS URL দিন।</p>

        <button className="primary-button" disabled={busy}>
          {busy ? "প্রকাশ হচ্ছে..." : "পোস্ট প্রকাশ করুন"}
        </button>
      </form>
    </section>
  );
}

function Profile({ user }) {
  const [profile, setProfile] = useState(null);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return onSnapshot(
      doc(db, "profiles", user.uid),
      (snapshot) => {
        if (!snapshot.exists()) {
          setProfile(null);
          return;
        }

        const data = snapshot.data();
        setProfile(data);
        setDisplayName(data.displayName || "");
        setBio(data.bio || "");
        setIsPrivate(data.isPrivate === true);
      },
      (error) => console.error("Profile listener:", error)
    );
  }, [user.uid]);

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);

    try {
      const cleanName = displayName.trim().slice(0, 60);
      await updateDoc(doc(db, "profiles", user.uid), {
        displayName: cleanName,
        bio: bio.trim().slice(0, 160),
        isPrivate
      });

      await updateProfile(user, { displayName: cleanName });
      alert("প্রোফাইল সংরক্ষণ হয়েছে।");
    } catch (error) {
      alert(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (!profile) return <p className="loading-state">প্রোফাইল লোড হচ্ছে...</p>;

  return (
    <section className="profile-card">
      <div className="profile-avatar">
        {(profile.displayName || profile.username || "?").slice(0, 1)}
      </div>

      <h2>{profile.displayName}</h2>
      <p>@{profile.username}</p>
      <p>{profile.bio}</p>

      <div className="profile-stats">
        <span>Followers: {profile.followersCount || 0}</span>
        <span>Following: {profile.followingCount || 0}</span>
      </div>

      <form className="profile-form" onSubmit={saveProfile}>
        <label>
          Display Name
          <input
            value={displayName}
            maxLength={60}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </label>

        <label>
          Bio
          <textarea
            value={bio}
            maxLength={160}
            onChange={(event) => setBio(event.target.value)}
          />
        </label>

        <label>
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(event) => setIsPrivate(event.target.checked)}
          />
          Private Account
        </label>

        <button className="primary-button" disabled={busy}>
          {busy ? "সংরক্ষণ হচ্ছে..." : "প্রোফাইল সংরক্ষণ"}
        </button>
      </form>
    </section>
  );
}

function Chat({ user }) {
  const [username, setUsername] = useState("");
  const [recipient, setRecipient] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function findUser(event) {
    event.preventDefault();

    try {
      const clean = username.trim().toLowerCase();

      if (!USERNAME_PATTERN.test(clean)) {
        throw new Error("সঠিক ইউজারনেম দিন।");
      }

      const usernameSnapshot = await getDoc(doc(db, "usernames", clean));
      if (!usernameSnapshot.exists()) {
        throw new Error("এই ইউজার পাওয়া যায়নি।");
      }

      const targetUid = usernameSnapshot.data().uid;
      if (targetUid === user.uid) {
        throw new Error("নিজেকে মেসেজ পাঠানো যাবে না।");
      }

      const profileSnapshot = await getDoc(doc(db, "profiles", targetUid));
      if (!profileSnapshot.exists()) {
        throw new Error("প্রোফাইল পাওয়া যায়নি।");
      }

      const profile = profileSnapshot.data();
      if (profile.status !== "active") {
        throw new Error("এই অ্যাকাউন্ট বর্তমানে সক্রিয় নয়।");
      }

      setRecipient({
        uid: targetUid,
        username: clean,
        displayName: profile.displayName || clean
      });
    } catch (error) {
      alert(errorMessage(error));
    }
  }

  const conversationId = recipient
    ? [user.uid, recipient.uid].sort().join("_")
    : null;

  useEffect(() => {
    if (!conversationId) return undefined;

    const conversationRef = doc(db, "conversations", conversationId);

    const unsubscribeConversation = onSnapshot(
      conversationRef,
      async (snapshot) => {
        if (!snapshot.exists()) {
          setMessages([]);
          return;
        }

        const expiresAt = snapshot.data().expiresAt;
        if (expiresAt?.toDate && expiresAt.toDate() <= new Date()) {
          setMessages([]);
          return;
        }

        const messagesQuery = query(
          collection(db, "conversations", conversationId, "messages"),
          orderBy("createdAt", "asc"),
          limit(100)
        );

        const unsubscribeMessages = onSnapshot(messagesQuery, (messageSnapshot) => {
          setMessages(messageSnapshot.docs.map((item) => ({
            id: item.id,
            ...item.data()
          })));
        });

        return unsubscribeMessages;
      },
      (error) => console.error("Conversation listener:", error)
    );

    return unsubscribeConversation;
  }, [conversationId]);

  async function sendMessage(event) {
    event.preventDefault();

    const value = message.trim();
    if (!value || !recipient || busy) return;

    setBusy(true);

    try {
      const conversationRef = doc(db, "conversations", conversationId);
      const conversationSnapshot = await getDoc(conversationRef);

      if (!conversationSnapshot.exists()) {
        await setDoc(conversationRef, {
          participants: [user.uid, recipient.uid].sort(),
          updatedAt: serverTimestamp(),
          expiresAt: Timestamp.fromDate(
            new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
          )
        });
      } else {
        await updateDoc(conversationRef, {
          updatedAt: serverTimestamp(),
          expiresAt: Timestamp.fromDate(
            new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
          )
        });
      }

      await addDoc(
        collection(db, "conversations", conversationId, "messages"),
        {
          senderId: user.uid,
          text: value.slice(0, MAX_MESSAGE),
          createdAt: serverTimestamp()
        }
      );

      setMessage("");
    } catch (error) {
      alert(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="chat-page">
      <h2>চ্যাট</h2>

      <form onSubmit={findUser}>
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="ইউজারনেম দিয়ে খুঁজুন"
        />
        <button type="submit" aria-label="খুঁজুন">
          <Search size={18} />
        </button>
      </form>

      {recipient && (
        <>
          <h3>@{recipient.username}</h3>

          <div className="chat-messages">
            {messages.map((item) => (
              <article
                key={item.id}
                className={item.senderId === user.uid ? "own-message" : "their-message"}
              >
                <p>{item.text}</p>
                <small>{formatDate(item.createdAt)}</small>
              </article>
            ))}
          </div>

          <form className="chat-send" onSubmit={sendMessage}>
            <input
              value={message}
              maxLength={MAX_MESSAGE}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="মেসেজ লিখুন..."
            />
            <button type="submit" disabled={busy || !message.trim()}>
              <Send size={18} />
            </button>
          </form>
        </>
      )}
    </section>
  );
}

function Notifications({ user }) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const notificationsQuery = query(
      collection(db, "notifications"),
      where("uid", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(50)
    );

    return onSnapshot(
      notificationsQuery,
      (snapshot) => {
        setItems(snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data()
        })));
      },
      (error) => console.error("Notification listener:", error)
    );
  }, [user.uid]);

  async function markRead(item) {
    try {
      await updateDoc(doc(db, "notifications", item.id), { read: true });
    } catch (error) {
      alert(errorMessage(error));
    }
  }

  return (
    <section className="notification-panel">
      <div className="notification-heading">
        <h2>বিজ্ঞপ্তি</h2>
      </div>

      {!items.length && <p>এখনো কোনো বিজ্ঞপ্তি নেই।</p>}

      {items.map((item) => (
        <button
          type="button"
          key={item.id}
          className={`notification-item ${item.read ? "" : "unread"}`}
          onClick={() => markRead(item)}
        >
          <strong>{item.title || "BB GO Notification"}</strong>
          <span>{item.message || ""}</span>
          <small>{formatDate(item.createdAt)}</small>
        </button>
      ))}
    </section>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileExists, setProfileExists] = useState(false);
  const [activePage, setActivePage] = useState("home");
  const [posts, setPosts] = useState([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState("");

  useEffect(() => {
    return onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!user) {
      setProfileExists(false);
      setProfileLoading(false);
      return undefined;
    }

    setProfileLoading(true);

    return onSnapshot(
      doc(db, "profiles", user.uid),
      (snapshot) => {
        setProfileExists(snapshot.exists());
        setProfileLoading(false);
      },
      (error) => {
        console.error("Profile check:", error);
        setProfileExists(false);
        setProfileLoading(false);
      }
    );
  }, [user]);

  useEffect(() => {
    if (!user || !profileExists) {
      setPosts([]);
      setFeedLoading(false);
      return undefined;
    }

    setFeedLoading(true);
    setFeedError("");

    const postsQuery = query(
      collection(db, "posts"),
      orderBy("createdAt", "desc"),
      limit(50)
    );

    return onSnapshot(
      postsQuery,
      (snapshot) => {
        setPosts(snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data()
        })));
        setFeedLoading(false);
      },
      (error) => {
        setFeedError(errorMessage(error));
        setFeedLoading(false);
      }
    );
  }, [user, profileExists]);

  async function deletePost(postId) {
    if (!user || !window.confirm("এই পোস্টটি মুছে ফেলবেন?")) return;

    try {
      const postRef = doc(db, "posts", postId);
      const snapshot = await getDoc(postRef);

      if (!snapshot.exists() || snapshot.data().uid !== user.uid) {
        throw new Error("এই পোস্ট মুছার অনুমতি নেই।");
      }

      await deleteDoc(postRef);
    } catch (error) {
      alert(errorMessage(error));
    }
  }

  async function logout() {
    try {
      await signOut(auth);
      setActivePage("home");
    } catch (error) {
      alert(errorMessage(error));
    }
  }

  if (authLoading) {
    return <main className="loading-state">BB GO লোড হচ্ছে...</main>;
  }

  if (!user) {
    return <AuthPanel />;
  }

  if (profileLoading) {
    return <main className="loading-state">প্রোফাইল যাচাই হচ্ছে...</main>;
  }

  if (!profileExists) {
    return <ProfileSetup user={user} />;
  }

  return (
    <main className="app">
      <header className="app-header">
        <h1>BB GO</h1>

        <button
          type="button"
          className="icon-button"
          onClick={() => setActivePage("notifications")}
          aria-label="বিজ্ঞপ্তি"
        >
          <Bell size={21} />
        </button>

        <button
          type="button"
          className="icon-button"
          onClick={logout}
          aria-label="লগআউট"
        >
          <LogOut size={21} />
        </button>
      </header>

      <div className="account-bar">
        <span>{user.displayName || user.email}</span>
      </div>

      {activePage === "home" && (
        <section>
          <h2>হোম ফিড</h2>
          {feedLoading ? (
            <p className="loading-state">পোস্ট লোড হচ্ছে...</p>
          ) : feedError ? (
            <p className="error-banner">{feedError}</p>
          ) : (
            <Feed posts={posts} user={user} onDelete={deletePost} />
          )}
        </section>
      )}

      {activePage === "shorts" && (
        <section>
          <h2>শর্টস</h2>
          <Feed
            posts={posts.filter((post) => post.mediaType === "video")}
            user={user}
            onDelete={deletePost}
          />
        </section>
      )}

      {activePage === "create" && (
        <CreatePost
          user={user}
          onCreated={() => setActivePage("home")}
        />
      )}

      {activePage === "chat" && <Chat user={user} />}

      {activePage === "profile" && <Profile user={user} />}

      {activePage === "notifications" && <Notifications user={user} />}

      <nav className="bottom-navigation">
        {navigation.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={activePage === id ? "nav-item active" : "nav-item"}
            onClick={() => setActivePage(id)}
            aria-current={activePage === id ? "page" : undefined}
          >
            <Icon size={22} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </main>
  );
}