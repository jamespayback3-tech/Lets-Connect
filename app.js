
/* =========================================================
   LET'S CONNECT — app.js
   Supabase Social Media Application
   Authentication, Profiles, Posts, Stories and Following
   ========================================================= */

import { createClient } from
"https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

/* =========================================================
   SUPABASE CONFIGURATION
   ========================================================= */

const SUPABASE_URL =
    "https://ljmwecbdggvhmtvnntcn.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_UfH5jyENBj3HrcVz8Kl2MQ_tduXEJ2U";

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

/* =========================================================
   GLOBAL VARIABLES
   ========================================================= */

let currentUser = null;
let currentProfile = null;
let viewingProfile = null;

let storyDraftFile = null;
let storyDraftObjectURL = null;
let activeStoryViewer = null;

let activeProfileTab = "posts";

const DEFAULT_PROFILE_AVATAR =
    "https://placehold.co/150x150/ece4ff/7542d8?text=LC";

const DEFAULT_COVER =
    "https://placehold.co/1200x350/7542d8/ffffff?text=LET%27S+CONNECT";

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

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

function getUsername() {
    return currentProfile?.username || "member";
}

function getProfileURL(username) {
    return `profile.html?username=${encodeURIComponent(username)}`;
}

function getOwnProfileURL() {
    if (currentProfile?.username) {
        return getProfileURL(currentProfile.username);
    }

    if (currentUser?.id) {
        return `profile.html?id=${encodeURIComponent(currentUser.id)}`;
    }

    return "login.html";
}

function formatDate(date) {
    if (!date) return "";

    const parsed = new Date(date);

    return Number.isNaN(parsed.getTime())
        ? ""
        : parsed.toLocaleString();
}

function isImage(file) {
    return file?.type?.startsWith("image/");
}

function isVideo(file) {
    return file?.type?.startsWith("video/");
}

function firstElement(...selectors) {
    for (const selector of selectors) {
        const element = $(selector);
        if (element) return element;
    }

    return null;
}

function setImage(element, url, alt = "") {
    if (!element) return;

    if (element.tagName === "IMG") {
        element.src = url;
        element.alt = alt;
        return;
    }

    const image = document.createElement("img");
    image.src = url;
    image.alt = alt;
    image.className = "current-avatar";

    element.replaceChildren(image);
}

async function uploadFile(bucket, file, folder, maxSizeMB = 5) {
    if (!file) return null;

    if (!isImage(file) && !isVideo(file)) {
        throw new Error("Unsupported file type.");
    }

    if (file.size > maxSizeMB * 1024 * 1024) {
        throw new Error(`File must be smaller than ${maxSizeMB} MB.`);
    }

    const extension = (file.name.split(".").pop() || "bin")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

    const path =
        `${folder}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

    const { error } = await supabase.storage
        .from(bucket)
        .upload(path, file, {
            upsert: false,
            contentType: file.type
        });

    if (error) throw error;

    const { data } = supabase.storage
        .from(bucket)
        .getPublicUrl(path);

    return data.publicUrl;
}

/* =========================================================
   MY PROFILE NAVIGATION
   ========================================================= */

/* =========================================================
   NOTIFICATIONS
   ========================================================= */

async function loadNotifications() {
    if (!currentUser) return;

    const { data, error } = await supabase
        .from("notifications")
        .select(`
            id,
            actor_id,
            type,
            message,
            post_id,
            is_read,
            created_at
        `)
        .eq("recipient_id", currentUser.id)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Notifications error:", error);
        return;
    }

    const list = document.getElementById("notificationsList");

    if (!list) return;

    if (!data || data.length === 0) {
        list.innerHTML = `
            <div class="notifications-empty-state">
                <i data-lucide="bell"></i>
                <p>You're all caught up.</p>
            </div>
        `;
        return;
    }

    list.innerHTML = data.map(notification => `
        <div class="notification-item ${notification.is_read ? "" : "unread"}"
             data-id="${notification.id}">
            <p>${escapeHTML(notification.message)}</p>
            <small>${formatDate(notification.created_at)}</small>
        </div>
    `).join("");

    if (window.lucide) {
        lucide.createIcons();
    }
}

async function markNotificationAsRead(notificationId) {
    if (!currentUser) return;

    const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notificationId)
        .eq("recipient_id", currentUser.id);

    if (error) {
        console.error("Unable to mark notification as read:", error);
        return;
    }

    await loadNotifications();
}

async function createNotification(recipientId, type, message, postId = null) {
    if (!currentUser || !recipientId) return;

    if (recipientId === currentUser.id) return;

    const { error } = await supabase
        .from("notifications")
        .insert({
            recipient_id: recipientId,
            actor_id: currentUser.id,
            type,
            message,
            post_id: postId
        });

    if (error) {
        console.error("Notification creation failed:", error);
    }
}

async function createNotification(recipientId, type, message, postId = null) {
    if (!currentUser || !recipientId || recipientId === currentUser.id) {
        return;
    }

    const { error } = await supabase
        .from("notifications")
        .insert({
            recipient_id: recipientId,
            actor_id: currentUser.id,
            type,
            message,
            post_id: postId
        });

    if (error) {
        console.error("Notification error:", error);
    }
}

function updateNotificationBadges(count = 0) {
    const elements = [
        document.querySelector("#notificationBadge"),
        document.querySelector("#mobileNotificationBadge")
    ];

    elements.forEach(element => {
        if (!element) return;

        element.textContent = count > 99 ? "99+" : count;
        element.style.display = count > 0 ? "inline-flex" : "none";
    });
}

async function loadNotifications() {
    const list = document.querySelector("#notificationsList");

    if (!currentUser) return;

    const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("recipient_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(40);

    if (error) {
        console.error("Notification loading error:", error);
        if (list) list.innerHTML = "<p>Unable to load notifications.</p>";
        return;
    }

    const notifications = data || [];

    updateNotificationBadges(
        notifications.filter(item => !item.is_read).length
    );

    if (!list) return;

    if (!notifications.length) {
        list.innerHTML = `
            <div class="notifications-empty-state">
                <i data-lucide="bell"></i>
                <p>You're all caught up.</p>
            </div>
        `;
        return;
    }

    const actorIds = [...new Set(
        notifications.map(item => item.actor_id).filter(Boolean)
    )];

    let profiles = [];

    if (actorIds.length) {
        const result = await supabase
            .from("profiles")
            .select("id,username,full_name,avatar_url")
            .in("id", actorIds);

        if (!result.error) {
            profiles = result.data || [];
        }
    }

    list.innerHTML = notifications.map(item => {
        const actor = profiles.find(p => p.id === item.actor_id);

        const name = actor?.full_name || actor?.username || "Someone";
        const avatar = actor?.avatar_url || DEFAULT_PROFILE_AVATAR;

        const profileURL = actor?.username
            ? getProfileURL(actor.username)
            : "#";

        const target = item.post_id
            ? `index.html#post-${item.post_id}`
            : profileURL;

        const icon = item.type === "like"
            ? "heart"
            : item.type === "comment"
                ? "message-circle"
                : "user-plus";

        return `
            <a href="${escapeHTML(target)}"
               class="notification-item ${item.is_read ? "" : "unread"}"
               data-notification-id="${escapeHTML(item.id)}">

                <img class="notification-avatar"
                     src="${escapeHTML(avatar)}"
                     alt="">

                <span class="notification-icon">
                    <i data-lucide="${icon}"></i>
                </span>

                <span class="notification-copy">
                    <strong>${escapeHTML(name)}</strong>
                    <span>${escapeHTML(item.message)}</span>
                    <small>${escapeHTML(formatDate(item.created_at))}</small>
                </span>
            </a>
        `;
    }).join("");

    if (window.lucide?.createIcons) {
        window.lucide.createIcons();
    }
}

async function markNotificationRead(id) {
    if (!currentUser || !id) return;

    const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", id)
        .eq("recipient_id", currentUser.id);

    if (error) {
        console.error("Mark notification read error:", error);
    }
}

async function markAllNotificationsRead() {
    if (!currentUser) return;

    const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("recipient_id", currentUser.id)
        .eq("is_read", false);

    if (error) {
        showMessage(error.message);
        return;
    }

    await loadNotifications();
}

function openNotifications() {
    const modal = document.querySelector("#notificationsModal");

    if (!modal) return;

    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");

    loadNotifications();
}

function closeNotifications() {
    const modal = document.querySelector("#notificationsModal");

    if (!modal) return;

    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
}

function bindNotificationEvents() {
    [
        "#openNotificationsButton",
        "#mobileNotificationsButton"
    ].forEach(selector => {
        const button = document.querySelector(selector);

        if (!button || button.dataset.notificationsBound) return;

        button.dataset.notificationsBound = "true";

        button.addEventListener("click", event => {
            event.preventDefault();
            openNotifications();
        });
    });

    document.querySelector("#closeNotificationsButton")
        ?.addEventListener("click", closeNotifications);

    document.querySelector("#notificationsModal")
        ?.addEventListener("click", event => {
            if (event.target.id === "notificationsModal") {
                closeNotifications();
            }
        });

    document.querySelector("#notificationsList")
        ?.addEventListener("click", async event => {
            const item = event.target.closest("[data-notification-id]");

            if (!item) return;

            event.preventDefault();

            const destination = item.getAttribute("href");

            await markNotificationRead(item.dataset.notificationId);
            await loadNotifications();

            closeNotifications();

            if (destination && destination !== "#") {
                window.location.href = destination;
            }
        });

    document.querySelector("#markAllNotificationsReadButton")
        ?.addEventListener("click", markAllNotificationsRead);
}

async function openMyProfile(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    if (!currentUser) {
        window.location.href = "login.html";
        return;
    }

    try {
        // Use the already loaded profile when available.
        if (currentProfile?.username) {
            window.location.href =
                getProfileURL(currentProfile.username);
            return;
        }

        // Otherwise retrieve the current user's profile.
        const { data: profile, error } = await supabase
            .from("profiles")
            .select("username")
            .eq("id", currentUser.id)
            .maybeSingle();

        if (error) {
            console.error("Profile navigation error:", error);
            showMessage("Unable to open your profile: " + error.message);
            return;
        }

        if (profile?.username) {
            currentProfile = {
                ...currentProfile,
                ...profile
            };

            window.location.href =
                getProfileURL(profile.username);
        } else {
            window.location.href =
                `profile.html?id=${encodeURIComponent(currentUser.id)}`;
        }

    } catch (error) {
        console.error("Could not open profile:", error);
        showMessage("Something went wrong while opening your profile.");
    }
}

function bindMyProfileNavigation() {
    const selectors = [
        "#myProfileLink",
        "#headerProfileButton",
        "#mobileProfileButton",
        "#sidebarProfileLink",
        "#sidebarMyProfileLink",
        "#lcBottomProfileLink"
    ];

    selectors.forEach(selector => {
        const element = $(selector);

        if (!element || element.dataset.lcProfileBound === "true") {
            return;
        }

        element.dataset.lcProfileBound = "true";

        if ("href" in element) {
            element.href = getOwnProfileURL();
        }

        element.addEventListener("click", openMyProfile);
    });

    // Also support profile buttons created by the HTML.
    $$(".view-profile-btn").forEach(element => {
        if (element.dataset.lcProfileBound === "true") return;

        element.dataset.lcProfileBound = "true";
        element.addEventListener("click", openMyProfile);
    });
}

/* =========================================================
   PROFILE NAVIGATION DISPLAY
   ========================================================= */

function setProfileNavigation(profile = null) {
    const isLoggedIn = Boolean(currentUser);

    const username = profile?.username || "";
    const fullName =
        profile?.full_name || username || "Member";

    const avatarURL =
        profile?.avatar_url || DEFAULT_PROFILE_AVATAR;

    const profileURL =
        isLoggedIn ? getOwnProfileURL() : "login.html";

    const sidebarAvatar = firstElement(
        "#sidebarAvatar",
        "#sidebarProfileAvatar"
    );

    const sidebarUsername = firstElement(
        "#sidebarUsername",
        "#sidebarProfileName"
    );

    const sidebarHandle = firstElement(
        "#sidebarHandle",
        "#sidebarProfileUsername"
    );

    setImage(sidebarAvatar, avatarURL, fullName);

    if (sidebarUsername) {
        sidebarUsername.textContent =
            isLoggedIn ? fullName : "Welcome";
    }

    if (sidebarHandle) {
        sidebarHandle.textContent =
            isLoggedIn && username
                ? `@${username}`
                : "Log in to continue";
    }

    const headerProfileButton = firstElement(
        "#headerProfileButton",
        "#navProfileLink"
    );

    if (headerProfileButton) {
        if ("href" in headerProfileButton) {
            headerProfileButton.href = profileURL;
        }

        headerProfileButton.title = isLoggedIn
            ? `View @${username} profile`
            : "Log in to view your profile";
    }

    const headerAvatar = $("#navProfileAvatar");

    if (headerAvatar) {
        headerAvatar.src = avatarURL;
        headerAvatar.alt = fullName;
    }

    const headerUsername = $("#navProfileUsername");

    if (headerUsername) {
        headerUsername.textContent =
            isLoggedIn ? `@${username}` : "Profile";
    }

    const sidebarLink = firstElement(
        "#sidebarProfileLink",
        "#myProfileLink",
        "#sidebarMyProfileLink"
    );

    if (sidebarLink && "href" in sidebarLink) {
        sidebarLink.href = profileURL;
    }

    const mobileLink = firstElement(
        "#lcBottomProfileLink",
        "#mobileProfileButton"
    );

    if (mobileLink && "href" in mobileLink) {
        mobileLink.href = profileURL;
    }

    const mobileAvatar = $("#lcBottomProfileAvatar");

    if (mobileAvatar) {
        mobileAvatar.src = avatarURL;
        mobileAvatar.alt = fullName;
    }

    const loginLink = $("#loginLink");
    const registerLink = $("#registerLink");

    if (loginLink) {
        loginLink.style.display = isLoggedIn ? "none" : "";
    }

    if (registerLink) {
        registerLink.style.display = isLoggedIn ? "none" : "";
    }

    const headerLoginButton = $("#headerLoginButton");
    const headerSignupButton = $("#headerSignupButton");

    if (headerLoginButton) {
        headerLoginButton.style.display = isLoggedIn ? "none" : "";
    }

    if (headerSignupButton) {
        headerSignupButton.style.display = isLoggedIn ? "none" : "";
    }

    $$(".current-username").forEach(element => {
        element.textContent = isLoggedIn ? `@${username}` : "";
    });

    $$(".current-fullname").forEach(element => {
        element.textContent = isLoggedIn ? fullName : "Welcome";
    });

    $$(".current-avatar").forEach(element => {
        if (element.tagName === "IMG") {
            element.src = avatarURL;
            element.alt = fullName;
        }
    });

    // Bind navigation after profile information has been updated.
    bindMyProfileNavigation();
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

    await initializeProfilePage();

    supabase.auth.onAuthStateChange((event, session) => {
        currentUser = session?.user || null;

        setTimeout(async () => {
            if (currentUser) {
                await loadProfile();
                await loadFeed();
                await loadStories();
                await initializeProfilePage();
            } else {
                currentProfile = null;
                viewingProfile = null;

                setProfileNavigation(null);
                await loadStories();
            }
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
    viewingProfile = null;

    setProfileNavigation(null);

    window.location.href = "login.html";
}

/* =========================================================
   LOAD CURRENT USER PROFILE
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

    if (!data) {
        console.warn(
            "No profile row found for authenticated user:",
            currentUser.id
        );

        currentProfile = null;
        setProfileNavigation(null);
        return;
    }

    currentProfile = data;

    console.log("LET'S CONNECT profile loaded:", {
        username: data.username,
        full_name: data.full_name,
        avatar_url: data.avatar_url
    });

    setProfileNavigation(data);
}

/* =========================================================
   UPDATE PROFILE
   ========================================================= */

async function updateProfile(fields = {}) {
    if (!requireLogin()) return false;

    const updateData = {
        updated_at: new Date().toISOString()
    };

    if (fields.username !== undefined) {
        const username = String(fields.username || "")
            .trim()
            .toLowerCase();

        if (!/^[a-z0-9._]{3,30}$/.test(username)) {
            showMessage(
                "Username must be 3–30 characters and contain only letters, numbers, dots or underscores."
            );
            return false;
        }

        updateData.username = username;
    }

    if (fields.full_name !== undefined) {
        updateData.full_name = String(fields.full_name || "").trim();
    }

    if (fields.bio !== undefined) {
        updateData.bio = String(fields.bio || "").trim();
    }

    if (fields.location !== undefined) {
        updateData.location = String(fields.location || "").trim();
    }

    if (fields.avatar_url !== undefined) {
        updateData.avatar_url = fields.avatar_url;
    }

    if (fields.cover_url !== undefined) {
        updateData.cover_url = fields.cover_url;
    }

    if (fields.is_private !== undefined) {
        updateData.is_private = Boolean(fields.is_private);
    }

    const { data, error } = await supabase
        .from("profiles")
        .update(updateData)
        .eq("id", currentUser.id)
        .select()
        .maybeSingle();

    if (error) {
        showMessage("Profile update failed: " + error.message);
        return false;
    }

    if (!data) {
        showMessage(
            "Profile was not updated. Check your profiles table permissions."
        );
        return false;
    }

    currentProfile = data;
    setProfileNavigation(data);

    showMessage("Profile updated successfully!");

    await initializeProfilePage();

    return true;
}

/* =========================================================
   PROFILE PHOTO AND COVER UPLOADS
   ========================================================= */

async function uploadProfilePhoto(file) {
    if (!requireLogin() || !file) return;

    if (!isImage(file)) {
        showMessage("Please select an image.");
        return;
    }

    try {
        const url = await uploadFile(
            "avatars",
            file,
            currentUser.id,
            5
        );

        await updateProfile({ avatar_url: url });
    } catch (error) {
        showMessage("Profile photo upload failed: " + error.message);
    }
}

async function uploadCoverPhoto(file) {
    if (!requireLogin() || !file) return;

    if (!isImage(file)) {
        showMessage("Please select an image.");
        return;
    }

    try {
        const url = await uploadFile(
            "covers",
            file,
            currentUser.id,
            5
        );

        await updateProfile({ cover_url: url });
    } catch (error) {
        showMessage("Cover photo upload failed: " + error.message);
    }
}

/* =========================================================
   VIEW ANY USER PROFILE
   ========================================================= */

async function getProfileByUsername(username) {
    if (!username) return null;

    const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .ilike("username", username)
        .maybeSingle();

    if (error) {
        console.error("Profile lookup error:", error);
        return null;
    }

    return data;
}

async function getProfileById(userId) {
    if (!userId) return null;

    const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

    if (error) {
        console.error("Profile ID lookup error:", error);
        return null;
    }

    return data;
}

async function getFollowCounts(userId) {
    const [followersResult, followingResult] = await Promise.all([
        supabase
            .from("followers")
            .select("id", { count: "exact", head: true })
            .eq("following_id", userId)
            .eq("status", "accepted"),

        supabase
            .from("followers")
            .select("id", { count: "exact", head: true })
            .eq("follower_id", userId)
            .eq("status", "accepted")
    ]);

    if (followersResult.error) {
        console.error("Followers count error:", followersResult.error);
    }

    if (followingResult.error) {
        console.error("Following count error:", followingResult.error);
    }

    return {
        followers: followersResult.count || 0,
        following: followingResult.count || 0
    };
}

async function getUserPostCount(userId) {
    const { count, error } = await supabase
        .from("posts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

    if (error) {
        console.error("Post count error:", error);
        return 0;
    }

    return count || 0;
}

/* =========================================================
   FOLLOW / UNFOLLOW
   ========================================================= */

async function getFollowRelationship(userId) {
    if (!currentUser || !userId || currentUser.id === userId) {
        return null;
    }

    const { data, error } = await supabase
        .from("followers")
        .select("id,status")
        .eq("follower_id", currentUser.id)
        .eq("following_id", userId)
        .maybeSingle();

    if (error) {
        console.error("Follow relationship error:", error);
        return null;
    }

    return data;
}

async function followUser(userId) {
    if (!requireLogin()) return;

    if (userId === currentUser.id) {
        showMessage("You cannot follow yourself.");
        return;
    }

    const existing = await getFollowRelationship(userId);

    if (existing) {
        showMessage(
            existing.status === "pending"
                ? "Your follow request is already pending."
                : "You are already following this user."
        );
        return;
    }

    const { data, error } = await supabase
        .from("followers")
        .insert({
            follower_id: currentUser.id,
            following_id: userId
        })
        .select("id,status")
        .single();

    if (error) {
        showMessage("Follow failed: " + error.message);
        console.error("Follow error:", error);
        return;
    }

    const isPending = data?.status === "pending";

    await createNotification(
        userId,
        "follow",
        isPending
            ? "Someone sent you a follow request."
            : "Someone started following you."
    );

    showMessage(
        isPending
            ? "Follow request sent successfully!"
            : "You are now following this user!"
    );

    await initializeProfilePage();
}

    if (userId === currentUser.id) {
        showMessage("You cannot follow yourself.");
        return;
    }

    const existing = await getFollowRelationship(userId);

    if (existing) {
        showMessage(
            existing.status === "pending"
                ? "Your follow request is already pending."
                : "You are already following this user."
        );
        return;
    }

    const { error } = await supabase
        .from("followers")
        .insert({
            follower_id: currentUser.id,
            following_id: userId
        });

    if (error) {
        showMessage("Follow failed: " + error.message);
        return;
    }

    await initializeProfilePage();
}

async function unfollowUser(userId) {
    if (!requireLogin()) return;

    const { error } = await supabase
        .from("followers")
        .delete()
        .eq("follower_id", currentUser.id)
        .eq("following_id", userId);

    if (error) {
        showMessage("Unable to unfollow: " + error.message);
        return;
    }

    await initializeProfilePage();
}

async function toggleFollow(userId) {
    if (!requireLogin()) return;

    const relationship = await getFollowRelationship(userId);

    if (relationship) {
        const message = relationship.status === "pending"
            ? "Cancel your follow request?"
            : "Unfollow this user?";

        if (confirm(message)) {
            await unfollowUser(userId);
        }

        return;
    }

    await followUser(userId);
}

/* =========================================================
   FOLLOW REQUESTS
   ========================================================= */

async function loadFollowRequests() {
    if (!requireLogin()) return [];

    const { data, error } = await supabase
        .from("followers")
        .select(`
            id,
            follower_id,
            status,
            created_at,
            profiles!followers_follower_id_fkey(
                id,
                username,
                full_name,
                avatar_url
            )
        `)
        .eq("following_id", currentUser.id)
        .eq("status", "pending")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Follow requests error:", error);
        return [];
    }

    return data || [];
}

async function approveFollowRequest(requestId) {
    if (!requireLogin()) return;

    const { error } = await supabase
        .from("followers")
        .update({ status: "accepted" })
        .eq("id", requestId)
        .eq("following_id", currentUser.id)
        .eq("status", "pending");

    if (error) {
        showMessage("Could not approve request: " + error.message);
        return;
    }

    showMessage("Follow request approved.");

    await initializeProfilePage();
}

async function rejectFollowRequest(requestId) {
    if (!requireLogin()) return;

    const { error } = await supabase
        .from("followers")
        .delete()
        .eq("id", requestId)
        .eq("following_id", currentUser.id)
        .eq("status", "pending");

    if (error) {
        showMessage("Could not reject request: " + error.message);
        return;
    }

    await displayFollowRequests();
}

async function displayFollowRequests() {
    const container = $("#followRequests");

    if (!container || !currentUser) return;

    const requests = await loadFollowRequests();

    if (!requests.length) {
        container.innerHTML = "<p>No pending follow requests.</p>";
        return;
    }

    container.innerHTML = requests.map(request => {
        const person = request.profiles || {};

        return `
            <div class="follow-request" style="
                display:flex;
                align-items:center;
                gap:12px;
                padding:12px;
                border-bottom:1px solid #eee;
            ">
                <img
                    src="${escapeHTML(person.avatar_url || DEFAULT_PROFILE_AVATAR)}"
                    alt=""
                    style="width:45px;height:45px;border-radius:50%;object-fit:cover;"
                >

                <div style="flex:1;">
                    <strong>@${escapeHTML(person.username || "member")}</strong>
                    <small style="display:block;">
                        ${escapeHTML(person.full_name || "")}
                    </small>
                </div>

                <button type="button"
                    data-approve-request="${escapeHTML(request.id)}">
                    Accept
                </button>

                <button type="button"
                    data-reject-request="${escapeHTML(request.id)}">
                    Decline
                </button>
            </div>
        `;
    }).join("");

    $$("[data-approve-request]").forEach(button => {
        button.onclick = () =>
            approveFollowRequest(button.dataset.approveRequest);
    });

    $$("[data-reject-request]").forEach(button => {
        button.onclick = () =>
            rejectFollowRequest(button.dataset.rejectRequest);
    });
}

/* =========================================================
   PROFILE PAGE
   ========================================================= */

function ensureProfilePage() {
    let container = $("#lcProfilePage");

    if (container) return container;

    const existing = $("#profilePageContent") || $("#profilePage");

    if (existing) {
        existing.id = "lcProfilePage";
        return existing;
    }

    if (!window.location.pathname.endsWith("profile.html")) {
        return null;
    }

    container = document.createElement("main");
    container.id = "lcProfilePage";
    container.style.cssText =
        "max-width:1000px;margin:30px auto;padding:16px;";

    document.body.appendChild(container);

    return container;
}

async function initializeProfilePage() {
    const container = ensureProfilePage();

    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const requestedUsername = params.get("username");
    const requestedId = params.get("id");

    if (requestedUsername) {
        viewingProfile = await getProfileByUsername(requestedUsername);
    } else if (requestedId) {
        viewingProfile = await getProfileById(requestedId);
    } else if (currentProfile) {
        viewingProfile = currentProfile;
    } else if (currentUser) {
        viewingProfile = await getProfileById(currentUser.id);
    } else {
        container.innerHTML = `
            <p>Please log in to view your profile.</p>
            <a href="login.html">Log in</a>
        `;
        return;
    }

    if (!viewingProfile) {
        container.innerHTML = `
            <h2>Profile not found</h2>
            <p>This account may no longer exist.</p>
            <a href="index.html">Return home</a>
        `;
        return;
    }

    const isOwner = currentUser?.id === viewingProfile.id;

    const relationship = isOwner
        ? null
        : await getFollowRelationship(viewingProfile.id);

    const counts = await getFollowCounts(viewingProfile.id);
    const postCount = await getUserPostCount(viewingProfile.id);

    const isPrivate = Boolean(viewingProfile.is_private);

    const canViewPrivateContent =
        !isPrivate ||
        isOwner ||
        relationship?.status === "accepted";

    renderProfilePage({
        profile: viewingProfile,
        isOwner,
        relationship,
        counts,
        postCount,
        canViewPrivateContent
    });

    if (canViewPrivateContent) {
        await loadProfilePosts(viewingProfile.id, activeProfileTab);
    } else {
        const feed = $("#lcProfilePosts");

        if (feed) {
            feed.innerHTML = `
                <div style="text-align:center;padding:40px 15px;">
                    <h3>This account is private</h3>
                    <p>Follow this account to see its posts, photos and videos.</p>
                </div>
            `;
        }
    }

    if (isOwner) {
        await displayFollowRequests();
    }
}

function renderProfilePage({
    profile,
    isOwner,
    relationship,
    counts,
    postCount,
    canViewPrivateContent
}) {
    const container = ensureProfilePage();

    if (!container) return;

    const username = profile.username || "member";

    let followText = "Follow";

    if (relationship?.status === "accepted") {
        followText = "Following";
    } else if (relationship?.status === "pending") {
        followText = "Requested";
    }

    const ownerButtons = isOwner
        ? `
            <button type="button" id="lcEditProfile">
                Edit Profile
            </button>

            <button type="button" id="lcPrivacyToggle">
                ${profile.is_private
                    ? "Make Account Public"
                    : "Make Account Private"}
            </button>
        `
        : `
            <button type="button"
                id="lcFollowProfile"
                data-user-id="${escapeHTML(profile.id)}">
                ${followText}
            </button>

            <button type="button" id="lcMessageProfile">
                Message
            </button>
        `;

    container.innerHTML = `
        <section class="lc-profile-card" style="
            background:var(--card-bg,#fff);
            border-radius:18px;
            overflow:hidden;
            box-shadow:0 2px 15px rgba(0,0,0,.08);
        ">

            <div style="
                height:260px;
                background:#7542d8;
                background-image:url('${escapeHTML(profile.cover_url || DEFAULT_COVER)}');
                background-size:cover;
                background-position:center;
                position:relative;
            ">
                ${
                    isOwner
                        ? `
                            <label for="lcCoverInput" style="
                                position:absolute;
                                right:15px;
                                bottom:15px;
                                background:white;
                                color:#222;
                                padding:9px 14px;
                                border-radius:9px;
                                cursor:pointer;
                            ">Change Cover</label>

                            <input type="file"
                                id="lcCoverInput"
                                accept="image/*"
                                hidden>
                        `
                        : ""
                }
            </div>

            <div style="padding:0 24px 24px;">

                <div style="
                    display:flex;
                    align-items:flex-end;
                    justify-content:space-between;
                    flex-wrap:wrap;
                    gap:15px;
                    margin-top:-65px;
                ">

                    <div style="position:relative;">
                        <img
                            src="${escapeHTML(profile.avatar_url || DEFAULT_PROFILE_AVATAR)}"
                            alt="Profile picture"
                            style="
                                width:135px;
                                height:135px;
                                border-radius:50%;
                                border:5px solid white;
                                object-fit:cover;
                                background:#eee;
                            "
                        >

                        ${
                            isOwner
                                ? `
                                    <label for="lcAvatarInput" style="
                                        position:absolute;
                                        bottom:5px;
                                        right:5px;
                                        background:#7542d8;
                                        color:white;
                                        width:35px;
                                        height:35px;
                                        display:grid;
                                        place-items:center;
                                        border-radius:50%;
                                        cursor:pointer;
                                    ">+</label>

                                    <input type="file"
                                        id="lcAvatarInput"
                                        accept="image/*"
                                        hidden>
                                `
                                : ""
                        }
                    </div>

                    <div style="
                        display:flex;
                        gap:9px;
                        flex-wrap:wrap;
                        margin-bottom:8px;
                    ">
                        ${ownerButtons}
                    </div>

                </div>

                <div style="margin-top:12px;">
                    <h2 style="margin:0;">
                        ${escapeHTML(profile.full_name || username)}
                    </h2>

                    <p style="margin:4px 0;color:#7542d8;">
                        @${escapeHTML(username)}
                    </p>

                    ${
                        profile.is_private
                            ? "<small>🔒 Private account</small>"
                            : ""
                    }

                    <p style="white-space:pre-wrap;">
                        ${escapeHTML(profile.bio || "No bio added yet.")}
                    </p>

                    ${
                        profile.location
                            ? `<p>📍 ${escapeHTML(profile.location)}</p>`
                            : ""
                    }
                </div>

                <div style="
                    display:flex;
                    gap:35px;
                    flex-wrap:wrap;
                    margin:22px 0;
                    padding:15px 0;
                    border-top:1px solid #eee;
                    border-bottom:1px solid #eee;
                ">
                    <div><strong>${postCount}</strong> <span>Posts</span></div>
                    <div><strong>${counts.followers}</strong> <span>Followers</span></div>
                    <div><strong>${counts.following}</strong> <span>Following</span></div>
                </div>

                <nav style="
                    display:flex;
                    gap:25px;
                    border-bottom:1px solid #eee;
                    padding-bottom:12px;
                ">
                    <button type="button" data-profile-tab="posts">Posts</button>
                    <button type="button" data-profile-tab="photos">Photos</button>
                    <button type="button" data-profile-tab="videos">Videos</button>
                </nav>

                <div id="lcProfilePosts" style="
                    display:grid;
                    grid-template-columns:repeat(auto-fill,minmax(220px,1fr));
                    gap:15px;
                    padding-top:20px;
                ">Loading posts...</div>

                ${
                    isOwner
                        ? `
                            <section style="margin-top:30px;">
                                <h3>Follow requests</h3>
                                <div id="followRequests">Loading requests...</div>
                            </section>
                        `
                        : ""
                }

            </div>
        </section>
    `;

    const followButton = $("#lcFollowProfile");

    if (followButton) {
        followButton.onclick = () => toggleFollow(profile.id);
    }

    const editButton = $("#lcEditProfile");

    if (editButton) {
        editButton.onclick = openEditProfileModal;
    }

    const privacyButton = $("#lcPrivacyToggle");

    if (privacyButton) {
        privacyButton.onclick = toggleAccountPrivacy;
    }

    const avatarInput = $("#lcAvatarInput");

    if (avatarInput) {
        avatarInput.onchange = async event => {
            const file = event.target.files?.[0];
            if (file) await uploadProfilePhoto(file);
            event.target.value = "";
        };
    }

    const coverInput = $("#lcCoverInput");

    if (coverInput) {
        coverInput.onchange = async event => {
            const file = event.target.files?.[0];
            if (file) await uploadCoverPhoto(file);
            event.target.value = "";
        };
    }

    const messageButton = $("#lcMessageProfile");

    if (messageButton) {
        messageButton.onclick = () => openMessageConversation(profile);
    }

    $$("[data-profile-tab]").forEach(button => {
        button.onclick = async () => {
            activeProfileTab = button.dataset.profileTab;

            if (canViewPrivateContent) {
                await loadProfilePosts(profile.id, activeProfileTab);
            }
        };
    });
}

/* =========================================================
   EDIT PROFILE MODAL
   ========================================================= */

function openEditProfileModal() {
    if (!requireLogin()) return;

    let modal = $("#lcEditProfileModal");

    if (!modal) {
        modal = document.createElement("div");
        modal.id = "lcEditProfileModal";

        modal.style.cssText = `
            position:fixed;
            inset:0;
            z-index:99990;
            background:rgba(0,0,0,.65);
            display:flex;
            align-items:center;
            justify-content:center;
            padding:15px;
        `;

        modal.innerHTML = `
            <form id="lcEditProfileForm" style="
                width:min(500px,100%);
                max-height:90vh;
                overflow:auto;
                background:white;
                color:#222;
                border-radius:16px;
                padding:22px;
            ">
                <h2>Edit Profile</h2>

                <label>Username</label>
                <input name="username" id="lcEditUsername"
                    maxlength="30" required
                    style="width:100%;padding:12px;margin:7px 0 15px;">

                <label>Full name</label>
                <input name="full_name" id="lcEditFullName"
                    style="width:100%;padding:12px;margin:7px 0 15px;">

                <label>Bio</label>
                <textarea name="bio" id="lcEditBio"
                    maxlength="300" rows="4"
                    style="width:100%;padding:12px;margin:7px 0 15px;"></textarea>

                <label>Location</label>
                <input name="location" id="lcEditLocation"
                    style="width:100%;padding:12px;margin:7px 0 15px;">

                <div style="display:flex;gap:10px;">
                    <button type="submit"
                        style="flex:1;padding:12px;background:#7542d8;color:white;border:0;border-radius:8px;">
                        Save Changes
                    </button>

                    <button type="button" id="lcCloseEditProfile"
                        style="padding:12px;border:1px solid #ddd;border-radius:8px;">
                        Cancel
                    </button>
                </div>
            </form>
        `;

        document.body.appendChild(modal);

        $("#lcCloseEditProfile").onclick = () => modal.remove();

        modal.onclick = event => {
            if (event.target === modal) modal.remove();
        };

        $("#lcEditProfileForm").onsubmit = async event => {
            event.preventDefault();

            const form = event.currentTarget;

            const success = await updateProfile({
                username: form.elements.username.value,
                full_name: form.elements.full_name.value,
                bio: form.elements.bio.value,
                location: form.elements.location.value
            });

            if (success) modal.remove();
        };
    }

    $("#lcEditUsername").value = currentProfile?.username || "";
    $("#lcEditFullName").value = currentProfile?.full_name || "";
    $("#lcEditBio").value = currentProfile?.bio || "";
    $("#lcEditLocation").value = currentProfile?.location || "";

    modal.style.display = "flex";
}

/* =========================================================
   PUBLIC / PRIVATE ACCOUNT
   ========================================================= */

async function toggleAccountPrivacy() {
    if (!requireLogin()) return;

    const currentlyPrivate = Boolean(currentProfile?.is_private);
    const newValue = !currentlyPrivate;

    const confirmation = confirm(
        newValue
            ? "Make your account private? New followers will need your approval."
            : "Make your account public? Anyone may view your public posts."
    );

    if (!confirmation) return;

    const success = await updateProfile({ is_private: newValue });

    if (success) {
        showMessage(
            newValue
                ? "Your account is now private."
                : "Your account is now public."
        );
    }
}

/* =========================================================
   PROFILE POSTS / PHOTOS / VIDEOS
   ========================================================= */

async function loadProfilePosts(userId, tab = "posts") {
    const container = $("#lcProfilePosts");

    if (!container) return;

    container.innerHTML = "<p>Loading...</p>";

    let query = supabase
        .from("posts")
        .select(`
            id,
            user_id,
            content,
            media_url,
            media_type,
            privacy,
            created_at
        `)
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

    if (tab === "photos") {
        query = query.eq("media_type", "image");
    }

    if (tab === "videos") {
        query = query.eq("media_type", "video");
    }

    const { data, error } = await query;

    if (error) {
        console.error("Profile posts error:", error);
        container.innerHTML =
            "<p>Unable to load profile posts. Check database permissions.</p>";
        return;
    }

    const visiblePosts = (data || []).filter(post => {
        if (post.privacy === "public") return true;
        return currentUser?.id === userId;
    });

    if (!visiblePosts.length) {
        container.innerHTML = "<p>No posts to display.</p>";
        return;
    }

    container.innerHTML = visiblePosts.map(post => {
        const media = post.media_url
            ? post.media_type === "video"
                ? `
                    <video src="${escapeHTML(post.media_url)}"
                        controls
                        style="width:100%;max-height:320px;object-fit:cover;">
                    </video>
                `
                : `
                    <img src="${escapeHTML(post.media_url)}"
                        alt="Post photo"
                        style="width:100%;max-height:320px;object-fit:cover;">
                `
            : "";

        return `
            <article style="
                border:1px solid #eee;
                border-radius:12px;
                overflow:hidden;
                padding:10px;
            ">
                ${media}
                <p style="white-space:pre-wrap;">
                    ${escapeHTML(post.content || "")}
                </p>
                <small>${formatDate(post.created_at)}</small>
            </article>
        `;
    }).join("");
}

/* =========================================================
   MESSAGE BUTTON
   ========================================================= */

function openMessageConversation(profile) {
    if (!requireLogin()) return;
    if (profile.id === currentUser.id) return;

    const messagesLink =
        $("#messagesLink") ||
        $("#navMessagesLink") ||
        $("#openMessagesButton") ||
        $('[data-section="messages"]');

    if (messagesLink) messagesLink.click();

    window.dispatchEvent(
        new CustomEvent("lc:open-conversation", {
            detail: {
                userId: profile.id,
                username: profile.username
            }
        })
    );

    if (!messagesLink) {
        window.location.href =
            `index.html?message=${encodeURIComponent(profile.username)}`;
    }
}

/* =========================================================
   CREATE POSTS
   ========================================================= */

async function createPost(content, file = null, privacy = "public") {
    if (!requireLogin()) return false;

    content = (content || "").trim();

    if (!content && !file) {
        showMessage("Write something or attach media.");
        return false;
    }

    if (!["public", "private", "followers"].includes(privacy)) {
        privacy = "public";
    }

    let mediaUrl = null;
    let mediaType = null;

    if (file) {
        if (!isImage(file) && !isVideo(file)) {
            showMessage("Please choose an image or video.");
            return false;
        }

        try {
            mediaUrl = await uploadFile(
                "post-media",
                file,
                currentUser.id,
                50
            );

            mediaType = isVideo(file) ? "video" : "image";
        } catch (error) {
            showMessage("Media upload failed: " + error.message);
            return false;
        }
    }

    const { error } = await supabase
        .from("posts")
        .insert({
            user_id: currentUser.id,
            content,
            media_url: mediaUrl,
            media_type: mediaType,
            privacy
        });

    if (error) {
        showMessage("Post failed: " + error.message);
        return false;
    }

    showMessage("Post published!");

    await loadFeed();
    await initializeProfilePage();

    return true;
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
            profiles(username,full_name,avatar_url),
            post_likes(user_id),
            post_comments(id)
        `)
        .eq("privacy", "public")
        .order("created_at", { ascending: false })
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
        const profileURL = getProfileURL(username);
        const avatarURL =
            profile.avatar_url || DEFAULT_PROFILE_AVATAR;

        const liked = post.post_likes?.some(
            like => like.user_id === currentUser?.id
        );

        const media = post.media_url
            ? post.media_type === "video"
                ? `
                    <video src="${escapeHTML(post.media_url)}"
                        controls class="post-media"></video>
                `
                : `
                    <img src="${escapeHTML(post.media_url)}"
                        alt="Post image" class="post-media">
                `
            : "";

        const likeCount = post.post_likes?.length || 0;
        const commentCount = post.post_comments?.length || 0;

        return `
            <article class="social-post"
                data-post="${escapeHTML(post.id)}"
                id="post-${escapeHTML(post.id)}">

                <div class="post-header">
                    <a href="${escapeHTML(profileURL)}"
                        class="post-profile-link">
                        <img src="${escapeHTML(avatarURL)}"
                            class="post-avatar"
                            alt="@${escapeHTML(username)}">
                    </a>

                    <div class="post-user-details">
                        <a href="${escapeHTML(profileURL)}"
                            class="post-username-link">
                            <strong>@${escapeHTML(username)}</strong>
                        </a>
                        <small>${formatDate(post.created_at)}</small>
                    </div>
                </div>

                <div class="post-content">
                    ${escapeHTML(post.content || "")}
                </div>

                ${media}

                <div class="post-actions">
                    <button type="button" data-like="${escapeHTML(post.id)}">
                        ${liked ? "❤️ Liked" : "🤍 Like"} (${likeCount})
                    </button>

                    <button type="button" data-comment="${escapeHTML(post.id)}">
                        💬 Comment (${commentCount})
                    </button>

                    <button type="button" data-share="${escapeHTML(post.id)}">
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
    $$("[data-like]").forEach(button => {
        button.onclick = () => likePost(button.dataset.like);
    });

    $$("[data-comment]").forEach(button => {
        button.onclick = () => commentOnPost(button.dataset.comment);
    });

    $$("[data-share]").forEach(button => {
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
   STORIES — COMPOSER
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
            ">
                <h2 style="margin:0;">Create Story</h2>
                <button type="button" id="lcStoryClose">×</button>
            </header>

            <input id="lcStoryFile" type="file"
                accept="image/*,video/*"
                style="display:block;width:100%;margin:16px 0;">

            <div id="lcStoryPreview" style="
                min-height:150px;
                display:flex;
                align-items:center;
                justify-content:center;
                background:#f4f1fa;
                border-radius:12px;
                overflow:hidden;
            ">
                <span>Choose a photo or video to preview</span>
            </div>

            <textarea id="lcStoryCaption"
                rows="3" maxlength="500"
                placeholder="Add a caption (optional)"
                style="box-sizing:border-box;width:100%;margin-top:12px;padding:12px;"></textarea>

            <div style="display:flex;gap:10px;margin-top:14px;">
                <button type="button" id="lcStoryCancel">Cancel</button>
                <button type="button" id="lcStoryPublish">Share Story</button>
            </div>

            <p id="lcStoryStatus" role="status"></p>
        </section>
    `;

    document.body.appendChild(modal);

    $("#lcStoryClose").onclick = closeStoryComposer;
    $("#lcStoryCancel").onclick = closeStoryComposer;

    modal.addEventListener("click", event => {
        if (event.target === modal) closeStoryComposer();
    });

    $("#lcStoryFile").onchange = previewStoryFile;
    $("#lcStoryPublish").onclick = publishStoryDraft;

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
        preview.innerHTML =
            "<span>Choose a photo or video to preview</span>";
    }
}

function closeStoryComposer() {
    const modal = $("#lcStoryComposer");

    if (modal) modal.style.display = "none";

    clearStoryDraftPreview();
}

function previewStoryFile(event) {
    const file = event.target.files?.[0];

    clearStoryDraftPreview();

    if (!file) return;

    if (!isImage(file) && !isVideo(file)) {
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

    preview.innerHTML = isVideo(file)
        ? `
            <video src="${escapeHTML(storyDraftObjectURL)}"
                controls muted
                style="max-width:100%;max-height:55vh;"></video>
        `
        : `
            <img src="${escapeHTML(storyDraftObjectURL)}"
                alt="Story preview"
                style="max-width:100%;max-height:55vh;object-fit:contain;">
        `;
}

/* =========================================================
   PUBLISH STORY
   ========================================================= */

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
    publishButton.textContent = "Uploading...";

    if (status) status.textContent = "Uploading your story...";

    let mediaURL;

    try {
        mediaURL = await uploadFile(
            "stories",
            file,
            currentUser.id,
            50
        );
    } catch (error) {
        publishButton.disabled = false;
        publishButton.textContent = "Share Story";

        showMessage("Story upload failed: " + error.message);
        return;
    }

    const row = {
        user_id: currentUser.id,
        media_url: mediaURL,
        media_type: isVideo(file) ? "video" : "image",
        visibility: "public",
        expires_at: new Date(
            Date.now() + 24 * 60 * 60 * 1000
        ).toISOString()
    };

    if (caption) row.caption = caption;

    let { error } = await supabase
        .from("stories")
        .insert(row);

    if (error && caption && /caption|column/i.test(error.message)) {
        delete row.caption;

        const retry = await supabase
            .from("stories")
            .insert(row);

        error = retry.error;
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

    showMessage("Your story is live for 24 hours!");
}

async function createStory(file, caption = "") {
    if (!requireLogin() || !file) return;

    if (!isImage(file) && !isVideo(file)) {
        showMessage("Choose an image or video file.");
        return;
    }

    ensureStoryComposer();
    clearStoryDraftPreview();

    storyDraftFile = file;
    $("#lcStoryCaption").value = caption;

    storyDraftObjectURL = URL.createObjectURL(file);

    const preview = $("#lcStoryPreview");

    preview.innerHTML = isVideo(file)
        ? `
            <video src="${escapeHTML(storyDraftObjectURL)}"
                controls muted
                style="max-width:100%;max-height:55vh;"></video>
        `
        : `
            <img src="${escapeHTML(storyDraftObjectURL)}"
                alt="Story preview"
                style="max-width:100%;max-height:55vh;object-fit:contain;">
        `;

    $("#lcStoryComposer").style.display = "flex";
}

/* =========================================================
   STORY CREATE BUTTONS
   ========================================================= */

function bindStoryCreateTriggers() {
    $$(".create-story, [data-create-story], #addStoryBtn, #createStoryButton")
        .forEach(element => {
            if (element.dataset.lcStoryBound === "true") return;

            element.dataset.lcStoryBound = "true";

            element.addEventListener("click", event => {
                event.preventDefault();
                openStoryComposer();
            });
        });
}

/* =========================================================
   LOAD STORIES
   ========================================================= */

async function loadStories() {
    const container = firstElement(
        ".stories-list",
        "#storiesList"
    );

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
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Stories error:", error);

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
                .order("created_at", { ascending: false });

            if (fallback.error) {
                console.error("Stories fallback error:", fallback.error);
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
   RENDER STORIES
   ========================================================= */

function renderStories(stories) {
    const container = firstElement(
        ".stories-list",
        "#storiesList"
    );

    if (!container) return;

    container.innerHTML = "";

    const add = document.createElement("button");

    add.type = "button";
    add.className = "story-item create-story";

    add.innerHTML = `
        <div class="story-image" style="position:relative;">
            <img
                src="${escapeHTML(currentProfile?.avatar_url || DEFAULT_PROFILE_AVATAR)}"
                alt="Your profile">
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

    add.onclick = openStoryComposer;
    container.appendChild(add);

    stories.forEach((story, index) => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "story-item";

        button.innerHTML = `
            <div class="story-image">
                <img
                    src="${escapeHTML(story.profiles?.avatar_url || DEFAULT_PROFILE_AVATAR)}"
                    alt="@${escapeHTML(story.profiles?.username || "member")}">
            </div>
            <span>@${escapeHTML(story.profiles?.username || "member")}</span>
        `;

        button.onclick = () => openStory(stories, index);
        container.appendChild(button);
    });
}

/* =========================================================
   STORY VIEWER
   ========================================================= */

function openStory(stories, startIndex = 0) {
    if (!stories?.length) return;

    let index = Math.max(0, Math.min(startIndex, stories.length - 1));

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

    function closeViewer() {
        viewer.remove();

        if (activeStoryViewer === viewer) {
            activeStoryViewer = null;
        }

        document.removeEventListener("keydown", keyHandler);
    }

    function draw() {
        const story = stories[index];

        const isOwner =
            currentUser && story.user_id === currentUser.id;

        const media = story.media_type === "video"
            ? `
                <video src="${escapeHTML(story.media_url)}"
                    autoplay controls playsinline
                    style="max-width:100%;max-height:78vh;object-fit:contain;"></video>
            `
            : `
                <img src="${escapeHTML(story.media_url)}"
                    alt="Story"
                    style="max-width:100%;max-height:78vh;object-fit:contain;">
            `;

        viewer.innerHTML = `
            <section style="
                width:min(520px,100%);
                height:min(92vh,900px);
                display:flex;
                flex-direction:column;
                justify-content:center;
                color:white;
            ">
                <div style="display:flex;gap:4px;margin-bottom:12px;">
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
                        style="width:36px;height:36px;border-radius:50%;object-fit:cover;">

                    <strong>@${escapeHTML(story.profiles?.username || "member")}</strong>
                    <small>${formatDate(story.created_at)}</small>

                    <button id="lcStoryViewerClose"
                        style="margin-left:auto;color:white;font-size:30px;background:none;border:0;">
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
                        ? `<p style="text-align:center;white-space:pre-wrap;">${escapeHTML(story.caption)}</p>`
                        : ""
                }

                <footer style="
                    display:flex;
                    justify-content:space-between;
                    gap:10px;
                    margin-top:10px;
                ">
                    <button id="lcStoryPrev"
                        ${index === 0 ? "disabled" : ""}>
                        ‹ Previous
                    </button>

                    ${
                        isOwner
                            ? `<button id="lcStoryDelete">Delete Story</button>`
                            : ""
                    }

                    <button id="lcStoryNext"
                        ${index === stories.length - 1 ? "disabled" : ""}>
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

    function keyHandler(event) {
        if (event.key === "Escape") closeViewer();

        if (event.key === "ArrowRight" && index < stories.length - 1) {
            index++;
            draw();
        }

        if (event.key === "ArrowLeft" && index > 0) {
            index--;
            draw();
        }
    }

    viewer.addEventListener("click", event => {
        if (event.target === viewer) closeViewer();
    });

    document.addEventListener("keydown", keyHandler);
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
   CREATE POST FORM — MATCHES CURRENT HTML
   ========================================================= */

function getSelectedPostFile() {
    const photoInput = firstElement(
        "#postPhotoInput",
        "#modalAddPhotoInput"
    );

    const videoInput = firstElement(
        "#postVideoInput",
        "#modalAddVideoInput"
    );

    return photoInput?.files?.[0] ||
        videoInput?.files?.[0] ||
        null;
}

function clearPostInputs() {
    [
        "#postPhotoInput",
        "#postVideoInput",
        "#postContent",
        "#postMediaPreview"
    ].forEach(selector => {
        const element = $(selector);

        if (!element) return;

        if (element.matches('input[type="file"]')) {
            element.value = "";
        } else if (element.matches("textarea, input")) {
            element.value = "";
        } else {
            element.innerHTML = "";
        }
    });
}

async function handleCreatePostSubmit(event) {
    event.preventDefault();

    const form = event.currentTarget;

    const contentInput = firstElement(
        "#postContent",
        'textarea[name="content"]'
    );

    const privacyInput = $("#postPrivacy");

    const content = contentInput?.value || "";
    const file = getSelectedPostFile();
    const privacy = privacyInput?.value || "public";

    const publishButton = $("#publishPostButton");

    if (publishButton) {
        publishButton.disabled = true;
        publishButton.textContent = "Publishing...";
    }

    const success = await createPost(content, file, privacy);

    if (publishButton) {
        publishButton.disabled = false;
        publishButton.textContent = "Publish";
    }

    if (success) {
        clearPostInputs();

        const modal = $("#createPostModal");

        if (modal) {
            modal.classList.remove("active", "show");
            modal.style.display = "none";
        }

        form.reset();
    }
}

/* =========================================================
   EVENT LISTENERS
   ========================================================= */

function bindApplicationEvents() {
    /* Logout */

    $$("#logoutButton, #logoutBtn, .logout-btn").forEach(button => {
        if (button.dataset.lcLogoutBound === "true") return;

        button.dataset.lcLogoutBound = "true";

        button.addEventListener("click", event => {
            event.preventDefault();
            logoutUser();
        });
    });

    /* Profile navigation */

    bindMyProfileNavigation();

    /* Create post form */

    const postForm = $("#createPostForm");

    if (postForm && !postForm.dataset.lcBound) {
        postForm.dataset.lcBound = "true";
        postForm.addEventListener("submit", handleCreatePostSubmit);
    }

    /* Publish button */

    const publishButton = $("#publishPostButton");

    if (publishButton && !publishButton.dataset.lcBound) {
        publishButton.dataset.lcBound = "true";

        // A submit button inside the form is handled by the form.
        if (!postForm || !postForm.contains(publishButton)) {
            publishButton.addEventListener("click", event => {
                event.preventDefault();

                if (postForm) {
                    if (typeof postForm.requestSubmit === "function") {
                        postForm.requestSubmit();
                    } else {
                        handleCreatePostSubmit({
                            preventDefault() {},
                            currentTarget: postForm
                        });
                    }
                }
            });
        }
    }

    /* Story upload input */

    const storyInput = firstElement(
        "#storyFileInput",
        "#storyUpload"
    );

    if (storyInput && !storyInput.dataset.lcBound) {
        storyInput.dataset.lcBound = "true";

        storyInput.addEventListener("change", event => {
            const file = event.target.files?.[0];

            if (file) createStory(file);

            event.target.value = "";
        });
    }

    bindStoryCreateTriggers();

    /* Profile photo upload */

    const avatarInput = firstElement(
        "#editAvatarInput",
        "#avatarUpload"
    );

    if (avatarInput && !avatarInput.dataset.lcBound) {
        avatarInput.dataset.lcBound = "true";

        avatarInput.addEventListener("change", async event => {
            const file = event.target.files?.[0];

            if (file) await uploadProfilePhoto(file);

            event.target.value = "";
        });
    }

    /* Cover photo upload */

    const coverInput = firstElement(
        "#editCoverInput",
        "#coverUpload"
    );

    if (coverInput && !coverInput.dataset.lcBound) {
        coverInput.dataset.lcBound = "true";

        coverInput.addEventListener("change", async event => {
            const file = event.target.files?.[0];

            if (file) await uploadCoverPhoto(file);

            event.target.value = "";
        });
    }

    /* Existing edit profile form */

    const profileForm = $("#editProfileForm");

    if (profileForm && !profileForm.dataset.lcBound) {
        profileForm.dataset.lcBound = "true";

        profileForm.addEventListener("submit", async event => {
            event.preventDefault();

            const success = await updateProfile({
                username: profileForm.querySelector(
                    '[name="username"], #editUsername'
                )?.value,

                full_name: profileForm.querySelector(
                    '[name="full_name"], #editFullName'
                )?.value,

                bio: profileForm.querySelector(
                    '[name="bio"], #editBio'
                )?.value,

                location: profileForm.querySelector(
                    '[name="location"], #editLocation'
                )?.value
            });

            if (success) {
                const modal = profileForm.closest(".modal");

                if (modal) {
                    modal.classList.remove("active", "show");
                    modal.style.display = "none";
                }
            }
        });
    }
}

/* =========================================================
   APPLICATION STARTUP
   ========================================================= */

let applicationStarted = false;

async function startApplication() {
    if (applicationStarted) return;

    applicationStarted = true;

    bindApplicationEvents();

    await initializeAuth();

    // Rebind after authentication has loaded profile details.
    bindMyProfileNavigation();

    console.log("LET'S CONNECT application initialized.");
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        startApplication,
        { once: true }
    );
} else {
    startApplication();
}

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
window.uploadCoverPhoto = uploadCoverPhoto;

window.likePost = likePost;
window.commentOnPost = commentOnPost;
window.sharePost = sharePost;

window.logoutUser = logoutUser;
window.setProfileNavigation = setProfileNavigation;

window.deleteStory = deleteStory;

window.followUser = followUser;
window.unfollowUser = unfollowUser;
window.toggleFollow = toggleFollow;

window.loadFollowRequests = loadFollowRequests;
window.approveFollowRequest = approveFollowRequest;
window.rejectFollowRequest = rejectFollowRequest;

window.initializeProfilePage = initializeProfilePage;
window.loadProfilePosts = loadProfilePosts;

window.openEditProfileModal = openEditProfileModal;
window.toggleAccountPrivacy = toggleAccountPrivacy;

window.getProfileByUsername = getProfileByUsername;
window.getProfileById = getProfileById;

window.openMyProfile = openMyProfile;

console.log("LET'S CONNECT app.js loaded.");

