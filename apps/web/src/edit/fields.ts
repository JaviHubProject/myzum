import type { LocalizedText } from '@myzum/shared';
import { h } from '../dom.ts';
import type { Child } from '../dom.ts';
import { words } from './draft.ts';

let serial = 0;
/** Une etiqueta, campo, ayuda y error, también para los lectores de pantalla. */
const nextId = () => `campo-${++serial}`;

export interface FieldOptions {
  label: string;
  hint?: string | undefined;
  /** Sitio en la config (`projects.0.name`): ahí se enseña lo que diga el servidor. */
  path?: string | undefined;
}

/** Los campos de un panel, por su sitio en la config. */
export class Form {
  readonly #slots = new Map<string, { input: HTMLElement; error: HTMLElement }>();

  /** `input` ya tiene su id. */
  row(input: HTMLElement, o: FieldOptions): HTMLElement {
    const error = h('p', { class: 'wrong', id: `${input.id}-error` });
    const hint = o.hint ? h('p', { class: 'hint', id: `${input.id}-ayuda` }, o.hint) : null;
    input.setAttribute('aria-describedby', `${hint ? `${input.id}-ayuda ` : ''}${input.id}-error`);
    if (o.path !== undefined) this.#slots.set(o.path, { input, error });
    return h('div', { class: 'field' }, h('label', { for: input.id }, o.label), input, hint, error);
  }

  clear(): void {
    this.#slots.clear();
  }

  /**
   * Enseña un error en su campo o en el más cercano por encima. Devuelve dónde, o null si aquí no
   * hay ninguno.
   */
  complain(path: string, text: string): HTMLElement | null {
    for (let at = path; at; at = at.slice(0, Math.max(0, at.lastIndexOf('.')))) {
      const slot = this.#slots.get(at);
      if (!slot) continue;
      slot.error.replaceChildren(text);
      slot.input.setAttribute('aria-invalid', 'true');
      return slot.input;
    }
    return null;
  }

  quiet(): void {
    for (const { input, error } of this.#slots.values()) {
      error.replaceChildren();
      input.setAttribute('aria-invalid', 'false');
    }
  }
}

export interface TextOptions extends FieldOptions {
  value: string;
  max: number;
  area?: boolean;
  type?: 'text' | 'url';
  placeholder?: string;
  onInput: (value: string) => void;
}

export function textField(form: Form, o: TextOptions): HTMLElement {
  const input = o.area ? h('textarea') : h('input', { type: o.type ?? 'text' });
  input.id = nextId();
  input.value = o.value;
  input.maxLength = o.max;
  input.autocomplete = 'off';
  if (o.placeholder) input.placeholder = o.placeholder;
  if (input instanceof HTMLTextAreaElement) input.rows = o.max > 500 ? 7 : 3;
  input.addEventListener('input', () => o.onInput(input.value));
  return form.row(input, o);
}

/** Un texto y su versión en inglés. Vacíos los dos, no hay texto. */
export function bothFields(
  form: Form,
  o: Omit<TextOptions, 'value' | 'onInput'> & {
    value: LocalizedText | undefined;
    english: string;
    onInput: (value: LocalizedText | undefined) => void;
  },
): HTMLElement[] {
  let [es, en] = [o.value?.es ?? '', o.value?.en ?? ''];
  const change = () => o.onInput(words(es, en));
  const { path } = o;
  return [
    textField(form, {
      ...o,
      path: path && `${path}.es`,
      value: es,
      onInput: (v) => {
        es = v;
        change();
      },
    }),
    textField(form, {
      ...o,
      label: `${o.label}, ${o.english}`,
      hint: undefined,
      path: path && `${path}.en`,
      value: en,
      onInput: (v) => {
        en = v;
        change();
      },
    }),
  ];
}

export function selectField<T extends string>(
  form: Form,
  o: FieldOptions & {
    value: T;
    options: readonly { value: T; text: string }[];
    onPick: (value: T) => void;
  },
): HTMLElement {
  const select = h('select');
  select.id = nextId();
  for (const { value, text } of o.options) {
    const option = h('option', {}, text);
    option.value = value;
    option.selected = value === o.value;
    select.append(option);
  }
  select.addEventListener('change', () => {
    const picked = o.options.find((x) => x.value === select.value);
    if (picked) o.onPick(picked.value);
  });
  return form.row(select, o);
}

export function checkField(
  form: Form,
  o: FieldOptions & { value: boolean; onPick: (value: boolean) => void },
): HTMLElement {
  const box = h('input', { type: 'checkbox' });
  box.id = nextId();
  box.checked = o.value;
  box.addEventListener('change', () => o.onPick(box.checked));
  const row = form.row(box, o);
  row.classList.add('check');
  return row;
}

export interface Choice<T extends string> {
  value: T | null;
  text: string;
  note?: string;
  /** Lo que se dibuja encima del texto. */
  picture?: Node | null;
}

/** Botones de los que solo uno está pulsado: con dibujo, con explicación o solo con texto. */
export function choices<T extends string>(
  label: string,
  options: readonly Choice<T>[],
  current: T | null,
  onPick: (value: T | null) => void,
  look = 'plain',
): HTMLElement {
  const id = nextId();
  const buttons = options.map(({ value, text, note, picture }) => {
    const b = h(
      'button',
      { type: 'button', class: 'choice', 'aria-pressed': String(value === current) },
      picture ?? null,
      h('span', {}, text),
      note ? h('small', {}, note) : null,
    );
    b.addEventListener('click', () => {
      buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      onPick(value);
    });
    return b;
  });
  return h(
    'div',
    { class: `choices ${look}`, role: 'group', 'aria-labelledby': id },
    h('p', { class: 'label', id }, label),
    h('div', { class: 'options' }, ...buttons),
  );
}

/** Varias a la vez, hasta un tope. */
export function several<T extends string>(
  label: string,
  hint: string,
  options: readonly { value: T; text: string }[],
  current: readonly T[],
  most: number,
  onPick: (values: T[]) => void,
): HTMLElement {
  const id = nextId();
  const chosen = new Set(current);
  const buttons = options.map(({ value, text }) => {
    const b = h('button', { type: 'button', class: 'choice' }, text);
    b.addEventListener('click', () => {
      if (!chosen.delete(value)) chosen.add(value);
      paint();
      onPick(options.map((o) => o.value).filter((v) => chosen.has(v)));
    });
    return { b, value };
  });
  const paint = () => {
    for (const { b, value } of buttons) {
      b.setAttribute('aria-pressed', String(chosen.has(value)));
      b.disabled = !chosen.has(value) && chosen.size >= most;
    }
  };
  paint();
  return h(
    'div',
    { class: 'choices', role: 'group', 'aria-labelledby': id },
    h('p', { class: 'label', id }, label),
    h('p', { class: 'hint' }, hint),
    h('div', { class: 'options' }, ...buttons.map(({ b }) => b)),
  );
}

/** Colores para elegir, el automático y uno propio. */
export function colorField(
  form: Form,
  o: FieldOptions & {
    value: string | undefined;
    /** Sin él, no se puede dejar en automático. */
    automatic?: string;
    own: string;
    colors: readonly string[];
    onPick: (value: string | undefined) => void;
  },
): HTMLElement {
  const input = h('input', { type: 'color' });
  input.id = nextId();
  input.value = o.value ?? o.colors[0] ?? '#ffffff';
  const buttons: { b: HTMLButtonElement; color: string | undefined }[] = [];
  const paint = (now: string | undefined) => {
    for (const { b, color } of buttons) {
      b.setAttribute('aria-pressed', String(color?.toLowerCase() === now?.toLowerCase()));
    }
  };
  const pick = (color: string | undefined) => {
    paint(color);
    if (color) input.value = color;
    o.onPick(color);
  };
  const add = (color: string | undefined, name: string, ...inside: Child[]) => {
    const b = h(
      'button',
      { type: 'button', class: color ? 'swatch' : 'swatch auto', 'aria-label': name },
      ...inside,
    );
    if (color) b.style.setProperty('--swatch', color);
    b.addEventListener('click', () => pick(color));
    buttons.push({ b, color });
  };
  if (o.automatic !== undefined) add(undefined, `${o.label}: ${o.automatic}`, o.automatic);
  for (const color of o.colors) add(color, `${o.label}: ${color}`);
  paint(o.value);
  input.addEventListener('input', () => pick(input.value));
  const row = form.row(input, { ...o, label: `${o.label}: ${o.own}` });
  row.classList.add('own');
  return h(
    'div',
    { class: 'colors' },
    h('p', { class: 'label' }, o.label),
    h('div', { class: 'swatches' }, ...buttons.map((x) => x.b), row),
  );
}

export function button(text: string, onClick: () => void, cls = ''): HTMLButtonElement {
  const b = h('button', { type: 'button', class: cls || null }, text);
  b.addEventListener('click', onClick);
  return b;
}

/** Botón que solo actúa a la segunda: para lo que se quita y cuesta volver a hacer. */
export function twice(text: string, sure: string, onClick: () => void): HTMLButtonElement {
  let armed = false;
  const b = button(
    text,
    () => {
      if (armed) return onClick();
      armed = true;
      b.replaceChildren(sure);
    },
    'danger',
  );
  b.addEventListener('blur', () => {
    armed = false;
    b.replaceChildren(text);
  });
  return b;
}

/** Selector de archivo con aspecto de botón; el de verdad sigue ahí para el teclado. */
export function filePicker(
  text: string,
  accept: string,
  onFile: (file: File) => void,
): HTMLElement {
  const input = h('input', { type: 'file' });
  input.id = nextId();
  input.accept = accept;
  input.addEventListener('change', () => {
    const [file] = input.files ?? [];
    input.value = '';
    if (file) onFile(file);
  });
  return h('span', { class: 'file' }, input, h('label', { for: input.id }, text));
}
