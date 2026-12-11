export type ConsoleHeaderAction =
  | 'edit_logo'
  | 'toggle_alert'
  | 'toggle_youtube'
  | 'toggle_typo'
  | 'open_hdmi';

export interface ConsoleToolbarFlags {
  ytOpen: boolean;
  ytHasResults: boolean;
  alertBarOpen: boolean;
  typoOpen: boolean;
}

type ActionListener = (action: ConsoleHeaderAction) => void;
type FlagsListener = (flags: ConsoleToolbarFlags) => void;

let activeActionListener: ActionListener | null = null;
let pendingAction: ConsoleHeaderAction | null = null;

let currentFlags: ConsoleToolbarFlags = {
  ytOpen: false,
  ytHasResults: false,
  alertBarOpen: false,
  typoOpen: false,
};

const flagsListeners = new Set<FlagsListener>();

export function dispatchConsoleHeaderAction(action: ConsoleHeaderAction): void {
  if (activeActionListener) {
    activeActionListener(action);
  } else {
    pendingAction = action;
  }
}

export function subscribeConsoleHeaderActions(listener: ActionListener): () => void {
  activeActionListener = listener;
  if (pendingAction) {
    const queued = pendingAction;
    pendingAction = null;
    listener(queued);
  }
  return () => {
    if (activeActionListener === listener) {
      activeActionListener = null;
    }
  };
}

export function publishConsoleToolbarFlags(next: ConsoleToolbarFlags): void {
  if (
    currentFlags.ytOpen === next.ytOpen &&
    currentFlags.ytHasResults === next.ytHasResults &&
    currentFlags.alertBarOpen === next.alertBarOpen &&
    currentFlags.typoOpen === next.typoOpen
  ) {
    return;
  }
  currentFlags = next;
  flagsListeners.forEach((fn) => fn(currentFlags));
}

export function subscribeConsoleToolbarFlags(listener: FlagsListener): () => void {
  listener(currentFlags);
  flagsListeners.add(listener);
  return () => {
    flagsListeners.delete(listener);
  };
}
