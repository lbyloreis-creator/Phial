export interface ElectronOrbBridge {
  isElectron: true;
  setExpanded: (expanded: boolean) => void;
  moveBy: (dx: number, dy: number) => void;
  togglePin: () => void;
  showContextMenu: () => void;
  quit: () => void;
  onCommand: (handler: (cmd: 'toggle-popover' | 'start-pause' | 'demo-5s' | 'mix-color') => void) => () => void;
  onPinChanged: (handler: (pinned: boolean) => void) => () => void;
}

declare global {
  interface Window {
    electronOrb?: ElectronOrbBridge;
  }
}
