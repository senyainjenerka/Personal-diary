function createMediaSelectionStore({ ttl = 15 * 60 * 1000, now = Date.now } = {}) {
  const selections = new Map();

  function removeExpired() {
    const expiresBefore = now() - ttl;
    for (const [key, selection] of selections) {
      if (selection.createdAt <= expiresBefore) selections.delete(key);
    }
  }

  function get(key) {
    removeExpired();
    return selections.get(key) || null;
  }

  return {
    save(chatId, messageId, userId, items) {
      removeExpired();
      const key = `${chatId}:${messageId}`;
      selections.set(key, {
        userId,
        items,
        selectedItem: null,
        saving: false,
        createdAt: now()
      });
      return key;
    },
    get,
    removeExpired,
    handleCallback: async (key, userId, callbackData, saveMedia) => {
      const selection = get(key);
      if (!selection || selection.userId !== userId) return { status: 'expired' };
      if (selection.saving) return { status: 'saving' };

      if (callbackData === 'media_cancel') {
        selections.delete(key);
        return { status: 'cancelled' };
      }

      const pickMatch = callbackData.match(/^media_pick:(\d)$/);
      if (pickMatch) {
        const index = Number(pickMatch[1]);
        const item = selection.items[index];
        if (!item) return { status: 'invalid' };
        selection.selectedItem = item;
        return { status: 'rating', item };
      }

      const ratingMatch = callbackData.match(/^media_rate:(none|[1-5])$/);
      if (!ratingMatch || !selection.selectedItem) return { status: 'invalid' };

      const rating = ratingMatch[1] === 'none' ? null : Number(ratingMatch[1]);
      selection.saving = true;
      try {
        await saveMedia(selection.selectedItem, rating);
        selections.delete(key);
      } catch (error) {
        selection.saving = false;
        throw error;
      }
      return { status: 'saved', item: selection.selectedItem, rating };
    }
  };
}

module.exports = createMediaSelectionStore;
