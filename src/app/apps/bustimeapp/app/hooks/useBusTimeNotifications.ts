'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  departureDateForCurrentServiceDay,
  formatNotificationDate,
  formatRemainingTime,
  notificationDate,
} from '../../../../../lib/bustime/calendar';
import { t, type BusLocale } from '../../../../../lib/bustime/l10n';
import { BUS_ROUTES, type Bus, type BusRouteId } from '../../../../../lib/bustime/schedule';
import type { ActiveLiveActivity, ActivePushBanner } from '../components/LiveActivityOverlay';
import type { NotificationPermissionState, ScheduledBusNotification } from '../components/Sheets';

interface UseBusTimeNotificationsArgs {
  mounted: boolean;
  clockDate: Date;
  locale: BusLocale;
  selectedRoute: BusRouteId;
  prefersLiveActivity: boolean;
  onNotifyResult: (alert: { title: string; message: string }) => void;
  onCloseSheet: () => void;
}

export function useBusTimeNotifications({
  mounted,
  clockDate,
  locale,
  selectedRoute,
  prefersLiveActivity,
  onNotifyResult,
  onCloseSheet,
}: UseBusTimeNotificationsArgs) {
  const [scheduledNotifications, setScheduledNotifications] = useState<ScheduledBusNotification[]>([]);
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermissionState>('notDetermined');
  const [liveActivity, setLiveActivity] = useState<ActiveLiveActivity | null>(null);
  const [pushBanner, setPushBanner] = useState<ActivePushBanner | null>(null);
  const baseTitleRef = useRef<string | null>(null);

  const scheduledBusIds = useMemo(
    () => new Set(scheduledNotifications.map((item) => item.busID)),
    [scheduledNotifications],
  );

  // 予定時刻を過ぎた通知を発火する
  useEffect(() => {
    if (!mounted || scheduledNotifications.length === 0) return;
    const nowMs = clockDate.getTime();
    const due = scheduledNotifications.filter((item) => item.notificationDateMs <= nowMs);
    if (due.length === 0) return;
    const first = due[0];
    const busDesc = t(locale, 'notify.busDescription', first.departure, first.stopSummary);
    const body = t(locale, 'notify.pushBody', busDesc, first.minutesBefore);
    setPushBanner({ id: first.id, title: t(locale, 'notify.pushTitle'), body });
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(t(locale, 'notify.pushTitle'), { body });
      } catch {
        // ブラウザ通知失敗時はインアプリバナーのみ表示
      }
    }
    setScheduledNotifications((prev) => prev.filter((item) => item.notificationDateMs > nowMs));
  }, [mounted, clockDate, scheduledNotifications, locale]);

  // 発車 60 秒後に Live Activity を自動終了する
  useEffect(() => {
    if (!liveActivity) return;
    if (clockDate.getTime() - liveActivity.departureDateMs >= 60_000) {
      setLiveActivity(null);
    }
  }, [clockDate, liveActivity]);

  // 進行中の Live Activity 残り時間をタブタイトルに反映し，終了時に復元する
  useEffect(() => {
    if (!mounted) return;
    if (baseTitleRef.current === null) baseTitleRef.current = document.title;
    if (!liveActivity) {
      document.title = baseTitleRef.current;
      return;
    }
    const isDeparted = liveActivity.departureDateMs <= clockDate.getTime();
    const statusText = isDeparted
      ? t(locale, 'widget.departedShort')
      : formatRemainingTime(new Date(liveActivity.departureDateMs), clockDate, locale);
    document.title = `${statusText} · ${liveActivity.bus.departure} — BusTimeApp`;
  }, [mounted, liveActivity, clockDate, locale]);

  useEffect(() => {
    return () => {
      if (baseTitleRef.current !== null) document.title = baseTitleRef.current;
    };
  }, []);

  const requestWebNotificationPermission = async (): Promise<NotificationPermissionState> => {
    if (typeof Notification === 'undefined') {
      setPermissionStatus('unsupported');
      return 'unsupported';
    }
    if (Notification.permission === 'granted') {
      setPermissionStatus('authorized');
      return 'authorized';
    }
    if (Notification.permission === 'denied') {
      setPermissionStatus('denied');
      return 'denied';
    }
    try {
      const perm = await Notification.requestPermission();
      const mapped: NotificationPermissionState =
        perm === 'granted' ? 'authorized' : perm === 'denied' ? 'denied' : 'notDetermined';
      setPermissionStatus(mapped);
      return mapped;
    } catch {
      return permissionStatus;
    }
  };

  const startLiveActivityForBus = (bus: Bus): string => {
    if (liveActivity?.bus.id === bus.id) return t(locale, 'notify.alsoLiveActivity');
    if (liveActivity !== null) return t(locale, 'notify.onlyNormalNotification');
    const dep = departureDateForCurrentServiceDay(bus.departure, clockDate);
    if (!dep || dep.getTime() <= clockDate.getTime()) {
      return t(locale, 'notify.liveActivityFailed');
    }
    setLiveActivity({
      bus,
      routeName: BUS_ROUTES[selectedRoute].rawValue,
      departureDateMs: dep.getTime(),
    });
    return t(locale, 'notify.liveActivityStarted');
  };

  const handleScheduleNotification = async (
    bus: Bus,
    minutesBefore: number,
    overrideLiveActivity?: boolean,
  ) => {
    await requestWebNotificationPermission();
    const calc = notificationDate(bus.departure, minutesBefore, clockDate);
    if (!calc) {
      onNotifyResult({ title: t(locale, 'notify.resultTitle'), message: t(locale, 'scheduleError.tooLate') });
      return;
    }

    const item: ScheduledBusNotification = {
      id: `bus_notification_${bus.id}`,
      busID: bus.id,
      originName: bus.originName,
      destinationName: bus.destinationName,
      stopSummary: bus.stopSummary,
      departure: bus.departure,
      routeName: BUS_ROUTES[selectedRoute].rawValue,
      departureDateMs: calc.departureDate.getTime(),
      notificationDateMs: calc.notificationDate.getTime(),
      minutesBefore,
    };

    setScheduledNotifications((prev) =>
      [...prev.filter((existing) => existing.busID !== bus.id), item].sort(
        (a, b) => a.notificationDateMs - b.notificationDateMs,
      ),
    );

    const shouldLA = overrideLiveActivity ?? prefersLiveActivity;
    const laMessage = shouldLA ? startLiveActivityForBus(bus) : '';
    const busDesc = t(locale, 'notify.busDescription', bus.departure, bus.stopSummary);
    const notifDesc = t(
      locale,
      'notify.minutesBefore',
      minutesBefore,
      formatNotificationDate(calc.notificationDate, locale),
    );
    onCloseSheet();
    onNotifyResult({
      title: t(locale, 'notify.resultTitle'),
      message: t(locale, 'notify.scheduledMessage', busDesc, notifDesc, laMessage),
    });
  };

  return {
    scheduledNotifications,
    scheduledBusIds,
    permissionStatus,
    liveActivity,
    pushBanner,
    setScheduledNotifications,
    setPermissionStatus,
    setLiveActivity,
    setPushBanner,
    requestWebNotificationPermission,
    startLiveActivityForBus,
    handleScheduleNotification,
  };
}
