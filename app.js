/* =========================================================
   LET'S CONNECT — REAL SUPABASE CONNECTED APP.JS
   Requires Supabase tables: profiles, posts, post_likes, post_comments, messages
   Storage bucket: post-media (public bucket for post media)
   Add the Supabase JS CDN + project credentials in index.html as described below.
   ========================================================= */

"use strict";

const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY";
const MEDIA_BUCKET = "post-media";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"
}[c]));
const initials = name => String(name || "Member").trim().split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()||"").join("");
const dateLabel = value => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(date);
};
const toast = message => {
  let el = $("#lcToast");
  if (!el) {
    el = document.createElement("div");
    el.id = "lcToast";
    el.className = "app-toast";
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(()=>el.classList.remove("show"), 3000);
};

let db = null;
let currentUser = null;
let currentProfile = null;
let feedPosts = [];
let pickedFile = null;
let pickedType = null;
let realtimePosts = null;

function supabaseReady() {
  return window.supabase?.createClient &&
    SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_URL.includes("YOUR_SUPABASE");
}

async function boot() {
  initializeTheme();
  if (!supabaseReady()) {
    setFeedNotice("Connect Supabase to enable real accounts, shared posts, and uploads. Add your project URL and public anon key in app.js.");
    bindComposer();
    initializeSearch();
    return;
  }

  db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const {data:{session}, error} = await db.auth.getSession();
  if (error) console.error(error);
  currentUser = session?.user || null;
  if (currentUser) await loadProfile();
  bindComposer();
  initializeSearch();
  initializeNotifications();
  await loadFeed();
  subscribeFeed();

  db.auth.onAuthStateChange(async (_event, session) => {
    currentUser = session?.user || null;
    currentProfile = null;
    if (currentUser) await loadProfile();
    await loadFeed();
  });
  refreshIcons();
}

/* AUTH / PROFILE */
async function loadProfile() {
  if (!currentUser || !db) return;
  const {data,error} = await db.from("profiles")
    .select("id,username,full_name,avatar_url")
    .eq("id",currentUser.id).maybeSingle();
  if (error) console.error("Profile load:",error.message);
  currentProfile = data || {
    id: currentUser.id,
    username: currentUser.user_metadata?.username || currentUser.email?.split("@")[0] || "member",
    full_name: currentUser.user_metadata?.full_name || currentUser.email?.split("@")[0] || "Member",
    avatar_url: currentUser.user_metadata?.avatar_url || null
  };
  const loginLink = $(".login-button");
  if (loginLink && currentUser) {
    loginLink.textContent = "Log out";
    loginLink.href = "#logout";
    loginLink.onclick = async event => {
      event.preventDefault();
      const {error} = await db.auth.signOut();
      if (error) toast(error.message);
      else location.href = "index.html";
    };
  }
}
function profileAvatar(profile, className="post-avatar") {
  const name = profile?.full_name || profile?.username || "Member";
  return profile?.avatar_url
    ? `<img class="${className}" src="${escapeHTML(profile.avatar_url)}" alt="${escapeHTML(name)}" loading="lazy">`
    : `<span class="${className} avatar-initials">${escapeHTML(initials(name))}</span>`;
}
function requireLogin() {
  if (!currentUser) {
    toast("Please log in or create an account first.");
    setTimeout(()=>location.href="login.html",700);
    return false;
  }
  return true;
}

/* FEED */
function setFeedNotice(message) {
  const feed = $("#postsFeed");
  if (!feed) return;
  feed.innerHTML = `<div class="empty-feed"><h2>LET'S CONNECT</h2><p>${escapeHTML(message)}</p></div>`;
}
async function loadFeed() {
  const feed = $("#postsFeed");
  if (!feed || !db) return;
  feed.innerHTML = `<div class="empty-feed"><p>Loading posts…</p></div>`;
  const {data,error} = await db.from("posts")
    .select("id,user_id,content,media_url,media_type,privacy,created_at,profiles(id,username,full_name,avatar_url),post_likes(user_id),post_comments(id)")
    .eq("privacy","public")
    .order("created_at",{ascending:false})
    .limit(50);
  if (error) {
    console.error("Feed:",error);
    setFeedNotice("Could not load posts. Check that Supabase tables and Row Level Security policies are set up.");
    return;
  }
  feedPosts = data || [];
  renderFeed(feedPosts);
}
function renderFeed(posts) {
  const feed = $("#postsFeed");
  if (!feed) return;
  if (!posts.length) {
    feed.innerHTML = `<div class="empty-feed"><h2>Your feed starts here</h2><p>Be the first to share something with the community.</p></div>`;
    refreshIcons(); return;
  }
  feed.innerHTML = posts.map(post => {
    const profile = post.profiles || {};
    const name = profile.full_name || profile.username || "Member";
    const liked = !!currentUser && (post.post_likes||[]).some(l=>l.user_id===currentUser.id);
    const likes = (post.post_likes||[]).length;
    const comments = (post.post_comments||[]).length;
    const media = post.media_url ? (post.media_type==="video"
      ? `<video class="post-media" src="${escapeHTML(post.media_url)}" controls preload="metadata"></video>`
      : `<img class="post-media" src="${escapeHTML(post.media_url)}" alt="Post media" loading="lazy">`) : "";
    return `<article class="social-post" data-post-id="${escapeHTML(post.id)}">
      <div class="post-header">${profileAvatar(profile)}<div class="post-author"><strong>${escapeHTML(name)}</strong><span>${escapeHTML(dateLabel(post.created_at))} · Public</span></div>
      ${currentUser?.id===post.user_id?`<button class="post-delete" data-delete-post="${escapeHTML(post.id)}" aria-label="Delete post">×</button>`:""}</div>
      ${post.content?`<div class="post-content">${escapeHTML(post.content).replace(/\n/g,"<br>")}</div>`:""}
      ${media}
      <div class="post-engagement"><span>${likes} ${likes===1?"like":"likes"}</span><span>${comments} ${comments===1?"comment":"comments"}</span></div>
      <div class="post-actions">
        <button type="button" class="like-button ${liked?"liked":""}" data-like-post="${escapeHTML(post.id)}"><i data-lucide="heart"></i> Like</button>
        <button type="button" data-comment-post="${escapeHTML(post.id)}"><i data-lucide="message-circle"></i> Comment</button>
        <button type="button" data-share-post="${escapeHTML(post.id)}"><i data-lucide="share-2"></i> Share</button>
      </div>
      <div class="post-comments" id="comments-${escapeHTML(post.id)}"></div>
    </article>`;
  }).join("");
  bindPostActions();
  refreshIcons();
}
function bindPostActions() {
  $$("[data-like-post]").forEach(btn=>btn.onclick=()=>toggleLike(btn.dataset.likePost));
  $$("[data-comment-post]").forEach(btn=>btn.onclick=()=>showComments(btn.dataset.commentPost));
  $$("[data-share-post]").forEach(btn=>btn.onclick=()=>sharePost(btn.dataset.sharePost));
  $$("[data-delete-post]").forEach(btn=>btn.onclick=()=>deletePost(btn.dataset.deletePost));
}
async function toggleLike(postId) {
  if (!requireLogin()) return;
  const {data:existing,error:lookupError} = await db.from("post_likes")
    .select("id").eq("post_id",postId).eq("user_id",currentUser.id).maybeSingle();
  if (lookupError) { toast(lookupError.message); return; }
  const result = existing
    ? await db.from("post_likes").delete().eq("post_id",postId).eq("user_id",currentUser.id)
    : await db.from("post_likes").insert({post_id:postId,user_id:currentUser.id});
  if (result.error) toast(result.error.message);
  else await loadFeed();
}
async function showComments(postId) {
  if (!db) return;
  const area = $(`#comments-${CSS.escape(postId)}`);
  if (!area) return;
  const {data,error} = await db.from("post_comments")
    .select("id,post_id,user_id,content,created_at,profiles(full_name,username,avatar_url)")
    .eq("post_id",postId).order("created_at",{ascending:true}).limit(100);
  if (error) { toast(error.message); return; }
  area.innerHTML = `${(data||[]).map(c=>`<div class="comment-item"><strong>${escapeHTML(c.profiles?.full_name||c.profiles?.username||"Member")}</strong><p>${escapeHTML(c.content)}</p><small>${escapeHTML(dateLabel(c.created_at))}</small></div>`).join("")}
    <form class="comment-form" data-comment-form="${escapeHTML(postId)}"><input name="comment" maxlength="2000" placeholder="Write a comment…" required><button type="submit">Send</button></form>`;
  const form = $(`[data-comment-form="${CSS.escape(postId)}"]`,area);
  form.onsubmit = async e => {
    e.preventDefault(); if (!requireLogin()) return;
    const content = new FormData(form).get("comment").toString().trim();
    if (!content) return;
    const {error:insertError} = await db.from("post_comments").insert({post_id:postId,user_id:currentUser.id,content});
    if (insertError) toast(insertError.message);
    else { await showComments(postId); await loadFeed(); }
  };
}
async function deletePost(postId) {
  if (!requireLogin() || !confirm("Delete this post permanently?")) return;
  const {error} = await db.from("posts").delete().eq("id",postId).eq("user_id",currentUser.id);
  if (error) toast(error.message); else {toast("Post deleted."); await loadFeed();}
}
async function sharePost(postId) {
  const url = `${location.origin}${location.pathname}#post-${postId}`;
  try {
    if (navigator.share) await navigator.share({title:"LET'S CONNECT post",url});
    else { await navigator.clipboard.writeText(url); toast("Post link copied."); }
  } catch (error) { if (error.name!=="AbortError") toast("Unable to share this post."); }
}
function subscribeFeed() {
  if (!db) return;
  if (realtimePosts) db.removeChannel(realtimePosts);
  realtimePosts = db.channel("public-posts-feed")
    .on("postgres_changes",{event:"*",schema:"public",table:"posts"},()=>loadFeed())
    .on("postgres_changes",{event:"*",schema:"public",table:"post_likes"},()=>loadFeed())
    .on("postgres_changes",{event:"*",schema:"public",table:"post_comments"},()=>loadFeed())
    .subscribe();
}

/* POST COMPOSER + STORAGE UPLOAD */
function bindComposer() {
  $("#openPostComposer")?.addEventListener("click",openComposer);
  $("#addPhotoButton")?.addEventListener("click",()=>{openComposer();chooseMedia("image");});
  $("#addVideoButton")?.addEventListener("click",()=>{openComposer();chooseMedia("video");});
  $("#addFeelingButton")?.addEventListener("click",()=>{openComposer();const t=$("#postText");if(t){t.value="I'm feeling 😊 ";t.focus();}});
}
function openComposer() {
  if (!requireLogin()) return;
  createComposerModal();
  const modal=$("#postModal");
  modal.classList.add("show");
  document.body.style.overflow="hidden";
  $("#postText").value="";
  $("#mediaPreview").innerHTML="";
  $("#postError").textContent="";
  pickedFile=null;pickedType=null;
  $("#postPrivacy").value="public";
  $("#postText").focus();
}
function createComposerModal() {
  if ($("#postModal")) return;
  const modal=document.createElement("div");
  modal.id="postModal";modal.className="post-modal";
  modal.innerHTML=`<div class="post-modal-overlay"></div><div class="post-modal-content">
    <div class="post-modal-header"><h2>Create post</h2><button id="closePostModal" type="button" aria-label="Close">×</button></div>
    <textarea id="postText" maxlength="10000" placeholder="What's happening? Share something…"></textarea>
    <div id="mediaPreview"></div>
    <div class="post-privacy-control"><label for="postPrivacy">Audience</label><select id="postPrivacy"><option value="public">Public</option></select></div>
    <div class="post-tool-buttons"><button id="modalPhotoButton" type="button">📷 Photo</button><button id="modalVideoButton" type="button">🎥 Video</button></div>
    <button id="publishPostButton" class="publish-post-button" type="button">Publish post</button><p id="postError" class="post-error" role="status"></p>
    </div>`;
  document.body.appendChild(modal);
  $("#closePostModal").onclick=closeComposer;
  $(".post-modal-overlay",modal).onclick=closeComposer;
  $("#modalPhotoButton").onclick=()=>chooseMedia("image");
  $("#modalVideoButton").onclick=()=>chooseMedia("video");
  $("#publishPostButton").onclick=publishPost;
}
function closeComposer() {
  $("#postModal")?.classList.remove("show");
  document.body.style.overflow="";
  if (pickedFile?.previewURL) URL.revokeObjectURL(pickedFile.previewURL);
  pickedFile=null;pickedType=null;
}
function chooseMedia(type) {
  if (!requireLogin()) return;
  const input=document.createElement("input");input.type="file";
  input.accept=type==="image"?"image/*":"video/*";
  input.onchange=()=>{
    const file=input.files?.[0];if(!file)return;
    const error=$("#postError");
    if (!file.type.startsWith(type==="image"?"image/":"video/")) {error.textContent=`Choose a valid ${type} file.`;return;}
    const max=type==="image"?15*1024*1024:100*1024*1024;
    if(file.size>max){error.textContent=type==="image"?"Image maximum is 15 MB. Video maximum is 100 MB.":"Video maximum is 100 MB.";return;}
    if(pickedFile?.previewURL)URL.revokeObjectURL(pickedFile.previewURL);
    pickedFile={file,previewURL:URL.createObjectURL(file)};pickedType=type;
    $("#mediaPreview").innerHTML=type==="image"
      ?`<img src="${pickedFile.previewURL}" alt="Preview" style="max-width:100%;max-height:320px;border-radius:12px">`
      :`<video src="${pickedFile.previewURL}" controls style="max-width:100%;max-height:320px;border-radius:12px"></video>`;
    error.textContent="";
  };
  input.click();
}
async function publishPost() {
  if (!requireLogin()) return;
  const button=$("#publishPostButton"), errorEl=$("#postError");
  const content=$("#postText").value.trim();
  if (!content && !pickedFile) {errorEl.textContent="Write something or attach a photo/video.";return;}
  button.disabled=true;button.textContent="Publishing…";errorEl.textContent="";
  try {
    let mediaUrl=null;
    if (pickedFile) {
      const file=pickedFile.file;
      const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
      const path=`${currentUser.id}/${Date.now()}-${safeName}`;
      const {error:uploadError}=await db.storage.from(MEDIA_BUCKET).upload(path,file,{upsert:false,contentType:file.type});
      if(uploadError)throw uploadError;
      const {data}=db.storage.from(MEDIA_BUCKET).getPublicUrl(path);
      mediaUrl=data.publicUrl;
    }
    const {error:postError}=await db.from("posts").insert({
      user_id:currentUser.id,content,media_url:mediaUrl,media_type:pickedType,privacy:"public"
    });
    if(postError)throw postError;
    closeComposer();toast("Your post is published for everyone.");
    await loadFeed();
  } catch(error) {
    console.error(error);
    errorEl.textContent=error.message||"Could not publish. Check database policies and storage bucket.";
  } finally {
    button.disabled=false;button.textContent="Publish post";
  }
}

/* THEME, SEARCH, NOTIFICATIONS */
function initializeTheme() {
  const saved=localStorage.getItem("letsConnectTheme");
  if(saved==="dark")document.body.classList.add("dark-mode");
  updateThemeIcon();
  $("#themeButton")?.addEventListener("click",()=>{
    document.body.classList.toggle("dark-mode");
    localStorage.setItem("letsConnectTheme",document.body.classList.contains("dark-mode")?"dark":"light");
    updateThemeIcon();
  });
}
function updateThemeIcon() {
  const button=$("#themeButton");if(!button)return;
  button.innerHTML=document.body.classList.contains("dark-mode")?'<i data-lucide="sun"></i>':'<i data-lucide="moon"></i>';
  refreshIcons();
}
function initializeSearch() {
  $("#globalSearch")?.addEventListener("input",event=>{
    const query=event.target.value.trim().toLowerCase();
    if(!query){renderFeed(feedPosts);return;}
    renderFeed(feedPosts.filter(p=>(p.content||"").toLowerCase().includes(query)||
      (p.profiles?.username||"").toLowerCase().includes(query)||
      (p.profiles?.full_name||"").toLowerCase().includes(query)));
  });
  $$("[data-filter]").forEach(button=>button.addEventListener("click",()=>{
    $$("[data-filter]").forEach(b=>b.classList.toggle("active",b===button));
    if(button.dataset.filter==="latest")renderFeed([...feedPosts].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)));
    else renderFeed(feedPosts);
    if(button.dataset.filter==="following")toast("Following feed requires a follows table and relationship setup.");
  }));
}
function initializeNotifications() {
  $("#notificationsButton")?.addEventListener("click",()=>{
    if(!requireLogin())return;
    toast("Notifications feature needs a notifications table to be enabled.");
  });
}
function refreshIcons(){if(window.lucide?.createIcons)window.lucide.createIcons();}

if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);
else boot();


/* Mobile drawer and bottom navigation wiring */
function initializeMobileNavigation(){
 const toggle=document.getElementById("lcMenuToggle");
 const scrim=document.getElementById("lcDrawerScrim");
 const close=()=>document.body.classList.remove("lc-drawer-open");
 toggle?.addEventListener("click",()=>document.body.classList.toggle("lc-drawer-open"));
 scrim?.addEventListener("click",close);
 document.querySelectorAll(".left-sidebar .sidebar-link").forEach(link=>link.addEventListener("click",close));
 document.getElementById("lcBottomCreate")?.addEventListener("click",openComposer);
 document.getElementById("lcBottomNotifications")?.addEventListener("click",()=>document.getElementById("notificationsButton")?.click());
 refreshIcons();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initializeMobileNavigation);
else initializeMobileNavigation();
