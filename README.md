# Confession Wall

An Express app with static pages in `public/`, Supabase-backed posts, and server-side track search through Captapi.

## Configure database
[.....]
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

The ignore rules keep `.env`, local dependencies, and local post data out of the repository. The example environment file, db schema, Vercel config, and npm lockfile should be committed.

## Deploy with Vercel

1. In Vercel, import the GitHub repository. The project uses `vercel.json` to route requests to the Express app; no framework preset or custom build command is needed.

2. Deploy. After changing environment variables, redeploy so the new values take effect.

`PORT` is only needed for local development; Vercel supplies its own runtime port.

## Run locally

```sh
npm install
npm start
```

Then open `http://localhost:3000`.
