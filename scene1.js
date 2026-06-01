(function() {
const FRAME_WIDTH = 1920;
const FRAME_HEIGHT = 1080;
const LAYOUT_ATTEMPTS = 180;
const GAP_SAMPLE_ROWS = [0.18, 0.28, 0.38, 0.5, 0.62, 0.74];
const BREATHING_ROTATION_EXCLUDED = new Set(['crowd', 'wallflower', 'drink', 'glass', 'phone']);
const TRACKER_WIDTH = 640;
const TRACKER_HEIGHT = 480;
const IRIS_MAX_OFFSET_X = 1.7;
const IRIS_PARALLAX_OFFSET = 1.3;
const CROWD_PARALLAX_MAX_X = 12;
const CROWD_PARALLAX_MAX_Y = 2;
const CROWD_PARALLAX_SMOOTHING = 0.1;
const IRIS_TRACKING_GAIN = 2.35;
const IRIS_TARGET_SMOOTHING = 0.16;
const IRIS_SMOOTHING = 0.2;
const IRIS_RETURN_SMOOTHING = 0.06;
const IRIS_BODY_WEIGHT = 0.4;
const IRIS_HORIZONTAL_DEADZONE = 0.045;
const IRIS_MIN_REFERENCE_SPAN = TRACKER_WIDTH * 0.16;
const IRIS_EYE_CONTACT_BIAS = 0.28;
const IRIS_JITTER_GATE = 0.02;
const IRIS_LOST_TRACK_HOLD_FRAMES = 8;
const WALLFLOWER_IRIS = {
  leftX: 93,
  rightX: 138,
  y: 100
};

let bodyPose;
let video;
let figures = {};
let crowdData = [];
let poses = [];
let bodyPoseReady = false;
let videoReady = false;
let trackingStarted = false;
let crowdParallax = {
  x: 0,
  y: 0
};

const INTERACTIVE_ASSET_SOUNDS = {
  drink: 'sound/drink.mp3',
  friends: 'sound/2-girls.mp3',
  head2: 'sound/sorry.mp3',
  hi: 'sound/over-here.mp3',
  glass: 'sound/pardon.mp3',
  phone: 'sound/phone.mp3',
  photo: 'sound/girl-selfie.mp3',
  talk1: 'sound/guys-talk.mp3',
  talk2: 'sound/guys-talk.mp3',
  xoxo: 'sound/xoxo.mp3',
  yeah: 'sound/male-woohoo.mp3'
};

const interactiveAssetAudio = {};
const SCENE1_BACKGROUND_SRC = 'asset/bg-scene1.gif';
let scene1BgReloadToken = 0;

function getScene1BackgroundSrc() {
  return `${SCENE1_BACKGROUND_SRC}?scene1=${scene1BgReloadToken}`;
}

function loadScene1BackgroundImage() {
  return loadImage(getScene1BackgroundSrc());
}

function restartScene1BackgroundPlayback() {
  const bgImage = figures.bg;

  if (!bgImage) {
    return;
  }

  if (typeof bgImage.reset === 'function') {
    bgImage.reset();
  } else if (typeof bgImage.setFrame === 'function') {
    bgImage.setFrame(0);
  }

  if (typeof bgImage.play === 'function') {
    bgImage.play();
  }
}

function keepScene1BackgroundLooping(bgImage) {
  if (!bgImage) {
    return;
  }

  if (typeof bgImage.play === 'function') {
    bgImage.play();
  }

  if (
    typeof bgImage.numFrames !== 'function' ||
    typeof bgImage.getCurrentFrame !== 'function' ||
    typeof bgImage.setFrame !== 'function'
  ) {
    return;
  }

  const frameCount = bgImage.numFrames();
  const currentFrame = bgImage.getCurrentFrame();

  if (frameCount > 1 && currentFrame >= frameCount - 1) {
    bgImage.setFrame(0);
    if (typeof bgImage.play === 'function') {
      bgImage.play();
    }
  }
}

function getAssetAudio(assetName) {
  if (!INTERACTIVE_ASSET_SOUNDS[assetName]) {
    return null;
  }

  if (!interactiveAssetAudio[assetName]) {
    const audio = new Audio(INTERACTIVE_ASSET_SOUNDS[assetName]);
    audio.preload = 'auto';
    audio.loop = false;
    interactiveAssetAudio[assetName] = audio;

    if (window.partySettings?.audio?.registerSfxAudio) {
      window.partySettings.audio.registerSfxAudio(audio);
    } else if (window.partySettings?.audio?.config?.uiFeedback) {
      audio.volume = window.partySettings.audio.config.uiFeedback.volume;
    }
  }

  return interactiveAssetAudio[assetName];
}

function playAssetAudio(assetName) {
  const audio = getAssetAudio(assetName);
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
let irisMotion = {
  missingFrames: 0,
  targetX: 0,
  targetParallax: 0,
  x: 0,
  parallax: 0
};

function preload() {
  if (window.scene2View) {
    window.scene2View.preload(figures);
  }

  figures.bg = loadScene1BackgroundImage();
  figures.drink = loadImage('asset/drink.webp');
  figures.friends = loadImage('asset/friends.webp');
  figures.glass = loadImage('asset/glass.webp');
  figures.head2 = loadImage('asset/head.webp');
  figures.hi = loadImage('asset/hi.webp');
  figures.irisL = loadImage('asset/iris-L.webp');
  figures.irisR = loadImage('asset/iris-R.webp');
  figures.phone = loadImage('asset/phone.webp');
  figures.photo = loadImage('asset/photo.webp');
  figures.talk1 = loadImage('asset/talk1.webp');
  figures.talk2 = loadImage('asset/talk2.webp');
  figures.wallflower = loadImage('asset/wallflower-blank.webp');
  figures.xoxo = loadImage('asset/xoxo.webp');
  figures.yeah = loadImage('asset/yeah.webp');

  if (typeof ml5 !== 'undefined') {
    bodyPose = ml5.bodyPose({
      runtime: 'mediapipe',
      modelType: 'full',
      flipped: false
    }, () => {
      bodyPoseReady = true;
      startPoseTracking();
    });
  }
}

function assetFromTop(img, left, top, assetWidth, assetHeight, zIndex) {
  return {
    img,
    x: left / FRAME_WIDTH,
    baseX: left / FRAME_WIDTH,
    y: top / FRAME_HEIGHT,
    boxW: assetWidth / FRAME_WIDTH,
    boxH: assetHeight / FRAME_HEIGHT,
    anchorY: 'top',
    zIndex
  };
}

function assetFromBottom(img, left, bottom, assetWidth, assetHeight, zIndex) {
  return {
    img,
    x: left / FRAME_WIDTH,
    baseX: left / FRAME_WIDTH,
    bottom: bottom / FRAME_HEIGHT,
    boxW: assetWidth / FRAME_WIDTH,
    boxH: assetHeight / FRAME_HEIGHT,
    anchorY: 'bottom',
    zIndex
  };
}

function getFittedAssetSize(person) {
  const img = figures[person.img];
  const targetW = person.boxW * FRAME_WIDTH;
  const targetH = person.boxH * FRAME_HEIGHT;
  const scale = min(targetW / img.width, targetH / img.height);

  return {
    w: (img.width * scale) / FRAME_WIDTH,
    h: (img.height * scale) / FRAME_HEIGHT
  };
}

function getAssetTop(person) {
  return person.anchorY === 'bottom'
    ? 1 - person.bottom - person.drawH
    : person.y;
}

function getAssetBounds(person) {
  const top = getAssetTop(person);

  return {
    left: person.x,
    top,
    right: person.x + person.drawW,
    bottom: top + person.drawH
  };
}

function getOverlapArea(a, b) {
  const overlapW = max(0, min(a.right, b.right) - max(a.left, b.left));
  const overlapH = max(0, min(a.bottom, b.bottom) - max(a.top, b.top));
  return overlapW * overlapH;
}

function getWallflowerZones(wallflower) {
  const bounds = getAssetBounds(wallflower);
  const width = bounds.right - bounds.left;
  const height = bounds.bottom - bounds.top;

  return {
    body: {
      left: bounds.left + width * 0.18,
      right: bounds.right - width * 0.18,
      top: bounds.top + height * 0.08,
      bottom: bounds.bottom - height * 0.06
    },
    face: {
      left: bounds.left + width * 0.2,
      right: bounds.right - width * 0.2,
      top: bounds.top + height * 0.08,
      bottom: bounds.top + height * 0.3
    },
    eyes: {
      left: bounds.left + width * 0.22,
      right: bounds.right - width * 0.22,
      top: bounds.top + height * 0.12,
      bottom: bounds.top + height * 0.22
    }
  };
}

function getCoverageRatio(person, zone) {
  const area = (zone.right - zone.left) * (zone.bottom - zone.top);
  if (area <= 0) {
    return 0;
  }

  return getOverlapArea(getAssetBounds(person), zone) / area;
}

function getWallflowerCoverage(person, zones) {
  return {
    body: getCoverageRatio(person, zones.body),
    face: getCoverageRatio(person, zones.face),
    eyes: getCoverageRatio(person, zones.eyes)
  };
}

function getShuffleRange(person) {
  const baseRangePx = constrain(person.boxW * FRAME_WIDTH * 0.18, 70, 145);

  if (person.img === 'wallflower') {
    return 95 / FRAME_WIDTH;
  }

  if (person.img === 'drink' || person.img === 'glass' || person.img === 'xoxo') {
    return 120 / FRAME_WIDTH;
  }

  return baseRangePx / FRAME_WIDTH;
}

function getXLimits(person) {
  const overflow = min(person.drawW * 0.1, 55 / FRAME_WIDTH);

  return {
    minX: -overflow,
    maxX: 1 + overflow - person.drawW
  };
}

function buildPackedLayout(order) {
  const layout = {};
  order.forEach((person) => {
    const { minX, maxX } = getXLimits(person);
    const jitter = random(-getShuffleRange(person), getShuffleRange(person));
    layout[person.img] = constrain(person.baseX + jitter, minX, maxX);
  });

  return layout;
}

function tightenHorizontalGaps(layout, people) {
  const maxGap = 0.004;
  const minViewportX = -0.035;
  const maxViewportRight = 1.035;
  const sorted = [...people].sort((a, b) => layout[a.img] - layout[b.img]);

  for (let i = 1; i < sorted.length; i++) {
    const previous = sorted[i - 1];
    const current = sorted[i];
    const previousRight = layout[previous.img] + previous.drawW;
    const gap = layout[current.img] - previousRight;

    if (gap > maxGap) {
      layout[current.img] -= gap - maxGap;
    }
  }

  let leftEdge = Infinity;
  let rightEdge = -Infinity;
  sorted.forEach((person) => {
    leftEdge = min(leftEdge, layout[person.img]);
    rightEdge = max(rightEdge, layout[person.img] + person.drawW);
  });

  let shift = 0;
  if (leftEdge < minViewportX) {
    shift = minViewportX - leftEdge;
  } else if (rightEdge > maxViewportRight) {
    shift = maxViewportRight - rightEdge;
  }

  if (shift !== 0) {
    sorted.forEach((person) => {
      const { minX, maxX } = getXLimits(person);
      layout[person.img] = constrain(layout[person.img] + shift, minX, maxX);
    });

    for (let i = 1; i < sorted.length; i++) {
      const previous = sorted[i - 1];
      const current = sorted[i];
      const previousRight = layout[previous.img] + previous.drawW;
      const gap = layout[current.img] - previousRight;

      if (gap > maxGap) {
        layout[current.img] -= gap - maxGap;
      }
    }
  }

  return layout;
}

function applyLayout(layout) {
  crowdData.forEach((person) => {
    if (person.isFixedX) {
      person.x = person.baseX;
      return;
    }

    person.x = layout[person.img];
  });
}

function getViewportMissRatio(zone) {
  const zoneWidth = zone.right - zone.left;
  if (zoneWidth <= 0) {
    return 1;
  }

  const clippedLeft = constrain(zone.left, 0, 1);
  const clippedRight = constrain(zone.right, 0, 1);
  return 1 - max(0, clippedRight - clippedLeft) / zoneWidth;
}

function getLineGapStats(sampleY) {
  const intervals = crowdData
    .filter((person) => !person.excludeFromPacking)
    .map((person) => getAssetBounds(person))
    .filter((bounds) => sampleY >= bounds.top && sampleY <= bounds.bottom)
    .map((bounds) => ({
      left: max(0, bounds.left),
      right: min(1, bounds.right)
    }))
    .filter((interval) => interval.right > interval.left)
    .sort((a, b) => a.left - b.left);

  if (intervals.length === 0) {
    return { totalGap: 1, maxGap: 1 };
  }

  let totalGap = 0;
  let maxGap = 0;
  let coverageEdge = 0;

  intervals.forEach((interval) => {
    if (interval.left > coverageEdge) {
      const gap = interval.left - coverageEdge;
      totalGap += gap;
      maxGap = max(maxGap, gap);
    }

    coverageEdge = max(coverageEdge, interval.right);
  });

  if (coverageEdge < 1) {
    const trailingGap = 1 - coverageEdge;
    totalGap += trailingGap;
    maxGap = max(maxGap, trailingGap);
  }

  return { totalGap, maxGap };
}

function getGapPenalty() {
  return GAP_SAMPLE_ROWS.reduce((penalty, sampleY) => {
    const { totalGap, maxGap } = getLineGapStats(sampleY);
    return penalty + totalGap * 7600 + maxGap * 18000;
  }, 0);
}

function getWallflowerPenalty(wallflower) {
  const zones = getWallflowerZones(wallflower);
  let totalBody = 0;
  let totalFace = 0;
  let totalEyes = 0;
  let maxFace = 0;
  let maxEyes = 0;

  crowdData.forEach((person) => {
    if (person.zIndex <= wallflower.zIndex || person.img === 'wallflower') {
      return;
    }

    const coverage = getWallflowerCoverage(person, zones);
    totalBody += coverage.body;
    totalFace += coverage.face;
    totalEyes += coverage.eyes;
    maxFace = max(maxFace, coverage.face);
    maxEyes = max(maxEyes, coverage.eyes);
  });

  const faceOffscreen = getViewportMissRatio(zones.face);
  const eyesOffscreen = getViewportMissRatio(zones.eyes);

  return (
    totalEyes * 50000 +
    maxEyes * 95000 +
    totalFace * 9000 +
    maxFace * 18000 +
    totalBody * 900 +
    eyesOffscreen * 140000 +
    faceOffscreen * 24000
  );
}

function getTravelReward() {
  return crowdData.reduce(
    (sum, person) => sum + (person.isFixedX ? 0 : abs(person.x - person.baseX)),
    0
  );
}

function randomizeCrowdLayout() {
  crowdData.forEach((person) => {
    const size = getFittedAssetSize(person);
    person.drawW = size.w;
    person.drawH = size.h;
    person.x = person.baseX;
    person.flipX = person.allowFlip !== false && random() < 0.5;
    person.breathingRotate = false;
    person.breathingAmplitude = 0;
    person.breathingSpeed = 0;
    person.breathingPhase = 0;
    person.parallaxXDirection = person.img === 'wallflower'
      ? 0
      : person.img === 'crowd'
        ? -1
        : random() < 0.5 ? -1 : 1;
  });

  const movableCrowd = crowdData.filter((person) => !person.isFixedX);
  let bestLayout = null;
  let bestScore = Infinity;

  for (let attempt = 0; attempt < LAYOUT_ATTEMPTS; attempt++) {
    const candidateLayout = tightenHorizontalGaps(
      buildPackedLayout(movableCrowd),
      movableCrowd
    );
    applyLayout(candidateLayout);

    const wallflower = crowdData.find((person) => person.img === 'wallflower');
    const wallflowerPenalty = wallflower ? getWallflowerPenalty(wallflower) : 0;
    const gapPenalty = getGapPenalty();
    const travelReward = getTravelReward();
    const score = wallflowerPenalty + gapPenalty - travelReward * 80;

    if (score < bestScore) {
      bestScore = score;
      bestLayout = { ...candidateLayout };
    }
  }

  if (bestLayout) {
    applyLayout(bestLayout);
  }

  assignBreathingTilt();
}

function assignBreathingTilt() {
  const eligiblePeople = crowdData.filter(
    (person) => !BREATHING_ROTATION_EXCLUDED.has(person.img)
  );

  if (eligiblePeople.length === 0) {
    return;
  }

  const shuffled = [...eligiblePeople];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = floor(random(i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const rotatingCount = floor(random(2, min(eligiblePeople.length, 5) + 1));
  for (let i = 0; i < rotatingCount; i++) {
    const person = shuffled[i];
    person.breathingRotate = true;
    person.breathingAmplitude = random(0.025, 0.025);
    person.breathingSpeed = random(0.006, 0.012);
    person.breathingPhase = random(TWO_PI);
  }
}

function setup() {
  createCanvas(windowWidth, windowHeight);
  restartScene1BackgroundPlayback();
  window.scene2View?.init();

  crowdData = [
    {
      ...assetFromBottom('wallflower', 1575, -7, 238, 694, 1),
      allowFlip: false
    },
    assetFromBottom('photo', 58, -18, 856, 804, 2),
    assetFromBottom('yeah', 678, 0, 484, 896, 3),
    assetFromBottom('drink', 1690, -25, 322, 760, 4),
    assetFromTop('friends', 932, 384, 737, 726, 5),
    assetFromTop('xoxo', 1223, 456, 498, 670, 6),
    assetFromTop('glass', 1677, 554, 523, 547, 7),
    assetFromTop('talk2', 494, 464, 427, 641, 8),
    assetFromTop('talk1', 164, 453, 411, 675, 9),
    assetFromBottom('phone', 493, 0, 600, 571, 10),
    assetFromTop('hi', -211, 492, 656, 601, 11),
    assetFromTop('head2', 1129, 792, 565, 295, 12)
  ];

  crowdData.sort((a, b) => a.zIndex - b.zIndex);
  randomizeCrowdLayout();
}

function setupTracking() {
  video = createCapture(
    {
      video: {
        width: TRACKER_WIDTH,
        height: TRACKER_HEIGHT,
        facingMode: 'user'
      },
      audio: false
    },
    () => {
      videoReady = true;
      startPoseTracking();
    }
  );

  video.size(TRACKER_WIDTH, TRACKER_HEIGHT);
  video.elt.setAttribute('playsinline', '');
  video.hide();
}

function startPoseTracking() {
  if (!bodyPose || !video || !bodyPoseReady || !videoReady || trackingStarted) {
    return;
  }

  trackingStarted = true;
  bodyPose.detectStart(video, gotPoses);
}

function getSceneBounds() {
  const scale = min(width / FRAME_WIDTH, height / FRAME_HEIGHT);
  const sceneWidth = FRAME_WIDTH * scale;
  const sceneHeight = FRAME_HEIGHT * scale;

  return {
    x: (width - sceneWidth) / 2,
    y: height - sceneHeight,
    w: sceneWidth,
    h: sceneHeight
  };
}

function getPersonScreenRect(person, scene) {
  const drawW = person.drawW * scene.w;
  const drawH = person.drawH * scene.h;
  const x = scene.x + person.x * scene.w;
  const y = person.anchorY === 'bottom'
    ? scene.y + scene.h - (person.bottom * scene.h) - drawH
    : scene.y + person.y * scene.h;

  return {
    left: x,
    top: y,
    right: x + drawW,
    bottom: y + drawH,
    width: drawW,
    height: drawH
  };
}

function getWallflowerScreenRect() {
  const wallflower = crowdData.find((person) => person.img === 'wallflower');
  if (!wallflower) {
    return null;
  }

  return getPersonScreenRect(wallflower, getSceneBounds());
}

function getWallflowerClickRect() {
  const rect = getWallflowerScreenRect();
  if (!rect) {
    return null;
  }

  const padX = max(28, rect.width * 0.09);
  const padYTop = max(22, rect.height * 0.06);
  const padYBottom = max(28, rect.height * 0.08);

  return {
    left: rect.left - padX,
    top: rect.top - padYTop,
    right: rect.right + padX,
    bottom: rect.bottom + padYBottom
  };
}

function getPersonByImg(img) {
  return crowdData.find((person) => person.img === img) || null;
}

function isPointInRect(x, y, rect) {
  return (
    rect &&
    x >= rect.left &&
    x <= rect.right &&
    y >= rect.top &&
    y <= rect.bottom
  );
}

function drawBackground() {

  if (window.scene2View?.draw()) {
    //hide the GIF from scene2
    const bgGif = document.getElementById('scene1-bg-gif');
    if (bgGif) bgGif.style.display = 'none'; 
    
    return;
  }
  const bgGif = document.getElementById('scene1-bg-gif');
  
  if (bgGif) {
    bgGif.style.display = 'block';
    clear(); 
    
    return; 
  }
  const topColor = color('#8B8B8B');
  const bottomColor = color('#535353');

  for (let y = 0; y < height; y++) {
    const amount = map(y, 0, height, 0, 1);
    stroke(lerpColor(topColor, bottomColor, amount));
    line(0, y, width, y);
  }
}

function gotPoses(results) {
  poses = results;
}

function getKeypointConfidence(keypoint) {
  return keypoint?.confidence ?? keypoint?.score ?? 0;
}

function getPoseKeypoint(pose, names) {
  if (!pose?.keypoints) {
    return null;
  }

  for (const name of names) {
    const keypoint = pose.keypoints.find(
      (candidate) => candidate.name === name || candidate.part === name
    );

    if (keypoint && getKeypointConfidence(keypoint) > 0.1) {
      return keypoint;
    }
  }

  return null;
}

function getFaceAnchor() {
  const pose = poses[0];
  if (!pose) {
    return null;
  }

  const nose = getPoseKeypoint(pose, ['nose']);
  const leftEye = getPoseKeypoint(pose, ['left_eye', 'leftEye']);
  const rightEye = getPoseKeypoint(pose, ['right_eye', 'rightEye']);

  if (nose) {
    return { x: nose.x, y: nose.y };
  }

  if (leftEye && rightEye) {
    return {
      x: (leftEye.x + rightEye.x) / 2,
      y: (leftEye.y + rightEye.y) / 2
    };
  }

  return leftEye || rightEye || null;
}

function getBodyAnchor() {
  const pose = poses[0];
  if (!pose) {
    return null;
  }

  const leftShoulder = getPoseKeypoint(pose, ['left_shoulder', 'leftShoulder']);
  const rightShoulder = getPoseKeypoint(pose, ['right_shoulder', 'rightShoulder']);
  const leftHip = getPoseKeypoint(pose, ['left_hip', 'leftHip']);
  const rightHip = getPoseKeypoint(pose, ['right_hip', 'rightHip']);
  const points = [leftShoulder, rightShoulder, leftHip, rightHip].filter(Boolean);

  if (points.length === 0) {
    return null;
  }

  const center = points.reduce(
    (sum, point) => ({
      x: sum.x + point.x,
      y: sum.y + point.y
    }),
    { x: 0, y: 0 }
  );
  const shoulderSpan = leftShoulder && rightShoulder
    ? abs(rightShoulder.x - leftShoulder.x)
    : 0;
  const hipSpan = leftHip && rightHip
    ? abs(rightHip.x - leftHip.x)
    : 0;

  return {
    x: center.x / points.length,
    y: center.y / points.length,
    referenceSpan: max(shoulderSpan, hipSpan * 1.15)
  };
}

function getTrackingAnchor() {
  const face = getFaceAnchor();
  const body = getBodyAnchor();

  if (face && body) {
    return {
      x: lerp(face.x, body.x, IRIS_BODY_WEIGHT),
      y: lerp(face.y, body.y, IRIS_BODY_WEIGHT),
      referenceSpan: body.referenceSpan
    };
  }

  if (face) {
    return {
      ...face,
      referenceSpan: 0
    };
  }

  return body;
}

function updateIrisMotion() {
  const anchor = getTrackingAnchor();
  let targetX = 0;
  let hasTracking = false;

  if (anchor) {
    hasTracking = true;
    if (anchor.referenceSpan > 0) {
      const referenceSpan = max(anchor.referenceSpan, IRIS_MIN_REFERENCE_SPAN);
      const centeredOffset = (TRACKER_WIDTH * 0.5) - anchor.x;
      let normalizedOffset = constrain(
        (centeredOffset / referenceSpan) * IRIS_TRACKING_GAIN,
        -1.2,
        1.2
      );

      if (abs(normalizedOffset) < IRIS_HORIZONTAL_DEADZONE) {
        normalizedOffset = 0;
      } else {
        normalizedOffset = Math.sign(normalizedOffset) * map(
          abs(normalizedOffset),
          IRIS_HORIZONTAL_DEADZONE,
          1,
          0,
          1,
          true
        );
      }

      targetX = normalizedOffset * IRIS_MAX_OFFSET_X;
    } else {
      targetX = map(
        anchor.x,
        TRACKER_WIDTH * 0.2,
        TRACKER_WIDTH * 0.8,
        IRIS_MAX_OFFSET_X,
        -IRIS_MAX_OFFSET_X,
        true
      );
    }
  }

  if (hasTracking) {
    irisMotion.missingFrames = 0;
  } else {
    irisMotion.missingFrames += 1;
    if (irisMotion.missingFrames <= IRIS_LOST_TRACK_HOLD_FRAMES) {
      targetX = irisMotion.targetX;
    }
  }

  const constrainedTargetX = constrain(targetX, -IRIS_MAX_OFFSET_X, IRIS_MAX_OFFSET_X);
  const nextTargetParallax = constrain(
    constrainedTargetX * 0.38,
    -IRIS_PARALLAX_OFFSET,
    IRIS_PARALLAX_OFFSET
  );

  const filteredTargetX = abs(constrainedTargetX - irisMotion.targetX) < IRIS_JITTER_GATE
    ? irisMotion.targetX
    : constrainedTargetX;
  const filteredTargetParallax = abs(nextTargetParallax - irisMotion.targetParallax) < IRIS_JITTER_GATE
    ? irisMotion.targetParallax
    : nextTargetParallax;
  const targetSmoothing = hasTracking
    ? IRIS_TARGET_SMOOTHING
    : IRIS_RETURN_SMOOTHING;
  const motionSmoothing = hasTracking
    ? IRIS_SMOOTHING
    : IRIS_RETURN_SMOOTHING;

  irisMotion.targetX = lerp(
    irisMotion.targetX,
    filteredTargetX,
    targetSmoothing
  );
  irisMotion.targetParallax = lerp(
    irisMotion.targetParallax,
    filteredTargetParallax,
    targetSmoothing
  );

  irisMotion.x = lerp(
    irisMotion.x,
    irisMotion.targetX,
    motionSmoothing
  );
  irisMotion.parallax = lerp(
    irisMotion.parallax,
    irisMotion.targetParallax,
    motionSmoothing
  );
}

function isMouseInsideScene(scene) {
  return (
    mouseX >= scene.x &&
    mouseX <= scene.x + scene.w &&
    mouseY >= scene.y &&
    mouseY <= scene.y + scene.h
  );
}

function updateCrowdParallax(scene) {
  let targetX = 0;
  let targetY = 0;

  if (isMouseInsideScene(scene)) {
    targetX = map(
      mouseX,
      scene.x,
      scene.x + scene.w,
      -CROWD_PARALLAX_MAX_X,
      CROWD_PARALLAX_MAX_X,
      true
    );
    targetY = map(
      mouseY,
      scene.y,
      scene.y + scene.h,
      -CROWD_PARALLAX_MAX_Y,
      CROWD_PARALLAX_MAX_Y,
      true
    );
  }

  crowdParallax.x = lerp(crowdParallax.x, targetX, CROWD_PARALLAX_SMOOTHING);
  crowdParallax.y = lerp(crowdParallax.y, targetY, CROWD_PARALLAX_SMOOTHING);
}

function getPersonParallaxProfile(person) {
  if (person.img === 'wallflower') {
    return {
      xFactor: 0,
      yFactor: 0
    };
  }

  if (person.img === 'crowd') {
    return {
      xFactor: -0.14,
      yFactor: 0.1
    };
  }

  const baseFactor = map(person.zIndex, 2, 12, 0.22, 1.08, true);
  const xDirection = person.parallaxXDirection ?? 1;

  return {
    xFactor: baseFactor * xDirection,
    yFactor: baseFactor * 0.82
  };
}

function drawWallflowerIris(drawW, drawH) {
  const wallflowerScale = drawW / figures.wallflower.width;
  const directionalBias = irisMotion.x * IRIS_EYE_CONTACT_BIAS;
  const irisPairs = [
    {
      img: figures.irisL,
      centerX: WALLFLOWER_IRIS.leftX + irisMotion.x + directionalBias - irisMotion.parallax * 0.5
    },
    {
      img: figures.irisR,
      centerX: WALLFLOWER_IRIS.rightX + irisMotion.x - directionalBias + irisMotion.parallax * 0.5
    }
  ];

  irisPairs.forEach(({ img, centerX }) => {
    if (!img) {
      return;
    }

    const irisW = img.width * wallflowerScale;
    const irisH = img.height * wallflowerScale;
    const x = centerX * wallflowerScale - irisW / 2;
    const y = WALLFLOWER_IRIS.y * wallflowerScale - irisH / 2;
    image(img, x - drawW / 2, y - drawH / 2, irisW, irisH);
  });
}

function draw() {
  if (window.scene2View?.draw()) {
    return;
  }

  const scene = getSceneBounds();
  updateIrisMotion();
  updateCrowdParallax(scene);

  drawBackground();

  imageMode(CORNER);
  crowdData.forEach((person) => {
    const img = figures[person.img];
    if (!img) {
      return;
    }

    const drawW = person.drawW * scene.w;
    const drawH = person.drawH * scene.h;
    let x = scene.x + person.x * scene.w;
    let y = person.anchorY === 'bottom'
      ? scene.y + scene.h - (person.bottom * scene.h) - drawH
      : scene.y + person.y * scene.h;
    const parallaxProfile = getPersonParallaxProfile(person);

    x += crowdParallax.x * parallaxProfile.xFactor;
    y += crowdParallax.y * parallaxProfile.yFactor;

    push();
    translate(x + drawW / 2, y + drawH / 2);

    if (person.breathingRotate) {
      const parallaxDamping = 1 - min(abs(crowdParallax.x) / max(CROWD_PARALLAX_MAX_X, 1), 1) * 0.35;
      rotate(
        sin(frameCount * person.breathingSpeed + person.breathingPhase) *
        person.breathingAmplitude *
        parallaxDamping
      );
    }

    scale(person.flipX ? -1 : 1, 1);
    image(img, -drawW / 2, -drawH / 2, drawW, drawH);

    if (person.img === 'wallflower') {
      drawWallflowerIris(drawW, drawH);
    }

    pop();
  });
}

function getTopAssetAtMouse() {
  const scene = getSceneBounds();
  const wallflower = getPersonByImg('wallflower');

  const wallflowerClickRect = getWallflowerClickRect();
  if (wallflowerClickRect && isPointInRect(mouseX, mouseY, wallflowerClickRect)) {
    const drink = getPersonByImg('drink');
    const glass = getPersonByImg('glass');
    const priorityAssets = [glass, drink].filter(Boolean).sort((a, b) => b.zIndex - a.zIndex);

    for (const asset of priorityAssets) {
      if (isPointInRect(mouseX, mouseY, getPersonScreenRect(asset, scene))) {
        return asset;
      }
    }

    return wallflower;
  }

  const sortedAssets = [...crowdData].sort((a, b) => b.zIndex - a.zIndex);

  return sortedAssets.find((person) => {
    const rect = getPersonScreenRect(person, scene);
    return (
      mouseX >= rect.left &&
      mouseX <= rect.right &&
      mouseY >= rect.top &&
      mouseY <= rect.bottom
    );
  }) || null;
}

function mousePressed() {
  if (window.scene2View?.isActive()) {
    return;
  }

  if (window.introOverlay?.isActive && window.introOverlay.isActive()) {
    return;
  }

  const topAsset = getTopAssetAtMouse();
  if (topAsset) {
    if (INTERACTIVE_ASSET_SOUNDS[topAsset.img]) {
      playAssetAudio(topAsset.img);
      return;
    }

    if (topAsset.img === 'wallflower') {
      window.scene2View?.enter();
      return;
    }
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  window.scene2View?.resize();
}

window.scene1View = {
  restartBackground() {
    restartScene1BackgroundPlayback();
  },

  refreshBackground() {
    const currentBackground = figures.bg;
    scene1BgReloadToken += 1;
    const nextBackground = loadImage(
      getScene1BackgroundSrc(),
      () => {
        figures.bg = nextBackground;
        restartScene1BackgroundPlayback();
      },
      () => {
        figures.bg = currentBackground;
        restartScene1BackgroundPlayback();
      }
    );
  }
};

window.preload = preload;
window.setup = setup;
window.draw = draw;
window.windowResized = windowResized;
window.mousePressed = mousePressed;
// Handle the Webcam Notice Modal
document.addEventListener('DOMContentLoaded', () => {
  const notice = document.getElementById('webcam-notice');
  const acceptBtn = document.getElementById('webcam-accept');

  if (acceptBtn) {
    acceptBtn.addEventListener('click', () => {
      // 1. Hide the modal with a smooth fade
      notice.classList.add('modal-hidden');
      
      // 2. Now start the webcam tracking
      if (typeof setupTracking === 'function') {
        setupTracking();
      }
    });
  }
});

})();

