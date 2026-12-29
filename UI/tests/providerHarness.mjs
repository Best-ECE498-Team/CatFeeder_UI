// Render the provider's value without React Native. Storage and HTTP are replaced
// at their module and fetch boundaries so the app services still run normally.
let currentRender;

export function mountProvider(Provider) {
  const app = mount(() => Provider({ children: null }));
  return { read: () => app.read().props.value };
}

export function mountScreen(Screen, getContext, getCloudWorkspace) {
  return mount(Screen, getContext, getCloudWorkspace);
}

function mount(Component, getContext, getCloudWorkspace) {
  const render = { slots: [], effects: [], focusEffects: [], index: 0, getContext, getCloudWorkspace };
  let blur = [];

  function read() {
    render.index = 0;
    render.focusEffects = [];
    const previousRender = currentRender;
    currentRender = render;
    try {
      return Component();
    } finally {
      currentRender = previousRender;
    }
  }

  read();
  for (const effect of render.effects.splice(0)) effect();
  return {
    read,
    update() {
      render.updating = true;
      const view = read();
      render.updating = false;
      for (const effect of render.effects.splice(0)) effect();
      return view;
    },
    unmount() { for (const slot of render.slots) slot.cleanup?.(); },
    focus() { blur = render.focusEffects.map((effect) => effect()); },
    blur() { blur.forEach((cleanup) => cleanup?.()); blur = []; },
  };
}

function useSlot(initialValue) {
  const { slots, index } = currentRender;
  currentRender.index++;
  return (slots[index] ??= { current: initialValue });
}

export function useRef(initialValue) {
  return useSlot(initialValue);
}

export function useState(initialValue) {
  const slot = useSlot(initialValue);
  return [slot.current, (next) => {
    slot.current = typeof next === "function" ? next(slot.current) : next;
  }];
}

export function useEffect(effect, deps) {
  const slot = useSlot(null);
  if (!slot.current || (currentRender.updating && (!deps || deps.some((dep, i) => !Object.is(dep, slot.current[i]))))) {
    currentRender.effects.push(() => {
      slot.cleanup?.();
      slot.cleanup = effect();
    });
    slot.current = deps ?? [];
  }
}

export const useMemo = (create) => create();
export const useCallback = (callback) => callback;
export const createContext = (fallback) => ({ Provider: "PawPlateContextProvider", fallback });
export const useContext = (context) => context.fallback
  ? currentRender?.getCloudWorkspace?.() ?? context.fallback
  : currentRender.getContext?.();
export function useFocusEffect(effect) {
  currentRender.focusEffects.push(effect);
}

const appStateListeners = new Set();
export const AppState = {
  currentState: "active",
  addEventListener(event, listener) {
    appStateListeners.add(listener);
    return { remove: () => appStateListeners.delete(listener) };
  },
  change(state) {
    this.currentState = state;
    for (const listener of appStateListeners) listener(state);
  },
};

const values = new Map();
export const storage = {
  async getItem(key) { return values.get(key) ?? null; },
  async setItem(key, value) { values.set(key, value); },
  async removeItem(key) { values.delete(key); },
  reset() { values.clear(); },
};
