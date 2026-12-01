// Where to go after signing in, for links opened while signed out (e.g. a door-team link).
let pending: string | null = null;

export function setPendingRedirect(path: string) {
  pending = path;
}

export function takePendingRedirect() {
  const path = pending;
  pending = null;
  return path;
}
