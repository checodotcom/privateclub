(function () {
  'use strict';

  const audio = document.getElementById('radio-audio');
  const toggle = document.getElementById('radio-toggle');
  const status = document.getElementById('radio-status');
  const playbackStatus = document.getElementById('radio-playback-status');
  const volume = document.getElementById('radio-volume');
  const volumeValue = document.getElementById('radio-volume-value');
  const title = document.getElementById('radio-title');
  const artist = document.getElementById('radio-artist');
  let request = 0;
  const stationLabels = {
    connecting: 'Comprobando…',
    live: 'En vivo',
    offline: 'Sin transmisión',
    unknown: 'Desconectado'
  };
  let station = 'connecting';
  let playing = false;

  const trackInterval = 10000;
  let trackTimer;
  let trackRequest;
  let candidate;

  function stopTrackUpdates() {
    clearTimeout(trackTimer);
    trackTimer = undefined;
    trackRequest?.abort();
    trackRequest = undefined;
    candidate = undefined;
  }

  function renderStatus() {
    const label = playing && station === 'unknown' ? stationLabels.live : stationLabels[station];
    if (status.textContent !== label) status.textContent = label;
  }

  function showPlayback(message = '') {
    if (playbackStatus.textContent !== message) playbackStatus.textContent = message;
  }

  function setPlaybackControl(active) {
    const label = active ? 'Detener' : 'Escuchar en vivo';
    toggle.classList.toggle('is-playing', active);
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }

  function stop(message) {
    request += 1;
    playing = false;
    stopTrackUpdates();
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    setPlaybackControl(false);
    showPlayback(message);
    renderStatus();
  }

  toggle.addEventListener('click', async function () {
    if (audio.hasAttribute('src')) {
      stop();
      return;
    }

    const currentRequest = ++request;
    setPlaybackControl(true);
    showPlayback('Conectando…');
    audio.src = audio.dataset.streamUrl;

    try {
      await audio.play();
    } catch {
      if (currentRequest === request) stop('No se pudo conectar. Intenta de nuevo.');
    }
  });

  audio.addEventListener('playing', function () {
    if (!audio.hasAttribute('src')) return;
    playing = true;
    showPlayback();
    renderStatus();
    updateTrack();
  });
  audio.addEventListener('pause', function () {
    if (audio.paused) {
      playing = false;
      stopTrackUpdates();
      renderStatus();
    }
  });
  audio.addEventListener('waiting', function () {
    if (playing) showPlayback('Reconectando…');
  });
  audio.addEventListener('error', function () {
    if (audio.hasAttribute('src')) stop('Se perdió la conexión. Intenta de nuevo.');
  });
  audio.addEventListener('ended', function () {
    stop('La reproducción terminó.');
  });

  const initialVolume = Number(volume.value) / 100;
  audio.volume = initialVolume;
  if (audio.volume === initialVolume) {
    function syncVolume() {
      const percent = Math.round(audio.volume * 100);
      volume.value = percent;
      volumeValue.textContent = percent + '%';
      volume.setAttribute('aria-valuetext', percent + '%');
    }
    syncVolume();
    audio.addEventListener('volumechange', syncVolume);
    volume.addEventListener('input', function () {
      audio.volume = Number(volume.value) / 100;
      syncVolume();
    });
  } else {
    volume.closest('label').hidden = true;
    volumeValue.textContent = 'del dispositivo';
    document.getElementById('radio-device-volume').hidden = false;
  }

  function sourceMount(source) {
    if (source.mount) return source.mount;
    try {
      return new URL(source.listenurl).pathname;
    } catch {
      return '';
    }
  }

  function readTrack(source) {
    let name = (source?.title || source?.['display-title'] || '').trim();
    let performer = (source?.artist || '').trim();
    const separator = ' - ';
    if (performer && name.startsWith(performer + separator)) {
      name = name.slice(performer.length + separator.length);
    } else if (!performer && name.includes(separator)) {
      const split = name.indexOf(separator);
      performer = name.slice(0, split).trim();
      name = name.slice(split + separator.length).trim();
    }
    return { name, performer };
  }

  function showTrack(name = '', performer = '') {
    title.textContent = name || 'privateclub';
    artist.textContent = performer;
    title.title = name;
    artist.title = performer;
  }

  async function updateTrack() {
    if (!playing || station === 'offline' || !audio.dataset.metadataUrl || trackRequest || trackTimer) return;
    const controller = new AbortController();
    trackRequest = controller;
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(audio.dataset.metadataUrl, {
        cache: 'no-store',
        credentials: 'omit',
        signal: controller.signal
      });
      if (!response.ok) throw new Error('Metadatos no disponibles');
      const sources = (await response.json()).icestats?.source;
      if (trackRequest !== controller) return;
      const activeSources = Array.isArray(sources) ? sources : sources ? [sources] : [];
      const source = activeSources.find(source => sourceMount(source) === audio.dataset.mount);
      const track = readTrack(source);
      // Two consecutive matching samples confirm the track heard on air.
      if (track.name && track.name === candidate?.name && track.performer === candidate.performer
          && (title.title !== track.name || artist.title !== track.performer)) {
        showTrack(track.name, track.performer);
      }
      candidate = track;
    } catch {
      if (trackRequest === controller) candidate = undefined;
    } finally {
      clearTimeout(timeout);
      if (trackRequest === controller) {
        trackRequest = undefined;
        trackTimer = setTimeout(() => {
          trackTimer = undefined;
          updateTrack();
        }, trackInterval);
      }
    }
  }

  let unsubscribe;
  function subscribe() {
    let feed;
    try { feed = window.top.privateclubRadio; } catch (error) { /* A different site embedded the player. */ }
    if (!feed) {
      station = 'unknown';
      renderStatus();
      return;
    }
    unsubscribe = feed.subscribe(function (state) {
      station = state;
      renderStatus();
      if (station === 'offline') {
        stopTrackUpdates();
        showTrack();
      } else if (station === 'live') {
        updateTrack();
      }
    });
  }
  document.addEventListener('DOMContentLoaded', subscribe, { once: true });
  window.addEventListener('pagehide', function () {
    playing = false;
    stopTrackUpdates();
    unsubscribe?.();
  });
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) {
      playing = !audio.paused && !audio.ended;
      subscribe();
      updateTrack();
    }
  });
})();
