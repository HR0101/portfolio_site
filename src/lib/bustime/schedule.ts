import { nextDepartureDate } from './calendar';
import { t, type BusLocale } from './l10n';

export type BusStopId = 'mansion' | 'station' | 'yokado';

export interface BusStopInfo {
  id: BusStopId;
  name: string;
  systemName: 'building.2.fill' | 'tram.fill' | 'cart.fill';
  latitude: number;
  longitude: number;
}

export const BUS_STOPS: Record<BusStopId, BusStopInfo> = {
  mansion: {
    id: 'mansion',
    name: 'コロンブスシティ',
    systemName: 'building.2.fill',
    latitude: 35.6589411,
    longitude: 140.0357708,
  },
  station: {
    id: 'station',
    name: '海浜幕張駅',
    systemName: 'tram.fill',
    latitude: 35.6485608,
    longitude: 140.0416924,
  },
  yokado: {
    id: 'yokado',
    name: 'ヨーカドー前',
    systemName: 'cart.fill',
    latitude: 35.656944,
    longitude: 140.05101,
  },
};

export const ALL_BUS_STOPS: BusStopId[] = ['mansion', 'station', 'yokado'];

export type BusRouteId =
  | 'mansionToStation'
  | 'stationToMansion'
  | 'mansionToYokado'
  | 'stationToYokado'
  | 'yokadoToMansion';

export interface BusRouteInfo {
  id: BusRouteId;
  identifier: string;
  rawValue: string;
  origin: BusStopId;
  destination: BusStopId;
  guidanceKey: 'route.guidanceViaYokado' | 'route.guidanceToYokado' | 'route.guidanceDefault';
}

export const BUS_ROUTES: Record<BusRouteId, BusRouteInfo> = {
  mansionToStation: {
    id: 'mansionToStation',
    identifier: 'mansion-station',
    rawValue: 'コロンブスシティ → 海浜幕張駅',
    origin: 'mansion',
    destination: 'station',
    guidanceKey: 'route.guidanceDefault',
  },
  stationToMansion: {
    id: 'stationToMansion',
    identifier: 'station-mansion',
    rawValue: '海浜幕張駅 → コロンブスシティ',
    origin: 'station',
    destination: 'mansion',
    guidanceKey: 'route.guidanceViaYokado',
  },
  mansionToYokado: {
    id: 'mansionToYokado',
    identifier: 'mansion-yokado',
    rawValue: 'コロンブスシティ → ヨーカドー前',
    origin: 'mansion',
    destination: 'yokado',
    guidanceKey: 'route.guidanceToYokado',
  },
  stationToYokado: {
    id: 'stationToYokado',
    identifier: 'station-yokado',
    rawValue: '海浜幕張駅 → ヨーカドー前',
    origin: 'station',
    destination: 'yokado',
    guidanceKey: 'route.guidanceDefault',
  },
  yokadoToMansion: {
    id: 'yokadoToMansion',
    identifier: 'yokado-mansion',
    rawValue: 'ヨーカドー前 → コロンブスシティ',
    origin: 'yokado',
    destination: 'mansion',
    guidanceKey: 'route.guidanceDefault',
  },
};

export const ALL_BUS_ROUTES: BusRouteId[] = [
  'mansionToStation',
  'stationToMansion',
  'mansionToYokado',
  'stationToYokado',
  'yokadoToMansion',
];

export function findBusRoute(origin: BusStopId, destination: BusStopId): BusRouteId | null {
  return ALL_BUS_ROUTES.find(
    (id) => BUS_ROUTES[id].origin === origin && BUS_ROUTES[id].destination === destination,
  ) ?? null;
}

export type BusNoteKey = 'busNote.shopping' | 'busNote.viaYokado' | 'busNote.viaStation';

export interface BusStopTime {
  name: string;
  time: string;
}

export interface Bus {
  id: string;
  stops: BusStopTime[];
  departure: string;
  arrival: string;
  originName: string;
  destinationName: string;
  intermediateStops: BusStopTime[];
  stopSummary: string;
  noteKey: BusNoteKey | null;
}

function makeBus(stops: BusStopTime[], noteKey: BusNoteKey | null = null): Bus {
  return {
    id: stops.map((s) => `${s.name}-${s.time}`).join('|'),
    stops,
    departure: stops[0]?.time ?? '',
    arrival: stops[stops.length - 1]?.time ?? '',
    originName: stops[0]?.name ?? '',
    destinationName: stops[stops.length - 1]?.name ?? '',
    intermediateStops: stops.length > 2 ? stops.slice(1, -1) : [],
    stopSummary: stops.map((s) => s.name).join(' → '),
    noteKey,
  };
}

function directBus(
  departure: string,
  arrival: string,
  origin: string,
  destination: string,
  noteKey: BusNoteKey | null = null,
): Bus {
  return makeBus(
    [
      { name: origin, time: departure },
      { name: destination, time: arrival },
    ],
    noteKey,
  );
}

const COLUMBUS = 'コロンブスシティ';
const STATION = '海浜幕張駅';
const YOKADO = 'ヨーカドー前';

const SHOPPING_ROWS = [
  { columbus: '9:30', station: '9:38', yokado: '9:46', columbusReturn: '9:53' },
  { columbus: '10:30', station: '10:38', yokado: '10:46', columbusReturn: '10:53' },
  { columbus: '11:30', station: '11:38', yokado: '11:46', columbusReturn: '11:53' },
  { columbus: '13:30', station: '13:38', yokado: '13:46', columbusReturn: '13:53' },
  { columbus: '14:30', station: '14:38', yokado: '14:46', columbusReturn: '14:53' },
  { columbus: '15:30', station: '15:38', yokado: '15:46', columbusReturn: '15:53' },
  { columbus: '16:30', station: '16:38', yokado: '16:46', columbusReturn: '16:53' },
] as const;

type ShoppingRow = (typeof SHOPPING_ROWS)[number];

function shoppingBusToStation(row: ShoppingRow): Bus {
  return directBus(row.columbus, row.station, COLUMBUS, STATION, 'busNote.shopping');
}

function shoppingBusStationToMansion(row: ShoppingRow): Bus {
  return makeBus(
    [
      { name: STATION, time: row.station },
      { name: YOKADO, time: row.yokado },
      { name: COLUMBUS, time: row.columbusReturn },
    ],
    'busNote.viaYokado',
  );
}

/** Complete weekday timetable copied verbatim from BusSchedule.swift (lines 272-389). */
export const TIMETABLES: Record<BusRouteId, Bus[]> = {
  mansionToStation: [
    directBus('6:03', '6:11', COLUMBUS, STATION),
    directBus('6:30', '6:38', COLUMBUS, STATION),
    directBus('6:40', '6:48', COLUMBUS, STATION),
    directBus('6:50', '6:58', COLUMBUS, STATION),
    directBus('7:00', '7:08', COLUMBUS, STATION),
    directBus('7:10', '7:18', COLUMBUS, STATION),
    directBus('7:20', '7:28', COLUMBUS, STATION),
    directBus('7:30', '7:38', COLUMBUS, STATION),
    directBus('7:40', '7:48', COLUMBUS, STATION),
    directBus('7:50', '7:58', COLUMBUS, STATION),
    directBus('8:00', '8:08', COLUMBUS, STATION),
    directBus('8:10', '8:18', COLUMBUS, STATION),
    directBus('8:20', '8:28', COLUMBUS, STATION),
    directBus('8:30', '8:38', COLUMBUS, STATION),
    directBus('8:40', '8:48', COLUMBUS, STATION),
    directBus('9:00', '9:08', COLUMBUS, STATION),
    shoppingBusToStation(SHOPPING_ROWS[0]),
    directBus('10:00', '10:08', COLUMBUS, STATION),
    shoppingBusToStation(SHOPPING_ROWS[1]),
    directBus('11:00', '11:08', COLUMBUS, STATION),
    shoppingBusToStation(SHOPPING_ROWS[2]),
    directBus('13:00', '13:08', COLUMBUS, STATION),
    shoppingBusToStation(SHOPPING_ROWS[3]),
    directBus('14:00', '14:08', COLUMBUS, STATION),
    shoppingBusToStation(SHOPPING_ROWS[4]),
    directBus('15:00', '15:08', COLUMBUS, STATION),
    shoppingBusToStation(SHOPPING_ROWS[5]),
    directBus('16:00', '16:08', COLUMBUS, STATION),
    shoppingBusToStation(SHOPPING_ROWS[6]),
    directBus('17:04', '17:11', COLUMBUS, STATION),
    directBus('17:37', '17:44', COLUMBUS, STATION),
    directBus('18:02', '18:09', COLUMBUS, STATION),
    directBus('18:19', '18:26', COLUMBUS, STATION),
    directBus('18:37', '18:44', COLUMBUS, STATION),
    directBus('19:01', '19:08', COLUMBUS, STATION),
    directBus('19:20', '19:27', COLUMBUS, STATION),
    directBus('19:39', '19:46', COLUMBUS, STATION),
    directBus('19:59', '20:06', COLUMBUS, STATION),
    directBus('20:17', '20:24', COLUMBUS, STATION),
    directBus('20:51', '20:58', COLUMBUS, STATION),
    directBus('21:08', '21:15', COLUMBUS, STATION),
    directBus('21:55', '22:02', COLUMBUS, STATION),
    directBus('22:19', '22:26', COLUMBUS, STATION),
    directBus('22:37', '22:44', COLUMBUS, STATION),
    directBus('23:06', '23:13', COLUMBUS, STATION),
    directBus('23:38', '23:45', COLUMBUS, STATION),
    directBus('0:04', '0:11', COLUMBUS, STATION),
  ],
  stationToMansion: [
    directBus('6:11', '6:18', STATION, COLUMBUS),
    directBus('6:38', '6:45', STATION, COLUMBUS),
    directBus('6:48', '6:55', STATION, COLUMBUS),
    directBus('6:58', '7:05', STATION, COLUMBUS),
    directBus('7:08', '7:15', STATION, COLUMBUS),
    directBus('7:18', '7:25', STATION, COLUMBUS),
    directBus('7:28', '7:35', STATION, COLUMBUS),
    directBus('7:38', '7:45', STATION, COLUMBUS),
    directBus('7:48', '7:55', STATION, COLUMBUS),
    directBus('7:58', '8:05', STATION, COLUMBUS),
    directBus('8:08', '8:15', STATION, COLUMBUS),
    directBus('8:18', '8:25', STATION, COLUMBUS),
    directBus('8:28', '8:35', STATION, COLUMBUS),
    directBus('8:48', '8:55', STATION, COLUMBUS),
    shoppingBusStationToMansion(SHOPPING_ROWS[0]),
    directBus('10:08', '10:16', STATION, COLUMBUS),
    shoppingBusStationToMansion(SHOPPING_ROWS[1]),
    directBus('11:08', '11:16', STATION, COLUMBUS),
    shoppingBusStationToMansion(SHOPPING_ROWS[2]),
    directBus('13:08', '13:16', STATION, COLUMBUS),
    shoppingBusStationToMansion(SHOPPING_ROWS[3]),
    directBus('14:08', '14:16', STATION, COLUMBUS),
    shoppingBusStationToMansion(SHOPPING_ROWS[4]),
    directBus('15:08', '15:16', STATION, COLUMBUS),
    shoppingBusStationToMansion(SHOPPING_ROWS[5]),
    directBus('16:08', '16:16', STATION, COLUMBUS),
    shoppingBusStationToMansion(SHOPPING_ROWS[6]),
    directBus('17:12', '17:19', STATION, COLUMBUS),
    directBus('17:46', '17:53', STATION, COLUMBUS),
    directBus('18:11', '18:18', STATION, COLUMBUS),
    directBus('18:28', '18:35', STATION, COLUMBUS),
    directBus('18:46', '18:53', STATION, COLUMBUS),
    directBus('19:10', '19:17', STATION, COLUMBUS),
    directBus('19:29', '19:36', STATION, COLUMBUS),
    directBus('19:48', '19:55', STATION, COLUMBUS),
    directBus('20:08', '20:15', STATION, COLUMBUS),
    directBus('20:26', '20:33', STATION, COLUMBUS),
    directBus('20:43', '20:50', STATION, COLUMBUS),
    directBus('21:00', '21:07', STATION, COLUMBUS),
    directBus('21:17', '21:24', STATION, COLUMBUS),
    directBus('21:39', '21:46', STATION, COLUMBUS),
    directBus('22:04', '22:11', STATION, COLUMBUS),
    directBus('22:28', '22:35', STATION, COLUMBUS),
    directBus('22:46', '22:53', STATION, COLUMBUS),
    directBus('23:15', '23:22', STATION, COLUMBUS),
    directBus('23:47', '23:54', STATION, COLUMBUS),
    directBus('0:13', '0:19', STATION, COLUMBUS),
  ],
  mansionToYokado: SHOPPING_ROWS.map((row) =>
    makeBus(
      [
        { name: COLUMBUS, time: row.columbus },
        { name: STATION, time: row.station },
        { name: YOKADO, time: row.yokado },
      ],
      'busNote.viaStation',
    ),
  ),
  stationToYokado: SHOPPING_ROWS.map((row) =>
    directBus(row.station, row.yokado, STATION, YOKADO, 'busNote.shopping'),
  ),
  yokadoToMansion: SHOPPING_ROWS.map((row) =>
    directBus(row.yokado, row.columbusReturn, YOKADO, COLUMBUS, 'busNote.shopping'),
  ),
};

export function busNoteText(bus: Bus, locale: BusLocale): string | null {
  return bus.noteKey ? t(locale, bus.noteKey) : null;
}

export const HOME_STOP: BusStopId = 'mansion';
export const OUTBOUND_END_HOUR = 12;
export const MAX_AUTO_ROUTE_DISTANCE_M = 1500;

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

/** Haversine distance in meters between two WGS84 coordinates. */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * sinLon * sinLon;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Nearest stop within MAX_AUTO_ROUTE_DISTANCE_M, or null if too far away. */
export function nearestStop(location: GeoPoint): BusStopId | null {
  let bestStop: BusStopId | null = null;
  let bestDist = Infinity;
  for (const id of ALL_BUS_STOPS) {
    const d = distanceMeters(location, BUS_STOPS[id]);
    if (d < bestDist) {
      bestDist = d;
      bestStop = id;
    }
  }
  return bestStop && bestDist <= MAX_AUTO_ROUTE_DISTANCE_M ? bestStop : null;
}

export interface UpcomingBus {
  id: string;
  bus: Bus;
  departureDate: Date;
}

/** Upcoming departures across future service days (used by Widget previews). */
export function upcomingDepartures(route: BusRouteId, now: Date, limit: number): UpcomingBus[] {
  const list: UpcomingBus[] = [];
  for (const bus of TIMETABLES[route]) {
    const dep = nextDepartureDate(bus.departure, now);
    if (!dep) continue;
    list.push({
      id: `${bus.id}-${dep.getTime() / 1000}`,
      bus,
      departureDate: dep,
    });
  }
  list.sort((a, b) => a.departureDate.getTime() - b.departureDate.getTime());
  return list.slice(0, limit);
}

/** Shared widget/app route recommendation from location & time-of-day. */
export function recommendedRoute(
  date: Date,
  location: GeoPoint | null,
  preferredPartner: BusStopId,
  hourOfDay: number,
): BusRouteId {
  if (location) {
    const origin = nearestStop(location);
    if (origin) {
      const candidates = ALL_BUS_ROUTES.filter((r) => BUS_ROUTES[r].origin === origin);
      const preferred = candidates.find((r) => BUS_ROUTES[r].destination === preferredPartner);
      if (preferred && upcomingDepartures(preferred, date, 1).length > 0) {
        return preferred;
      }
      let bestRoute: BusRouteId | null = null;
      let bestTime = Infinity;
      for (const route of candidates) {
        const next = upcomingDepartures(route, date, 1)[0];
        if (next && next.departureDate.getTime() < bestTime) {
          bestTime = next.departureDate.getTime();
          bestRoute = route;
        }
      }
      if (bestRoute) return bestRoute;
    }
  }

  const isOutbound = hourOfDay < OUTBOUND_END_HOUR;
  const preferred = isOutbound
    ? findBusRoute(HOME_STOP, preferredPartner)
    : findBusRoute(preferredPartner, HOME_STOP);
  return preferred ?? (isOutbound ? 'mansionToStation' : 'stationToMansion');
}
