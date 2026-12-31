/* =========================================================
   LET'S CONNECT — app.js
   Complete Supabase Social Media Application
   ========================================================= */

import { createClient } from
"https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://ljmwecbdggvhmtvnntcn.supabase.co";
const SUPABASE_KEY = "sb_publishable_UfH5jyENBj3HrcVz8Kl2MQ_tduXEJ2U";
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

/* GLOBAL VARIABLES */
let currentUser = null;
let currentProfile = null;
let storyDraftFile = null;
let storyDraftObjectURL = null;
let activeStoryViewer = null;

const DEFAULT_PROFILE_AVATAR =
    "https://placehold.co/100x100/ece4ff/7542d8?text=LC";

const $ = selector => document.querySelector(selector);

function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    }[character]));
}

function showMessage(message) {
    alert(message);
}

function requireLogin() {
    if (!currentUser) {
        showMessage("Please log in to continue.");
        window.location.href = "login.html";
        return false;
    }

    return true;
}

/* =========================================================
   AUTHENTICATION
   ========================================================= */

async function initializeAuth() {
    const {
        data: { session },
        error
    } = await supabase.auth.getSession();

    if (error) {
        console.error("Session error:", error);
    }

    currentUser = session?.user || null;

    if (currentUser) {
        await loadProfile();
        await loadFeed();
        await loadStories();
    } else {
        currentProfile = null;
        setProfileNavigation(null);
        await loadStories();
    }

    supabase.auth.onAuthStateChange((event, session) => {
        currentUser = session?.user || null;

        if (!currentUser) {
            currentProfile = null;
            setProfileNavigation(null);
            loadStories();
            return;
        }

        setTimeout(async () => {
            await loadProfile();
            await loadFeed();
            await loadStories();
        }, 0);
    });
}

async function logoutUser() {
    const { error } = await supabase.auth.signOut();

    if (error) {
        showMessage(error.message);
        return;
    }

    currentUser = null;
    currentProfile = null;

    window.location.href = "login.html";
}

/* =========================================================
   PROFILE NAVIGATION
   ========================================================= */

function setProfileNavigation(profile = null) {
    const isLoggedIn = !!currentUser;

    const username = profile?.username || "";
    const fullName = profile?.full_name || username || "Member";
    const avatarURL = profile?.avatar_url || DEFAULT_PROFILE_AVATAR;

    const profileURL = isLoggedIn && username
        ? `profile.html?username=${encodeURIComponent(username)}`
        : "login.html";

    const headerLink = $("#navProfileLink");
    const headerAvatar = $("#navProfileAvatar");
    const headerUsername = $("#navProfileUsername");

    if (headerLink) {
        headerLink.href = profileURL;
        headerLink.title = isLoggedIn
            ? `View @${username} profile`
            : "Log in to view your profile";
    }

    if (headerAvatar) {
        headerAvatar.src = avatarURL;
        headerAvatar.alt = "My profile photo";
    }

    if (headerUsername) {
        headerUsername.textContent =
            isLoggedIn && username ? `@${username}` : "Profile";
    }

    const sidebarLink = $("#sidebarProfileLink");
    const sidebarAvatar = $("#sidebarProfileAvatar");

    if (sidebarLink) {
        sidebarLink.href = profileURL;
    }

    if (sidebarAvatar) {
        const img = document.createElement("img");

        img.src = avatarURL;
        img.alt = "My profile photo";
        img.className = "current-avatar";

        sidebarAvatar.replaceChildren(img);
    }

    const sidebarName = $("#sidebarProfileName");
    const sidebarUsername = $("#sidebarProfileUsername");

    if (sidebarName) {
        sidebarName.textContent = isLoggedIn ? fullName : "Welcome";
    }

    if (sidebarUsername) {
        sidebarUsername.textContent =
            isLoggedIn && username
                ? `@${username}`
                : "Log in to continue";
    }

    const myProfileLink = $("#sidebarMyProfileLink");

    if (myProfileLink) {
        myProfileLink.href = profileURL;
    }

    const mobileLink = $("#lcBottomProfileLink");
    const mobileAvatar = $("#lcBottomProfileAvatar");

    if (mobileLink) {
        mobileLink.href = profileURL;
        mobileLink.title = "My Profile";
    }

    if (mobileAvatar) {
        mobileAvatar.src = avatarURL;
        mobileAvatar.alt = "My profile photo";
    }

    const loginButton = $("#headerLoginButton");
    const signupButton = $("#headerSignupButton");

    if (loginButton) {
        loginButton.style.display = isLoggedIn ? "none" : "";
    }

    if (signupButton) {
        signupButton.style.display = isLoggedIn ? "none" : "";
    }

    document.querySelectorAll(".view-profile-btn").forEach(button => {
        button.onclick = () => {
            if (!currentUser) {
                window.location.href = "login.html";
                return;
            }

            if (currentProfile?.username) {
                window.location.href =
                    `profile.html?username=${encodeURIComponent(currentProfile.username)}`;
            }
        };
    });
}

/* =========================================================
   PROFILE
   ========================================================= */

async function loadProfile() {
    if (!currentUser) {
        currentProfile = null;
        setProfileNavigation(null);
        return;
    }

    const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", currentUser.id)
        .maybeSingle();

    if (error) {
        console.error("Profile loading error:", error);
        return;
    }

    currentProfile = data;

    setProfileNavigation(data);

    if (!data) return;

    document.querySelectorAll(".current-username").forEach(el => {
        el.textContent = "@" + (data.username || "");
    });

    document.querySelectorAll(".current-fullname").forEach(el => {
        el.textContent =
            data.full_name || data.username || "Member";
    });

    document.querySelectorAll(".current-avatar").forEach(el => {
        el.src = data.avatar_url || DEFAULT_PROFILE_AVATAR;
    });
}

async function updateProfile({
    username,
    full_name,
    bio,
    location,
    avatar_url
}) {
    if (!requireLogin()) return;

    const updateData = {
        updated_at: new Date().toISOString()
    };

    if (username !== undefined) {
        updateData.username = username.trim().toLowerCase();
    }

    if (full_name !== undefined) {
        updateData.full_name = full_name.trim();
    }

    if (bio !== undefined) {
        updateData.bio = bio.trim();
    }

    if (location !== undefined) {
        updateData.location = location.trim();
    }

    if (avatar_url !== undefined) {
        updateData.avatar_url = avatar_url;
    }

    const { error } = await supabase
        .from("profiles")
        .update(updateData)
        .eq("id", currentUser.id);

    if (error) {
        showMessage("Profile update failed: " + error.message);
        return;
    }

    showMessage("Profile updated successfully!");

    await loadProfile();
}

async function uploadProfilePhoto(file) {
    if (!requireLogin() || !file) return;

    if (!file.type.startsWith("image/")) {
        showMessage("Please select an image.");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showMessage("Image must be smaller than 5 MB.");
        return;
    }

    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();

    const path = `${currentUser.id}/${Date.now()}.${ext}`;

    const { error } = await supabase.storage
        .from("avatars")
        .upload(path, file, {
            upsert: false
        });

    if (error) {
        showMessage("Photo upload failed: " + error.message);
        return;
    }

    const { data } = supabase.storage
        .from("avatars")
        .getPublicUrl(path);

    await updateProfile({
        avatar_url: data.publicUrl
    });
}

/* =========================================================
   POSTS
   ========================================================= */

async function createPost(content, file = null) {
    if (!requireLogin()) return;

    content = (content || "").trim();

    if (!content && !file) {
        showMessage("Write something or attach media.");
        return;
    }

    let mediaUrl = null;
    let mediaType = null;

    if (file) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");

        const path = `${currentUser.id}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
            .from("post-media")
            .upload(path, file);

        if (uploadError) {
            showMessage("Media upload failed: " + uploadError.message);
            return;
        }

        mediaUrl = supabase.storage
            .from("post-media")
            .getPublicUrl(path).data.publicUrl;

        mediaType = file.type.startsWith("video/")
            ? "video"
            : "image";
    }

    const { error } = await supabase
        .from("posts")
        .insert({
            user_id: currentUser.id,
            content,
            media_url: mediaUrl,
            media_type: mediaType,
            privacy: "public"
        });

    if (error) {
        showMessage("Post failed: " + error.message);
        return;
    }

    showMessage("Post published!");

    await loadFeed();
}

async function loadFeed() {
    const feed = $("#postsFeed");

    if (!feed) return;

    const { data, error } = await supabase
        .from("posts")
        .select(`
            id,
            user_id,
            content,
            media_url,
            media_type,
            privacy,
            created_at,
            profiles(username,full_name,avatar_url),
            post_likes(user_id),
            post_comments(id)
        `)
        .eq("privacy", "public")
        .order("created_at", {
            ascending: false
        })
        .limit(100);

    if (error) {
        console.error("Feed error:", error);
        feed.innerHTML = "<p>Unable to load posts.</p>";
        return;
    }

    renderPosts(rankPosts(data || []));
}

function rankPosts(posts) {
    const now = Date.now();

    return posts.sort((a, b) => {
        const score = post => {
            const likes = post.post_likes?.length || 0;
            const comments = post.post_comments?.length || 0;

            const age = Math.max(
                0,
                (now - new Date(post.created_at).getTime()) / 3600000
            );

            return (likes * 2 + comments * 3) /
                Math.pow(age + 2, 0.7);
        };

        return score(b) - score(a);
    });
}

function renderPosts(posts) {
    const feed = $("#postsFeed");

    if (!feed) return;

    if (!posts.length) {
        feed.innerHTML = "<p>No posts available yet.</p>";
        return;
    }

    feed.innerHTML = posts.map(post => {
        const profile = post.profiles || {};

        const username = profile.username || "member";

        const profileURL =
            `profile.html?username=${encodeURIComponent(username)}`;

        const avatarURL =
            profile.avatar_url || DEFAULT_PROFILE_AVATAR;

        const liked = post.post_likes?.some(
            like => like.user_id === currentUser?.id
        );

        const media = post.media_url
            ? (
                post.media_type === "video"
                    ? `<video src="${escapeHTML(post.media_url)}" controls class="post-media"></video>`
                    : `<img src="${escapeHTML(post.media_url)}" alt="Post image" class="post-media">`
            )
            : "";

        const likeCount = post.post_likes?.length || 0;
        const commentCount = post.post_comments?.length || 0;

        return `
            <article class="social-post"
                data-post="${escapeHTML(post.id)}"
                id="post-${escapeHTML(post.id)}">

                <div class="post-header">

                    <a href="${escapeHTML(profileURL)}"
                        class="post-profile-link"
                        aria-label="View @${escapeHTML(username)} profile">

                        <img src="${escapeHTML(avatarURL)}"
                            class="post-avatar"
                            alt="@${escapeHTML(username)} profile photo">
                    </a>

                    <div class="post-user-details">

                        <a href="${escapeHTML(profileURL)}"
                            class="post-username-link">

                            <strong>@${escapeHTML(username)}</strong>
                        </a>

                        <small>
                            ${new Date(post.created_at).toLocaleString()}
                        </small>

                    </div>
                </div>

                <div class="post-content">
                    ${escapeHTML(post.content || "")}
                </div>

                ${media}

                <div class="post-actions">

                    <button data-like="${escapeHTML(post.id)}">
                        ${liked ? "❤️ Liked" : "🤍 Like"} (${likeCount})
                    </button>

                    <button data-comment="${escapeHTML(post.id)}">
                        💬 Comment (${commentCount})
                    </button>

                    <button data-share="${escapeHTML(post.id)}">
                        🔗 Share
                    </button>

                </div>

                <div id="comments-${escapeHTML(post.id)}"></div>

            </article>
        `;
    }).join("");

    bindPostButtons();
}

function bindPostButtons() {
    document.querySelectorAll("[data-like]").forEach(button => {
        button.onclick = () => likePost(button.dataset.like);
    });

    document.querySelectorAll("[data-comment]").forEach(button => {
        button.onclick = () => commentOnPost(button.dataset.comment);
    });

    document.querySelectorAll("[data-share]").forEach(button => {
        button.onclick = () => sharePost(button.dataset.share);
    });
}

/* =========================================================
   LIKES
   ========================================================= */

async function likePost(postId) {
    if (!requireLogin()) return;

    const { data: existing, error: checkError } = await supabase
        .from("post_likes")
        .select("id")
        .eq("post_id", postId)
        .eq("user_id", currentUser.id)
        .maybeSingle();

    if (checkError) {
        showMessage("Unable to check like: " + checkError.message);
        return;
    }

    if (existing) {
        const { error } = await supabase
            .from("post_likes")
            .delete()
            .eq("post_id", postId)
            .eq("user_id", currentUser.id);

        if (error) {
            showMessage(error.message);
            return;
        }
    } else {
        const { error } = await supabase
            .from("post_likes")
            .insert({
                post_id: postId,
                user_id: currentUser.id
            });

        if (error) {
            showMessage(error.message);
            return;
        }
    }

    await loadFeed();
}

/* =========================================================
   COMMENTS
   ========================================================= */

async function commentOnPost(postId) {
    if (!requireLogin()) return;

    const content = prompt("Write your comment:");

    if (!content || !content.trim()) return;

    const { error } = await supabase
        .from("post_comments")
        .insert({
            post_id: postId,
            user_id: currentUser.id,
            content: content.trim()
        });

    if (error) {
        showMessage("Comment failed: " + error.message);
        return;
    }

    showMessage("Comment published!");

    await loadFeed();
}

/* =========================================================
   SHARE POSTS
   ========================================================= */

async function sharePost(postId) {
    const url =
        `${window.location.origin}${window.location.pathname}#post-${postId}`;

    try {
        if (navigator.share) {
            await navigator.share({
                title: "LET'S CONNECT",
                url
            });
        } else {
            await navigator.clipboard.writeText(url);
            showMessage("Post link copied!");
        }
    } catch (error) {
        console.error("Share error:", error);
    }
}

/* =========================================================
   STORIES — CREATE, PREVIEW, PUBLISH, VIEW, NAVIGATE, DELETE
   ========================================================= */

function ensureStoryComposer() {
    let modal = $("#lcStoryComposer");

    if (modal) return modal;

    modal = document.createElement("div");

    modal.id = "lcStoryComposer";

    modal.style.cssText = `
        position:fixed;
        inset:0;
        z-index:99990;
        background:rgba(12,10,20,.78);
        display:none;
        align-items:center;
        justify-content:center;
        padding:16px;
    `;

    modal.innerHTML = `
        <section style="
            width:min(520px,100%);
            background:#fff;
            color:#222;
            border-radius:18px;
            padding:18px;
            max-height:92vh;
            overflow:auto;
        ">

            <header style="
                display:flex;
                justify-content:space-between;
                align-items:center;
                gap:12px;
            ">

                <h2 style="margin:0;font-size:20px;">
                    Create Story
                </h2>

                <button type="button"
                    id="lcStoryClose"
                    aria-label="Close story composer"
                    style="
                        font-size:26px;
                        border:0;
                        background:transparent;
                        cursor:pointer;
                    ">
                    ×
                </button>

            </header>

            <input
                id="lcStoryFile"
                type="file"
                accept="image/*,video/*"
                style="display:block;width:100%;margin:16px 0;"
            >

            <div id="lcStoryPreview" style="
                min-height:150px;
                display:flex;
                align-items:center;
                justify-content:center;
                background:#f4f1fa;
                border-radius:12px;
                overflow:hidden;
            ">

                <span style="color:#777;padding:20px;">
                    Choose a photo or video to preview
                </span>

            </div>

            <textarea
                id="lcStoryCaption"
                rows="3"
                maxlength="500"
                placeholder="Add a caption (optional)"
                style="
                    box-sizing:border-box;
                    width:100%;
                    margin-top:12px;
                    padding:12px;
                    border:1px solid #ddd;
                    border-radius:10px;
                    resize:vertical;
                "
            ></textarea>

            <div style="
                display:flex;
                gap:10px;
                margin-top:14px;
            ">

                <button
                    type="button"
                    id="lcStoryCancel"
                    style="
                        flex:1;
                        padding:12px;
                        border:1px solid #ddd;
                        background:#fff;
                        border-radius:10px;
                        cursor:pointer;
                    ">
                    Cancel
                </button>

                <button
                    type="button"
                    id="lcStoryPublish"
                    style="
                        flex:1;
                        padding:12px;
                        border:0;
                        background:#7542d8;
                        color:#fff;
                        border-radius:10px;
                        font-weight:700;
                        cursor:pointer;
                    ">
                    Share Story
                </button>

            </div>

            <p id="lcStoryStatus"
                role="status"
                style="margin:10px 0 0;color:#666;font-size:13px;">
            </p>

        </section>
    `;

    document.body.appendChild(modal);

    $("#lcStoryClose").onclick = closeStoryComposer;
    $("#lcStoryCancel").onclick = closeStoryComposer;

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeStoryComposer();
        }
    });

    $("#lcStoryFile").addEventListener(
        "change",
        previewStoryFile
    );

    $("#lcStoryPublish").addEventListener(
        "click",
        publishStoryDraft
    );

    return modal;
}

function openStoryComposer() {
    if (!requireLogin()) return;

    ensureStoryComposer();

    $("#lcStoryComposer").style.display = "flex";
    $("#lcStoryStatus").textContent = "";
    $("#lcStoryFile").value = "";
    $("#lcStoryCaption").value = "";

    clearStoryDraftPreview();
}

function clearStoryDraftPreview() {
    if (storyDraftObjectURL) {
        URL.revokeObjectURL(storyDraftObjectURL);
    }

    storyDraftObjectURL = null;
    storyDraftFile = null;

    const preview = $("#lcStoryPreview");

    if (preview) {
        preview.innerHTML = `
            <span style="color:#777;padding:20px;">
                Choose a photo or video to preview
            </span>
        `;
    }
}

function closeStoryComposer() {
    const modal = $("#lcStoryComposer");

    if (modal) {
        modal.style.display = "none";
    }

    clearStoryDraftPreview();
}

function previewStoryFile(event) {
    const file = event.target.files?.[0];

    clearStoryDraftPreview();

    if (!file) return;

    const image = file.type.startsWith("image/");
    const video = file.type.startsWith("video/");

    if (!image && !video) {
        showMessage("Choose an image or video file.");
        event.target.value = "";
        return;
    }

    if (file.size > 50 * 1024 * 1024) {
        showMessage("Story file must be smaller than 50 MB.");
        event.target.value = "";
        return;
    }

    storyDraftFile = file;

    storyDraftObjectURL = URL.createObjectURL(file);

    const preview = $("#lcStoryPreview");

    if (image) {
        preview.innerHTML = `
            <img
                src="${escapeHTML(storyDraftObjectURL)}"
                alt="Story preview"
                style="
                    max-width:100%;
                    max-height:55vh;
                    object-fit:contain;
                "
            >
        `;
    } else {
        preview.innerHTML = `
            <video
                src="${escapeHTML(storyDraftObjectURL)}"
                controls
                muted
                style="max-width:100%;max-height:55vh;">
            </video>
        `;
    }
}

async function publishStoryDraft() {
    if (!requireLogin()) return;

    const file = storyDraftFile;

    const caption = ($("#lcStoryCaption")?.value || "").trim();

    const status = $("#lcStoryStatus");
    const publishButton = $("#lcStoryPublish");

    if (!file) {
        showMessage("Select a photo or video first.");
        return;
    }

    publishButton.disabled = true;
    publishButton.textContent = "Uploading…";

    if (status) {
        status.textContent = "Uploading your story…";
    }

    const extension = (file.name.split(".").pop() || "bin")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

    const path =
        `${currentUser.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;

    const { error: uploadError } = await supabase.storage
        .from("stories")
        .upload(path, file, {
            upsert: false,
            contentType: file.type || undefined
        });

    if (uploadError) {
        if (status) status.textContent = "";

        publishButton.disabled = false;
        publishButton.textContent = "Share Story";

        showMessage("Story upload failed: " + uploadError.message);
        return;
    }

    const mediaURL = supabase.storage
        .from("stories")
        .getPublicUrl(path).data.publicUrl;

    const row = {
        user_id: currentUser.id,
        media_url: mediaURL,
        media_type: file.type.startsWith("video/")
            ? "video"
            : "image",
        visibility: "public",
        expires_at: new Date(
            Date.now() + 24 * 60 * 60 * 1000
        ).toISOString()
    };

    // Caption is saved only if the stories table has a caption column.
    if (caption) {
        row.caption = caption;
    }

    let { error } = await supabase
        .from("stories")
        .insert(row);

    if (error && caption && /caption|column/i.test(error.message)) {
        delete row.caption;

        const retry = await supabase
            .from("stories")
            .insert(row);

        error = retry.error;

        if (!error) {
            showMessage(
                "Story published. Note: caption isn't saved because the stories table has no caption column."
            );
        }
    }

    publishButton.disabled = false;
    publishButton.textContent = "Share Story";

    if (error) {
        if (status) status.textContent = "";

        showMessage("Story creation failed: " + error.message);
        return;
    }

    if (status) {
        status.textContent = "Your story is live for 24 hours!";
    }

    await loadStories();

    closeStoryComposer();

    if (!caption) {
        showMessage("Your story is live for 24 hours!");
    }
}

async function createStory(file, caption = "") {
    if (!requireLogin() || !file) return;

    ensureStoryComposer();

    storyDraftFile = file;

    $("#lcStoryCaption").value = caption;

    storyDraftObjectURL = URL.createObjectURL(file);

    const preview = $("#lcStoryPreview");

    preview.innerHTML = file.type.startsWith("video/")
        ? `
            <video
                src="${escapeHTML(storyDraftObjectURL)}"
                controls
                muted
                style="max-width:100%;max-height:55vh;">
            </video>
        `
        : `
            <img
                src="${escapeHTML(storyDraftObjectURL)}"
                alt="Story preview"
                style="max-width:100%;max-height:55vh;object-fit:contain;">
        `;

    $("#lcStoryComposer").style.display = "flex";
}

/* =========================================================
   STORY CREATION BUTTONS
   ========================================================= */

function bindStoryCreateTriggers() {
    document.querySelectorAll(
        ".create-story, [data-create-story], #addStoryBtn"
    ).forEach(el => {
        el.onclick = event => {
            event.preventDefault();
            openStoryComposer();
        };
    });

    const storiesContainer = $(".stories-list");

    if (
        storiesContainer &&
        !storiesContainer.querySelector(
            ".create-story, [data-create-story], #addStoryBtn"
        )
    ) {
        const add = document.createElement("button");

        add.type = "button";
        add.className = "story-item create-story";

        add.innerHTML = `
            <div class="story-image" style="position:relative;">

                <img
                    src="${escapeHTML(currentProfile?.avatar_url || DEFAULT_PROFILE_AVATAR)}"
                    alt="Your profile"
                >

                <span style="
                    position:absolute;
                    right:-2px;
                    bottom:-2px;
                    background:#7542d8;
                    color:#fff;
                    border:2px solid white;
                    border-radius:50%;
                    width:23px;
                    height:23px;
                    display:grid;
                    place-items:center;
                    font-weight:bold;
                ">+</span>

            </div>

            <span>Add Your Story</span>
        `;

        add.onclick = event => {
            event.preventDefault();
            openStoryComposer();
        };

        storiesContainer.prepend(add);
    }
}

/* =========================================================
   LOAD STORIES
   ========================================================= */

async function loadStories() {
    const container = $(".stories-list");

    if (!container) return;

    const { data, error } = await supabase
        .from("stories")
        .select(`
            id,
            user_id,
            media_url,
            media_type,
            caption,
            created_at,
            expires_at,
            profiles(username,avatar_url)
        `)
        .gt("expires_at", new Date().toISOString())
        .eq("visibility", "public")
        .order("created_at", {
            ascending: false
        });

    if (error) {
        console.error("Stories error:", error);

        // Retry without caption if the column is absent.
        if (/caption|column/i.test(error.message)) {
            const fallback = await supabase
                .from("stories")
                .select(`
                    id,
                    user_id,
                    media_url,
                    media_type,
                    created_at,
                    expires_at,
                    profiles(username,avatar_url)
                `)
                .gt("expires_at", new Date().toISOString())
                .eq("visibility", "public")
                .order("created_at", {
                    ascending: false
                });

            if (fallback.error) {
                console.error(
                    "Stories fallback error:",
                    fallback.error
                );
                return;
            }

            renderStories(fallback.data || []);
            return;
        }

        return;
    }

    renderStories(data || []);
}

/* =========================================================
   DISPLAY STORIES
   ========================================================= */

function renderStories(stories) {
    const container = $(".stories-list");

    if (!container) return;

    container.innerHTML = "";

    const add = document.createElement("button");

    add.type = "button";
    add.className = "story-item create-story";

    add.innerHTML = `
        <div class="story-image" style="position:relative;">

            <img
                src="${escapeHTML(currentProfile?.avatar_url || DEFAULT_PROFILE_AVATAR)}"
                alt="Your profile"
            >

            <span style="
                position:absolute;
                right:-2px;
                bottom:-2px;
                background:#7542d8;
                color:#fff;
                border:2px solid white;
                border-radius:50%;
                width:23px;
                height:23px;
                display:grid;
                place-items:center;
                font-weight:bold;
            ">+</span>

        </div>

        <span>Add Your Story</span>
    `;

    add.onclick = event => {
        event.preventDefault();
        openStoryComposer();
    };

    container.appendChild(add);

    stories.forEach(story => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "story-item";

        button.innerHTML = `
            <div class="story-image">

                <img
                    src="${escapeHTML(story.profiles?.avatar_url || DEFAULT_PROFILE_AVATAR)}"
                    alt="@${escapeHTML(story.profiles?.username || "member")}"
                >

            </div>

            <span>
                @${escapeHTML(story.profiles?.username || "member")}
            </span>
        `;

        button.onclick = () => {
            openStoryById(story.id, stories);
        };

        container.appendChild(button);
    });
}

/* =========================================================
   OPEN STORY
   ========================================================= */

function openStoryById(storyId, storyList) {
    const index = storyList.findIndex(
        item => String(item.id) === String(storyId)
    );

    if (index >= 0) {
        openStory(storyList, index);
    }
}

/* =========================================================
   STORY VIEWER
   Previous / Next / Close / Delete
   ========================================================= */

function openStory(storyOrList, startIndex = 0) {
    const stories = Array.isArray(storyOrList)
        ? storyOrList
        : [storyOrList];

    if (!stories.length) return;

    let index = Math.max(
        0,
        Math.min(startIndex, stories.length - 1)
    );

    if (activeStoryViewer) {
        activeStoryViewer.remove();
    }

    const viewer = document.createElement("div");

    activeStoryViewer = viewer;

    viewer.style.cssText = `
        position:fixed;
        inset:0;
        background:rgba(0,0,0,.96);
        z-index:99999;
        display:flex;
        align-items:center;
        justify-content:center;
        padding:12px;
    `;

    function draw() {
        const story = stories[index];

        const isVideo = story.media_type === "video";

        const isOwner =
            currentUser && story.user_id === currentUser.id;

        const media = isVideo
            ? `
                <video
                    id="lcStoryViewerMedia"
                    src="${escapeHTML(story.media_url)}"
                    autoplay
                    controls
                    playsinline
                    style="
                        max-width:100%;
                        max-height:78vh;
                        object-fit:contain;
                    ">
                </video>
            `
            : `
                <img
                    id="lcStoryViewerMedia"
                    src="${escapeHTML(story.media_url)}"
                    alt="Story"
                    style="
                        max-width:100%;
                        max-height:78vh;
                        object-fit:contain;
                    ">
            `;

        viewer.innerHTML = `
            <section style="
                width:min(520px,100%);
                height:min(92vh,900px);
                display:flex;
                flex-direction:column;
                justify-content:center;
                position:relative;
                color:white;
            ">

                <div style="
                    display:flex;
                    gap:4px;
                    margin:0 0 12px;
                ">

                    ${stories.map((_, i) => `
                        <span style="
                            height:3px;
                            flex:1;
                            background:${i <= index ? "#fff" : "#555"};
                            border-radius:4px;
                        "></span>
                    `).join("")}

                </div>

                <header style="
                    display:flex;
                    align-items:center;
                    gap:9px;
                    margin-bottom:12px;
                ">

                    <img
                        src="${escapeHTML(story.profiles?.avatar_url || DEFAULT_PROFILE_AVATAR)}"
                        alt=""
                        style="
                            width:36px;
                            height:36px;
                            border-radius:50%;
                            object-fit:cover;
                        "
                    >

                    <strong>
                        @${escapeHTML(story.profiles?.username || "member")}
                    </strong>

                    <small style="opacity:.75;">
                        ${new Date(story.created_at).toLocaleString()}
                    </small>

                    <button
                        id="lcStoryViewerClose"
                        aria-label="Close story"
                        style="
                            margin-left:auto;
                            color:white;
                            font-size:30px;
                            background:none;
                            border:0;
                            cursor:pointer;
                        ">
                        ×
                    </button>

                </header>

                <div style="
                    flex:1;
                    display:flex;
                    align-items:center;
                    justify-content:center;
                    min-height:0;
                ">

                    ${media}

                </div>

                ${
                    story.caption
                        ? `
                            <p style="
                                text-align:center;
                                white-space:pre-wrap;
                                margin:12px 0;
                            ">
                                ${escapeHTML(story.caption)}
                            </p>
                        `
                        : ""
                }

                <footer style="
                    display:flex;
                    justify-content:space-between;
                    gap:10px;
                    margin-top:10px;
                ">

                    <button
                        id="lcStoryPrev"
                        style="
                            padding:10px 16px;
                            border-radius:10px;
                            border:0;
                            cursor:pointer;
                        "
                        ${index === 0 ? "disabled" : ""}
                    >
                        ‹ Previous
                    </button>

                    ${
                        isOwner
                            ? `
                                <button
                                    id="lcStoryDelete"
                                    style="
                                        padding:10px 16px;
                                        border-radius:10px;
                                        border:0;
                                        background:#b42318;
                                        color:white;
                                        cursor:pointer;
                                    ">
                                    Delete Story
                                </button>
                            `
                            : ""
                    }

                    <button
                        id="lcStoryNext"
                        style="
                            padding:10px 16px;
                            border-radius:10px;
                            border:0;
                            cursor:pointer;
                        "
                        ${index === stories.length - 1 ? "disabled" : ""}
                    >
                        Next ›
                    </button>

                </footer>

            </section>
        `;

        $("#lcStoryViewerClose").onclick = closeViewer;

        $("#lcStoryPrev").onclick = () => {
            if (index > 0) {
                index--;
                draw();
            }
        };

        $("#lcStoryNext").onclick = () => {
            if (index < stories.length - 1) {
                index++;
                draw();
            }
        };

        const deleteButton = $("#lcStoryDelete");

        if (deleteButton) {
            deleteButton.onclick = () => deleteStory(story);
        }
    }

    function closeViewer() {
        viewer.remove();

        if (activeStoryViewer === viewer) {
            activeStoryViewer = null;
        }

        document.removeEventListener(
            "keydown",
            viewerKeyHandler
        );
    }

    viewer.addEventListener("click", event => {
        if (event.target === viewer) {
            closeViewer();
        }
    });

    function viewerKeyHandler(event) {
        if (!viewer.isConnected) {
            document.removeEventListener(
                "keydown",
                viewerKeyHandler
            );
            return;
        }

        if (event.key === "Escape") {
            closeViewer();
        }

        if (
            event.key === "ArrowRight" &&
            index < stories.length - 1
        ) {
            index++;
            draw();
        }

        if (
            event.key === "ArrowLeft" &&
            index > 0
        ) {
            index--;
            draw();
        }
    }

    document.addEventListener(
        "keydown",
        viewerKeyHandler
    );

    document.body.appendChild(viewer);

    draw();
}

/* =========================================================
   DELETE STORY
   ========================================================= */

async function deleteStory(story) {
    if (!requireLogin()) return;

    if (story.user_id !== currentUser.id) {
        showMessage("You can only delete your own story.");
        return;
    }

    if (!confirm("Delete this story? This cannot be undone.")) {
        return;
    }

    // Remove database row.
    // Storage cleanup requires storing the storage path separately.

    const { error } = await supabase
        .from("stories")
        .delete()
        .eq("id", story.id)
        .eq("user_id", currentUser.id);

    if (error) {
        showMessage("Story deletion failed: " + error.message);
        return;
    }

    if (activeStoryViewer) {
        activeStoryViewer.remove();
        activeStoryViewer = null;
    }

    showMessage("Story deleted.");

    await loadStories();
}

/* =========================================================
   EVENT LISTENERS
   ========================================================= */

document.querySelectorAll(
    "#logoutBtn, .logout-btn"
).forEach(button => {
    button.addEventListener("click", logoutUser);
});

/* CREATE POST FORM */

const postForm = $("#createPostForm");

if (postForm) {
    postForm.addEventListener("submit", async event => {
        event.preventDefault();

        const contentInput = postForm.querySelector(
            'textarea[name="content"], #postContent'
        );

        const mediaInput = postForm.querySelector(
            'input[type="file"]'
        );

        await createPost(
            contentInput?.value || "",
            mediaInput?.files?.[0] || null
        );

        if (contentInput) {
            contentInput.value = "";
        }

        if (mediaInput) {
            mediaInput.value = "";
        }
    });
}

/* STORY FILE INPUT */

const storyInput = $("#storyUpload");

if (storyInput) {
    storyInput.addEventListener("change", event => {
        const file = event.target.files?.[0];

        if (file) {
            createStory(file);
        }

        event.target.value = "";
    });
}

bindStoryCreateTriggers();

/* PROFILE PHOTO INPUT */

const avatarInput = $("#avatarUpload");

if (avatarInput) {
    avatarInput.addEventListener("change", async event => {
        const file = event.target.files?.[0];

        if (file) {
            await uploadProfilePhoto(file);
        }

        event.target.value = "";
    });
}

/* EDIT PROFILE FORM */

const profileForm = $("#editProfileForm");

if (profileForm) {
    profileForm.addEventListener("submit", async event => {
        event.preventDefault();

        await updateProfile({
            username: profileForm.querySelector(
                '[name="username"]'
            )?.value,

            full_name: profileForm.querySelector(
                '[name="full_name"]'
            )?.value,

            bio: profileForm.querySelector(
                '[name="bio"]'
            )?.value,

            location: profileForm.querySelector(
                '[name="location"]'
            )?.value
        });
    });
}

/* VIEW PROFILE BUTTONS */

document.querySelectorAll(".view-profile-btn").forEach(button => {
    button.addEventListener("click", () => {
        if (!currentUser) {
            window.location.href = "login.html";
            return;
        }

        if (!currentProfile?.username) {
            showMessage("Your profile username is not available.");
            return;
        }

        window.location.href =
            `profile.html?username=${encodeURIComponent(currentProfile.username)}`;
    });
});

/* =========================================================
   APPLICATION STARTUP
   ========================================================= */

document.addEventListener("DOMContentLoaded", async () => {
    await initializeAuth();

    bindStoryCreateTriggers();
});

/* =========================================================
   GLOBAL FUNCTIONS
   ========================================================= */

window.supabase = supabase;

window.createPost = createPost;
window.createStory = createStory;

window.openStoryComposer = openStoryComposer;

window.loadFeed = loadFeed;
window.loadStories = loadStories;
window.loadProfile = loadProfile;

window.updateProfile = updateProfile;
window.uploadProfilePhoto = uploadProfilePhoto;

window.likePost = likePost;
window.commentOnPost = commentOnPost;
window.sharePost = sharePost;

window.logoutUser = logoutUser;

window.setProfileNavigation = setProfileNavigation;

window.deleteStory = deleteStory;

console.log("LET'S CONNECT application initialized.");
