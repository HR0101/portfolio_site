'use client';

import { t, type BusLocale } from '../../../../../lib/bustime/l10n';
import { BUS_ROUTES, type Bus, type BusRouteId } from '../../../../../lib/bustime/schedule';
import type { SearchType } from '../../../../../lib/bustime/search';
import type { AppearancePreference, SkyPalette } from '../../../../../lib/bustime/skyPalette';
import type { SkyWeather } from '../../../../../lib/bustime/weather';
import {
  AlertDialog,
  NotificationManagementSheet,
  NotificationOptionsSheet,
  SettingsSheet,
  TimePickerSheet,
  TutorialSheet,
  type NotificationPermissionState,
  type ScheduledBusNotification,
} from './Sheets';

export type ActiveSheet =
  | { kind: 'notifications' }
  | { kind: 'settings' }
  | { kind: 'tutorial' }
  | { kind: 'timePicker' }
  | { kind: 'notificationOptions'; bus: Bus }
  | null;

export interface AlertState {
  title: string;
  message: string;
}

interface BusTimeSheetsProps {
  activeSheet: ActiveSheet;
  alertState: AlertState | null;
  locale: BusLocale;
  palette: SkyPalette;
  weather: SkyWeather;
  clockDate: Date;
  isStill: boolean;
  searchType: SearchType;
  searchTime: Date;
  selectedRoute: BusRouteId;
  scheduledNotifications: ScheduledBusNotification[];
  permissionStatus: NotificationPermissionState;
  liveActivityBusId: string | null;
  prefersLiveActivity: boolean;
  appearancePref: AppearancePreference;
  cardOpacity: number;
  weatherLastUpdate: Date | null;
  weatherFailedRecently: boolean;
  onChangeSearchTime: (date: Date) => void;
  onRequestPermission: () => void;
  onScheduleNotification: (bus: Bus, minutesBefore: number, overrideLiveActivity?: boolean) => void;
  onStartLiveActivity: (bus: Bus) => void;
  onEndLiveActivity: () => void;
  onCancelNotification: (id: string) => void;
  onCancelAllNotifications: () => void;
  onChangeAppearance: (next: AppearancePreference) => void;
  onChangeCardOpacity: (next: number) => void;
  onToggleLiveActivity: (next: boolean) => void;
  onRefreshWeather: () => void;
  onCloseSheet: () => void;
  onDismissAlert: () => void;
}

export function BusTimeSheets({
  activeSheet,
  alertState,
  locale,
  palette,
  weather,
  clockDate,
  isStill,
  searchType,
  searchTime,
  selectedRoute,
  scheduledNotifications,
  permissionStatus,
  liveActivityBusId,
  prefersLiveActivity,
  appearancePref,
  cardOpacity,
  weatherLastUpdate,
  weatherFailedRecently,
  onChangeSearchTime,
  onRequestPermission,
  onScheduleNotification,
  onStartLiveActivity,
  onEndLiveActivity,
  onCancelNotification,
  onCancelAllNotifications,
  onChangeAppearance,
  onChangeCardOpacity,
  onToggleLiveActivity,
  onRefreshWeather,
  onCloseSheet,
  onDismissAlert,
}: BusTimeSheetsProps) {
  return (
    <>
      {activeSheet?.kind === 'timePicker' && (
        <TimePickerSheet
          locale={locale}
          title={t(locale, searchType === 'departure' ? 'when.departureTimeTitle' : 'when.arrivalTimeTitle')}
          doneLabel={t(locale, 'common.done')}
          palette={palette}
          weather={weather}
          nowDate={clockDate}
          isStill={isStill}
          value={searchTime}
          onChange={onChangeSearchTime}
          onClose={onCloseSheet}
        />
      )}

      {activeSheet?.kind === 'notificationOptions' && (
        <NotificationOptionsSheet
          locale={locale}
          palette={palette}
          weather={weather}
          nowDate={clockDate}
          isStill={isStill}
          bus={activeSheet.bus}
          routeName={BUS_ROUTES[selectedRoute].rawValue}
          scheduledNotification={
            scheduledNotifications.find((item) => item.busID === activeSheet.bus.id) ?? null
          }
          permissionStatus={permissionStatus}
          liveActivityBusId={liveActivityBusId}
          isLiveActivityEnabled={prefersLiveActivity}
          onRequestPermission={onRequestPermission}
          onSchedule={(mins) => onScheduleNotification(activeSheet.bus, mins)}
          onStartLiveActivity={() => {
            const target = activeSheet.bus;
            const existing = scheduledNotifications.find((item) => item.busID === target.id);
            if (!existing) {
              onScheduleNotification(target, 5, true);
            } else {
              onStartLiveActivity(target);
              onCloseSheet();
            }
          }}
          onEndLiveActivity={onEndLiveActivity}
          onClose={onCloseSheet}
        />
      )}

      {activeSheet?.kind === 'notifications' && (
        <NotificationManagementSheet
          locale={locale}
          palette={palette}
          weather={weather}
          nowDate={clockDate}
          isStill={isStill}
          permissionStatus={permissionStatus}
          notifications={scheduledNotifications}
          liveActivityBusId={liveActivityBusId}
          onRequestPermission={onRequestPermission}
          onEndLiveActivity={onEndLiveActivity}
          onCancelNotification={onCancelNotification}
          onCancelAll={onCancelAllNotifications}
          onClose={onCloseSheet}
        />
      )}

      {activeSheet?.kind === 'settings' && (
        <SettingsSheet
          locale={locale}
          palette={palette}
          weather={weather}
          nowDate={clockDate}
          isStill={isStill}
          appearancePreference={appearancePref}
          cardOpacity={cardOpacity}
          prefersLiveActivity={prefersLiveActivity}
          weatherLastUpdate={weatherLastUpdate}
          weatherFailedRecently={weatherFailedRecently}
          onChangeAppearance={onChangeAppearance}
          onChangeCardOpacity={onChangeCardOpacity}
          onToggleLiveActivity={onToggleLiveActivity}
          onRefreshWeather={onRefreshWeather}
          onClose={onCloseSheet}
        />
      )}

      {activeSheet?.kind === 'tutorial' && (
        <TutorialSheet
          locale={locale}
          palette={palette}
          weather={weather}
          nowDate={clockDate}
          isStill={isStill}
          onComplete={onCloseSheet}
          onClose={onCloseSheet}
        />
      )}

      {alertState && (
        <AlertDialog
          title={alertState.title}
          message={alertState.message}
          okLabel={t(locale, 'common.ok')}
          onDismiss={onDismissAlert}
        />
      )}
    </>
  );
}
