# Earn Guftin

Premium Android-first task and skill-work app. The mobile app uses the isolated Earn Guftin API module in the Karaboz-FTP repository. It contains no sample tasks, preview accounts, local demo wallet, or Supabase connection.

## Current app features

- Email + password account creation and login
- Six-digit email verification and password reset
- Owner/Admin access only after the official email completes verification
- Live task feed from the server
- Owner task creation, editing, publishing, pausing and closing
- Owner-defined reward points (1–10,000 per task)
- Member work submissions and status history
- Admin review queue; points are credited only after approval
- Points ledger and profile
- Android release APK through GitHub Actions

## Owner account

The designated owner email is `earnguftinofficial@gmail.com`. Register with that address, receive the six-digit verification email, and verify it. The server then grants the Admin role. Do not manually edit the role in the mobile app; authorization is enforced by the backend.

## Production deployment prerequisites

The Android app is wired to the Karaboz API, but it is not live until the backend is deployed and configured.

1. Deploy the isolated API and its dedicated PostgreSQL database from the `render.yaml` Blueprint in Karaboz-FTP.
2. Connect the private Karaboz-FTP repository to Render's GitHub integration so Render can read the Blueprint.
3. Review the service/database plan and price before approving the first sync.
4. Add SMTP host, username, password and sender address in Render's protected Environment settings. These values are required for six-digit signup verification and password resets. Never commit SMTP credentials.
5. After deployment, confirm `https://YOUR-SERVICE-URL/api/earn-guftin/health` returns healthy.
6. Add the following GitHub Actions secret in this repository:
   - `EXPO_PUBLIC_EARN_GUFTIN_API_URL` — the deployed HTTPS service base URL, without a trailing slash.
7. Run the **Android APK** workflow and download its artifact after the build succeeds.

The APK workflow intentionally stops if the production API URL secret is missing. It must not generate a misleading build that cannot create real accounts.

## Rewards and safety

- Points are internal app rewards, not cash, and cannot currently be withdrawn or exchanged for money.
- No earning amount or income is guaranteed.
- The owner must create and publish legitimate tasks; no fake/demo tasks are seeded.
- Never ask members for passwords, OTPs, identity documents, financial credentials or private account information as task proof.
- Do not add third-party offer/CPA tasks until written provider approval, legal review and age-appropriate compliance are in place.

## App identity

- Name: Earn Guftin
- Android application ID: `com.guftin.earnguftin`
- Visual theme: forest green, mint, warm gold and neutral surfaces
