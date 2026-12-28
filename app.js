
/* =========================================================
   LET'S CONNECT — SOCIAL MEDIA PLATFORM
   Dark Mode | Posts | Likes | Comments | Search | Sharing
========================================================= */

"use strict";

/* ================= CONFIGURATION ================= */

const LC = {
    postsKey: "letsConnectPosts",
    themeKey: "letsConnectTheme",
    defaultTheme: "light"
};

/* ================= HELPERS ================= */

const $ = (selector, parent = document) =>
    parent.querySelector(selector);

const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function refreshIcons() {
    if (window.lucide) {
        window.lucide.createIcons();
    }
}

function showToast(message) {
    let toast = $("#lcToast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "lcToast";
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2800);
}

function getDateLabel(date) {
    const value = new Date(date);

    if (isNaN(value.getTime())) return "Just now";

    return value.toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

/* ================= DARK MODE ================= */

function initializeTheme() {
    let savedTheme = localStorage.getItem(LC.themeKey);

    if (!savedTheme) {
        savedTheme = LC.defaultTheme;
    }

    applyTheme(savedTheme);

    const themeButton = $("#themeButton");

    if (themeButton) {
        themeButton.addEventListener("click", toggleTheme);
    }
}

function applyTheme(theme) {
    const isDark = theme === "dark";

    document.body.classList.toggle("dark-mode", isDark);

    document.documentElement.setAttribute(
        "data-theme",
        isDark ? "dark" : "light"
    );

    localStorage.setItem(
        LC.themeKey,
        isDark ? "dark" : "light"
    );

    updateThemeButton(isDark);
}

function toggleTheme() {
    const isDark = document.body.classList.contains("dark-mode");

    applyTheme(isDark ? "light" : "dark");

    showToast(
        isDark
            ? "Light mode activated"
            : "Dark mode activated"
    );
}

function updateThemeButton(isDark) {
    const button = $("#themeButton");

    if (!button) return;

    button.innerHTML = isDark
        ? '<i data-lucide="sun"></i>'
        : '<i data-lucide="moon"></i>';

    button.title = isDark
        ? "Switch to light mode"
        : "Switch to dark mode";

    button.setAttribute(
        "aria-label",
        button.title
    );

    refreshIcons();
}

/* ================= POST STORAGE ================= */

function getPosts() {
    try {
        return JSON.parse(
            localStorage.getItem(LC.postsKey) || "[]"
        );
    } catch {
        return [];
    }
}

function savePosts(posts) {
    try {
        localStorage.setItem(
            LC.postsKey,
            JSON.stringify(posts)
        );

        return true;
    } catch (error) {
        console.error(error);

        showToast("Could not save posts.");

        return false;
    }
}

/* ================= POST COMPOSER ================= */

let selectedFile = null;
let selectedFileURL = null;

function initializePostComposer() {
    $("#openPostComposer")?.addEventListener(
        "click",
        openComposer
    );

    $("#addPhotoButton")?.addEventListener(
        "click",
        () => openComposer("image")
    );

    $("#addVideoButton")?.addEventListener(
        "click",
        () => openComposer("video")
    );

    $("#addFeelingButton")?.addEventListener(
        "click",
        () => {
            openComposer();

            const text = $("#lcPostText");

            if (text) {
                text.value = "I'm feeling 😊 ";
                text.focus();
            }
        }
    );
}

function createComposer() {
    if ($("#lcComposerModal")) return;

    const modal = document.createElement("div");

    modal.id = "lcComposerModal";
    modal.className = "lc-composer-modal";

    modal.innerHTML = `
        <div class="lc-composer-overlay"></div>

        <div class="lc-composer-box">

            <div class="lc-composer-header">
                <h2>Create Post</h2>

                <button id="lcCloseComposer" type="button">
                    <i data-lucide="x"></i>
                </button>
            </div>

            <textarea
                id="lcPostText"
                placeholder="What's on your mind?"
                maxlength="5000"></textarea>

            <div id="lcMediaPreview"></div>

            <div class="lc-composer-actions">

                <button id="lcSelectImage" type="button">
                    <i data-lucide="image"></i>
                    Photo
                </button>

                <button id="lcSelectVideo" type="button">
                    <i data-lucide="video"></i>
                    Video
                </button>

            </div>

            <button
                id="lcPublishPost"
                class="lc-publish-button"
                type="button">
                Publish Post
            </button>

            <p id="lcPostError"></p>

        </div>
    `;

    document.body.appendChild(modal);

    $("#lcCloseComposer").addEventListener(
        "click",
        closeComposer
    );

    $(".lc-composer-overlay").addEventListener(
        "click",
        closeComposer
    );

    $("#lcSelectImage").addEventListener(
        "click",
        () => selectMedia("image")
    );

    $("#lcSelectVideo").addEventListener(
        "click",
        () => selectMedia("video")
    );

    $("#lcPublishPost").addEventListener(
        "click",
        publishPost
    );

    refreshIcons();
}

function openComposer(mediaType = null) {
    createComposer();

    $("#lcComposerModal").classList.add("show");

    document.body.style.overflow = "hidden";

    $("#lcPostText").value = "";
    $("#lcMediaPreview").innerHTML = "";
    $("#lcPostError").textContent = "";

    selectedFile = null;

    if (selectedFileURL) {
        URL.revokeObjectURL(selectedFileURL);
        selectedFileURL = null;
    }

    $("#lcPostText").focus();

    if (mediaType) {
        selectMedia(mediaType);
    }
}

function closeComposer() {
    $("#lcComposerModal")?.classList.remove("show");

    document.body.style.overflow = "";

    if (selectedFileURL) {
        URL.revokeObjectURL(selectedFileURL);
        selectedFileURL = null;
    }

    selectedFile = null;
}

/* ================= MEDIA SELECTION ================= */

function selectMedia(type) {
    const input = document.createElement("input");

    input.type = "file";

    input.accept = type === "image"
        ? "image/*"
        : "video/*";

    input.addEventListener("change", event => {
        const file = event.target.files[0];

        if (!file) return;

        if (!file.type.startsWith(type + "/")) {
            $("#lcPostError").textContent =
                "Please select a valid file.";

            return;
        }

        if (file.size > 100 * 1024 * 1024) {
            $("#lcPostError").textContent =
                "Maximum file size is 100 MB.";

            return;
        }

        if (selectedFileURL) {
            URL.revokeObjectURL(selectedFileURL);
        }

        selectedFile = file;

        selectedFileURL = URL.createObjectURL(file);

        renderMediaPreview(type);
    });

    input.click();
}

function renderMediaPreview(type) {
    const preview = $("#lcMediaPreview");

    if (!preview || !selectedFileURL) return;

    preview.innerHTML = type === "image"
        ? `<img src="${selectedFileURL}" alt="Image preview">`
        : `<video src="${selectedFileURL}" controls></video>`;

    preview.innerHTML += `
        <button id="lcRemoveMedia" type="button">
            Remove media
        </button>
    `;

    $("#lcRemoveMedia").addEventListener(
        "click",
        () => {
            if (selectedFileURL) {
                URL.revokeObjectURL(selectedFileURL);
            }

            selectedFile = null;
            selectedFileURL = null;

            preview.innerHTML = "";
        }
    );
}

/* ================= PUBLISH POST ================= */

function publishPost() {
    const text = $("#lcPostText").value.trim();

    if (!text && !selectedFile) {
        $("#lcPostError").textContent =
            "Write something or add media first.";

        return;
    }

    const post = {
        id: crypto.randomUUID(),
        author: "You",
        username: "@you",
        text: text,
        mediaType: selectedFile
            ? selectedFile.type.startsWith("image/")
                ? "image"
                : "video"
            : null,
        mediaURL: selectedFileURL,
        createdAt: new Date().toISOString(),
        likes: [],
        comments: []
    };

    const posts = getPosts();

    /*
       Media previews use temporary browser URLs.
       Permanent cross-device media requires Supabase Storage.
    */

    const savedPost = {
        ...post,
        mediaURL: null
    };

    posts.unshift(savedPost);

    if (!savePosts(posts)) return;

    addPostToFeed(post);

    closeComposer();

    showToast("Your post has been published.");
}

/* ================= POST RENDERING ================= */

function createPost(post) {
    const card = document.createElement("article");

    card.className = "post-card";

    card.dataset.postId = post.id;

    card.dataset.searchText = (
        post.text + " " + post.author
    ).toLowerCase();

    const likes = Array.isArray(post.likes)
        ? post.likes.length
        : Number(post.likes || 0);

    const comments = Array.isArray(post.comments)
        ? post.comments
        : [];

    let media = "";

    if (post.mediaURL && post.mediaType === "image") {
        media = `
            <div class="post-media">
                <img src="${post.mediaURL}" alt="Post image">
            </div>
        `;
    }

    if (post.mediaURL && post.mediaType === "video") {
        media = `
            <div class="post-media">
                <video controls>
                    <source src="${post.mediaURL}">
                </video>
            </div>
        `;
    }

    card.innerHTML = `
        <div class="post-header">

            <div class="post-user">
                <div class="post-avatar">
                    <i data-lucide="user-round"></i>
                </div>

                <div>
                    <h4>${escapeHTML(post.author || "Member")}</h4>

                    <p>
                        ${escapeHTML(post.username || "")}
                        ·
                        ${escapeHTML(getDateLabel(post.createdAt))}
                    </p>
                </div>
            </div>

            <button class="post-menu-button" type="button">
                <i data-lucide="more-horizontal"></i>
            </button>

        </div>

        <div class="post-content">
            ${escapeHTML(post.text || "").replace(/\n/g, "<br>")}
        </div>

        ${media}

        <div class="post-stats">
            <span class="lc-like-count">${likes} likes</span>
            <span class="lc-comment-count">${comments.length} comments</span>
        </div>

        <div class="post-actions">

            <button class="post-action lc-like-button" type="button">
                <i data-lucide="heart"></i>
                <span>Like</span>
            </button>

            <button class="post-action lc-comment-button" type="button">
                <i data-lucide="message-circle"></i>
                <span>Comment</span>
            </button>

            <button class="post-action lc-share-button" type="button">
                <i data-lucide="share-2"></i>
                <span>Share</span>
            </button>

        </div>

        <div class="lc-comments"></div>

    `;

    initializePostActions(card, post);

    return card;
}

function addPostToFeed(post) {
    const feed = $("#postsFeed");

    if (!feed) return;

    const card = createPost(post);

    feed.prepend(card);

    refreshIcons();
}

function loadSavedPosts() {
    const feed = $("#postsFeed");

    if (!feed) return;

    const posts = getPosts();

    posts.forEach(post => {
        feed.appendChild(createPost(post));
    });

    refreshIcons();
}

/* ================= LIKE COMMENT SHARE ================= */

function initializePostActions(card, post) {
    const likeButton = $(".lc-like-button", card);
    const commentButton = $(".lc-comment-button", card);
    const shareButton = $(".lc-share-button", card);

    let liked = false;

    likeButton.addEventListener("click", () => {
        liked = !liked;

        likeButton.classList.toggle("liked", liked);

        const count = $(".lc-like-count", card);

        let current = parseInt(count.textContent, 10) || 0;

        current = liked
            ? current + 1
            : Math.max(0, current - 1);

        count.textContent = current + " likes";

        $("span", likeButton).textContent =
            liked ? "Liked" : "Like";

        showToast(liked ? "You liked this post." : "Like removed.");
    });

    commentButton.addEventListener("click", () => {
        const input = document.createElement("input");

        input.placeholder = "Write a comment...";
        input.className = "lc-comment-input";

        const submit = document.createElement("button");

        submit.textContent = "Send";
        submit.className = "lc-comment-submit";

        const form = document.createElement("form");

        form.className = "lc-comment-form";

        form.append(input, submit);

        $(".lc-comments", card).appendChild(form);

        input.focus();

        form.addEventListener("submit", event => {
            event.preventDefault();

            const value = input.value.trim();

            if (!value) return;

            const comment = document.createElement("div");

            comment.className = "lc-comment-item";

            comment.innerHTML = `
                <strong>You</strong>
                <p>${escapeHTML(value)}</p>
            `;

            $(".lc-comments", card).appendChild(comment);

            const count = $(".lc-comment-count", card);

            let current = parseInt(count.textContent, 10) || 0;

            count.textContent = (current + 1) + " comments";

            form.remove();

            showToast("Comment added.");
        });
    });

    shareButton.addEventListener("click", async () => {
        try {
            if (navigator.share) {
                await navigator.share({
                    title: "LET'S CONNECT",
                    text: post.text || "Check out this post!",
                    url: location.href
                });
            } else {
                await navigator.clipboard.writeText(location.href);

                showToast("Link copied.");
            }
        } catch (error) {
            if (error.name !== "AbortError") {
                showToast("Unable to share.");
            }
        }
    });
}

/* ================= SEARCH ================= */

function initializeSearch() {
    const search = $("#globalSearch");

    if (!search) return;

    search.addEventListener("input", () => {
        const query = search.value.toLowerCase().trim();

        $$(".post-card").forEach(card => {
            const text = card.dataset.searchText || "";

            card.style.display = text.includes(query)
                ? ""
                : "none";
        });
    });
}

/* ================= FEED FILTERS ================= */

function initializeFeedFilters() {
    $$(".feed-filter").forEach(button => {
        button.addEventListener("click", () => {
            $$(".feed-filter").forEach(item => {
                item.classList.remove("active");
            });

            button.classList.add("active");

            showToast(
                button.textContent.trim() + " feed selected."
            );
        });
    });
}

/* ================= NOTIFICATIONS ================= */

function initializeNotifications() {
    $("#notificationsButton")?.addEventListener(
        "click",
        () => {
            showToast("You're all caught up!");
        }
    );
}

/* ================= STORIES ================= */

function initializeStories() {
    $$(".story-card").forEach(story => {
        story.addEventListener("click", () => {
            showToast("Story viewer opened.");
        });
    });
}

/* ================= INITIALIZATION ================= */

function initializeApp() {
    initializeTheme();

    initializePostComposer();

    loadSavedPosts();

    initializeSearch();

    initializeFeedFilters();

    initializeNotifications();

    initializeStories();

    refreshIcons();

    console.log("LET'S CONNECT application initialized.");
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeApp
    );
} else {
    initializeApp();
}
