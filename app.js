
/* =====================================================
   LET'S CONNECT
   Main JavaScript Application
   Frontend interaction version
   ===================================================== */

"use strict";


/* =====================================================
   1. APPLICATION SETTINGS
   ===================================================== */

const APP = {
    name: "LET'S CONNECT",
    storageKey: "letsConnectDemoPosts",
    themeKey: "letsConnectTheme"
};


/* =====================================================
   2. HELPER FUNCTIONS
   ===================================================== */

function selectElement(selector) {
    return document.querySelector(selector);
}

function selectAll(selector) {
    return document.querySelectorAll(selector);
}

function refreshIcons() {
    if (window.lucide) {
        lucide.createIcons();
    }
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

function formatDate(date) {
    return new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
    }).format(date);
}


/* =====================================================
   3. DARK MODE AND LIGHT MODE
   ===================================================== */

function initializeTheme() {
    const themeButton = selectElement("#themeButton");

    const savedTheme = localStorage.getItem(APP.themeKey);

    if (savedTheme === "dark") {
        document.body.classList.add("dark-mode");
    }

    updateThemeIcon();

    if (themeButton) {
        themeButton.addEventListener("click", toggleTheme);
    }
}

function toggleTheme() {
    document.body.classList.toggle("dark-mode");

    const darkMode = document.body.classList.contains("dark-mode");

    localStorage.setItem(
        APP.themeKey,
        darkMode ? "dark" : "light"
    );

    updateThemeIcon();
}

function updateThemeIcon() {
    const themeButton = selectElement("#themeButton");

    if (!themeButton) return;

    const darkMode = document.body.classList.contains("dark-mode");

    themeButton.innerHTML = darkMode
        ? '<i data-lucide="sun"></i>'
        : '<i data-lucide="moon"></i>';

    refreshIcons();
}


/* =====================================================
   4. POST STORAGE
   Demo posts are stored in this browser only.
   ===================================================== */

function getStoredPosts() {
    try {
        return JSON.parse(
            localStorage.getItem(APP.storageKey) || "[]"
        );
    } catch (error) {
        console.error("Could not load demo posts:", error);
        return [];
    }
}

function saveStoredPost(post) {
    try {
        const posts = getStoredPosts();

        posts.unshift(post);

        localStorage.setItem(
            APP.storageKey,
            JSON.stringify(posts.slice(0, 50))
        );

        return true;

    } catch (error) {
        console.error("Could not save demo post:", error);
        return false;
    }
}


/* =====================================================
   5. POST COMPOSER MODAL
   ===================================================== */

let selectedMedia = null;
let selectedMediaType = null;

function createPostModal() {

    if (selectElement("#postModal")) return;

    const modal = document.createElement("div");

    modal.id = "postModal";
    modal.className = "post-modal";

    modal.innerHTML = `
        <div class="post-modal-overlay"></div>

        <div class="post-modal-content">

            <div class="post-modal-header">
                <h2>Create post</h2>

                <button
                    type="button"
                    class="modal-close"
                    id="closePostModal"
                    aria-label="Close">
                    <i data-lucide="x"></i>
                </button>
            </div>

            <div class="post-modal-user">
                <div class="profile-avatar">
                    <i data-lucide="user-round"></i>
                </div>

                <div>
                    <strong>Your profile</strong>
                    <p>Share something with your network.</p>
                </div>
            </div>

            <textarea
                id="postText"
                placeholder="What's happening? Share something..."
                maxlength="5000">
            </textarea>

            <div id="mediaPreview" class="media-preview"></div>

            <div class="post-privacy-control">

                <label for="postPrivacy">
                    <i data-lucide="eye"></i>
                    Who can view this post?
                </label>

                <select id="postPrivacy">
                    <option value="public">Public</option>
                    <option value="followers">Followers Only</option>
                </select>

            </div>

            <div class="post-modal-tools">

                <span>Add to your post</span>

                <div class="post-tool-buttons">

                    <button type="button" id="modalPhotoButton">
                        <i data-lucide="image"></i>
                        Photo
                    </button>

                    <button type="button" id="modalVideoButton">
                        <i data-lucide="video"></i>
                        Video
                    </button>

                </div>

            </div>

            <button
                type="button"
                id="publishPostButton"
                class="publish-post-button">

                Publish post

            </button>

            <p id="postError" class="post-error"></p>

        </div>
    `;

    document.body.appendChild(modal);

    refreshIcons();

    selectElement("#closePostModal")
        .addEventListener("click", closePostModal);

    selectElement(".post-modal-overlay")
        .addEventListener("click", closePostModal);

    selectElement("#publishPostButton")
        .addEventListener("click", publishPost);

    selectElement("#modalPhotoButton")
        .addEventListener("click", () => chooseMedia("image"));

    selectElement("#modalVideoButton")
        .addEventListener("click", () => chooseMedia("video"));
}


function openPostModal() {

    createPostModal();

    const modal = selectElement("#postModal");

    modal.classList.add("show");

    document.body.style.overflow = "hidden";

    selectedMedia = null;
    selectedMediaType = null;

    selectElement("#postText").value = "";
    selectElement("#mediaPreview").innerHTML = "";
    selectElement("#postError").textContent = "";

    selectElement("#postPrivacy").value = "public";

    selectElement("#postText").focus();
}


function closePostModal() {

    const modal = selectElement("#postModal");

    if (!modal) return;

    modal.classList.remove("show");

    document.body.style.overflow = "";

    if (selectedMedia && selectedMedia.previewURL) {
        URL.revokeObjectURL(selectedMedia.previewURL);
    }

    selectedMedia = null;
    selectedMediaType = null;
}


/* =====================================================
   6. OPEN POST COMPOSER
   ===================================================== */

function initializePostComposer() {

    const composer = selectElement("#openPostComposer");

    if (composer) {
        composer.addEventListener("click", openPostModal);
    }

    const photoButton = selectElement("#addPhotoButton");

    if (photoButton) {
        photoButton.addEventListener("click", () => {
            openPostModal();
            chooseMedia("image");
        });
    }

    const videoButton = selectElement("#addVideoButton");

    if (videoButton) {
        videoButton.addEventListener("click", () => {
            openPostModal();
            chooseMedia("video");
        });
    }

    const feelingButton = selectElement("#addFeelingButton");

    if (feelingButton) {
        feelingButton.addEventListener("click", () => {
            openPostModal();

            const textarea = selectElement("#postText");

            textarea.value = "I'm feeling 😊 ";
            textarea.focus();
        });
    }

}


/* =====================================================
   7. PHOTO AND VIDEO UPLOAD
   ===================================================== */

function chooseMedia(type) {

    const input = document.createElement("input");

    input.type = "file";

    input.accept = type === "image"
        ? "image/*"
        : "video/*";

    input.addEventListener("change", event => {

        const file = event.target.files[0];

        if (!file) return;

        const error = selectElement("#postError");

        if (type === "image" && !file.type.startsWith("image/")) {
            error.textContent = "Please select an image.";
            return;
        }

        if (type === "video" && !file.type.startsWith("video/")) {
            error.textContent = "Please select a video.";
            return;
        }

        const maxSize = 100 * 1024 * 1024;

        if (file.size > maxSize) {
            error.textContent = "Maximum demo upload size is 100 MB.";
            return;
        }

        if (selectedMedia && selectedMedia.previewURL) {
            URL.revokeObjectURL(selectedMedia.previewURL);
        }

        selectedMedia = {
            file: file,
            previewURL: URL.createObjectURL(file)
        };

        selectedMediaType = type;

        displayMediaPreview();

        error.textContent = "";

    });

    input.click();
}


function displayMediaPreview() {

    const preview = selectElement("#mediaPreview");

    if (!preview || !selectedMedia) return;

    const removeButton = `
        <button type="button" id="removeMediaButton">
            <i data-lucide="x"></i>
            Remove media
        </button>
    `;

    if (selectedMediaType === "image") {

        preview.innerHTML = `
            <img
                src="${selectedMedia.previewURL}"
                alt="Selected image preview">

            ${removeButton}
        `;

    } else {

        preview.innerHTML = `
            <video
                src="${selectedMedia.previewURL}"
                controls>
            </video>

            ${removeButton}
        `;

    }

    selectElement("#removeMediaButton")
        .addEventListener("click", removeSelectedMedia);

    refreshIcons();
}


function removeSelectedMedia() {

    if (selectedMedia && selectedMedia.previewURL) {
        URL.revokeObjectURL(selectedMedia.previewURL);
    }

    selectedMedia = null;
    selectedMediaType = null;

    selectElement("#mediaPreview").innerHTML = "";
}


/* =====================================================
   8. PUBLISH POST
   ===================================================== */

function publishPost() {

    const text = selectElement("#postText").value.trim();

    const privacy = selectElement("#postPrivacy").value;

    const error = selectElement("#postError");

    if (!text && !selectedMedia) {
        error.textContent = "Write something or add a photo/video.";
        return;
    }

    const post = {
        id: Date.now().toString(),
        author: "Your profile",
        username: "@yourusername",
        text: text,
        privacy: privacy,
        mediaType: selectedMediaType,
        createdAt: new Date().toISOString(),
        likes: 0,
        comments: 0
    };

    /*
       Demo limitation:
       Media previews use temporary browser URLs.
       Real uploads will use Supabase Storage.
    */

    const mediaURL = selectedMedia
        ? selectedMedia.previewURL
        : null;

    post.mediaURL = mediaURL;

    saveStoredPost({
        ...post,
        mediaURL: null,
        mediaType: null
    });

    addPostToFeed(post);

    if (selectedMedia) {
        selectedMedia = null;
        selectedMediaType = null;
    }

    closePostModal();

    showToast("Your demo post has been published.");

}


/* =====================================================
   9. DISPLAY POSTS
   ===================================================== */

function createPostElement(post) {

    const article = document.createElement("article");

    article.className = "post-card";

    article.dataset.privacy = post.privacy;

    article.dataset.text = post.text.toLowerCase();

    const privacyIcon = post.privacy === "public"
        ? "globe"
        : "users-round";

    const privacyLabel = post.privacy === "public"
        ? "Public"
        : "Followers Only";

    let mediaHTML = "";

    if (post.mediaURL && post.mediaType === "image") {

        mediaHTML = `
            <img
                class="post-media"
                src="${post.mediaURL}"
                alt="Post image">
        `;

    } else if (post.mediaURL && post.mediaType === "video") {

        mediaHTML = `
            <video class="post-media" controls>
                <source src="${post.mediaURL}">
            </video>
        `;

    }

    article.innerHTML = `

        <div class="post-header">

            <div class="post-avatar">
                <i data-lucide="user-round"></i>
            </div>

            <div class="post-user-information">

                <h3>${escapeHTML(post.author)}</h3>

                <p>
                    ${escapeHTML(post.username)}
                    ·
                    ${escapeHTML(formatDate(new Date(post.createdAt)))}
                    ·
                    <span class="post-privacy">
                        <i data-lucide="${privacyIcon}"></i>
                        ${privacyLabel}
                    </span>
                </p>

            </div>

            <button class="post-menu" aria-label="Post options">
                <i data-lucide="more-horizontal"></i>
            </button>

        </div>

        ${post.text ? `
            <div class="post-content">
                ${escapeHTML(post.text).replace(/\n/g, "<br>")}
            </div>
        ` : ""}

        ${mediaHTML}

        <div class="post-statistics">

            <span class="post-like-count">
                ${post.likes || 0} likes
            </span>

            <span class="post-comment-count">
                ${post.comments || 0} comments
            </span>

        </div>

        <div class="post-actions">

            <button class="like-button">
                <i data-lucide="heart"></i>
                <span>Like</span>
            </button>

            <button class="comment-button">
                <i data-lucide="message-circle"></i>
                <span>Comment</span>
            </button>

            <button class="share-button">
                <i data-lucide="share-2"></i>
                <span>Share</span>
            </button>

        </div>

    `;

    initializePostActions(article);

    return article;
}


function addPostToFeed(post) {

    const feed = selectElement("#postsFeed");

    if (!feed) return;

    const emptyFeed = feed.querySelector(".empty-feed");

    if (emptyFeed) {
        emptyFeed.remove();
    }

    const postElement = createPostElement(post);

    feed.prepend(postElement);

    refreshIcons();

}


/* =====================================================
   10. LOAD SAVED DEMO POSTS
   ===================================================== */

function loadSavedPosts() {

    const feed = selectElement("#postsFeed");

    if (!feed) return;

    const posts = getStoredPosts();

    posts.forEach(post => {

        const postElement = createPostElement(post);

        feed.appendChild(postElement);

    });

    refreshIcons();

}


/* =====================================================
   11. LIKE, COMMENT AND SHARE
   ===================================================== */

function initializePostActions(postElement) {

    const likeButton = postElement.querySelector(".like-button");

    const commentButton = postElement.querySelector(".comment-button");

    const shareButton = postElement.querySelector(".share-button");


    // LIKE BUTTON

    likeButton.addEventListener("click", () => {

        const alreadyLiked = likeButton.classList.toggle("liked");

        const countElement = postElement.querySelector(".post-like-count");

        let count = parseInt(
            countElement.textContent,
            10
        ) || 0;

        count = alreadyLiked
            ? count + 1
            : Math.max(0, count - 1);

        countElement.textContent = count + " likes";

        likeButton.querySelector("span").textContent =
            alreadyLiked ? "Liked" : "Like";

    });


    // COMMENT BUTTON

    commentButton.addEventListener("click", () => {

        const comment = prompt("Write your comment:");

        if (!comment || !comment.trim()) return;

        const countElement = postElement.querySelector(
            ".post-comment-count"
        );

        let count = parseInt(countElement.textContent, 10) || 0;

        count++;

        countElement.textContent = count + " comments";

        showToast("Demo comment added.");

    });


    // SHARE BUTTON

    shareButton.addEventListener("click", async () => {

        const text = "Check out this post on LET'S CONNECT!";

        try {

            if (navigator.share) {

                await navigator.share({
                    title: APP.name,
                    text: text,
                    url: window.location.href
                });

            } else if (navigator.clipboard) {

                await navigator.clipboard.writeText(
                    window.location.href
                );

                showToast("Page link copied.");

            } else {

                showToast("Sharing is unavailable in this browser.");

            }

        } catch (error) {

            if (error.name !== "AbortError") {
                showToast("Unable to share right now.");
            }

        }

    });

}


/* =====================================================
   12. FEED FILTERS
   ===================================================== */

function initializeFeedFilters() {

    const filters = selectAll(".filter-button");

    filters.forEach(button => {

        button.addEventListener("click", () => {

            filters.forEach(filter => {
                filter.classList.remove("active");
            });

            button.classList.add("active");

            const selectedFilter = button.dataset.filter;

            const feed = selectElement("#postsFeed");

            if (!feed) return;

            const posts = Array.from(
                feed.querySelectorAll(".post-card")
            );

            if (selectedFilter === "latest") {

                posts.reverse().forEach(post => {
                    feed.appendChild(post);
                });

            }

            if (selectedFilter === "for-you" ||
                selectedFilter === "following") {

                posts.forEach(post => {
                    post.style.display = "block";
                });

            }

            showToast(
                selectedFilter === "following"
                    ? "Following feed selected."
                    : selectedFilter === "latest"
                        ? "Latest feed selected."
                        : "For You feed selected."
            );

        });

    });

}


/* =====================================================
   13. SEARCH
   ===================================================== */

function initializeSearch() {

    const search = selectElement("#globalSearch");

    if (!search) return;

    search.addEventListener("input", () => {

        const query = search.value.trim().toLowerCase();

        const posts = selectAll(".post-card");

        posts.forEach(post => {

            const content = post.dataset.text || "";

            post.style.display = content.includes(query)
                ? "block"
                : "none";

        });

    });

}


/* =====================================================
   14. NOTIFICATIONS
   ===================================================== */

function initializeNotifications() {

    const button = selectElement("#notificationsButton");

    if (!button) return;

    button.addEventListener("click", () => {

        showToast("You're all caught up! Notifications will appear here.");

    });

}


/* =====================================================
   15. STORIES
   ===================================================== */

function initializeStories() {

    const createStory = selectElement(".create-story");

    if (!createStory) return;

    createStory.addEventListener("click", () => {

        showToast("Story creation will be connected in the next stage.");

    });

}


/* =====================================================
   16. TOAST MESSAGES
   ===================================================== */

function showToast(message) {

    let toast = selectElement("#appToast");

    if (!toast) {

        toast = document.createElement("div");

        toast.id = "appToast";
        toast.className = "app-toast";

        document.body.appendChild(toast);

    }

    toast.textContent = message;

    toast.classList.add("show");

    clearTimeout(toast.hideTimer);

    toast.hideTimer = setTimeout(() => {

        toast.classList.remove("show");

    }, 3000);

}


/* =====================================================
   17. DYNAMIC COMPONENT STYLES
   ===================================================== */

function addDynamicStyles() {

    if (selectElement("#dynamicAppStyles")) return;

    const styles = document.createElement("style");

    styles.id = "dynamicAppStyles";

    styles.textContent = `

        .post-modal {
            position: fixed;
            inset: 0;
            z-index: 3000;
            display: none;
            align-items: center;
            justify-content: center;
            padding: 15px;
        }

        .post-modal.show {
            display: flex;
        }

        .post-modal-overlay {
            position: absolute;
            inset: 0;
            background: rgba(0,0,0,0.55);
        }

        .post-modal-content {
            position: relative;
            z-index: 1;
            width: 100%;
            max-width: 540px;
            max-height: 90vh;
            overflow-y: auto;
            background: var(--surface);
            color: var(--text);
            padding: 22px;
            border-radius: 16px;
            border: 1px solid var(--border);
        }

        .post-modal-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding-bottom: 15px;
            border-bottom: 1px solid var(--border);
        }

        .post-modal-header h2 {
            font-size: 19px;
        }

        .modal-close {
            width: 34px;
            height: 34px;
            border: none;
            border-radius: 50%;
            background: var(--background);
            color: var(--text);
        }

        .post-modal-user {
            display: flex;
            align-items: center;
            gap: 12px;
            margin: 18px 0;
        }

        .post-modal-user strong {
            font-size: 13px;
        }

        .post-modal-user p {
            font-size: 11px;
            color: var(--text-secondary);
        }

        .post-modal-content textarea {
            width: 100%;
            min-height: 140px;
            resize: vertical;
            padding: 12px 0;
            border: none;
            outline: none;
            background: transparent;
            color: var(--text);
            font: inherit;
            font-size: 16px;
        }

        .media-preview {
            margin: 10px 0;
        }

        .media-preview img,
        .media-preview video {
            display: block;
            width: 100%;
            max-height: 280px;
            object-fit: contain;
            border-radius: 10px;
            background: var(--background);
        }

        .media-preview button {
            display: flex;
            align-items: center;
            gap: 6px;
            border: none;
            background: transparent;
            color: var(--danger);
            padding: 9px 0;
            font-size: 12px;
        }

        .post-privacy-control {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 14px 0;
            border-top: 1px solid var(--border);
        }

        .post-privacy-control label {
            display: flex;
            align-items: center;
            gap: 7px;
            font-size: 12px;
            font-weight: 650;
        }

        .post-privacy-control select {
            max-width: 160px;
            padding: 8px;
            border: 1px solid var(--border);
            border-radius: 7px;
            background: var(--background);
            color: var(--text);
        }

        .post-modal-tools {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            border: 1px solid var(--border);
            border-radius: 9px;
            padding: 12px;
            margin-top: 10px;
            font-size: 12px;
        }

        .post-tool-buttons {
            display: flex;
            gap: 12px;
        }

        .post-tool-buttons button {
            display: flex;
            align-items: center;
            gap: 5px;
            border: none;
            background: transparent;
            color: var(--primary);
            font-size: 12px;
        }

        .publish-post-button {
            width: 100%;
            margin-top: 17px;
            padding: 12px;
            border: none;
            border-radius: 8px;
            background: var(--primary);
            color: white;
            font-weight: 700;
        }

        .publish-post-button:hover {
            background: var(--primary-dark);
        }

        .post-error {
            color: var(--danger);
            font-size: 12px;
            margin-top: 10px;
        }

        .app-toast {
            position: fixed;
            bottom: 25px;
            left: 50%;
            transform: translate(-50%, 20px);
            z-index: 5000;
            background: #24212d;
            color: white;
            padding: 12px 20px;
            border-radius: 9px;
            font-size: 13px;
            opacity: 0;
            pointer-events: none;
            transition: 0.25s ease;
            max-width: calc(100% - 30px);
            text-align: center;
        }

        .app-toast.show {
            opacity: 1;
            transform: translate(-50%, 0);
        }

        .like-button.liked {
            color: #e34e5b;
        }

        .like-button.liked svg {
            fill: #e34e5b;
        }

        @media(max-width: 600px) {

            .post-modal-content {
                padding: 17px;
                max-height: 92vh;
            }

            .post-privacy-control {
                align-items: flex-start;
                flex-direction: column;
            }

        }

    `;

    document.head.appendChild(styles);

}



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
 document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMessages();});
 const url=window.LETS_CONNECT_SUPABASE_URL,key=window.LETS_CONNECT_SUPABASE_ANON_KEY;
 if(window.supabase&&url&&key&&!url.includes("YOUR_SUPABASE")&&!key.includes("YOUR_SUPABASE"))MSG.client=window.supabase.createClient(url,key);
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

/* =====================================================
   18. APPLICATION INITIALIZATION
   ===================================================== */

function initializeApp() {

    addDynamicStyles();

    initializeTheme();

    initializePostComposer();

    loadSavedPosts();

    initializeFeedFilters();

    initializeSearch();

    initializeNotifications();

    initializeStories();

    initializeMessages();

    refreshIcons();

    console.log(
        "LET'S CONNECT frontend initialized successfully."
    );

}


/* =====================================================
   19. START APPLICATION
   ===================================================== */

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initializeApp
    );

} else {

    initializeApp();

}