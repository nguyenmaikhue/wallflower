(function() {
  const overlay = document.getElementById('intro-overlay');
  const titlecardScreen = document.getElementById('intro-titlecard');
  const linesScreen = document.getElementById('intro-lines');
  const introLineSlides = Array.from(document.querySelectorAll('.intro-line-slide'));

  let stage = 'titlecard';
  let lineIndex = 0;

  function restartTypewriter(element) {
    if (!element) {
      return;
    }

    element.classList.remove('typewriter-animation');
    void element.offsetWidth;
    element.classList.add('typewriter-animation');
  }

  function updateLine() {
    introLineSlides.forEach((slide, index) => {
      const introLine = slide.querySelector('.intro-line');
      const isActive = index === lineIndex;
      slide.classList.toggle('active', isActive);

      if (isActive) {
        restartTypewriter(introLine);
      }
    });
  }

  function resetIntroState() {
    stage = 'titlecard';
    lineIndex = 0;

    if (overlay) {
      overlay.hidden = false;
    }

    if (titlecardScreen) {
      titlecardScreen.hidden = false;
    }

    if (linesScreen) {
      linesScreen.hidden = true;
    }

    updateLine();
  }

  function showLineSequence() {
    stage = 'lines';
    lineIndex = 0;
    titlecardScreen.hidden = true;
    linesScreen.hidden = false;
    updateLine();

    if (window.partySettings?.audio?.play) {
      window.partySettings.audio.play('music');
    }

    window.requestAnimationFrame(() => {
      window.focus();
    });
  }

  function finishIntro() {
    stage = 'done';
    overlay.hidden = true;
    window.scene1View?.refreshBackground?.();

    if (window.partySettings?.audio?.play) {
      window.partySettings.audio.play('crowdChatter');
    }
  }

  function advanceLines() {
    if (lineIndex < introLineSlides.length - 1) {
      lineIndex += 1;
      updateLine();
      return;
    }

    finishIntro();
  }

  function handleAdvance(event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }

    if (stage === 'titlecard') {
      showLineSequence();
      return;
    }

    if (stage === 'lines') {
      advanceLines();
    }
  }

  function handleKeydown(event) {
    if (stage === 'done' || event.repeat) {
      return;
    }

    if (stage === 'titlecard') {
      if (
        event.key === 'Shift' ||
        event.key === 'Control' ||
        event.key === 'Alt' ||
        event.key === 'Meta' ||
        event.key === 'CapsLock' ||
        event.key === 'Tab'
      ) {
        return;
      }

      event.preventDefault();
      handleAdvance();
      return;
    }

    if (
      event.key === 'Shift' ||
      event.key === 'Control' ||
      event.key === 'Alt' ||
      event.key === 'Meta' ||
      event.key === 'CapsLock' ||
      event.key === 'Tab'
    ) {
      return;
    }

    event.preventDefault();
    handleAdvance();
  }

  linesScreen?.addEventListener('click', handleAdvance);
  window.addEventListener('keydown', handleKeydown);

  //block all the clicks from the intro from messing with the click interaction i have in scene1
  overlay?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
  }, true);

  resetIntroState();

  window.introOverlay = {
    isActive() {
      return stage !== 'done';
    }
  };
})();
