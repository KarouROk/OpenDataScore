import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Org } from "./data";

export const LEVELS: Record<string, string> = {
  confederation: "Confederation",
  canton: "Cantons",
  commune: "Communes",
  other: "Other publishers",
};

// One blue hue on a light page: pale for low scores, deep for high ones. Red to green was
// avoided because it is unreadable for colour-blind visitors.
const STOPS = ["#a9cdf6", "#6aabf1", "#338ced", "#2370cd", "#17549f", "#0e3d7e"].map(
  (hex) => new THREE.Color(hex),
);
export const NO_SCORE = "#d3d8de";

export function scoreColor(value: number | null): string {
  if (value === null) return NO_SCORE;
  const position = (Math.min(Math.max(value, 0), 100) / 100) * (STOPS.length - 1);
  const low = Math.floor(position);
  const high = Math.min(low + 1, STOPS.length - 1);
  return "#" + STOPS[low].clone().lerp(STOPS[high], position - low).getHexString();
}

export function towerHeight(datasets: number): number {
  return 0.6 + 2.2 * Math.log10(Math.max(datasets, 1));
}

const SPACING = 1.8;
const BLOCK = new THREE.BoxGeometry(1.3, 1, 1.3).translate(0, 0.5, 0);
const DISTRICT_GAP = 3;

interface Tower {
  org: Org;
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  targetHeight: number;
}

interface District {
  label: HTMLElement;
  anchor: THREE.Vector3;
}

export interface SkylineEvents {
  hover(org: Org | null, x: number, y: number): void;
  select(org: Org | null): void;
}

export class Skyline {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private towers: Tower[] = [];
  private districts: District[] = [];
  private hovered: Tower | null = null;
  private selected: Tower | null = null;
  private downAt = { x: 0, y: 0 };
  private resizeObserver = new ResizeObserver(() => this.resize());
  private outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(BLOCK),
    new THREE.LineBasicMaterial({ color: "#d8232a" }),
  );

  constructor(
    private container: HTMLElement,
    orgs: Org[],
    private events: SkylineEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.prepend(this.renderer.domElement);

    this.scene.background = new THREE.Color("#eef3f7");
    // Soft light, so the blocks keep the colour of the scale rather than turning white.
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#b9c4cf", 2.2));
    const sun = new THREE.DirectionalLight("#ffffff", 1.2);
    sun.position.set(12, 25, 18);
    this.scene.add(sun);

    const width = this.build(orgs);
    this.outline.visible = false;
    this.scene.add(this.outline);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.target.set(0, 1.5, 0); // aim at mid-height so the blocks sit in the middle
    this.controls.maxPolarAngle = Math.PI * 0.47; // never look from under the ground
    this.controls.minDistance = 5;

    this.listen();
    this.resizeObserver.observe(container);
    this.resize();
    this.frameView(width);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // Lays the towers out in one district per political level. Returns the total width.
  private build(orgs: Org[]): number {
    let x = 0;
    for (const [level, name] of Object.entries(LEVELS)) {
      const members = orgs
        .filter((org) => (LEVELS[org.political_level] ? org.political_level : "other") === level)
        .sort((a, b) => b.n_datasets - a.n_datasets);
      if (members.length === 0) continue;
      const columns = Math.ceil(Math.sqrt(members.length));
      const rows = Math.ceil(members.length / columns);
      members.forEach((org, i) => {
        const material = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 });
        const mesh = new THREE.Mesh(BLOCK, material);
        mesh.position.set(x + (i % columns) * SPACING, 0, Math.floor(i / columns) * SPACING);
        mesh.scale.y = 0.01;
        this.scene.add(mesh);
        this.towers.push({ org, mesh, targetHeight: towerHeight(org.n_datasets) });
      });
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(columns * SPACING + 0.6, rows * SPACING + 0.6),
        new THREE.MeshStandardMaterial({ color: "#ffffff" }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(x + ((columns - 1) * SPACING) / 2, -0.01, ((rows - 1) * SPACING) / 2);
      this.scene.add(ground);
      this.addLabel(name, new THREE.Vector3(ground.position.x, 0, rows * SPACING + 0.4));
      x += columns * SPACING + DISTRICT_GAP;
    }
    // Centre the whole layout on the origin so the camera orbits around its middle.
    const centre = new THREE.Box3().setFromObject(this.scene).getCenter(new THREE.Vector3());
    for (const child of this.scene.children) {
      if (child instanceof THREE.Mesh) child.position.sub(new THREE.Vector3(centre.x, 0, centre.z));
    }
    for (const district of this.districts) district.anchor.sub(new THREE.Vector3(centre.x, 0, centre.z));
    return x;
  }

  private addLabel(text: string, anchor: THREE.Vector3): void {
    const label = document.createElement("div");
    label.className = "district-label";
    label.textContent = text;
    this.container.append(label);
    this.districts.push({ label, anchor });
  }

  setColors(values: Map<string, number | null>): void {
    for (const tower of this.towers) {
      tower.mesh.material.color.set(scoreColor(values.get(tower.org.slug) ?? null));
    }
  }

  setHeights(datasets: Map<string, number>): void {
    for (const tower of this.towers) {
      const count = datasets.get(tower.org.slug);
      tower.targetHeight = count ? towerHeight(count) : 0.05;
    }
  }

  select(slug: string | null): void {
    this.selected = this.towers.find((tower) => tower.org.slug === slug) ?? null;
    this.highlight();
  }

  private highlight(): void {
    for (const tower of this.towers) {
      const level = tower === this.selected ? 0x222222 : tower === this.hovered ? 0x1a1a1a : 0;
      tower.mesh.material.emissive.setHex(level);
    }
  }

  private towerAt(event: PointerEvent): Tower | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.towers.map((tower) => tower.mesh))[0];
    return this.towers.find((tower) => tower.mesh === hit?.object) ?? null;
  }

  private listen(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointermove", (event) => {
      const tower = this.towerAt(event);
      if (tower !== this.hovered) {
        this.hovered = tower;
        this.highlight();
        canvas.style.cursor = tower ? "pointer" : "grab";
      }
      this.events.hover(tower?.org ?? null, event.clientX, event.clientY);
    });
    canvas.addEventListener("pointerleave", () => this.events.hover(null, 0, 0));
    canvas.addEventListener("pointerdown", (event) => (this.downAt = { x: event.clientX, y: event.clientY }));
    canvas.addEventListener("pointerup", (event) => {
      // A drag rotates the camera; only a click without movement selects a tower.
      if (Math.hypot(event.clientX - this.downAt.x, event.clientY - this.downAt.y) > 5) return;
      const tower = this.towerAt(event);
      this.selected = tower;
      this.highlight();
      this.events.select(tower?.org ?? null);
    });
  }

  // React mounts components twice in development, so everything must be removable.
  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    for (const { label } of this.districts) label.remove();
  }

  // Back the camera off until the whole width of the layout fits the canvas.
  private frameView(width: number): void {
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const distance = (width * 0.55) / (Math.tan(halfFov) * this.camera.aspect);
    this.camera.position
      .set(0, 0.5, 0.85)
      .normalize()
      .multiplyScalar(Math.max(distance, 12))
      .add(this.controls.target);
    this.controls.maxDistance = Math.max(distance, 12) * 1.6;
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.container;
    this.renderer.setSize(clientWidth, clientHeight);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
  }

  private frame(): void {
    for (const tower of this.towers) {
      tower.mesh.scale.y += (tower.targetHeight - tower.mesh.scale.y) * 0.12;
    }
    this.outline.visible = this.selected !== null;
    if (this.selected) {
      this.outline.position.copy(this.selected.mesh.position);
      this.outline.scale.set(1.03, this.selected.mesh.scale.y + 0.02, 1.03);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    const { clientWidth, clientHeight } = this.container;
    for (const { label, anchor } of this.districts) {
      const screen = anchor.clone().project(this.camera);
      label.style.transform = `translate(-50%, -50%) translate(${((screen.x + 1) / 2) * clientWidth}px, ${((1 - screen.y) / 2) * clientHeight}px)`;
      label.hidden = screen.z > 1;
    }
  }
}
