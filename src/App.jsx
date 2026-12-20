
import React, { useEffect, useState } from "react";

import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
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
  arrayUnion,
  arrayRemove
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
  RefreshCw
} from "lucide-react";

import { auth, db } from "./firebase";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,24}$/;
const MAX_POST_TEXT = 2000;
const MAX_COMMENT = 1000;

const navigation = [
  { id: "home", label: "হোম", icon: Home },
  { id: "shorts", label: "শর্টস", icon: Clapperboard },
  { id: "create", label: "তৈরি", icon: PlusSquare },
  { id: "chat", label: "চ্যাট", icon: MessageCircle },
  { id: "profile", label: "প্রোফাইল", icon: UserRound }
];

function formatDate(value) {
  if (!value?.toDate) return "";
  return value.toDate().toLocaleString("bn-BD");
}

function errorMessage(error) {
  const messages = {
    "auth/invalid-email": "ইমেইল ঠিক নয়।",
    "auth/user-not-found": "এই অ্যাকাউন্ট পাওয়া যায়নি।",
    "auth/wrong-password": "পাসওয়ার্ড ভুল।",
    "auth/invalid-credential": "ইমেইল অথবা পাসওয়ার্ড ভুল।",
    "auth/email-already-in-use": "এই ইমেইল আগে ব্যবহার করা হয়েছে।",
    "auth/weak-password": "কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।",
    "auth/too-many-requests": "অনেকবার চেষ্টা হয়েছে। পরে আবার চেষ্টা করুন।",
    "auth/network-request-failed": "ইন্টারনেট সংযোগ পরীক্ষা করুন।",
    "permission-denied": "ডেটাবেস অনুমতি নেই। Firestore Security Rules পরীক্ষা করুন।",
    "unavailable": "সার্ভার পাওয়া যাচ্ছে না। পনা সমস্যা হয়েছে।";
}








function AuthPanel() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

   function AuthPanel() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    getRedirectResult(auth).catch((error) => {
      setMessage(errorMessage(error));
    });
  }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanUsername = username.trim().toLowerCase();

      if (mode === "reset") {
        await sendPasswordResetEmail(auth, cleanEmail);
        setMessage("পাসওয়ার্ড রিসেট লিংক ইমেইলে পাঠানো হয়েছে।");
        return;
      }

      if (mode === "signup") {
        if (!USERNAME_PATTERN.test(cleanUsername)) {
          throw new Error(
            "ইউজারনেম ৩-২৪ অক্ষরের হতে হবে। শুধু ইংরেজি অক্ষর, সংখ্যা ও _ ব্যবহার করুন।"
          );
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
              displayName: displayName.trim() || cleanUsername,
              bio: "",
              photoURL: "",
              followersCount: 0,
              followingCount: 0,
              createdAt: serverTimestamp()
            });
          });

          await updateProfile(credential.user, {
            displayName: displayName.trim() || cleanUsername
          });
        } catch (error) {
          await signOut(auth);
          throw error;
        }

        setMessage("অ্যাকাউন্ট তৈরি হয়েছে।");
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function googleLogin() {
    setBusy(true);
    setMessage("");

    try {
      const provider = new GoogleAuthProvider();
      await signInWithRedirect(auth, provider);
    } catch (error) {
      setMessage(errorMessage(error));
      setBusy(false);
    }
  }

  function changeMode(nextMode) {
    setMode(nextMode);
    setMessage("");
    setPassword("");
  }

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <header className="auth-heading">
          <h1>
            Welcome to <span>BB GO</span>
          </h1>
          <p>Sign in to continue or create a new account</p>
          <div className="auth-heading-line" />
        </header>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === "login" || mode === "reset" ? "active" : ""}
            onClick={() => changeMode("login")}
          >
            <span className="auth-tab-icon">●</span>
            Login
          </button>

          <button
            type="button"
            className={mode === "signup" ? "active" : ""}
            onClick={() => changeMode("signup")}
          >
            <span className="auth-tab-plus">＋</span>
            Sign Up
          </button>
        </div>

        <form className="auth-form" onSubmit={submit}>
          {mode === "signup" && (
            <>
              <input
                required
                minLength={3}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Unique Username"
                autoComplete="username"
              />

              <input
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your Name"
                autoComplete="name"
              />
            </>
          )}

          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email Address"
          />

          {mode !== "reset" && (
            <input
              type="password"
              required
              minLength={6}
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
            />
          )}

          <button className="primary-button" disabled={busy}>
            {busy
              ? "Please wait..."
              : mode === "signup"
                ? "Create Account"
                : mode === "reset"
                  ? "Send Reset Link"
                  : "➜  Login"}
          </button>
        </form>

        {mode === "login" && (
          <>
            <div className="auth-divider"><span>OR</span></div>

            <button
              type="button"
              className="google-login-button"
              onClick={googleLogin}
              disabled={busy}
            >
              <span className="google-g">G</span>
              Continue with Google
            </button>

            <button
              type="button"
              className="forgot-password"
              onClick={() => changeMode("reset")}
            >
              Forgot Password?
            </button>

            <p className="auth-bottom-text">
              Don’t have an account?
              <button type="button" onClick={() => changeMode("signup")}>
                Create Account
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
          <button
            type="button"
            className="forgot-password"
            onClick={() => changeMode("login")}
          >
            Back to Login
          </button>
        )}

        {message && <p className="auth-message" role="alert">{message}</p>}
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
    if (!user) return;

    const likeRef = doc(db, "posts", post.id, "likes", user.uid);

    return onSnapshot(likeRef, (snapshot) => {
      setLiked(snapshot.exists());
    });
  }, [post.id, user]);

  useEffect(() => {
    const commentsQuery = query(
      collection(db, "posts", post.id, "comments"),
      orderBy("createdAt", "asc"),
      limit(100)
    );

    return onSnapshot(commentsQuery, (snapshot) => {
      setComments(snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data()
      })));
    });
  }, [post.id]);

  async function toggleLike() {
    if (!user || busy) return;

    setBusy(true);

    try {
      const likeRef = doc(db, "posts", post.id, "likes", user.uid);
      const postRef = doc(db, "posts", post.id);

      await runTransaction(db, async (transaction) => {
        const like = await transaction.get(likeRef);
        const currentPost = await transaction.get(postRef);

        if (!currentPost.exists()) return;

        const count = currentPost.data().likesCount || 0;

        if (like.exists()) {
          transaction.delete(likeRef);
          transaction.update(postRef, {
            likesCount: Math.max(0, count - 1)
          });
        } else {
          transaction.set(likeRef, {
            uid: user.uid,
            createdAt: serverTimestamp()
          });

          transaction.update(postRef, {
            likesCount: count + 1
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

      await addDoc(collection(db, "posts", post.id, "comments"), {
        uid: user.uid,
        username: profile.data()?.username || "user",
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
          onChange={(e) => setComment(e.target.value)}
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
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();

    if (!text.trim() && !mediaUrl.trim()) {
      alert("লেখা অথবা মিডিয়া লিংক দিন।");
      return;
    }

    if (mediaUrl.trim()) {
      try {
        const url = new URL(mediaUrl.trim());

        if (!["https:", "http:"].includes(url.protocol)) {
          throw new Error("শুধু HTTP/HTTPS লিংক ব্যবহার করুন।");
        }
      } catch {
        alert("সঠিক মিডিয়া URL দিন।");
        return;
      }
    }

    setBusy(true);

    try {
      const profile = await getDoc(doc(db, "profiles", user.uid));

      await addDoc(collection(db, "posts"), {
        uid: user.uid,
        username: profile.data()?.username || "user",
        text: text.trim().slice(0, MAX_POST_TEXT),
        mediaUrl: mediaUrl.trim(),
        mediaType: mediaUrl.trim() ? mediaType : "",
        likesCount: 0,
        createdAt: serverTimestamp()
      });

      setText("");
      setMediaUrl("");
      onCreated();
      alert("পোস্ট প্রকাশ হয়েছে।");
    } catch (error) {
      alert(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="create-post">
      <h2>নতুন পোস্ট</h2>

      <form onSubmit={submit}>
        <textarea
          value={text}
          maxLength={MAX_POST_TEXT}
          onChange={(e) => setText(e.target.value)}
          placeholder="আপনার মনের কথা লিখুন..."
        />

        <input
          type="url"
          value={mediaUrl}
          onChange={(e) => setMediaUrl(e.target.value)}
          placeholder="ভিডিও বা ছবির HTTPS URL"
        />

        <select
          value={mediaType}
          onChange={(e) => setMediaType(e.target.value)}
        >
          <option value="video">ভিডিও</option>
          <option value="image">ছবি</option>
        </select>

        <p>ভিডিও বা ছবি অন্য Media Hosting-এ আপলোড করে তার URL দিন।</p>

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
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return onSnapshot(doc(db, "profiles", user.uid), (snapshot) => {
      if (!snapshot.exists()) return;

      const data = snapshot.data();
      setProfile(data);
      setDisplayName(data.displayName || "");
      setBio(data.bio || "");
    });
  }, [user.uid]);

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);

    try {
      await updateDoc(doc(db, "profiles", user.uid), {
        displayName: displayName.trim().slice(0, 60),
        bio: bio.trim().slice(0, 160)
      });

      await updateProfile(user, {
        displayName: displayName.trim()
      });

      alert("প্রোফাইল সংরক্ষণ হয়েছে।");
    } catch (error) {
      alert(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (!profile) return <p>প্রোফাইল লোড হচ্ছে...</p>;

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

      <form onSubmit={saveProfile}>
        <input
          value={displayName}
          maxLength={60}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="নাম"
        />

        <textarea
          value={bio}
          maxLength={160}
          onChange={(e) => setBio(e.target.value)}
          placeholder="পরিচিতি"
        />

        <button className="primary-button" disabled={busy}>
          প্রোফাইল সংরক্ষণ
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

      const result = await getDoc(doc(db, "usernames", clean));

      if (!result.exists()) {
        throw new Error("এই ইউজার পাওয়া যায়নি।");
      }

      if (result.data().uid === user.uid) {
        throw new Error("নিজেকে মেসেজ পাঠানো যাবে না।");
      }

      const profile = await getDoc(
        doc(db, "profiles", result.data().uid)
      );

      if (!profile.exists()) {
        throw new Error("প্রোফাইল পাওয়া যায়নি।");
      }

      setRecipient({
        uid: result.data().uid,
        username: clean,
        displayName: profile.data().displayName
      });
    } catch (error) {
      alert(errorMessage(error));
    }
  }

  const conversationId = recipient
    ? [user.uid, recipient.uid].sort().join("_")
    : null;

  useEffect(() => {
    if (!conversationId) return;

    const messagesQuery = query(
      collection(db, "conversations", conversationId, "messages"),
      orderBy("createdAt", "asc"),
      limit(100)
    );

    return onSnapshot(messagesQuery, (snapshot) => {
      setMessages(snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data()
      })));
    });
  }, [conversationId]);

  async function sendMessage(event) {
    event.preventDefault();

    const value = message.trim();
    if (!value || !recipient || busy) return;

    setBusy(true);

    try {
      const conversationRef = doc(db, "conversations", conversationId);

      await setDoc(conversationRef, {
        participants: [user.uid, recipient.uid].sort(),
        updatedAt: serverTimestamp()
      }, { merge: true });

      await addDoc(
        collection(db, "conversations", conversationId, "messages"),
        {
          senderId: user.uid,
          text: value.slice(0, 4000),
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
          onChange={(e) => setUsername(e.target.value)}
          placeholder="ইউজারনেম দিয়ে খুঁজুন"
        />
        <button type="submit">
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
                className={item.senderId === user.uid ? "my-message" : "other-message"}
              >
                <p>{item.text}</p>
                <small>{formatDate(item.createdAt)}</small>
              </article>
            ))}
          </div>

          <form onSubmit={sendMessage}>
            <input
              value={message}
              maxLength={4000}
              onChange={(e) => setMessage(e.target.value)}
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

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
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
      setPosts([]);
      setFeedLoading(false);
      return;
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
  }, [user]);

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

      {activePage === "notifications" && (
        <section className="empty-state">
          <h2>বিজ্ঞপ্তি</h2>
          <p>বিজ্ঞপ্তি ব্যবস্থা পরবর্তী ধাপে সংযুক্ত হবে।</p>
        </section>
      )}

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
