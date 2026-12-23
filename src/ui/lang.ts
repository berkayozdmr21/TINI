import { DICT, initialLang, type Lang } from '../content/i18n';
import { bus } from '../core/bus';
import { env } from '../core/env';

let current: Lang = initialLang();
export const lang = () => current;
export const dict = () => DICT[current];
export const t = (key: string) => (env.touch && dict().text[`${key}.touch`]) || dict().text[key] || key;

/** Writes the current language into every [data-i18n] element. */
export function paintText() {
  document.documentElement.lang = current;
  document.title = current === 'tr' ? 'TINI, cebine sığan sentezleyici' : 'TINI, a synth that fits your pocket';
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n!)));
  document.querySelectorAll<HTMLElement>('[data-i18n-label]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nLabel!)));
  const button = document.getElementById('lang')!;
  button.textContent = current === 'tr' ? 'EN' : 'TR';
  button.lang = current === 'tr' ? 'en' : 'tr';
  button.setAttribute('aria-label', current === 'tr' ? 'Switch to English' : 'Türkçeye geç');
}

export function setLang(next: Lang) {
  if (next === current) return;
  current = next;
  try {
    localStorage.setItem('tini-lang', next);
  } catch { /* not remembered, still switched */ }
  bus.emit('lang', { lang: next });
}
