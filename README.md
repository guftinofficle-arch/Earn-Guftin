# Earn Guftin

A modern Android-first task and skill-challenge app. The first release supports owner-managed demo tasks, task discovery, work submissions, review status, and a points ledger. It is **not a cash-payout service**. Demo points have no cash value.

## Current implementation
- Expo / React Native Android app
- Email + password authentication when Supabase is configured
- Clearly labelled local preview mode when backend credentials are absent
- Task feed, task creation for admins, submission flow, profile and points summary
- Supabase schema with Row Level Security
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

The anon key is intended for client use; never add a Supabase service-role key to the Android app or GitHub build variables.

The verified owner email `earnguftinofficial@gmail.com` is automatically assigned the `admin` role by the database. The account must complete Supabase email verification first. The schema promotes that account at signup verification time, and also handles the case where the verified account already exists when the schema is installed.

The owner workspace can create tasks, edit task details, set each task's reward points (1–10,000), and publish, pause, or close tasks. Only the owner/admin can change task records or review submissions. Regular members cannot change their own role.

## Trust rules
- Points are demo rewards until a legitimate, age-appropriate payment arrangement is separately approved and implemented.
- No upfront fees, paid unlocks, or guaranteed income claims.
- Reviewers must approve work before points are credited.
- Never request passwords, OTPs, identity documents, or sensitive personal information as task proof.
- Add third-party offer providers only after written approval and a compliant integration.

## App identity
- Name: Earn Guftin
- Android application ID: `com.guftin.earnguftin`
- Theme: deep forest green, mint, warm gold, soft neutral surfaces
