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
    const firstPlayback = playbackStatus.textContent === 'Conectando…';
    playing = true;
    showPlayback();
    renderStatus();
    if (firstPlayback) updateTrack(request);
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

  function showTrack(source) {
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
    title.textContent = name || 'privateclub';
    artist.textContent = performer;
    title.title = name;
    artist.title = performer;
  }

  async function updateTrack(currentRequest) {
    if (!audio.dataset.metadataUrl) return;
    try {
      const response = await fetch(audio.dataset.metadataUrl, {
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.timeout(5000)
      });
      if (!response.ok) throw new Error('Metadatos no disponibles');
      const stats = (await response.json()).icestats;
      if (!stats) throw new Error('Respuesta de Icecast no disponible');
      const sources = stats.source;
      const activeSources = Array.isArray(sources) ? sources : sources ? [sources] : [];
      const source = activeSources.find(source => sourceMount(source) === audio.dataset.mount);
      if (currentRequest === request) showTrack(source);
    } catch {
      if (currentRequest === request) showTrack();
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
      if (station === 'offline') showTrack();
    });
  }
  document.addEventListener('DOMContentLoaded', subscribe, { once: true });
  window.addEventListener('pagehide', function () { unsubscribe?.(); });
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) subscribe();
  });
})();
