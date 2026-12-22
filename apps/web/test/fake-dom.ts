/**
 * Documento mínimo para probar las vistas en Node. Solo sabe crear elementos, poner
 * atributos y añadir hijos: si el código usara cualquier otra cosa (HTML incluido), el test
 * fallaría. El navegador de verdad, con la CSP de producción, llega en el PR 5.
 */
export class FakeElement {
  attrs: Record<string, string> = {};
  children: (FakeElement | string)[] = [];
  /** Sitio en pantalla, para probar los toques. */
  box = { left: 0, right: 0, top: 0, bottom: 0 };
  getBoundingClientRect() {
    return this.box;
  }
  listeners: Record<string, (event: unknown) => void> = {};
  readonly tag: string;
  constructor(tag: string) {
    this.tag = tag;
  }
  setAttribute(name: string, value: string) {
    this.attrs[name] = value;
  }
  append(...items: (FakeElement | string)[]) {
    this.children.push(...items);
  }
  replaceChildren(...items: (FakeElement | string)[]) {
    this.children = items;
  }
  addEventListener(type: string, fn: (event: unknown) => void) {
    this.listeners[type] = fn;
  }
  fire(type: string, event: unknown = {}) {
    this.listeners[type]?.(event);
  }
  all(match: (el: FakeElement) => boolean): FakeElement[] {
    const inner = this.children.flatMap((c) => (typeof c === 'string' ? [] : c.all(match)));
    return match(this) ? [this, ...inner] : inner;
  }
  get text(): string {
    return this.children.map((c) => (typeof c === 'string' ? c : c.text)).join(' ');
  }
}

export const fakeDocument = { createElement: (tag: string) => new FakeElement(tag) };
export const asFake = (el: HTMLElement) => el as unknown as FakeElement;
