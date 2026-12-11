document.addEventListener('DOMContentLoaded', () => {
  const postForm = document.getElementById('postForm');
  const postsContainer = document.getElementById('posts');
  const contentInput = document.getElementById('content');
  const trackInput = document.getElementById('music-track');
  const results = document.getElementById('music-results');
  const loginDialog = document.getElementById('loginDialog');
  const loginForm = document.getElementById('loginForm');
  const loginError = document.getElementById('loginError');
  const avatarInput = document.getElementById('profilePicture');
  const avatarPreview = document.getElementById('avatarPreview');
  const avatarPlaceholder = document.getElementById('avatarPlaceholder');
  const profileLink = document.getElementById('profileLink');
  const logoutButton = document.getElementById('logoutButton');
  let searchNumber = 0;
  let searchTimer;
  let pendingAvatar = '';
  let profile = loadProfile();

  function loadProfile() {
    if (localStorage.getItem('confessionWallSignedOut') === 'true') return null;
    return getSavedProfile();
  }

  function getSavedProfile() {
    try {
      const saved = JSON.parse(localStorage.getItem('confessionWallProfile') || 'null');
      return saved && saved.id && saved.username && saved.avatar ? saved : null;
    } catch {
      return null;
    }
  }

  function getDeviceId() {
    const savedProfile = getSavedProfile();
    if (savedProfile?.id) {
      localStorage.setItem('confessionWallDeviceId', savedProfile.id);
      return savedProfile.id;
    }
    const stored = localStorage.getItem('confessionWallDeviceId');
    if (stored) return stored;
    let id;
    if (crypto.randomUUID) {
      id = crypto.randomUUID();
    } else {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
      id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    localStorage.setItem('confessionWallDeviceId', id);
    return id;
  }

  function showAvatarPreview(src) {
    if (!src) {
      avatarPreview.hidden = true;
      avatarPreview.removeAttribute('src');
      avatarPlaceholder.hidden = false;
      return;
    }
    avatarPreview.src = src;
    avatarPreview.hidden = false;
    avatarPlaceholder.hidden = true;
  }

  function refreshProfileLink() {
    if (!profileLink || !logoutButton) return;
    profileLink.replaceChildren();
    if (profile) {
      const image = document.createElement('img');
      image.className = 'account-avatar';
      image.src = profile.avatar;
      image.alt = '';
      const label = document.createElement('span');
      label.textContent = profile.username;
      profileLink.append(image, label);
      logoutButton.hidden = false;
    } else {
      profileLink.textContent = 'Sign in';
      logoutButton.hidden = true;
    }
  }

  function openLogin() {
    if (!loginDialog) return;
    if (!loginDialog.open) loginDialog.showModal();
    loginError.textContent = '';
    const savedProfile = getSavedProfile();
    const returning = Boolean(savedProfile);
    pendingAvatar = savedProfile?.avatar || '';
    document.getElementById('profileUsername').value = savedProfile?.username || '';
    document.getElementById('profileUsername').disabled = returning;
    avatarInput.disabled = returning;
    document.getElementById('loginTitle').textContent = returning ? 'Sign in to your profile' : 'Create your profile';
    loginForm.querySelector('[type="submit"]').textContent = returning ? `Sign in as ${savedProfile.username}` : 'Create profile';
    avatarInput.value = '';
    showAvatarPreview(pendingAvatar);
  }

  function extractTrackId(value) {
    const input = (value || '').trim();
    if (/^[A-Za-z0-9]{22}$/.test(input)) return input;
    const match = input.match(/(?:open\.spotify\.com\/(?:intl-[a-z]{2}\/)?track\/|spotify:track:)([A-Za-z0-9]{22})/i);
    return match ? match[1] : null;
  }

  function setSelectedTrack(trackId) {
    let selected = document.getElementById('selectedTrack');
    if (!selected) {
      selected = document.createElement('input');
      selected.type = 'hidden';
      selected.id = 'selectedTrack';
      postForm.append(selected);
    }
    selected.value = trackId;
  }

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
  }

  function addAuthor(container, post) {
    const row = document.createElement('div');
    row.className = 'post-author';
    const avatar = document.createElement('span');
    avatar.className = 'post-avatar post-avatar-fallback';
    const avatarData = post.authorAvatar;
    if (typeof avatarData === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(avatarData)) {
      const image = document.createElement('img');
      image.className = 'post-avatar';
      image.src = avatarData;
      image.alt = '';
      row.append(image);
    } else {
      avatar.textContent = (post.authorName || post.title || '?').trim().slice(0, 1).toUpperCase();
      row.append(avatar);
    }
    const name = document.createElement('span');
    name.className = 'post-author-name';
    name.textContent = post.authorName || post.title || 'Anonymous';
    row.append(name);
    container.append(row);
  }

  function addSpotifyEmbed(container, trackId, height = 152) {
    if (!/^[A-Za-z0-9]{10,30}$/.test(trackId || '')) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'spotify-embed';
    const frame = document.createElement('iframe');
    frame.src = `https://open.spotify.com/embed/track/${encodeURIComponent(trackId)}`;
    frame.title = 'Spotify track';
    frame.width = '100%';
    frame.height = String(height);
    frame.style.border = '0';
    frame.style.borderRadius = '12px';
    frame.loading = 'lazy';
    frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    wrapper.append(frame);
    container.append(wrapper);
  }

  async function loadPosts() {
    if (!postsContainer) return;
    postsContainer.replaceChildren(Object.assign(document.createElement('div'), { className: 'loading-spinner', textContent: 'Loading posts…' }));
    try {
      const response = await fetch('/api/posts');
      const posts = await response.json();
      if (!response.ok) throw new Error(posts.error || 'Failed to load posts');
      postsContainer.replaceChildren();
      if (!posts.length) {
        const empty = document.createElement('div');
        empty.className = 'no-posts';
        empty.textContent = 'No posts yet. Be the first to share your thoughts!';
        postsContainer.append(empty);
        return;
      }
      for (const [index, post] of posts.entries()) {
        const card = document.createElement('article');
        card.className = 'post-card';
        card.style.setProperty('--index', String(index));
        const body = document.createElement('div');
        body.className = 'post-card-content';
        addAuthor(body, post);
        const time = document.createElement('time');
        time.className = 'post-date';
        time.dateTime = post.date;
        time.textContent = formatDate(post.date);
        const heading = document.createElement('h2');
        heading.textContent = 'Confession';
        const message = document.createElement('p');
        const text = post.content || '';
        message.textContent = `Message: ${text.length > 150 ? `${text.slice(0, 150)}…` : text}`;
        body.append(time, heading, message);
        addSpotifyEmbed(body, post.trackId);
        const more = document.createElement('a');
        more.className = 'read-more';
        more.href = `/post.html?id=${encodeURIComponent(post.id)}`;
        more.textContent = 'Read more';
        body.append(more);
        card.append(body);
        postsContainer.append(card);
        requestAnimationFrame(() => card.classList.add('visible'));
      }
    } catch (error) {
      console.error('Error loading posts:', error);
      const box = document.createElement('div');
      box.className = 'error-message';
      const message = document.createElement('p');
      message.textContent = error.message;
      const retry = document.createElement('button');
      retry.className = 'btn-retry';
      retry.textContent = 'Retry';
      retry.addEventListener('click', loadPosts);
      box.append(message, retry);
      postsContainer.replaceChildren(box);
    }
  }

  async function loadSinglePost() {
    const title = document.getElementById('postTitle');
    if (!title) return;
    const content = document.getElementById('postContent');
    const date = document.getElementById('postDate');
    const embed = document.getElementById('spotifyEmbed');
    const id = new URLSearchParams(location.search).get('id');
    if (!id) { location.replace('/'); return; }
    try {
      const response = await fetch(`/api/posts/${encodeURIComponent(id)}`);
      const post = await response.json();
      if (!response.ok) throw new Error(post.error || 'Post not found');
      addAuthor(document.getElementById('postAuthor'), post);
      title.textContent = 'Confession';
      content.textContent = post.content;
      date.textContent = formatDate(post.date);
      if (embed) addSpotifyEmbed(embed, post.trackId, 352);
      document.title = `${post.authorName || post.title} | Confession Wall`;
    } catch (error) {
      document.querySelector('.single-post').textContent = error.message;
    }
  }

  async function makeAvatarData(file) {
    if (!file || !file.type.startsWith('image/')) throw new Error('Choose an image file for your profile picture.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Choose an image smaller than 10 MB.');
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const item = new Image();
        item.onload = () => resolve(item);
        item.onerror = () => reject(new Error('This image could not be opened.'));
        item.src = objectUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      const side = Math.min(image.width, image.height);
      context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
      let quality = 0.82;
      let data = canvas.toDataURL('image/jpeg', quality);
      while (data.length > 125000 && quality > 0.35) {
        quality -= 0.1;
        data = canvas.toDataURL('image/jpeg', quality);
      }
      if (data.length > 130000) throw new Error('That picture is too detailed. Choose a smaller image.');
      return data;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  if (profileLink && logoutButton && loginDialog) {
    profileLink.addEventListener('click', event => {
      event.preventDefault();
      openLogin();
    });
    document.getElementById('closeLogin').addEventListener('click', () => loginDialog.close());
    loginDialog.addEventListener('click', event => {
      if (event.target === loginDialog) loginDialog.close();
    });
    logoutButton.addEventListener('click', () => {
      localStorage.setItem('confessionWallSignedOut', 'true');
      profile = null;
      refreshProfileLink();
    });
  }
  avatarInput?.addEventListener('change', async () => {
    const file = avatarInput.files?.[0];
    if (!file) return;
    loginError.textContent = '';
    try {
      pendingAvatar = await makeAvatarData(file);
      showAvatarPreview(pendingAvatar);
    } catch (error) {
      pendingAvatar = profile?.avatar || '';
      showAvatarPreview(pendingAvatar);
      loginError.textContent = error.message;
      avatarInput.value = '';
    }
  });
  loginForm?.addEventListener('submit', event => {
    event.preventDefault();
    const savedProfile = getSavedProfile();
    if (savedProfile) {
      profile = savedProfile;
      localStorage.removeItem('confessionWallSignedOut');
      refreshProfileLink();
      loginDialog.close();
      return;
    }
    const username = document.getElementById('profileUsername').value.trim();
    if (!username) {
      loginError.textContent = 'Enter a username.';
      return;
    }
    if (!pendingAvatar) {
      loginError.textContent = 'Choose a profile picture.';
      return;
    }
    profile = { id: getDeviceId(), username, avatar: pendingAvatar };
    localStorage.setItem('confessionWallProfile', JSON.stringify(profile));
    localStorage.removeItem('confessionWallSignedOut');
    refreshProfileLink();
    loginDialog.close();
  });

  if (trackInput && results) {
    trackInput.addEventListener('input', () => {
      const selected = document.getElementById('selectedTrack');
      if (selected) selected.remove();
      results.replaceChildren();
      const query = trackInput.value.trim();
      const requestNumber = ++searchNumber;
      clearTimeout(searchTimer);
      if (!query) return;
      const directTrackId = extractTrackId(query);
      if (directTrackId) {
        setSelectedTrack(directTrackId);
        results.textContent = 'Spotify track selected.';
        return;
      }
      results.textContent = 'Searching…';
      searchTimer = setTimeout(async () => {
        try {
          const response = await fetch(`/api/search-tracks?q=${encodeURIComponent(query)}`);
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || 'Track search failed');
          if (requestNumber !== searchNumber) return;
          results.replaceChildren();
          const tracks = data.tracks || [];
          if (!tracks.length) { results.textContent = 'No tracks found. Try another title or artist.'; return; }
          for (const track of tracks.slice(0, 2)) {
            const row = document.createElement('div');
            row.className = 'track';
            if (track.image) {
              const image = document.createElement('img');
              image.className = 'track-image';
              image.src = track.image;
              image.alt = `${track.name} album artwork`;
              image.width = 60; image.height = 60; image.loading = 'lazy';
              row.append(image);
            }
            const info = document.createElement('div'); info.className = 'track-info';
            const name = document.createElement('div'); name.className = 'track-name'; name.textContent = track.name;
            const artist = document.createElement('div'); artist.className = 'track-artist'; artist.textContent = (track.artists || []).join(', ');
            const duration = document.createElement('div'); duration.className = 'track-duration';
            if (track.duration_ms) { const seconds = Math.floor(track.duration_ms / 1000); duration.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; }
            info.append(name, artist, duration);
            const button = document.createElement('button'); button.type = 'button'; button.className = 'track-select'; button.textContent = 'Select';
            button.addEventListener('click', () => {
              trackInput.value = `${track.name} by ${(track.artists || []).join(', ')}`;
              results.replaceChildren();
              const selectedLabel = document.createElement('span'); selectedLabel.className = 'selected-track-label'; selectedLabel.textContent = `Selected: ${track.name} — ${(track.artists || []).join(', ')}`;
              results.append(selectedLabel);
              setSelectedTrack(track.id);
            });
            row.append(info, button); results.append(row);
          }
        } catch (error) {
          if (requestNumber === searchNumber) { results.replaceChildren(); results.textContent = error.message; }
        }
      }, 350);
    });
  }

  if (contentInput) {
    contentInput.maxLength = 5000;
    const counter = document.createElement('div');
    counter.className = 'char-counter';
    const updateCounter = () => { counter.textContent = `${contentInput.value.length} / 5000 characters`; };
    contentInput.closest('.form-group')?.append(counter);
    contentInput.addEventListener('input', updateCounter);
    updateCounter();
  }

  if (postForm) {
    postForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (!profile) {
        openLogin();
        loginError.textContent = 'Log in with a username and profile picture before posting.';
        return;
      }
      const trackId = document.getElementById('selectedTrack')?.value || extractTrackId(trackInput?.value);
      const button = postForm.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        const response = await fetch('/api/posts', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: profile.username,
            content: contentInput.value,
            trackId: trackId || null,
            authorId: profile.id,
            authorName: profile.username,
            authorAvatar: profile.avatar
          })
        });
        const post = await response.json();
        if (!response.ok) throw new Error(post.error || 'Could not publish post');
        postForm.reset();
        document.getElementById('selectedTrack')?.remove();
        if (results) results.replaceChildren();
        alert('Post saved successfully.');
        await loadPosts();
      } catch (error) {
        console.error('Error creating post:', error);
        alert(error.message);
      } finally {
        button.disabled = false;
      }
    });
    loadPosts();
  } else {
    loadSinglePost();
  }

  refreshProfileLink();
});
