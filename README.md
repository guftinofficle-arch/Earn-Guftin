# Earn Guftin

A modern Android-first task and skill-challenge app. The app is wired for the real Karaboz Earn Guftin API; live accounts activate only after the API, PostgreSQL and SMTP deployment is configured. No sample tasks or preview accounts are included. Points are not cash and no cash-payout service is enabled.

## Current implementation
- Expo / React Native Android app
- Email + password authentication with six-digit verification through the Karaboz API
- Production-only authentication; preview accounts and local demo task data are disabled
- Task feed, task creation for admins, submission flow, profile and points summary
- Dedicated PostgreSQL tables and server-side role checks
- GitHub Actions Android APK build

## Run / build
This project is designed for cloud builds; a laptop is not required.
1. Open the repository's **Actions** tab.
2. Select **Android APK** and choose **Run workflow** (or push a commit to `main`).
3. Download the APK from the completed workflow's Artifacts section.

## Connect the backend
Create a new Supabase project for Earn Guftin. In Supabase SQL Editor, run `supabase/schema.sql`.

Add these GitHub repository Actions secrets if you want real multi-device accounts and shared data:
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

The publishable/anon key is intended for client use; never add a Supabase service-role key to the Android app or GitHub build variables. The Android build must receive both required values as GitHub Actions secrets, or the app will deliberately keep real sign-up/sign-in disabled.

The verified owner email `earnguftinofficial@gmail.com` is automatically assigned the `admin` role by the database. The account must complete Supabase email verification first. The schema promotes that account at signup verification time, and also handles the case where the verified account already exists when the schema is installed.

The owner workspace can create tasks, edit task details, set each task's reward points (1–10,000), and publish, pause, or close tasks. Only the owner/admin can change task records or review submissions. Regular members cannot change their own role.

## Trust rules
- Points are internal progress credits only; they are not cash and cannot be withdrawn.
- No upfront fees, paid unlocks, or guaranteed income claims.
- The owner must publish real tasks; the app does not seed or invent tasks.
- Reviewers must approve work before points are credited.
- Never request passwords, OTPs, identity documents, or sensitive personal information as task proof.
- Add third-party offer providers only after written approval and a compliant integration.

## App identity
- Name: Earn Guftin
- Android application ID: `com.guftin.earnguftin`
- Theme: deep forest green, mint, warm gold, soft neutral surfaces
