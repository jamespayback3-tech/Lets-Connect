/* ============================================================
   LET'S CONNECT — REAL SOCIAL MEDIA APP
   Backend: Supabase
   Features: Auth, Posts, Likes, Comments, Uploads, Realtime
   ============================================================ */

/* ================= SUPABASE CONFIGURATION ================= */

// Replace these with your actual Supabase project credentials.
const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_KEY = "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

/* ================= GLOBAL VARIABLES ================= */

let currentUser = null;
let currentProfile = null;
let selectedMedia = null;
let activePostId = null;

/* ================= INITIALIZATION ================= */

document.addEventListener("DOMContentLoaded", async () => {
    await initializeApp();
    setupEventListeners();
});

async function initializeApp() {
    try {
        const {
            data: { session },
            error
        } = await supabaseClient.auth.getSession();

        if (error) throw error;

        if (session) {
            currentUser = session.user;
            await loadProfile();
        }

        await loadPosts();

        supabaseClient.auth.onAuthStateChange(
            async (event, session) => {
                currentUser = session?.user || null;

                if (currentUser) {
                    await loadProfile();
                    await loadPosts();
                } else {
                    currentProfile = null;
                }
            }
        );

        setupRealtime();
    } catch (error) {
        console.error("Initialization error:", error);
    }
}

/* ================= AUTHENTICATION ================= */

// Register a new account
async function registerUser(email, password, username, fullName) {
    try {
        const { data, error } =
            await supabaseClient.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        username,
                        full_name: fullName
                    }
                }
            });

        if (error) throw error;

        alert("Registration successful. Check your email if confirmation is required.");

        return data;
    } catch (error) {
        alert(error.message);
        return null;
    }
}

// Login
async function loginUser(email, password) {
    try {
        const { data, error } =
            await supabaseClient.auth.signInWithPassword({
                email,
                password
            });

        if (error) throw error;

        currentUser = data.user;

        await loadProfile();
        await loadPosts();

        return data;
    } catch (error) {
        alert(error.message);
        return null;
    }
}

// Logout
async function logoutUser() {
    try {
        const { error } =
            await supabaseClient.auth.signOut();

        if (error) throw error;

        currentUser = null;
        currentProfile = null;

        window.location.href = "index.html";
    } catch (error) {
        alert(error.message);
    }
}

/* ================= USER PROFILE ================= */

async function loadProfile() {
    if (!currentUser) return;

    try {
        const { data, error } =
            await supabaseClient
                .from("profiles")
                .select("*")
                .eq("id", currentUser.id)
                .single();

        if (error) throw error;

        currentProfile = data;

        updateProfileInterface();
    } catch (error) {
        console.error("Profile error:", error.message);
    }
}

function updateProfileInterface() {
    if (!currentProfile) return;

    const usernameElements =
        document.querySelectorAll(".current-username");

    usernameElements.forEach(element => {
        element.textContent =
            currentProfile.username || "User";
    });

    const nameElements =
        document.querySelectorAll(".current-fullname");

    nameElements.forEach(element => {
        element.textContent =
            currentProfile.full_name || "LET'S CONNECT User";
    });

    const avatarElements =
        document.querySelectorAll(".current-avatar");

    avatarElements.forEach(element => {
        if (currentProfile.avatar_url) {
            element.src = currentProfile.avatar_url;
        }
    });
}

/* ================= CREATE POSTS ================= */

async function createPost(content, mediaFile = null) {
    if (!currentUser) {
        alert("Please log in to create a post.");
        return;
    }

    try {
        let mediaUrl = null;
        let mediaType = null;

        if (mediaFile) {
            const uploadResult =
                await uploadMedia(mediaFile);

            if (!uploadResult) return;

            mediaUrl = uploadResult.url;
            mediaType = uploadResult.type;
        }

        const { data, error } =
            await supabaseClient
                .from("posts")
                .insert({
                    user_id: currentUser.id,
                    content: content,
                    media_url: mediaUrl,
                    media_type: mediaType
                })
                .select()
                .single();

        if (error) throw error;

        await loadPosts();

        alert("Post published successfully!");

        return data;
    } catch (error) {
        console.error(error);
        alert("Unable to publish post: " + error.message);
    }
}

/* ================= MEDIA UPLOAD ================= */

async function uploadMedia(file) {
    if (!currentUser) {
        alert("You must be logged in.");
        return null;
    }

    try {
        const fileExt =
            file.name.split(".").pop();

        const fileName =
            `${currentUser.id}/${Date.now()}.${fileExt}`;

        const { error } =
            await supabaseClient.storage
                .from("post-media")
                .upload(fileName, file, {
                    cacheControl: "3600",
                    upsert: false
                });

        if (error) throw error;

        const { data } =
            supabaseClient.storage
                .from("post-media")
                .getPublicUrl(fileName);

        return {
            url: data.publicUrl,
            type: file.type.startsWith("video/")
                ? "video"
                : "image"
        };
    } catch (error) {
        alert("Upload failed: " + error.message);
        return null;
    }
}

/* ================= LOAD POSTS ================= */

async function loadPosts() {
    const postsFeed =
        document.getElementById("postsFeed");

    if (!postsFeed) return;

    postsFeed.innerHTML =
        `<div class="loading-posts">Loading posts...</div>`;

    try {
        const { data: posts, error } =
            await supabaseClient
                .from("posts")
                .select(`
                    *,
                    profiles:user_id (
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
                .order("created_at", {
                    ascending: false
                });

        if (error) throw error;

        postsFeed.innerHTML = "";

        if (!posts || posts.length === 0) {
            postsFeed.innerHTML =
                `<div class="empty-feed">
                    <h3>No posts yet</h3>
                    <p>Be the first to share something!</p>
                </div>`;
            return;
        }

        posts.forEach(post => {
            postsFeed.appendChild(
                createPostElement(post)
            );
        });

    } catch (error) {
        console.error("Feed error:", error);

        postsFeed.innerHTML =
            `<p>Unable to load posts. Check your Supabase setup.</p>`;
    }
}

/* ================= POST INTERFACE ================= */

function createPostElement(post) {
    const article =
        document.createElement("article");

    article.className = "post-card";
    article.dataset.postId = post.id;

    const profile = post.profiles || {};

    const username =
        profile.username || "User";

    const fullName =
        profile.full_name || username;

    const avatar =
        profile.avatar_url ||
        "https://placehold.co/100x100?text=User";

    const likes =
        post.post_likes || [];

    const comments =
        post.post_comments || [];

    const likedByCurrentUser =
        currentUser &&
        likes.some(like =>
            like.user_id === currentUser.id
        );

    const mediaHTML = post.media_url
        ? post.media_type === "video"
            ? `<video class="post-media"
                      src="${escapeHTML(post.media_url)}"
                      controls
                      playsinline></video>`
            : `<img class="post-media"
                    src="${escapeHTML(post.media_url)}"
                    alt="Post image"
                    loading="lazy">`
        : "";

    article.innerHTML = `
        <div class="post-header">
            <img class="post-avatar"
                 src="${escapeHTML(avatar)}"
                 alt="Profile">

            <div class="post-user-info">
                <strong>${escapeHTML(fullName)}</strong>
                <span>@${escapeHTML(username)}</span>
            </div>

            <button class="post-menu"
                    data-action="delete"
                    title="Delete post">
                ⋯
            </button>
        </div>

        <div class="post-content">
            ${escapeHTML(post.content || "")}
        </div>

        ${mediaHTML}

        <div class="post-stats">
            <span>${likes.length} likes</span>
            <span>${comments.length} comments</span>
        </div>

        <div class="post-actions">
            <button class="like-button
                ${likedByCurrentUser ? "liked" : ""}"
                data-action="like">
                ${likedByCurrentUser ? "❤️ Liked" : "🤍 Like"}
            </button>

            <button data-action="comment">
                💬 Comment
            </button>

            <button data-action="share">
                🔗 Share
            </button>
        </div>

        <div class="comment-section">
            <div class="comments-list"></div>

            <form class="comment-form">
                <input type="text"
                       placeholder="Write a comment..."
                       required>

                <button type="submit">
                    Send
                </button>
            </form>
        </div>
    `;

    // Show delete option only to the owner
    const deleteButton =
        article.querySelector('[data-action="delete"]');

    if (!currentUser ||
        post.user_id !== currentUser.id) {
        deleteButton.style.display = "none";
    }

    // Likes
    article.querySelector('[data-action="like"]')
        .addEventListener("click", () => {
            toggleLike(post.id);
        });

    // Comments
    article.querySelector('[data-action="comment"]')
        .addEventListener("click", () => {
            const input =
                article.querySelector(".comment-form input");

            input.focus();
        });

    // Share
    article.querySelector('[data-action="share"]')
        .addEventListener("click", () => {
            sharePost(post.id);
        });

    // Delete
    deleteButton.addEventListener("click", () => {
        deletePost(post.id);
    });

    // Submit comment
    article.querySelector(".comment-form")
        .addEventListener("submit", async event => {
            event.preventDefault();

            const input =
                event.target.querySelector("input");

            const content =
                input.value.trim();

            if (!content) return;

            await addComment(post.id, content);

            input.value = "";
        });

    return article;
}

/* ================= LIKE POSTS ================= */

async function toggleLike(postId) {
    if (!currentUser) {
        alert("Log in to like posts.");
        return;
    }

    try {
        const { data: existingLike, error: searchError } =
            await supabaseClient
                .from("post_likes")
                .select("id")
                .eq("post_id", postId)
                .eq("user_id", currentUser.id)
                .maybeSingle();

        if (searchError) throw searchError;

        if (existingLike) {
            const { error } =
                await supabaseClient
                    .from("post_likes")
                    .delete()
                    .eq("id", existingLike.id);

            if (error) throw error;

        } else {
            const { error } =
                await supabaseClient
                    .from("post_likes")
                    .insert({
                        post_id: postId,
                        user_id: currentUser.id
                    });

            if (error) throw error;
        }

        await loadPosts();

    } catch (error) {
        alert("Like failed: " + error.message);
    }
}

/* ================= COMMENTS ================= */

async function addComment(postId, content) {
    if (!currentUser) {
        alert("Log in to comment.");
        return;
    }

    try {
        const { error } =
            await supabaseClient
                .from("post_comments")
                .insert({
                    post_id: postId,
                    user_id: currentUser.id,
                    content
                });

        if (error) throw error;

        await loadPosts();

    } catch (error) {
        alert("Comment failed: " + error.message);
    }
}

/* ================= DELETE POSTS ================= */

async function deletePost(postId) {
    if (!currentUser) return;

    const confirmed =
        confirm("Are you sure you want to delete this post?");

    if (!confirmed) return;

    try {
        const { error } =
            await supabaseClient
                .from("posts")
                .delete()
                .eq("id", postId)
                .eq("user_id", currentUser.id);

        if (error) throw error;

        await loadPosts();

    } catch (error) {
        alert("Delete failed: " + error.message);
    }
}

/* ================= SHARE POSTS ================= */

async function sharePost(postId) {
    const shareURL =
        `${window.location.origin}${window.location.pathname}#post-${postId}`;

    try {
        if (navigator.share) {
            await navigator.share({
                title: "LET'S CONNECT",
                text: "Check out this post!",
                url: shareURL
            });
        } else {
            await navigator.clipboard.writeText(shareURL);

            alert("Post link copied!");
        }
    } catch (error) {
        console.error(error);
    }
}

/* ================= REALTIME ================= */

function setupRealtime() {
    supabaseClient
        .channel("lets-connect-posts")
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "posts"
            },
            () => {
                loadPosts();
            }
        )
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "post_likes"
            },
            () => {
                loadPosts();
            }
        )
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "post_comments"
            },
            () => {
                loadPosts();
            }
        )
        .subscribe();
}

/* ================= SEARCH ================= */

function setupSearch() {
    const searchInput =
        document.getElementById("globalSearch");

    if (!searchInput) return;

    searchInput.addEventListener("input", async () => {
        const query =
            searchInput.value.trim();

        if (!query) {
            await loadPosts();
            return;
        }

        try {
            const { data, error } =
                await supabaseClient
                    .from("posts")
                    .select(`
                        *,
                        profiles:user_id (
                            username,
                            full_name,
                            avatar_url
                        ),
                        post_likes (user_id),
                        post_comments (id)
                    `)
                    .ilike("content", `%${query}%`)
                    .order("created_at", {
                        ascending: false
                    });

            if (error) throw error;

            const postsFeed =
                document.getElementById("postsFeed");

            postsFeed.innerHTML = "";

            data.forEach(post => {
                postsFeed.appendChild(
                    createPostElement(post)
                );
            });

        } catch (error) {
            console.error(error);
        }
    });
}

/* ================= DARK MODE ================= */

function setupDarkMode() {
    const themeButton =
        document.getElementById("themeButton");

    if (!themeButton) return;

    themeButton.addEventListener("click", () => {
        document.body.classList.toggle("dark-mode");

        const isDark =
            document.body.classList.contains("dark-mode");

        localStorage.setItem(
            "letsConnectTheme",
            isDark ? "dark" : "light"
        );
    });

    const savedTheme =
        localStorage.getItem("letsConnectTheme");

    if (savedTheme === "dark") {
        document.body.classList.add("dark-mode");
    }
}

/* ================= POST COMPOSER ================= */

function setupPostComposer() {
    const openButton =
        document.getElementById("openPostComposer");

    const photoButton =
        document.getElementById("addPhotoButton");

    const videoButton =
        document.getElementById("addVideoButton");

    const feelingButton =
        document.getElementById("addFeelingButton");

    if (photoButton) {
        photoButton.addEventListener("click", () => {
            selectMedia("image/*");
        });
    }

    if (videoButton) {
        videoButton.addEventListener("click", () => {
            selectMedia("video/*");
        });
    }

    if (feelingButton) {
        feelingButton.addEventListener("click", () => {
            const input =
                document.querySelector(
                    "#postContent, #postText, textarea"
                );

            if (input) {
                input.value += " 😊";
            }
        });
    }

    if (openButton) {
        openButton.addEventListener("click", () => {
            const content =
                prompt("What's on your mind?");

            if (content === null) return;

            createPost(
                content,
                selectedMedia
            );

            selectedMedia = null;
        });
    }
}

function selectMedia(acceptType) {
    const input =
        document.createElement("input");

    input.type = "file";
    input.accept = acceptType;

    input.onchange = event => {
        const file =
            event.target.files[0];

        if (file) {
            selectedMedia = file;

            alert(
                `Selected: ${file.name}\nIt will upload when you publish your post.`
            );
        }
    };

    input.click();
}

/* ================= NOTIFICATIONS ================= */

function showNotification(message) {
    let notification =
        document.getElementById("lcNotification");

    if (!notification) {
        notification =
            document.createElement("div");

        notification.id = "lcNotification";

        notification.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            padding: 15px 22px;
            background: #1877f2;
            color: white;
            border-radius: 12px;
            z-index: 99999;
            box-shadow: 0 5px 20px rgba(0,0,0,.2);
        `;

        document.body.appendChild(notification);
    }

    notification.textContent = message;
    notification.style.display = "block";

    setTimeout(() => {
        notification.style.display = "none";
    }, 3000);
}

/* ================= EVENT LISTENERS ================= */

function setupEventListeners() {
    setupSearch();
    setupDarkMode();
    setupPostComposer();

    const notificationsButton =
        document.getElementById("notificationsButton");

    if (notificationsButton) {
        notificationsButton.addEventListener(
            "click",
            () => {
                showNotification(
                    "Notifications feature requires the notifications database."
                );
            }
        );
    }
}

/* ================= SECURITY HELPER ================= */

function escapeHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

/* ================= GLOBAL FUNCTIONS ================= */

window.registerUser = registerUser;
window.loginUser = loginUser;
window.logoutUser = logoutUser;
window.createPost = createPost;
window.loadPosts = loadPosts;
window.toggleLike = toggleLike;
window.addComment = addComment;
window.deletePost = deletePost;
window.sharePost = sharePost;
window.showNotification = showNotification;
