import type { Locale } from '@myzum/shared';
import { h } from './dom.ts';
import { STRINGS } from './i18n.ts';
import { askLive, codeIn } from './live.ts';

/** Pide un código de invitado, lo comprueba y, si vale, lo entrega. */
export function codeDialog(o: {
  locale: Locale;
  slug: string;
  onCode: (code: string) => void;
}): HTMLDialogElement {
  const s = STRINGS[o.locale].live;
  const input = h('input', { type: 'text', id: 'codigo', 'aria-describedby': 'codigo-aviso' });
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.maxLength = 300;
  const status = h('p', { class: 'wrong', id: 'codigo-aviso', role: 'status' });
  const go = h('button', { type: 'submit', class: 'enter' }, s.go);
  const cancel = h('button', { type: 'button' }, s.cancel);
  const form = h(
    'form',
    {},
    h('h2', { id: 'codigo-titulo' }, s.title),
    h('p', {}, s.text),
    h('label', { for: 'codigo' }, s.label),
    input,
    status,
    h('div', { class: 'row' }, go, cancel),
  );
  const box = h('dialog', { class: 'code-box', 'aria-labelledby': 'codigo-titulo' }, form);
  cancel.addEventListener('click', () => box.close());
  box.addEventListener('close', () => box.remove());
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = codeIn(input.value);
    if (!code) {
      status.replaceChildren(s.wrong);
      return input.focus();
    }
    go.disabled = true;
    status.replaceChildren('');
    void askLive(o.slug, code).then((answer) => {
      go.disabled = false;
      if (!answer.ok) {
        status.replaceChildren(answer.refused ? s.refused : s.failed);
        return input.focus();
      }
      box.close();
      o.onCode(code);
    });
  });
  return box;
}
