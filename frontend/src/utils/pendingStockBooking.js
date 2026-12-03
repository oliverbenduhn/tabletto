export function stockBookingKey(userId, target) {
  return `tabletto:stock:${userId}:${target}`;
}

export function readStockBooking(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
}

export function saveStockBooking(key, operation) {
  sessionStorage.setItem(key, JSON.stringify(operation));
}

export function clearStockBooking(key) {
  sessionStorage.removeItem(key);
}

export function newStockOperationKey() {
  return crypto.getRandomValues(new Uint32Array(4)).join('-');
}
