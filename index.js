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
