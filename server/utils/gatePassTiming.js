const CAMPUS_TIMEZONE = process.env.CAMPUS_TIMEZONE || 'Asia/Kolkata';

function partsAt(date, timeZone = CAMPUS_TIMEZONE) {
  const values = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(values.filter((part) => part.type !== 'literal').map((part) => [part.type, Number(part.value)]));
}

function localDateTimeToUtc({ year, month, day, hour, minute, second = 0 }, timeZone = CAMPUS_TIMEZONE) {
  const target = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = target;
  for (let index = 0; index < 3; index += 1) {
    const actual = partsAt(new Date(guess), timeZone);
    const represented = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second);
    guess += target - represented;
  }
  return new Date(guess);
}

function nextDate({ year, month, day }) {
  const date = new Date(Date.UTC(year, month - 1, day + 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

export function parseCampusDateTime(value) {
  const text = String(value || '');
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  if (!match) return new Date(text);
  return localDateTimeToUtc({ year: Number(match[1]), month: Number(match[2]), day: Number(match[3]), hour: Number(match[4]), minute: Number(match[5]), second: Number(match[6] || 0) });
}

export function gatePassScanWindows(request) {
  const departure = new Date(request.departure_at);
  const expectedReturn = new Date(request.expected_return_at);
  if (!Number.isFinite(departure.getTime()) || !Number.isFinite(expectedReturn.getTime())) return null;

  const departureLocal = partsAt(departure);
  const returnLocal = partsAt(expectedReturn);
  const closingMinute = request.shift === 'shift_1' ? 13 * 60 : request.shift === 'shift_2' ? 17 * 60 + 30 : null;
  const isOvernight = closingMinute !== null && departureLocal.hour * 60 + departureLocal.minute > closingMinute;
  const exitOpensAt = new Date(departure.getTime() - 15 * 60 * 1000);

  let returnOpensAt;
  let returnClosesAt;
  if (isOvernight) {
    const followingDate = nextDate(departureLocal);
    const returnIsFollowingDay = returnLocal.year === followingDate.year && returnLocal.month === followingDate.month && returnLocal.day === followingDate.day;
    returnOpensAt = returnIsFollowingDay
      ? expectedReturn
      : localDateTimeToUtc({ ...followingDate, hour: 0, minute: 0 });
    returnClosesAt = localDateTimeToUtc({ ...followingDate, hour: 8, minute: 30 });
  } else {
    returnOpensAt = expectedReturn;
    returnClosesAt = new Date(expectedReturn.getTime() + 30 * 60 * 1000);
  }

  return { exitOpensAt, exitClosesAt: returnClosesAt, returnOpensAt, returnClosesAt, isOvernight };
}

