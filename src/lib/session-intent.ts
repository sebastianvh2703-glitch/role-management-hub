const REMEMBER_SESSION_KEY = "ritmo:remember-session";
const TAB_SESSION_KEY = "ritmo:tab-session";

export function markSessionIntent(remember: boolean) {
  if (typeof window === "undefined") return;

  if (remember) {
    window.localStorage.setItem(REMEMBER_SESSION_KEY, "true");
    window.sessionStorage.removeItem(TAB_SESSION_KEY);
    return;
  }

  window.localStorage.removeItem(REMEMBER_SESSION_KEY);
  window.sessionStorage.setItem(TAB_SESSION_KEY, "true");
}

export function clearSessionIntent() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(REMEMBER_SESSION_KEY);
  window.sessionStorage.removeItem(TAB_SESSION_KEY);
}

export function hasSessionIntent() {
  if (typeof window === "undefined") return false;
  return (
    window.localStorage.getItem(REMEMBER_SESSION_KEY) === "true" ||
    window.sessionStorage.getItem(TAB_SESSION_KEY) === "true"
  );
}