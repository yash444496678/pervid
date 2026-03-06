// ===== Data Layer =====
const STORAGE_KEY = 'videoPlaylists';

// In-memory store for Object URLs (keyed by video id)
const videoObjectURLs = {};

function loadData() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore parse errors */ }
    return { playlists: [], activePlaylistId: null, activeVideoId: null };
}

function saveData(data) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
        alert('Storage is full. Try removing some videos.');
    }
}

function generateId() {
    return 'pl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
}

function generateVideoId() {
    return 'vid_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
}

// ===== DOM References =====
const $sidebar = document.getElementById('playlist-list');
const $playerContainer = document.getElementById('player-container');
const $player = document.getElementById('player');
const $playerEmpty = document.getElementById('player-empty');
const $btnFullscreen = document.getElementById('btn-fullscreen');
const $nowPlaying = document.getElementById('now-playing');
const $videoSection = document.getElementById('video-section');
const $playlistTitle = document.getElementById('playlist-title');
const $videoList = document.getElementById('video-list');
const $videoFileInput = document.getElementById('video-file-input');
const $emptyState = document.getElementById('empty-state');
const $btnNewPlaylist = document.getElementById('btn-new-playlist');
const $modalOverlay = document.getElementById('modal-overlay');
const $playlistNameInput = document.getElementById('playlist-name-input');
const $btnModalCreate = document.getElementById('btn-modal-create');
const $btnModalCancel = document.getElementById('btn-modal-cancel');

// ===== Playlist CRUD =====
function createPlaylist(name) {
    const data = loadData();
    const pl = {
        id: generateId(),
        name: name.trim(),
        videos: []
    };
    data.playlists.push(pl);
    data.activePlaylistId = pl.id;
    data.activeVideoId = null;
    saveData(data);
    renderApp();
}

function deletePlaylist(playlistId) {
    const data = loadData();
    // Revoke object URLs for videos in this playlist
    const pl = data.playlists.find(p => p.id === playlistId);
    if (pl) {
        pl.videos.forEach(v => {
            if (videoObjectURLs[v.id]) {
                URL.revokeObjectURL(videoObjectURLs[v.id]);
                delete videoObjectURLs[v.id];
            }
        });
    }
    data.playlists = data.playlists.filter(p => p.id !== playlistId);
    if (data.activePlaylistId === playlistId) {
        data.activePlaylistId = data.playlists.length > 0 ? data.playlists[0].id : null;
        data.activeVideoId = null;
    }
    saveData(data);
    renderApp();
}

function setActivePlaylist(playlistId) {
    const data = loadData();
    data.activePlaylistId = playlistId;
    data.activeVideoId = null;
    saveData(data);
    renderApp();
}

function getActivePlaylist(data) {
    return data.playlists.find(p => p.id === data.activePlaylistId) || null;
}

// ===== Video CRUD =====
function addVideosFromFiles(files) {
    const data = loadData();
    const playlist = getActivePlaylist(data);
    if (!playlist) return;

    for (const file of files) {
        if (!file.type.startsWith('video/')) continue;

        const videoId = generateVideoId();
        const objectURL = URL.createObjectURL(file);
        videoObjectURLs[videoId] = objectURL;

        playlist.videos.push({
            id: videoId,
            title: file.name.replace(/\.[^/.]+$/, ''),
            addedAt: Date.now(),
            size: file.size
        });
    }

    saveData(data);
    renderVideoList();
    renderSidebar();
}

function removeVideo(videoId) {
    const data = loadData();
    const playlist = getActivePlaylist(data);
    if (!playlist) return;

    playlist.videos = playlist.videos.filter(v => v.id !== videoId);

    if (videoObjectURLs[videoId]) {
        URL.revokeObjectURL(videoObjectURLs[videoId]);
        delete videoObjectURLs[videoId];
    }

    if (data.activeVideoId === videoId) {
        data.activeVideoId = null;
    }
    saveData(data);
    renderVideoList();
    renderPlayer();
}

function playVideo(videoId) {
    const data = loadData();
    data.activeVideoId = videoId;
    saveData(data);
    renderPlayer();
    renderVideoList();
}

// ===== Fullscreen =====
function toggleFullscreen() {
    if (document.fullscreenElement) {
        document.exitFullscreen();
    } else {
        $playerContainer.requestFullscreen().catch(() => {});
    }
}

// ===== Rendering =====
function renderSidebar() {
    const data = loadData();
    if (data.playlists.length === 0) {
        $sidebar.innerHTML = '<div style="color:var(--text-muted);text-align:center;padding:20px;font-size:0.88rem;">No playlists yet</div>';
        return;
    }

    $sidebar.innerHTML = data.playlists.map(pl => {
        const isActive = pl.id === data.activePlaylistId;
        const count = pl.videos.length;
        return `
            <div class="playlist-item ${isActive ? 'active' : ''}" data-id="${pl.id}">
                <div class="playlist-item-info">
                    <span class="playlist-item-name">${escapeHtml(pl.name)}</span>
                    <span class="playlist-item-count">${count} video${count !== 1 ? 's' : ''}</span>
                </div>
                <button class="btn-delete" data-delete-id="${pl.id}" title="Delete playlist">&times;</button>
            </div>
        `;
    }).join('');
}

function renderVideoList() {
    const data = loadData();
    const playlist = getActivePlaylist(data);

    if (!playlist) {
        $videoSection.classList.add('hidden');
        $emptyState.classList.remove('hidden');
        $emptyState.querySelector('p').textContent = 'Create a playlist to get started!';
        return;
    }

    $videoSection.classList.remove('hidden');
    $emptyState.classList.add('hidden');
    $playlistTitle.textContent = playlist.name;

    if (playlist.videos.length === 0) {
        $videoList.innerHTML = '<div class="video-list-empty">No videos yet. Add some from your device!</div>';
        return;
    }

    $videoList.innerHTML = playlist.videos.map(v => {
        const isPlaying = v.id === data.activeVideoId;
        const hasFile = !!videoObjectURLs[v.id];
        return `
            <div class="video-item ${isPlaying ? 'playing' : ''}" data-video-id="${v.id}">
                <div class="video-thumb">${hasFile ? '&#9654;' : '&#9888;'}</div>
                <div class="video-info">
                    <div class="video-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);">${hasFile ? formatSize(v.size) : 'File lost - re-add video'}</div>
                </div>
                <div class="video-actions">
                    <button class="btn-play" data-play-id="${v.id}" title="Play" ${!hasFile ? 'disabled style="opacity:0.3"' : ''}>&#9654;</button>
                    <button class="btn-remove" data-remove-id="${v.id}" title="Remove">&times;</button>
                </div>
            </div>
        `;
    }).join('');
}

function renderPlayer() {
    const data = loadData();
    const playlist = getActivePlaylist(data);

    if (!data.activeVideoId || !playlist) {
        $player.src = '';
        $player.classList.remove('active');
        $btnFullscreen.classList.remove('active');
        $playerEmpty.classList.remove('hidden');
        $nowPlaying.textContent = '';
        return;
    }

    const video = playlist.videos.find(v => v.id === data.activeVideoId);
    const objectURL = videoObjectURLs[data.activeVideoId];

    if (!video || !objectURL) {
        $player.src = '';
        $player.classList.remove('active');
        $btnFullscreen.classList.remove('active');
        $playerEmpty.classList.remove('hidden');
        $nowPlaying.textContent = '';
        return;
    }

    $playerEmpty.classList.add('hidden');
    $player.classList.add('active');
    $btnFullscreen.classList.add('active');
    $player.src = objectURL;
    $player.play().catch(() => {});
    $nowPlaying.textContent = 'Now playing: ' + video.title;
}

function renderApp() {
    renderSidebar();
    renderVideoList();
    renderPlayer();
}

// ===== Utility =====
function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function formatSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

// ===== Modal =====
function openModal() {
    $modalOverlay.classList.remove('hidden');
    $playlistNameInput.value = '';
    $playlistNameInput.focus();
}

function closeModal() {
    $modalOverlay.classList.add('hidden');
}

function handleCreateFromModal() {
    const name = $playlistNameInput.value.trim();
    if (!name) {
        $playlistNameInput.style.borderColor = 'var(--accent)';
        $playlistNameInput.focus();
        return;
    }
    $playlistNameInput.style.borderColor = '';
    closeModal();
    createPlaylist(name);
}

// ===== Event Listeners =====
$btnNewPlaylist.addEventListener('click', openModal);
$btnModalCancel.addEventListener('click', closeModal);
$btnModalCreate.addEventListener('click', handleCreateFromModal);

$modalOverlay.addEventListener('click', (e) => {
    if (e.target === $modalOverlay) closeModal();
});

$playlistNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleCreateFromModal();
    if (e.key === 'Escape') closeModal();
});

// Sidebar event delegation
$sidebar.addEventListener('click', (e) => {
    const deleteBtn = e.target.closest('[data-delete-id]');
    if (deleteBtn) {
        e.stopPropagation();
        const id = deleteBtn.dataset.deleteId;
        if (confirm('Delete this playlist?')) {
            deletePlaylist(id);
        }
        return;
    }

    const item = e.target.closest('.playlist-item');
    if (item) {
        setActivePlaylist(item.dataset.id);
    }
});

// Video list event delegation
$videoList.addEventListener('click', (e) => {
    const playBtn = e.target.closest('[data-play-id]');
    if (playBtn && !playBtn.disabled) {
        playVideo(playBtn.dataset.playId);
        return;
    }

    const removeBtn = e.target.closest('[data-remove-id]');
    if (removeBtn) {
        removeVideo(removeBtn.dataset.removeId);
        return;
    }

    const item = e.target.closest('.video-item');
    if (item && videoObjectURLs[item.dataset.videoId]) {
        playVideo(item.dataset.videoId);
    }
});

// Add video files
$videoFileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        addVideosFromFiles(e.target.files);
        e.target.value = '';
    }
});

// Fullscreen button
$btnFullscreen.addEventListener('click', toggleFullscreen);

// Double-click video to fullscreen
$player.addEventListener('dblclick', toggleFullscreen);

// Auto-play next video when current ends
$player.addEventListener('ended', () => {
    const data = loadData();
    const playlist = getActivePlaylist(data);
    if (!playlist || !data.activeVideoId) return;

    const idx = playlist.videos.findIndex(v => v.id === data.activeVideoId);
    if (idx >= 0 && idx < playlist.videos.length - 1) {
        const nextVideo = playlist.videos[idx + 1];
        if (videoObjectURLs[nextVideo.id]) {
            playVideo(nextVideo.id);
        }
    }
});

// ===== Init =====
renderApp();
