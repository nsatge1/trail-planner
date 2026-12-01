/** Filtre du sélecteur de fichier sur ordinateur. */
export const GPX_ACCEPT = '.gpx,application/gpx+xml';

/**
 * iOS / iPadOS traduit `accept` en types système (UTI) et n'en connaît aucun pour le GPX :
 * tous les .gpx apparaissent grisés dans le sélecteur (Safari comme Chrome, même moteur).
 * Sur ces appareils, on ne filtre pas : un mauvais fichier est refusé par le parseur, avec un message clair.
 */
export function gpxAccept(userAgent: string, maxTouchPoints: number): string | undefined {
  const iPhone = /iPhone|iPad|iPod/.test(userAgent);
  // iPadOS se présente comme un Mac, mais tactile.
  const iPadAsMac = /Macintosh/.test(userAgent) && maxTouchPoints > 1;
  return iPhone || iPadAsMac ? undefined : GPX_ACCEPT;
}
