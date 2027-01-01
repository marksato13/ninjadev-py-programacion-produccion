import { ACESFilmicToneMapping, DirectionalLight, Mesh, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, WebGLRenderer, type Material } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export type Mood = "rest" | "hello" | "think" | "done";
export type Robot = { play: (mood: Mood) => void; stop: () => void };

/** Cuánto dura cada gesto. Al terminar no se dibuja nada más: en reposo no gasta batería ni distrae. */
const LENGTH: Record<Mood, number> = { rest: 0, hello: 1600, think: 900, done: 1300 };

/** El modelo sale de `arte/renders.py`. Devuelve `null` si el equipo no puede con 3D. */
export async function mountRobot(host: HTMLElement, still: boolean, onLost: () => void): Promise<Robot | null> {
  const canvas = document.createElement("canvas");
  /* Se pide el contexto aquí porque three escribe un error en la consola cuando no lo consigue.
     Sin tarjeta gráfica lo dibujaría el procesador y la página se congelaría más de un segundo: ahí se queda el retrato. */
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true, failIfMajorPerformanceCaveat: true });
  if (!context) return null;
  /* Algunos navegadores no avisan de que dibujan por software: lo dice el nombre de la tarjeta. */
  const info = context.getExtension("WEBGL_debug_renderer_info");
  const card = String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER));
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) {
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return null;
  }
  const { scene: robot } = await new GLTFLoader().loadAsync("/mascota/robot.glb");
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));

  const scene = new Scene();
  const light = new PMREMGenerator(renderer);
  const room = light.fromScene(new RoomEnvironment(), 0.03);
  scene.environment = room.texture;
  const sun = new DirectionalLight("#fff6e8", 1.6);
  sun.position.set(-2.5, 4, 5);
  scene.add(robot, sun);
  /* De los hombros arriba: a tamaño de botón el cuerpo entero no se leería. */
  const camera = new PerspectiveCamera(26, 1, 0.1, 30);
  camera.position.set(0, 1.45, 4.5);
  camera.lookAt(0, 1.32, 0);
  await renderer.compileAsync(scene, camera);

  const named = (name: string) => robot.getObjectByName(name)!;
  const body = named("robot"), head = named("cabeza"), left = named("brazo-izq"), right = named("brazo-der"), eyes = [named("ojo-izq"), named("ojo-der")];

  function pose(mood: Mood, t: number) {
    const fade = Math.sin(Math.PI * t); // sale del reposo y vuelve a él
    body.position.y = mood === "done" ? Math.abs(Math.sin(t * Math.PI * 2)) * 0.16 * (1 - t) : 0;
    body.rotation.y = -0.24 + (mood === "done" ? fade * 0.35 : 0);
    head.rotation.set(mood === "think" ? -0.14 * fade : 0, mood === "hello" ? 0.2 * fade : 0, mood === "think" ? 0.18 * fade : mood === "hello" ? -0.1 * fade : 0);
    left.rotation.z = -(mood === "done" ? 2.3 * fade : 0);
    right.rotation.z = mood === "done" ? 2.3 * fade : mood === "hello" ? (2.35 + Math.sin(t * Math.PI * 7) * 0.3) * Math.min(1, fade * 2) : 0;
    const open = mood === "think" ? 1 - 0.6 * fade : mood === "hello" && t > 0.45 && t < 0.55 ? 0.12 : 1;
    eyes.forEach((eye) => { eye.scale.y = open; });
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
      scene.traverse((item) => {
        if (!(item instanceof Mesh)) return;
        item.geometry.dispose();
        (item.material as Material).dispose();
      });
      room.dispose();
      light.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
