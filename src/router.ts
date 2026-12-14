export type ToolRouteId =
  | 'home'
  | 'compress'
  | 'convert'
  | 'resize'
  | 'crop'
  | 'redact'
  | 'metadata';

export const VALID_TOOL_ROUTES = new Set<ToolRouteId>([
  'home',
  'compress',
  'convert',
  'resize',
  'crop',
  'redact',
  'metadata',
]);

export function parseHashRoute(hash: string): ToolRouteId {
  const cleaned = hash.replace(/^#\/?/, '').trim().toLowerCase() as ToolRouteId;
  if (!cleaned || cleaned === 'home') return 'home';
  return VALID_TOOL_ROUTES.has(cleaned) ? cleaned : 'home';
}

export function routeToHash(route: ToolRouteId): string {
  return route === 'home' ? '#/' : `#/${route}`;
}

export class HashRouter {
  private current: ToolRouteId;
  private listeners = new Set<(route: ToolRouteId) => void>();

  constructor() {
    this.current = parseHashRoute(window.location.hash);
    window.addEventListener('hashchange', () => {
      const next = parseHashRoute(window.location.hash);
      if (next !== this.current) {
        this.current = next;
        this.emit();
      }
    });
  }

  public get route(): ToolRouteId {
    return this.current;
  }

  public navigate(route: ToolRouteId): void {
    const targetHash = routeToHash(route);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else if (route !== this.current) {
      this.current = route;
      this.emit();
    }
  }

  public subscribe(fn: (route: ToolRouteId) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) {
      fn(this.current);
    }
  }
}
