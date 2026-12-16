import React, { useEffect, useState } from "react";
import {
  Bell,
  Clapperboard,
  Heart,
  Home,
  LogIn,
  LogOut,
  MessageCircle,
  PlusSquare,
  UserRound
} from "lucide-react";
import { supabase } from "./lib/supabase";

const navigation = [
  { id: "home", label: "হোম", icon: Home },
  { id: "shorts", label: "শর্টস", icon: Clapperboard },
  { id: "create", label: "তৈরি", icon: PlusSquare },
  { id: "chat", label: "চ্যাট", icon: MessageCircle },
  { id: "profile", label: "প্রোফাইল", icon: UserRound }
];

function AuthPanel({ session, onSignIn, onSignOut }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    const result = await onSignIn(email);
    setLoading(false);
    setMessage(result?.error ? result.error.message : "ইমেইলে লগইন লিংক পাঠানো হয়েছে।");
  }

  if (session) {
    return (
      <div className="auth-row">
        <span className="account-name">{session.user.email}</span>
        <button className="icon-button" type="button" onClick={onSignOut} aria-label="লগআউট">
          <LogOut size={20} />
        </button>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <LogIn size={19} />
      <input
        type="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="ইমেইল"
        aria-label="ইমেইল"
      />
      <button type="submit" disabled={loading}>
        {loading ? "পাঠানো হচ্ছে..." : "লগইন"}
      </button>
      {message && <small className="auth-message">{message}</small>}
    </form>
  );
}

function PostCard({ post, session, onLike }) {
  const [liked, setLiked] = useState(post.liked || false);
  const [count, setCount] = useState(post.like_count || 0);

  async function toggleLike() {
    if (!session) return;
    const nextLiked = !liked;
    setLiked(nextLiked);
    setCount((value) => value + (nextLiked ? 1 : -1));
    await onLike(post.id, nextLiked);
  }

  return (
    <article className="post-card">
      {post.media_url &&
        (post.media_type?.startsWith("video") ? (
          <video className="post-media" src={post.media_url} controls playsInline />
        ) : (
          <img className="post-media" src={post.media_url} alt="" />
        ))}
      <div className="post-body">
        <div className="post-author">
          <span className="avatar">{(post.profiles?.display_name || "?").slice(0, 1)}</span>
          <div>
            <strong>{post.profiles?.display_name || "BB GO ব্যবহারকারী"}</strong>
            <small>{new Date(post.created_at).toLocaleString("bn-BD")}</small>
          </div>
        </div>
        {post.caption && <p>{post.caption}</p>}
        <button
          type="button"
          className={liked ? "like-button active" : "like-button"}
          onClick={toggleLike}
          disabled={!session}
          aria-label={liked ? "লাইক বাতিল" : "লাইক"}
        >
          <Heart size={20} fill={liked ? "currentColor" : "none"} />
          <span>{count}</span>
        </button>
      </div>
    </article>
  );
}

function Feed({ kind, session, posts, onLike }) {
  const filtered = kind === "shorts" ? posts.filter((post) => post.kind === "short") : posts;
  if (!posts.length) {
    return (
      <section className="empty-state">
        <h2>{kind === "shorts" ? "কোনো শর্টস নেই" : "কোনো পোস্ট নেই"}</h2>
        <p>{session ? "প্রথম পোস্টটি আপনি তৈরি করতে পারেন।" : "পোস্ট দেখতে লগইন করুন।"}</p>
      </section>
    );
  }
  if (!filtered.length) {
    return (
      <section className="empty-state">
        <h2>এখনও কোনো শর্টস নেই</h2>
      </section>
    );
  }
  return (
    <section className={kind === "shorts" ? "feed shorts-feed" : "feed"}>
      {filtered.map((post) => (
        <PostCard key={post.id} post={post} session={session} onLike={onLike} />
      ))}
    </section>
  );
}

function CreatePost({ session, onCreated }) {
  const [caption, setCaption] = useState("");
  const [kind, setKind] = useState("post");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function createPost(event) {
    event.preventDefault();
    if (!session) return;
    setBusy(true);
    setMessage("");
    try {
      let mediaUrl = null;
      let mediaType = null;
      if (file) {
        const extension = file.name.split(".").pop();
        const path = `${session.user.id}/${crypto.randomUUID()}.${extension}`;
        const uploaded = await supabase.storage.from("posts").upload(path, file, {
          cacheControl: "3600",
          upsert: false
        });
        if (uploaded.error) throw uploaded.error;
        mediaUrl = supabase.storage.from("posts").getPublicUrl(path).data.publicUrl;
        mediaType = file.type;
      }
      const result = await supabase.from("posts").insert({
        user_id: session.user.id,
        caption: caption.trim(),
        kind,
        media_url: mediaUrl,
        media_type: mediaType
      });
      if (result.error) throw result.error;
      setCaption("");
      setFile(null);
      setKind("post");
      setMessage("পোস্ট প্রকাশিত হয়েছে।");
      await onCreated();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (!session) {
    return (
      <section className="empty-state">
        <h2>কনটেন্ট প্রকাশ করতে লগইন করুন</h2>
      </section>
    );
  }

  return (
    <section className="composer">
      <h2>নতুন কনটেন্ট</h2>
      <form onSubmit={createPost}>
        <textarea
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          placeholder="আপনার কথা লিখুন..."
          rows={4}
        />
        <div className="composer-options">
          <label>
            ধরন
            <select value={kind} onChange={(event) => setKind(event.target.value)}>
              <option value="post">পোস্ট</option>
              <option value="short">শর্টস</option>
            </select>
          </label>
          <label>
            ছবি বা ভিডিও
            <input type="file" accept="image/*,video/*" onChange={(event) => setFile(event.target.files?.[0] || null)} />
          </label>
        </div>
        <button className="primary-button" type="submit" disabled={busy || (!caption.trim() && !file)}>
          {busy ? "প্রকাশ হচ্ছে..." : "প্রকাশ করুন"}
        </button>
        {message && <p className="form-message">{message}</p>}
      </form>
    </section>
  );
}

function Chat({ session }) {
  if (!session) {
    return (
      <section className="empty-state">
        <h2>চ্যাট ব্যবহার করতে লগইন করুন</h2>
      </section>
    );
  }
  return (
    <section className="chat-placeholder">
      <MessageCircle size={36} />
      <h2>ব্যক্তিগত চ্যাট</h2>
      <p>Supabase প্রজেক্টে স্কিমা চালু করার পর এই অংশ থেকে কথোপকথন দেখা ও পাঠানো যাবে।</p>
    </section>
  );
}

function Profile({ session }) {
  if (!session) {
    return (
      <section className="empty-state">
        <h2>নিজের প্রোফাইল খুলতে লগইন করুন</h2>
      </section>
    );
  }
  return (
    <section className="profile-card">
      <span className="profile-avatar">{session.user.email.slice(0, 1).toUpperCase()}</span>
      <h2>আপনার প্রোফাইল</h2>
      <p>{session.user.email}</p>
    </section>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState("home");
  const [session, setSession] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadPosts(currentSession) {
    setLoading(true);
    let query = supabase
      .from("posts")
      .select("*, profiles(display_name, avatar_url)")
      .order("created_at", { ascending: false });
    const result = await query;
    if (result.error) {
      setPosts([]);
      setLoading(false);
      return;
    }
    const loaded = result.data || [];
    if (currentSession && loaded.length) {
      const ids = loaded.map((post) => post.id);
      const likes = await supabase
        .from("post_likes")
        .select("post_id")
        .eq("user_id", currentSession.user.id)
        .in("post_id", ids);
      const likedIds = new Set((likes.data || []).map((like) => like.post_id));
      setPosts(loaded.map((post) => ({ ...post, liked: likedIds.has(post.id) })));
    } else {
      setPosts(loaded);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      loadPosts(data.session);
    });
    const subscription = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      loadPosts(nextSession);
    });
    return () => subscription.data.subscription.unsubscribe();
  }, []);

  async function signIn(email) {
    return supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin }
    });
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  async function toggleLike(postId, liked) {
    if (!session) return;
    if (liked) {
      await supabase.from("post_likes").insert({ post_id: postId, user_id: session.user.id });
    } else {
      await supabase.from("post_likes").delete().eq("post_id", postId).eq("user_id", session.user.id);
    }
  }

  if (!supabase) {
    return (
      <main className="app setup-state">
        <img src="./branding/bb-go-logo.png" alt="BB GO" className="setup-logo" />
        <h1>BB GO</h1>
        <p>রিয়েল ডাটাবেস চালু করা বাকি আছে। Supabase-এর URL ও public key environment variable হিসেবে দিন।</p>
        <code>VITE_SUPABASE_URL<br />VITE_SUPABASE_ANON_KEY</code>
      </main>
    );
  }

  return (
    <main className="app">
      <header className="app-header">
        <img src="./branding/bb-go-logo.png" alt="" />
        <h1>BB GO</h1>
        <button className="icon-button" type="button" aria-label="বিজ্ঞপ্তি">
          <Bell size={20} />
        </button>
      </header>

      <div className="account-bar">
        <AuthPanel session={session} onSignIn={signIn} onSignOut={signOut} />
      </div>

      {loading ? (
        <section className="loading-state">লোড হচ্ছে...</section>
      ) : (
        <>
          {activePage === "home" && <Feed kind="home" session={session} posts={posts} onLike={toggleLike} />}
          {activePage === "shorts" && <Feed kind="shorts" session={session} posts={posts} onLike={toggleLike} />}
          {activePage === "create" && <CreatePost session={session} onCreated={() => loadPosts(session)} />}
          {activePage === "chat" && <Chat session={session} />}
          {activePage === "profile" && <Profile session={session} />}
        </>
      )}

      <nav className="bottom-navigation">
        {navigation.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={activePage === id ? "nav-item active" : "nav-item"}
            onClick={() => setActivePage(id)}
            aria-label={label}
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
