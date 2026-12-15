// Render the provider's value without React Native. Storage and HTTP are replaced
// at their module and fetch boundaries so the app services still run normally.
let currentRender;

export function mountProvider(Provider) {
  const render = { slots: [], effects: [], index: 0 };

  function read() {
    render.index = 0;
    currentRender = render;
    try {
      return Provider({ children: null }).props.value;
    } finally {
      currentRender = undefined;
    }
  }

  read();
  for (const effect of render.effects) effect();
  return { read };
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

export function useEffect(effect) {
  const slot = useSlot(false);
  if (!slot.current) {
    currentRender.effects.push(effect);
    slot.current = true;
  }
}

export const useMemo = (create) => create();
export const useCallback = (callback) => callback;
export const createContext = () => ({ Provider: "PawPlateContextProvider" });
export const useContext = () => { throw new Error("Render PawPlateProvider directly"); };

const values = new Map();
export const storage = {
  async getItem(key) { return values.get(key) ?? null; },
  async setItem(key, value) { values.set(key, value); },
  async removeItem(key) { values.delete(key); },
  reset() { values.clear(); },
};
