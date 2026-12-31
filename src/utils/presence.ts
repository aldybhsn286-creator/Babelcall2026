// WhatsApp-style presence and last seen formatting in Arabic

export function isUserOnline(lastSeen?: number, hideLastSeen?: boolean): boolean {
  if (hideLastSeen || !lastSeen) return false;
  return Date.now() - lastSeen < 45000;
}

export function formatLastSeen(lastSeen?: number, hideLastSeen?: boolean): string {
  if (hideLastSeen || !lastSeen) return 'غير متوفر';
  const now = Date.now();
  const diffSec = Math.floor((now - lastSeen) / 1000);

  if (diffSec < 45) {
    return 'متصل الآن';
  } else if (diffSec < 60) {
    return 'آخر ظهور منذ لحظات';
  } else if (diffSec < 3600) {
    const mins = Math.floor(diffSec / 60);
    return `آخر ظهور منذ ${mins} ${mins === 1 ? 'دقيقة' : 'دقائق'}`;
  } else if (diffSec < 86400) {
    const date = new Date(lastSeen);
    const timeStr = date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    return `آخر ظهور اليوم الساعة ${timeStr}`;
  } else {
    const date = new Date(lastSeen);
    const dateStr = date.toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' });
    const timeStr = date.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    return `آخر ظهور ${dateStr} الساعة ${timeStr}`;
  }
}
