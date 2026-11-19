export const settings = {
  rooms: {
    minSize: 10,
    height: 4.5,
    wallThickness: 0.2,
    minGap: 0.9,
    door: { width: 2.2, height: 3.2 },
    shellRadius: 4,
    buildRadius: 2,
    imageRadius: 1,
  },
  visit: {
    perRoom: 6,
  },
  loadingBar: {
    fastShare: 0.78,
    fastDuration: 0.9,
    finishDuration: 0.3,
  },
  barriers: {
    distance: 1,
    postSpacing: 2.2,
    postHeight: 0.95,
    ropeSag: 0.1,
    maxDistanceFromRope: 1.2,
  },
  lights: {
    ambientIntensity: 3.2,
    fadeDuration: 0.6,
  },
  artworks: {
    defaultCenterHeight: 1.55,
    minBottom: 0.45,
    spotStrength: 6,
  },
  viewer: {
    maxZoom: 6,
    approachDuration: 1,
  },
  camera: {
    fov: 70,
    minHorizontalFov: 60,
    near: 0.1,
    far: 200,
    eyeHeight: 1.6,
  },
  player: {
    radius: 0.35,
    speed: 3.5,
    mouseLookSpeed: 0.002,
    touchLookSpeed: 0.005,
  },
  renderer: {
    maxPixelRatio: 2,
    background: 0x1a1a1f,
  },
} as const;
