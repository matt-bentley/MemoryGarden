import * as THREE from 'three';
import { pondDepth, WATER_LEVEL } from './utils';
import { Sky, sunDirection } from '../world/Sky';
import { Garden } from '../world/Garden';
import { adventures, buildEntrance, entranceAt, moonGarden, type Adventure } from '../world/Adventures';
import { AdventureScene } from '../world/AdventureScene';
import { MoonPup } from '../world/MoonPup';
import { Playground } from '../world/Playground';
import { Flora } from '../world/Flora';
import { WoodlandTrail } from '../world/WoodlandTrail';
import { Critters } from '../world/Critters';
import { Particles } from '../world/Particles';
import { Dog } from '../dog/Dog';
import { resolveDogProfile, type DogConfig } from '../dog/DogConfig';
import { DogConfigStore, type DogRoster } from '../dog/DogConfigStore';
import { DogGalleryPreview } from '../dog/DogGalleryPreview';
import { DogController, type DogControllerState } from '../dog/DogController';
import { CompanionDog } from '../dog/CompanionDog';
import { Input } from './Input';
import { AdaptiveResolution } from './AdaptiveResolution';
import { AudioManager } from './AudioManager';
import { SaveStore, type MemoryData } from './SaveStore';
import { MemoryManager } from '../memories/MemoryManager';
import { MemoryCard } from '../memories/MemoryCard';
import { Journal } from '../memories/Journal';
import { EditorMode } from '../editor/EditorMode';
import { HUD } from '../ui/HUD';
import { CompanionMenu } from '../ui/CompanionMenu';
import { DogGallery } from '../ui/DogGallery';
import { WoodlandRaceMenu, formatRaceTime } from '../ui/WoodlandRaceMenu';
import { Doghouse } from '../world/Doghouse';
import { TagGame } from '../dog/TagGame';
import { MiniGameSpotPicker, type ColliderCircle } from '../minigames/MiniGameSpotPicker';
import { FetchMemoryRibbonGame } from '../minigames/FetchMemoryRibbonGame';
import { HideAndSniffGame } from '../minigames/HideAndSniffGame';
import { DigDashGame } from '../minigames/DigDashGame';
import { AgilityCourseGame } from '../minigames/AgilityCourseGame';
import { FireflyRoundupGame } from '../minigames/FireflyRoundupGame';
import { WoodlandRoute } from '../minigames/WoodlandRoute';
import { WoodlandRaceGame, type WoodlandRaceMode } from '../minigames/WoodlandRaceGame';
import { WoodlandRaceRecords } from '../minigames/WoodlandRaceRecords';
import { CirclePlayBoundary, RoutePlayBoundary, UnionPlayBoundary } from './PlayBoundary';
import type { MiniGame, MiniGameAction, MiniGameCallbacks } from '../minigames/MiniGameTypes';

const COMPANION_INTERACTION_DIST = 4;

/** Wires everything together and runs the render loop. */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private resolution = new AdaptiveResolution();
  private lastDraw = -Infinity;
  private time = 0;
  private onCover = true;
  private waders: { last: THREE.Vector3; wet: boolean; distance: number }[] = [];

  private sky = new Sky();
  private readonly hemi = new THREE.HemisphereLight('#d5eaff', '#bc9778', 1.48);
  private readonly sun = new THREE.DirectionalLight('#ffdfae', 3.65);
  private readonly gardenTime = { value: 0 };
  private nightFlowers?: THREE.Group;
  private moonPup?: MoonPup;
  private readonly moonPlayer = new THREE.Vector3();
  private trip?: { world: AdventureScene; home: DogControllerState; doorway?: Adventure };
  private waitForRelease = false;
  private revealing = false;
  private woodlandRoute = new WoodlandRoute();
  private gardenBoundary = new CirclePlayBoundary();
  private routeBoundary = new RoutePlayBoundary(this.woodlandRoute, this.woodlandRoute.corridorHalfWidth);
  private explorationBoundary = new UnionPlayBoundary(this.gardenBoundary, this.routeBoundary);
  private routeEastEdge = Math.max(...this.woodlandRoute.samples.map(sample => sample.position.x)) + 4.4;
  private routeReserved = (x: number, z: number): boolean => x < this.routeEastEdge && this.woodlandRoute.project(x, z).distance < 4.4;
  private doghouse = new Doghouse();
  private playground = new Playground();
  private worldReserved = (x: number, z: number): boolean => this.routeReserved(x, z) || this.doghouse.reserves(x, z) || this.playground.reserves(x, z);
  private garden = new Garden(this.woodlandRoute.gateDistances.map(distance => this.woodlandRoute.worldAt(distance)));
  private flora = new Flora((x, z) => this.worldReserved(x, z) || AgilityCourseGame.reservesFallback(x, z));
  private woodlandTrail = new WoodlandTrail(this.woodlandRoute, this.flora.colliders);
  private critters = new Critters();
  private particles = new Particles();
  private dogRim = new THREE.SpotLight('#ffd8aa', 7, 5, Math.PI / 6, 0.9, 1.7);
  private dogRimTarget = new THREE.Object3D();
  private dog: Dog;
  private controller: DogController;
  private companions = new Map<number, CompanionDog>();
  private readonly companionColliders: ColliderCircle[] = [];
  private companionGroup = new THREE.Group();
  private dogConfigStore = new DogConfigStore();
  private dogRoster: DogRoster;

  private input: Input;
  private audio = new AudioManager();
  private store = new SaveStore();
  private memories: MemoryManager;
  private card = new MemoryCard();
  private journal = new Journal();
  private editor: EditorMode;
  private hud = new HUD();
  private companionMenu = new CompanionMenu();
  private dogGallery = new DogGallery();
  private dogGalleryPreview = new DogGalleryPreview(this.scene);
  private woodlandRaceMenu = new WoodlandRaceMenu();
  private tagGame = new TagGame();
  private fetchGame!: FetchMemoryRibbonGame;
  private hideAndSniffGame!: HideAndSniffGame;
  private digDashGame!: DigDashGame;
  private fireflyRoundupGame!: FireflyRoundupGame;
  private agilityCourse!: AgilityCourseGame;
  private woodlandRace!: WoodlandRaceGame;
  private woodlandRaceRecords = new WoodlandRaceRecords();
  private activeMiniGame: MiniGame | null = null;
  private treats: number;

  private chimeCooldown = 0;
  private lastProxBand = 0;
  private doghouseLatched = false;

  constructor(container: HTMLElement, roster: DogRoster) {
    this.dogRoster = roster;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 700);

    for (const area of adventures) {
      this.scene.add(buildEntrance(area, this.gardenTime));
      this.flora.colliders.push({ x: area.x, z: area.z, r: 1.1 });
    }
    this.flora.colliders.push(this.doghouse.collider);
    this.companionColliders.push(...this.flora.colliders, ...this.playground.companionColliders);
    this.dog = new Dog(resolveDogProfile(this.activeDogConfig));

    // Golden hour atmosphere — warmed to match the cream-paper UI
    this.scene.fog = new THREE.FogExp2('#ffe6c2', 0.019);

    this.scene.add(this.hemi);
    const sun = this.sun;
    sun.position.copy(sunDirection).multiplyScalar(90);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -65;
    sun.shadow.camera.right = 65;
    sun.shadow.camera.top = 32;
    sun.shadow.camera.bottom = -32;
    sun.shadow.camera.far = 220;
    sun.shadow.bias = -0.00016;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 1.5;
    sun.shadow.autoUpdate = false;
    const shadowPosition = new THREE.Vector3();
    let shadowTime = -Infinity;
    this.scene.onBeforeRender = renderer => {
      if (renderer.getRenderTarget()) return;
      const now = performance.now();
      const position = this.dog.group.position;
      const interval = this.controller.speed > 0.1 ? 30 : 48;
      if (now - shadowTime >= interval || position.distanceToSquared(shadowPosition) > 0.01) {
        sun.shadow.needsUpdate = true;
        shadowPosition.copy(position);
        shadowTime = now;
      }
    };
    this.dogRim.target = this.dogRimTarget;
    this.scene.add(sun, this.dogRim, this.dogRimTarget);

    this.scene.add(
      this.sky.group,
      this.garden.group,
      this.playground.group,
      this.doghouse.group,
      this.woodlandTrail.group,
      this.flora.group,
      this.critters.group,
      this.particles.group,
      this.dog.group,
      this.companionGroup,
    );

    this.memories = new MemoryManager(this.store);
    this.scene.add(this.memories.group);
    this.editor = new EditorMode(this.memories);
    this.controller = new DogController(this.dog, this.flora.colliders, this.explorationBoundary);
    this.rebuildCompanions();

    this.wireEvents();
    this.memories.load().then(() => {
      if (this.memories.all.length === 0) this.seedDemoMemories();
    });

    window.addEventListener('resize', () => this.onResize());
    this.input = new Input((a) => this.handleAction(a));
    this.input.attachJoystick(this.hud.joystickBase, this.hud.joystickKnob);
    this.hud.onAction = (a) => this.handleAction(a);

    // Treats
    this.treats = parseInt(localStorage.getItem('treat-count') ?? '0', 10) || 0;
    this.hud.setTreats(this.treats);

    this.setupMiniGames();

    this.dogGallery.onPreviewChange = (config) => this.dogGalleryPreview.setConfig(config);
    this.dogGallery.onPreviewRotate = (radians) => this.dogGalleryPreview.rotateBy(radians);
    this.dogGallery.onApply = (roster) => this.applyDogRoster(roster);
    this.dogGallery.onCancel = () => this.closeDogGallery();

    // Companion interaction menu
    this.companionMenu.onSelectTag = () => {
      this.tagGame.start(this.companion, this.controller.position);
      this.hud.toast(`Tag! Catch ${this.companion.dog.profile.name}! 🏃`);
      this.hud.setTagTimer(30);
    };

    // Tag game callbacks
    this.tagGame.onChaseStart = () => {
      this.hud.toast('GO! 🏃💨');
    };
    this.tagGame.onWin = () => {
      this.addTreat();
      this.particles.burst(this.companion.position.clone().setY(this.companion.position.y + 0.5), {
        color: '#ffe9a8', count: 36, speed: 2.8, gravity: 2.5, size: 0.11, life: 1.2,
      });
      this.controller.animator.wagBoost = 1.5;
      this.hud.setTagTimer(null);
      this.hud.toast(`You caught ${this.companion.dog.profile.name}! 🦴 +1 treat!`);
    };
    this.tagGame.onLose = () => {
      this.hud.setTagTimer(null);
      this.hud.toast('Too slow this time! Try again 🐾');
    };

    this.hud.root.inert = true;
    this.companionGroup.visible = false;
    this.renderer.setAnimationLoop(() => this.tick());
  }

  private setupMiniGames(): void {
    const spotPicker = new MiniGameSpotPicker(this.flora.colliders, this.worldReserved);
    const callbacks: MiniGameCallbacks = {
      onWin: (message, position) => {
        this.addTreat();
        const burstPos = position ?? this.controller.position.clone().setY(this.controller.position.y + 0.5);
        this.particles.burst(burstPos, {
          color: '#ffe9a8', count: 36, speed: 2.8, gravity: 2.5, size: 0.11, life: 1.2,
        });
        this.controller.animator.wagBoost = 1.5;
        this.hud.toast(message);
      },
      onLose: (message) => this.hud.toast(message),
      onToast: (message, ms) => this.hud.toast(message, ms),
      onChime: (intensity) => this.audio.chime(intensity),
      onParticles: (position, opts) => this.particles.burst(position, opts),
    };

    this.fetchGame = new FetchMemoryRibbonGame(spotPicker, callbacks, () => this.companion.position);
    this.hideAndSniffGame = new HideAndSniffGame(spotPicker, callbacks, () => this.companion);
    this.digDashGame = new DigDashGame(spotPicker, callbacks);
    this.fireflyRoundupGame = new FireflyRoundupGame(spotPicker, callbacks);
    this.agilityCourse = new AgilityCourseGame(spotPicker, callbacks);
    this.woodlandRace = new WoodlandRaceGame(this.woodlandRoute, this.companion, {
      onPlayerReset: (position, heading) => this.controller.resetTo(position, heading, this.camera),
      onRaceBoundaryChange: (active) => {
        this.controller.setBoundary(active ? this.routeBoundary : this.explorationBoundary);
        this.controller.setRacePace(active);
      },
      onCountdown: (value) => this.hud.setChallengeCountdown(value),
      onResult: (result) => this.handleWoodlandRaceResult(result.mode, result.outcome, result.elapsed, result.position),
      onToast: (message, ms) => this.hud.toast(message, ms),
      onChime: (intensity) => this.audio.chime(intensity),
      onParticles: (position, opts) => this.particles.burst(position, opts),
    });
    this.setControllerSurfaceOverride();
    this.scene.add(
      this.fetchGame.group,
      this.hideAndSniffGame.group,
      this.digDashGame.group,
      this.fireflyRoundupGame.group,
      this.agilityCourse.group,
      this.woodlandRace.group,
    );

    this.companionMenu.onSelectFetch = () => {
      this.cancelActiveMiniGame();
      this.fetchGame.start(this.controller.position);
      this.activeMiniGame = this.fetchGame;
    };
    this.companionMenu.onSelectHideAndSniff = () => {
      this.cancelActiveMiniGame();
      this.hideAndSniffGame.start(this.controller.position);
      this.activeMiniGame = this.hideAndSniffGame;
    };
    this.companionMenu.onSelectDigDash = () => {
      this.cancelActiveMiniGame();
      this.digDashGame.start(this.controller.position);
      this.activeMiniGame = this.digDashGame;
    };
    this.companionMenu.onSelectFireflyRoundup = () => {
      this.cancelActiveMiniGame();
      this.fireflyRoundupGame.start(this.controller.position);
      this.activeMiniGame = this.fireflyRoundupGame;
    };
    this.woodlandRaceMenu.onSelectSolo = () => this.startWoodlandRace('solo');
    this.woodlandRaceMenu.onSelectRace = () => this.startWoodlandRace('race');
  }

  /** Friendly starter memories so the garden isn't empty on first run. */
  private async seedDemoMemories(): Promise<void> {
    const demos: MemoryData[] = [
      {
        id: 'demo1',
        title: 'Welcome to Memory Garden!',
        text: 'Sniff around to find memories your family has hidden. Hold the 🐾 button (or press `) to plant your own!',
        x: 5,
        z: -4,
        buried: false,
      },
      {
        id: 'demo2',
        title: 'Something buried here…',
        text: 'Good digging! Buried memories only show a little mound of earth — keep your nose low.',
        x: -12,
        z: 8,
        buried: true,
      },
      {
        id: 'demo3',
        title: 'By the pond',
        text: 'The butterflies love it here. Try barking at them! 🦋',
        x: 18,
        z: -22,
        buried: false,
      },
    ];
    for (const d of demos) await this.memories.add(d);
  }

  private wireEvents(): void {
    this.memories.onReveal = (m) => {
      this.audio.reveal();
      this.particles.burst(new THREE.Vector3(m.x, this.controller.position.y + 0.5, m.z), {
        color: '#ffe9a8',
        count: 40,
        speed: 2.4,
        gravity: 2,
        size: 0.12,
        life: 1.3,
      });
      this.revealing = true;
      setTimeout(() => {
        this.revealing = false;
        this.card.show(m);
      }, 500);
    };

    this.journal.onOpenMemory = (m) => this.card.show(m);
    this.journal.onDogs = () => {
      this.journal.close();
      if (this.tagGame.isActive || this.activeMiniGame?.isActive || this.editor.active) {
        this.hud.toast('Finish playing or leave the editor to open your dog album.');
        return;
      }
      this.openDogGallery();
    };
    this.journal.onReset = async () => {
      await this.store.clear();
      this.dogConfigStore.clear();
      this.woodlandRaceRecords.clear();
      localStorage.removeItem('treat-count');
      window.location.reload();
    };
    this.journal.onExport = async () => {
      const blob = await this.store.exportAll(this.memories.all);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'memory-garden.json';
      a.click();
      URL.revokeObjectURL(a.href);
      this.hud.toast('Garden exported! Share the file with family 💌');
    };
    this.journal.onImport = async (file) => {
      try {
        const imported = await this.store.importFrom(file);
        for (const m of imported) {
          await this.memories.remove(m.id).catch(() => {});
          await this.memories.add(m);
        }
        this.journal.close();
        this.hud.toast(`Loaded ${imported.length} memories 🌷`);
      } catch {
        this.hud.toast('Hmm, that file didn\'t work 😕');
      }
    };

    this.editor.onToast = (msg) => this.hud.toast(msg);

    // Canvas taps for editor placement
    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      if (!this.editor.active) return;
      const x = (e.clientX / window.innerWidth) * 2 - 1;
      const y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.editor.handleTap(x, y, this.camera, this.garden.group);
    });
  }

  private toggleNight(): void {
    const night = !this.sky.midnight.value;
    this.sky.midnight.value = this.garden.midnight.value = night;
    this.memories.setMidnight(night);
    this.scene.fog!.color.set(night ? '#354873' : '#ffe6c2');
    this.hemi.color.set(night ? '#95bbff' : '#d5eaff');
    this.hemi.groundColor.set(night ? '#765e9d' : '#bc9778');
    this.hemi.intensity = night ? 0.94 : 1.48;
    this.sun.color.set(night ? '#91baff' : '#ffdfae');
    this.sun.intensity = night ? 1.24 : 3.65;
    this.dogRim.color.set(night ? '#ffe4ad' : '#ffd8aa');
    this.critters.group.visible = !night;
    if (!this.nightFlowers) {
      this.nightFlowers = moonGarden(this.gardenTime, this.moonPlayer);
      this.moonPup = new MoonPup(this.dog.profile.breedId);
      this.nightFlowers.add(this.moonPup.group);
      this.scene.add(this.nightFlowers);
    }
    this.nightFlowers.visible = night;
    this.hud.setNight(night);
    this.hud.toast(night ? 'Midnight Garden' : 'Golden hour');
    this.audio.chime(night ? 0.85 : 0.35);
  }

  private travel(area?: Adventure, walkedIn = false): void {
    if (this.uiOpen || this.editor.active || this.tagGame.isActive || this.activeMiniGame?.isActive) return;
    if (this.controller.animator.busy || this.revealing) {
      this.hud.toast('Just a moment...');
      return;
    }
    if (!area) {
      this.hud.travelMenu.showModal();
      return;
    }
    const home = this.controller.captureState();
    home.speed = 0;
    const world = new AdventureScene(area);
    this.trip = { world, home, doorway: walkedIn ? area : undefined };
    world.scene.add(this.dog.group);
    this.controller.playground = undefined;
    this.controller.freeJump = true;
    this.controller.surfaceOverride = null;
    this.controller.setBoundary(world.boundary, world.colliders);
    this.controller.resetTo(world.spawn, 0, this.camera);
    this.hud.setAway(true);
    this.hud.setChallengeStatus({ label: area.name, objective: world.objective, remaining: null });
    this.audio.chime(0.7);
  }

  private returnHome(): void {
    if (!this.trip) return;
    this.scene.add(this.dog.group);
    this.trip.world.dispose();
    this.controller.animator.resetAction();
    this.controller.freeJump = false;
    this.controller.setBoundary(this.explorationBoundary, this.flora.colliders);
    this.setControllerSurfaceOverride();
    const { doorway, home } = this.trip;
    if (doorway) {
      this.controller.resetTo(new THREE.Vector3(doorway.x, 0, doorway.z + 4.5), Math.PI, this.camera);
      this.waitForRelease = this.input.hasMovement;
    } else {
      this.controller.restoreState(home);
      this.controller.position.y = home.position.y;
    }
    this.trip = undefined;
    this.hud.setAway(false);
  }

  private rewardTarget(world: AdventureScene): void {
    this.hud.setChallengeStatus({ label: world.area.name, objective: world.objective, remaining: null });
    this.controller.animator.wagBoost = 1.5;
    if (world.complete) {
      this.addTreat();
      this.audio.reveal();
      this.hud.toast('Adventure complete! +1 treat');
    } else this.audio.chime(world.progress);
  }

  private handleAction(action: string): void {
    if (this.onCover) return;
    this.audio.start();
    if (this.hud.travelMenu.open) {
      const area = adventures.find(item => item.id === action);
      if (area || action === 'close' || action === 'travel') this.hud.travelMenu.close();
      if (area) this.travel(area);
      return;
    }
    if (this.trip && action !== 'mute') {
      if (action === 'close' || action === 'travel') return this.returnHome();
      if (action === 'jump') return this.controller.hop();
      if (action !== 'bow' && action !== 'roll' && action !== 'sniff' && action !== 'dig' && action !== 'bark') return;
      if (!this.controller.animator.play(action, action === 'bark' ? 0.5 : 1.1)) return;
      if (action === 'sniff') this.audio.sniff();
      if (action === 'dig') this.audio.dig();
      if (action === 'bark') this.audio.woof(1 / this.dog.profile.scale);
      const { world } = this.trip;
      if (world.act(action, this.controller.position)) this.rewardTarget(world);
      return;
    }
    switch (action) {
      case 'night':
        if (!this.uiOpen) this.toggleNight();
        break;
      case 'travel':
        this.travel();
        break;
      case 'jump':
      case 'bow':
        if (this.uiOpen || this.activeMiniGame?.isActive || this.tagGame.isActive) return;
        if (action === 'jump') this.controller.hop();
        else if (this.controller.animator.play('bow', 1.1)) this.callCompanions();
        break;
      case 'sniff': {
        if (this.card.isOpen || this.journal.isOpen || this.dogGallery.isOpen) return;
        if (!this.controller.animator.play('sniff', 1.4)) return;
        this.audio.sniff();
        if (this.handleMiniGameAction('sniff')) return;
        const result = this.memories.trySniff(this.controller.position);
        if (result === 'buried') {
          setTimeout(() => this.hud.toast('Something\'s buried here… try digging! 🐾'), 900);
        } else if (result === null) {
          // No memory here — ping costs a treat
          setTimeout(() => {
            if (this.memories.all.length === 0) {
              this.hud.toast('The garden is empty — open the Journal 📖 to load a garden, or hold 🐾 to plant memories');
            } else if (this.memories.all.every(m => m.found)) {
              this.hud.toast('All memories found! Re-sniff old spots or plant more 🐾');
            } else if (!this.memories.hasDiscoverable) {
              this.hud.toast('The last scents only appear at midnight.');
            } else if (this.useTreat()) {
              const target = this.memories.ping(this.controller.position);
              if (target) {
                this.audio.chime(this.memories.proximity);
                const d = Math.hypot(
                  target.x - this.controller.position.x,
                  target.z - this.controller.position.z,
                );
                this.hud.toast(d > 25 ? 'You caught a faint scent — far away… 🦴' : 'A scent! Look for the glow ✨🦴');
              }
            } else {
              this.hud.toast('You need a treat to sniff out memories! Play with your companion 🐶');
            }
          }, 700);
        }
        break;
      }
      case 'dig': {
        if (this.card.isOpen || this.journal.isOpen || this.dogGallery.isOpen) return;
        if (!this.controller.animator.play('dig', 1.6)) return;
        const wet = pondDepth(this.controller.position.x, this.controller.position.z) > 0;
        if (wet) this.splash(this.controller.position, 0.85);
        else this.audio.dig();
        if (this.handleMiniGameAction('dig')) return;
        const pos = this.controller.position.clone();
        // Dirt kicks while digging
        const kick = setInterval(() => {
          if (wet) return this.splash(pos, 0.73);
          this.particles.burst(pos, { color: '#8a6a48', count: 12, speed: 1.8, gravity: 7, size: 0.08, life: 0.7 });
          this.audio.dig();
        }, 320);
        setTimeout(() => {
          clearInterval(kick);
          this.memories.tryDig(pos);
        }, 1300);
        break;
      }
      case 'bark': {
        if (this.card.isOpen || this.journal.isOpen || this.dogGallery.isOpen) return;
        if (this.activeMiniGame?.isActive) {
          if (!this.controller.animator.play('bark', 0.5)) return;
          this.audio.woof(1 / this.dog.profile.scale);
          this.controller.animator.wagBoost = 1.2;
          if (!this.handleMiniGameAction('bark')) this.hud.toast('Finish this game first!');
          return;
        }
        if (!this.tagGame.isActive && this.woodlandRace.canStart(this.controller.position)) {
          if (!this.controller.animator.play('bark', 0.5)) return;
          this.audio.woof(1 / this.dog.profile.scale);
          this.controller.animator.wagBoost = 1.2;
          this.woodlandRaceMenu.show(this.companion.dog.profile.name, this.woodlandRaceRecords.values);
          break;
        }
        if (!this.tagGame.isActive && this.agilityCourse.canStart(this.controller.position)) {
          if (!this.controller.animator.play('bark', 0.5)) return;
          this.audio.woof(1 / this.dog.profile.scale);
          this.controller.animator.wagBoost = 1.2;
          this.agilityCourse.start(this.controller.position);
          this.activeMiniGame = this.agilityCourse;
          break;
        }
        // If near companion and not already playing tag, open interaction menu
        const distToCompanion = Math.hypot(
          this.controller.position.x - this.companion.position.x,
          this.controller.position.z - this.companion.position.z,
        );
        if (distToCompanion < COMPANION_INTERACTION_DIST && !this.tagGame.isActive) {
          this.companionMenu.show(this.companion.dog.profile.name);
          break;
        }
        if (this.controller.animator.play('bark', 0.5)) {
          this.audio.woof(1 / this.dog.profile.scale);
          this.controller.animator.wagBoost = 1.2;
          this.critters.scatterFrom(this.controller.position.x, this.controller.position.z);
          if (!this.tagGame.isActive && !this.uiOpen) this.callCompanions();
        }
        break;
      }
      case 'roll':
        if (this.dogGallery.isOpen) return;
        if (this.controller.animator.play('roll', 1.1)) {
          if (pondDepth(this.controller.position.x, this.controller.position.z)) this.splash(this.controller.position, 1.2);
          this.controller.animator.wagBoost = 1.5;
        }
        break;
      case 'journal':
        this.cancelActiveMiniGame();
        this.closeDogGallery();
        this.woodlandRaceMenu.close();
        this.companionMenu.close();
        if (this.journal.isOpen) this.journal.close();
        else this.journal.show(this.memories.all);
        break;
      case 'editor': {
        this.cancelActiveMiniGame();
        this.closeDogGallery();
        this.woodlandRaceMenu.close();
        this.companionMenu.close();
        const on = this.editor.toggle();
        this.hud.setEditorBanner(on);
        this.hud.toast(on ? 'Editor mode ON — tap the ground to plant memories' : 'Editor mode off');
        break;
      }
      case 'mute':
        this.hud.setMuted(this.audio.toggleMute());
        break;
      case 'close':
        this.cancelActiveMiniGame();
        this.closeDogGallery();
        this.card.close();
        this.journal.close();
        this.companionMenu.close();
        this.woodlandRaceMenu.close();
        break;
    }
  }

  private callCompanions(): void {
    for (const friend of this.companions.values()) friend.comeToPlayer();
  }

  private handleMiniGameAction(action: MiniGameAction): boolean {
    if (!this.activeMiniGame?.isActive) return false;
    return this.activeMiniGame.handleAction?.(action, this.controller.position) ?? false;
  }

  private cancelActiveMiniGame(): void {
    if (!this.activeMiniGame) return;
    this.activeMiniGame.cancel();
    this.activeMiniGame = null;
    this.hud.setChallengeStatus(null);
  }

  private get activeDogConfig(): DogConfig {
    return this.dogRoster.dogs[this.dogRoster.active];
  }

  private get companionDogConfig(): DogConfig {
    return this.dogRoster.dogs[this.dogRoster.companion];
  }

  private get companion(): CompanionDog {
    return this.companions.get(this.dogRoster.companion)!;
  }

  private rebuildCompanions(previousPlayer = this.dogRoster.active): void {
    const previous = this.companions;
    this.companions = new Map();
    this.companionGroup.clear();
    this.waders = this.dogRoster.dogs.map(() => ({ last: new THREE.Vector3(), wet: false, distance: 0 }));
    const { active, companion, dogs } = this.dogRoster;
    const slots = Array.from(dogs.keys()).filter(slot => slot !== active && slot !== companion);
    slots.unshift(companion);
    const occupied = Array.from(previous.values(), friend => friend.position);
    for (const slot of slots) {
      const prior = previous.get(slot === previousPlayer ? active : slot);
      const profile = resolveDogProfile(dogs[slot]);
      const spawn = prior?.position ?? this.companionSpawn(slot, occupied);
      const friend = new CompanionDog(profile, this.companionColliders, spawn, this.explorationBoundary);
      if (!prior) occupied.push(friend.position);
      friend.heading = prior?.heading ?? Math.atan2(this.controller.position.x - spawn.x, this.controller.position.z - spawn.z);
      friend.onBark = () => this.audio.woof(1 / profile.scale);
      this.companions.set(slot, friend);
      this.companionGroup.add(friend.group);
    }
    for (const friend of previous.values()) friend.dispose();
  }

  private companionSpawn(slot: number, occupied: THREE.Vector3[]): THREE.Vector3 {
    if (!occupied.length && slot < 2) return new THREE.Vector3(8, 0, 8);
    const { position, heading } = this.controller;
    const offsets = [0.55, -0.55, 0, 1.2, -1.2, 1.9, -1.9, Math.PI];
    const spawn = new THREE.Vector3();
    for (let ring = 0; ring < 5; ring++) {
      for (const offset of offsets) {
        const angle = heading + offset;
        const distance = (offset === 0 ? 3.8 : 2.6) + ring * 2;
        spawn.set(position.x + Math.sin(angle) * distance, 0, position.z + Math.cos(angle) * distance);
        if (this.explorationBoundary.clearanceAt(spawn.x, spawn.z, 0.6) < 0) continue;
        if (this.playground.reserves(spawn.x, spawn.z) || this.flora.colliders.some(hit => Math.hypot(spawn.x - hit.x, spawn.z - hit.z) < hit.r + 0.6)) continue;
        if (occupied.every(other => Math.hypot(spawn.x - other.x, spawn.z - other.z) >= 1.6)) return spawn;
      }
    }
    return spawn;
  }

  private applyDogRoster(roster: DogRoster): void {
    const previousPlayer = this.dogRoster.active;
    this.dogRoster = this.dogConfigStore.save(roster);
    this.rebuildRosterDogs(previousPlayer);
    this.closeDogGallery();
    this.hud.toast(previousPlayer !== this.dogRoster.active
      ? `Playing as ${this.activeDogConfig.name} with ${this.companionDogConfig.name}! 🐾`
      : `${this.dogRoster.dogs.length} dogs in the garden! Playing with ${this.companionDogConfig.name}.`);
  }

  private rebuildRosterDogs(previousPlayer: number): void {
    const state = this.controller.captureState();
    const previousDog = this.dog;

    this.scene.remove(previousDog.group);

    this.dog = new Dog(resolveDogProfile(this.activeDogConfig));
    this.controller = new DogController(this.dog, this.flora.colliders, this.explorationBoundary);
    this.setControllerSurfaceOverride();
    state.speed = 0;
    this.controller.restoreState(state);

    this.rebuildCompanions(previousPlayer);
    this.woodlandRace.setCompanion(this.companion);

    this.scene.add(this.dog.group);
    previousDog.dispose();
  }

  private openDogGallery(): void {
    if (this.dogGallery.isOpen) return;
    this.companionGroup.visible = false;
    this.dog.group.visible = false;
    this.dogRim.visible = false;
    this.dogGalleryPreview.show(this.activeDogConfig, this.doghouse.previewPosition);
    this.dogGallery.show(this.dogRoster, async config => {
      await Dog.preload([config.breedId]);
      return this.dogGalleryPreview.portrait(this.renderer, config);
    });
  }

  private closeDogGallery(): void {
    if (!this.dogGallery.isOpen) return;
    this.companionGroup.visible = true;
    this.camera.clearViewOffset();
    this.dogGalleryPreview.hide();
    this.dog.group.visible = true;
    this.dogRim.visible = true;
    this.dogGallery.close();
  }

  private addTreat(): void {
    this.treats++;
    localStorage.setItem('treat-count', String(this.treats));
    this.hud.setTreats(this.treats);
  }

  private useTreat(): boolean {
    if (this.treats <= 0) return false;
    this.treats--;
    localStorage.setItem('treat-count', String(this.treats));
    this.hud.setTreats(this.treats);
    return true;
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * this.resolution.scale);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  start(): void {
    this.onCover = false;
    this.hud.root.inert = false;
    this.companionGroup.visible = true;
    this.camera.clearViewOffset();
    this.audio.start();
  }

  private renderCover(dt: number): void {
    const { position, animator } = this.controller;
    const scale = this.dog.profile.scale;
    const portrait = this.camera.aspect < 1;
    const distance = (portrait ? 4.05 : Math.max(2.75, 3.65 / this.camera.aspect)) * scale;
    const angle = 0.68 + Math.sin(this.time * 0.28) * 0.04;
    this.dog.group.position.copy(position);
    this.dog.group.rotation.y = angle + Math.PI / 2 - 0.58;
    animator.update(dt, 0, 0, 1);
    this.dog.head.rotateZ(0.46 + Math.sin(this.time * 0.7) * 0.055);
    this.camera.position.set(position.x - Math.sin(angle) * distance, position.y + 0.96 * scale,
      position.z - Math.cos(angle) * distance);
    this.camera.lookAt(position.x, position.y + 0.76 * scale, position.z);
    const { innerWidth, innerHeight } = window;
    this.camera.setViewOffset(innerWidth, innerHeight, portrait ? 0 : -innerWidth * 0.24,
      -innerHeight * (portrait ? 0.09 : 0.045), innerWidth, innerHeight);
    this.dogRim.position.copy(this.camera.position);
    this.dogRim.position.y += 1.2;
    this.dogRimTarget.position.copy(position);
    this.dogRimTarget.position.y += scale;
    this.renderer.render(this.scene, this.camera);
  }

  private splash(position: THREE.Vector3, strength: number): void {
    const surface = position.clone().setY(WATER_LEVEL);
    this.garden.splash(surface, strength);
    this.particles.burst(surface, {
      color: '#dcffff', count: Math.ceil(32 * strength), speed: 1.1 + 1.9 * strength,
      gravity: 11, size: 0.066, life: 0.42 + strength * 0.23,
    });
    this.audio.splash(strength * Math.max(0, 1 - position.distanceTo(this.controller.position) / 12));
  }

  private wade(index: number, position: THREE.Vector3, dt: number): void {
    const state = this.waders[index];
    const wet = pondDepth(position.x, position.z) > 0.005;
    const step = state.last.distanceTo(position);
    state.distance += step;
    if (wet && (!state.wet || state.distance >= 0.68)) {
      this.splash(position, state.wet ? Math.min(0.9, 0.28 + step / Math.max(0.001, dt) * 0.1) : 1);
      state.distance = 0;
    }
    state.last.copy(position);
    state.wet = wet;
  }

  private tick(): void {
    const elapsed = this.clock.getDelta();
    const dt = Math.min(elapsed, 0.05);
    if (!this.onCover) {
      const previous = this.resolution.scale;
      this.resolution.sample(this.uiOpen ? 0 : elapsed);
      if (previous !== this.resolution.scale) this.onResize();
      this.input.update();
    }
    if (this.trip) {
      const { world } = this.trip;
      this.controller.update(dt, this.input, this.camera);
      if (world.atExit(this.controller.position)) return this.returnHome();
      world.frameCamera(this.camera, this.controller.position);
      if (world.update(dt, this.controller.position)) this.rewardTarget(world);
      this.audio.update(dt);
      this.renderer.render(world.scene, this.camera);
      return;
    }
    this.time += dt;
    this.gardenTime.value = this.time;
    this.sky.update(dt);
    this.garden.update(this.time);
    this.flora.update(this.time);
    if (this.onCover) {
      this.renderCover(dt);
      return;
    }

    this.updateDoghouseInteraction();
    const uiOpen = this.uiOpen;
    const inGame = this.tagGame.isActive || !!this.activeMiniGame?.isActive;
    this.hud.root.classList.toggle('in-game', inGame);
    if (this.playground.group.visible === inGame) {
      this.playground.group.visible = !inGame;
      this.companionColliders.length = this.flora.colliders.length;
      if (!inGame) this.companionColliders.push(...this.playground.companionColliders);
    }
    this.controller.playground = inGame ? undefined : this.playground;
    if (!this.input.hasMovement) this.waitForRelease = false;
    if (!uiOpen && !this.waitForRelease && !this.tagGame.playerFrozen && !this.activeMiniGame?.playerFrozen) {
      this.controller.update(dt, this.input, this.camera);
      if (!inGame) {
        this.playground.updateCamera(this.controller.position, this.camera);
        this.playground.toys.update(dt, this.controller, this.audio, this.companionColliders);
        this.playground.effects.update(dt, this.controller, this.audio, this.particles);
      }
    }

    const position = this.controller.position;
    if (!uiOpen && !inGame && !this.editor.active && !this.controller.animator.busy && !this.revealing) {
      const doorway = entranceAt(position);
      if (doorway) return this.travel(doorway, true);
    }
    if (this.critters.group.visible) this.critters.update(dt, this.time);
    if (this.sky.midnight.value && this.moonPup) {
      this.moonPlayer.copy(position);
      if (!inGame && !uiOpen && !this.editor.active && this.moonPup.group.visible && this.moonPup.update(dt, position)) {
        this.particles.burst(this.moonPup.group.position, {
          color: '#a2f5ff', count: 55, speed: 3.2, gravity: 1.6, size: 0.14, life: 1.8,
        });
        this.audio.reveal();
        this.addTreat();
        this.hud.toast('A gift from the moon pup! +1 treat');
      }
    }
    this.particles.update(dt);
    const companionDistance = Math.hypot(
      this.controller.position.x - this.companion.position.x,
      this.controller.position.z - this.companion.position.z,
    );
    this.companion.setInteractionHintVisible(
      !uiOpen &&
      !this.editor.active &&
      !this.tagGame.isActive &&
      !this.activeMiniGame?.isActive &&
      companionDistance < COMPANION_INTERACTION_DIST,
    );
    if (!this.dogGallery.isOpen) {
      for (const [slot, friend] of this.companions) {
        if (!friend.isRaceControlled) {
          friend.update(dt, this.time, this.controller.position);
          friend.pushApartFrom(this.controller.position, 0.35 * this.dog.profile.scale);
          for (const other of this.companions.values()) {
            if (other === friend) break;
            friend.pushApartFrom(other.position, 0.35 * other.dog.profile.scale);
          }
        }
        if (!uiOpen) this.wade(slot, friend.position, dt);
      }
    }
    if (!uiOpen) this.wade(this.dogRoster.active, this.controller.position, dt);
    this.memories.update(dt, this.time, this.controller.position);
    this.audio.update(dt);
    this.tagGame.update(dt, this.controller.position);
    if (!this.agilityCourse.isActive) {
      this.agilityCourse.update(dt, this.time, this.controller.position);
    }
    this.updateActiveMiniGame(dt);

    // Update tag timer HUD
    if (this.tagGame.remaining !== null) {
      this.hud.setTagTimer(this.tagGame.remaining);
    }

    // Scent HUD + escalating chime bands
    this.hud.setScent(this.memories.proximity);
    this.chimeCooldown -= dt;
    const band = Math.floor(this.memories.proximity * 4);
    if (band > 0 && (band !== this.lastProxBand || this.chimeCooldown <= 0)) {
      if (band > this.lastProxBand || this.chimeCooldown <= 0) {
        this.audio.chime(this.memories.proximity);
        this.chimeCooldown = 2.4 - this.memories.proximity * 1.6;
      }
    }
    this.lastProxBand = band;

    if (uiOpen && !this.dogGallery.isOpen && this.time - this.lastDraw < 0.03) return;
    this.lastDraw = this.time;
    if (this.dogGallery.isOpen) this.dogGalleryPreview.update(dt, this.time, this.camera);
    else this.updateDogRim();
    this.renderer.render(this.scene, this.camera);
  }

  private get uiOpen(): boolean {
    return this.card.isOpen || this.journal.isOpen || this.editor.isFormOpen || this.companionMenu.isOpen ||
      this.woodlandRaceMenu.isOpen || this.dogGallery.isOpen || this.hud.travelMenu.open;
  }

  private updateDoghouseInteraction(): void {
    const distance = Math.hypot(
      this.controller.position.x - this.doghouse.doorPosition.x,
      this.controller.position.z - this.doghouse.doorPosition.z,
    );
    if (distance > 2.5) this.doghouseLatched = false;
    if (distance >= 1.25 || this.doghouseLatched || this.dogGallery.isOpen || this.hud.travelMenu.open) return;
    if (
      this.card.isOpen ||
      this.journal.isOpen ||
      this.editor.active ||
      this.editor.isFormOpen ||
      this.companionMenu.isOpen ||
      this.woodlandRaceMenu.isOpen ||
      this.tagGame.isActive ||
      this.activeMiniGame?.isActive
    ) return;
    this.doghouseLatched = true;
    this.openDogGallery();
  }

  private updateDogRim(): void {
    const position = this.controller.position;
    const awayX = position.x - this.camera.position.x;
    const awayZ = position.z - this.camera.position.z;
    const distance = Math.max(Math.hypot(awayX, awayZ), 0.001);
    this.dogRim.position.set(
      position.x + (awayX / distance) * 2.2,
      position.y + 2.8,
      position.z + (awayZ / distance) * 2.2,
    );
    this.dogRimTarget.position.set(position.x, position.y + 0.7, position.z);
  }

  private updateActiveMiniGame(dt: number): void {
    if (!this.activeMiniGame) return;
    this.activeMiniGame.update(dt, this.time, this.controller.position);
    if (!this.activeMiniGame.isActive) {
      this.activeMiniGame = null;
      this.hud.setChallengeStatus(null);
      return;
    }
    this.hud.setChallengeStatus(this.activeMiniGame.status);
  }

  private startWoodlandRace(mode: WoodlandRaceMode): void {
    this.cancelActiveMiniGame();
    this.woodlandRace.start(mode);
    this.activeMiniGame = this.woodlandRace;
  }

  private setControllerSurfaceOverride(): void {
    this.controller.surfaceOverride = (x, z, dt) =>
      this.woodlandRace.surfaceAt(x, z) ?? this.agilityCourse.surfaceAt(x, z, dt);
  }

  private handleWoodlandRaceResult(
    mode: WoodlandRaceMode,
    outcome: 'completed' | 'won' | 'lost',
    elapsed: number,
    position: THREE.Vector3,
  ): void {
    const formattedTime = formatRaceTime(elapsed);
    if (outcome === 'lost') {
      this.hud.toast(`Course complete in ${formattedTime}. Your friend won this race!`, 3200);
      return;
    }

    const newRecord = this.woodlandRaceRecords.record(mode, elapsed);
    this.addTreat();
    this.particles.burst(position.clone().setY(position.y + 0.5), {
      color: '#ffe9a8', count: 36, speed: 2.8, gravity: 2.5, size: 0.11, life: 1.2,
    });
    this.controller.animator.wagBoost = 1.5;
    const resultLabel = mode === 'solo' ? 'Trail complete' : 'You won the woodland race';
    this.hud.toast(`${resultLabel} in ${formattedTime}!${newRecord ? ' New record!' : ''} +1 treat!`, 3400);
  }
}
