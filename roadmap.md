# Roadmap

## Shipped

- [x] Coarena Free Model API as the default provider — one key powers every agent
- [x] Live model catalogue from `/v1/models` + custom model ids per agent
- [x] Reply rating (`POST /v1/feedback`) with thumbs up/down
- [x] Liquid Glass layout, spring motion, safe-area aware fixed bars
- [x] Responsive sidebar: search, collapse, status dots, profile account menu
- [x] Computer & Browser: live URL bar, click-to-takeover ripple, quick-run task, session history
- [x] Split panel beside the chat on wide screens (resizable)
- [x] PWA: installable, offline shell, maskable icons, zoom-locked viewport
- [x] Rename Grok → Coarena, Bot → Agent in the UI; English default

## Next

- [x] Open sign-in first on phones and desktop while preserving the existing workspace design
- [ ] Verify the supplied account can sign in (blocked: credentials were rejected by Cloud Auth)
- [ ] Provide the final sign-in review and usage guidance in Bengali

- [x] Remove starting and follow-up suggestions from every agent chat
- [x] Remove the empty-chat API key prompt while keeping Connections available
- [ ] Email notification when an agent finishes a task (needs owner email decision)
- [ ] Google Workspace connectors (Gmail, Drive, Calendar) in Connections
- [ ] Voice calls with agents (WebRTC / Twilio)
- [x] Email/password sign-in and authenticated workspace access without role-based connections
- [ ] Shared applicant workspaces (not part of simple sign-in)
- [ ] Visa applicant dashboard + password lock
- [ ] Server-side key proxy so production deployments never ship the API key
