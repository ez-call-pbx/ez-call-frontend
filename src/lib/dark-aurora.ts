/**
 * Dark Aurora — skin alternativa (grafite/lavanda) independente do tema
 * claro/escuro. Estado em `localStorage["ezcall_skin"]`. Quando ligada,
 * aplica `data-skin="dark-aurora"` + a classe `.dark` no <html> (a classe é
 * necessária porque ~848 utilitários `dark:` do app só renderizam com ela).
 * O CSS `theme-dark-aurora.css` sobrescreve os tokens sob
 * `html[data-skin="dark-aurora"]`. NÃO toca no ThemeProvider.
 *
 * @module lib/dark-aurora
 */

export const DARK_AURORA_KEY = "ezcall_skin";
export const DARK_AURORA_VALUE = "dark-aurora";

/** Chave do tema base (claro/escuro). Espelha o ThemeProvider, sem importá-lo. */
const THEME_KEY = "ezcall_theme";

/**
 * Decide se a classe `.dark` deve estar presente para o tema BASE (sem skin).
 * Pura — facilita o teste. `dark`→true, `light`→false, ausente→OS.
 */
export function shouldBeDark(
  themePref: string | null,
  prefersDark: boolean,
): boolean {
  if (themePref === "dark") return true;
  if (themePref === "light") return false;
  return prefersDark;
}

/** Lê o estado persistido da skin. SSR-safe. */
export function isDarkAuroraEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(DARK_AURORA_KEY) === DARK_AURORA_VALUE;
  } catch {
    return false;
  }
}

/** Resolve se `.dark` deve ficar, baseado no tema base do usuário. */
export function resolveBaseDark(): boolean {
  if (typeof window === "undefined") return false;
  let pref: string | null = null;
  try {
    pref = localStorage.getItem(THEME_KEY);
  } catch {
    pref = null;
  }
  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  return shouldBeDark(pref, prefersDark);
}

/**
 * Aplica/limpa a skin no <html> e persiste. Ao desligar, reconcilia `.dark`
 * com o tema base (não apaga o dark do usuário).
 */
export function applyDarkAurora(on: boolean): void {
  if (typeof window === "undefined") return;
  const root = document.documentElement;
  try {
    if (on) localStorage.setItem(DARK_AURORA_KEY, DARK_AURORA_VALUE);
    else localStorage.removeItem(DARK_AURORA_KEY);
  } catch {
    // storage indisponível (modo privado) — segue aplicando no DOM
  }
  if (on) {
    root.setAttribute("data-skin", DARK_AURORA_VALUE);
    root.classList.add("dark");
  } else {
    root.removeAttribute("data-skin");
    root.classList.toggle("dark", resolveBaseDark());
  }
}
