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

To make the owner account an admin, first sign up in the app, then run this in the Supabase SQL Editor, replacing the email:
```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'YOUR_EMAIL');
```
Only an admin can publish tasks and review submissions. Never let users set their own role.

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
