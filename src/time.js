export function minuteDigit(date) {
  return date.getMinutes() % 10;
}

export function targetFromTime(now, presetMinutes) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError('A valid date is required');
  }
  if (!Number.isInteger(presetMinutes) || presetMinutes < 1 || presetMinutes > 9) {
    throw new RangeError('The preset must be between 1 and 9 minutes');
  }

  const destination = new Date(now.getTime() + presetMinutes * 60_000);
  return {
    digit: minuteDigit(destination),
    startedAt: now.getTime(),
    minuteStart: Math.floor(destination.getTime() / 60_000) * 60_000,
    signaled: false,
  };
}

export function restProgress(now, target) {
  if (!target) return 0;
  if (target.signaled) return 1;
  const duration = target.minuteStart - target.startedAt;
  if (!(duration > 0)) return now.getTime() >= target.minuteStart ? 1 : 0;
  return Math.min(1, Math.max(0, (now.getTime() - target.startedAt) / duration));
}

export function isTargetMinute(now, target) {
  return Boolean(
    target &&
      !target.signaled &&
      Math.floor(now.getTime() / 60_000) * 60_000 === target.minuteStart &&
      minuteDigit(now) === target.digit,
  );
}
