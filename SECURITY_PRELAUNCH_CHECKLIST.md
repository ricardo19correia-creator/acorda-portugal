# Pre-launch security staging
This branch is NOT production-approved. Do not publish the Firestore rules or Android package without the test gates below.

## Implemented in this branch
- Private player economy/inventory/receipts, fixed initial grant, locked location, limited public profile changes.
- Legacy casual duel access restricted to participants and waiting-room matchmaking; legacy casual rooms still cannot award XP/currency/rating. The official ranked competition is server-owned.
- Google Play account binding, idempotency, consume retry, refund webhook sender authentication and transaction-based reversal.
- Shared rate-limit counters on economic and feedback routes; exact question-set replay guard (not full anti-cheat).
- Android cleartext and backup disabled, HTTP security headers, paid aid effects require server confirmation.
- Firestore emulator regression test: scripts/test-firestore-security-prelaunch.cjs.

## Release gates (required)
1. Use a demo Firestore emulator; install matching Firebase rules test tooling; run the regression script. Run npm ci, npm run typecheck and the existing authentication, shop, session, event and duel suites. Verify all direct legacy client writers against the new allowlist.
2. Run a private preview against an isolated test project. Validate new Google and email accounts, existing accounts, session re-login, every shop and inventory path, all normal/event/duel modes, rankings, district onboarding, deletion and reports.
3. Reconcile existing wallet and inventory values with server receipts before applying rules; do not reset legitimate balances.
4. Configure authenticated Pub/Sub push with GOOGLE_PLAY_RTDN_AUDIENCE and GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL. Configure SECURITY_RATE_LIMIT_SECRET and TTL policies for securityRateLimits and soloRewardFingerprints. Verify failed consumption recovery and refunds in a licensed Google Play closed test. Existing unbound purchases require manual support. Verify client plugin supports autoAcknowledgePurchases:false at the pinned version.
5. Migrate remaining casual duel transitions and normal quiz issuance/answer submission to server authority. The current short-term replay guard and ranked server controls do not make a client-side quiz or public answer bank cheat-proof. Audit any paid cosmetic equip and public profile mirror paths.
6. Verify Firebase App Check in monitoring mode before enforcement (web and native WebView compatibility), configure Play Integrity, verify signing and package on the actual AAB, and decide supported install channels.
7. Verify Vercel custom WAF/rate limits in observation mode; review pricing before enabling paid features. Configure backups, alerting, 2FA/passkeys, least-privilege service accounts and credential rotation. Review repository visibility and historical secrets. Review deletion, privacy, Play Data Safety and microphone permissions.
8. Validate production rules separately from Git and roll back using previous tested rules/known-good deployment if any regression. This branch must not be merged until the critical gates pass.
