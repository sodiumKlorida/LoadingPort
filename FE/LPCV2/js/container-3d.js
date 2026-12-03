const THREE_MODULE_URL = 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';
const CONTAINER_COLORS = {
  '20 FT': 0x168bc1,
  '21 FT': 0x8054c7,
  '40 FT': 0xd89518
};
const previewRoots = [
  document.getElementById('availableContainerCards'),
  document.getElementById('tier-view-host')
].filter(Boolean);

function createContainerModel(THREE, sizeLabel) {
  const length = sizeLabel === '40 FT' ? 3.1 : 2.05;
  const width = 0.76;
  const height = 0.86;
  const baseColor = CONTAINER_COLORS[sizeLabel];
  const color = new THREE.Color(baseColor);
  
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.72,
    metalness: 0.08
  });

  const ribMaterial = new THREE.MeshStandardMaterial({
    color: color.clone().multiplyScalar(0.76),
    roughness: 0.78,
    metalness: 0.06
  });

  const trimMaterial = new THREE.MeshStandardMaterial({
    color: color.clone().multiplyScalar(0.62),
    roughness: 0.68,
    metalness: 0.12
  });

  const group = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(length, height, width), bodyMaterial);
  group.add(body);

  const ribCount = sizeLabel === '40 FT' ? 27 : 18;
  
  for (let index = 0; index < ribCount; index += 1) {
    const x = -length / 2 + (length * (index + 0.5)) / ribCount;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, height * 0.89, 0.024),
      index % 3 === 0 ? bodyMaterial : ribMaterial
    );
    rib.position.set(x, 0, width / 2 + 0.012);
    group.add(rib);
  }

  const endRibCount = 8;

  for (let index = 0; index < endRibCount; index += 1) {
    const z = -width / 2 + (width * (index + 0.5)) / endRibCount;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, height * 0.89, 0.032),
      index % 2 === 0 ? bodyMaterial : ribMaterial
    );
    rib.position.set(-length / 2 - 0.012, 0, z);
    group.add(rib);
  }

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, height * 0.8, width * 0.84),
    trimMaterial
  );

  door.position.set(length / 2 + 0.014, 0, 0);

  group.add(door);

  for (let index = 0; index < 5; index += 1) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, height * 0.72, 0.018),
      bodyMaterial
    );
    bar.position.set(length / 2 + 0.036, 0, -width * 0.31 + index * width * 0.155);
    group.add(bar);
  }

  const cornerGeometry = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  for (const x of [-length / 2, length / 2]) {
    for (const z of [-width / 2, width / 2]) {
      for (const y of [-height / 2, height / 2]) {
        const corner = new THREE.Mesh(cornerGeometry, trimMaterial);
        corner.position.set(x, y, z);
        group.add(corner);
      }
    }
  }

  const lowerRail = new THREE.Mesh(
    new THREE.BoxGeometry(length + 0.06, 0.075, 0.075),
    trimMaterial
  );

  lowerRail.position.set(0, -height / 2 - 0.015, width / 2);
  
  group.add(lowerRail);

  return group;
}

function renderContainerSprite(THREE, renderer, sizeLabel, view) {
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 1.8));

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
  keyLight.position.set(4, 7, 6);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xffffff, 0.7);
  fillLight.position.set(-5, 2, -3);
  scene.add(fillLight);

  const container = createContainerModel(THREE, sizeLabel);
  scene.add(container);

  const bounds = new THREE.Box3().setFromObject(container);
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  let camera;
  if (view === 'cell') {
    camera = new THREE.PerspectiveCamera(35, 144 / 96, 0.1, 100);
    const lookDirection = new THREE.Vector3(-1, 0.56, 1).normalize();
    const corners = [];
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          corners.push(new THREE.Vector3(x, y, z));
        }
      }
    }
    let distance = sphere.radius * 2.35;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      camera.position.copy(sphere.center).addScaledVector(lookDirection, distance);
      camera.lookAt(sphere.center);
      camera.updateMatrixWorld(true);
      const maxExtent = corners.reduce((extent, corner) => {
        const projected = corner.clone().project(camera);
        return Math.max(extent, Math.abs(projected.x), Math.abs(projected.y));
      }, 0);
      if (maxExtent <= 0.88) break;
      distance *= (maxExtent / 0.88) * 1.02;
    }
  } else {
    camera = new THREE.PerspectiveCamera(30, 144 / 96, 0.1, 100);
    const lookDirection = new THREE.Vector3(1, 0.72, 1).normalize();
    camera.position.copy(sphere.center).addScaledVector(lookDirection, 5.4);
    camera.lookAt(sphere.center);
  }

  renderer.render(scene, camera);
  return view === 'cell'
    ? cropSpriteToContent(renderer.domElement)
    : renderer.domElement.toDataURL('image/png');
}

function cropSpriteToContent(source) {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0);

  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] <= 16) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) throw new Error('Three.js produced an empty container preview.');

  const padding = 2;
  left = Math.max(0, left - padding);
  top = Math.max(0, top - padding);
  right = Math.min(width - 1, right + padding);
  bottom = Math.min(height - 1, bottom + padding);

  const cropped = document.createElement('canvas');
  cropped.width = right - left + 1;
  cropped.height = bottom - top + 1;
  cropped.getContext('2d').drawImage(
    canvas,
    left,
    top,
    cropped.width,
    cropped.height,
    0,
    0,
    cropped.width,
    cropped.height
  );
  return cropped.toDataURL('image/png');
}

function applyContainerSprites(sprites) {
  previewRoots.forEach((root) => {
    root.querySelectorAll('.container-3d-preview[data-container-size]').forEach((preview) => {
      const view = preview.dataset.containerView === 'cell' ? 'cell' : 'isometric';
      const sprite = sprites.get(`${preview.dataset.containerSize}:${view}`);
      if (sprite && preview.dataset.spriteReady !== 'true') {
        preview.style.backgroundImage = `url("${sprite}")`;
        preview.dataset.spriteReady = 'true';
      }
    });
  });
}

async function initializeContainerSprites() {
  try {
    const THREE = await import(THREE_MODULE_URL);
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true
    });
    renderer.setPixelRatio(1);
    renderer.setSize(144, 96, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const sprites = new Map();
    Object.keys(CONTAINER_COLORS).forEach((sizeLabel) => {
      sprites.set(`${sizeLabel}:isometric`, renderContainerSprite(THREE, renderer, sizeLabel, 'isometric'));
      sprites.set(`${sizeLabel}:cell`, renderContainerSprite(THREE, renderer, sizeLabel, 'cell'));
    });
    renderer.dispose();
    applyContainerSprites(sprites);

    let updateScheduled = false;
    const observer = new MutationObserver(() => {
      if (updateScheduled) return;
      updateScheduled = true;
      requestAnimationFrame(() => {
        updateScheduled = false;
        applyContainerSprites(sprites);
      });
    });
    previewRoots.forEach((root) => observer.observe(root, { childList: true, subtree: true }));
  } catch (error) {
    console.error('Three.js container previews could not be initialized; CSS fallback remains active.', error);
  }
}

initializeContainerSprites();
