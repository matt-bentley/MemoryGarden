import * as THREE from 'three';

let contactShadowTexture: THREE.CanvasTexture | null = null;

function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowTexture) return contactShadowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(48, 48, 4, 48, 48, 46);
  gradient.addColorStop(0, 'rgba(55, 39, 24, 0.52)');
  gradient.addColorStop(0.46, 'rgba(55, 39, 24, 0.28)');
  gradient.addColorStop(1, 'rgba(55, 39, 24, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 96, 96);
  contactShadowTexture = new THREE.CanvasTexture(canvas);
  contactShadowTexture.colorSpace = THREE.SRGBColorSpace;
  return contactShadowTexture;
}

export interface DogProfile {
  name: string;
  bodyColor: string;
  bodyEmissive: string;
  bodyEmissiveIntensity: number;
  earColor: string;
  earEmissive: string;
  earEmissiveIntensity: number;
  scale: number;
  earLengthMult: number;   // multiplier on ear teardrop y-scale & tip y-offset
  bodyWidthMult: number;   // z-axis multiplier on torso/rump (thinner < 1)
  tailFluffMult: number;   // multiplier on tail pom/fluff size (smaller < 1)
  noseColor: string;       // hex colour for nose
  legLengthMult: number;   // multiplier on leg length (>1 = longer)
}

export const ZIGGY: DogProfile = {
  name: 'Ziggy',
  bodyColor: '#d18645',
  bodyEmissive: '#6a3c1c',
  bodyEmissiveIntensity: 0.25,
  earColor: '#c47838',
  earEmissive: '#5c351b',
  earEmissiveIntensity: 0.2,
  scale: 1,
  earLengthMult: 1,
  bodyWidthMult: 1,
  tailFluffMult: 1,
  noseColor: '#3a2b24',
  legLengthMult: 1.2,
};

export const BAMBI: DogProfile = {
  name: 'Bambi',
  bodyColor: '#d4b88c',
  bodyEmissive: '#5a4530',
  bodyEmissiveIntensity: 0.2,
  earColor: '#c4a87c',
  earEmissive: '#4a3a28',
  earEmissiveIntensity: 0.15,
  scale: 0.8,
  earLengthMult: 1.15,
  bodyWidthMult: 0.9,
  tailFluffMult: 0.7,
  noseColor: '#6b4226',
  legLengthMult: 1,
};

export const DOG_PROFILES: Record<string, DogProfile> = { Ziggy: ZIGGY, Bambi: BAMBI };

/**
 * Procedural poodle-cross with a white snout.
 * Clean puppy proportions: big head, big dark eyes set low, compact smooth
 * body, floppy ears framing the face, curled plume tail.
 */
export class Dog {
  group = new THREE.Group();

  body: THREE.Group;
  head: THREE.Group;
  earL: THREE.Group;
  earR: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Group[] = []; // FL, FR, BL, BR
  snoutTip: THREE.Object3D;
  profile: DogProfile;

  constructor(profile: DogProfile = ZIGGY) {
    this.profile = profile;
    const golden = new THREE.MeshStandardMaterial({
      color: profile.bodyColor,
      roughness: 0.9,
      emissive: profile.bodyEmissive,
      emissiveIntensity: profile.bodyEmissiveIntensity,
    });
    const goldenEar = new THREE.MeshStandardMaterial({
      color: profile.earColor,
      roughness: 0.95,
      emissive: profile.earEmissive,
      emissiveIntensity: profile.earEmissiveIntensity,
    });
    const cream = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.85,
      emissive: '#8c7d6b',
      emissiveIntensity: 0.15,
    });
    const eyeDark = new THREE.MeshStandardMaterial({ color: '#241a16', roughness: 0.25 });
    const noseDark = new THREE.MeshStandardMaterial({ color: profile.noseColor, roughness: 0.3 });

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.95),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.62,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.018;
    contactShadow.renderOrder = 1;
    this.group.add(contactShadow);

    // ---------- BODY: one smooth rounded form ----------
    this.body = new THREE.Group();
    const bodyLength = 1.2;
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), golden);
    torso.scale.set(1.3 * bodyLength, 1, profile.bodyWidthMult);
    torso.castShadow = true;
    this.body.add(torso);
    // Rump — same colour so it reads as one shape
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), golden);
    rump.position.set(-0.22 * bodyLength, 0.03, 0);
    rump.scale.set(bodyLength, 1, profile.bodyWidthMult);
    rump.castShadow = true;
    this.body.add(rump);
    // Chest — cream bib flowing under the chin
    const bib = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), cream);
    bib.position.set(0.26 * bodyLength, -0.06, 0);
    bib.scale.set(0.9 * bodyLength, 1.1, 1.1);
    this.body.add(bib);

    // ---------- HEAD: big and round (puppy proportions) ----------
    this.head = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.34, 26, 20), golden);
    skull.scale.set(0.98, 1, 0.95);
    skull.castShadow = true;
    this.head.add(skull);

    // Soft poodle-y dome — same colour, gently extends the crown
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 14), golden);
    dome.position.set(-0.03, 0.14, 0);
    dome.scale.set(1.05, 0.9, 1);
    this.head.add(dome);

    // White blaze between eyes
    const blaze = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), cream);
    blaze.position.set(0.26, 0.12, 0);
    blaze.scale.set(0.7, 1.4, 0.8);
    this.head.add(blaze);

    // White muzzle — rounded, tucked low on the face
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), cream);
    muzzle.position.set(0.25, -0.12, 0);
    muzzle.scale.set(0.95, 0.75, 1.1);
    this.head.add(muzzle);
    // Little white chin
    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), cream);
    chin.position.set(0.24, -0.2, 0);
    chin.scale.set(0.9, 0.6, 0.8);
    this.head.add(chin);

    // Nose — sitting on the muzzle tip
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), noseDark);
    nose.position.set(0.4, -0.07, 0);
    nose.scale.set(0.75, 0.65, 0.85);
    this.head.add(nose);
    this.snoutTip = new THREE.Object3D();
    this.snoutTip.position.set(0.44, -0.09, 0);
    this.head.add(this.snoutTip);

    // Eyes — BIG, dark, forward-facing and close together (the cuteness rule)
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), eyeDark);
      eye.position.set(0.275, 0.03, side * 0.125);
      this.head.add(eye);
      // Catchlight — big single sparkle up-left of pupil centre
      const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 8, 6),
        new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      );
      light.position.set(0.33, 0.06, side * 0.11);
      this.head.add(light);

      const browInner = new THREE.Vector3(0.292, 0.12, side * 0.07);
      const browOuter = new THREE.Vector3(0.288, 0.12, side * 0.18);
      const browCurve = new THREE.QuadraticBezierCurve3(
        browInner,
        new THREE.Vector3(0.3, 0.155, side * 0.125),
        browOuter,
      );
      const browRadius = 0.021;
      const brow = new THREE.Mesh(
        new THREE.TubeGeometry(browCurve, 8, browRadius, 8, false),
        goldenEar,
      );
      const browCapGeometry = new THREE.SphereGeometry(browRadius, 8, 6);
      const innerCap = new THREE.Mesh(browCapGeometry, goldenEar);
      innerCap.position.copy(browInner);
      const outerCap = new THREE.Mesh(browCapGeometry, goldenEar);
      outerCap.position.copy(browOuter);
      this.head.add(brow, innerCap, outerCap);
    }
    // Floppy ears — long flattened teardrops hugging the head
    this.earL = this.makeEar(goldenEar, 1);
    this.earR = this.makeEar(goldenEar, -1);
    this.head.add(this.earL, this.earR);

    this.head.position.set(0.42 * bodyLength, 0.46, 0);
    this.body.add(this.head);

    // ---------- TAIL: one fluffy pom + short stem, reads as a single plume ----------
    this.tail = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, 8), golden);
    stem.position.set(-0.08, 0.12, 0);
    stem.rotation.z = 0.7;
    this.tail.add(stem);
    const tMult = profile.tailFluffMult;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), golden);
    pom.position.set(-0.15, 0.26, 0);
    pom.scale.set(1.1 * tMult, 1.2 * tMult, 1.0 * tMult);
    this.tail.add(pom);
    const fluff = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), golden);
    fluff.position.set(-0.25, 0.2, 0);
    fluff.scale.setScalar(tMult);
    this.tail.add(fluff);
    this.tail.position.set(-0.48 * bodyLength, 0.16, 0);
    this.tail.rotation.z = -0.3;
    this.body.add(this.tail);

    // ---------- LEGS: softly articulated with white-toed paws ----------
    const legLen = profile.legLengthMult;
    const legReach = 0.31 * legLen;
    const upperLegGeo = new THREE.CapsuleGeometry(0.088, 0.12 * legLen, 4, 10);
    const lowerLegGeo = new THREE.CapsuleGeometry(0.065, 0.1 * legLen, 4, 10);
    // Single sculpted paw: sphere reshaped into a flat-soled, forward-stretched
    // foot with a raised ankle at the back, then vertex-coloured so the body
    // colour melts into a white toe — no seams, no colour step.
    const pawGeo = new THREE.SphereGeometry(0.105, 24, 18);
    {
      const pos = pawGeo.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const nx = v.x / 0.105; // -1..1 across the paw
        // Flatten the sole, keep a soft dome on top
        v.y *= v.y < 0 ? 0.42 : 0.75;
        // Raise the rear-top into an ankle that swallows the leg capsule
        if (v.y > 0 && nx < 0.25) v.y += 0.06 * (0.25 - nx);
        // Stretch forward into toes, tuck the heel in
        v.x *= v.x > 0 ? 1.5 : 1.1;
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pawGeo.computeVertexNormals();
      // Gradient: body colour at heel/ankle → white over the front of the foot
      const bodyCol = new THREE.Color(profile.bodyColor);
      const sockCol = new THREE.Color('#ffffff');
      const colors = new Float32Array(pos.count * 3);
      const c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.smoothstep(pos.getX(i) - pos.getY(i) * 0.6, 0.01, 0.13);
        c.copy(bodyCol).lerp(sockCol, t);
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      pawGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    const pawMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.88,
      emissive: profile.bodyEmissive,
      emissiveIntensity: profile.bodyEmissiveIntensity * 0.6,
    });
    const legPositions: [number, number][] = [
      [0.28 * bodyLength, 0.17], // FL
      [0.28 * bodyLength, -0.17], // FR
      [-0.26 * bodyLength, 0.17], // BL
      [-0.26 * bodyLength, -0.17], // BR
    ];
    for (const [lx, lz] of legPositions) {
      const isFront = lx > 0;
      const bend = isFront ? -1 : 1;
      const jointX = bend * 0.04;
      const ankleX = isFront ? 0.012 : -0.018;
      const leg = new THREE.Group();
      const upper = new THREE.Mesh(upperLegGeo, golden);
      upper.position.set(jointX * 0.5, -0.075 * legLen, 0);
      upper.rotation.z = bend * 0.28;
      upper.scale.setScalar(isFront ? 1 : 1.12);
      upper.castShadow = true;
      const lower = new THREE.Mesh(lowerLegGeo, golden);
      lower.position.set((jointX + ankleX) * 0.5, -0.235 * legLen, 0);
      lower.rotation.z = -bend * 0.34;
      lower.castShadow = true;
      const paw = new THREE.Mesh(pawGeo, pawMat);
      paw.position.set(ankleX + 0.03, -legReach + 0.015, 0);
      paw.castShadow = true;
      leg.add(upper, lower, paw);
      leg.position.set(lx, -0.26, lz);
      this.legs.push(leg);
      this.body.add(leg);
    }

    this.body.position.y = 0.63 + 0.31 * (legLen - 1);
    this.group.add(this.body);
    this.group.scale.setScalar(profile.scale);
  }

  private makeEar(mat: THREE.Material, side: number): THREE.Group {
    const pivot = new THREE.Group();
    const eMult = this.profile.earLengthMult;
    const geometry = new THREE.CapsuleGeometry(0.18, 0.18, 5, 14);
    const position = geometry.attributes.position;
    const vertex = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i);
      const lower = THREE.MathUtils.smoothstep(-vertex.y, 0.02, 0.22);
      const upper = THREE.MathUtils.smoothstep(vertex.y, 0, 0.24);
      vertex.x *= 1 + lower * 0.1;
      vertex.z *= 1 + lower * 0.04;
      vertex.x *= 1 - upper * 0.28;
      vertex.z *= 1 - upper * 0.28;
      position.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }
    geometry.computeVertexNormals();

    const ear = new THREE.Mesh(geometry, mat);
    ear.position.set(0, -0.25, 0);
    ear.scale.set(0.9, eMult, 0.6);
    ear.castShadow = true;

    pivot.add(ear);
    // Attached at the side of the skull, hanging down along the cheek
    pivot.position.set(0.06, 0.14, side * 0.32);
    pivot.rotation.x = side * 0.18;
    pivot.rotation.z = -0.05;
    return pivot;
  }
}
