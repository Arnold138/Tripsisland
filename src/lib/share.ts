/** Enregistre l'image sur l'appareil, quand le partage n'existe pas. */
function save(f: File): string {
  const url = URL.createObjectURL(f), a = document.createElement('a');
  a.href = url; a.download = f.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'Image enregistrée dans les téléchargements.';
}

/** Ouvre le partage du téléphone. L'image doit être prête d'avance : l'iPhone refuse le partage si on le fait attendre. */
export async function shareImage(f: File): Promise<string | null> {
  if (!navigator.canShare?.({ files: [f] })) return save(f);
  try { await navigator.share({ files: [f] }); return null; } catch (e) {
    return (e as Error).name === 'AbortError' ? null : save(f); // fermé sans partager : rien à dire
  }
}
