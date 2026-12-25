export type Listener = readonly [EventTarget, string, EventListener, AddEventListenerOptions]

export function listen(listeners: readonly Listener[]): () => void {
  for (const [target, type, listener, options] of listeners) target.addEventListener(type, listener, options)
  return () => {
    for (const [target, type, listener, options] of listeners) target.removeEventListener(type, listener, options)
  }
}
