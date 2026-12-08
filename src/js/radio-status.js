(function () {
  'use strict';

  if (window.top !== window.self) return;

  var icon = document.querySelector('.desktop-icon[data-section="radio"]');
  var image = icon.querySelector('img');
  var idleImage = image.getAttribute('src');
  var liveLabel = icon.querySelector('.radio-desktop-live');
  var announcement = document.getElementById('radio-announcement');
  var url = document.currentScript.dataset.eventsUrl;
  var state = url && 'EventSource' in window ? 'connecting' : 'unknown';
  var changes = new EventTarget();

  function setState(next) {
    if (next === state) return;
    var wasLive = state === 'live';
    state = next;
    var live = state === 'live';
    icon.classList.toggle('is-live', live);
    image.src = live ? image.dataset.liveSrc : idleImage;
    liveLabel.hidden = !live;
    if (live || (wasLive && state === 'offline')) {
      announcement.textContent = live ? 'Radio en vivo' : 'La transmisión ha terminado';
    } else {
      announcement.textContent = '';
    }
    changes.dispatchEvent(new Event('change'));
  }

  window.privateclubRadio = {
    subscribe: function (callback) {
      function notify() { callback(state); }
      changes.addEventListener('change', notify);
      notify();
      return function () { changes.removeEventListener('change', notify); };
    }
  };

  if (state !== 'connecting') return;
  var events;

  function connect() {
    events = new EventSource(url);
    events.addEventListener('station', function (event) {
      if (['live', 'offline', 'unknown'].includes(event.data)) setState(event.data);
    });
    events.addEventListener('error', function () { setState('unknown'); });
  }

  window.addEventListener('pagehide', function () { events.close(); });
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) connect();
  });
  connect();
})();
