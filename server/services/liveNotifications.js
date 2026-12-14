const listeners = new Map();

export function subscribeToNotifications(userId, listener) {
  const key = String(userId);
  const entries = listeners.get(key) || new Set();
  entries.add(listener);
  listeners.set(key, entries);
  return () => {
    entries.delete(listener);
    if (!entries.size) listeners.delete(key);
  };
}

export function publishNotification(userId, notification) {
  const entries = listeners.get(String(userId));
  if (!entries) return;
  for (const listener of entries) listener(notification);
}
