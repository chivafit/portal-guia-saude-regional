const prefix = "guia.pending-payment.";
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function paymentAttemptId(storage: Storage, userId: string): string {
  const key = prefix + userId;
  const existing = storage.getItem(key);
  if (existing && uuid.test(existing)) return existing;
  const id = crypto.randomUUID();
  storage.setItem(key, id);
  return id;
}

export function clearPaymentAttempt(storage: Storage, userId: string, savedId: string): void {
  const key = prefix + userId;
  if (storage.getItem(key) === savedId) storage.removeItem(key);
}
