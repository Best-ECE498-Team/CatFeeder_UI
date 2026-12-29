const data = new Map();
export default {
  async getItem(key) { return data.get(key) ?? null; },
  async setItem(key, value) { data.set(key, value); },
  async removeItem(key) { data.delete(key); },
};
