const KEY = 'tonic.audioChecked';

// Per device. Storage can throw (private mode); then the check simply shows again next time.
export function isAudioChecked(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setAudioChecked(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // Not persisted.
  }
}
