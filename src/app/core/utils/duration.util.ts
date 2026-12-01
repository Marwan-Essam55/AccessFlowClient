/**
 * Formats the remaining time until a grant's UTC expiration timestamp.
 * Returns "Expired" when the grant is inactive or past its expiration time.
 */
export function formatRemainingDuration(expiresAtUtc: string, isActive = true): string {
  if (!isActive) {
    return 'Expired';
  }

  const expiresMs = Date.parse(expiresAtUtc);
  if (Number.isNaN(expiresMs)) {
    return 'Expired';
  }

  const diffMs = expiresMs - Date.now();
  if (diffMs <= 0) {
    return 'Expired';
  }

  const totalMinutes = Math.max(1, Math.floor(diffMs / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `${days}d ${hours}h left`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m left`;
  }
  return `${minutes}m left`;
}
