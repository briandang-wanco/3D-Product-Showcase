import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMessageSign } from './messageSign.js';

const BACKGROUND = 0xe3e6ea;

// Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
document.getElementById('viewer').appendChild(renderer.domElement);

// Scene, with a soft studio environment for reflections
const scene = new THREE.Scene();
scene.background = new THREE.Color(BACKGROUND);
scene.fog = new THREE.Fog(BACKGROUND, 18, 42);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

// Lights
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(5, 9, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.02;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.6));

// Ground
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(40, 64),
  new THREE.MeshStandardMaterial({ color: 0xd4d8dd, roughness: 1 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// The product, centered over the origin
const sign = createMessageSign();
scene.add(sign.object);
const center = new THREE.Box3().setFromObject(sign.object).getCenter(new THREE.Vector3());
sign.object.position.x -= center.x;
sign.object.position.z -= center.z;

// Camera and mouse / touch controls
const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 100);
const target = new THREE.Vector3(0, 1.9, 0);
const offset = new THREE.Vector3(6.6, 1.6, 8.6);
if (camera.aspect < 1) offset.multiplyScalar(Math.min(1 / camera.aspect, 1.6));
camera.position.copy(target).add(offset);

// Center the model in the space the info panel leaves free.
const panel = document.querySelector('.panel');
function fitView() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const rect = panel.getBoundingClientRect();
  camera.aspect = w / h;
  if (w > 640) camera.setViewOffset(w, h, -rect.right / 2, 0, w, h);
  else camera.setViewOffset(w, h, 0, -rect.bottom / 2, w, h);
  renderer.setSize(w, h);
}
fitView();

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(target);
controls.enableDamping = true;
controls.minDistance = 2.5;
controls.maxDistance = 22;
controls.maxPolarAngle = Math.PI / 2 - 0.03; // stay above the ground
controls.autoRotate = true;
controls.autoRotateSpeed = 0.6;
controls.addEventListener('start', () => {
  controls.autoRotate = false;
});
controls.update();

// Deploy / stow toggle
const toggle = document.getElementById('toggle-mode');
let deployed = true;
toggle.addEventListener('click', () => {
  deployed = !deployed;
  sign.setDeployed(deployed);
  toggle.textContent = deployed ? 'Stow for travel' : 'Deploy sign';
});

window.addEventListener('resize', fitView);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  sign.update(dt);
  controls.update(dt);
  renderer.render(scene, camera);
});
