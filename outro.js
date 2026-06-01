(function() {
  const overlay = document.getElementById('outro-overlay');
  const slides = overlay ? Array.from(overlay.querySelectorAll('.slide')) : [];
  const hoverSwap = overlay?.querySelector('.hover-swap');
  const nothing = hoverSwap?.querySelector('.nothing');
  const something = hoverSwap?.querySelector('.something');

  let current = 0;
  let locked = false;
  let active = false;

  function restartTypewriter(element) {
    if (!element) {
      return;
    }

    element.classList.remove('typewriter-animation');
    void element.offsetWidth;
    element.classList.add('typewriter-animation');
  }

  function updateActiveSlide() {
    slides.forEach((slide, index) => {
      const isActive = index === current;
      slide.classList.toggle('active', isActive);

      if (isActive) {
        const text = slide.querySelector('.slide-text');
        restartTypewriter(text);
      }
    });
  }

  function finishOutro() {
    active = false;
    if (overlay) {
      overlay.hidden = true;
    }

    if (window.scene2View?.exit) {
      window.scene2View.exit();
    }
  }

  function advanceSlide(event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }

    if (!active || locked) {
      return;
    }

    if (current >= slides.length - 1) {
      finishOutro();
      return;
    }

    locked = true;
    slides[current].classList.remove('active');
    current += 1;
    slides[current].classList.add('active');
    setTimeout(() => {
      locked = false;
    }, 900);
  }

  function handleKeydown(event) {
    if (!active || locked) {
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

    advanceSlide(event);
  }

  function bindHoverSwap() {
    if (!hoverSwap || !nothing || !something) {
      return;
    }

    something.style.opacity = '0';
    something.style.pointerEvents = 'none';

    hoverSwap.addEventListener('mouseenter', () => {
      nothing.style.opacity = '0';
      something.style.opacity = '1';
    });

    hoverSwap.addEventListener('mouseleave', () => {
      nothing.style.opacity = '1';
      something.style.opacity = '0';
    });
  }

  function enterOutro() {
    if (!overlay || slides.length === 0) {
      return;
    }

    current = 0;
    locked = false;
    active = true;
    overlay.hidden = false;
    updateActiveSlide();
  }

  window.addEventListener('keydown', handleKeydown);

  bindHoverSwap();

  window.outro = {
    enter: enterOutro,
    isActive() {
      return active;
    }
  };
})();
