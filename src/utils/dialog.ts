import type { DialogOptions } from '../components/app-dialog';

interface DialogElement extends HTMLElement {
  open(options: DialogOptions): Promise<unknown>;
}

export function requestDialog<T = unknown>(options: DialogOptions): Promise<T | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const dialog = document.getElementById('global-dialog') as DialogElement | null;
  if (!dialog || typeof dialog.open !== 'function') return Promise.resolve(null);
  return dialog.open(options) as Promise<T | null>;
}

export function promptDialog(title: string, message: string, defaultValue = ''): Promise<string | null> {
  return requestDialog<string>({ title, message, type: 'prompt', defaultValue });
}

export function confirmDialog(title: string, message: string): Promise<boolean> {
  return requestDialog<boolean>({ title, message, type: 'confirm' }).then((value) => value === true);
}

export function alertDialog(title: string, message: string): Promise<unknown> {
  return requestDialog({ title, message, type: 'alert' });
}
