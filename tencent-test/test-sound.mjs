// Retired on 2026-12-13: device media volume is the only volume control.
export function muted(){return false}
export function installSoundSwitch(){try{localStorage.removeItem('rw-test-muted')}catch{}}
