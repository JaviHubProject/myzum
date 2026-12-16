import type { AccountId, PageId } from '@myzum/shared';

/** 128 bits de `crypto.getRandomValues`, en hex. Sin dependencias ni `Math.random`. */
export function newRandomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const newPageId = (): PageId => newRandomId() as PageId;
export const newAccountId = (): AccountId => newRandomId() as AccountId;
