import React, { useEffect, useState } from "react";
import {
  Bell,
  Clapperboard,
  Heart,
  Home,
  LogOut,
  MessageCircle,
  PlusSquare,
  Send,
  Sparkles,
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
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const result =
        mode === "signup"
          ? await supabase.auth.signUp({
              email,
              password,
              options: {
                data: { username: username.trim(), display_name: displayName.trim() },
                emailRedirectTo: window.location.origin
              }
            })
          : mode === "reset"
            ? await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/`
              })
            : await onSignIn(email, password);
      if (result?.error) throw result.error;
      if (mode === "signup") setMessage("ইমেইল যাচাই করে অ্যাকাউন্ট সক্রিয় করুন।");
      else if (mode === "reset") setMessage("পাসওয়ার্ড রিসেটের লিংক ইমেইলে পাঠানো হয়েছে।");
      else setMessage("");
    } catch (error) {
      setMessage(error.message || "অনুরোধটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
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
    <section className="auth-card">
      <div className="auth-tabs">
        <button type="button" className={mode === "login" ? "selected" : ""} onClick={() => setMode("login")}>লগইন</button>
        <button type="button" className={mode === "signup" ? "selected" : ""} onClick={() => setMode("signup")}>অ্যাকাউন্ট খুলুন</button>
      </div>
      <form className="auth-form" onSubmit={submit}>
        {mode === "signup" && (
          <>
            <input required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="ইউজারনেম (a-z, 0-9, _)" aria-label="ইউজারনেম" />
            <input maxLength={60} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="নাম (ঐচ্ছিক)" aria-label="নাম" />
          </>
        )}
        <input type={mode === "login" ? "text" : "email"} required value={email} onChange={(event) => setEmail(event.target.value)} placeholder={mode === "login" ? "ইমেইল বা ইউজারনেম" : "ইমেইল"} aria-label={mode === "login" ? "ইমেইল বা ইউজারনেম" : "ইমেইল"} />
        {mode !== "reset" && (
          <div className="password-field">
            <input type={showPassword ? "text" : "password"} required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)" aria-label="পাসওয়ার্ড" />
            <button type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? "লুকান" : "দেখান"}</button>
          </div>
        )}
        <button className="primary-button" type="submit" disabled={loading}>
          {loading ? "অপেক্ষা করুন..." : mode === "signup" ? "অ্যাকাউন্ট তৈরি" : mode === "reset" ? "রিসেট লিংক পাঠান" : "লগইন"}
        </button>
        {mode === "login" && <button className="text-button" type="button" onClick={() => setMode("reset")}>পাসওয়ার্ড ভুলে গেছেন?</button>}
        {mode === "reset" && <button className="text-button" type="button" onClick={() => setMode("login")}>লগইনে ফিরে যান</button>}
        {message && <p className="form-message" role="status">{message}</p>}
      </form>
    </section>
  );
}

function PostCard({ post, session, onLike }) {
  const [liked, setLiked] = useState(post.liked || false);
  const [count, setCount] = useState(post.like_count || 0);
  const [comments, setComments] = useState([]);
  const [comment, setComment] = useState("");
  const [showComments, setShowComments] = useState(false);
  const [error, setError] = useState("");

  async function toggleLike() {
    if (!session) return;
    const nextLiked = !liked;
    setLiked(nextLiked);
    setCount((value) => value + (nextLiked ? 1 : -1));
    const result = await onLike(post.id, nextLiked);
    if (result?.error) {
      setLiked(!nextLiked);
      setCount((value) => value + (nextLiked ? -1 : 1));
      setError(result.error.message);
    }
  }

  async function loadComments() {
    setShowComments((value) => !value);
    if (showComments) return;
    const result = await supabase.from("comments")
      .select("id,body,created_at,profiles(username,display_name)")
      .eq("post_id", post.id)
      .order("created_at", { ascending: true })
      .limit(50);
    if (result.error) setError(result.error.message);
    else setComments(result.data || []);
  }

  async function addComment(event) {
    event.preventDefault();
    if (!session || !comment.trim()) return;
    const result = await supabase.from("comments").insert({
      post_id: post.id,
      user_id: session.user.id,
      body: comment.trim()
    });
    if (result.error) setError(result.error.message);
    else {
      setComments((items) => [...items, {
        id: crypto.randomUUID(),
        body: comment.trim(),
        created_at: new Date().toISOString(),
        profiles: { username: session.user.user_metadata?.username || "আপনি" }
      }]);
      setComment("");
    }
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
            <strong>@{post.profiles?.username || "ব্যবহারকারী"}</strong>
            {post.profiles?.display_name && <span>{post.profiles.display_name}</span>}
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
        <button className="like-button" type="button" onClick={loadComments}>
          <MessageCircle size={19} /><span>{post.comment_count || 0} মন্তব্য</span>
        </button>
        {showComments && (
          <div className="comments">
            {comments.map((item) => <p key={item.id}><strong>@{item.profiles?.username || "user"}</strong> {item.body}</p>)}
            {session && (
              <form className="comment-form" onSubmit={addComment}>
                <input value={comment} onChange={(event) => setComment(event.target.value)} maxLength={2000} placeholder="মন্তব্য লিখুন" />
                <button type="submit" disabled={!comment.trim()}>পাঠান</button>
              </form>
            )}
          </div>
        )}
        {error && <small className="error-message">{error}</small>}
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
  const [profiles, setProfiles] = useState([]);
  const [search, setSearch] = useState("");
  const [chats, setChats] = useState([]);
  const [selectedChat, setSelectedChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatMode, setChatMode] = useState("private");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [aiCount, setAiCount] = useState(0);
  const [aiResetAt, setAiResetAt] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);

  async function loadChats() {
    const own = await supabase.from("conversation_participants")
      .select("conversation_id")
      .eq("user_id", session.user.id);
    if (own.error) {
      setError(own.error.message);
      return;
    }
    const ids = (own.data || []).map((item) => item.conversation_id);
    if (!ids.length) {
      setChats([]);
      return;
    }
    const others = await supabase.from("conversation_participants")
      .select("conversation_id,user_id,profiles(username,display_name,avatar_url)")
      .in("conversation_id", ids)
      .neq("user_id", session.user.id);
    if (others.error) setError(others.error.message);
    else setChats(others.data || []);
  }

  async function searchProfiles(value) {
    setSearch(value);
    if (value.trim().length < 2) {
      setProfiles([]);
      return;
    }
    const result = await supabase.from("profiles")
      .select("id,username,display_name,avatar_url")
      .ilike("username", `${value.trim()}%`)
      .neq("id", session.user.id)
      .limit(8);
    if (result.error) setError(result.error.message);
    else setProfiles(result.data || []);
  }

  async function openChat(profile) {
    const result = await supabase.rpc("create_chat_with", { target_user: profile.id });
    if (result.error) {
      setError(result.error.message);
      return;
    }
    const chat = { conversation_id: result.data, user_id: profile.id, profiles: profile };
    setSelectedChat(chat);
    await loadChats();
    await loadMessages(result.data);
  }

  async function loadMessages(conversationId) {
    const result = await supabase.from("messages")
      .select("id,body,sender_id,created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true })
      .limit(120);
    if (result.error) setError(result.error.message);
    else setMessages(result.data || []);
  }

  async function sendMessage(event) {
    event.preventDefault();
    if (!selectedChat || !message.trim()) return;
    setBusy(true);
    setError("");
    const result = await supabase.rpc("send_chat_message", {
      target_user: selectedChat.user_id,
      message_body: message.trim()
    });
    setBusy(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    setMessage("");
    await loadMessages(result.data);
    await loadChats();
  }

  useEffect(() => {
    if (session) {
      loadChats();
      supabase.from("ai_usage").select("message_count,reset_at").eq("user_id", session.user.id).maybeSingle()
        .then(({ data }) => {
          if (!data) {
            setAiCount(0);
            setAiResetAt(null);
            return;
          }
          const resetAt = new Date(data.reset_at);
          if (resetAt <= new Date()) {
            setAiCount(0);
            setAiResetAt(null);
          } else {
            setAiCount(data.message_count || 0);
            setAiResetAt(resetAt);
          }
        });
    }
  }, [session?.user?.id]);

  async function sendAiPrompt(event) {
    event.preventDefault();
    if (!aiPrompt.trim() || aiCount >= 15) return;
    setAiBusy(true);
    setError("");
    const result = await supabase.functions.invoke("bb-go-ai", {
      body: { prompt: aiPrompt.trim() }
    });
    setAiBusy(false);
    if (result.error) {
      setError(result.error.message || "AI ব্যবহারে সমস্যা হয়েছে।");
      return;
    }
    setAiAnswer(result.data?.text || "উত্তর পাওয়া যায়নি।");
    setAiCount((count) => Math.min(15, count + 1));
    setAiPrompt("");
  }

  if (!session) {
    return (
      <section className="empty-state">
        <h2>চ্যাট ব্যবহার করতে লগইন করুন</h2>
      </section>
    );
  }
  return (
    <section className="chat-page">
      <div className="chat-tabs">
        <button type="button" className={chatMode === "private" ? "selected" : ""} onClick={() => setChatMode("private")}>ব্যক্তিগত চ্যাট</button>
        <button type="button" className={chatMode === "ai" ? "selected" : ""} onClick={() => setChatMode("ai")}><Sparkles size={16} /> BB GO AI</button>
      </div>
      {chatMode === "private" ? (
        <>
          <input value={search} onChange={(event) => searchProfiles(event.target.value)} placeholder="ইউজারনেম খুঁজুন" aria-label="ইউজার খুঁজুন" />
          {profiles.map((profile) => (
            <button className="chat-person" key={profile.id} type="button" onClick={() => openChat(profile)}>
              @{profile.username} {profile.display_name && <small>{profile.display_name}</small>}
            </button>
          ))}
          <div className="chat-layout">
            <aside className="chat-list">
              {chats.map((chat) => (
                <button key={chat.conversation_id} type="button" onClick={() => {
                  setSelectedChat(chat);
                  loadMessages(chat.conversation_id);
                }}>
                  @{chat.profiles?.username || "ব্যবহারকারী"}
                </button>
              ))}
              {!chats.length && <small>এখনো কোনো কথোপকথন নেই।</small>}
            </aside>
            <div className="chat-thread">
              {selectedChat ? (
                <>
                  <strong>@{selectedChat.profiles?.username}</strong>
                  <div className="chat-messages">
                    {messages.map((item) => (
                      <p className={item.sender_id === session.user.id ? "own-message" : "their-message"} key={item.id}>{item.body}</p>
                    ))}
                    {!messages.length && <small>নতুন কথোপকথন শুরু করুন। সর্বশেষ বার্তার ৩ ঘণ্টা পর পুরোনো বার্তা আর দেখানো হবে না।</small>}
                  </div>
                  <form className="chat-send" onSubmit={sendMessage}>
                    <input value={message} maxLength={4000} onChange={(event) => setMessage(event.target.value)} placeholder="বার্তা লিখুন" />
                    <button type="submit" disabled={busy || !message.trim()} aria-label="পাঠান"><Send size={18} /></button>
                  </form>
                </>
              ) : <p>কথোপকথন খুলতে কাউকে খুঁজুন বা আগের চ্যাট নির্বাচন করুন।</p>}
            </div>
          </div>
        </>
      ) : (
        <div className="ai-panel">
          <Sparkles size={28} />
          <h2>BB GO AI</h2>
          <p>
            প্রতিটি ২৪ ঘণ্টায় সর্বোচ্চ ১৫টি AI বার্তা পাঠানো যাবে। ব্যবহৃত: {aiCount}/15
            {aiResetAt && <>। রিসেট: {aiResetAt.toLocaleString("bn-BD")}</>}
          </p>
          {aiAnswer && <div className="ai-answer">{aiAnswer}</div>}
          <form className="chat-send" onSubmit={sendAiPrompt}>
            <input value={aiPrompt} maxLength={4000} onChange={(event) => setAiPrompt(event.target.value)} placeholder="BB GO AI-কে প্রশ্ন করুন" disabled={aiCount >= 15 || aiBusy} />
            <button type="submit" disabled={aiBusy || aiCount >= 15 || !aiPrompt.trim()} aria-label="AI-কে পাঠান"><Send size={18} /></button>
          </form>
          {aiCount >= 15 && <small className="error-message">এই ২৪ ঘণ্টার ১৫টি AI বার্তা শেষ হয়েছে।</small>}
        </div>
      )}
      {error && <p className="error-message">{error}</p>}
    </section>
  );
}

function Profile({ session }) {
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState("user");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!session) return;
    Promise.all([
      supabase.from("profiles")
      .select("id,username,display_name,bio,avatar_url")
      .eq("id", session.user.id)
      .single(),
      supabase.from("app_roles").select("role").eq("user_id", session.user.id).maybeSingle()
    ]).then(([profileResult, roleResult]) => {
      if (profileResult.error) setMessage(profileResult.error.message);
      else {
        const data = profileResult.data;
        setProfile(data);
        setUsername(data.username || "");
        setDisplayName(data.display_name || "");
        setBio(data.bio || "");
      }
      if (roleResult.error) setMessage(roleResult.error.message);
      else setRole(roleResult.data?.role || "user");
    });
  }, [session?.user?.id]);

  async function saveProfile(event) {
    event.preventDefault();
    setMessage("");
    let avatarUrl = profile?.avatar_url || null;
    if (avatar) {
      const extension = avatar.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${session.user.id}/${crypto.randomUUID()}.${extension}`;
      const upload = await supabase.storage.from("avatars").upload(path, avatar, { upsert: false });
      if (upload.error) {
        setMessage(upload.error.message);
        return;
      }
      avatarUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    }
    const result = await supabase.from("profiles")
      .update({
        username: username.trim().toLowerCase(),
        display_name: displayName.trim(),
        bio: bio.trim(),
        avatar_url: avatarUrl
      })
      .eq("id", session.user.id);
    if (result.error) setMessage(result.error.message);
    else {
      setProfile((current) => ({ ...current, username, display_name: displayName, bio, avatar_url: avatarUrl }));
      setMessage("প্রোফাইল আপডেট হয়েছে।");
    }
  }

  if (!session) {
    return (
      <section className="empty-state">
        <h2>নিজের প্রোফাইল খুলতে লগইন করুন</h2>
      </section>
    );
  }
  if (!profile) return <section className="loading-state">প্রোফাইল লোড হচ্ছে...</section>;
  return (
    <section className="profile-card">
      {profile.avatar_url ? <img className="profile-avatar-image" src={profile.avatar_url} alt="প্রোফাইল ছবি" /> : <span className="profile-avatar">{(displayName || username || "?").slice(0, 1).toUpperCase()}</span>}
      <h2>@{profile.username}</h2>
      {role !== "user" && <span className="role-badge">{role === "owner" ? "BB GO Owner" : role === "admin" ? "Admin" : "Moderator"}</span>}
      <form className="profile-form" onSubmit={saveProfile}>
        <label>ইউজারনেম<input required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" value={username} onChange={(event) => setUsername(event.target.value)} /></label>
        <label>নাম<input maxLength={60} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
        <label>পরিচিতি<textarea maxLength={160} value={bio} onChange={(event) => setBio(event.target.value)} /></label>
        <label>প্রোফাইল ছবি<input type="file" accept="image/*" onChange={(event) => setAvatar(event.target.files?.[0] || null)} /></label>
        <button className="primary-button" type="submit">প্রোফাইল সংরক্ষণ</button>
      </form>
      <p>{message}</p>
    </section>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState("home");
  const [session, setSession] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  async function loadPosts(currentSession) {
    setLoading(true);
    setLoadError("");
    let query = supabase
      .from("posts")
      .select("*, profiles(username, display_name, avatar_url)")
      .eq("moderation_status", "approved")
      .order("created_at", { ascending: false });
    const result = await query;
    if (result.error) {
      setPosts([]);
      setLoadError(result.error.message);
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
      if (likes.error) {
        setLoadError(likes.error.message);
        setLoading(false);
        return;
      }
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
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setLoadError(error.message);
        setLoading(false);
        return;
      }
      if (!active) return;
      setSession(data.session);
      loadPosts(data.session);
    });
    const subscription = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setPasswordRecovery(_event === "PASSWORD_RECOVERY");
      setTimeout(() => {
        if (!active) return;
        loadPosts(nextSession);
        if (_event === "SIGNED_IN" && nextSession) {
          supabase.functions.invoke("owner-bootstrap").then(({ error }) => {
            const status = error?.context?.status;
            if (error && status !== 403 && status !== 409) {
              setLoadError("Owner setup যাচাই করা যায়নি। Supabase Edge Function ও server secrets পরীক্ষা করুন।");
            }
          });
        }
      }, 0);
    });
    return () => {
      active = false;
      subscription.data.subscription.unsubscribe();
    };
  }, []);

  async function signIn(identifier, password) {
    const value = identifier.trim();
    if (value.includes("@")) return supabase.auth.signInWithPassword({ email: value, password });
    const response = await supabase.functions.invoke("username-login", {
      body: { username: value, password }
    });
    if (response.error) return { error: response.error };
    const { access_token, refresh_token } = response.data || {};
    if (!access_token || !refresh_token) return { error: new Error("লগইন সম্পন্ন হয়নি।") };
    return supabase.auth.setSession({ access_token, refresh_token });
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  async function toggleLike(postId, liked) {
    if (!session) return { error: new Error("লাইক করতে লগইন করুন।") };
    if (liked) {
      return supabase.from("post_likes").insert({ post_id: postId, user_id: session.user.id });
    } else {
      return supabase.from("post_likes").delete().eq("post_id", postId).eq("user_id", session.user.id);
    }
  }

  async function updatePassword(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = form.get("password");
    const result = await supabase.auth.updateUser({ password });
    if (result.error) setLoadError(result.error.message);
    else {
      setPasswordRecovery(false);
      setLoadError("নতুন পাসওয়ার্ড সংরক্ষণ হয়েছে।");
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

      {passwordRecovery && (
        <form className="password-reset-form" onSubmit={updatePassword}>
          <h2>নতুন পাসওয়ার্ড দিন</h2>
          <input name="password" type="password" minLength={8} required placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)" />
          <button className="primary-button" type="submit">পাসওয়ার্ড সংরক্ষণ</button>
        </form>
      )}
      {loadError && <p className="error-banner" role="alert">{loadError}</p>}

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
