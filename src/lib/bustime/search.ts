import {
  addJapanDays,
  departureDateForCurrentServiceDay,
  formatShortTime,
  getJapanParts,
  makeJapanDate,
  nextDepartureDate,
  parseTimeString,
  SERVICE_DAY_BOUNDARY_HOUR,
  serviceDayStart,
  suspensionReason,
} from './calendar';
import { t, type BusLocale } from './l10n';
import {
  ALL_BUS_ROUTES,
  ALL_BUS_STOPS,
  BUS_ROUTES,
  findBusRoute,
  HOME_STOP,
  nearestStop,
  OUTBOUND_END_HOUR,
  TIMETABLES,
  type Bus,
  type BusRouteId,
  type BusStopId,
  type GeoPoint,
} from './schedule';

export type ServiceDay = 'today' | 'otherWeekday';
export type SearchType = 'departure' | 'arrival';
export type RouteDecision = 'automatic' | 'timeOfDay' | 'manual';

export const MAXIMUM_SEARCH_RESULTS = 4;
export const INITIAL_ARRIVAL_LEAD_TIME_MS = 30 * 60 * 1000;
export const DEPARTED_MINUTES_VALUE = -1;
export const IMMINENT_MINUTES_VALUE = 0;
const MAXIMUM_DAYS_TO_FIND_NEXT_SERVICE_DAY = 14;

/** Shift 0:00..3:59 minutes past 24:00 so a service day runs continuously from 04:00 to 27:59. */
export function shiftTime(minutes: number): number {
  return minutes < SERVICE_DAY_BOUNDARY_HOUR * 60 ? minutes + 24 * 60 : minutes;
}

export function japanMinutesOfDay(date: Date): number {
  const p = getJapanParts(date);
  return p.hour * 60 + p.minute;
}

/** True on 00:00..03:59 of an operating calendar day whose previous service day was suspended (e.g. Mon 1:30 AM). */
export function shouldSkipToTodaysService(now: Date): boolean {
  const sDay = serviceDayStart(now);
  return suspensionReason(sDay, 'ja') !== null && suspensionReason(now, 'ja') === null;
}

export function getHolidayMessage(now: Date, locale: BusLocale): string | null {
  if (shouldSkipToTodaysService(now)) return null;
  const referenceDate = serviceDayStart(now);
  const reason = suspensionReason(referenceDate, locale);
  return reason ? t(locale, 'holiday.message', reason) : null;
}

export function nextServiceDate(now: Date): Date {
  for (let offset = 1; offset <= MAXIMUM_DAYS_TO_FIND_NEXT_SERVICE_DAY; offset += 1) {
    const candidate = addJapanDays(now, offset);
    if (suspensionReason(candidate, 'ja') === null) return candidate;
  }
  return now;
}

export function getTimetableServiceDate(serviceDay: ServiceDay, now: Date): Date {
  if (serviceDay === 'today') {
    return shouldSkipToTodaysService(now) ? now : serviceDayStart(now);
  }
  return nextServiceDate(now);
}

export function getSelectedDayHasService(serviceDay: ServiceDay, now: Date): boolean {
  return suspensionReason(getTimetableServiceDate(serviceDay, now), 'ja') === null;
}

export function getIsRealtimeContext(serviceDay: ServiceDay, now: Date): boolean {
  return serviceDay === 'today' && getSelectedDayHasService(serviceDay, now);
}

export function getServiceDayNotice(
  serviceDay: ServiceDay,
  now: Date,
  locale: BusLocale,
): string | null {
  const reason = suspensionReason(getTimetableServiceDate(serviceDay, now), locale);
  return reason ? t(locale, 'holiday.serviceDayNotice', reason) : null;
}

export function getNotificationUnavailableReason(
  serviceDay: ServiceDay,
  now: Date,
  locale: BusLocale,
): string | null {
  if (!getSelectedDayHasService(serviceDay, now)) {
    return t(locale, 'notify.unavailableSuspended');
  }
  if (serviceDay !== 'today') {
    return t(locale, 'notify.unavailableOtherDay');
  }
  return null;
}

export function nextDepartureDateForRoute(route: BusRouteId, referenceDate: Date): Date | null {
  let earliest: Date | null = null;
  for (const bus of TIMETABLES[route]) {
    const dep = departureDateForCurrentServiceDay(bus.departure, referenceDate);
    if (!dep || dep.getTime() <= referenceDate.getTime()) continue;
    if (!earliest || dep.getTime() < earliest.getTime()) earliest = dep;
  }
  return earliest;
}

export function routeHasRemainingService(route: BusRouteId, referenceDate: Date): boolean {
  return nextDepartureDateForRoute(route, referenceDate) !== null;
}

export function getRemainingRoutes(referenceDate: Date): BusRouteId[] {
  return ALL_BUS_ROUTES.filter((r) => routeHasRemainingService(r, referenceDate));
}

export function getSelectableRoutes(serviceDay: ServiceDay, referenceDate: Date): BusRouteId[] {
  if (getIsRealtimeContext(serviceDay, referenceDate)) {
    const remaining = getRemainingRoutes(referenceDate);
    if (remaining.length > 0) return remaining;
  }
  return ALL_BUS_ROUTES;
}

export function getAvailableOrigins(selectableRoutes: BusRouteId[]): BusStopId[] {
  return ALL_BUS_STOPS.filter((origin) =>
    selectableRoutes.some((r) => BUS_ROUTES[r].origin === origin),
  );
}

export function getAvailableDestinations(
  origin: BusStopId,
  selectableRoutes: BusRouteId[],
): BusStopId[] {
  return ALL_BUS_STOPS.filter((dest) => {
    const route = findBusRoute(origin, dest);
    return route !== null && selectableRoutes.includes(route);
  });
}

export function canSwapEndpoints(
  origin: BusStopId,
  destination: BusStopId,
  selectableRoutes: BusRouteId[],
): boolean {
  const reversed = findBusRoute(destination, origin);
  return reversed !== null && selectableRoutes.includes(reversed);
}

function earliestRoute(routes: BusRouteId[], referenceDate: Date): BusRouteId | null {
  let bestRoute: BusRouteId | null = null;
  let bestTime = Infinity;
  for (const route of routes) {
    const dep = nextDepartureDateForRoute(route, referenceDate);
    if (dep && dep.getTime() < bestTime) {
      bestTime = dep.getTime();
      bestRoute = route;
    }
  }
  return bestRoute;
}

export function routeFromTimeOfDay(
  referenceDate: Date,
  preferredPartner: BusStopId,
): BusRouteId {
  const hour = getJapanParts(referenceDate).hour;
  const isOutbound = hour < OUTBOUND_END_HOUR;
  const preferred = isOutbound
    ? findBusRoute(HOME_STOP, preferredPartner)
    : findBusRoute(preferredPartner, HOME_STOP);

  if (preferred && routeHasRemainingService(preferred, referenceDate)) {
    return preferred;
  }

  const sameDirection = ALL_BUS_ROUTES.filter((r) =>
    isOutbound ? BUS_ROUTES[r].origin === HOME_STOP : BUS_ROUTES[r].destination === HOME_STOP,
  );
  return (
    earliestRoute(sameDirection, referenceDate) ??
    earliestRoute(ALL_BUS_ROUTES, referenceDate) ??
    preferred ??
    (isOutbound ? 'mansionToStation' : 'stationToMansion')
  );
}

export function recommendedRouteFromStop(
  origin: BusStopId,
  referenceDate: Date,
): BusRouteId | null {
  return earliestRoute(
    ALL_BUS_ROUTES.filter((r) => BUS_ROUTES[r].origin === origin),
    referenceDate,
  );
}

function routeFromCurrentStop(origin: BusStopId, preferredPartner: BusStopId): BusRouteId | null {
  const candidates = ALL_BUS_ROUTES.filter((r) => BUS_ROUTES[r].origin === origin);
  return (
    candidates.find((r) => BUS_ROUTES[r].destination === preferredPartner) ??
    candidates.find((r) => BUS_ROUTES[r].destination === HOME_STOP) ??
    candidates[0] ??
    null
  );
}

export function resolveLocationRoute(
  location: GeoPoint,
  currentRoute: BusRouteId,
  serviceDay: ServiceDay,
  referenceDate: Date,
  preferredPartner: BusStopId,
  locale: BusLocale,
): {
  route: BusRouteId;
  decision: RouteDecision;
  availabilityMessage: string | null;
  locationAdjustmentMessage: string | null;
} {
  const origin = nearestStop(location);
  if (!origin) {
    return {
      route: routeFromTimeOfDay(referenceDate, preferredPartner),
      decision: 'timeOfDay',
      availabilityMessage: null,
      locationAdjustmentMessage: null,
    };
  }

  const recommended = recommendedRouteFromStop(origin, referenceDate);
  if (!recommended) {
    const isRealtime = getIsRealtimeContext(serviceDay, referenceDate);
    const hasRemaining = isRealtime && getRemainingRoutes(referenceDate).length > 0;
    if (hasRemaining) {
      return {
        route: routeFromTimeOfDay(referenceDate, preferredPartner),
        decision: 'timeOfDay',
        availabilityMessage:
          origin === 'yokado'
            ? t(locale, 'route.yokadoDepartureEnded')
            : t(locale, 'route.nearbyDepartureEnded'),
        locationAdjustmentMessage: null,
      };
    }

    const fallback = routeFromCurrentStop(origin, preferredPartner) ?? currentRoute;
    const info = BUS_ROUTES[fallback];
    return {
      route: fallback,
      decision: 'automatic',
      availabilityMessage: null,
      locationAdjustmentMessage:
        fallback !== currentRoute
          ? t(
              locale,
              'route.adjustedForLocation',
              info.origin === 'mansion'
                ? 'コロンブスシティ'
                : info.origin === 'station'
                  ? '海浜幕張駅'
                  : 'ヨーカドー前',
              info.destination === 'mansion'
                ? 'コロンブスシティ'
                : info.destination === 'station'
                  ? '海浜幕張駅'
                  : 'ヨーカドー前',
            )
          : null,
    };
  }

  const recInfo = BUS_ROUTES[recommended];
  const stopName = (id: BusStopId) =>
    id === 'mansion' ? 'コロンブスシティ' : id === 'station' ? '海浜幕張駅' : 'ヨーカドー前';

  return {
    route: recommended,
    decision: 'automatic',
    availabilityMessage: null,
    locationAdjustmentMessage:
      recommended !== currentRoute
        ? t(locale, 'route.adjustedForLocation', stopName(recInfo.origin), stopName(recInfo.destination))
        : null,
  };
}

export function refreshRouteAvailability(
  selectedRoute: BusRouteId,
  selectedOrigin: BusStopId,
  serviceDay: ServiceDay,
  referenceDate: Date,
  locale: BusLocale,
): { nextRoute: BusRouteId; availabilityMessage: string | null } {
  if (!getIsRealtimeContext(serviceDay, referenceDate)) {
    return { nextRoute: selectedRoute, availabilityMessage: null };
  }
  if (routeHasRemainingService(selectedRoute, referenceDate)) {
    return { nextRoute: selectedRoute, availabilityMessage: null };
  }

  const remaining = getRemainingRoutes(referenceDate);
  const replacement = remaining.find((r) => BUS_ROUTES[r].origin === selectedOrigin);
  if (replacement) {
    const removedYokado = BUS_ROUTES[selectedRoute].destination === 'yokado';
    return {
      nextRoute: replacement,
      availabilityMessage: removedYokado ? t(locale, 'route.yokadoRemoved') : null,
    };
  }
  if (selectedOrigin === 'yokado') {
    return {
      nextRoute: selectedRoute,
      availabilityMessage: t(locale, 'route.yokadoDepartureEnded'),
    };
  }
  if (remaining.length === 0) {
    return {
      nextRoute: selectedRoute,
      availabilityMessage: t(locale, 'route.allServicesEnded'),
    };
  }
  return { nextRoute: selectedRoute, availabilityMessage: null };
}

export function initialArrivalDeadline(selectedRoute: BusRouteId, currentDate: Date): Date {
  const defaultDeadline = new Date(currentDate.getTime() + INITIAL_ARRIVAL_LEAD_TIME_MS);
  let earliestArrival: Date | null = null;
  for (const bus of TIMETABLES[selectedRoute]) {
    const dep = departureDateForCurrentServiceDay(bus.departure, currentDate);
    if (!dep || dep.getTime() <= currentDate.getTime()) continue;
    const arr = departureDateForCurrentServiceDay(bus.arrival, currentDate);
    if (!arr || arr.getTime() < dep.getTime()) continue;
    if (!earliestArrival || arr.getTime() < earliestArrival.getTime()) {
      earliestArrival = arr;
    }
  }
  if (earliestArrival && earliestArrival.getTime() > defaultDeadline.getTime()) {
    return earliestArrival;
  }
  return defaultDeadline;
}

export interface BusSearchOutput {
  results: Bus[];
  showsNextServiceDay: boolean;
  searchCriteriaDescription: string;
  searchResultDescription: string;
  countdownMessages: Record<string, string>;
  remainingMinutes: Record<string, number>;
  resultSectionTitle: string;
  followingSectionTitle: string;
}

export function performBusSearch(
  route: BusRouteId,
  serviceDay: ServiceDay,
  searchType: SearchType,
  searchTime: Date,
  now: Date,
  locale: BusLocale,
): BusSearchOutput {
  const currentTimetable = TIMETABLES[route];
  const isRealtime = getIsRealtimeContext(serviceDay, now);
  const skipToToday = shouldSkipToTodaysService(now);
  const selectedDayHasService = getSelectedDayHasService(serviceDay, now);

  let departureRef = isRealtime && searchTime.getTime() < now.getTime() ? now : searchTime;
  if (serviceDay === 'today' && skipToToday) {
    const np = getJapanParts(now);
    const todaysServiceStart = makeJapanDate(np.year, np.month, np.day, SERVICE_DAY_BOUNDARY_HOUR, 0, 0);
    if (todaysServiceStart.getTime() > departureRef.getTime()) {
      departureRef = todaysServiceStart;
    }
  }

  let results: Bus[] = [];
  let showsNextServiceDay = false;

  if (searchType === 'arrival') {
    const arrivalTargetMinutes = shiftTime(japanMinutesOfDay(searchTime));
    const candidates: Array<{ bus: Bus; arrival: number }> = [];
    for (const bus of currentTimetable) {
      const parsedArr = parseTimeString(bus.arrival);
      if (!parsedArr) continue;
      const busArrivalMinutes = shiftTime(parsedArr.hour * 60 + parsedArr.minute);
      if (busArrivalMinutes <= arrivalTargetMinutes) {
        if (isRealtime) {
          const dep = departureDateForCurrentServiceDay(bus.departure, now);
          if (!dep || dep.getTime() <= now.getTime()) continue;
        }
        candidates.push({ bus, arrival: busArrivalMinutes });
      }
    }
    candidates.sort((a, b) => b.arrival - a.arrival);
    results = candidates.slice(0, MAXIMUM_SEARCH_RESULTS).map((c) => c.bus);
    showsNextServiceDay = false;
  } else {
    const departureRefMinutes = shiftTime(japanMinutesOfDay(departureRef));
    const sorted = currentTimetable
      .map((bus) => {
        const parsed = parseTimeString(bus.departure);
        if (!parsed) return null;
        return { bus, sortKey: shiftTime(parsed.hour * 60 + parsed.minute) };
      })
      .filter((item): item is { bus: Bus; sortKey: number } => item !== null)
      .sort((a, b) => a.sortKey - b.sortKey);

    const upcoming = sorted.filter((candidate) => {
      if (candidate.sortKey < departureRefMinutes) return false;
      if (!isRealtime || skipToToday) return true;
      const dep = departureDateForCurrentServiceDay(candidate.bus.departure, now);
      return dep !== null && dep.getTime() > now.getTime();
    });

    const isNextDay = upcoming.length === 0 && sorted.length > 0;
    const picked = isNextDay ? sorted : upcoming;
    results = picked.slice(0, MAXIMUM_SEARCH_RESULTS).map((c) => c.bus);
    showsNextServiceDay = isNextDay || skipToToday;
  }

  const routeInfo = BUS_ROUTES[route];
  const originLabel =
    routeInfo.origin === 'mansion'
      ? 'コロンブスシティ'
      : routeInfo.origin === 'station'
        ? '海浜幕張駅'
        : 'ヨーカドー前';
  const destLabel =
    routeInfo.destination === 'mansion'
      ? 'コロンブスシティ'
      : routeInfo.destination === 'station'
        ? '海浜幕張駅'
        : 'ヨーカドー前';

  const referenceForCriteria = searchType === 'arrival' ? searchTime : departureRef;
  const formattedTime = formatShortTime(referenceForCriteria, locale);
  let searchCriteriaDescription =
    searchType === 'arrival'
      ? t(locale, 'search.criteriaArrival', originLabel, destLabel, formattedTime)
      : t(locale, 'search.criteriaDeparture', originLabel, destLabel, formattedTime);
  if (searchType === 'departure' && isRealtime && !skipToToday && searchTime.getTime() < now.getTime()) {
    searchCriteriaDescription += '\n' + t(locale, 'search.adjustedToCurrentTime');
  }

  const explanationKey =
    searchType === 'arrival' ? 'when.arrivalExplanation' : 'when.departureExplanation';
  let searchResultDescription: string;
  if (results.length === 0) {
    searchResultDescription = t(locale, 'search.noResults');
  } else if (!selectedDayHasService) {
    searchResultDescription = t(locale, 'search.resultCountSuspended', results.length);
  } else {
    searchResultDescription = t(locale, 'search.resultCount', results.length, t(locale, explanationKey));
  }

  const countdownMessages: Record<string, string> = {};
  const remainingMinutes: Record<string, number> = {};
  if (isRealtime && results.length > 0) {
    for (const bus of results) {
      const depDate = showsNextServiceDay
        ? nextDepartureDate(bus.departure, now)
        : departureDateForCurrentServiceDay(bus.departure, now);
      if (!depDate) continue;
      const remainingSeconds = (depDate.getTime() - now.getTime()) / 1000;
      if (remainingSeconds <= 0) {
        countdownMessages[bus.id] = t(locale, 'countdown.departed');
        remainingMinutes[bus.id] = DEPARTED_MINUTES_VALUE;
      } else if (remainingSeconds < 60) {
        countdownMessages[bus.id] = t(locale, 'countdown.leavingSoon');
        remainingMinutes[bus.id] = IMMINENT_MINUTES_VALUE;
      } else {
        const mins = Math.ceil(remainingSeconds / 60);
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        if (h > 0) {
          countdownMessages[bus.id] =
            m === 0 ? t(locale, 'countdown.hours', h) : t(locale, 'countdown.hoursMinutes', h, m);
        } else {
          countdownMessages[bus.id] = t(locale, 'countdown.minutes', m);
        }
        remainingMinutes[bus.id] = mins;
      }
    }
  }

  return {
    results,
    showsNextServiceDay,
    searchCriteriaDescription,
    searchResultDescription,
    countdownMessages,
    remainingMinutes,
    resultSectionTitle: isRealtime ? t(locale, 'result.nextBus') : t(locale, 'result.weekdayService'),
    followingSectionTitle:
      searchType === 'arrival' ? t(locale, 'result.earlierTitle') : t(locale, 'result.followingTitle'),
  };
}

export interface TimetableHourGroup {
  hour: number;
  serviceOrder: number;
  buses: Bus[];
}

/** Group buses by hour sorted in service-day order (04:00..03:59). */
export function groupTimetableByHour(buses: Bus[]): TimetableHourGroup[] {
  const map = new Map<number, Bus[]>();
  for (const bus of buses) {
    const parsed = parseTimeString(bus.departure);
    const hour = parsed?.hour ?? 0;
    const list = map.get(hour);
    if (list) list.push(bus);
    else map.set(hour, [bus]);
  }
  const groups: TimetableHourGroup[] = [];
  for (const [hour, list] of map.entries()) {
    list.sort((a, b) => {
      const ma = parseTimeString(a.departure)?.minute ?? 0;
      const mb = parseTimeString(b.departure)?.minute ?? 0;
      return ma - mb;
    });
    groups.push({
      hour,
      serviceOrder: hour < SERVICE_DAY_BOUNDARY_HOUR ? hour + 24 : hour,
      buses: list,
    });
  }
  groups.sort((a, b) => a.serviceOrder - b.serviceOrder);
  return groups;
}

export function hasBusDeparted(bus: Bus, referenceDate: Date): boolean {
  const dep = departureDateForCurrentServiceDay(bus.departure, referenceDate);
  if (!dep) return false;
  return dep.getTime() <= referenceDate.getTime();
}
