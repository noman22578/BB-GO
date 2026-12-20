import React, { useEffect, useState } from "react";
import {
  Bell,
  Bookmark,
  Clapperboard,
  Flag,
  Heart,
  Home,
  LogOut,
  MessageCircle,
  PlusSquare,
  Send,
  Share2,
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

async function authFunctionError(error) {
  const status = error?.context?.status;
  if (status === 423) return new Error("ভুল চেষ্টার সীমা পূর্ণ হয়েছে। ৩ দিন পর আবার চেষ্টা করুন।");
  if (status === 503) return new Error("প্রমাণীকরণ সেবা সাময়িকভাবে পাওয়া যাচ্ছে না। পরে আবার চেষ্টা করুন।");
  if (status === 401) return new Error("ইমেইল/ইউজারনেম অথবা পাসওয়ার্ড সঠিক নয়।");
  if (typeof error?.context?.text === "function") {
    try {
      const message = await error.context.text();
      if (message) return new Error(message);
    } catch {
      // Keep the original error when the response body cannot be read.
    }
  }
  return error;
}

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
          ? await supabase.functions.invoke("signup", {
              body: {
                email,
                password,
                username: username.trim(),
                display_name: displayName.trim()
              }
            })
          : mode === "reset"
            ? await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/`
              })
            : await onSignIn(email, password);
      if (result?.error) {
        throw await authFunctionError(result.error);
      }
      if (mode === "signup") {
        setMessage(result.data?.confirmationRequired
          ? "ইমেইল যাচাই করে অ্যাকাউন্ট সক্রিয় করুন।"
          : "অ্যাকাউন্ট তৈরি হয়েছে।");
      }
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
  const [saved, setSaved] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [following, setFollowing] = useState(false);

  useEffect(() => {
    if (!session || !post.user_id || post.user_id === session.user.id) return;
    supabase.from("follows")
      .select("follower_id")
      .eq("follower_id", session.user.id)
      .eq("following_id", post.user_id)
      .maybeSingle()
      .then(({ data }) => setFollowing(Boolean(data)));
  }, [post.user_id, session?.user?.id]);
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

    async function toggleSave() {
      if (!session) return;
      if (saved) {
        await supabase.from("saved_posts").delete()
          .eq("user_id", session.user.id)
          .eq("post_id", post.id);
        setSaved(false);
      } else {
        const result = await supabase.from("saved_posts").insert({
          user_id: session.user.id,
          post_id: post.id
        });
        if (result.error) setActionMessage(result.error.message);
        else setSaved(true);
      }
    }

    async function sharePost() {
      const url = new URL(window.location.href);
      url.searchParams.set("post", post.id);
      try {
        if (navigator.share) {
          await navigator.share({ title: "BB GO", text: post.caption || "BB GO ভিডিও", url: url.toString() });
        } else {
          await navigator.clipboard.writeText(url.toString());
          setActionMessage("ভিডিওর লিংক কপি হয়েছে।");
        }
      } catch {
        setActionMessage("শেয়ার বাতিল হয়েছে।");
      }
    }

    async function reportPost() {
      if (!session) return;
      const reason = window.prompt("রিপোর্টের কারণ লিখুন:");
      if (!reason?.trim()) return;
      const result = await supabase.from("reports").insert({
        reporter_id: session.user.id,
        target_type: "post",
        target_id: post.id,
        reason: reason.trim()
      });
      setActionMessage(result.error ? result.error.message : "রিপোর্ট পাঠানো হয়েছে।");
    }

    async function notInterested() {
      if (!session) return;
      await supabase.rpc("record_feed_interaction", {
        target_post: post.id,
        interaction_value: "not_interested"
      });
      setActionMessage("এই ধরনের কনটেন্ট কম দেখানো হবে।");
    }

    async function recordView(watchedSeconds = 0) {
      if (!session) return;
      await supabase.rpc("record_video_view", {
        target_post: post.id,
        watched_seconds: watchedSeconds
      });
    }

    async function toggleFollow() {
      if (!session || post.user_id === session.user.id) return;
      if (following) {
        const result = await supabase.from("follows")
          .delete()
          .eq("follower_id", session.user.id)
          .eq("following_id", post.user_id);
        if (!result.error) setFollowing(false);
        else setActionMessage(result.error.message);
      } else {
        const result = await supabase.from("follows").insert({
          follower_id: session.user.id,
          following_id: post.user_id
        });
        if (!result.error) setFollowing(true);
        else setActionMessage(result.error.message);
      }
    }

  return (
    <article className="post-card">
      {post.media_url &&
        (post.media_type?.startsWith("video") ? (
          <video
            className="post-media"
            src={post.media_url}
            controls
            playsInline
            onPlay={() => recordView(0)}
            onTimeUpdate={(event) => {
              if (Math.floor(event.currentTarget.currentTime) > 0 &&
                  Math.floor(event.currentTarget.currentTime) % 10 === 0) {
                recordView(Math.floor(event.currentTarget.currentTime));
              }
            }}
          />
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
          {session && post.user_id !== session.user.id && (
            <button type="button" className="follow-button" onClick={toggleFollow}>
              {following ? "অনফলো" : "ফলো"}
            </button>
          )}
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
        <div className="post-actions">
          <button type="button" className={saved ? "like-button active" : "like-button"} onClick={toggleSave}>
            <Bookmark size={19} fill={saved ? "currentColor" : "none"} /><span>{saved ? "সংরক্ষিত" : "সেভ"}</span>
          </button>
          <button type="button" className="like-button" onClick={sharePost}>
            <Share2 size={19} /><span>শেয়ার</span>
          </button>
          <button type="button" className="like-button" onClick={reportPost}>
            <Flag size={19} /><span>রিপোর্ট</span>
          </button>
          <button type="button" className="like-button" onClick={notInterested}>
            <span>Not Interested</span>
          </button>
        </div>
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
        {actionMessage && <small className="error-message">{actionMessage}</small>}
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

function StoryStrip({ session }) {
  const [stories, setStories] = useState([]);

  useEffect(() => {
    if (!session) {
      setStories([]);
      return;
    }
    supabase.from("stories")
      .select("id,user_id,media_url,media_type,created_at,profiles(username,display_name,avatar_url)")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(30)
      .then(({ data, error }) => {
        if (!error) setStories(data || []);
      });
  }, [session?.user?.id]);

  async function viewStory(story) {
    await supabase.from("story_views").insert({
      story_id: story.id,
      viewer_id: session.user.id
    });
  }

  if (!session || !stories.length) return null;
  return (
    <section className="story-strip" aria-label="স্টোরি">
      {stories.map((story) => (
        <button
          type="button"
          key={story.id}
          className="story-item"
          onClick={() => {
            viewStory(story);
            window.open(story.media_url, "_blank", "noopener,noreferrer");
          }}
        >
          {story.profiles?.avatar_url
            ? <img src={story.profiles.avatar_url} alt="" />
            : <span>{(story.profiles?.display_name || story.profiles?.username || "?").slice(0, 1).toUpperCase()}</span>}
          <small>@{story.profiles?.username || "user"}</small>
        </button>
      ))}
    </section>
  );
}

function LeaderboardStrip({ session }) {
  const [month, setMonth] = useState("");
  const [viewers, setViewers] = useState([]);
  const [earners, setEarners] = useState([]);

  useEffect(() => {
    const now = new Date();
    const monthValue = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    setMonth(monthValue);
    supabase.from("leaderboard_monthly")
      .select("category,rank,score,profiles(username,display_name,avatar_url)")
      .eq("month", monthValue)
      .order("category")
      .order("rank")
      .then(({ data, error }) => {
        if (error) return;
        setViewers((data || []).filter((item) => item.category === "viewers"));
        setEarners((data || []).filter((item) => item.category === "earners"));
      });
  }, [session?.user?.id]);

  if (!viewers.length && !earners.length) return null;
  return (
    <section className="leaderboard-strip">
      <h2>মাসিক Leaderboard</h2>
      {viewers.length > 0 && (
        <div>
          <h3>Top 7 Viewers</h3>
          {viewers.map((item) => (
            <p key={`v-${item.rank}`}><span>{item.rank}</span>@{item.profiles?.username || "user"} — {item.score}</p>
          ))}
        </div>
      )}
      {earners.length > 0 && (
        <div>
          <h3>Top 7 Earners</h3>
          {earners.map((item) => (
            <p key={`e-${item.rank}`}><span>{item.rank}</span>@{item.profiles?.username || "user"} — {item.score}</p>
          ))}
        </div>
      )}
      <small>{month}</small>
    </section>
  );
}

function CreatePost({ session, onCreated }) {
  const [caption, setCaption] = useState("");
  const [kind, setKind] = useState("post");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  let mediaObjectPath = null;

  function validateFile(selected) {
    if (!selected) return null;
    if (selected.type.startsWith("image/")) {
      if (selected.size > 20 * 1024 * 1024) return "ছবির সর্বোচ্চ সাইজ ২০ MB।";
      if (!["image/jpeg", "image/png", "image/webp"].includes(selected.type)) return "শুধু JPG, PNG বা WebP ছবি দিন।";
    } else if (selected.type.startsWith("video/")) {
      if (selected.size > 500 * 1024 * 1024) return "ভিডিওর সর্বোচ্চ সাইজ 500 MB।";
      if (!["video/mp4", "video/webm", "video/quicktime"].includes(selected.type)) return "শুধু MP4, WebM বা MOV ভিডিও দিন।";
    } else {
      return "শুধু ছবি বা ভিডিও আপলোড করুন।";
    }
    return null;
  }

  function selectFile(selected) {
    const validationError = validateFile(selected);
    if (validationError) {
      setMessage(validationError);
      setFile(null);
      return;
    }
    setMessage("");
    setFile(selected);
  }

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
        mediaObjectPath = path;
        await supabase.from("media_assets").insert({
          owner_id: session.user.id,
          bucket: "posts",
          object_path: path,
          public_url: mediaUrl,
          media_type: mediaType,
          file_size: file.size,
          scan_status: "pending"
        });
      }
      if (kind === "story") {
        if (!mediaUrl) throw new Error("স্টোরির জন্য ছবি বা ভিডিও দিন।");
        const story = await supabase.from("stories").insert({
          user_id: session.user.id,
          media_url: mediaUrl,
          media_type: mediaType,
          expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        });
        if (story.error) throw story.error;
        setCaption("");
        setFile(null);
        setKind("post");
        setMessage("২৪ ঘণ্টার স্টোরি প্রকাশিত হয়েছে।");
        await onCreated();
        return;
      }
      const result = await supabase.from("posts").insert({
        user_id: session.user.id,
        caption: caption.trim(),
        kind,
        media_url: mediaUrl,
        media_type: mediaType
      }).select("id").single();
      if (result.error) throw result.error;
      if (file && result.data?.id) {
        await supabase.from("media_assets")
          .update({ post_id: result.data.id })
          .eq("bucket", "posts")
          .eq("owner_id", session.user.id)
          .eq("object_path", mediaObjectPath);
      }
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
              <option value="story">স্টোরি</option>
            </select>
          </label>
          <label>
            ছবি বা ভিডিও
            <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" onChange={(event) => selectFile(event.target.files?.[0] || null)} />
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

function AdminPage({ session, onBack }) {
  const [stats, setStats] = useState({
    users: 0,
    videos: 0,
    reports: 0,
    earnings: 0,
    payments: 0
  });
  const [reports, setReports] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("posts").select("id", { count: "exact", head: true }),
      supabase.from("reports").select("id,target_type,target_id,reason,status,created_at").eq("status", "open").order("created_at", { ascending: false }).limit(20),
      supabase.from("earnings").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "pending")
    ]).then(([users, videos, reportResult, earnings, payments]) => {
      if (reportResult.error) setError(reportResult.error.message);
      setReports(reportResult.data || []);
      setStats({
        users: users.count || 0,
        videos: videos.count || 0,
        reports: reportResult.data?.length || 0,
        earnings: earnings.count || 0,
        payments: payments.count || 0
      });
    });
  }, [session?.user?.id]);

  async function resolveReport(reportId, status) {
    const result = await supabase.rpc("resolve_report", {
      target_report: reportId,
      resolution_status: status,
      resolution_note_value: status === "resolved" ? "Admin resolved this report" : "Admin rejected this report"
    });
    if (result.error) setError(result.error.message);
    else setReports((items) => items.filter((item) => item.id !== reportId));
  }

  return (
    <section className="admin-page">
      <div className="admin-heading">
        <div>
          <h2>Admin Dashboard</h2>
          <p>BB GO বাস্তব পরিচালনা ও moderation</p>
        </div>
        <button type="button" onClick={onBack}>প্রোফাইলে ফিরুন</button>
      </div>
      <div className="admin-stats">
        <article><strong>{stats.users}</strong><span>ইউজার</span></article>
        <article><strong>{stats.videos}</strong><span>ভিডিও</span></article>
        <article><strong>{stats.reports}</strong><span>খোলা রিপোর্ট</span></article>
        <article><strong>{stats.earnings}</strong><span>পেন্ডিং earning</span></article>
        <article><strong>{stats.payments}</strong><span>পেন্ডিং payment</span></article>
      </div>
      <section className="admin-reports">
        <h3>রিপোর্ট review queue</h3>
        {reports.map((report) => (
          <article key={report.id}>
            <div>
              <strong>{report.target_type}</strong>
              <p>{report.reason}</p>
              <small>{new Date(report.created_at).toLocaleString("bn-BD")}</small>
            </div>
            <div className="admin-actions">
              <button type="button" onClick={() => resolveReport(report.id, "resolved")}>Resolved</button>
              <button type="button" onClick={() => resolveReport(report.id, "rejected")}>Rejected</button>
            </div>
          </article>
        ))}
        {!reports.length && <p>খোলা রিপোর্ট নেই।</p>}
        {error && <p className="error-message">{error}</p>}
      </section>
    </section>
  );
}

function Profile({ session, onOpenAdmin }) {
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState("user");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState(null);
  const [message, setMessage] = useState("");
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [mfaFactor, setMfaFactor] = useState(null);
  const [mfaQr, setMfaQr] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaStatus, setMfaStatus] = useState("");
  const [deviceSessions, setDeviceSessions] = useState([]);

  useEffect(() => {
    if (!session) return;
    Promise.all([
      supabase.from("profiles")
      .select("id,username,display_name,bio,avatar_url")
      .eq("id", session.user.id)
      .single(),
      supabase.from("app_roles").select("role").eq("user_id", session.user.id).maybeSingle()
      ,
      supabase.auth.mfa.listFactors(),
      supabase.from("user_sessions")
        .select("id,device_name,last_seen_at,revoked_at")
        .eq("user_id", session.user.id)
        .is("revoked_at", null)
        .order("last_seen_at", { ascending: false })
    ]).then(([profileResult, roleResult, factorsResult, sessionsResult]) => {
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
      const factors = factorsResult?.data?.totp || factorsResult?.data?.all || [];
      setMfaStatus(factors.some((factor) => factor.status === "verified") ? "চালু আছে" : "চালু নেই");
      setDeviceSessions(sessionsResult.error ? [] : (sessionsResult.data || []));
    });
  }, [session?.user?.id]);

  async function enrollMfa() {
    setMfaBusy(true);
    setMfaStatus("");
    const result = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "BB GO Account" });
    setMfaBusy(false);
    if (result.error) {
      setMfaStatus(result.error.message);
      return;
    }
    setMfaFactor(result.data);
    setMfaQr(result.data?.totp?.qr_code || "");
  }

  async function verifyMfa(event) {
    event.preventDefault();
    if (!mfaFactor?.id || !mfaCode.trim()) return;
    setMfaBusy(true);
    const challenge = await supabase.auth.mfa.challenge({ factorId: mfaFactor.id });
    if (challenge.error) {
      setMfaStatus(challenge.error.message);
      setMfaBusy(false);
      return;
    }
    const verified = await supabase.auth.mfa.verify({
      factorId: mfaFactor.id,
      challengeId: challenge.data.id,
      code: mfaCode.trim()
    });
    setMfaBusy(false);
    if (verified.error) setMfaStatus(verified.error.message);
    else {
      setMfaStatus("চালু আছে");
      setMfaQr("");
      setMfaCode("");
    }
  }

  async function disableMfa() {
    const factors = await supabase.auth.mfa.listFactors();
    const activeFactors = factors.data?.totp || factors.data?.all || [];
    if (!activeFactors.length) return;
    setMfaBusy(true);
    await supabase.auth.mfa.unenroll({ factorId: activeFactors[0].id });
    setMfaBusy(false);
    setMfaStatus("চালু নেই");
  }

  async function revokeDevice(sessionId) {
    const result = await supabase.rpc("revoke_all_sessions");
    if (result.error) setMessage(result.error.message);
    else setDeviceSessions((items) => items.filter((item) => item.id !== sessionId));
  }

  async function revokeAllDevices() {
    const result = await supabase.rpc("revoke_all_sessions");
    if (result.error) setMessage(result.error.message);
    else {
      setDeviceSessions([]);
      await supabase.auth.signOut({ scope: "global" });
    }
  }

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

  async function requestExport() {
    setPrivacyBusy(true);
    const result = await supabase.rpc("request_account_export");
    setMessage(result.error ? result.error.message : "অ্যাকাউন্ট ডাটা export অনুরোধ করা হয়েছে।");
    setPrivacyBusy(false);
  }

  async function requestDeletion() {
    if (!window.confirm("৩০ দিনের grace period শেষে অ্যাকাউন্ট deletion শুরু হবে। অনুরোধ করবেন?")) return;
    setPrivacyBusy(true);
    const result = await supabase.rpc("request_account_deletion", {
      reason: "User requested account deletion"
    });
    setMessage(result.error ? result.error.message : "৩০ দিনের deletion grace period শুরু হয়েছে।");
    setPrivacyBusy(false);
  }

  async function submitAppeal() {
    const reason = window.prompt("আপনার Appeal-এর বিস্তারিত কারণ লিখুন:");
    if (!reason?.trim()) return;
    const result = await supabase.rpc("submit_appeal", {
      appeal_target_type: "account",
      appeal_target_id: session.user.id,
      appeal_report_id: null,
      appeal_reason: reason.trim()
    });
    setMessage(result.error ? result.error.message : "Appeal review queue-তে পাঠানো হয়েছে।");
  }

  async function enablePushNotifications() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setMessage("এই browser Push Notification সমর্থন করে না।");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setMessage("Notification permission দেওয়া হয়নি।");
      return;
    }
    const registration = await navigator.serviceWorker.ready;
    const publicKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY;
    if (!publicKey) {
      setMessage("Push public key server-side configure করা বাকি আছে।");
      return;
    }
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicKey
    });
    const data = subscription.toJSON();
    const result = await supabase.from("push_subscriptions").upsert({
      user_id: session.user.id,
      endpoint: data.endpoint,
      p256dh: data.keys?.p256dh,
      auth: data.keys?.auth
    });
    setMessage(result.error ? result.error.message : "Push Notification চালু হয়েছে।");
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
      {role !== "user" && (
        <button type="button" className="primary-button" onClick={onOpenAdmin}>Admin Dashboard</button>
      )}
      <form className="profile-form" onSubmit={saveProfile}>
        <label>ইউজারনেম<input required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" value={username} onChange={(event) => setUsername(event.target.value)} /></label>
        <label>নাম<input maxLength={60} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
        <label>পরিচিতি<textarea maxLength={160} value={bio} onChange={(event) => setBio(event.target.value)} /></label>
        <label>প্রোফাইল ছবি<input type="file" accept="image/*" onChange={(event) => setAvatar(event.target.files?.[0] || null)} /></label>
        <button className="primary-button" type="submit">প্রোফাইল সংরক্ষণ</button>
      </form>
      <div className="privacy-actions">
        <button type="button" disabled={privacyBusy} onClick={requestExport}>ডাটা export করুন</button>
        <button type="button" disabled={privacyBusy} onClick={requestDeletion}>অ্যাকাউন্ট deletion অনুরোধ</button>
        <button type="button" onClick={submitAppeal}>Appeal সাবমিট করুন</button>
        <button type="button" onClick={enablePushNotifications}>Push Notification চালু করুন</button>
      </div>
      <section className="security-panel">
        <h3>দ্বি-ধাপ নিরাপত্তা (2FA)</h3>
        <p>অবস্থা: {mfaStatus || "পরীক্ষা করা হচ্ছে"}</p>
        {!mfaQr && mfaStatus !== "চালু আছে" && (
          <button type="button" disabled={mfaBusy} onClick={enrollMfa}>Authenticator setup</button>
        )}
        {mfaQr && (
          <form className="mfa-form" onSubmit={verifyMfa}>
            <img src={mfaQr} alt="Authenticator QR Code" />
            <input inputMode="numeric" pattern="[0-9]*" maxLength={6} value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} placeholder="৬ সংখ্যার কোড" />
            <button type="submit" disabled={mfaBusy || mfaCode.length !== 6}>MFA যাচাই ও চালু</button>
          </form>
        )}
        {mfaStatus === "চালু আছে" && (
          <button type="button" disabled={mfaBusy} onClick={disableMfa}>2FA বন্ধ করুন</button>
        )}
        <h3>Device Management</h3>
        {deviceSessions.map((device) => (
          <div className="device-row" key={device.id}>
            <span>{device.device_name || "অজানা Device"}</span>
            <small>{device.last_seen_at ? new Date(device.last_seen_at).toLocaleString("bn-BD") : ""}</small>
            <button type="button" onClick={() => revokeDevice(device.id)}>Logout</button>
          </div>
        ))}
        {!deviceSessions.length && <small>কোনো সক্রিয় লগইন Device পাওয়া যায়নি।</small>}
        <button type="button" onClick={revokeAllDevices}>সব Device থেকে Logout</button>
      </section>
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
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const splashTimer = window.setTimeout(() => setShowSplash(false), 1200);
    return () => window.clearTimeout(splashTimer);
  }, []);

  async function loadPosts(currentSession) {
    setLoading(true);
    setLoadError("");
    const result = currentSession
      ? await supabase.rpc("get_recommended_posts", { page_limit: 30 })
      : await supabase
          .from("posts")
          .select("*, profiles(username, display_name, avatar_url)")
          .eq("moderation_status", "approved")
          .order("created_at", { ascending: false });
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
    const response = value.includes("@")
      ? await supabase.functions.invoke("email-login", {
          body: { email: value, password }
        })
      : await supabase.functions.invoke("username-login", {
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

  async function openNotifications() {
    if (!session) {
      setShowNotifications((value) => !value);
      return;
    }
    setShowNotifications((value) => !value);
    const result = await supabase.from("notifications")
      .select("id,type,data,read_at,created_at,profiles:actor_id(username,display_name)")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (!result.error) setNotifications(result.data || []);
  }

  async function markNotificationsRead() {
    if (!session) return;
    await supabase.from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .eq("user_id", session.user.id);
    setNotifications((items) => items.map((item) => ({ ...item, read_at: item.read_at || new Date().toISOString() })));
  }

  if (showSplash) {
    return (
      <main className="bb-go-splash" aria-label="BB GO চালু হচ্ছে">
        <img src="./branding/bb-go-logo.png" alt="BB GO" />
        <h1>BB GO</h1>
      </main>
    );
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
        <button className="icon-button" type="button" aria-label="বিজ্ঞপ্তি" onClick={openNotifications}>
          <Bell size={20} />
        </button>
      </header>

      {showNotifications && (
        <aside className="notification-panel">
          <div className="notification-heading">
            <strong>বিজ্ঞপ্তি</strong>
            {session && <button type="button" onClick={markNotificationsRead}>সব পড়া হয়েছে</button>}
          </div>
          {!session && <p>বিজ্ঞপ্তি দেখতে লগইন করুন।</p>}
          {session && !notifications.length && <p>এখনো কোনো বিজ্ঞপ্তি নেই।</p>}
          {notifications.map((item) => (
            <article className={item.read_at ? "notification-item" : "notification-item unread"} key={item.id}>
              <strong>@{item.profiles?.username || "BB GO"}</strong>
              <span>
                {item.type === "like" && " আপনার ভিডিওতে লাইক দিয়েছেন।"}
                {item.type === "comment" && " আপনার ভিডিওতে মন্তব্য করেছেন।"}
                {item.type === "follow" && " আপনাকে ফলো করেছেন।"}
                {item.type === "message" && " নতুন বার্তা পাঠিয়েছেন।"}
                {item.type === "payment" && " পেমেন্ট আপডেট আছে।"}
                {item.type === "admin" && " অ্যাডমিন আপডেট আছে।"}
                {item.type === "video" && " ভিডিও আপডেট আছে।"}
              </span>
              <small>{new Date(item.created_at).toLocaleString("bn-BD")}</small>
            </article>
          ))}
        </aside>
      )}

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
          {activePage === "home" && <StoryStrip session={session} />}
          {activePage === "home" && <LeaderboardStrip session={session} />}
          {activePage === "home" && <Feed kind="home" session={session} posts={posts} onLike={toggleLike} />}
          {activePage === "shorts" && <Feed kind="shorts" session={session} posts={posts} onLike={toggleLike} />}
          {activePage === "create" && <CreatePost session={session} onCreated={() => loadPosts(session)} />}
          {activePage === "chat" && <Chat session={session} />}
          {activePage === "profile" && <Profile session={session} onOpenAdmin={() => setActivePage("admin")} />}
          {activePage === "admin" && <AdminPage session={session} onBack={() => setActivePage("profile")} />}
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
