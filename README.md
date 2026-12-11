# Confession Wall

An Express app with static pages in `public/`, Supabase-backed posts, and server-side track search through Captapi.

## Configure Supabase

1. Create a Supabase project.
2. Open the SQL Editor and run [`supabase-schema.sql`](./supabase-schema.sql).
3. Copy the project URL and a Supabase publishable key (or legacy anon key). The app calls Supabase through its server API, so these values belong in server environment variables.

For local development, copy `.env.example` to `.env` and fill in the values. Keep `.env` private. Do not use a Supabase `service_role` or secret key for this app.

## Upload to GitHub

Create an empty repository on GitHub, then push this project from its folder:

```sh
git init
git add .
git commit -m "Prepare Confession Wall for deployment"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

The ignore rules keep `.env`, local dependencies, and local post data out of the repository. The example environment file, Supabase schema, Vercel config, and npm lockfile should be committed.

## Deploy with Vercel

1. In Vercel, import the GitHub repository. The project uses `vercel.json` to route requests to the Express app; no framework preset or custom build command is needed.
2. In Vercel project settings, add these environment variables for Production (and Preview/Development if needed):
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `CAPTAPI_API_KEY` (needed for track search)
   - `SUPABASE_POSTS_TABLE=posts` and `SUPABASE_PROFILES_TABLE=profiles` (optional; these are the defaults)
3. Deploy. After changing environment variables, redeploy so the new values take effect.

`PORT` is only needed for local development; Vercel supplies its own runtime port.

## Run locally

```sh
npm install
npm start
```

Then open `http://localhost:3000`.
