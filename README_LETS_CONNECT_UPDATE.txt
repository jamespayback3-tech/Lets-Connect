LET'S CONNECT — FULL FRONTEND UPDATE
===================================
Files in this package:
- index.html
- style.css
- app.js

Design and UI updates included:
- Refreshed central Settings window with General, Appearance, Language, Notifications,
  Privacy, Account & username, Messages, Stories, Moments, Posts, Live, and Groups.
- Purple/white visual language and responsive settings layout.
- Light, Dark, and System theme selections.
- Searchable extensive language catalog (many language names/codes). The UI language
  preference is stored locally; actual full-platform translations need translated UI strings.
- Account identity in public surfaces uses @username; email is not rendered in profile cards,
  feed posts, comments, or message participant labels.
- Sidebar vocabulary: Stories (temporary 24-hour posts), Moments (short videos), Posts,
  Live, Groups, Messages.
- Message inbox category tabs (All, Unread, Groups, Requests), plus voice/video-call and
  shared-media controls. Direct text messages use the existing Supabase messages schema.
- Existing Supabase-backed public feed, media upload, likes, comments, and direct messages retained.
- Supabase config is read from LETS_CONNECT_SUPABASE_URL and
  LETS_CONNECT_SUPABASE_ANON_KEY globals in index.html.

IMPORTANT BACKEND NOTES:
- This package preserves the existing database schema assumptions for profiles, posts,
  post_likes, post_comments, and messages (messages columns sender_id, recipient_id, body,
  created_at, read_at).
- Settings preference controls currently save in the browser/device. To synchronize preferences
  between devices, add preference columns/table and corresponding Supabase RLS policies.
- Stories/Moments/Groups need their dedicated Supabase tables, storage policies and server-side
  access rules to activate publishing/discovery. Live streaming needs a streaming/WebRTC service.
- Voice/video calls and shared-media browsing are interface controls only until a call/media
  backend is integrated.
- Only use Supabase publishable/anon keys in frontend code. Never put a service_role key here.

INSTALL:
1. Download/extract this ZIP.
2. In GitHub repository jamespayback3-tech/Lets-Connect, replace index.html, style.css, app.js.
3. Commit the files and wait for deployment.
4. Test sign-in, feed, media upload, comments, likes and direct messages while logged in.
