(function() {
  const TRANSITION_MS = 220;

  const AUDIO_CONFIG = {
    music: { label: 'Music', src: 'sound/bgm.m4a', volume: 0.48, loop: true },
    uiFeedback: { label: 'SFX', src: 'sound/ui-panelslide.mp3', volume: 0.62, loop: false },
    crowdChatter: { label: 'Crowd', src: 'sound/crowd-chatter.mp3', volume: 0.36, loop: true }
  };

  const tracks = {};
  const sfxAudio = new Set();
  let isOpen = false;
  let hideTimer = null;
  let lastFocusedElement = null;

  function createTrack(config) {
    if (!config.src) {
      return null;
    }

    const audio = new Audio(config.src);
    audio.preload = 'auto';
    audio.loop = config.loop;
    audio.volume = config.volume;
    return audio;
  }

  function registerSfxAudio(audio) {
    if (!audio) {
      return;
    }

    audio.volume = AUDIO_CONFIG.uiFeedback.volume;
    sfxAudio.add(audio);
  }

  function playTrack(trackName) {
    const audio = tracks[trackName];
    if (!audio) {
      return;
    }

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  }

  function playTrackFromStart(trackName) {
    const audio = tracks[trackName];
    if (!audio) {
      return;
    }

    audio.pause();
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  }

  function getFocusableElements(panel) {
    return Array.from(
      panel.querySelectorAll('button, input, [href], select, textarea, [tabindex]:not([tabindex="-1"])')
    ).filter((element) => !element.hasAttribute('disabled'));
  }

  function syncTrackVolume(trackName, value) {
    const normalizedValue = Math.max(0, Math.min(1, value / 100));
    AUDIO_CONFIG[trackName].volume = normalizedValue;

    if (tracks[trackName]) {
      tracks[trackName].volume = normalizedValue;
    }

    if (trackName === 'uiFeedback') {
      sfxAudio.forEach((audio) => {
        audio.volume = normalizedValue;
      });
    }
  }

  function syncSliderFill(slider) {
    const min = Number(slider.min || 0);
    const max = Number(slider.max || 100);
    const value = Number(slider.value || 0);
    const progress = max === min ? 0 : ((value - min) / (max - min)) * 100;

    slider.style.setProperty('--slider-fill', `${progress}%`);
  }

  function showElements(backdrop, panel) {
    clearTimeout(hideTimer);
    backdrop.hidden = false;
    panel.hidden = false;

    requestAnimationFrame(() => {
      backdrop.classList.add('is-visible');
      panel.classList.add('is-open');
    });
  }

  function hideElements(backdrop, panel) {
    clearTimeout(hideTimer);
    backdrop.classList.remove('is-visible');
    panel.classList.remove('is-open');

    hideTimer = window.setTimeout(() => {
      backdrop.hidden = true;
      panel.hidden = true;
    }, TRANSITION_MS);
  }

  function init() {
    Object.entries(AUDIO_CONFIG).forEach(([key, config]) => {
      tracks[key] = createTrack(config);
    });

    const fab = document.getElementById('settings-fab');
    const backdrop = document.getElementById('settings-backdrop');
    const panel = document.getElementById('settings-panel');
    const closeButton = document.getElementById('settings-close');
    const sliders = panel.querySelectorAll('input[type="range"]');
    const introOverlay = document.getElementById('intro-overlay');

    function openPanel() {
      if (isOpen || fab.hidden) {
        return;
      }

      isOpen = true;
      lastFocusedElement = document.activeElement;
      document.body.classList.add('settings-open');
      playTrackFromStart('uiFeedback');
      showElements(backdrop, panel);
      window.setTimeout(() => {
        closeButton.focus();
      }, 20);
    }

    function closePanel() {
      if (!isOpen) {
        return;
      }

      isOpen = false;
      document.body.classList.remove('settings-open');
      playTrackFromStart('uiFeedback');
      hideElements(backdrop, panel);

      if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        lastFocusedElement.focus();
      } else {
        fab.focus();
      }
    }

    function handleKeydown(event) {
      if (!isOpen) {
        return;
      }

      event.stopPropagation();

      if (event.key === 'Escape') {
        event.preventDefault();
        closePanel();
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const focusableElements = getFocusableElements(panel);
      if (focusableElements.length === 0) {
        event.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
        return;
      }

      if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    function stopOverlayPropagation(event) {
      if (isOpen) {
        event.stopPropagation();
      }
    }

    fab.addEventListener('click', openPanel);
    closeButton.addEventListener('click', closePanel);
    backdrop.addEventListener('click', closePanel);

    backdrop.addEventListener('wheel', stopOverlayPropagation, { passive: false });
    panel.addEventListener('wheel', stopOverlayPropagation, { passive: false });
    backdrop.addEventListener('pointerdown', stopOverlayPropagation);
    panel.addEventListener('pointerdown', stopOverlayPropagation);

    sliders.forEach((slider) => {
      syncSliderFill(slider);
      slider.addEventListener('input', (event) => {
        syncSliderFill(event.currentTarget);
        syncTrackVolume(event.currentTarget.dataset.track, Number(event.currentTarget.value));
      });
    });

    document.addEventListener('keydown', handleKeydown, true);
    if (introOverlay && !introOverlay.hidden) {
      playTrack('music');
    }

    window.partySettings = {
      open: openPanel,
      close: closePanel,
      audio: {
        config: AUDIO_CONFIG,
        tracks,
        play: playTrack,
        registerSfxAudio
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
    return;
  }

  init();
})();

document.querySelectorAll('input[type="range"]').forEach(el => {
  console.log(el, window.getComputedStyle(el).getPropertyValue('--slider-thumb'));
});
