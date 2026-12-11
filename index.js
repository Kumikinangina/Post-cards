const express = require('express');
const path = require('path');
const axios = require('axios');
const fs = require('fs');

// Read local .env values without adding a runtime dependency. Deployment
// platforms should provide the same values through their environment settings.
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^("|')(.*)\1$/, '$2');
    }
  }
}

const app = express();
const port = Number(process.env.PORT || 3000);
const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '');
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const postsTable = process.env.SUPABASE_POSTS_TABLE || 'posts';
const profilesTable = process.env.SUPABASE_PROFILES_TABLE || 'profiles';

app.use(express.json({ limit: '192kb' }));
app.use(express.static(path.join(__dirname, 'public')));

function requireSupabase(req, res, next) {
  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).json({ error: 'Post storage is not configured. Set SUPABASE_URL and a Supabase server key.' });
  }
  next();
}

function supabaseHeaders(extra = {}) {
  const headers = { apikey: supabaseKey, ...extra };
  // Legacy anon JWTs are valid bearer tokens; new sb_publishable keys are sent only as apikey.
  if (supabaseKey.startsWith('eyJ')) headers.Authorization = `Bearer ${supabaseKey}`;
  return headers;
}

function toApiPost(row) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    trackId: row.track_id || null,
    authorId: row.author_id || null,
    authorName: row.author_name || row.title,
    authorAvatar: row.author_avatar || null,
    date: row.created_at
  };
}

const postColumns = 'id,title,content,track_id,author_id,author_name,author_avatar,created_at';

app.get('/api/posts', requireSupabase, async (req, res) => {
  try {
    const response = await axios.get(`${supabaseUrl}/rest/v1/${encodeURIComponent(postsTable)}`, {
      headers: supabaseHeaders(), params: { select: postColumns, order: 'created_at.desc' }, timeout: 10000
    });
    res.json(response.data.map(toApiPost));
  } catch (error) {
    console.error('Supabase list posts failed:', error.response?.data || error.message);
    res.status(502).json({ error: 'Could not load posts from Supabase.' });
  }
});

app.get('/api/posts/:id', requireSupabase, async (req, res) => {
  try {
    const response = await axios.get(`${supabaseUrl}/rest/v1/${encodeURIComponent(postsTable)}`, {
      headers: supabaseHeaders(), params: { select: postColumns, id: `eq.${req.params.id}`, limit: 1 }, timeout: 10000
    });
    if (!response.data.length) return res.status(404).json({ error: 'Post not found' });
    res.json(toApiPost(response.data[0]));
  } catch (error) {
    console.error('Supabase get post failed:', error.response?.data || error.message);
    res.status(502).json({ error: 'Could not load the post from Supabase.' });
  }
});

app.post('/api/posts', requireSupabase, async (req, res) => {
  const authorId = typeof req.body?.authorId === 'string' ? req.body.authorId.trim() : '';
  const authorName = typeof req.body?.authorName === 'string' ? req.body.authorName.trim() : '';
  const authorAvatar = typeof req.body?.authorAvatar === 'string' ? req.body.authorAvatar : '';
  const title = authorName;
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const suppliedTrackId = typeof req.body?.trackId === 'string' ? req.body.trackId.trim() : '';
  const trackId = suppliedTrackId || null;
  const validAuthorId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(authorId);
  const validAvatar = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(authorAvatar) && authorAvatar.length <= 130000;
  if (!validAuthorId || !title || title.length > 80 || !validAvatar || !content || content.length > 5000 || (trackId && !/^[A-Za-z0-9]{10,30}$/.test(trackId))) {
    return res.status(400).json({ error: 'Log in with a username and profile picture, then enter a message. A Spotify track is optional.' });
  }
  try {
    await axios.post(`${supabaseUrl}/rest/v1/${encodeURIComponent(profilesTable)}`, {
      id: authorId, username: authorName, avatar: authorAvatar
    }, { headers: supabaseHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }), params: { on_conflict: 'id' }, timeout: 10000 });
    const response = await axios.post(`${supabaseUrl}/rest/v1/${encodeURIComponent(postsTable)}`, {
      title, content, track_id: trackId,
      author_id: authorId, author_name: authorName, author_avatar: authorAvatar
    }, { headers: supabaseHeaders({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), params: { select: postColumns }, timeout: 10000 });
    res.status(201).json(toApiPost(response.data[0]));
  } catch (error) {
    console.error('Supabase create post failed:', error.response?.data || error.message);
    res.status(502).json({ error: 'Could not save the post to Supabase. Check the table and database permissions.' });
  }
});

app.get('/api/search-tracks', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query) return res.status(400).json({ error: 'Enter a song title or artist to search.' });
  if (query.length > 100) return res.status(400).json({ error: 'Search query is too long' });
  const apiKey = process.env.CAPTAPI_API_KEY;
  if (!apiKey || apiKey === 'YOUR_CAPTAPI_API_KEY') return res.status(503).json({ error: 'Track search is not configured. Set CAPTAPI_API_KEY in the local .env file.' });
  try {
    const response = await axios.get('https://api.captapi.com/v1/spotify/search', {
      headers: { Authorization: `Bearer ${apiKey}` },
      params: { q: query, type: 'tracks', limit: 2, cache: true }, timeout: 15000
    });
    const payload = response.data;
    const candidates = payload?.tracks?.items || payload?.tracks || payload?.results || payload?.data?.tracks?.items || payload?.data?.tracks || payload?.data?.results || payload?.data || payload?.items || [];
    const tracks = (Array.isArray(candidates) ? candidates : []).slice(0, 2).map(track => {
      const artistValue = track.artists || track.artist || track.artist_name || track.artists_names;
      const artists = Array.isArray(artistValue) ? artistValue.map(item => typeof item === 'string' ? item : item?.name).filter(Boolean) : (artistValue ? [typeof artistValue === 'string' ? artistValue : artistValue.name].filter(Boolean) : []);
      const images = track.album?.images || track.images;
      const image = Array.isArray(images) && images.length
        ? (images[0]?.url || images[0])
        : (track.album?.image || track.image || track.cover || track.cover_url || track.album_image);
      const durationValue = track.duration_ms || track.durationMs || track.duration;
      const durationMs = typeof durationValue === 'string' && durationValue.includes(':')
        ? durationValue.split(':').reduce((total, part) => total * 60 + Number(part), 0) * 1000
        : Number(durationValue) || 0;
      return { id: track.id || track.track_id || track.trackId, name: track.name || track.title || track.track_name, artists, image: typeof image === 'string' ? image : null, duration_ms: durationMs || null };
    }).filter(track => track.id && track.name);
    res.json({ tracks });
  } catch (error) {
    console.error('Captapi search failed:', { status: error.response?.status || null, details: error.response?.data || error.message });
    if (error.response?.status === 401 || error.response?.status === 403) return res.status(502).json({ error: 'Captapi rejected the API key. Check CAPTAPI_API_KEY in .env.' });
    if (error.code === 'ECONNABORTED' || !error.response) return res.status(502).json({ error: 'Could not reach Captapi. Check the server connection and try again.' });
    res.status(502).json({ error: 'Captapi could not complete the track search. Try again later.' });
  }
});

if (require.main === module) {
  app.listen(port, '0.0.0.0', () => console.log(`Confession Wall listening on port ${port}`));
}
module.exports = app;
