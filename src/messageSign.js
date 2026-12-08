import * as THREE from 'three';
import { createLedDisplay } from './ledDisplay.js';

// Approximate model of a Wanco WTMMB full-matrix message sign, built from the
// published spec sheet (WSD-1001, Jan 2016). Everything below is in inches,
// measured from the ground (y), the trailer centerline (x) and the axle (z).
// The trailer's front (hitch) points toward -z; the deployed sign faces +z.

const INCH = 0.0254;
const MAST_Z = -6; // the tower sits just ahead of the axle
const LIFT_TRAVEL = 99.5; // top of inner mast when lowered (cabinet top ~103")
const LIFT_DEPLOYED = 155; // top of inner mast when raised (cabinet 84"-159")

const CABINET = { width: 138, height: 75, depth: 12, back: 4.5, top: 4, tilt: THREE.MathUtils.degToRad(5) };
const DISPLAY = { width: 48 * 2.598, height: 27 * 2.598 }; // 48 x 27 pixels at 66 mm pitch

const MAT = {
  orange: new THREE.MeshStandardMaterial({ color: 0xf06b1c, roughness: 0.45, metalness: 0.15 }),
  black: new THREE.MeshStandardMaterial({ color: 0x232529, roughness: 0.6, metalness: 0.25 }),
  visor: new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.4 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x3b3e43, roughness: 0.5, metalness: 0.6 }),
  zinc: new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.35, metalness: 0.85 }),
  aluminum: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.3, metalness: 0.9 }),
  white: new THREE.MeshStandardMaterial({ color: 0xeef0f2, roughness: 0.45, metalness: 0.05 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.9, side: THREE.DoubleSide }),
  rim: new THREE.MeshStandardMaterial({ color: 0xdfe2e5, roughness: 0.35, metalness: 0.4 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc8141c, emissive: 0x5a0000, roughness: 0.3 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xff9a00, emissive: 0x3a2000, roughness: 0.3 }),
};

// ---------- small geometry helpers ----------

function box(parent, w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// Cylinder lying along the given axis ('x', 'y' or 'z').
function cylinder(parent, radius, length, mat, x, y, z, axis = 'y', segments = 24) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, segments), mat);
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// Square bar running between two points.
function strut(parent, from, to, size, mat) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, dir.length(), size), mat);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

function solarTexture() {
  const c = document.createElement('canvas');
  c.width = 576;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d7dadf';
  g.fillRect(0, 0, c.width, c.height);
  const cols = 9;
  const rows = 4;
  const gap = 4;
  const cw = (c.width - gap * (cols + 1)) / cols;
  const ch = (c.height - gap * (rows + 1)) / rows;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const x = gap + k * (cw + gap);
      const y = gap + r * (ch + gap);
      const grad = g.createLinearGradient(x, y, x + cw, y + ch);
      grad.addColorStop(0, '#22345a');
      grad.addColorStop(1, '#16223d');
      g.fillStyle = grad;
      g.fillRect(x, y, cw, ch);
      g.fillStyle = 'rgba(190, 200, 215, 0.35)';
      g.fillRect(x + cw * 0.33, y, 1.5, ch);
      g.fillRect(x + cw * 0.66, y, 1.5, ch);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------- trailer ----------

function buildWheel() {
  const wheel = new THREE.Group();
  const profile = [
    [7.6, -3.3], [10.5, -3.9], [12.6, -3.8], [13.3, -3.2], [13.55, -2.2],
    [13.55, 2.2], [13.3, 3.2], [12.6, 3.8], [10.5, 3.9], [7.6, 3.3],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const tire = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), MAT.rubber);
  tire.rotation.z = Math.PI / 2;
  wheel.add(tire);
  cylinder(wheel, 7.6, 6.4, MAT.rim, 0, 0, 0, 'x', 32);
  cylinder(wheel, 2.4, 7.4, MAT.zinc, 0, 0, 0, 'x', 20);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    cylinder(wheel, 0.35, 7.8, MAT.zinc, 0, Math.cos(a) * 3.4, Math.sin(a) * 3.4, 'x', 8);
  }
  return wheel;
}

function buildTrailer(parent) {
  const g = new THREE.Group();
  parent.add(g);

  // Welded steel frame: 126" long, 72" wide, safety orange.
  for (const s of [-1, 1]) box(g, 3, 4, 126, MAT.orange, s * 34.5, 17, 0);
  for (const z of [-61.5, 61.5]) box(g, 72, 4, 3, MAT.orange, 0, 17, z);
  for (const z of [-40, MAST_Z, 35]) box(g, 66, 3, 3, MAT.orange, 0, 17, z);

  // Drawbar telescoping out of a receiver sleeve, with a 2" ball coupler.
  box(g, 4, 4, 54, MAT.orange, 0, 17, -36);
  box(g, 3, 3, 54, MAT.orange, 0, 17, -90);
  box(g, 4, 3.5, 7, MAT.steel, 0, 17.2, -120.5);
  const socket = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    MAT.steel,
  );
  socket.position.set(0, 18.9, -121.5);
  g.add(socket);

  // Top-wind swivel tongue jack with caster wheel.
  const tj = new THREE.Group();
  tj.position.set(-3.8, 0, -100);
  g.add(tj);
  box(tj, 1.8, 3, 3, MAT.steel, 1.6, 17, 0);
  cylinder(tj, 1.1, 24, MAT.zinc, 0, 18, 0);
  cylinder(tj, 1.4, 3, MAT.black, 0, 31, 0);
  box(tj, 0.4, 0.4, 4, MAT.steel, 0, 33, -1.8);
  cylinder(tj, 0.4, 1.6, MAT.black, 0, 33.6, -3.8);
  for (const s of [-1, 1]) box(tj, 0.3, 3.8, 1.6, MAT.steel, s * 1.2, 4.6, 0);
  cylinder(tj, 2.8, 1.8, MAT.rubber, 0, 2.8, 0, 'x');

  // 4" drop axle, leaf springs, ST205/75D15 tires (~27" diameter).
  box(g, 74, 3, 3, MAT.steel, 0, 10, 0);
  for (const s of [-1, 1]) {
    box(g, 3, 5, 3, MAT.steel, s * 38.5, 12, 0);
    box(g, 2.5, 2.2, 26, MAT.steel, s * 34.5, 13.4, 0);
    for (const z of [-12.5, 12.5]) box(g, 2.5, 3, 1.5, MAT.steel, s * 34.5, 14, z);
    const wheel = buildWheel();
    wheel.position.set(s * 43, 13.55, 0);
    g.add(wheel);

    // Jeep-style rectangular fenders, bolted to the frame.
    box(g, 10, 0.3, 30, MAT.orange, s * 43, 30.6, 0);
    for (const z of [-15, 15]) box(g, 10, 8, 0.3, MAT.orange, s * 43, 26.6, z);
    box(g, 2, 11.5, 4, MAT.orange, s * 37, 24.7, 0);

    // Oval taillights at the rear, amber/red side reflectors.
    const grommet = cylinder(g, 1.9, 0.5, MAT.black, s * 27, 17, 63.15, 'z');
    grommet.scale.x = 2;
    const lens = cylinder(g, 1.6, 0.6, MAT.red, s * 27, 17, 63.5, 'z');
    lens.scale.x = 2;
    cylinder(g, 1.3, 0.3, MAT.amber, s * 36.2, 17, -56, 'x');
    cylinder(g, 1.3, 0.3, MAT.red, s * 36.2, 17, 56, 'x');
  }

  // License plate holder.
  box(g, 2, 4, 0.5, MAT.steel, 0, 14, 63.1);
  box(g, 12, 6, 0.25, MAT.white, 0, 11.5, 63.5);

  // Four corner swivel stabilizer jacks (they pivot up for travel).
  const jacks = [];
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      box(g, 2, 3, 3, MAT.steel, s * 37, 17, end * 58);
      const pivot = new THREE.Group();
      pivot.position.set(s * 38.6, 17, end * 58);
      g.add(pivot);
      box(pivot, 2.2, 14, 2.2, MAT.zinc, 0, -5, 0);
      box(pivot, 1.7, 4.2, 1.7, MAT.zinc, 0, -14, 0);
      box(pivot, 6, 0.8, 6, MAT.steel, 0, -16.6, 0);
      cylinder(pivot, 1.4, 1.5, MAT.black, 0, 2.6, 0);
      box(pivot, 0.4, 0.4, 3.5, MAT.steel, 0, 3.6, -end * 1.5);
      jacks.push({ pivot, end });
    }
  }

  // Battery box, centered over the axle on the left side.
  const bb = new THREE.Group();
  bb.position.set(-23, 0, 0);
  g.add(bb);
  box(bb, 22, 13, 26, MAT.orange, 0, 25.5, 0);
  box(bb, 23, 1, 27, MAT.orange, 0, 32.5, 0);
  box(bb, 6, 1, 1.2, MAT.black, 0, 33.5, 0);
  for (const z of [-6, 6]) {
    for (let i = 0; i < 4; i++) box(bb, 0.4, 0.8, 5, MAT.black, -11.1, 22.5 + i * 2.2, z);
  }
  for (const z of [-13.3, 13.3]) box(bb, 1.6, 2, 0.5, MAT.steel, 0, 30.5, z);

  // White control box near the front, door facing the curb side.
  const cb = new THREE.Group();
  cb.position.set(-24, 0, -49);
  g.add(cb);
  box(cb, 9.5, 16, 24, MAT.white, 0, 32, 0);
  box(cb, 0.3, 14, 22, MAT.white, -4.9, 32, 0);
  box(cb, 0.8, 1.2, 4, MAT.black, -5.3, 37.5, 0);
  for (const z of [-10.5, 10.5]) box(cb, 2, 5.5, 2, MAT.orange, 0, 21.25, z);

  // Travel cradles the sign cabinet rests in when lowered.
  for (const z of [-40, 35]) {
    box(g, 2, 10, 2, MAT.orange, 7.2, 23.5, z);
    box(g, 8, 0.8, 3, MAT.black, 7.2, 28.1, z);
    box(g, 0.5, 3, 3, MAT.orange, 3.7, 29.5, z);
    box(g, 0.5, 3, 3, MAT.orange, 10.7, 29.5, z);
  }

  // Swivel base and rotation-lock caliper (fixed to the frame).
  box(g, 8, 9, 8, MAT.orange, 0, 23, MAST_Z);
  box(g, 2, 6, 2, MAT.steel, 0, 25, MAST_Z - 5);
  box(g, 2.5, 2, 3, MAT.black, 0, 28, MAST_Z - 6.5);
  strut(g, new THREE.Vector3(0.8, 28.5, MAST_Z - 7.5), new THREE.Vector3(4, 33, MAST_Z - 11), 0.6, MAT.black);

  return jacks;
}

// ---------- tower, sign cabinet and solar panel ----------

function buildTower(parent, ledTexture) {
  // Everything on the tower rotates 360 degrees on the swivel base.
  const turntable = new THREE.Group();
  turntable.position.set(0, 0, MAST_Z);
  parent.add(turntable);

  // Outer tower section and brake disk.
  box(turntable, 6, 64, 6, MAT.orange, 0, 59.5, 0);
  cylinder(turntable, 6.5, 0.5, MAT.zinc, 0, 28, 0, 'y', 40);

  // Hand winch on the front of the tower, with cable up to a top pulley.
  box(turntable, 5.5, 9, 0.5, MAT.steel, 0, 40, -3.25);
  for (const x of [-2.2, 2.2]) box(turntable, 0.3, 6, 5, MAT.black, x, 40, -5.6);
  cylinder(turntable, 1.6, 4.1, MAT.zinc, 0, 40, -6.2, 'x');
  cylinder(turntable, 2.4, 0.8, MAT.black, -2.8, 40, -6.2, 'x');
  box(turntable, 0.5, 6, 0.6, MAT.steel, 2.7, 37, -6.2);
  cylinder(turntable, 0.45, 2.5, MAT.black, 4.1, 34.3, -6.2, 'x');
  cylinder(turntable, 1.6, 0.9, MAT.zinc, 0, 92.6, -3, 'x');
  cylinder(turntable, 0.12, 52.6, MAT.zinc, 0, 66.3, -4.6, 'y', 6);

  // Sight tube for aiming the sign.
  box(turntable, 0.8, 0.8, 0.8, MAT.black, 3.3, 70, 0);
  cylinder(turntable, 0.45, 7, MAT.black, 3.9, 70, 0, 'z');

  // The lifting part: inner tower, cabinet, display, solar panel.
  // Its origin is the top of the inner tower section.
  const lift = new THREE.Group();
  turntable.add(lift);

  box(lift, 5, 80, 5, MAT.zinc, 0, -40, 0);
  box(lift, 6.5, 0.6, 6.5, MAT.black, 0, 0.3, 0);
  box(lift, 5, 10, 2, MAT.black, 0, -2, 3.5);

  // Cabinet: face tapered 5 degrees downward (wider at the top).
  const { width, height, depth, back, top, tilt } = CABINET;
  const bottom = top - height;
  const bottomDepth = depth - height * Math.tan(tilt);
  const profile = new THREE.Shape();
  profile.moveTo(back, top);
  profile.lineTo(back + depth, top);
  profile.lineTo(back + bottomDepth, bottom);
  profile.lineTo(back, bottom);
  profile.closePath();
  const cabinetGeo = new THREE.ExtrudeGeometry(profile, { depth: width, bevelEnabled: false });
  cabinetGeo.rotateY(-Math.PI / 2);
  cabinetGeo.translate(width / 2, 0, 0);
  lift.add(new THREE.Mesh(cabinetGeo, MAT.black));

  // Stiffening rails and seams on the back of the cabinet.
  for (const y of [-14, -56]) box(lift, width - 4, 2.5, 1.2, MAT.black, 0, y, back - 0.6);
  for (const x of [-46, 46]) box(lift, 1.5, height - 4, 0.6, MAT.black, x, (top + bottom) / 2, back - 0.3);

  // Door, display and sunshade visors, laid out on the tilted face.
  const face = new THREE.Group();
  face.position.set(0, (top + bottom) / 2, back + (depth + bottomDepth) / 2);
  face.rotation.x = tilt;
  lift.add(face);

  const slant = height / Math.cos(tilt);
  box(face, width, 1.8, 0.8, MAT.black, 0, slant / 2 - 0.9, 0.4);
  box(face, width, 1.8, 0.8, MAT.black, 0, -slant / 2 + 0.9, 0.4);
  for (const s of [-1, 1]) box(face, 1.8, slant, 0.8, MAT.black, s * (width / 2 - 0.9), 0, 0.4);

  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(DISPLAY.width, DISPLAY.height),
    new THREE.MeshBasicMaterial({ map: ledTexture, toneMapped: false }),
  );
  display.position.z = 0.15;
  face.add(display);

  const pitch = DISPLAY.height / 27;
  for (let r = 0; r < 27; r++) {
    box(face, DISPLAY.width, 0.12, 0.6, MAT.visor, 0, DISPLAY.height / 2 - r * pitch - 0.15, 0.45);
  }

  // Cabinet hardware: cooling-fan hoods, door hinges, side clasps.
  for (const x of [-30, 30]) box(lift, 10, 1.2, 5, MAT.black, x, top + 0.6, back + 6);
  for (const x of [-55, -18, 18, 55]) cylinder(lift, 0.5, 6, MAT.zinc, x, top + 0.2, back + depth + 0.1, 'x', 10);
  for (const s of [-1, 1]) {
    for (const y of [-20, -50]) {
      const zFace = back + depth - (top - y) * Math.tan(tilt);
      box(lift, 0.6, 2.4, 1.6, MAT.zinc, s * (width / 2 + 0.3), y, zFace - 1.2);
    }
  }

  // 130 W solar panel lying flat over the sign and tower.
  const solar = new THREE.Group();
  solar.position.set(0, top + 3, back + depth - 13.5);
  lift.add(solar);
  box(solar, 58, 1.4, 27, MAT.aluminum, 0, 0, 0);
  const cells = new THREE.Mesh(
    new THREE.PlaneGeometry(56.6, 25.6),
    new THREE.MeshStandardMaterial({ map: solarTexture(), roughness: 0.25, metalness: 0.3 }),
  );
  cells.rotation.x = -Math.PI / 2;
  cells.position.y = 0.71;
  solar.add(cells);
  for (const x of [-20, 20]) box(lift, 1.2, 2.4, 1.2, MAT.black, x, top + 1.2, back + 7.5);
  for (const s of [-1, 1]) {
    strut(lift, new THREE.Vector3(s * 1.5, 0.6, -1), new THREE.Vector3(s * 18, top + 2.3, -9), 1.2, MAT.black);
  }

  return { turntable, lift };
}

// ---------- assembly and deploy/stow animation ----------

const ease = (t) => t * t * (3 - 2 * t);
const SPEED = { jacks: 1.4, lift: 0.45, turn: 0.7 }; // fraction of the move per second

export function createMessageSign() {
  const root = new THREE.Group();
  root.scale.setScalar(INCH);

  const led = createLedDisplay();
  const jacks = buildTrailer(root);
  const { turntable, lift } = buildTower(root, led.texture);

  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  // 1 = raised / swung away from travel; 0 = travel position.
  const state = { lift: 1, turn: 0, jacks: 0 };
  let queue = [];

  function apply() {
    lift.position.y = THREE.MathUtils.lerp(LIFT_TRAVEL, LIFT_DEPLOYED, ease(state.lift));
    turntable.rotation.y = ease(state.turn) * (Math.PI / 2);
    for (const { pivot, end } of jacks) pivot.rotation.x = end * ease(state.jacks) * (Math.PI / 2);
  }
  apply();

  // Deploy: jacks down, raise the sign, turn it to face traffic.
  // Stow: turn it in line with the trailer, lower it into the cradles, jacks up.
  function setDeployed(deployed) {
    queue = deployed
      ? [['jacks', 0], ['lift', 1], ['turn', 0]]
      : [['turn', 1], ['lift', 0], ['jacks', 1]];
  }

  function update(dt) {
    led.update(dt);
    let budget = dt;
    while (queue.length && budget > 0) {
      const [key, target] = queue[0];
      const remaining = Math.abs(target - state[key]);
      const step = SPEED[key] * budget;
      if (step >= remaining) {
        state[key] = target;
        budget -= remaining / SPEED[key];
        queue.shift();
      } else {
        state[key] += Math.sign(target - state[key]) * step;
        budget = 0;
      }
    }
    apply();
  }

  return { object: root, setDeployed, update };
}
