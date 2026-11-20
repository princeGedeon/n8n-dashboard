// Dialogue natif accessible, centré, avec contenu en texte brut (jamais de HTML injecté).
export type ConfirmTone = 'default' | 'danger';
export type ConfirmOptions = {
  title?: string;
  message: string;
  details?: [string, string][];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
};

let sequence = 0;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function icon(tone: ConfirmTone) {
  const wrap = document.createElement('span');
  wrap.setAttribute('aria-hidden', 'true');
  wrap.className = tone === 'danger'
    ? 'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-700 ring-1 ring-red-100'
    : 'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 ring-1 ring-slate-200';
  wrap.innerHTML = tone === 'danger'
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-5 w-5"><path d="M4 7h16M9 7V5h6v2m-8 0 1 13h8l1-13M10 11v5m4-5v5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-5 w-5"><path d="M12 8v5m0 3h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return wrap;
}

export function confirmOperation(input: string | ConfirmOptions, legacyTitle?: string): Promise<boolean> {
  const options: ConfirmOptions = typeof input === 'string' ? { message: input, title: legacyTitle } : input;
  const tone = options.tone ?? 'default';
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'm-auto flex max-h-[85vh] w-[min(92vw,32rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl';
    if (!reduceMotion()) dialog.style.animation = 'dialog-in 160ms cubic-bezier(.2,.8,.2,1)';
    const heading = document.createElement('h2');
    heading.id = `operation-${++sequence}`;
    heading.textContent = options.title ?? 'Confirmer l’opération';
    heading.className = 'text-base font-semibold tracking-tight text-slate-900';
    dialog.setAttribute('aria-labelledby', heading.id);
    dialog.setAttribute('aria-describedby', `${heading.id}-desc`);

    const head = document.createElement('div');
    head.className = 'flex shrink-0 items-start gap-3 px-6 pt-6';
    const copy = document.createElement('div');
    copy.className = 'min-w-0 flex-1';
    const text = document.createElement('p');
    text.id = `${heading.id}-desc`;
    text.textContent = options.message;
    text.className = 'mt-1.5 whitespace-pre-wrap text-sm leading-6 text-slate-600';
    copy.append(heading, text);
    head.append(icon(tone), copy);

    dialog.append(head);

    if (options.details?.length) {
      const list = document.createElement('dl');
      list.className = 'mx-6 mt-4 max-h-[46vh] shrink divide-y divide-slate-100 overflow-auto overscroll-contain rounded-lg border border-slate-200 bg-slate-50/70 text-sm';
      for (const [label, value] of options.details) {
        const row = document.createElement('div');
        row.className = 'flex gap-4 px-3.5 py-2';
        const dt = document.createElement('dt');
        dt.textContent = label;
        dt.className = 'w-36 shrink-0 text-slate-500';
        const dd = document.createElement('dd');
        dd.textContent = value || '(vide)';
        dd.className = 'min-w-0 flex-1 break-words font-medium text-slate-800';
        row.append(dt, dd);
        list.append(row);
      }
      dialog.append(list);
    }

    const actions = document.createElement('div');
    actions.className = 'flex shrink-0 flex-col-reverse gap-2 px-6 py-5 sm:flex-row sm:justify-end';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = options.cancelLabel ?? 'Annuler';
    cancel.className = 'btn-light';
    cancel.autofocus = true;
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.textContent = options.confirmLabel ?? 'Confirmer';
    ok.className = tone === 'danger'
      ? 'inline-flex items-center justify-center gap-1 rounded-md bg-red-700 px-3 py-2 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700'
      : 'btn';
    actions.append(cancel, ok);
    dialog.append(actions);

    const previousOverflow = document.documentElement.style.overflow;
    let settled = false;
    const done = (value: boolean) => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      document.documentElement.style.overflow = previousOverflow;
      resolve(value);
    };
    cancel.onclick = () => done(false);
    ok.onclick = () => done(true);
    dialog.addEventListener('cancel', event => { event.preventDefault(); done(false); });
    dialog.addEventListener('click', event => { if (event.target === dialog) done(false); });

    document.body.append(dialog);
    document.documentElement.style.overflow = 'hidden';
    dialog.showModal();
    cancel.focus();
  });
}
