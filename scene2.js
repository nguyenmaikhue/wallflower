(function() {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SCENE2_HASH = '#scene2';
  const TOP_RETURN_DELAY_MS = 2000;
  const WALLFLOWER_SCROLL_Y_OFFSET = -250;
  const WALLFLOWER_SCROLL_FRAME_COUNT = 5;
  const WALLFLOWER_SCROLL_START_PROGRESS = 0.93;

  const SCENE2_SFX = {
    huh: 'sound/huh.mp3'
  };

  const HOVER_COPY = {
    'scene2-earphone': 'Jealous... I left mine at home.',
    'scene2-cat-hair': "Wonder if that's from a tabby or what?",
    'scene2-screen1': "Hmmm,... that album cover looks familiar.",
    'scene2-screen2': "The signal here is too bad for texting though.",
    'scene2-screen3': "Aw, that's suck.",
    'scene2-pant-scuff-left': "Another one!",
    'scene2-pant-scuff-right': "There's a mark.",
    'scene2-pant-stain': 'Oh, right... it rained outside earlier.'
  };

  const SCREEN_SPOT_IDS = ['scene2-screen1', 'scene2-screen2', 'scene2-screen3'];
  const SCREEN_HOVER_PATH = {
    start: { x: -0.72, y: 1.3 },
    c1: { x: -0.18, y: 1.38 },
    c2: { x: 1.18, y: 1.38 },
    end: { x: 1.72, y: 1.3 }
  };

  const CAT_HAIR_HOVER_PATH = {
    start: { x: -0.95, y: 0.08 },
    c1: { x: -0.32, y: -0.05 },
    c2: { x: 1.32, y: -0.05 },
    end: { x: 1.95, y: 0.07 }
  };

  const EARPHONE_HOVER_PATH = {
    start: { x: -1.1, y: 1.04 },
    c1: { x: -0.36, y: 1.16 },
    c2: { x: 1.26, y: 1.18 },
    end: { x: 1.8, y: 1.02 }
  };

  const PANT_SCUFF_LEFT_HOVER_PATH = {
    start: { x: -0.15, y: 0.88 },
    c1: { x: 0.14, y: 1.02 },
    c2: { x: 0.74, y: 1.02 },
    end: { x: 1.15, y: 0.42 }
  };

  const PANT_SCUFF_RIGHT_HOVER_PATH = {
    start: { x: -0.08, y: 0.34 },
    c1: { x: 0.28, y: 0.15 },
    c2: { x: 0.86, y: 0.2 },
    end: { x: 1.18, y: 0.56 }
  };

  const PANT_STAIN_HOVER_PATH = {
    start: { x: -0.22, y: 0.78 },
    c1: { x: 0.14, y: 0.9 },
    c2: { x: 0.72, y: 0.9 },
    end: { x: 1.22, y: 0.68 }
  };

  const HOVER_SPOTS = [
    createHoverSpot('scene2-cat-hair', 21, 13, CAT_HAIR_HOVER_PATH),
    createHoverSpot('scene2-screen1', 54, 28, SCREEN_HOVER_PATH),
    createHoverSpot('scene2-screen2', 58, 30, SCREEN_HOVER_PATH),
    createHoverSpot('scene2-screen3', 52, 28, SCREEN_HOVER_PATH),
    createHoverSpot('scene2-earphone', 44, 28, EARPHONE_HOVER_PATH),
    createHoverSpot('scene2-pant-scuff-left', 38, 24, PANT_SCUFF_LEFT_HOVER_PATH),
    createHoverSpot('scene2-pant-scuff-right', 38, 24, PANT_SCUFF_RIGHT_HOVER_PATH),
    createHoverSpot('scene2-pant-stain', 42, 10, PANT_STAIN_HOVER_PATH)
  ];

  const state = {
    figures: null,
    active: false,
    overlayRoot: null,
    hoverOverlayEl: null,
    hoverDefsEl: null,
    hoverLabelEls: new Map(),
    hoverHotspotEls: new Map(),
    activeHoverId: null,
    subtitleEl: null,
    girlEl: null,
    catHairEl: null,
    screen1El: null,
    screen2El: null,
    screen3El: null,
    earphoneEl: null,
    pantScuffLeftEl: null,
    pantScuffRightEl: null,
    pantStainEl: null,
    cupEl: null,
    hairEl: null,
    activeScreenIndex: 0,
    reverseOffset: 0,
    wallflowerScrollProgress: 0,
    wallflowerScrollTween: null,
    wallflowerFrameIndex: -1,
    huhAudioPrimed: false,
    topReachedAt: null,
    syncingScroll: false,
    layoutRefreshRaf1: null,
    layoutRefreshRaf2: null,
    listenersBound: false
  };
  const scene2Audio = {};

  function createHoverSpot(id, paddingX, paddingY, path) {
    return {
      id,
      paddingX,
      paddingY,
      path
    };
  }

  function getBackgroundImage() {
    return state.figures?.bgScroll;
  }

  function getWallflowerImage() {
    return state.figures?.wallflowerScrollFrames?.[0];
  }

  function getRawWallflowerScrollProgress() {
    const maxOffset = getMaxOffset();

    if (maxOffset <= 0) {
      return 1;
    }

    return constrain(1 - (state.reverseOffset / maxOffset), 0, 1);
  }

  function syncWallflowerScrollProgress() {
    state.wallflowerScrollProgress = getRawWallflowerScrollProgress();
  }

  function getScene2Audio(soundName) {
    if (!SCENE2_SFX[soundName]) {
      return null;
    }

    if (!scene2Audio[soundName]) {
      const audio = new Audio(SCENE2_SFX[soundName]);
      audio.preload = 'auto';
      audio.loop = false;
      scene2Audio[soundName] = audio;

      if (window.partySettings?.audio?.registerSfxAudio) {
        window.partySettings.audio.registerSfxAudio(audio);
      } else if (window.partySettings?.audio?.config?.uiFeedback) {
        audio.volume = window.partySettings.audio.config.uiFeedback.volume;
      }
    }

    return scene2Audio[soundName];
  }

  function playScene2Audio(soundName) {
    const audio = getScene2Audio(soundName);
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

  function primeScene2Audio(soundName) {
    const audio = getScene2Audio(soundName);
    if (!audio) {
      return;
    }

    if (state.huhAudioPrimed && soundName === 'huh') {
      return;
    }

    const originalMuted = audio.muted;
    audio.muted = true;
    audio.currentTime = 0;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(() => {
        audio.pause();
        audio.currentTime = 0;
        audio.muted = originalMuted;
        if (soundName === 'huh') {
          state.huhAudioPrimed = true;
        }
      }).catch(() => {
        audio.muted = originalMuted;
      });
      return;
    }

    audio.pause();
    audio.currentTime = 0;
    audio.muted = originalMuted;
    if (soundName === 'huh') {
      state.huhAudioPrimed = true;
    }
  }

  function setupWallflowerScrollTrigger() {
    if (!window.gsap || !window.ScrollTrigger) {
      syncWallflowerScrollProgress();
      return;
    }

    window.gsap.registerPlugin(window.ScrollTrigger);

    if (state.wallflowerScrollTween) {
      state.wallflowerScrollTween.kill();
    }

    state.wallflowerScrollProgress = getRawWallflowerScrollProgress();
    state.wallflowerScrollTween = window.gsap.to(state, {
      wallflowerScrollProgress: 1,
      ease: 'none',
      scrollTrigger: {
        trigger: document.body,
        start: 'top top',
        end: () => `+=${getMaxOffset()}`,
        scrub: true,
        onUpdate: (self) => {
          state.wallflowerScrollProgress = constrain(self.progress, 0, 1);
        },
        onRefresh: (self) => {
          state.wallflowerScrollProgress = constrain(self.progress, 0, 1);
        }
      }
    });

    window.ScrollTrigger.refresh();
  }

  function getWallflowerScrollProgress() {
    const rawProgress = constrain(
      state.wallflowerScrollProgress,
      0,
      1
    );

    return constrain(
      (rawProgress - WALLFLOWER_SCROLL_START_PROGRESS) /
        (1 - WALLFLOWER_SCROLL_START_PROGRESS),
      0,
      1
    );
  }

  function getWallflowerFrameState() {
    const frames = state.figures?.wallflowerScrollFrames;
    const rawProgress = constrain(state.wallflowerScrollProgress, 0, 1);

    if (!frames?.length) {
      return null;
    }

    if (rawProgress < WALLFLOWER_SCROLL_START_PROGRESS) {
      return { image: frames[0], index: 0 };
    }

    const frameIndex = constrain(
      floor(getWallflowerScrollProgress() * frames.length),
      0,
      frames.length - 1
    );

    return { image: frames[frameIndex], index: frameIndex };
  }

  function handleWallflowerFrameSound(frameIndex) {
    if (frameIndex >= 3 && state.wallflowerFrameIndex < 3) {
      playScene2Audio('huh');
    }

    state.wallflowerFrameIndex = frameIndex;
  }

  function drawWallflowerFrame(frameState, x, y, width, height) {
    if (!frameState?.image) {
      return;
    }

    image(frameState.image, x, y, width, height);
  }

  function getSceneMetrics() {
    const bg = getBackgroundImage();
    if (!bg) {
      return {
        scale: 1,
        width: window.innerWidth,
        height: window.innerHeight,
        x: 0
      };
    }

    const scale = min(window.innerWidth / bg.width, 1);
    const width = bg.width * scale;
    const height = bg.height * scale;

    return {
      scale,
      width,
      height,
      x: (window.innerWidth - width) / 2
    };
  }

  function getContentHeight() {
    return max(getSceneMetrics().height, window.innerHeight);
  }

  function getMaxOffset() {
    return max(0, getContentHeight() - window.innerHeight);
  }

  function applyPageLayout() {
    document.documentElement.style.overflowY = state.active ? 'auto' : 'hidden';
    document.body.style.overflowY = state.active ? 'auto' : 'hidden';
    document.body.classList.toggle('scene2-active', state.active);
    document.body.style.height = state.active
      ? `${getContentHeight()}px`
      : '100vh';

    updateOverlayLayout();
  }

  function syncWindowScroll() {
    state.syncingScroll = true;
    window.scrollTo(0, getMaxOffset() - state.reverseOffset);
    requestAnimationFrame(() => {
      state.syncingScroll = false;
    });
  }

  function setReverseOffset(nextOffset) {
    state.reverseOffset = constrain(nextOffset, 0, getMaxOffset());
    syncWallflowerScrollProgress();
    updateTopReturnTimer();
    updateOverlayLayout();
    syncWindowScroll();
  }

  function updateTopReturnTimer() {
    if (!state.active) {
      state.topReachedAt = null;
      return;
    }

    if (state.reverseOffset <= 0.5) {
      if (state.topReachedAt === null) {
        state.topReachedAt = performance.now();
      }
      return;
    }

    state.topReachedAt = null;
  }

  function handleWheel(event) {
    if (!state.active || getMaxOffset() <= 0) {
      return;
    }

    event.preventDefault();
    setReverseOffset(state.reverseOffset - event.deltaY);
  }

  function handleScroll() {
    if (!state.active || state.syncingScroll) {
      return;
    }

    state.reverseOffset = constrain(getMaxOffset() - window.scrollY, 0, getMaxOffset());
    syncWallflowerScrollProgress();
    updateTopReturnTimer();
    updateOverlayLayout();
  }

  function resolveSceneFromLocation() {
    return window.location.hash === SCENE2_HASH || history.state?.scene === 'scene2';
  }

  function handlePopState() {
    if (resolveSceneFromLocation()) {
      window.scene2View.enter({ pushHistory: false });
      return;
    }

    window.scene2View.exit({ pushHistory: false });
  }

  function bindListeners() {
    if (state.listenersBound) {
      return;
    }

    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', scheduleLayoutRefresh, { passive: true });
    document.addEventListener('fullscreenchange', scheduleLayoutRefresh);
    window.addEventListener('popstate', handlePopState);
    state.listenersBound = true;
  }

  function cancelLayoutRefresh() {
    if (state.layoutRefreshRaf1 !== null) {
      cancelAnimationFrame(state.layoutRefreshRaf1);
      state.layoutRefreshRaf1 = null;
    }

    if (state.layoutRefreshRaf2 !== null) {
      cancelAnimationFrame(state.layoutRefreshRaf2);
      state.layoutRefreshRaf2 = null;
    }
  }

  function scheduleLayoutRefresh() {
    if (!state.active) {
      return;
    }

    cancelLayoutRefresh();
    state.layoutRefreshRaf1 = requestAnimationFrame(() => {
      state.layoutRefreshRaf1 = null;
      state.layoutRefreshRaf2 = requestAnimationFrame(() => {
        state.layoutRefreshRaf2 = null;
        state.reverseOffset = constrain(state.reverseOffset, 0, getMaxOffset());
        syncWallflowerScrollProgress();
        updateTopReturnTimer();
        updateOverlayLayout();
        updateHoverOverlayLayout();
        syncWindowScroll();

        if (window.ScrollTrigger) {
          window.ScrollTrigger.refresh();
        }
      });
    });
  }

  function createSvgEl(tagName) {
    return document.createElementNS(SVG_NS, tagName);
  }

  function getHoverCopy(id) {
    return HOVER_COPY[id] || '';
  }

  function getPathXBounds(path) {
    const points = [path.start, path.c1, path.c2, path.end];
    const xs = points.map((point) => point.x);

    return {
      min: Math.min(...xs),
      max: Math.max(...xs)
    };
  }

  function getPathPoint(box, pathBox, xBounds, point) {
    const xRange = xBounds.max - xBounds.min || 1;
    const xProgress = (point.x - xBounds.min) / xRange;

    return {
      x: pathBox.x + (pathBox.width * xProgress),
      y: box.y + (box.height * point.y)
    };
  }

  function buildHoverPath(box, spot) {
    const path = spot.path;

    if (!path) {
      const centerX = box.x + (box.width / 2);
      const y = box.y + box.height;
      const leftX = centerX - (box.width * 0.8);
      const rightX = centerX + (box.width * 0.8);

      return `M ${leftX} ${y} C ${centerX - (box.width * 0.35)} ${y + 8}, ${centerX + (box.width * 0.35)} ${y + 8}, ${rightX} ${y}`;
    }

    const label = getHoverCopy(spot.id);
    const xBounds = getPathXBounds(path);
    const normalizedWidth = Math.max(xBounds.max - xBounds.min, 1);
    const naturalPathWidth = box.width * normalizedWidth;
    const readablePathWidth = (label.length * 15) + 220;
    const pathWidth = Math.max(naturalPathWidth, readablePathWidth);
    const pathBox = {
      x: box.x + (box.width / 2) - (pathWidth / 2),
      width: pathWidth
    };
    const start = getPathPoint(box, pathBox, xBounds, path.start);
    const c1 = getPathPoint(box, pathBox, xBounds, path.c1);
    const c2 = getPathPoint(box, pathBox, xBounds, path.c2);
    const end = getPathPoint(box, pathBox, xBounds, path.end);

    return `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`;
  }

  function updateActiveHoverLabel(nextId) {
    state.activeHoverId = nextId;

    state.hoverLabelEls.forEach((labelEl, id) => {
      labelEl.classList.toggle('is-visible', id === nextId);
    });
  }

  function clearActiveHoverLabel(id) {
    if (state.activeHoverId !== id) {
      return;
    }

    updateActiveHoverLabel(null);
  }

  function ensureHoverOverlay() {
    if (!state.overlayRoot || state.hoverOverlayEl) {
      return;
    }

    const svgEl = createSvgEl('svg');
    svgEl.id = 'scene2-hover-overlay';
    svgEl.setAttribute('aria-hidden', 'true');
    svgEl.setAttribute('focusable', 'false');
    svgEl.setAttribute('preserveAspectRatio', 'none');

    const defsEl = createSvgEl('defs');
    svgEl.appendChild(defsEl);

    HOVER_SPOTS.forEach((spot) => {
      const label = getHoverCopy(spot.id);
      const pathId = `scene2-hover-path-${spot.id}`;

      const pathEl = createSvgEl('path');
      pathEl.id = pathId;
      pathEl.setAttribute('fill', 'none');
      pathEl.setAttribute('stroke', 'none');
      defsEl.appendChild(pathEl);

      const hotspotEl = createSvgEl('ellipse');
      hotspotEl.classList.add('scene2-hover-hotspot');
      hotspotEl.setAttribute('fill', 'transparent');
      hotspotEl.setAttribute('stroke', 'none');
      hotspotEl.dataset.hoverId = spot.id;
      hotspotEl.addEventListener('pointerenter', () => {
        if (state.active) {
          updateActiveHoverLabel(spot.id);
        }
      });
      hotspotEl.addEventListener('pointerleave', () => {
        clearActiveHoverLabel(spot.id);
      });

      const textEl = createSvgEl('text');
      textEl.classList.add('scene2-hover-label');
      textEl.setAttribute('pointer-events', 'none');

      const textPathEl = createSvgEl('textPath');
      textPathEl.setAttribute('href', `#${pathId}`);
      textPathEl.setAttribute('startOffset', '50%');
      textPathEl.setAttribute('text-anchor', 'middle');
      textPathEl.textContent = label;
      textEl.appendChild(textPathEl);

      svgEl.appendChild(hotspotEl);
      svgEl.appendChild(textEl);

      state.hoverHotspotEls.set(spot.id, hotspotEl);
      state.hoverLabelEls.set(spot.id, textEl);
    });

    state.hoverOverlayEl = svgEl;
    state.hoverDefsEl = defsEl;
    state.overlayRoot.appendChild(svgEl);
  }

  function updateHoverOverlayLayout() {
    if (!state.active || !state.hoverOverlayEl || !state.overlayRoot) {
      updateActiveHoverLabel(null);
      return;
    }

    const metrics = getSceneMetrics();
    const overlayTop = -state.reverseOffset;
    const overlayLeft = metrics.x;
    const overlayWidth = metrics.width;
    const overlayHeight = metrics.height;

    state.hoverOverlayEl.style.left = `${overlayLeft}px`;
    state.hoverOverlayEl.style.top = `${overlayTop}px`;
    state.hoverOverlayEl.style.width = `${overlayWidth}px`;
    state.hoverOverlayEl.style.height = `${overlayHeight}px`;
    state.hoverOverlayEl.setAttribute('viewBox', `0 0 ${overlayWidth} ${overlayHeight}`);

    HOVER_SPOTS.forEach((spot) => {
      const targetEl = document.getElementById(spot.id);
      const hotspotEl = state.hoverHotspotEls.get(spot.id);
      const labelEl = state.hoverLabelEls.get(spot.id);
      const pathEl = state.hoverDefsEl?.querySelector(`#scene2-hover-path-${spot.id}`);

      if (!targetEl || !hotspotEl || !labelEl || !pathEl) {
        return;
      }

      const rect = targetEl.getBoundingClientRect();
      const box = {
        x: rect.left - overlayLeft,
        y: rect.top - overlayTop,
        width: rect.width,
        height: rect.height
      };
      const centerX = box.x + (box.width / 2);
      const centerY = box.y + (box.height / 2);
      const rx = Math.max(32, (box.width / 2) + spot.paddingX);
      const ry = Math.max(24, (box.height / 2) + spot.paddingY);

      hotspotEl.setAttribute('cx', `${centerX}`);
      hotspotEl.setAttribute('cy', `${centerY}`);
      hotspotEl.setAttribute('rx', `${rx}`);
      hotspotEl.setAttribute('ry', `${ry}`);
      pathEl.setAttribute('d', buildHoverPath(box, spot));
      labelEl.setAttribute('data-hover-id', spot.id);
    });
  }

  function cacheOverlayElements() {
    state.overlayRoot = document.getElementById('scene2-overlays');
    state.subtitleEl = document.getElementById('scene2-subtitle');
    state.girlEl = document.getElementById('scene2-girl');
    state.catHairEl = document.getElementById('scene2-cat-hair');
    state.screen1El = document.getElementById('scene2-screen1');
    state.screen2El = document.getElementById('scene2-screen2');
    state.screen3El = document.getElementById('scene2-screen3');
    state.earphoneEl = document.getElementById('scene2-earphone');
    state.pantScuffLeftEl = document.getElementById('scene2-pant-scuff-left');
    state.pantScuffRightEl = document.getElementById('scene2-pant-scuff-right');
    state.pantStainEl = document.getElementById('scene2-pant-stain');
    state.cupEl = document.getElementById('scene2-cup');
    state.hairEl = document.getElementById('scene2-hair');
  }

  function hideSubtitle() {
    if (!state.subtitleEl) {
      return;
    }

    state.subtitleEl.classList.remove('is-visible');
    state.subtitleEl.textContent = '';
  }

  function getScreenElements() {
    return [state.screen1El, state.screen2El, state.screen3El].filter(Boolean);
  }

  function getRandomScreenIndex(screenCount) {
    if (screenCount <= 0) {
      return 0;
    }

    return Math.floor(Math.random() * screenCount);
  }

  function applyActiveScreen(index) {
    const screenElements = getScreenElements();
    if (screenElements.length === 0) {
      return;
    }

    state.activeScreenIndex = constrain(index, 0, screenElements.length - 1);
    updateActiveHoverLabel(null);

    screenElements.forEach((element, elementIndex) => {
      const isActive = elementIndex === state.activeScreenIndex;
      element.style.opacity = isActive ? '1' : '0';
      element.style.pointerEvents = isActive ? 'auto' : 'none';
    });

    SCREEN_SPOT_IDS.forEach((id, elementIndex) => {
      const hotspotEl = state.hoverHotspotEls.get(id);
      if (!hotspotEl) {
        return;
      }

      hotspotEl.style.pointerEvents = elementIndex === state.activeScreenIndex
        ? 'all'
        : 'none';
    });
  }

  function updateOverlayLayout() {
    if (!state.overlayRoot) {
      return;
    }

    const metrics = getSceneMetrics();
    const computedStyles = getComputedStyle(document.body);
    const detailScaleFull = parseFloat(
      computedStyles.getPropertyValue('--scene2-detail-scale-full')
    ) || 0.78;
    const detailScaleSmall = parseFloat(
      computedStyles.getPropertyValue('--scene2-detail-scale-small')
    ) || 1;
    const detailScale = constrain(
      map(metrics.scale, 0.68, 1, detailScaleSmall, detailScaleFull, true),
      min(detailScaleFull, detailScaleSmall),
      max(detailScaleFull, detailScaleSmall)
    );
    const hairHeight = (state.hairEl?.naturalHeight ?? 0) * metrics.scale;
    const overlayImages = [state.girlEl, state.cupEl, state.hairEl];
    const detailImages = [
      state.catHairEl,
      state.screen1El,
      state.screen2El,
      state.screen3El,
      state.earphoneEl,
      state.pantScuffLeftEl,
      state.pantScuffRightEl,
      state.pantStainEl
    ];
    const bgY = -state.reverseOffset;

    state.overlayRoot.style.height = '100vh';

    document.body.style.setProperty('--scene2-scale', `${metrics.scale}`);
    document.body.style.setProperty('--scene2-detail-scale', `${detailScale}`);
    document.body.style.setProperty('--scene2-bg-left', `${metrics.x}px`);
    document.body.style.setProperty('--scene2-bg-width', `${metrics.width}px`);
    document.body.style.setProperty('--scene2-hair-height', `${hairHeight}px`);
    document.body.style.setProperty(
      '--scene2-cup-gap',
      `${200 * metrics.scale}px`
    );

    overlayImages.forEach((imgEl) => {
      if (!imgEl) {
        return;
      }

      imgEl.style.setProperty(
        '--asset-width',
        `${imgEl.naturalWidth * metrics.scale}px`
      );
      imgEl.style.setProperty(
        '--asset-height',
        `${imgEl.naturalHeight * metrics.scale}px`
      );
    });

    detailImages.forEach((imgEl) => {
      if (!imgEl) {
        return;
      }

      imgEl.style.setProperty(
        '--asset-width',
        `${imgEl.naturalWidth * metrics.scale * detailScale}px`
      );
      imgEl.style.setProperty(
        '--asset-height',
        `${imgEl.naturalHeight * metrics.scale * detailScale}px`
      );
    });

    const girlWidth = (state.girlEl?.naturalWidth ?? 0) * metrics.scale;
    const girlHeight = (state.girlEl?.naturalHeight ?? 0) * metrics.scale;
    const girlLeft = metrics.x;
    const girlTop = bgY + metrics.height - girlHeight;
    const girlRight = window.innerWidth - (girlLeft + girlWidth);
    const girlBottom = window.innerHeight - (girlTop + girlHeight);
    const hairWidth = (state.hairEl?.naturalWidth ?? 0) * metrics.scale;
    const hairScaledHeight = (state.hairEl?.naturalHeight ?? 0) * metrics.scale;
    const cupWidth = (state.cupEl?.naturalWidth ?? 0) * metrics.scale;
    const cupHeight = (state.cupEl?.naturalHeight ?? 0) * metrics.scale;
    const cupGap = 200 * metrics.scale;

    document.body.style.setProperty('--scene2-girl-left', `${girlLeft}px`);
    document.body.style.setProperty('--scene2-girl-top', `${girlTop}px`);
    document.body.style.setProperty('--scene2-girl-width', `${girlWidth}px`);
    document.body.style.setProperty('--scene2-girl-height', `${girlHeight}px`);
    document.body.style.setProperty('--scene2-girl-right', `${girlRight}px`);
    document.body.style.setProperty('--scene2-girl-bottom', `${girlBottom}px`);
    document.body.style.setProperty(
      '--scene2-hair-left',
      `${metrics.x + metrics.width - hairWidth}px`
    );
    document.body.style.setProperty(
      '--scene2-hair-top',
      `${bgY + metrics.height - hairScaledHeight}px`
    );
    document.body.style.setProperty(
      '--scene2-cup-left',
      `${metrics.x + metrics.width - cupWidth - (2 * metrics.scale)}px`
    );
    document.body.style.setProperty(
      '--scene2-cup-top',
      `${bgY + metrics.height - hairScaledHeight - cupHeight - cupGap}px`
    );

    updateHoverOverlayLayout();
  }

  window.scene2View = {
    preload(figures) {
      state.figures = figures;
      figures.bgScroll = loadImage('asset/bg-scroll.webp');
      figures.wallflowerScrollFrames = Array.from(
        { length: WALLFLOWER_SCROLL_FRAME_COUNT },
        (_, index) => loadImage(`asset/wallflower-scroll${index + 1}.webp`)
      );
    },

    init() {
      cacheOverlayElements();
      ensureHoverOverlay();
      bindListeners();
      state.activeScreenIndex = getRandomScreenIndex(getScreenElements().length);
      applyActiveScreen(state.activeScreenIndex);
      applyPageLayout();
      scheduleLayoutRefresh();

      if (resolveSceneFromLocation()) {
        this.enter({ pushHistory: false });
      }
    },

    isActive() {
      return state.active;
    },

    enter({ pushHistory = true } = {}) {
      if (!getBackgroundImage()) {
        return;
      }

      state.active = true;
      applyPageLayout();
      applyActiveScreen(state.activeScreenIndex);
      state.reverseOffset = getMaxOffset();
      state.wallflowerScrollProgress = 0;
      state.wallflowerFrameIndex = -1;
      state.huhAudioPrimed = false;
      state.topReachedAt = null;
      setupWallflowerScrollTrigger();
      updateOverlayLayout();
      primeScene2Audio('huh');
      scheduleLayoutRefresh();
      syncWindowScroll();

      if (pushHistory) {
        history.pushState({ scene: 'scene2' }, '', SCENE2_HASH);
      }
    },

    exit({ pushHistory = true } = {}) {
      state.active = false;
      applyPageLayout();
      state.reverseOffset = 0;
      state.wallflowerScrollProgress = 0;
      state.wallflowerFrameIndex = -1;
      state.huhAudioPrimed = false;
      state.topReachedAt = null;
      hideSubtitle();
      updateActiveHoverLabel(null);
      updateOverlayLayout();
      cancelLayoutRefresh();
      window.scrollTo(0, 0);
      if (state.wallflowerScrollTween) {
        state.wallflowerScrollTween.kill();
        state.wallflowerScrollTween = null;
      }

      window.scene1View?.refreshBackground?.();

      if (pushHistory) {
        history.pushState(
          { scene: 'crowd' },
          '',
          `${window.location.pathname}${window.location.search}`
        );
      }
    },

    resize() {
      if (!state.active) {
        applyPageLayout();
        return;
      }

      applyPageLayout();
      state.reverseOffset = constrain(state.reverseOffset, 0, getMaxOffset());
      syncWallflowerScrollProgress();
      updateTopReturnTimer();
      updateOverlayLayout();
      syncWindowScroll();
      scheduleLayoutRefresh();
      if (window.ScrollTrigger) {
        window.ScrollTrigger.refresh();
      }
    },

    draw() {
      if (!state.active) {
        return false;
      }

      const bg = getBackgroundImage();
      if (!bg) {
        background(0);
        return true;
      }

      const wallflowerFrame = getWallflowerFrameState();
      const wallflower = wallflowerFrame?.image;
      if (wallflowerFrame?.index !== undefined) {
        handleWallflowerFrameSound(wallflowerFrame.index);
      } else {
        state.wallflowerFrameIndex = -1;
      }
      const metrics = getSceneMetrics();
      const bgX = metrics.x;
      const bgY = -state.reverseOffset;

      push();
      resetMatrix();
      imageMode(CORNER);
      background(0);
      image(bg, bgX, bgY, metrics.width, metrics.height);

      if (wallflower) {
        const wallflowerWidth = wallflower.width * metrics.scale;
        const wallflowerHeight = wallflower.height * metrics.scale;
        const wallflowerX = bgX + (metrics.width - wallflowerWidth) / 2;
        const wallflowerY = bgY + (metrics.height - wallflowerHeight) + (WALLFLOWER_SCROLL_Y_OFFSET * metrics.scale);
        drawWallflowerFrame(
          wallflowerFrame,
          wallflowerX,
          wallflowerY,
          wallflowerWidth,
          wallflowerHeight
        );
      }
      pop();

      if (
        state.topReachedAt !== null &&
        performance.now() - state.topReachedAt >= TOP_RETURN_DELAY_MS
      ) {
        if (!window.outro?.isActive?.()) {
          window.outro?.enter?.();
        }
        return true;
      }

      return true;
    }
  };
})();
