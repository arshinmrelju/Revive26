(() => {
  'use strict';

  const db = window.reviveDb;
  const collectionName = 'prayerEntries';
  const startDate = '2026-11-30';
  const endDate = '2026-12-12';
  // Testing only: prayer.html?preview (or ?early) unlocks planting before
  // 30 November. On touch devices five quick taps on the season chip unlock
  // the same early access, so it no longer depends on typing a URL.
  const params = new URLSearchParams(window.location.search);
  const earlyAccessKeys = ['preview', 'early', 'earlyaccess', 'test'];
  let previewMode = earlyAccessKeys.some(key => params.has(key))
    || /preview|early/.test(window.location.hash.replace(/^#/, '').toLowerCase());
  const dayLength = 86400000;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dateFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const numberFormatter = new Intl.NumberFormat('en-IN');
  const leafColors = ['#7fb68b', '#a7c889', '#d2d58c', '#f5c96b'];
  const prayerChoices = [
    {
      key: 'holy-mass',
      label: 'Holy Mass',
      icon: '<path d="M7 3h10l-1.3 6.4a3.7 3.7 0 0 1-7.4 0Z"/><path d="M12 13.2V19"/><path d="M8 21h8"/>'
    },
    {
      key: 'our-father',
      label: 'Our Father',
      icon: '<path d="M12 3v18"/><path d="M6.5 8.5h11"/>'
    },
    {
      key: 'hail-mary',
      label: 'Hail Mary',
      icon: '<path d="M12 3.2 13.7 9l5.8 1.7-5.8 1.7L12 18.2l-1.7-5.8L4.5 10.7 10.3 9Z"/><path d="M18.5 16.5v4M16.5 18.5h4"/>'
    },
    {
      key: 'rosary',
      label: 'Rosary',
      icon: '<circle cx="12" cy="12" r="7.6"/><circle cx="12" cy="4.4" r="1"/><circle cx="17.4" cy="6.6" r="1"/><circle cx="19.6" cy="12" r="1"/><circle cx="17.4" cy="17.4" r="1"/><circle cx="12" cy="19.6" r="1"/><circle cx="6.6" cy="17.4" r="1"/><circle cx="4.4" cy="12" r="1"/><circle cx="6.6" cy="6.6" r="1"/><path d="M12 19.6V22"/>'
    },
    {
      key: 'divine-mercy',
      label: 'Divine Mercy',
      icon: '<path d="M12 20.4S5.2 16 5.2 11.6A3.8 3.8 0 0 1 12 9.1a3.8 3.8 0 0 1 6.8 2.5c0 4.4-6.8 8.8-6.8 8.8Z"/><path d="M12 9.1V4.2M8.6 10 6 6.4M15.4 10 18 6.4"/>'
    },
    {
      key: 'scripture',
      label: 'Scripture',
      icon: '<path d="M12 6.6C10 5 7.4 4.4 4 4.6v13.7c3.4-.2 6 .4 8 1.8 2-1.4 4.6-2 8-1.8V4.6c-3.4-.2-6 .4-8 2Z"/><path d="M12 6.6v13.5"/>'
    },
    {
      key: 'adoration',
      label: 'Adoration',
      icon: '<circle cx="12" cy="10" r="4"/><path d="M12 2.4v1.9M12 15.7v1.9M4.4 10h1.9M17.7 10h1.9M6.6 4.6 8 6M17.4 4.6 16 6M9 21h6"/>'
    },
    {
      key: 'fasting',
      label: 'Fasting',
      icon: '<path d="M3.4 11.4h17.2a8.6 8.6 0 0 1-17.2 0Z"/><path d="M8.4 21h7.2"/><path d="M9.2 3.4c-.8 1 .8 1.6 0 2.6M14.8 3.4c-.8 1 .8 1.6 0 2.6"/>'
    },
    {
      key: 'personal-prayer',
      label: 'Personal prayer',
      icon: '<path d="M12 3c1.9 2.7 2.9 4.3 2.9 5.9a2.9 2.9 0 0 1-5.8 0C9.1 7.3 10.1 5.7 12 3Z"/><rect x="9" y="13.6" width="6" height="7.4" rx="1"/>'
    }
  ];

  const state = {
    entries: [],
    prayerTotal: 0,
    today: '',
    timeProgress: 0,
    targetGrowth: 0,
    displayGrowth: 0,
    targetLeaves: 0,
    displayLeaves: 0,
    newestLeafIndex: null,
    animationFrame: null,
    leafTimer: null,
    countTimer: null,
    cooldownTimer: null,
    waterTimers: [],
    hasSnapshot: false,
    snapshotMetadata: null,
    loadError: null,
    isSubmitting: false,
    isCoolingDown: false,
    pendingPrayerIds: new Set(),
    pendingPrayerLabel: '',
    toastTimer: null,
    lastStage: ''
  };

  const el = {
    syncStatus: document.getElementById('sync-status'),
    scene: document.getElementById('tree-scene'),
    treeSvg: document.getElementById('tree-svg'),
    treeDescription: document.getElementById('tree-description'),
    livingTree: document.getElementById('living-tree'),
    pollenLayer: document.getElementById('pollen-layer'),
    rootLayer: document.getElementById('root-layer'),
    seedLayer: document.getElementById('seed-layer'),
    sproutLayer: document.getElementById('sprout-layer'),
    sproutStem: document.querySelector('.sprout-stem'),
    sproutLeaves: document.querySelectorAll('.sprout-leaf'),
    trunkPaths: document.querySelectorAll('.trunk'),
    branchLayer: document.getElementById('branch-layer'),
    barkLayer: document.getElementById('bark-layer'),
    leafLayer: document.getElementById('leaf-layer'),
    groundShadow: document.getElementById('ground-shadow'),
    waterLayer: document.getElementById('water-layer'),
    stageLabel: document.getElementById('stage-label'),
    seasonDay: document.getElementById('season-day'),
    seasonChip: document.querySelector('.season-chip'),
    seasonBar: document.getElementById('season-bar'),
    timelinePoints: document.querySelectorAll('.timeline-point'),
    daysLeft: document.getElementById('days-left'),
    prayerCount: document.getElementById('prayer-count'),
    communityNote: document.getElementById('community-note'),
    growthPercent: document.getElementById('growth-percent'),
    growthBar: document.getElementById('growth-bar'),
    latestPrayer: document.getElementById('latest-prayer'),
    waterButton: document.getElementById('water-button'),
    waterButtonLabel: document.getElementById('water-button-label'),
    waterHint: document.getElementById('water-hint'),
    actionError: document.getElementById('action-error'),
    prayerDialog: document.getElementById('prayer-dialog'),
    prayerDialogCopy: document.getElementById('prayer-dialog-copy'),
    todayCommunityStat: document.getElementById('today-community-stat'),
    todayPersonalStat: document.getElementById('today-personal-stat'),
    prayerOptions: document.getElementById('prayer-options'),
    prayerDialogClose: document.getElementById('prayer-dialog-close'),
    toast: document.getElementById('toast')
  };

  const tree = {
    trunks: [
      { path: el.trunkPaths[0], start: 0, end: 0.17 },
      { path: el.trunkPaths[1], start: 0.15, end: 0.33 },
      { path: el.trunkPaths[2], start: 0.31, end: 0.49 },
      { path: el.trunkPaths[3], start: 0.47, end: 0.64 }
    ],
    roots: [],
    branches: [],
    barks: [],
    leaves: []
  };

  function clamp(value, min = 0, max = 1) {
    return Math.min(max, Math.max(min, value));
  }

  function istDateKey(date = new Date()) {
    const parts = dateFormatter.formatToParts(date);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  function dateValue(key) {
    const [year, month, day] = key.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  }

  function seasonInfo() {
    const realToday = istDateKey();
    const today = previewMode && realToday < startDate ? startDate : realToday;
    const totalDays = Math.round((dateValue(endDate) - dateValue(startDate)) / dayLength);
    const elapsed = Math.floor((dateValue(today) - dateValue(startDate)) / dayLength);
    return {
      today,
      totalDays,
      elapsed,
      timeProgress: clamp(elapsed / totalDays),
      started: today >= startDate,
      ended: today >= endDate
    };
  }

  function prayerGrowth(total) {
    return total > 0 ? 1 - Math.exp(-total / 500) : 0;
  }

  // The shared tree grows slowly with each prayer and stays paced with the
  // season: each day unlocks its share of growth, while any extra prayers past
  // that mark still nudge the tree forward gently instead of hitting a hard
  // daily stop. Because growth is a pure function of the shared prayer total
  // and the season date, every visitor always sees the same tree at the same size.
  function seasonGrowth(season, prayerTotal) {
    const dayCeiling = clamp((season.elapsed + 1) / season.totalDays);
    const rawGrowth = prayerGrowth(prayerTotal);
    if (rawGrowth <= dayCeiling) return rawGrowth;
    const nextCeiling = clamp((season.elapsed + 2) / season.totalDays);
    const headroom = Math.max(0, nextCeiling - dayCeiling) * 0.35;
    const overflow = rawGrowth - dayCeiling;
    return dayCeiling + headroom * (1 - Math.exp(-overflow / 0.25));
  }

  function stageFor(growth) {
    if (growth < 0.02) return 'Seed';
    if (growth < 0.22) return 'Sprout';
    if (growth < 0.55) return 'Sapling';
    if (growth < 0.98) return 'Young tree';
    return 'Full tree';
  }

  function svgElement(tag, attributes = {}) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)));
    return element;
  }

  let randomState = 2612026;
  function random() {
    randomState = (randomState * 1664525 + 1013904223) >>> 0;
    return randomState / 4294967296;
  }

  function addRoot(path, width, start, end) {
    const element = svgElement('path', {
      d: path, class: 'root', pathLength: 1, 'stroke-width': width
    });
    el.rootLayer.append(element);
    tree.roots.push({ path: element, start, end });
  }

  function addLeaf(x, y, threshold, size, rotation) {
    const group = svgElement('g', {
      transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rotation.toFixed(2)})`
    });
    const shape = svgElement('path', {
      class: 'leaf-shape',
      d: 'M0 0C5-8 15-11 21-2C17 8 6 12 0 0Z',
      fill: leafColors[Math.floor(random() * leafColors.length)]
    });
    group.append(shape);
    el.leafLayer.append(group);
    tree.leaves.push({ group, shape, threshold, size });
  }

  function growBranch(x, y, angle, length, width, depth, start, end) {
    const bend = (random() - 0.5) * length * 0.22;
    const normalX = -Math.sin(angle);
    const normalY = Math.cos(angle);
    const directionX = Math.cos(angle);
    const directionY = Math.sin(angle);
    const endX = x + directionX * length + normalX * bend * 0.3;
    const endY = y + directionY * length + normalY * bend * 0.3;
    const controlOneX = x + directionX * length * 0.32 + normalX * bend;
    const controlOneY = y + directionY * length * 0.32 + normalY * bend;
    const controlTwoX = x + directionX * length * 0.72 + normalX * bend * 0.65;
    const controlTwoY = y + directionY * length * 0.72 + normalY * bend * 0.65;
    const path = svgElement('path', {
      class: 'branch',
      d: `M${x.toFixed(2)} ${y.toFixed(2)}C${controlOneX.toFixed(2)} ${controlOneY.toFixed(2)} ${controlTwoX.toFixed(2)} ${controlTwoY.toFixed(2)} ${endX.toFixed(2)} ${endY.toFixed(2)}`,
      pathLength: 1,
      'stroke-width': Math.max(1.2, width).toFixed(2)
    });
    el.branchLayer.append(path);
    tree.branches.push({ path, start, end });

    if (depth === 0) {
      for (let index = 0; index < 3; index += 1) {
        addLeaf(
          endX + (random() - 0.5) * 24,
          endY + (random() - 0.5) * 22,
          clamp(end + random() * 0.07, 0, 0.98),
          0.65 + random() * 0.55,
          random() * 360
        );
      }
      return;
    }

    if (depth === 1) {
      addLeaf(endX, endY, clamp(end + 0.02, 0, 0.98), 0.72 + random() * 0.4, random() * 360);
    }

    const spread = 0.32 + random() * 0.2;
    const ratio = 0.62 + random() * 0.13;
    const nextStart = end;
    const nextEnd = Math.min(0.97, end + (1 - end) * (0.48 + random() * 0.14));
    growBranch(endX, endY, angle - spread, length * ratio, width * 0.6, depth - 1, nextStart, nextEnd);
    growBranch(endX, endY, angle + spread, length * ratio * (0.94 + random() * 0.1), width * 0.58, depth - 1, nextStart, nextEnd);
  }

  function buildTree() {
    addRoot('M400 779C369 786 344 803 309 817', 8, 0.02, 0.2);
    addRoot('M400 779C431 787 461 803 497 819', 8, 0.02, 0.21);
    addRoot('M398 779C373 797 353 821 332 850', 5, 0.06, 0.27);
    addRoot('M403 779C426 799 449 824 469 851', 5, 0.06, 0.28);
    addRoot('M400 780C395 801 391 823 386 855', 4, 0.09, 0.31);
    addRoot('M400 779C418 799 437 810 463 824', 3, 0.1, 0.3);
    addRoot('M400 779C382 798 365 809 339 823', 3, 0.1, 0.3);

    const branches = [
      [398, 590, -2.58, 158, 20, 0.13, 0.34],
      [402, 510, -2.24, 184, 18, 0.23, 0.44],
      [398, 430, -0.91, 194, 17, 0.33, 0.53],
      [402, 360, -2.4, 154, 13, 0.43, 0.62],
      [400, 300, -0.56, 154, 12, 0.5, 0.69],
      [400, 252, -1.57, 126, 9, 0.58, 0.76]
    ];
    branches.forEach(([x, y, angle, length, width, start, end]) => {
      growBranch(x, y, angle, length, width, 3, start, end);
    });

    [
      ['M392 738c-5 38 2 68-1 103', 0.18],
      ['M395 622c4 37-2 75 1 112', 0.29],
      ['M397 500c-3 43 3 76 0 113', 0.41],
      ['M399 396c2 30-1 58 0 87', 0.53]
    ].forEach(([path, threshold]) => {
      const element = svgElement('path', { class: 'bark', d: path });
      el.barkLayer.append(element);
      tree.barks.push({ path: element, threshold });
    });

    tree.leaves.sort((first, second) => first.threshold - second.threshold || second.group.getAttribute('transform').localeCompare(first.group.getAttribute('transform')));
  }

  function buildPollen() {
    for (let index = 0; index < 24; index += 1) {
      const particle = svgElement('circle', {
        class: 'pollen',
        cx: (165 + random() * 470).toFixed(2),
        cy: (175 + random() * 360).toFixed(2),
        r: (1.1 + random() * 1.5).toFixed(2)
      });
      particle.style.setProperty('--drift', `${(random() - 0.5) * 46}px`);
      particle.style.setProperty('--duration', `${7 + random() * 7}s`);
      particle.style.setProperty('--delay', `${-random() * 12}s`);
      el.pollenLayer.append(particle);
    }
  }

  function revealPath(path, start, end, growth) {
    const reveal = clamp((growth - start) / (end - start));
    path.style.strokeDashoffset = String(1 - reveal);
    path.style.opacity = reveal > 0 ? '1' : '0';
  }

  function renderSprout(growth) {
    const stemReveal = clamp((growth - 0.003) / 0.09);
    el.sproutStem.style.strokeDashoffset = String(1 - stemReveal);
    const seasonHasBegun = state.timeProgress > 0 || state.prayerTotal > 0;
    const leftReveal = seasonHasBegun ? clamp((growth - 0.006) / 0.045) : 0;
    const rightReveal = seasonHasBegun ? clamp((growth - 0.03) / 0.07) : 0;
    el.sproutLeaves[0].style.opacity = String(leftReveal);
    el.sproutLeaves[0].style.transform = `scale(${0.25 + leftReveal * 0.75})`;
    el.sproutLeaves[0].style.fill = state.newestLeafIndex === 0 ? '#c5963f' : '';
    el.sproutLeaves[1].style.opacity = String(rightReveal);
    el.sproutLeaves[1].style.transform = `scale(${0.25 + rightReveal * 0.75})`;
  }

  function renderTree() {
    const growth = state.displayGrowth;
    const seedOpacity = 1 - clamp(growth / 0.12);
    el.seedLayer.style.opacity = String(seedOpacity);
    el.seedLayer.style.transform = `scale(${1 + growth * 0.35})`;
    el.pollenLayer.style.opacity = String(clamp((growth - 0.2) / 0.48) * 0.72);
    renderSprout(growth);

    tree.trunks.forEach(item => revealPath(item.path, item.start, item.end, growth));
    tree.roots.forEach(item => revealPath(item.path, item.start, item.end, growth));
    tree.branches.forEach(item => revealPath(item.path, item.start, item.end, growth));

    tree.barks.forEach(item => {
      item.path.style.opacity = String(clamp((growth - item.threshold) / 0.12) * 0.7);
    });

    el.groundShadow.setAttribute('rx', String(32 + growth * 88));
    el.groundShadow.setAttribute('ry', String(5 + growth * 12));
    el.groundShadow.style.opacity = String(0.025 + growth * 0.075);

    const structuralLimit = Math.ceil(tree.leaves.length * clamp((growth - 0.1) / 0.9));
    const availableLeaves = Math.min(state.displayLeaves, structuralLimit);
    tree.leaves.forEach((leaf, index) => {
      const branchReveal = clamp((growth - leaf.threshold) / 0.075);
      const countReveal = clamp(availableLeaves - index);
      const reveal = Math.min(branchReveal, countReveal);
      leaf.group.style.opacity = String(reveal);
      leaf.shape.style.transform = `scale(${(0.2 + reveal * 0.8) * leaf.size})`;
      const isNewest = index === state.newestLeafIndex && reveal > 0.2;
      leaf.shape.setAttribute('fill', isNewest ? '#c5963f' : leafColors[(index * 7 + Math.floor(leaf.threshold * 31)) % leafColors.length]);
    });
  }

  function renderReadouts() {
    const percent = Math.round(state.displayGrowth * 100);
    const stage = stageFor(state.displayGrowth);
    el.growthPercent.textContent = `${percent}%`;
    el.growthBar.style.width = `${percent}%`;
    if (stage !== state.lastStage) {
      state.lastStage = stage;
      el.stageLabel.textContent = stage;
    }
    el.treeDescription.textContent = `${stage}. ${numberFormatter.format(state.prayerTotal)} community ${state.prayerTotal === 1 ? 'prayer has' : 'prayers have'} watered this tree.`;
  }

  function renderSeason(season) {
    state.today = season.today;
    state.timeProgress = season.timeProgress;
    el.seasonBar.style.width = `${season.timeProgress * 100}%`;
    el.timelinePoints[0].classList.toggle('is-current', !season.ended);
    el.timelinePoints[1].classList.toggle('is-current', season.ended);

    if (!season.started) {
      const daysUntil = Math.ceil((dateValue(startDate) - dateValue(season.today)) / dayLength);
      el.seasonDay.textContent = 'Planting begins 30 Nov';
      el.daysLeft.textContent = daysUntil === 1 ? 'The seed is planted tomorrow.' : `Planting begins in ${daysUntil} days.`;
    } else if (season.ended) {
      el.seasonDay.textContent = 'Season complete';
      el.daysLeft.textContent = 'The tree keeps growing with every prayer.';
    } else {
      const dayNumber = Math.min(season.totalDays, season.elapsed + 1);
      const daysRemaining = Math.max(0, season.totalDays - season.elapsed);
      el.seasonDay.textContent = `Day ${String(dayNumber).padStart(2, '0')} of ${season.totalDays}`;
      el.daysLeft.textContent = daysRemaining === 0 ? 'Full growth on 12 Dec.' : `${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} until 12 Dec.`;
    }
  }

  function latestPrayerLabel(entry) {
    const millis = typeof entry.createdAt?.toMillis === 'function'
      ? entry.createdAt.toMillis()
      : Number(entry.createdAt?.seconds) * 1000;
    if (!Number.isFinite(millis)) return 'The latest prayer has joined the tree.';
    const minutes = Math.max(0, Math.floor((Date.now() - millis) / 60000));
    if (minutes < 1) return 'Latest prayer: just now.';
    if (minutes < 60) return `Latest prayer: ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago.`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Latest prayer: ${hours} ${hours === 1 ? 'hour' : 'hours'} ago.`;
    const days = Math.floor(hours / 24);
    return `Latest prayer: ${days} ${days === 1 ? 'day' : 'days'} ago.`;
  }

  function renderStats() {
    el.prayerCount.textContent = numberFormatter.format(state.prayerTotal);
    if (!state.prayerTotal) {
      el.communityNote.textContent = 'The first drop can be yours.';
    } else if (state.prayerTotal === 1) {
      el.communityNote.textContent = 'A single prayer has taken root.';
    } else {
      el.communityNote.textContent = 'Growing together, one prayer at a time.';
    }

    const latest = state.entries[0];
    el.latestPrayer.textContent = latest ? latestPrayerLabel(latest) : '';
  }

  function renderAction() {
    const season = seasonInfo();
    el.waterButton.classList.remove('is-busy');
    let canWater = false;

    if (!season.started) {
      el.waterButtonLabel.textContent = 'Planting begins 30 Nov';
      el.waterHint.textContent = 'Return tomorrow to offer the first prayer. No account needed.';
    } else if (!db || state.loadError) {
      el.waterButtonLabel.textContent = 'Reconnecting…';
      el.waterHint.textContent = 'The live tree is unavailable. Check your connection and try again.';
    } else if (!state.hasSnapshot) {
      el.waterButton.classList.add('is-busy');
      el.waterButtonLabel.textContent = 'Connecting…';
      el.waterHint.textContent = 'Connecting to the shared prayer tree…';
    } else if (state.isSubmitting) {
      el.waterButton.classList.add('is-busy');
      el.waterButtonLabel.textContent = 'Watering…';
      el.waterHint.textContent = 'Sending your prayer to the shared tree…';
    } else if (state.isCoolingDown) {
      el.waterButtonLabel.textContent = 'Prayer received';
      el.waterHint.textContent = 'Your prayer is joining the living tree.';
    } else {
      canWater = true;
      el.waterButtonLabel.textContent = 'Water with a prayer';
      el.waterHint.textContent = 'Tap the tree or button, then choose the prayer you offered.';
    }

    el.waterButton.disabled = !canWater;
    el.scene.setAttribute('aria-disabled', String(!canWater));
    el.scene.setAttribute('aria-label', canWater
      ? 'Water the Revive 26 prayer tree'
      : season.started ? 'The Revive 26 prayer tree is reconnecting' : 'Tree planting begins 30 November');
  }

  function updateTargets() {
    const season = seasonInfo();
    renderSeason(season);
    const growth = seasonGrowth(season, state.prayerTotal);
    state.targetGrowth = growth;
    state.targetLeaves = Math.round(tree.leaves.length * clamp((growth - 0.1) / 0.9));
    renderStats();
    renderAction();
    animateToTargets();
  }

  function animateToTargets() {
    if (state.animationFrame) cancelAnimationFrame(state.animationFrame);
    const growthDifference = state.targetGrowth - state.displayGrowth;
    const leafDifference = state.targetLeaves - state.displayLeaves;
    if (Math.abs(growthDifference) < 0.0001 && Math.abs(leafDifference) < 0.01) {
      state.displayGrowth = state.targetGrowth;
      state.displayLeaves = state.targetLeaves;
      renderTree();
      renderReadouts();
      return;
    }
    if (reduceMotion) {
      state.displayGrowth = state.targetGrowth;
      state.displayLeaves = state.targetLeaves;
      renderTree();
      renderReadouts();
      return;
    }

    const fromGrowth = state.displayGrowth;
    const fromLeaves = state.displayLeaves;
    const startedAt = performance.now();
    const duration = 1250;
    const tick = now => {
      const progress = clamp((now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      state.displayGrowth = fromGrowth + growthDifference * eased;
      state.displayLeaves = fromLeaves + leafDifference * eased;
      renderTree();
      renderReadouts();
      if (progress < 1) {
        state.animationFrame = requestAnimationFrame(tick);
      } else {
        state.animationFrame = null;
      }
    };
    state.animationFrame = requestAnimationFrame(tick);
  }

  function waterTree(amount = 1) {
    if (reduceMotion) return;
    state.waterTimers.forEach(clearTimeout);
    state.waterTimers = [];
    el.waterLayer.replaceChildren();
    el.scene.classList.remove('is-watered');
    void el.scene.offsetWidth;
    el.scene.classList.add('is-watered');

    const dropCount = Math.min(30, 10 + amount * 2);
    const fall = Math.round(el.scene.clientHeight * 0.72);
    for (let index = 0; index < dropCount; index += 1) {
      const drop = document.createElement('span');
      drop.className = 'water-drop';
      drop.style.setProperty('--left', `${18 + random() * 64}%`);
      drop.style.setProperty('--drift', `${(random() - 0.5) * 70}px`);
      drop.style.setProperty('--fall', `${fall}px`);
      drop.style.setProperty('--duration', `${760 + random() * 520}ms`);
      drop.style.setProperty('--delay', `${random() * 220}ms`);
      el.waterLayer.append(drop);
    }

    state.waterTimers.push(setTimeout(() => el.scene.classList.remove('is-watered'), 1500));
    state.waterTimers.push(setTimeout(() => el.waterLayer.replaceChildren(), 1900));
  }

  function highlightNewestLeaf() {
    clearTimeout(state.leafTimer);
    state.newestLeafIndex = state.targetLeaves - 1;
    renderTree();
    state.leafTimer = setTimeout(() => {
      state.newestLeafIndex = null;
      renderTree();
    }, 3200);
  }

  function pulsePrayerCount() {
    clearTimeout(state.countTimer);
    el.prayerCount.parentElement.classList.remove('has-new-prayer');
    void el.prayerCount.offsetWidth;
    el.prayerCount.parentElement.classList.add('has-new-prayer');
    state.countTimer = setTimeout(() => {
      el.prayerCount.parentElement.classList.remove('has-new-prayer');
    }, 900);
  }

  function setSyncStatus(mode, text) {
    el.syncStatus.className = `sync-status ${mode || ''}`.trim();
    el.syncStatus.replaceChildren();
    const dot = document.createElement('span');
    dot.setAttribute('aria-hidden', 'true');
    el.syncStatus.append(dot, document.createTextNode(text));
  }

  function showToast(message, isError = false) {
    clearTimeout(state.toastTimer);
    el.toast.textContent = message;
    el.toast.classList.toggle('is-error', isError);
    el.toast.hidden = false;
    state.toastTimer = setTimeout(() => { el.toast.hidden = true; }, 3800);
  }

  function showActionError(message) {
    el.actionError.textContent = message;
    el.actionError.hidden = !message;
  }

  const dailyStorageKey = 'revive26_daily_prayers';

  function readDailyLog(today) {
    try {
      const raw = window.localStorage.getItem(dailyStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.date === today) {
          return {
            date: today,
            total: Number(parsed.total) || 0,
            byPractice: parsed.byPractice && typeof parsed.byPractice === 'object' ? parsed.byPractice : {}
          };
        }
      }
    } catch {
      // Ignore storage errors in private browsing or restricted contexts.
    }
    return { date: today, total: 0, byPractice: {} };
  }

  function recordDailyPrayer(today, practiceKey) {
    const log = readDailyLog(today);
    log.total += 1;
    log.byPractice[practiceKey] = (Number(log.byPractice[practiceKey]) || 0) + 1;
    try {
      window.localStorage.setItem(dailyStorageKey, JSON.stringify(log));
    } catch {
      // Ignore storage errors in private browsing or restricted contexts.
    }
    return log;
  }

  function communityTodayTotal(today) {
    return state.entries.reduce((sum, entry) => (
      entry.prayerDate === today ? sum + (Number(entry.quantity) || 0) : sum
    ), 0);
  }

  function renderDialogStats() {
    const season = seasonInfo();
    const todayTotal = communityTodayTotal(season.today);
    const log = readDailyLog(season.today);

    if (el.todayCommunityStat) {
      const unit = todayTotal === 1 ? 'prayer' : 'prayers';
      el.todayCommunityStat.innerHTML = `<strong>${numberFormatter.format(todayTotal)}</strong> ${unit} today`;
    }
    if (el.todayPersonalStat) {
      el.todayPersonalStat.textContent = log.total > 0
        ? `${numberFormatter.format(log.total)}× by you`
        : 'First drop today';
    }
    if (el.prayerDialogCopy) {
      el.prayerDialogCopy.textContent = log.total > 0
        ? 'Offer another prayer whenever you pray today.'
        : 'Each prayer adds a leaf to the shared tree.';
    }
    if (el.prayerOptions) {
      el.prayerOptions.querySelectorAll('.prayer-option').forEach(button => {
        const badge = button.querySelector('.prayer-option-badge');
        if (!badge) return;
        const count = Number(log.byPractice[button.dataset.practice]) || 0;
        badge.textContent = `×${count}`;
        badge.hidden = count <= 0;
      });
    }
  }

  function buildPrayerChoices() {
    const fragment = document.createDocumentFragment();
    prayerChoices.forEach(choice => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'prayer-option';
      button.dataset.practice = choice.key;
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${choice.icon}</svg><span class="prayer-option-label">${choice.label}</span><span class="prayer-option-badge" hidden></span>`;
      fragment.append(button);
    });
    el.prayerOptions.replaceChildren(fragment);
  }

  function openPrayerDialog() {
    if (!el.prayerDialog || el.waterButton.disabled || state.isSubmitting) return;
    showActionError('');
    renderDialogStats();
    if (!el.prayerDialog.open) {
      if (typeof el.prayerDialog.showModal === 'function') el.prayerDialog.showModal();
      else el.prayerDialog.setAttribute('open', '');
    }
    const firstChoice = el.prayerOptions.querySelector('.prayer-option');
    if (firstChoice) firstChoice.focus();
  }

  function closePrayerDialog() {
    if (!el.prayerDialog || !el.prayerDialog.open) return;
    if (typeof el.prayerDialog.close === 'function') el.prayerDialog.close();
    else el.prayerDialog.removeAttribute('open');
  }

  function subscribeToTree() {
    if (!db) {
      state.loadError = new Error('Firestore is unavailable.');
      setSyncStatus('is-offline', 'Unavailable');
      renderAction();
      return;
    }

    setSyncStatus('', 'Connecting');
    db.collection(collectionName).orderBy('createdAt', 'desc').onSnapshot(snapshot => {
      state.loadError = null;
      state.snapshotMetadata = snapshot.metadata;
      const confirmedDocs = snapshot.docs.filter(doc => !doc.metadata.hasPendingWrites);
      const confirmedIds = new Set(confirmedDocs.map(doc => doc.id));
      const localConfirmed = [...state.pendingPrayerIds].filter(id => confirmedIds.has(id));
      localConfirmed.forEach(id => state.pendingPrayerIds.delete(id));
      state.entries = confirmedDocs.map(doc => ({ ...doc.data(), id: doc.id }));
      const previousTotal = state.prayerTotal;
      const previousGrowth = state.targetGrowth;
      state.prayerTotal = state.entries.reduce((total, entry) => total + (Number(entry.quantity) || 0), 0);
      updateTargets();
      if (el.prayerDialog && el.prayerDialog.open) renderDialogStats();

      if (state.hasSnapshot && state.prayerTotal > previousTotal) {
        waterTree(state.prayerTotal - previousTotal);
        if (state.targetGrowth > previousGrowth + 0.0001) highlightNewestLeaf();
        pulsePrayerCount();
      }
      if (localConfirmed.length) {
        showToast(state.pendingPrayerLabel
          ? `Your ${state.pendingPrayerLabel} watered the tree.`
          : 'Your prayer watered the tree.');
        state.pendingPrayerLabel = '';
      }
      state.hasSnapshot = true;

      if (snapshot.metadata.hasPendingWrites) {
        setSyncStatus('is-syncing', 'Saving prayer');
      } else if (snapshot.metadata.fromCache) {
        setSyncStatus('is-offline', 'Offline view');
      } else {
        setSyncStatus('is-live', 'Live');
      }
      renderAction();
    }, error => {
      console.error('Prayer tree subscription failed:', error);
      state.loadError = error;
      setSyncStatus('is-offline', 'Unavailable');
      renderAction();
    });
  }

  async function savePrayer(practice) {
    if (state.isSubmitting) return;
    const season = seasonInfo();
    if (!season.started) {
      showActionError('The seed is planted on 30 November. Please return tomorrow to water it.');
      return;
    }
    if (!db || state.loadError || !state.hasSnapshot) {
      showActionError('The prayer tree is still connecting. Please try again in a moment.');
      return;
    }

    const choice = prayerChoices.find(item => item.key === practice) || prayerChoices[prayerChoices.length - 1];
    state.isSubmitting = true;
    state.pendingPrayerLabel = choice.label;
    showActionError('');
    renderAction();
    const reference = db.collection(collectionName).doc();
    state.pendingPrayerIds.add(reference.id);
    let saved = false;
    try {
      await reference.set({
        id: reference.id,
        authorId: 'anonymous',
        authorName: 'Anonymous',
        practice: choice.key,
        customPractice: '',
        quantity: 1,
        note: '',
        prayerDate: season.today,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      saved = true;
      recordDailyPrayer(season.today, choice.key);
      renderDialogStats();
    } catch (error) {
      console.error('Prayer save failed:', error);
      state.pendingPrayerIds.delete(reference.id);
      let message = 'Your prayer could not be saved. Please try again.';
      if (error.code === 'permission-denied') message = 'The tree could not accept this prayer right now. Please try again.';
      if (error.code === 'unavailable') message = 'Could not connect to the prayer tree. Check your internet and try again.';
      showActionError(message);
    } finally {
      state.isSubmitting = false;
      state.pendingPrayerLabel = saved ? state.pendingPrayerLabel : '';
      renderAction();
    }
  }

  function bindEvents() {
    el.waterButton.addEventListener('click', openPrayerDialog);
    el.scene.addEventListener('click', openPrayerDialog);
    el.scene.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openPrayerDialog();
      }
    });

    let previewTaps = 0;
    let previewTapTimer = null;
    if (el.seasonChip) {
      el.seasonChip.addEventListener('click', () => {
        if (previewMode) return;
        clearTimeout(previewTapTimer);
        previewTaps += 1;
        previewTapTimer = setTimeout(() => { previewTaps = 0; }, 1500);
        if (previewTaps < 5) return;
        previewTaps = 0;
        previewMode = true;
        document.documentElement.dataset.preview = 'true';
        updateTargets();
        showToast('Early access unlocked for this visit.');
      });
    }

    el.prayerOptions.addEventListener('click', event => {
      const button = event.target.closest('[data-practice]');
      if (!button || button.disabled) return;
      const practice = button.dataset.practice;
      closePrayerDialog();
      savePrayer(practice);
    });
    el.prayerDialogClose.addEventListener('click', closePrayerDialog);
    el.prayerDialog.addEventListener('click', event => {
      if (event.target === el.prayerDialog) closePrayerDialog();
    });
    window.addEventListener('online', () => {
      if (state.snapshotMetadata && !state.snapshotMetadata.fromCache && !state.snapshotMetadata.hasPendingWrites) {
        setSyncStatus('is-live', 'Live');
      } else {
        setSyncStatus('is-syncing', 'Reconnecting');
      }
      renderAction();
    });
    window.addEventListener('offline', () => {
      setSyncStatus('is-offline', 'Offline view');
      renderAction();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) updateTargets();
    });
  }

  function initialize() {
    if (previewMode) {
      document.documentElement.dataset.preview = 'true';
      console.info('Revive 26 preview mode: the 30 November planting gate is bypassed for this visit.');
    }
    buildTree();
    buildPollen();
    buildPrayerChoices();
    bindEvents();
    renderTree();
    updateTargets();
    subscribeToTree();
    setInterval(() => {
      if (!document.hidden) updateTargets();
    }, 60000);
  }

  initialize();
})();
