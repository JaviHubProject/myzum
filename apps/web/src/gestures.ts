/** A partir de estos píxeles, un toque es un arrastre y no una pulsación. */
const DRAG = 6;

export interface Moves {
  drag: (dx: number, dy: number) => void;
  zoom: (factor: number) => void;
  /** Pulsación sin arrastrar, en coordenadas del elemento. */
  tap?: (x: number, y: number) => void;
  /** Puntero encima sin pulsar. */
  hover?: (x: number, y: number) => void;
  /** Tecla que no es de mover: devuelve si la ha usado. */
  key?: (key: string) => boolean;
}

/** Arrastre, pellizco, rueda y flechas para una escena 3D. */
export function moveScene(el: HTMLElement, m: Moves, signal: AbortSignal): void {
  const down = new Map<number, { x: number; y: number }>();
  let travel = 0;
  const gap = () => {
    const [a, b] = [...down.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const local = (e: PointerEvent | MouseEvent): [number, number] => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const listen = <K extends keyof HTMLElementEventMap>(
    type: K,
    on: (e: HTMLElementEventMap[K]) => void,
    passive = true,
  ) => el.addEventListener(type, on, { signal, passive });

  listen('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (!down.size) travel = 0;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  listen('pointermove', (e) => {
    const last = down.get(e.pointerId);
    if (!last) {
      if (e.pointerType === 'mouse') m.hover?.(...local(e));
      return;
    }
    const [dx, dy, before] = [e.clientX - last.x, e.clientY - last.y, gap()];
    travel += Math.hypot(dx, dy);
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (down.size > 1) {
      if (before > 0) m.zoom(gap() / before);
    } else if (travel > DRAG) {
      // Se captura ya arrastrando: si fuera al tocar, las etiquetas perderían su clic.
      if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
      m.drag(dx, dy);
    }
  });
  const end = (e: PointerEvent) => void down.delete(e.pointerId);
  listen('pointerup', end);
  listen('pointercancel', end);
  listen('click', (e) => {
    if (travel <= DRAG && e.target instanceof HTMLCanvasElement) m.tap?.(...local(e));
  });
  listen(
    'wheel',
    (e) => {
      e.preventDefault();
      m.zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.002));
    },
    false,
  );
  listen(
    'keydown',
    (e) => {
      const turn = {
        ArrowLeft: [40, 0],
        ArrowRight: [-40, 0],
        ArrowUp: [0, 40],
        ArrowDown: [0, -40],
      }[e.key];
      const zoom = { '+': 1.25, '-': 0.8 }[e.key];
      if (turn) m.drag(turn[0] ?? 0, turn[1] ?? 0);
      else if (zoom) m.zoom(zoom);
      else if (!m.key?.(e.key)) return;
      e.preventDefault();
    },
    false,
  );
}
