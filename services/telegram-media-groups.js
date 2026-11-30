function createMediaGroupBuffer({ delay = 1200, onFlush, onError }) {
  const groups = new Map();

  async function flush(key) {
    const group = groups.get(key);
    if (!group) return;
    groups.delete(key);
    clearTimeout(group.timer);
    try {
      await onFlush(group.messages);
    } catch (error) {
      await onError(error, group.messages);
    }
  }

  return {
    add(key, message) {
      let group = groups.get(key);
      if (!group) {
        group = { messages: [], timer: null };
        groups.set(key, group);
      } else {
        clearTimeout(group.timer);
      }
      group.messages.push(message);
      group.timer = setTimeout(() => {
        void flush(key);
      }, delay);
    },
    async flushAll() {
      await Promise.all([...groups.keys()].map(flush));
    }
  };
}

module.exports = createMediaGroupBuffer;
