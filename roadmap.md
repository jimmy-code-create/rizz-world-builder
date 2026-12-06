# Roadmap

## RIZZ post quality + multi-photo update — current request
- [ ] Restore missing preview dependencies; package downloads currently fail.
- [ ] Enforce low-effort post moderation on the trusted creation path; retain removed status and an exact reason.
- [ ] Use the existing RIZZ account as an official, non-replyable identity with a dedicated badge.
- [ ] Send a detailed official DM and in-app notification whenever a post is removed.
- [ ] Add up to six images per post, upload and clean up safely, and preserve legacy single-image posts.
- [ ] Render multi-image posts as swipeable feed carousels with a full-image viewer.
- [ ] Add concrete behavior tests and verify the preview or document its existing dependency failure.

## Realm and inbox polish — current request
- [ ] Realm channel hub with categorized rooms, instant switching, and live voice occupancy.
- [ ] Refine Realm header and move channel management actions into the hub flow.
- [ ] Refresh bot embed cards and their configuration preview.
- [ ] Restyle the DMs inbox in a cleaner Instagram Direct direction without changing chat behavior.
- [ ] Verify mobile and desktop states; record any preview limitation.

## Current Realm cleanup
- [ ] Remove Realm topic banner and consolidate gear actions into full-page settings.
- [ ] Organize settings into square category tiles and preserve all existing controls.
- [ ] Polish animated-cat typing indicators and enable channel/group typing presence.
- [ ] Verify the settings and typing flows on mobile and desktop.

- [x] Replace homepage SEO share banner with a clean RIZZ wordmark on a gradient background.
- [x] Fix Render build collision by separating the standalone production launcher from Nitro server-entry discovery.
- [ ] Restore chat/feed permissions and reduce retry-driven lag.
- [ ] Remove uploaded posts, reels, stories, messages, and media records requested by the user.
- [ ] Fix DM attachments and wallpaper changes.
- [ ] Remove banner effects and add the Verified Creator post tag.
- [ ] Verify text posts, reels, and chat uploads.
- [ ] Make text posts and reactions work by restoring blocked trigger permissions.
- [ ] Add self-service account deletion with a secure confirmation flow; do not bulk-delete other users.
- [ ] Persist per-chat wallpapers, including uploaded backgrounds, across reopen.
- [ ] Add email OTP signup while removing the Google continuation button.
- [ ] Upgrade toast popups and stabilize the story canvas.

- [ ] Fix group invite RPC/cache, chat overlap, story fullscreen, premium chat/poll/toast polish, and mobile performance.
- [x] Add distinct narrator/character voices across story playback and make valid group invites bypass mutual-friend gating.
- [x] Let realm settings scroll on phones, fold channel permissions into the realm settings page, keep the music bot on voice channels with a working `/play`, and refresh the feed.

## Messages redesign — December 6
- [x] Compact dark-and-lime header, search, tabs, real presence notes, groups rail, and unread previews.
- [x] Connect compose, group creation, folder controls, and chat navigation to existing flows.
- [ ] Verify mobile/desktop inbox and existing interactions; preview currently missing dependencies.
