import * as THREE from 'three';
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';
import { openModelStream } from './model-stream.js';

const $ = (id) => document.getElementById(id);
const canvas = $('art-canvas');
const stage = $('stage');
const page = document.querySelector('.page');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pointers = new Map();
let artworks = [];
const maxPitch = Math.PI / 2 - 0.02;
let angle = 0;
let targetAngle = 0;
let pitch = 0;
let targetPitch = 0;
let zoom = 1;
let targetZoom = 1;
let distance = 1600;
let targetDistance = distance;
let focal = 1600;
let targetFocal = focal;
let imageHeight = 1200;
let targetHeight = imageHeight;
let imageWidth = 1280;
let targetWidth = imageWidth;
let activeIndex = -2;
let autoRotate = false;

function angularDifference(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function directionSimilarity(yaw, elevation, art) {
  return Math.sin(elevation) * Math.sin(art.pitch) +
    Math.cos(elevation) * Math.cos(art.pitch) * Math.cos(angularDifference(yaw, art.angle));
}

function nearestIndex(yaw, elevation) {
  return artworks.reduce((nearest, art, index) =>
    directionSimilarity(yaw, elevation, art) > directionSimilarity(yaw, elevation, artworks[nearest]) ? index : nearest, 0);
}

async function loadArtworks() {
  const [catalogResponse, viewsResponse] = await Promise.all([
    fetch('artworks.json'),
    fetch('model/views.json')
  ]);
  if (!catalogResponse.ok) throw new Error(`Artwork catalog request failed (${catalogResponse.status}).`);
  if (!viewsResponse.ok) throw new Error(`Splat camera manifest request failed (${viewsResponse.status}).`);

  const [catalog, manifest] = await Promise.all([catalogResponse.json(), viewsResponse.json()]);
  if (!Array.isArray(catalog) || !Array.isArray(manifest.views) ||
      manifest.viewCount !== catalog.length || manifest.views.length !== catalog.length) {
    throw new Error('Artwork catalog and splat camera manifest do not match.');
  }

  return catalog.map((artwork, index) => {
    const view = manifest.views[index];
    if (view.slug !== artwork.slug || !Number.isFinite(view.angle) || !Number.isFinite(view.pitch)) {
      throw new Error(`Splat camera ${index + 1} does not match its artwork.`);
    }
    return { ...artwork, ...view };
  });
}

function setActive(index) {
  if (index === activeIndex) return;
  activeIndex = index;
  const art = artworks[index];
  const number = art ? String(index + 1).padStart(2, '0') : '—';
  const total = String(artworks.length).padStart(2, '0');
  $('detail-number').textContent = `${number} / ${total}`;
  $('work-tag').textContent = art ? `${art.period} · ${art.year}` : 'EXPLORING THE SPLAT';
  $('art-title').textContent = art ? art.title : 'Between perspectives';
  $('art-artist').textContent = art ? art.artist.toUpperCase() : 'KEEP EXPLORING';
  $('art-description').textContent = art ? art.description : 'You’re looking between the original painting viewpoints. Rotate the cloud or select a work to discover an image.';
  $('art-source').hidden = !art?.source;
  if (art?.source) $('art-source').href = art.source;
  document.querySelectorAll('.art-card').forEach((button, i) => {
    button.classList.toggle('active', i === index);
    button.setAttribute('aria-pressed', String(i === index));
  });
}

function stopOrbit() {
  autoRotate = false;
  $('orbit').setAttribute('aria-pressed', 'false');
  $('orbit-label').textContent = 'AUTO ROTATE';
  $('orbit-icon').textContent = '▶';
}

function chooseCamera(index) {
  const art = artworks[index];
  targetDistance = art.distance;
  targetFocal = art.focal;
  targetHeight = art.height;
  targetWidth = art.width;
}

function goTo(index) {
  stopOrbit();
  targetAngle = angle + angularDifference(artworks[index].angle, angle);
  targetPitch = artworks[index].pitch;
  targetZoom = 1;
  chooseCamera(index);
  if (reducedMotion) {
    angle = targetAngle;
    pitch = targetPitch;
    zoom = targetZoom;
    distance = targetDistance;
    focal = targetFocal;
    imageHeight = targetHeight;
    imageWidth = targetWidth;
  }
}

function changeZoom(factor) {
  targetZoom = THREE.MathUtils.clamp(targetZoom * factor, 0.55, 2.2);
}

function createCards() {
  const list = $('artwork-list');
  artworks.forEach((art, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'art-card';
    button.setAttribute('aria-label', `View ${art.title} by ${art.artist}`);
    button.setAttribute('aria-pressed', 'false');
    const imageContainer = document.createElement('div');
    imageContainer.className = 'art-thumb';
    const image = document.createElement('img');
    image.src = art.image;
    image.alt = '';
    const number = document.createElement('span');
    number.className = 'art-number';
    number.textContent = String(index + 1).padStart(2, '0');
    imageContainer.append(image, number);
    const info = document.createElement('div');
    info.className = 'art-card-info';
    const title = document.createElement('div');
    title.className = 'art-card-title';
    const titleText = document.createElement('span');
    titleText.textContent = art.title;
    const arrow = document.createElement('span');
    arrow.textContent = '↗';
    title.append(titleText, arrow);
    const artist = document.createElement('div');
    artist.className = 'art-card-artist';
    artist.textContent = art.artist.toUpperCase();
    info.append(title, artist);
    button.append(imageContainer, info);
    button.addEventListener('click', () => {
      goTo(index);
      document.querySelector('.collection').open = false;
    });
    list.append(button);
  });
}

function pointerDistance() {
  const [a, b] = Array.from(pointers.values());
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function bindControls() {
  $('previous').addEventListener('click', () => goTo((nearestIndex(targetAngle, targetPitch) + artworks.length - 1) % artworks.length));
  $('next').addEventListener('click', () => goTo((nearestIndex(targetAngle, targetPitch) + 1) % artworks.length));
  $('zoom-in').addEventListener('click', () => changeZoom(0.8));
  $('zoom-out').addEventListener('click', () => changeZoom(1.25));
  $('reset').addEventListener('click', () => goTo(0));
  $('orbit').addEventListener('click', () => {
    autoRotate = !autoRotate;
    if (autoRotate) {
      targetPitch = 0;
      targetZoom = 1;
    }
    $('orbit').setAttribute('aria-pressed', String(autoRotate));
    $('orbit-label').textContent = autoRotate ? 'PAUSE ROTATION' : 'AUTO ROTATE';
    $('orbit-icon').textContent = autoRotate ? 'Ⅱ' : '▶';
  });
  const fullscreen = $('fullscreen');
  if (!document.fullscreenEnabled) fullscreen.disabled = true;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement === page) await document.exitFullscreen();
      else await page.requestFullscreen();
      $('control-status').hidden = true;
    } catch (error) {
      $('control-status').textContent = `Fullscreen is unavailable: ${error.message}`;
      $('control-status').hidden = false;
    }
  });
  document.addEventListener('fullscreenchange', () => {
    const isFullscreen = document.fullscreenElement === page;
    fullscreen.setAttribute('aria-pressed', String(isFullscreen));
    fullscreen.textContent = isFullscreen ? '⛶ EXIT FULLSCREEN' : '⛶ FULLSCREEN';
  });
  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointers.size >= 2) return;
    stopOrbit();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('dragging');
  });
  stage.addEventListener('pointermove', (event) => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const before = pointers.size === 2 ? pointerDistance() : 0;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const after = pointerDistance();
      if (before > 0 && after > 0) changeZoom(before / after);
    } else {
      targetAngle -= (event.clientX - previous.x) * 0.006;
      targetPitch = THREE.MathUtils.clamp(targetPitch + (event.clientY - previous.y) * 0.006, -maxPitch, maxPitch);
      chooseCamera(nearestIndex(targetAngle, targetPitch));
    }
  });
  const endDrag = (event) => {
    pointers.delete(event.pointerId);
    if (!pointers.size) stage.classList.remove('dragging');
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('lostpointercapture', endDrag);
  stage.addEventListener('wheel', (event) => {
    event.preventDefault();
    changeZoom(Math.exp(THREE.MathUtils.clamp(event.deltaY, -100, 100) * 0.002));
  }, { passive: false });
  document.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
    if (event.target === stage && event.key.startsWith('Arrow')) {
      event.preventDefault();
      stopOrbit();
      if (event.key === 'ArrowLeft') targetAngle -= 0.1;
      if (event.key === 'ArrowRight') targetAngle += 0.1;
      if (event.key === 'ArrowUp') targetPitch = THREE.MathUtils.clamp(targetPitch + 0.1, -maxPitch, maxPitch);
      if (event.key === 'ArrowDown') targetPitch = THREE.MathUtils.clamp(targetPitch - 0.1, -maxPitch, maxPitch);
      chooseCamera(nearestIndex(targetAngle, targetPitch));
    } else {
      if (event.key === 'ArrowLeft') { event.preventDefault(); $('previous').click(); }
      if (event.key === 'ArrowRight') { event.preventDefault(); $('next').click(); }
    }
    if (event.key === '+' || event.key === '=') { event.preventDefault(); changeZoom(0.8); }
    if (event.key === '-') { event.preventDefault(); changeZoom(1.25); }
  });
}

async function start() {
  try {
    artworks = await loadArtworks();
    if (!artworks.length) throw new Error('The artwork collection is empty.');
    distance = targetDistance = artworks[0].distance;
    focal = targetFocal = artworks[0].focal;
    imageHeight = targetHeight = artworks[0].height;
    imageWidth = targetWidth = artworks[0].width;
    createCards();
    setActive(0);
    bindControls();

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 1, 10000);
    camera.up.set(0, -1, 0);
    scene.add(new SparkRenderer({ renderer }));
    const model = await openModelStream([
      'model/fifty-paintings.ply.part-1',
      'model/fifty-paintings.ply.part-2',
      'model/fifty-paintings.ply.part-3'
    ]);
    const splats = new SplatMesh({
      stream: model.stream,
      streamLength: model.length,
      fileType: 'ply',
      extSplats: true,
      onProgress: (event) => {
        if (event.lengthComputable) {
          $('loading').textContent = `Loading the Gaussian splat… ${Math.round(event.loaded / event.total * 100)}%`;
        }
      }
    });
    scene.add(splats);
    await splats.initialized;
    $('loading').hidden = true;

    let lastFrame = 0;
    renderer.setAnimationLoop((time) => {
      const elapsed = lastFrame ? Math.min((time - lastFrame) / 1000, 0.05) : 0;
      lastFrame = time;
      if (autoRotate) {
        targetAngle += elapsed * 0.18;
        chooseCamera(nearestIndex(targetAngle, targetPitch));
      }
      const smoothing = reducedMotion ? 1 : 1 - Math.exp(-elapsed * 5);
      angle += (targetAngle - angle) * smoothing;
      pitch += (targetPitch - pitch) * smoothing;
      zoom += (targetZoom - zoom) * smoothing;
      distance += (targetDistance - distance) * smoothing;
      focal += (targetFocal - focal) * smoothing;
      imageHeight += (targetHeight - imageHeight) * smoothing;
      imageWidth += (targetWidth - imageWidth) * smoothing;
      const index = nearestIndex(angle, pitch);
      setActive(directionSimilarity(angle, pitch, artworks[index]) > Math.cos(0.18) ? index : -1);
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.clientHeight);
      if (canvas.width !== Math.round(width * renderer.getPixelRatio()) || canvas.height !== Math.round(height * renderer.getPixelRatio())) {
        renderer.setSize(width, height, false);
      }
      camera.aspect = width / height;
      const fittedHeight = Math.max(imageHeight, imageWidth / camera.aspect);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(fittedHeight / (2 * focal)));
      camera.updateProjectionMatrix();
      const radius = distance * zoom;
      camera.position.set(
        Math.sin(angle) * Math.cos(pitch) * radius,
        -Math.sin(pitch) * radius,
        -Math.cos(angle) * Math.cos(pitch) * radius
      );
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    });
  } catch (error) {
    console.error(error);
    $('loading').hidden = true;
    $('error').textContent = `Unable to load the exhibition: ${error.message}`;
    $('error').hidden = false;
  }
}

start();
