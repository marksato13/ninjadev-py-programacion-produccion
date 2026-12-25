import {
  AmbientLight, BoxGeometry, Color, CylinderGeometry, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, Scene, SphereGeometry, SRGBColorSpace, WebGLRenderer, type BufferGeometry, type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export type Mood = "rest" | "hello" | "think" | "done";
export type Robot = { play: (mood: Mood) => void; stop: () => void };

/** Cuánto dura cada gesto. Al terminar no se dibuja nada más: en reposo no gasta batería ni distrae. */
const LENGTH: Record<Mood, number> = { rest: 0, hello: 1600, think: 900, done: 1300 };

/** El robot se arma con piezas simples: no hay modelo que descargar. Devuelve `null` si el equipo no puede con 3D. */
export function mountRobot(host: HTMLElement, still: boolean, onLost: () => void): Robot | null {
  const canvas = document.createElement("canvas");
  /* Se pide el contexto aquí porque three escribe un error en la consola cuando no lo consigue. */
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));

  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 1, 0.1, 30);
  camera.position.set(0, 0.3, 6.5);
  camera.lookAt(0, 0, 0);
  const sun = new DirectionalLight("#ffffff", 2.6);
  sun.position.set(-2.5, 4, 5);
  const back = new DirectionalLight("#ffcd57", 1.4);
  back.position.set(3, 1, -3);
  scene.add(new AmbientLight("#ffffff", 1.5), sun, back);

  const paint = (color: string, roughness = 0.45) => new MeshStandardMaterial({ color: new Color(color), roughness });
  const white = paint("#f4f3ee"), amber = paint("#f7a600", 0.35), ink = paint("#1b1b1a", 0.3), steel = paint("#8b8b86", 0.4);
  const light = new MeshBasicMaterial({ color: "#ffcd57" });
  const part = (parent: Group, shape: BufferGeometry, material: Material, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(shape, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const robot = new Group(), head = new Group(), left = new Group(), right = new Group();
  scene.add(robot);
  robot.add(head, left, right);

  part(robot, new RoundedBoxGeometry(1.2, 0.95, 0.85, 4, 0.24), white, 0, -0.95);
  /* Chaleco con la franja de obra. */
  part(robot, new RoundedBoxGeometry(1.24, 0.34, 0.89, 3, 0.1), amber, 0, -0.98);
  for (const x of [-0.36, 0, 0.36]) part(robot, new BoxGeometry(0.13, 0.3, 0.02), ink, x, -0.98, 0.45).rotation.z = -0.5;
  part(robot, new CylinderGeometry(0.2, 0.2, 0.2, 20), steel, 0, -0.42);

  head.position.y = 0.28;
  part(head, new RoundedBoxGeometry(1.75, 1.2, 1.1, 5, 0.32), white);
  part(head, new RoundedBoxGeometry(1.42, 0.78, 0.2, 4, 0.1), ink, 0, -0.08, 0.5);
  const eyes = [-0.33, 0.33].map((x) => part(head, new SphereGeometry(0.15, 20, 14), light, x, -0.05, 0.58));
  for (const x of [-0.92, 0.92]) part(head, new CylinderGeometry(0.2, 0.2, 0.16, 20), steel, x, -0.05).rotation.z = Math.PI / 2;
  /* Casco. */
  part(head, new SphereGeometry(0.86, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), amber, 0, 0.42).scale.set(1, 0.78, 0.86);
  part(head, new CylinderGeometry(0.98, 1.02, 0.09, 32), amber, 0, 0.43, 0.08);
  part(head, new RoundedBoxGeometry(0.24, 0.14, 1.35, 3, 0.06), amber, 0, 1.02).scale.z = 0.75;

  for (const [arm, x] of [[left, -0.72], [right, 0.72]] as const) {
    arm.position.set(x, -0.72, 0);
    part(arm, new RoundedBoxGeometry(0.24, 0.66, 0.28, 3, 0.11), steel, 0, -0.24);
    part(arm, new SphereGeometry(0.19, 18, 12), amber, 0, -0.62);
  }

  function pose(mood: Mood, t: number) {
    const fade = Math.sin(Math.PI * t); // sale del reposo y vuelve a él
    robot.position.y = mood === "done" ? Math.abs(Math.sin(t * Math.PI * 2)) * 0.28 * (1 - t) : 0;
    robot.rotation.y = -0.22 + (mood === "done" ? fade * 0.35 : 0);
    head.rotation.set(mood === "think" ? -0.14 * fade : 0, mood === "hello" ? 0.2 * fade : 0, mood === "think" ? 0.2 * fade : mood === "hello" ? -0.1 * fade : 0);
    left.rotation.z = -0.16 - (mood === "done" ? 2.3 * fade : 0);
    right.rotation.z = 0.16 + (mood === "done" ? 2.3 * fade : mood === "hello" ? (2.35 + Math.sin(t * Math.PI * 7) * 0.3) * Math.min(1, fade * 2) : 0);
    const open = mood === "think" ? 1 - 0.6 * fade : mood === "hello" && t > 0.45 && t < 0.55 ? 0.12 : 1;
    eyes.forEach((eye) => eye.scale.set(1, open, 0.6));
    renderer.render(scene, camera);
  }

  let frame = 0;
  const observer = new ResizeObserver(([entry]) => {
    const size = Math.round(entry.contentRect.width);
    if (!size) return;
    renderer.setSize(size, size, false);
    if (!frame) pose("rest", 0);
  });
  observer.observe(host);
  canvas.addEventListener("webglcontextlost", onLost);
  host.append(canvas);

  return {
    play(mood) {
      cancelAnimationFrame(frame);
      frame = 0;
      if (still || !LENGTH[mood]) return pose("rest", 0);
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / LENGTH[mood]));
        pose(t < 1 ? mood : "rest", t);
        frame = t < 1 ? requestAnimationFrame(step) : 0;
      };
      frame = requestAnimationFrame(step);
    },
    stop() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      scene.traverse((item) => { if (item instanceof Mesh) item.geometry.dispose(); });
      [white, amber, ink, steel, light].forEach((m) => m.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
