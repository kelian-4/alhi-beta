export const FAKE_PASSWORD = "ali2025beta";
const SESSION_KEY = "ali_archive_auth";

export function isLoggedIn() {
  if (typeof window === "undefined") return false;
  return window.sessionStorage.getItem(SESSION_KEY) === "true";
}

export function login(password) {
  if (password === FAKE_PASSWORD) {
    window.sessionStorage.setItem(SESSION_KEY, "true");
    return true;
  }
  return false;
}

export function logout() {
  window.sessionStorage.removeItem(SESSION_KEY);
}
