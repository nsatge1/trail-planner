import { describe, expect, it } from 'vitest';
import { GPX_ACCEPT, gpxAccept } from '../../src/ui/fileAccept';

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  ipadOS:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  android:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

describe('filtre du sélecteur de fichier GPX', () => {
  it('aucun filtre sur iPhone (Safari et Chrome) ni iPad', () => {
    expect(gpxAccept(UA.iphoneSafari, 5)).toBeUndefined();
    expect(gpxAccept(UA.iphoneChrome, 5)).toBeUndefined();
    expect(gpxAccept(UA.ipadOS, 5)).toBeUndefined();
  });

  it('filtre .gpx sur ordinateur et Android', () => {
    expect(gpxAccept(UA.macChrome, 0)).toBe(GPX_ACCEPT);
    expect(gpxAccept(UA.android, 5)).toBe(GPX_ACCEPT);
  });
});
