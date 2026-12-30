/* =========================================================
   LET'S CONNECT — REAL SUPABASE CONNECTED APP.JS
   Requires Supabase tables: profiles, posts, post_likes, post_comments, messages
   Storage bucket: post-media (public bucket for post media)
   Add the Supabase JS CDN + project credentials in index.html as described below.
   ========================================================= */

"use strict";

const SUPABASE_URL = window.LETS_CONNECT_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = window.LETS_CONNECT_SUPABASE_ANON_KEY || "";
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
  return !!window.supabase?.createClient &&
    SUPABASE_URL.startsWith("https://") &&
    !!SUPABASE_ANON_KEY &&
    !SUPABASE_URL.includes("YOUR_SUPABASE") &&
    !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");
}

async function boot() {
  initializeTheme();
  initializeSettings();
  initializeMessages();
  initializeFeatureNavigation();
  if (!supabaseReady()) {
    setFeedNotice("Connect Supabase to enable real accounts, shared posts, and uploads. Add your project URL and public anon key in app.js.");
    bindComposer();
    initializeSearch();
    return;
  }

  db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  if (typeof MSG !== "undefined") MSG.client = db;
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
    username: currentUser.user_metadata?.username || "member",
    full_name: currentUser.user_metadata?.full_name || "Member",
    avatar_url: currentUser.user_metadata?.avatar_url || null
  };
  const safeUsername = String(currentProfile.username || "member").replace(/^@/, "");
  const sideName = $(".profile-information h3");
  const sideText = $(".profile-information p");
  if (sideName) sideName.textContent = currentProfile.full_name || "Member";
  if (sideText) sideText.textContent = "@" + safeUsername;
  const settingsName = $("#lcSettingsFullName");
  const settingsUsername = $("#lcSettingsUsername");
  const settingsAvatar = $("#lcSettingsAvatar");
  if (settingsName) settingsName.textContent = currentProfile.full_name || "Member";
  if (settingsUsername) settingsUsername.textContent = "@" + safeUsername;
  const accountPaneName = $("#lcAccountPaneName"); const accountPaneUsername = $("#lcAccountPaneUsername"); const accountPaneAvatar = $("#lcAccountPaneAvatar");
  if (accountPaneName) accountPaneName.textContent = currentProfile.full_name || "Member"; if (accountPaneUsername) accountPaneUsername.textContent = "@" + safeUsername; if (accountPaneAvatar) accountPaneAvatar.innerHTML = currentProfile.avatar_url ? `<img src="${escapeHTML(currentProfile.avatar_url)}" alt="Profile avatar">` : escapeHTML(initials(currentProfile.full_name || safeUsername));
  if (settingsAvatar) settingsAvatar.innerHTML = currentProfile.avatar_url ? `<img src="${escapeHTML(currentProfile.avatar_url)}" alt="Profile avatar">` : escapeHTML(initials(currentProfile.full_name || safeUsername));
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
    const name = profile.username ? "@" + String(profile.username).replace(/^@/, "") : "@member";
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
  area.innerHTML = `${(data||[]).map(c=>`<div class="comment-item"><strong>${escapeHTML(c.profiles?.username ? "@"+String(c.profiles.username).replace(/^@/,"") : "@member")}</strong><p>${escapeHTML(c.content)}</p><small>${escapeHTML(dateLabel(c.created_at))}</small></div>`).join("")}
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
function applyThemeChoice(choice) {
  const effective = choice === "system" ? (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light") : choice;
  document.body.classList.toggle("dark-mode", effective === "dark");
  localStorage.setItem("letsConnectTheme", choice);
  updateThemeIcon();
}
function initializeTheme() {
  const saved = localStorage.getItem("letsConnectTheme") || "system";
  applyThemeChoice(saved);
  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  media?.addEventListener?.("change", () => { if (localStorage.getItem("letsConnectTheme") === "system") applyThemeChoice("system"); });
  $("#themeButton")?.addEventListener("click", () => {
    const next = document.body.classList.contains("dark-mode") ? "light" : "dark";
    applyThemeChoice(next);
    const choice = $(`[name="lcThemeChoice"][value="${next}"]`); if (choice) choice.checked = true;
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
/* SETTINGS: locally persisted preferences, language catalog and centralized controls */
const LC_LANGUAGES = `af|Afrikaans;ak|Akan;am|Amharic;ar|Arabic;as|Assamese;ay|Aymara;az|Azerbaijani;ba|Bashkir;be|Belarusian;bg|Bulgarian;bh|Bihari;bm|Bambara;bn|Bengali;bo|Tibetan;br|Breton;bs|Bosnian;ca|Catalan;ceb|Cebuano;ch|Chamorro;co|Corsican;cr|Cree;cs|Czech;cy|Welsh;da|Danish;de|German;dv|Divehi;dz|Dzongkha;ee|Ewe;el|Greek;en|English;eo|Esperanto;es|Spanish;et|Estonian;eu|Basque;fa|Persian;ff|Fulah;fi|Finnish;fj|Fijian;fo|Faroese;fr|French;fy|Western Frisian;ga|Irish;gd|Scottish Gaelic;gl|Galician;gn|Guarani;gu|Gujarati;ha|Hausa;he|Hebrew;hi|Hindi;hr|Croatian;ht|Haitian Creole;hu|Hungarian;hy|Armenian;ia|Interlingua;id|Indonesian;ie|Interlingue;ig|Igbo;ii|Sichuan Yi;is|Icelandic;it|Italian;iu|Inuktitut;ja|Japanese;jv|Javanese;ka|Georgian;kg|Kongo;ki|Kikuyu;kk|Kazakh;kl|Kalaallisut;km|Khmer;kn|Kannada;ko|Korean;kr|Kanuri;ks|Kashmiri;ku|Kurdish;kv|Komi;kw|Cornish;ky|Kyrgyz;la|Latin;lb|Luxembourgish;lg|Ganda;li|Limburgish;ln|Lingala;lo|Lao;lt|Lithuanian;lu|Luba-Katanga;lv|Latvian;mg|Malagasy;mh|Marshallese;mi|Maori;mk|Macedonian;ml|Malayalam;mn|Mongolian;mr|Marathi;ms|Malay;mt|Maltese;my|Burmese;na|Nauru;nb|Norwegian Bokmål;nd|North Ndebele;ne|Nepali;ng|Ndonga;nl|Dutch;nn|Norwegian Nynorsk;no|Norwegian;nr|South Ndebele;ny|Chichewa;oc|Occitan;oj|Ojibwe;om|Oromo;or|Odia;os|Ossetian;pa|Punjabi;pi|Pali;pl|Polish;ps|Pashto;pt|Portuguese;qu|Quechua;rm|Romansh;rn|Kirundi;ro|Romanian;ru|Russian;rw|Kinyarwanda;sa|Sanskrit;sc|Sardinian;sd|Sindhi;se|Northern Sami;sg|Sango;si|Sinhala;sk|Slovak;sl|Slovenian;sm|Samoan;sn|Shona;so|Somali;sq|Albanian;sr|Serbian;ss|Swati;st|Southern Sotho;su|Sundanese;sv|Swedish;sw|Kiswahili;ta|Tamil;te|Telugu;tg|Tajik;th|Thai;ti|Tigrinya;tk|Turkmen;tl|Tagalog;tn|Tswana;to|Tongan;tr|Turkish;ts|Tsonga;tt|Tatar;tw|Twi;ty|Tahitian;ug|Uyghur;uk|Ukrainian;ur|Urdu;uz|Uzbek;ve|Venda;vi|Vietnamese;vo|Volapük;wa|Walloon;wo|Wolof;xh|Xhosa;yi|Yiddish;yo|Yoruba;za|Zhuang;zh|Chinese;zu|Zulu;gsw|Swiss German;ckb|Central Kurdish;fil|Filipino;haw|Hawaiian;hmn|Hmong;kok|Konkani;mai|Maithili;min|Minangkabau;nan|Min Nan Chinese;pap|Papiamento;scn|Sicilian;szl|Silesian;vai|Vai;zgh|Standard Moroccan Tamazight;rom|Romani;bal|Balochi;bug|Buginese;cha|Chavacano;din|Dinka;doi|Dogri;grc|Ancient Greek;ilo|Ilocano;kha|Khasi;lad|Ladino;mad|Madurese;mni|Meitei;nap|Neapolitan;new|Newari;ota|Ottoman Turkish;raj|Rajasthani;sah|Sakha;tem|Temne;war|Waray;ady|Adyghe;alt|Southern Altai;arc|Aramaic;av|Avar;bo|Tibetan;cu|Church Slavic;cv|Chuvash;lez|Lezghian;os|Ossetian;tyv|Tuvan;ab|Abkhaz;ace|Acehnese;ach|Acholi;ada|Adangme;ady|Adyghe;agq|Aghem;an|Aragonese;ang|Old English;arn|Mapuche;arw|Arawak;ast|Asturian;awa|Awadhi;ban|Balinese;bik|Bikol;bin|Bini;bla|Siksika;bra|Braj;chr|Cherokee;dyo|Jola-Fonyi;fat|Fanti;fil|Filipino;gaa|Ga;gag|Gagauz;gor|Gorontalo;hsb|Upper Sorbian;hup|Hupa;ik|Inupiaq;ilo|Iloko;kaa|Kara-Kalpak;kab|Kabyle;krc|Karachay-Balkar;kum|Kumyk;mdf|Moksha;men|Mende;mwl|Mirandese;nah|Nahuatl;nds|Low German;niu|Niuean;non|Old Norse;pag|Pangasinan;pon|Pohnpeian;srn|Sranan Tongo;tet|Tetum;udm|Udmurt;wal|Wolaytta;wo|Wolof;zun|Zuni`.split(";").map(item=>{const [code,name]=item.split("|");return {code,name};}).filter((item,index,array)=>array.findIndex(x=>x.code===item.code)===index);
function settingsStorageKey(){return currentUser?`lcPrefs:${currentUser.id}`:"lcPrefs:guest";}
function getSettings(){try{return JSON.parse(localStorage.getItem(settingsStorageKey())||"{}");}catch{return {};}}
function saveSettings(prefs){try{localStorage.setItem(settingsStorageKey(),JSON.stringify({...getSettings(),...prefs}));const status=$("#lcSettingsSaved");if(status)status.textContent="Saved on this device";}catch{toast("Could not save this preference on the device.");}}
function populateLanguages(){const select=$("#lcLanguageSelect"),search=$("#lcLanguageSearch");if(!select)return;const render=filter=>{const saved=getSettings().language||"en";const term=(filter||"").toLowerCase();const options=LC_LANGUAGES.filter(l=>(l.name+" "+l.code).toLowerCase().includes(term));select.innerHTML=options.map(l=>`<option value="${escapeHTML(l.code)}">${escapeHTML(l.name)} (${escapeHTML(l.code)})</option>`).join("");if(options.some(l=>l.code===saved))select.value=saved;};render("");if(search&&!search.dataset.languageBound){search.dataset.languageBound="true";search.addEventListener("input",()=>render(search.value));}if(!select.dataset.languageBound){select.dataset.languageBound="true";select.addEventListener("change",()=>{saveSettings({language:select.value});toast(`Language preference saved: ${select.selectedOptions[0]?.textContent||select.value}. Translations are applied as they become available.`);});}}
function activateSettingsTab(tab){$$('[data-settings-tab]').forEach(b=>b.classList.toggle("active",b.dataset.settingsTab===tab));$$('[data-settings-pane]').forEach(p=>p.classList.toggle("active",p.dataset.settingsPane===tab));refreshIcons();}
function addSettingsSection(tab,label,icon,heading,description,body){const nav=$(".lc-settings-nav"),content=$(".lc-settings-content");if(!nav||!content||$(`[data-settings-tab="${tab}"]`))return;const button=document.createElement("button");button.type="button";button.dataset.settingsTab=tab;button.innerHTML=`<i data-lucide="${icon}"></i><span>${escapeHTML(label)}</span>`;nav.appendChild(button);const pane=document.createElement("section");pane.className="lc-settings-pane";pane.dataset.settingsPane=tab;pane.innerHTML=`<h3>${escapeHTML(heading)}</h3><p class="lc-settings-description">${escapeHTML(description)}</p>${body}`;content.appendChild(pane);}
function initializeSettings(){
 const modal=$("#settingsModal");if(!modal)return;
 document.querySelectorAll("[data-open-settings]").forEach(el=>el.addEventListener("click",e=>{e.preventDefault();modal.classList.add("show");modal.setAttribute("aria-hidden","false");document.body.classList.add("settings-open");const prefs=getSettings();const theme=localStorage.getItem("letsConnectTheme")||"system";const radio=$(`[name="lcThemeChoice"][value="${theme}"]`);if(radio)radio.checked=true;["lcNotifyActivity","lcNotifyMessages","lcNotifyFriends","lcDiscoverable"].forEach(id=>{const el=$("#"+id);if(el&&prefs[id]!==undefined)el.checked=!!prefs[id];});populateLanguages();refreshIcons();}));
 document.querySelectorAll("[data-close-settings]").forEach(el=>el.addEventListener("click",()=>{modal.classList.remove("show");modal.setAttribute("aria-hidden","true");document.body.classList.remove("settings-open");}));
 modal.addEventListener("click",e=>{const button=e.target.closest("[data-settings-tab]");if(button)activateSettingsTab(button.dataset.settingsTab);});
 $$('[name="lcThemeChoice"]').forEach(r=>r.addEventListener("change",()=>applyThemeChoice(r.value)));
 ["lcNotifyActivity","lcNotifyMessages","lcNotifyFriends","lcDiscoverable"].forEach(id=>$("#"+id)?.addEventListener("change",e=>saveSettings({[id]:e.target.checked})));
 addSettingsSection("account","Account & username","user-round","Account and username","Your public identity is your username. Your email is kept private for sign-in and account recovery.",`<div class="lc-settings-account-card"><div class="lc-settings-account-avatar" id="lcAccountPaneAvatar">LC</div><div><strong id="lcAccountPaneName">Member</strong><span id="lcAccountPaneUsername">@member</span><small>Email address is private and not shown publicly.</small></div></div><div class="lc-settings-notice"><i data-lucide="shield-check"></i><span>Never show account email in profile pages, search results, posts, comments, or chat participant labels.</span></div>`);
 addSettingsSection("messages","Messages","message-circle","Messages preferences","Manage your messaging experience.",`<label class="lc-settings-toggle-row"><span><strong>Direct messages</strong><small>Private one-to-one conversations</small></span><input type="checkbox" data-pref="directMessages" checked></label><label class="lc-settings-toggle-row"><span><strong>Message requests</strong><small>Keep messages from people you don't follow in requests</small></span><input type="checkbox" data-pref="messageRequests" checked></label><label class="lc-settings-toggle-row"><span><strong>Group chats</strong><small>Multi-member conversations</small></span><input type="checkbox" data-pref="groupChats" checked></label><p class="lc-settings-footnote">Voice/video calling, message requests and group chats require their respective Supabase tables and realtime policies to be enabled.</p>`);
 addSettingsSection("stories","Stories","clock","Stories preferences","Temporary posts that expire after 24 hours.",`<label class="lc-settings-toggle-row"><span><strong>Enable Stories</strong><small>Create and view 24-hour stories</small></span><input type="checkbox" data-pref="storiesEnabled" checked></label><label class="lc-settings-field">Default audience</label><select class="lc-settings-select" data-pref="storyAudience"><option>Friends</option><option>Everyone</option><option>Custom</option></select><p class="lc-settings-footnote">Stories become fully active when the stories table and media storage policies are installed.</p>`);
 addSettingsSection("moments","Moments","play-circle","Moments preferences","Short-form videos, distinct from regular feed posts.",`<label class="lc-settings-toggle-row"><span><strong>Enable Moments</strong><small>Short-video discovery and sharing</small></span><input type="checkbox" data-pref="momentsEnabled" checked></label><label class="lc-settings-field">Maximum video length</label><select class="lc-settings-select" data-pref="momentsDuration"><option>30 seconds</option><option selected>90 seconds</option><option>3 minutes</option></select><label class="lc-settings-toggle-row"><span><strong>Allow downloads</strong><small>Let viewers save your Moments</small></span><input type="checkbox" data-pref="momentsDownloads"></label><p class="lc-settings-footnote">Moments need a dedicated Supabase table and video storage rules to publish and discover clips.</p>`);
 addSettingsSection("posts","Posts","file-text","Posts preferences","Control regular text, photo and video posts.",`<label class="lc-settings-field">Default audience</label><select class="lc-settings-select" data-pref="postAudience"><option>Public</option><option>Friends</option><option>Only me</option></select><label class="lc-settings-toggle-row"><span><strong>Allow comments</strong><small>Members can comment on your posts</small></span><input type="checkbox" data-pref="postComments" checked></label>`);
 addSettingsSection("live","Live","radio","Live preferences","Livestreaming controls and privacy.",`<label class="lc-settings-toggle-row"><span><strong>Allow Live notifications</strong><small>Notify followers when you go live</small></span><input type="checkbox" data-pref="liveNotifications" checked></label><label class="lc-settings-field">Default Live audience</label><select class="lc-settings-select" data-pref="liveAudience"><option>Friends</option><option>Everyone</option><option>Custom</option></select><p class="lc-settings-footnote">Live video needs a streaming provider or WebRTC signaling service and server-side access rules.</p>`);
 addSettingsSection("groups","Groups","users-round","Groups preferences","Community controls for group memberships and conversations.",`<label class="lc-settings-toggle-row"><span><strong>Group invitations</strong><small>Allow members to invite you to groups</small></span><input type="checkbox" data-pref="groupInvites" checked></label><label class="lc-settings-toggle-row"><span><strong>Group message notifications</strong><small>Notify me about group chat activity</small></span><input type="checkbox" data-pref="groupNotifications" checked></label><p class="lc-settings-footnote">Groups require group, group-membership and group-message tables with member-based RLS policies.</p>`);
 modal.querySelectorAll("[data-pref]").forEach(el=>{const p=getSettings();if(p[el.dataset.pref]!==undefined){if(el.type==="checkbox")el.checked=!!p[el.dataset.pref];else el.value=p[el.dataset.pref];}el.addEventListener("change",()=>saveSettings({[el.dataset.pref]:el.type==="checkbox"?el.checked:el.value}));});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&modal.classList.contains("show")){modal.classList.remove("show");modal.setAttribute("aria-hidden","true");document.body.classList.remove("settings-open");}});
}
function initializeFeatureNavigation(){document.querySelectorAll("[data-feature-nav]").forEach(link=>link.addEventListener("click",e=>{e.preventDefault();const feature=link.dataset.featureNav;const descriptions={Stories:"Stories are temporary posts designed to disappear after 24 hours.",Moments:"Moments is the short-video feature for vertical clips and video discovery.",Posts:"Posts are regular text, image and video updates in the home feed.",Live:"Live is for livestream broadcasts. Streaming setup is required before broadcasting.",Groups:"Groups are community spaces. Group tables and membership controls are needed to activate them."};toast(`${feature}: ${descriptions[feature]||"Feature"}`);}));}

function refreshIcons(){if(window.lucide?.createIcons)window.lucide.createIcons();}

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


/* ===== SUPABASE REAL-TIME PRIVATE MESSAGES ===== */
const MSG = { client:null, user:null, peer:null, peerName:"Member", channel:null, profileTable:"profiles", table:"messages" };
const msgEl = s => document.querySelector(s);
const msgInitials = n => String(n||"Member").trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()||"").join("")||"LC";
const msgTime = v => v ? new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit"}).format(new Date(v)) : "";
function msgNotice(t,err=false){const e=msgEl("#messagesNotice");if(!e)return;e.textContent=t;e.classList.toggle("error",err);e.classList.add("show");clearTimeout(e.timer);e.timer=setTimeout(()=>e.classList.remove("show"),3500);}
function initializeMessages(){
 document.querySelectorAll("[data-open-messages]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();openMessages();}));
 document.querySelectorAll("[data-close-messages]").forEach(a=>a.addEventListener("click",closeMessages));
 msgEl("#newMessageButton")?.addEventListener("click",showPeopleSearch);
 msgEl("#startConversationButton")?.addEventListener("click",showPeopleSearch);
 msgEl("#messagesSearch")?.addEventListener("input",e=>searchPeople(e.target.value.trim()));
 msgEl("#messageSendForm")?.addEventListener("submit",sendMessage);
 msgEl("#messageInput")?.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();msgEl("#messageSendForm").requestSubmit();}});
 msgEl("#messageInput")?.addEventListener("input",e=>{e.target.style.height="auto";e.target.style.height=Math.min(e.target.scrollHeight,120)+"px";});
 document.querySelectorAll("[data-message-filter]").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll("[data-message-filter]").forEach(b=>b.classList.toggle("active",b===btn));const mode=btn.dataset.messageFilter;if(mode==="all")renderConversations();else if(mode==="unread"){const unread=(MSG.conversations||[]).filter(c=>c.unread>0);renderConversationSubset(unread);}else{msgEl("#messagesInboxList").innerHTML=`<div class="messages-state">${mode==="groups"?"Group chats require the group conversations schema to be enabled.":"Message requests require request approval policies and a message-requests table."}</div>`;}}));
 msgEl("#voiceCallButton")?.addEventListener("click",()=>msgNotice("Voice calling needs a WebRTC/voice service integration."));
 msgEl("#videoCallButton")?.addEventListener("click",()=>msgNotice("Video calling needs a WebRTC/voice service integration."));
 msgEl("#sharedMediaButton")?.addEventListener("click",()=>msgNotice("Shared media gallery will be available after media messages are added."));
 document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMessages();});
 const url=window.LETS_CONNECT_SUPABASE_URL,key=window.LETS_CONNECT_SUPABASE_ANON_KEY;
 if(db) MSG.client=db; else if(window.supabase&&url&&key&&!url.includes("YOUR_SUPABASE")&&!key.includes("YOUR_SUPABASE")) MSG.client=window.supabase.createClient(url,key);
}
async function openMessages(){
 const modal=msgEl("#messagesModal");modal?.classList.add("show");modal?.setAttribute("aria-hidden","false");document.body.classList.add("messages-open");refreshIcons();
 if(!MSG.client){msgStatus("Set your Supabase project URL and anon key in index.html.");return;}
 try{const {data,error}=await MSG.client.auth.getUser();if(error)throw error;if(!data.user){msgStatus("Please log in to use private messages.");msgNotice("Sign in first.",true);return;}MSG.user=data.user;await loadConversations();subscribeMessages();}
 catch(e){console.error(e);msgStatus(e.message||"Unable to connect to messages.");}
}
function closeMessages(){const m=msgEl("#messagesModal");m?.classList.remove("show","chat-selected");m?.setAttribute("aria-hidden","true");document.body.classList.remove("messages-open");}
function msgStatus(t){const l=msgEl("#messagesInboxList");if(l)l.innerHTML=`<div class="messages-state">${escapeHTML(t)}</div>`;const e=msgEl("#messagesChatEmpty");if(e){e.hidden=false;e.querySelector("h3").textContent="Messages not ready";e.querySelector("p").textContent=t;}if(msgEl("#messagesChatActive"))msgEl("#messagesChatActive").hidden=true;}
async function loadConversations(){
 const u=MSG.user;if(!u)return;
 const {data,error}=await MSG.client.from(MSG.table).select("id,sender_id,recipient_id,body,created_at,read_at").or(`sender_id.eq.${u.id},recipient_id.eq.${u.id}`).order("created_at",{ascending:false}).limit(500);
 if(error){console.error(error);msgStatus("Could not load messages. Verify the messages table and RLS.");return;}
 const map=new Map();(data||[]).forEach(r=>{const peer=r.sender_id===u.id?r.recipient_id:r.sender_id;if(!map.has(peer))map.set(peer,{peer,latest:r,unread:0,name:"Member"});if(r.recipient_id===u.id&&r.sender_id!==u.id&&!r.read_at)map.get(peer).unread++;});
 MSG.conversations=Array.from(map.values());
 const ids=MSG.conversations.map(x=>x.peer);
 if(ids.length){const p=await MSG.client.from(MSG.profileTable).select("id,username,full_name,avatar_url").in("id",ids);if(!p.error){const byId=new Map((p.data||[]).map(x=>[x.id,x]));MSG.conversations.forEach(c=>{const x=byId.get(c.peer);if(x){c.name=x.full_name||x.username||"Member";c.avatar=x.avatar_url||"";}});}else console.warn("Profiles lookup failed; set MSG.profileTable/fields to your schema.",p.error.message);}
 renderConversations();
}
function renderConversationSubset(items){const list=msgEl("#messagesInboxList");if(!list)return;if(!items.length){list.innerHTML='<div class="messages-state">No unread conversations.</div>';return;}const original=MSG.conversations;MSG.conversations=items;renderConversations();MSG.conversations=original;}
function renderConversations(){
 const list=msgEl("#messagesInboxList");if(!list)return;
 if(!MSG.conversations?.length){list.innerHTML='<div class="messages-state">No conversations yet. Select New message to find people.</div>';return;}
 list.innerHTML=MSG.conversations.map(c=>{const r=c.latest,preview=(r.sender_id===MSG.user.id?"You: ":"")+r.body,avatar=c.avatar?`<img src="${escapeHTML(c.avatar)}" alt="">`:`<span>${escapeHTML(msgInitials(c.name))}</span>`;
 return `<button type="button" class="messages-conversation ${MSG.peer===c.peer?"active":""}" data-peer="${escapeHTML(c.peer)}"><div class="messages-list-avatar">${avatar}</div><div class="messages-conversation-info"><div class="messages-conversation-title"><strong>${escapeHTML(c.name)}</strong><time>${escapeHTML(msgTime(r.created_at))}</time></div><p>${escapeHTML(preview||"Message")}</p></div>${c.unread?`<span class="messages-unread">${c.unread}</span>`:""}</button>`;}).join("");
 list.querySelectorAll("[data-peer]").forEach(b=>b.addEventListener("click",()=>{const c=MSG.conversations.find(x=>x.peer===b.dataset.peer);openThread(b.dataset.peer,c?.name||"Member",c?.avatar||"");}));
}
async function openThread(peer,name,avatarUrl=""){
 MSG.peer=peer;MSG.peerName=name;msgEl(".messages-window")?.classList.add("chat-selected");
 msgEl("#messagesChatEmpty").hidden=true;msgEl("#messagesChatActive").hidden=false;
 msgEl("#activeChatName").textContent=name;msgEl("#activeChatStatus").textContent="LET'S CONNECT member";
 msgEl("#activeChatAvatar").innerHTML=avatarUrl?`<img src="${escapeHTML(avatarUrl)}" alt="">`:escapeHTML(msgInitials(name));
 renderConversations();await loadThread();
}
async function loadThread(){
 const u=MSG.user,peer=MSG.peer,thread=msgEl("#messagesThread");if(!u||!peer||!thread)return;
 const {data,error}=await MSG.client.from(MSG.table).select("id,sender_id,recipient_id,body,created_at,read_at").or(`and(sender_id.eq.${u.id},recipient_id.eq.${peer}),and(sender_id.eq.${peer},recipient_id.eq.${u.id})`).order("created_at",{ascending:true}).limit(500);
 if(error){console.error(error);thread.innerHTML='<div class="messages-state">Could not load this chat.</div>';return;}
 thread.innerHTML=(data||[]).map(r=>`<article class="message-bubble ${r.sender_id===u.id?"mine":"theirs"}"><p>${escapeHTML(r.body).replace(/\n/g,"<br>")}</p><time>${escapeHTML(msgTime(r.created_at))}</time></article>`).join("")||'<div class="messages-thread-empty">Say hello and start the conversation.</div>';
 thread.scrollTop=thread.scrollHeight;
 const unread=(data||[]).filter(r=>r.recipient_id===u.id&&r.sender_id===peer&&!r.read_at).map(r=>r.id);
 if(unread.length)await MSG.client.from(MSG.table).update({read_at:new Date().toISOString()}).in("id",unread);
 await loadConversations();
}
async function sendMessage(e){
 e.preventDefault();const input=msgEl("#messageInput"),body=input.value.trim();if(!body||!MSG.user||!MSG.peer)return;
 const btn=msgEl("#sendMessageButton");btn.disabled=true;
 const {error}=await MSG.client.from(MSG.table).insert({sender_id:MSG.user.id,recipient_id:MSG.peer,body});
 btn.disabled=false;if(error){console.error(error);msgNotice(error.message||"Message failed to send.",true);return;}
 input.value="";input.style.height="auto";await loadThread();
}
function subscribeMessages(){
 if(MSG.channel)MSG.client.removeChannel(MSG.channel);
 MSG.channel=MSG.client.channel("lc-msg-"+MSG.user.id).on("postgres_changes",{event:"*",schema:"public",table:MSG.table},p=>{const r=p.new||p.old;if(r&&(r.sender_id===MSG.user.id||r.recipient_id===MSG.user.id)){loadConversations();if(MSG.peer&&(r.sender_id===MSG.peer||r.recipient_id===MSG.peer))loadThread();}}).subscribe();
}
function showPeopleSearch(){msgEl(".messages-window")?.classList.remove("chat-selected");const s=msgEl("#messagesSearch");s.value="";s.placeholder="Search people by username...";s.focus();msgEl("#messagesInboxList").innerHTML='<div class="messages-state">Type a name or username to find people.</div>';}
async function searchPeople(q){
 const list=msgEl("#messagesInboxList");if(!q){renderConversations();return;}if(!MSG.user||!MSG.client){list.innerHTML='<div class="messages-state">Sign in and connect Supabase to search.</div>';return;}
 const term=q.replace(/[,%()]/g,"");const {data,error}=await MSG.client.from(MSG.profileTable).select("id,username,full_name,avatar_url").or(`username.ilike.%${term}%,full_name.ilike.%${term}%`).neq("id",MSG.user.id).limit(25);
 if(error){console.error(error);list.innerHTML='<div class="messages-state">People search requires profiles fields id, username, full_name, avatar_url.</div>';return;}
 if(!data?.length){list.innerHTML='<div class="messages-state">No people found.</div>';return;}
 list.innerHTML=data.map(p=>{const name=p.full_name||p.username||"Member",av=p.avatar_url?`<img src="${escapeHTML(p.avatar_url)}" alt="">`:`<span>${escapeHTML(msgInitials(name))}</span>`;return `<button type="button" class="messages-conversation" data-new-peer="${escapeHTML(p.id)}"><div class="messages-list-avatar">${av}</div><div class="messages-conversation-info"><div class="messages-conversation-title"><strong>${escapeHTML(name)}</strong></div><p>${escapeHTML(p.username?"@"+p.username:"Start a conversation")}</p></div><span class="messages-start-icon"><i data-lucide="message-circle"></i></span></button>`;}).join("");
 refreshIcons();list.querySelectorAll("[data-new-peer]").forEach(b=>b.addEventListener("click",()=>{const p=data.find(x=>x.id===b.dataset.newPeer);openThread(p.id,p.full_name||p.username||"Member",p.avatar_url||"");}));
}




if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
