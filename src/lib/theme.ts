/** L'app est toujours en mode nuit (posé dans index.html). Les billets restent sur fond clair, pour être lus par une machine. */
export const isDark = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';
