```javascript
/* =========================================================
   LET'S CONNECT — app.js
   Complete Supabase Social Media Application
   ========================================================= */

import { createClient } from
"https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://ljmwecbdggvhmtvnntcn.supabase.co";

const SUPABASE_KEY = "sb_publishable_UfH5jyENBj3HrcVz8Kl2MQ_tduXEJ2U";

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

/* =========================================================
   GLOBAL VARIABLES
   ========================================================= */

let currentUser = null;
let currentProfile = null;

const DEFAULT_PROFILE_AVATAR =
    "https://placehold.co/100x100/ece4ff/7542d8?text=LC";

/* =========================================================
   HELPERS
   ========================================================= */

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
    }

    supabase.auth.onAuthStateChange((event, session) => {
        currentUser = session?.user || null;

        if (!currentUser) {
            currentProfile = null;
            setProfileNavigation(null);
            return;
        }

        /*
         * Run Supabase database calls after the auth callback
         * to avoid interfering with the auth lock.
         */
        setTimeout(async () => {
            await loadProfile();
            await loadFeed();
            await loadStories();
        }, 0);
    });
}

/* LOGOUT */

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
   HEADER, SIDEBAR AND MOBILE PROFILE ICONS
   ========================================================= */

function setProfileNavigation(profile = null) {
    const isLoggedIn = !!currentUser;

    const username = profile?.username || "";
    const fullName = profile?.full_name || username || "Member";
    const avatarURL = profile?.avatar_url || DEFAULT_PROFILE_AVATAR;

    const profileURL =
        isLoggedIn && username
            ? `profile.html?username=${encodeURIComponent(username)}`
            : "login.html";

    /* HEADER PROFILE LINK */

    const headerProfileLink = $("#navProfileLink");
    const headerProfileAvatar = $("#navProfileAvatar");
    const headerProfileUsername = $("#navProfileUsername");

    if (headerProfileLink) {
        headerProfileLink.href = profileURL;

        headerProfileLink.title = isLoggedIn
            ? `View @${username} profile`
            : "Log in to view your profile";
    }

    if (headerProfileAvatar) {
        headerProfileAvatar.src = avatarURL;
        headerProfileAvatar.alt = "My profile photo";
    }

    if (headerProfileUsername) {
        headerProfileUsername.textContent =
            isLoggedIn && username
                ? `@${username}`
                : "Profile";
    }

    /* SIDEBAR PROFILE PHOTO */

    const sidebarProfileLink = $("#sidebarProfileLink");
    const sidebarProfileAvatar = $("#sidebarProfileAvatar");

    if (sidebarProfileLink) {
        sidebarProfileLink.href = profileURL;
    }

    if (sidebarProfileAvatar) {
        const avatar = document.createElement("img");

        avatar.src = avatarURL;
        avatar.alt = "My profile photo";
        avatar.className = "current-avatar";

        sidebarProfileAvatar.replaceChildren(avatar);
    }

    /* SIDEBAR NAME */

    const sidebarProfileName = $("#sidebarProfileName");
    const sidebarProfileUsername = $("#sidebarProfileUsername");

    if (sidebarProfileName) {
        sidebarProfileName.textContent =
            isLoggedIn ? fullName : "Welcome";
    }

    if (sidebarProfileUsername) {
        sidebarProfileUsername.textContent =
            isLoggedIn && username
                ? `@${username}`
                : "Log in to continue";
    }

    /* SIDEBAR MY PROFILE LINK */

    const sidebarMyProfileLink = $("#sidebarMyProfileLink");

    if (sidebarMyProfileLink) {
        sidebarMyProfileLink.href = profileURL;
    }

    /* MOBILE PROFILE LINK */

    const mobileProfileLink = $("#lcBottomProfileLink");
    const mobileProfileAvatar = $("#lcBottomProfileAvatar");

    if (mobileProfileLink) {
        mobileProfileLink.href = profileURL;
        mobileProfileLink.title = "My Profile";
    }

    if (mobileProfileAvatar) {
        mobileProfileAvatar.src = avatarURL;
        mobileProfileAvatar.alt = "My profile photo";
    }

    /* LOGIN AND SIGNUP BUTTONS */

    const loginButton = $("#headerLoginButton");
    const signupButton = $("#headerSignupButton");

    if (loginButton) {
        loginButton.style.display = isLoggedIn ? "none" : "";
    }

    if (signupButton) {
        signupButton.style.display = isLoggedIn ? "none" : "";
    }

    /* OTHER VIEW PROFILE BUTTONS */

    document.querySelectorAll(".view-profile-btn").forEach(button => {
        button.onclick = () => {
            if (!currentUser) {
                window.location.href = "login.html";
                return;
            }

            if (currentProfile?.username) {
                window.location.href =
                    `profile.html?username=${encodeURIComponent(
                        currentProfile.username
                    )}`;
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

    /* CURRENT USERNAME */

    document.querySelectorAll(".current-username").forEach(element => {
        element.textContent = "@" + (data.username || "");
    });

    /* CURRENT FULL NAME */

    document.querySelectorAll(".current-fullname").forEach(element => {
        element.textContent =
            data.full_name || data.username || "Member";
    });

    /* CURRENT AVATAR */

    document.querySelectorAll(".current-avatar").forEach(element => {
        element.src = data.avatar_url || DEFAULT_PROFILE_AVATAR;
    });
}

/* UPDATE PROFILE */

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

/* =========================================================
   PROFILE PHOTO UPLOAD
   ========================================================= */

async function uploadProfilePhoto(file) {
    if (!requireLogin()) return;

    if (!file) return;

    if (!file.type.startsWith("image/")) {
        showMessage("Please select an image.");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showMessage("Image must be smaller than 5 MB.");
        return;
    }

    const extension = file.name.split(".").pop();

    const path =
        `${currentUser.id}/${Date.now()}.${extension}`;

    const { error } = await supabase.storage
        .from("avatars")
        .upload(path, file);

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

    await loadProfile();
}

/* =========================================================
   POSTS
   ========================================================= */

/* CREATE POST */

async function createPost(content, file = null) {
    if (!requireLogin()) return;

    content = content.trim();

    if (!content && !file) {
        showMessage("Write something or attach media.");
        return;
    }

    let mediaUrl = null;
    let mediaType = null;

    if (file) {
        const path =
            `${currentUser.id}/${Date.now()}-${file.name}`;

        const { error: uploadError } = await supabase.storage
            .from("post-media")
            .upload(path, file);

        if (uploadError) {
            showMessage(
                "Media upload failed: " + uploadError.message
            );
            return;
        }

        const { data } = supabase.storage
            .from("post-media")
            .getPublicUrl(path);

        mediaUrl = data.publicUrl;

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

/* =========================================================
   LOAD FEED
   ========================================================= */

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
            profiles (
                username,
                full_name,
                avatar_url
            ),
            post_likes (
                user_id
            ),
            post_comments (
                id
            )
        `)
        .eq("privacy", "public")
        .order("created_at", { ascending: false })
        .limit(100);

    if (error) {
        console.error("Feed error:", error);
        feed.innerHTML = "<p>Unable to load posts.</p>";
        return;
    }

    const rankedPosts = rankPosts(data || []);

    renderPosts(rankedPosts);
}

/* =========================================================
   FEED RANKING
   ========================================================= */

function rankPosts(posts) {
    const now = Date.now();

    return posts.sort((a, b) => {
        function score(post) {
            const likes = post.post_likes?.length || 0;
            const comments = post.post_comments?.length || 0;

            const age = Math.max(
                0,
                (now - new Date(post.created_at).getTime()) / 3600000
            );

            return (likes * 2 + comments * 3) /
                Math.pow(age + 2, 0.7);
        }

        return score(b) - score(a);
    });
}

/* =========================================================
   RENDER POSTS
   ========================================================= */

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
            ? post.media_type === "video"
                ? `
                    <video
                        src="${escapeHTML(post.media_url)}"
                        controls
                        class="post-media"
                    ></video>
                `
                : `
                    <img
                        src="${escapeHTML(post.media_url)}"
                        alt="Post image"
                        class="post-media"
                    >
                `
            : "";

        const likeCount = post.post_likes?.length || 0;
        const commentCount = post.post_comments?.length || 0;

        return `
            <article
                class="social-post"
                data-post="${escapeHTML(post.id)}"
                id="post-${escapeHTML(post.id)}"
            >
                <div class="post-header">

                    <a
                        href="${escapeHTML(profileURL)}"
                        class="post-profile-link"
                        aria-label="View @${escapeHTML(username)} profile"
                    >
                        <img
                            src="${escapeHTML(avatarURL)}"
                            class="post-avatar"
                            alt="@${escapeHTML(username)} profile photo"
                        >
                    </a>

                    <div class="post-user-details">

                        <a
                            href="${escapeHTML(profileURL)}"
                            class="post-username-link"
                        >
                            <strong>
                                @${escapeHTML(username)}
                            </strong>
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
                        ${liked ? "❤️ Liked" : "🤍 Like"}
                        (${likeCount})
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

/* =========================================================
   POST BUTTONS
   ========================================================= */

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
   LIKE POST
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
   COMMENT ON POST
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
   SHARE POST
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
   STORIES
   ========================================================= */

/* CREATE STORY */

async function createStory(file) {
    if (!requireLogin()) return;

    if (!file) return;

    const isVideo = file.type.startsWith("video/");

    if (!isVideo && !file.type.startsWith("image/")) {
        showMessage("Select an image or video.");
        return;
    }

    if (file.size > 50 * 1024 * 1024) {
        showMessage("Story file must be smaller than 50 MB.");
        return;
    }

    const extension = file.name.split(".").pop();

    const path =
        `${currentUser.id}/${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
        .from("stories")
        .upload(path, file);

    if (uploadError) {
        showMessage(
            "Story upload failed: " + uploadError.message
        );
        return;
    }

    const { data } = supabase.storage
        .from("stories")
        .getPublicUrl(path);

    const { error } = await supabase
        .from("stories")
        .insert({
            user_id: currentUser.id,
            media_url: data.publicUrl,
            media_type: isVideo ? "video" : "image",
            visibility: "public",
            expires_at: new Date(
                Date.now() + 24 * 60 * 60 * 1000
            ).toISOString()
        });

    if (error) {
        showMessage(
            "Story creation failed: " + error.message
        );
        return;
    }

    showMessage("Your story is live for 24 hours!");

    await loadStories();
}

/* =========================================================
   LOAD STORIES
   ========================================================= */

async function loadStories() {
    const storiesContainer = $(".stories-list");

    if (!storiesContainer) return;

    const { data, error } = await supabase
        .from("stories")
        .select(`
            id,
            user_id,
            media_url,
            media_type,
            created_at,
            expires_at,
            profiles (
                username,
                avatar_url
            )
        `)
        .gt("expires_at", new Date().toISOString())
        .eq("visibility", "public")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Stories error:", error);
        return;
    }

    const createStoryButton =
        storiesContainer.querySelector(".create-story");

    storiesContainer.innerHTML = "";

    if (createStoryButton) {
        storiesContainer.appendChild(createStoryButton);
    }

    (data || []).forEach(story => {
        const button = document.createElement("button");

        button.className = "story-item";

        button.innerHTML = `
            <div class="story-image">

                <img
                    src="${escapeHTML(
                        story.profiles?.avatar_url || story.media_url
                    )}"
                    alt=""
                >

            </div>

            <span>
                @${escapeHTML(story.profiles?.username || "member")}
            </span>
        `;

        button.onclick = () => openStory(story);

        storiesContainer.appendChild(button);
    });
}

/* =========================================================
   OPEN STORY
   ========================================================= */

function openStory(story) {
    const viewer = document.createElement("div");

    viewer.style.cssText = `
        position:fixed;
        inset:0;
        background:rgba(0,0,0,.95);
        z-index:99999;
        display:flex;
        align-items:center;
        justify-content:center;
    `;

    const media = story.media_type === "video"
        ? `
            <video
                src="${escapeHTML(story.media_url)}"
                autoplay
                controls
                style="max-width:90%;max-height:90%"
            ></video>
        `
        : `
            <img
                src="${escapeHTML(story.media_url)}"
                style="max-width:90%;max-height:90%;object-fit:contain"
                alt="Story"
            >
        `;

    viewer.innerHTML = `
        <button style="
            position:absolute;
            top:20px;
            right:20px;
            font-size:35px;
            color:white;
            background:none;
            border:none;
            cursor:pointer;
        ">×</button>

        ${media}
    `;

    viewer.querySelector("button").onclick = () => viewer.remove();

    document.body.appendChild(viewer);
}

/* =========================================================
   EVENT LISTENERS
   ========================================================= */

/* LOGOUT BUTTONS */

document.querySelectorAll("#logoutBtn, .logout-btn").forEach(button => {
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

        const content = contentInput?.value || "";
        const file = mediaInput?.files?.[0] || null;

        await createPost(content, file);

        if (contentInput) {
            contentInput.value = "";
        }

        if (mediaInput) {
            mediaInput.value = "";
        }
    });
}

/* CREATE STORY FORM */

const storyInput = $("#storyUpload");

if (storyInput) {
    storyInput.addEventListener("change", async event => {
        const file = event.target.files?.[0];

        if (file) {
            await createStory(file);
        }

        event.target.value = "";
    });
}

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

/* PROFILE UPDATE FORM */

const profileForm = $("#editProfileForm");

if (profileForm) {
    profileForm.addEventListener("submit", async event => {
        event.preventDefault();

        const username =
            profileForm.querySelector('[name="username"]')?.value;

        const full_name =
            profileForm.querySelector('[name="full_name"]')?.value;

        const bio =
            profileForm.querySelector('[name="bio"]')?.value;

        const location =
            profileForm.querySelector('[name="location"]')?.value;

        await updateProfile({
            username,
            full_name,
            bio,
            location
        });
    });
}

/* =========================================================
   PROFILE NAVIGATION EVENT LISTENERS
   ========================================================= */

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
            `profile.html?username=${encodeURIComponent(
                currentProfile.username
            )}`;
    });
});

/* =========================================================
   APPLICATION STARTUP
   ========================================================= */

document.addEventListener("DOMContentLoaded", async () => {
    await initializeAuth();
});

/* =========================================================
   GLOBAL FUNCTIONS
   ========================================================= */

window.supabase = supabase;

window.createPost = createPost;
window.createStory = createStory;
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

console.log("LET'S CONNECT application initialized.");
```
