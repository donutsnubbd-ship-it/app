# Stephi

Stephi is a Roblox gameplay video community and creator workspace for mobile, desktop and web.

## Stack
- React + Vite
- Supabase Auth, Postgres and private Storage
- Supabase TUS resumable uploads for video files
- GitHub for source control

## Setup
1. Copy `.env.example` to `.env`.
2. Set `VITE_SUPABASE_URL` to your Supabase project URL.
3. Set `VITE_SUPABASE_ANON_KEY` to your Supabase **publishable** key (never use a service-role or secret key in the browser).
4. Install dependencies with `npm install`.
5. Run `npm run dev`.

## Storage
Videos are uploaded to the private `stephi-media` bucket. The object path starts with the authenticated user's UUID to match the bucket's ownership policies. Large uploads use TUS resumable upload. A signed playback URL is generated after upload.

Thumbnails use the private `stephi-thumbnails` bucket. Storage limits, bandwidth and file-size caps depend on the active Supabase plan and project settings; a null bucket-level cap does not mean unlimited storage.

## Current starter
- Responsive home, explore and shorts layouts
- Supabase email/password sign-up and sign-in
- Profile basics
- Private video upload flow and video metadata insert
- Starter editor workspace and project save
- Roblox account linking marked as coming soon; future verification must use an official Roblox authorization flow

## Important
Do not add a Supabase service-role key to `.env` or any frontend variable. Never request or store a Roblox password.
