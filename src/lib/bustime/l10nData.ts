// Auto-generated from /Users/Rhara/CreateApp/BusTimeApp/BusTimeApp/Localization/Localizable.xcstrings
export type BusLocale = 'ja' | 'en' | 'zh-Hans';
export type L10nValue = string | { one: string; other: string };

export const L10N_STRINGS: Record<string, Record<BusLocale, L10nValue>> = {
  "busNote.shopping": {
    "ja": "お買い物便",
    "en": "Shopping service",
    "zh-Hans": "购物班次"
  },
  "busNote.viaStation": {
    "ja": "海浜幕張駅経由",
    "en": "Via 海浜幕張駅",
    "zh-Hans": "经由海浜幕張駅"
  },
  "busNote.viaYokado": {
    "ja": "ヨーカドー経由",
    "en": "Via ヨーカドー前",
    "zh-Hans": "经由ヨーカドー前"
  },
  "common.close": {
    "ja": "閉じる",
    "en": "Close",
    "zh-Hans": "关闭"
  },
  "common.done": {
    "ja": "完了",
    "en": "Done",
    "zh-Hans": "完成"
  },
  "common.ok": {
    "ja": "OK",
    "en": "OK",
    "zh-Hans": "好"
  },
  "countdown.departed": {
    "ja": "出発済み",
    "en": "Departed",
    "zh-Hans": "已出发"
  },
  "countdown.hours": {
    "ja": "あと%d時間",
    "en": "%d hr left",
    "zh-Hans": "还有%d小时"
  },
  "countdown.hoursMinutes": {
    "ja": "あと%1$d時間%2$d分",
    "en": "%1$d hr %2$d min left",
    "zh-Hans": "还有%1$d小时%2$d分钟"
  },
  "countdown.leavingSoon": {
    "ja": "まもなく出発",
    "en": "Leaving soon",
    "zh-Hans": "即将出发"
  },
  "countdown.minutes": {
    "ja": "あと%d分",
    "en": "%d min left",
    "zh-Hans": "还有%d分钟"
  },
  "holiday.message": {
    "ja": "本日は%@のため運休です。",
    "en": "There is no service today (%@).",
    "zh-Hans": "今日因%@停运。"
  },
  "holiday.publicHoliday": {
    "ja": "祝日",
    "en": "a public holiday",
    "zh-Hans": "节假日"
  },
  "holiday.scheduleSuspension": {
    "ja": "運行ダイヤの設定",
    "en": "a scheduled suspension",
    "zh-Hans": "运行时刻表设置"
  },
  "holiday.serviceDayNotice": {
    "ja": "本日は%@のため運休です。以下は平日ダイヤの時刻です。",
    "en": "There is no service today (%@). The times below are from the weekday timetable.",
    "zh-Hans": "今日因%@停运。以下为工作日时刻表。"
  },
  "holiday.weekend": {
    "ja": "土日",
    "en": "the weekend",
    "zh-Hans": "周末"
  },
  "home.brandName": {
    "ja": "コロンブスシティ",
    "en": "コロンブスシティ",
    "zh-Hans": "コロンブスシティ"
  },
  "home.notificationsButton": {
    "ja": "設定した通知を確認",
    "en": "Check scheduled alerts",
    "zh-Hans": "查看已设置的提醒"
  },
  "home.serviceName": {
    "ja": "バス時刻表",
    "en": "Bus timetable",
    "zh-Hans": "公交时刻表"
  },
  "home.settingsButton": {
    "ja": "設定を開く",
    "en": "Open settings",
    "zh-Hans": "打开设置"
  },
  "home.tutorialButton": {
    "ja": "使い方を開く",
    "en": "Open the guide",
    "zh-Hans": "打开使用说明"
  },
  "liveActivity.alreadyDeparted": {
    "ja": "この便はすでに出発しています。別の便を選んでください。",
    "en": "This service has already departed. Please choose another one.",
    "zh-Hans": "该班次已经出发。请选择其他班次。"
  },
  "liveActivity.alreadyShowing": {
    "ja": "この便はすでにLive Activityで表示中です。",
    "en": "This service is already showing as a Live Activity.",
    "zh-Hans": "该班次已在实时活动中显示。"
  },
  "liveActivity.errorTitle": {
    "ja": "Live Activityエラー",
    "en": "Live Activity error",
    "zh-Hans": "实时活动错误"
  },
  "liveActivity.genericError": {
    "ja": "Live Activityでエラーが発生しました。",
    "en": "A Live Activity error occurred.",
    "zh-Hans": "实时活动发生错误。"
  },
  "liveActivity.noDepartureTime": {
    "ja": "出発時刻を確認できないため、Live Activityを開始できません。",
    "en": "The departure time could not be confirmed, so the Live Activity cannot start.",
    "zh-Hans": "无法确认出发时间，因此无法启动实时活动。"
  },
  "liveActivity.notPermitted": {
    "ja": "Live Activityを開始できません。iPhoneの設定で、BusTimeのLive Activityを許可してください。",
    "en": "Live Activities cannot start. Please allow Live Activities for BusTime in iPhone Settings.",
    "zh-Hans": "无法启动实时活动。请在 iPhone 设置中允许 BusTime 使用实时活动。"
  },
  "liveActivity.openSettings": {
    "ja": "設定を確認",
    "en": "Check settings",
    "zh-Hans": "查看设置"
  },
  "liveActivity.otherBusShowing": {
    "ja": "別の便のLive Activityを表示中です。先に「設定した通知」から表示を終了してください。",
    "en": "A Live Activity for another service is showing. Please end it from “Scheduled alerts” first.",
    "zh-Hans": "正在显示其他班次的实时活动。请先从“已设置的提醒”结束显示。"
  },
  "liveActivity.startFailed": {
    "ja": "Live Activityを開始できませんでした。iPhoneの設定を確認して、もう一度お試しください。",
    "en": "The Live Activity could not start. Please check iPhone Settings and try again.",
    "zh-Hans": "无法启动实时活动。请检查 iPhone 设置后重试。"
  },
  "manage.cancelOne": {
    "ja": "この通知を解除",
    "en": "Cancel this alert",
    "zh-Hans": "取消该提醒"
  },
  "manage.clearAll": {
    "ja": "すべて解除",
    "en": "Clear all",
    "zh-Hans": "全部取消"
  },
  "manage.empty": {
    "ja": "設定されている通知はありません。",
    "en": "No alerts are set.",
    "zh-Hans": "没有已设置的提醒。"
  },
  "manage.endLiveActivity": {
    "ja": "Live Activityを終了",
    "en": "End Live Activity",
    "zh-Hans": "结束实时活动"
  },
  "manage.liveActivityShowing": {
    "ja": "ロック画面にバスの出発時間を表示しています。",
    "en": "The departure time is showing on the Lock Screen.",
    "zh-Hans": "正在锁定屏幕上显示巴士出发时间。"
  },
  "manage.noLiveActivity": {
    "ja": "表示中のLive Activityはありません。便を選ぶと開始できます。",
    "en": "No Live Activity is showing. Choose a service to start one.",
    "zh-Hans": "当前没有显示实时活动。选择班次即可开始。"
  },
  "manage.notificationRow": {
    "ja": "通知：%@",
    "en": "Alert: %@",
    "zh-Hans": "提醒：%@"
  },
  "manage.openNotificationSettings": {
    "ja": "通知の設定を開く",
    "en": "Open notification settings",
    "zh-Hans": "打开通知设置"
  },
  "manage.permissionMessage": {
    "ja": "通常の通知を受け取るには、iPhoneの通知許可が必要です。",
    "en": "You need to allow notifications in iPhone Settings to receive standard alerts.",
    "zh-Hans": "要接收普通提醒，需要在 iPhone 设置中允许通知。"
  },
  "manage.standardSection": {
    "ja": "通常の通知",
    "en": "Standard alerts",
    "zh-Hans": "普通提醒"
  },
  "manage.title": {
    "ja": "設定した通知",
    "en": "Scheduled alerts",
    "zh-Hans": "已设置的提醒"
  },
  "notify.alsoLiveActivity": {
    "ja": "\nLive Activityも表示中です。",
    "en": "\nA Live Activity is also showing.",
    "zh-Hans": "\n同时正在显示实时活动。"
  },
  "notify.busDescription": {
    "ja": "%1$@発｜%2$@",
    "en": "%1$@ dep. | %2$@",
    "zh-Hans": "%1$@出发｜%2$@"
  },
  "notify.dateFormat": {
    "ja": "MdEjmm",
    "en": "MMMdEjmm",
    "zh-Hans": "MdEjmm"
  },
  "notify.liveActivityFailed": {
    "ja": "\n通常通知は設定されましたが、Live Activityは開始できませんでした。",
    "en": "\nThe standard alert was set, but the Live Activity could not start.",
    "zh-Hans": "\n已设置普通提醒，但无法启动实时活动。"
  },
  "notify.liveActivityStarted": {
    "ja": "\nLive Activityも開始しました。",
    "en": "\nA Live Activity has also started.",
    "zh-Hans": "\n同时已启动实时活动。"
  },
  "notify.minutesBefore": {
    "ja": "%1$lld分前（%2$@）",
    "en": "%1$lld min before (%2$@)",
    "zh-Hans": "提前%1$lld分钟（%2$@）"
  },
  "notify.onlyNormalNotification": {
    "ja": "\n別の便をLive Activityで表示中のため、通常通知だけを設定しました。",
    "en": "\nA Live Activity for another service is showing, so only the standard alert was set.",
    "zh-Hans": "\n因正在显示其他班次的实时活动，仅设置了普通提醒。"
  },
  "notify.pushBody": {
    "ja": "%1$@が、あと%2$lld分で出発します。\n※時刻表の予定です。遅延・運休は反映されません。",
    "en": "%1$@ departs in %2$lld minutes.\n* Based on the published timetable. Delays and cancellations are not reflected.",
    "zh-Hans": "%1$@将在%2$lld分钟后出发。\n※以时刻表为准，不反映延误和停运。"
  },
  "notify.pushTitle": {
    "ja": "バスの時間をお知らせします",
    "en": "Your bus is coming",
    "zh-Hans": "为您提醒巴士时间"
  },
  "notify.resultTitle": {
    "ja": "通知設定",
    "en": "Alert",
    "zh-Hans": "提醒设置"
  },
  "notify.scheduledMessage": {
    "ja": "通知を設定しました。\n\n%1$@\n%2$@にお知らせします。%3$@\n\n※時刻表の予定です。遅延・運休は反映されません。",
    "en": "The alert is set.\n\n%1$@\nYou will be notified %2$@.%3$@\n\n* Based on the published timetable. Delays and cancellations are not reflected.",
    "zh-Hans": "已设置提醒。\n\n%1$@\n将于%2$@通知您。%3$@\n\n※以时刻表为准，不反映延误和停运。"
  },
  "notify.unavailableOtherDay": {
    "ja": "他の平日の時刻のため、通知は運行当日に設定してください",
    "en": "These are times for another weekday. Please set the alert on the day of travel.",
    "zh-Hans": "这是其他工作日的时刻，请在乘车当天设置提醒。"
  },
  "notify.unavailableOtherServiceDay": {
    "ja": "別の運行日の時刻のため、通知は運行当日に設定してください",
    "en": "These are times for another service day. Set the alert on the day of travel.",
    "zh-Hans": "这是其他运行日的时刻，请在乘车当天设置提醒。"
  },
  "notify.unavailableSuspended": {
    "ja": "運休日のため通知は設定できません。平日になると設定できます",
    "en": "No service today, so alerts cannot be set. You can set them on a weekday.",
    "zh-Hans": "今日停运，无法设置提醒。工作日可以设置。"
  },
  "options.allowInSettings": {
    "ja": "iPhoneの設定で通知を許可する",
    "en": "Allow notifications in iPhone Settings",
    "zh-Hans": "在 iPhone 设置中允许通知"
  },
  "options.autoStartDescription": {
    "ja": "通常の通知を設定すると、Live Activityも自動で開始します。下のボタンから始める場合は5分前通知も一緒に設定します。",
    "en": "Setting a standard alert also starts a Live Activity. Using the button below also sets a 5-minute alert.",
    "zh-Hans": "设置普通提醒时会自动启动实时活动。通过下方按钮启动时会同时设置提前5分钟的提醒。"
  },
  "options.autoStartOff": {
    "ja": "アプリの設定で自動表示がオフです。必要なときは下のボタンから開始できます。",
    "en": "Automatic display is off in the app settings. You can start it with the button below.",
    "zh-Hans": "已在应用设置中关闭自动显示。需要时可通过下方按钮启动。"
  },
  "options.currentSetting": {
    "ja": "現在の設定：%@",
    "en": "Current setting: %@",
    "zh-Hans": "当前设置：%@"
  },
  "options.endThisDisplay": {
    "ja": "この便の表示を終了",
    "en": "End display for this service",
    "zh-Hans": "结束该班次的显示"
  },
  "options.existingAlertKept": {
    "ja": "設定済みの%lld分前通知も、そのまま届きます。",
    "en": "Your existing %lld-minute alert will still arrive.",
    "zh-Hans": "已设置的提前%lld分钟提醒仍会送达。"
  },
  "options.intermediateStops": {
    "ja": "途中停車：%@",
    "en": "Stops at: %@",
    "zh-Hans": "途经站点：%@"
  },
  "options.liveActivityDescription": {
    "ja": "ロック画面やDynamic Islandで、出発までの時間を確認できます。",
    "en": "See the time until departure on the Lock Screen and Dynamic Island.",
    "zh-Hans": "可在锁定屏幕和灵动岛上查看距离出发的时间。"
  },
  "options.liveActivityUnavailable": {
    "ja": "この端末では利用できないか、iPhoneの設定でLive Activityがオフになっています。",
    "en": "Not available on this device, or Live Activities are turned off in iPhone Settings.",
    "zh-Hans": "本设备不支持，或已在 iPhone 设置中关闭实时活动。"
  },
  "options.minutesBefore": {
    "ja": "%lld分前に通知",
    "en": "%lld min before",
    "zh-Hans": "提前%lld分钟提醒"
  },
  "options.notAvailable": {
    "ja": "この便では設定できません",
    "en": "Not available for this service",
    "zh-Hans": "该班次无法设置"
  },
  "options.notPermitted": {
    "ja": "通知が許可されていません。",
    "en": "Notifications are not allowed.",
    "zh-Hans": "未允许通知。"
  },
  "options.notificationTime": {
    "ja": "通知時刻：%@",
    "en": "Alert time: %@",
    "zh-Hans": "提醒时间：%@"
  },
  "options.onlyOnePerBus": {
    "ja": "同じ便の通知は1件だけ設定できます。選び直すと通知時刻が変更されます。",
    "en": "Only one alert can be set per service. Choosing again changes the alert time.",
    "zh-Hans": "同一班次只能设置一个提醒。重新选择将更改提醒时间。"
  },
  "options.otherBusShowing": {
    "ja": "別の便をLive Activityで表示中です。先に管理画面から終了してください。",
    "en": "A Live Activity for another service is showing. Please end it from the management screen first.",
    "zh-Hans": "正在显示其他班次的实时活动。请先在管理界面结束。"
  },
  "options.standardSection": {
    "ja": "通常の通知",
    "en": "Standard alert",
    "zh-Hans": "普通提醒"
  },
  "options.startKeepingAlert": {
    "ja": "Live Activityを開始（通知は継続）",
    "en": "Start Live Activity (keep the alert)",
    "zh-Hans": "启动实时活动（保留提醒）"
  },
  "options.startWithAlert": {
    "ja": "5分前通知とLive Activityを開始",
    "en": "Start a 5-minute alert and Live Activity",
    "zh-Hans": "设置提前5分钟提醒并启动实时活动"
  },
  "options.targetSection": {
    "ja": "対象のバス",
    "en": "Selected service",
    "zh-Hans": "所选班次"
  },
  "options.timetableCaveat": {
    "ja": "この通知は時刻表の予定時刻を基準にしています。遅延や運休は自動では反映されません。",
    "en": "This alert is based on the published timetable. Delays and cancellations are not reflected automatically.",
    "zh-Hans": "该提醒以时刻表的预定时间为准，不会自动反映延误和停运。"
  },
  "options.title": {
    "ja": "この便をお知らせ",
    "en": "Alert for this service",
    "zh-Hans": "为该班次提醒"
  },
  "permission.authorized": {
    "ja": "通知は許可されています",
    "en": "Notifications are allowed",
    "zh-Hans": "已允许通知"
  },
  "permission.denied": {
    "ja": "通知が許可されていません",
    "en": "Notifications are not allowed",
    "zh-Hans": "未允许通知"
  },
  "permission.notDetermined": {
    "ja": "まだ確認していません",
    "en": "Not asked yet",
    "zh-Hans": "尚未确认"
  },
  "remaining.departed": {
    "ja": "出発済み",
    "en": "Departed",
    "zh-Hans": "已出发"
  },
  "remaining.hours": {
    "ja": "%lld時間",
    "en": "%lld hr",
    "zh-Hans": "%lld小时"
  },
  "remaining.hoursMinutes": {
    "ja": "%1$lld時間%2$lld分",
    "en": "%1$lld hr %2$lld min",
    "zh-Hans": "%1$lld小时%2$lld分钟"
  },
  "remaining.lessThanMinute": {
    "ja": "1分未満",
    "en": "Under 1 min",
    "zh-Hans": "不到1分钟"
  },
  "remaining.minutes": {
    "ja": "%lld分",
    "en": "%lld min",
    "zh-Hans": "%lld分钟"
  },
  "result.a11yCalculating": {
    "ja": "残り時間を計算中",
    "en": "Calculating the time remaining",
    "zh-Hans": "正在计算剩余时间"
  },
  "result.a11yDeparted": {
    "ja": "この便は出発済みです",
    "en": "This service has departed",
    "zh-Hans": "该班次已出发"
  },
  "result.a11yHours": {
    "ja": "あと%lld時間で出発します",
    "en": {
      "one": "Departing in %lld hour",
      "other": "Departing in %lld hours"
    },
    "zh-Hans": "%lld小时后出发"
  },
  "result.a11yHoursMinutes": {
    "ja": "あと%1$lld時間%2$lld分で出発します",
    "en": "Departing in %1$#@arg1@ %2$#@arg2@",
    "zh-Hans": "%1$lld小时%2$lld分钟后出发"
  },
  "result.a11yLeavingSoon": {
    "ja": "まもなく出発します",
    "en": "Leaving soon",
    "zh-Hans": "即将出发"
  },
  "result.a11yMinutes": {
    "ja": "あと%lld分で出発します",
    "en": {
      "one": "Departing in %lld minute",
      "other": "Departing in %lld minutes"
    },
    "zh-Hans": "%lld分钟后出发"
  },
  "result.a11yScheduledDeparture": {
    "ja": "%1$@、%2$@発です",
    "en": "%1$@, departing at %2$@",
    "zh-Hans": "%1$@，%2$@出发"
  },
  "result.a11yTimeRow": {
    "ja": "%1$@発、%2$@着",
    "en": "Departs %1$@, arrives %2$@",
    "zh-Hans": "%1$@出发，%2$@到达"
  },
  "result.arrivalSuffix": {
    "ja": "着",
    "en": "arr.",
    "zh-Hans": "到达"
  },
  "result.calculating": {
    "ja": "計算中",
    "en": "Calculating",
    "zh-Hans": "计算中"
  },
  "result.departed": {
    "ja": "出発済み",
    "en": "Departed",
    "zh-Hans": "已出发"
  },
  "result.departureSuffix": {
    "ja": "発",
    "en": "dep.",
    "zh-Hans": "出发"
  },
  "result.earlierTitle": {
    "ja": "ひとつ前の便",
    "en": "Earlier service",
    "zh-Hans": "更早的班次"
  },
  "result.emptyMessage": {
    "ja": "行き先または時刻を変えて検索してください",
    "en": "Change the destination or the time",
    "zh-Hans": "请更改目的地或时间"
  },
  "result.emptyTitle": {
    "ja": "条件に合うバスがありません",
    "en": "No services match",
    "zh-Hans": "没有符合条件的班次"
  },
  "result.failedTitle": {
    "ja": "読み込みできませんでした",
    "en": "Could not load",
    "zh-Hans": "无法加载"
  },
  "result.followingTitle": {
    "ja": "このあとの便",
    "en": "Later services",
    "zh-Hans": "之后的班次"
  },
  "result.footer": {
    "ja": "平日のみ運行・時刻表は現地の案内を優先してください",
    "en": "Weekdays only. Please follow the notices at the stop.",
    "zh-Hans": "仅工作日运行。请以现场公告为准。"
  },
  "result.leavingSoon": {
    "ja": "まもなく出発",
    "en": "Leaving soon",
    "zh-Hans": "即将出发"
  },
  "result.nextBus": {
    "ja": "つぎのバス",
    "en": "Next bus",
    "zh-Hans": "下一班车"
  },
  "result.notify": {
    "ja": "この便を通知する",
    "en": "Notify me for this service",
    "zh-Hans": "提醒我这班车"
  },
  "result.notifyHint": {
    "ja": "出発前に通知する方法を選びます",
    "en": "Choose how to be alerted before departure",
    "zh-Hans": "选择出发前的提醒方式"
  },
  "result.notifyScheduled": {
    "ja": "通知を設定済み",
    "en": "Alert set",
    "zh-Hans": "已设置提醒"
  },
  "result.notifyScheduledHint": {
    "ja": "通知の内容を変更できます",
    "en": "You can change the alert",
    "zh-Hans": "可以更改提醒内容"
  },
  "result.remainingPrefix": {
    "ja": "あと",
    "en": "in",
    "zh-Hans": "还有"
  },
  "result.rowHintCannotNotify": {
    "ja": "この便には通知を設定できません",
    "en": "You cannot set an alert for this service",
    "zh-Hans": "无法为该班次设置提醒"
  },
  "result.rowLabel": {
    "ja": "%1$@発 %2$@着",
    "en": "Departs %1$@, arrives %2$@",
    "zh-Hans": "%1$@出发，%2$@到达"
  },
  "result.rowLabelScheduled": {
    "ja": "、通知設定済み",
    "en": ", alert set",
    "zh-Hans": "，已设置提醒"
  },
  "result.serviceNoticeTitle": {
    "ja": "運行のお知らせ",
    "en": "Service notice",
    "zh-Hans": "运行通知"
  },
  "result.unitHour": {
    "ja": "時間",
    "en": "hr",
    "zh-Hans": "小时"
  },
  "result.unitMinute": {
    "ja": "分",
    "en": "min",
    "zh-Hans": "分钟"
  },
  "result.weekdayService": {
    "ja": "平日ダイヤの便",
    "en": "Weekday timetable",
    "zh-Hans": "工作日时刻表班次"
  },
  "route.adjustedForLocation": {
    "ja": "現在地に合わせました：%1$@ → %2$@",
    "en": "Updated for your location: %1$@ → %2$@",
    "zh-Hans": "已根据当前位置调整：%1$@ → %2$@"
  },
  "route.allServicesEnded": {
    "ja": "本日のバスはすべて終了しました",
    "en": "All services have finished for today",
    "zh-Hans": "今日所有班次均已结束"
  },
  "route.decisionAutomatic": {
    "ja": "現在地から自動で選びました",
    "en": "Chosen from your location",
    "zh-Hans": "已根据当前位置选择"
  },
  "route.decisionManual": {
    "ja": "自分で選んだ経路です",
    "en": "You chose this route",
    "zh-Hans": "这是您选择的路线"
  },
  "route.decisionTimeOfDay": {
    "ja": "時間帯と前回の行き先から選びました",
    "en": "Chosen from the time of day and your last destination",
    "zh-Hans": "已根据时段和上次的目的地选择"
  },
  "route.destinationLabel": {
    "ja": "目的地",
    "en": "To",
    "zh-Hans": "目的地"
  },
  "route.guidanceDefault": {
    "ja": "選択した出発地から目的地まで運行します",
    "en": "Runs from the selected origin to the destination",
    "zh-Hans": "从所选出发地开往目的地"
  },
  "route.guidanceToYokado": {
    "ja": "海浜幕張駅を経由してヨーカドー前へ向かいます",
    "en": "Runs to ヨーカドー前 via 海浜幕張駅",
    "zh-Hans": "经由海浜幕張駅前往ヨーカドー前"
  },
  "route.guidanceViaYokado": {
    "ja": "便によってヨーカドー前を経由します",
    "en": "Some services stop at ヨーカドー前",
    "zh-Hans": "部分班次经停ヨーカドー前"
  },
  "route.locationPermissionDenied": {
    "ja": "現在地を使うには、iPhoneの設定で位置情報を許可してください。",
    "en": "Allow location access in iPhone Settings to use your current location.",
    "zh-Hans": "要使用当前位置，请在 iPhone 设置中允许位置访问。"
  },
  "route.menuHint": {
    "ja": "変更するには二回タップします",
    "en": "Double tap to change",
    "zh-Hans": "轻点两下即可更改"
  },
  "route.nearbyDepartureEnded": {
    "ja": "現在地付近から出発する本日の便は終了しました",
    "en": "Today's services from near you have finished",
    "zh-Hans": "今日从您附近出发的班次已结束"
  },
  "route.openLocationSettings": {
    "ja": "位置情報の設定を開く",
    "en": "Open Location Settings",
    "zh-Hans": "打开位置设置"
  },
  "route.originLabel": {
    "ja": "出発地",
    "en": "From",
    "zh-Hans": "出发地"
  },
  "route.stopAccessibility": {
    "ja": "%1$@、%2$@",
    "en": "%1$@, %2$@",
    "zh-Hans": "%1$@，%2$@"
  },
  "route.swapHintAvailable": {
    "ja": "入れ替えます",
    "en": "Swaps them",
    "zh-Hans": "进行交换"
  },
  "route.swapHintUnavailable": {
    "ja": "逆向きの便は本日終了しているため使えません",
    "en": "There is no return service left today",
    "zh-Hans": "反方向班次今日已结束"
  },
  "route.swapLabel": {
    "ja": "出発地と目的地を入れ替える",
    "en": "Swap origin and destination",
    "zh-Hans": "交换出发地和目的地"
  },
  "route.useCurrentLocation": {
    "ja": "現在地に合わせる",
    "en": "Use current location",
    "zh-Hans": "使用当前位置"
  },
  "route.yokadoDepartureEnded": {
    "ja": "ヨーカドー前から出発する本日の便は終了しました",
    "en": "Today's services from ヨーカドー前 have finished",
    "zh-Hans": "今日从ヨーカドー前出发的班次已结束"
  },
  "route.yokadoRemoved": {
    "ja": "ヨーカドー前へ向かう本日の便は終了したため、候補から外しました",
    "en": "Today's services to ヨーカドー前 have finished, so it was removed from the choices",
    "zh-Hans": "今日前往ヨーカドー前的班次已结束，已从候选中移除"
  },
  "scheduleError.noDeparture": {
    "ja": "バスの出発時刻を確認できませんでした。別の便を選んでください。",
    "en": "The departure time could not be confirmed. Please choose another service.",
    "zh-Hans": "无法确认巴士出发时间。请选择其他班次。"
  },
  "scheduleError.notPermitted": {
    "ja": "通知が許可されていません。iPhoneの設定で「BusTime」の通知をオンにしてください。",
    "en": "Notifications are not allowed. Please turn on notifications for “BusTime” in iPhone Settings.",
    "zh-Hans": "未允许通知。请在 iPhone 设置中开启“BusTime”的通知。"
  },
  "scheduleError.tooLate": {
    "ja": "この便は通知時刻がすでに過ぎています。もう少し先の便を選んでください。",
    "en": "The alert time for this service has already passed. Please choose a later service.",
    "zh-Hans": "该班次的提醒时间已过。请选择更晚的班次。"
  },
  "scheduleError.unknown": {
    "ja": "通知を設定できませんでした。もう一度お試しください。",
    "en": "The alert could not be set. Please try again.",
    "zh-Hans": "无法设置提醒。请重试。"
  },
  "search.adjustedToCurrentTime": {
    "ja": "過去の指定時刻を現在時刻に合わせました",
    "en": "The past requested time was adjusted to the current time.",
    "zh-Hans": "过去的指定时间已调整为当前时间。"
  },
  "search.criteriaArrival": {
    "ja": "%1$@ → %2$@｜%3$@までに到着",
    "en": "%1$@ → %2$@ | arriving by %3$@",
    "zh-Hans": "%1$@ → %2$@｜%3$@前到达"
  },
  "search.criteriaDeparture": {
    "ja": "%1$@ → %2$@｜%3$@以降に出発",
    "en": "%1$@ → %2$@ | departing after %3$@",
    "zh-Hans": "%1$@ → %2$@｜%3$@后出发"
  },
  "search.criteriaInitial": {
    "ja": "検索条件: まだ検索されていません",
    "en": "Search: not run yet",
    "zh-Hans": "搜索条件：尚未搜索"
  },
  "search.noResults": {
    "ja": "条件に合う便がありません。時刻または目的地を変更してください",
    "en": "No services match. Change the time or the destination.",
    "zh-Hans": "没有符合条件的班次。请更改时间或目的地。"
  },
  "search.reasonArrival": {
    "ja": "%@到着・希望時刻までに到着",
    "en": "Arrives %@, within your target time",
    "zh-Hans": "%@到达，在期望时间之内"
  },
  "search.reasonDeparture": {
    "ja": "%@出発・指定時刻以降",
    "en": "Departs %@, after the time you set",
    "zh-Hans": "%@出发，在指定时间之后"
  },
  "search.resultCount": {
    "ja": "%1$lld便・%2$@",
    "en": {
      "one": "%1$lld service · %2$@",
      "other": "%1$lld services · %2$@"
    },
    "zh-Hans": "%1$lld个班次 · %2$@"
  },
  "search.resultCountSuspended": {
    "ja": "平日ダイヤの%lld便・本日は運休",
    "en": {
      "one": "%lld weekday service · no service today",
      "other": "%lld weekday services · no service today"
    },
    "zh-Hans": "工作日时刻的%lld个班次 · 今日停运"
  },
  "search.resultInitial": {
    "ja": "出発地・目的地と時刻を選んでください",
    "en": "Choose the stops and the time",
    "zh-Hans": "请选择站点和时间"
  },
  "search.timetableLoadFailed": {
    "ja": "選択された路線の時刻表を読み込めませんでした。",
    "en": "Could not load the timetable for the selected route.",
    "zh-Hans": "无法加载所选路线的时刻表。"
  },
  "settings.appearanceAutomatic": {
    "ja": "時刻に合わせる",
    "en": "Follow time of day",
    "zh-Hans": "跟随时间"
  },
  "settings.appearanceDark": {
    "ja": "ダーク",
    "en": "Dark",
    "zh-Hans": "深色"
  },
  "settings.appearanceDescription": {
    "ja": "朝は明るい空、夕方は夕焼け、夜は星空へと背景がゆっくり変化します。太陽と月の位置も現在時刻に合わせて動きます。",
    "en": "The background shifts slowly from a bright morning sky to sunset and then a starry night. The sun and moon move with the current time too.",
    "zh-Hans": "背景会从明亮的清晨天空缓缓变为晚霞，再变为星空。太阳和月亮的位置也随当前时间移动。"
  },
  "settings.appearanceLight": {
    "ja": "ライト",
    "en": "Light",
    "zh-Hans": "浅色"
  },
  "settings.appearanceMode": {
    "ja": "表示モード",
    "en": "Display mode",
    "zh-Hans": "显示模式"
  },
  "settings.appearanceSection": {
    "ja": "画面の色",
    "en": "Appearance",
    "zh-Hans": "界面颜色"
  },
  "settings.appearanceSystem": {
    "ja": "システム設定",
    "en": "System setting",
    "zh-Hans": "系统设置"
  },
  "settings.appearanceTitle": {
    "ja": "時刻に合わせて変わります",
    "en": "Changes with the time of day",
    "zh-Hans": "随时间变化"
  },
  "settings.cardOpacityDense": {
    "ja": "こい",
    "en": "Dense",
    "zh-Hans": "浓"
  },
  "settings.cardOpacityDescription": {
    "ja": "背景の風景がどれだけ透けるかを選べます。",
    "en": "Choose how much of the background shows through.",
    "zh-Hans": "可以选择背景景色的透出程度。"
  },
  "settings.cardOpacityLight": {
    "ja": "うすい",
    "en": "Light",
    "zh-Hans": "浅"
  },
  "settings.cardOpacityNotice": {
    "ja": "時刻表のように文字が詰まった画面は、ここより少し濃く表示されます",
    "en": "Dense screens such as the timetable are shown a little darker than this",
    "zh-Hans": "像时刻表这样文字密集的界面会比此处稍浓一些"
  },
  "settings.cardOpacitySection": {
    "ja": "カードの濃さ",
    "en": "Card opacity",
    "zh-Hans": "卡片浓度"
  },
  "settings.legalSection": {
    "ja": "プライバシー・利用規約",
    "en": "Privacy & Terms",
    "zh-Hans": "隐私与条款"
  },
  "settings.legalWebsiteNotice": {
    "ja": "ブラウザで開発者のWebサイトを開きます。本文は日本語で掲載しています。",
    "en": "Opens the developer’s website in your browser. Documents are available in Japanese.",
    "zh-Hans": "将在浏览器中打开开发者的网站。文档以日语提供。"
  },
  "settings.liveActivityAvailable": {
    "ja": "対応端末では最初からオンです。ここでいつでも変更できます。",
    "en": "On supported devices this is on by default. You can change it here at any time.",
    "zh-Hans": "在支持的设备上默认开启。可随时在此更改。"
  },
  "settings.liveActivityDescription": {
    "ja": "通常の通知と一緒に、ロック画面やDynamic Islandへ残り時間を表示します。",
    "en": "Shows the time remaining on the Lock Screen and Dynamic Island alongside the standard alert.",
    "zh-Hans": "在普通提醒之外，于锁定屏幕和灵动岛上显示剩余时间。"
  },
  "settings.liveActivityToggle": {
    "ja": "Live Activityを使う",
    "en": "Use Live Activities",
    "zh-Hans": "使用实时活动"
  },
  "settings.notificationsSection": {
    "ja": "バスのお知らせ",
    "en": "Bus alerts",
    "zh-Hans": "巴士提醒"
  },
  "settings.previewAccessibility": {
    "ja": "朝、昼、夕方、夜の背景の見本",
    "en": "Samples of the morning, midday, evening and night backgrounds",
    "zh-Hans": "早晨、白天、傍晚和夜晚的背景示例"
  },
  "settings.previewEvening": {
    "ja": "夕",
    "en": "Evening",
    "zh-Hans": "傍晚"
  },
  "settings.previewMorning": {
    "ja": "朝",
    "en": "Morning",
    "zh-Hans": "早晨"
  },
  "settings.previewNight": {
    "ja": "夜",
    "en": "Night",
    "zh-Hans": "夜晚"
  },
  "settings.previewNoon": {
    "ja": "昼",
    "en": "Midday",
    "zh-Hans": "白天"
  },
  "settings.privacyPolicy": {
    "ja": "プライバシーポリシー",
    "en": "Privacy Policy",
    "zh-Hans": "隐私政策"
  },
  "settings.termsOfUse": {
    "ja": "利用規約",
    "en": "Terms of Use",
    "zh-Hans": "使用条款"
  },
  "settings.title": {
    "ja": "設定",
    "en": "Settings",
    "zh-Hans": "设置"
  },
  "settings.weatherCached": {
    "ja": "現在は更新できないため、%@に取得した天気を表示しています。",
    "en": "Unable to refresh. Showing weather retrieved at %@.",
    "zh-Hans": "目前无法更新，正在显示%@获取的天气。"
  },
  "settings.weatherNotice": {
    "ja": "海浜幕張駅の周辺で雨が降っているときは、背景にも雨が降ります。天気の情報は Open-Meteo から取得しています。",
    "en": "When it is raining near 海浜幕張駅, rain appears in the background too. Weather data comes from Open-Meteo.",
    "zh-Hans": "当海浜幕張駅附近下雨时，背景中也会下雨。天气信息来自 Open-Meteo。"
  },
  "settings.weatherUnavailable": {
    "ja": "天気を取得できません。通信状態を確認すると自動で再試行します。",
    "en": "Weather is unavailable. The app will retry automatically when the connection improves.",
    "zh-Hans": "无法获取天气。网络恢复后应用会自动重试。"
  },
  "settings.weatherUpdated": {
    "ja": "天気は%@に更新しました",
    "en": "Weather updated at %@",
    "zh-Hans": "天气已于%@更新"
  },
  "shortcut.alertScheduled": {
    "ja": "%1$@の%2$@発の便に、%3$lld分前の通知を設定しました。",
    "en": "Alert set for the %2$@ bus on %1$@, %3$lld minutes before it leaves.",
    "zh-Hans": "已为%1$@ %2$@出发的班次设置提前%3$lld分钟的提醒。"
  },
  "shortcut.answer": {
    "ja": "%1$@は%2$@発、%3$@着です。%4$@。",
    "en": "The next %1$@ bus leaves at %2$@ and arrives at %3$@. %4$@.",
    "zh-Hans": "%1$@的下一班车%2$@出发，%3$@到达。%4$@。"
  },
  "shortcut.leadTimeFifteenMinutes": {
    "ja": "15分前",
    "en": "15 minutes before",
    "zh-Hans": "提前15分钟"
  },
  "shortcut.leadTimeFiveMinutes": {
    "ja": "5分前",
    "en": "5 minutes before",
    "zh-Hans": "提前5分钟"
  },
  "shortcut.leadTimeParameter": {
    "ja": "通知のタイミング",
    "en": "Alert timing",
    "zh-Hans": "提醒时间"
  },
  "shortcut.leadTimeTenMinutes": {
    "ja": "10分前",
    "en": "10 minutes before",
    "zh-Hans": "提前10分钟"
  },
  "shortcut.liveActivityParameter": {
    "ja": "Live Activityも開始",
    "en": "Also start a Live Activity",
    "zh-Hans": "同时启动实时活动"
  },
  "shortcut.nextBusDescription": {
    "ja": "次に出るバスの時刻と、出発までの時間を答えます。",
    "en": "Tells you when the next bus leaves and how long until then.",
    "zh-Hans": "告知下一班车的出发时刻和距出发的时间。"
  },
  "shortcut.nextBusTitle": {
    "ja": "次のバスを調べる",
    "en": "Check the next bus",
    "zh-Hans": "查询下一班车"
  },
  "shortcut.noBusToAlert": {
    "ja": "この経路には、今日これから通知を設定できる便がありません。",
    "en": "There is no bus left today on this route that an alert can be set for.",
    "zh-Hans": "今天该路线已没有可以设置提醒的班次。"
  },
  "shortcut.noResponse": {
    "ja": "アプリでの処理が完了しませんでした。アプリを開いて確認してください。",
    "en": "The app did not finish in time. Please open the app and check.",
    "zh-Hans": "应用未能及时完成处理。请打开应用确认。"
  },
  "shortcut.noService": {
    "ja": "次に出るバスが見つかりませんでした。",
    "en": "I could not find the next bus.",
    "zh-Hans": "未能找到下一班车。"
  },
  "shortcut.openRouteDescription": {
    "ja": "選んだ経路のホームをアプリで開きます。",
    "en": "Opens the app on the home screen for the route you choose.",
    "zh-Hans": "在应用中打开所选路线的主页。"
  },
  "shortcut.openRouteTitle": {
    "ja": "経路を指定して開く",
    "en": "Open a route",
    "zh-Hans": "打开指定路线"
  },
  "shortcut.phrase": {
    "ja": "%@で次のバス",
    "en": "Next bus in %@",
    "zh-Hans": "%@的下一班车"
  },
  "shortcut.routeAutoDescription": {
    "ja": "指定しないときは、アプリと同じ判断（自分で選んだ経路、なければ時間帯と前回の行き先）で決めます。",
    "en": "If left empty, the route is chosen the way the app does it: your own choice first, otherwise by time of day and your last destination.",
    "zh-Hans": "不指定时，将与应用采用相同的判断（优先使用您自己选择的路线，否则按时间段和上次的目的地决定）。"
  },
  "shortcut.routeMansionToStation": {
    "ja": "コロンブスシティ → 海浜幕張駅",
    "en": "コロンブスシティ → 海浜幕張駅",
    "zh-Hans": "コロンブスシティ → 海浜幕張駅"
  },
  "shortcut.routeMansionToYokado": {
    "ja": "コロンブスシティ → ヨーカドー前",
    "en": "コロンブスシティ → ヨーカドー前",
    "zh-Hans": "コロンブスシティ → ヨーカドー前"
  },
  "shortcut.routeParameter": {
    "ja": "経路",
    "en": "Route",
    "zh-Hans": "路线"
  },
  "shortcut.routeStationToMansion": {
    "ja": "海浜幕張駅 → コロンブスシティ",
    "en": "海浜幕張駅 → コロンブスシティ",
    "zh-Hans": "海浜幕張駅 → コロンブスシティ"
  },
  "shortcut.routeStationToYokado": {
    "ja": "海浜幕張駅 → ヨーカドー前",
    "en": "海浜幕張駅 → ヨーカドー前",
    "zh-Hans": "海浜幕張駅 → ヨーカドー前"
  },
  "shortcut.routeYokadoToMansion": {
    "ja": "ヨーカドー前 → コロンブスシティ",
    "en": "ヨーカドー前 → コロンブスシティ",
    "zh-Hans": "ヨーカドー前 → コロンブスシティ"
  },
  "shortcut.startAlertDescription": {
    "ja": "選んだ経路の次の便に通知を設定します。Live Activityも一緒に開始できます。",
    "en": "Sets an alert for the next bus on the route you choose. It can also start a Live Activity.",
    "zh-Hans": "为所选路线的下一班车设置提醒，也可以同时启动实时活动。"
  },
  "shortcut.startAlertTitle": {
    "ja": "次の便の通知を設定",
    "en": "Set an alert for the next bus",
    "zh-Hans": "为下一班车设置提醒"
  },
  "sync.bundledTimetable": {
    "ja": "同梱の時刻表を表示しています",
    "en": "Showing the bundled timetable",
    "zh-Hans": "正在显示应用内置时刻表"
  },
  "sync.failed": {
    "ja": "時刻表を更新できませんでした",
    "en": "Could not update the timetable",
    "zh-Hans": "无法更新时刻表"
  },
  "sync.lastUpdated": {
    "ja": "最終更新: %@",
    "en": "Last updated: %@",
    "zh-Hans": "最后更新：%@"
  },
  "sync.offline": {
    "ja": "オフライン",
    "en": "Offline",
    "zh-Hans": "离线"
  },
  "sync.refresh": {
    "ja": "時刻表を更新",
    "en": "Refresh timetable",
    "zh-Hans": "更新时刻表"
  },
  "sync.savedTimetable": {
    "ja": "保存済みの時刻表を表示しています",
    "en": "Showing the saved timetable",
    "zh-Hans": "正在显示已保存的时刻表"
  },
  "sync.stale": {
    "ja": "3日以上前の時刻表です。通信できる場所で更新してください。",
    "en": "This timetable is at least 3 days old. Update when connected.",
    "zh-Hans": "此时刻表至少已有3天未更新。请在联网时更新。"
  },
  "sync.updated": {
    "ja": "新しいダイヤに更新しました",
    "en": "The timetable has been updated",
    "zh-Hans": "时刻表已更新"
  },
  "sync.updating": {
    "ja": "時刻表を確認中…",
    "en": "Checking the timetable…",
    "zh-Hans": "正在检查时刻表…"
  },
  "tab.home": {
    "ja": "ホーム",
    "en": "Home",
    "zh-Hans": "首页"
  },
  "tab.homeAccessibility": {
    "ja": "ホームタブ",
    "en": "Home tab",
    "zh-Hans": "首页标签页"
  },
  "tab.timetable": {
    "ja": "時刻表",
    "en": "Timetable",
    "zh-Hans": "时刻表"
  },
  "tab.timetableAccessibility": {
    "ja": "時刻表タブ",
    "en": "Timetable tab",
    "zh-Hans": "时刻表标签页"
  },
  "timetable.cannotNotifyHint": {
    "ja": "運休日のため通知は設定できません",
    "en": "No service today, so alerts cannot be set",
    "zh-Hans": "今日停运，无法设置提醒"
  },
  "timetable.cellAccessibility": {
    "ja": "%1$@発、%2$@着",
    "en": "Departs %1$@, arrives %2$@",
    "zh-Hans": "%1$@出发，%2$@到达"
  },
  "timetable.cellDeparted": {
    "ja": "、出発済み",
    "en": ", departed",
    "zh-Hans": "，已出发"
  },
  "timetable.cellScheduled": {
    "ja": "、通知設定済み",
    "en": ", alert set",
    "zh-Hans": "，已设置提醒"
  },
  "timetable.emptyMessage": {
    "ja": "ホームタブで出発地と目的地を選び直してください",
    "en": "Choose the stops again on the Home tab",
    "zh-Hans": "请在首页标签页重新选择出发地和目的地"
  },
  "timetable.emptyTitle": {
    "ja": "時刻表がありません",
    "en": "No timetable",
    "zh-Hans": "没有时刻表"
  },
  "timetable.hourAccessibility": {
    "ja": "%lld時台",
    "en": "%lld o'clock",
    "zh-Hans": "%lld点时段"
  },
  "timetable.legendNote": {
    "ja": "点の付いた便はお買い物便や経由便です",
    "en": "A dot marks a shopping service or a service with a detour",
    "zh-Hans": "带点的班次为购物班次或经由班次"
  },
  "timetable.legendRecommendedMark": {
    "ja": "破線で囲まれた便は検索条件に合う便です",
    "en": "Services with a dashed outline match your search",
    "zh-Hans": "虚线框内的班次符合搜索条件"
  },
  "timetable.legendScheduled": {
    "ja": "色のついた時刻は通知を設定済みです",
    "en": "Coloured times have an alert set",
    "zh-Hans": "带颜色的时刻已设置提醒"
  },
  "timetable.legendScheduledMark": {
    "ja": "ベルの印が付いた時刻は通知を設定済みです",
    "en": "Times marked with a bell have an alert set",
    "zh-Hans": "带铃铛标记的时刻已设置提醒"
  },
  "timetable.notificationHintTitle": {
    "ja": "時刻をタップすると通知できます",
    "en": "Tap a time to set an alert",
    "zh-Hans": "轻点时刻即可设置提醒"
  },
  "timetable.routeHint": {
    "ja": "経路はホームで変更できます",
    "en": "Change the route on Home",
    "zh-Hans": "可在首页更改路线"
  },
  "timetable.serviceCount": {
    "ja": "%lld便",
    "en": {
      "one": "%lld service",
      "other": "%lld services"
    },
    "zh-Hans": "%lld个班次"
  },
  "timetable.serviceNoticeTitle": {
    "ja": "本日の運行",
    "en": "Today's service",
    "zh-Hans": "今日运行"
  },
  "timetable.title": {
    "ja": "時刻表",
    "en": "Timetable",
    "zh-Hans": "时刻表"
  },
  "tutorial.closeAccessibility": {
    "ja": "使い方を閉じる",
    "en": "Close the guide",
    "zh-Hans": "关闭使用说明"
  },
  "tutorial.next": {
    "ja": "次へ",
    "en": "Next",
    "zh-Hans": "下一步"
  },
  "tutorial.page1Description": {
    "ja": "必要な便だけを、見やすいカードで確認できます。",
    "en": "See just the services you need on clear, readable cards.",
    "zh-Hans": "只需在清晰易读的卡片上查看所需班次。"
  },
  "tutorial.page1Title": {
    "ja": "バスの時間を、\nもっと気持ちよく",
    "en": "A nicer way to\ncatch your bus",
    "zh-Hans": "让乘车时间\n更加舒心"
  },
  "tutorial.page2Description": {
    "ja": "ルートと時刻を選んで、次のバスを見つけましょう。",
    "en": "Choose a route and a time to find your next bus.",
    "zh-Hans": "选择路线和时间，找到下一班车。"
  },
  "tutorial.page2Title": {
    "ja": "今すぐ乗れる便を\nすばやく検索",
    "en": "Find the next\nservice quickly",
    "zh-Hans": "快速查找\n现在能乘坐的班次"
  },
  "tutorial.page3Description": {
    "ja": "ベルから通知やLive Activityを設定できます。",
    "en": "Use the bell to set an alert or a Live Activity.",
    "zh-Hans": "可通过铃铛设置提醒或实时活动。"
  },
  "tutorial.page3Title": {
    "ja": "乗り遅れを\nそっと防止",
    "en": "A gentle nudge\nso you don't miss it",
    "zh-Hans": "轻声提醒\n避免错过"
  },
  "tutorial.section": {
    "ja": "はじめに",
    "en": "Getting started",
    "zh-Hans": "开始使用"
  },
  "tutorial.start": {
    "ja": "はじめる",
    "en": "Get started",
    "zh-Hans": "开始使用"
  },
  "weather.decodingFailed": {
    "ja": "天気情報の形式を解釈できませんでした。",
    "en": "The weather response could not be read.",
    "zh-Hans": "无法解析天气信息的格式。"
  },
  "weather.invalidURL": {
    "ja": "天気情報の取得先を組み立てられませんでした。",
    "en": "The weather request could not be built.",
    "zh-Hans": "无法构建天气信息的请求地址。"
  },
  "weather.requestFailed": {
    "ja": "天気情報を取得できませんでした。通信状態を確認してください。",
    "en": "The weather could not be fetched. Please check your connection.",
    "zh-Hans": "无法获取天气信息。请检查网络连接。"
  },
  "when.arrivalExplanation": {
    "ja": "到着が指定時刻に近い順",
    "en": "closest to your arrival time first",
    "zh-Hans": "按到达时间由近及远"
  },
  "when.arrivalTimeTitle": {
    "ja": "この時刻までに到着",
    "en": "Arriving by",
    "zh-Hans": "在此时间之前到达"
  },
  "when.currentTime": {
    "ja": "現在時刻",
    "en": "Now",
    "zh-Hans": "当前时间"
  },
  "when.currentTimeHint": {
    "ja": "選択中の検索方法を変えずに現在時刻を入力します",
    "en": "Fills in the current time without changing the search type",
    "zh-Hans": "在不更改搜索方式的情况下填入当前时间"
  },
  "when.departureExplanation": {
    "ja": "出発の早い順",
    "en": "earliest first",
    "zh-Hans": "按出发先后"
  },
  "when.departureTimeTitle": {
    "ja": "この時刻以降に出発",
    "en": "Departing after",
    "zh-Hans": "在此时间之后出发"
  },
  "when.searchTypeArrival": {
    "ja": "到着時間",
    "en": "Arrival",
    "zh-Hans": "到达时间"
  },
  "when.searchTypeArrivalFull": {
    "ja": "到着したい時刻から探す",
    "en": "Search by arrival time",
    "zh-Hans": "按到达时间查找"
  },
  "when.searchTypeDeparture": {
    "ja": "出発時間",
    "en": "Departure",
    "zh-Hans": "出发时间"
  },
  "when.searchTypeDepartureFull": {
    "ja": "出発する時刻から探す",
    "en": "Search by departure time",
    "zh-Hans": "按出发时间查找"
  },
  "when.serviceDayOtherServiceName": {
    "ja": "別の運行日",
    "en": "Another service day",
    "zh-Hans": "其他运行日"
  },
  "when.serviceDayOtherWeekday": {
    "ja": "他の平日",
    "en": "Other weekday",
    "zh-Hans": "其他工作日"
  },
  "when.serviceDayOtherWeekdayName": {
    "ja": "他の平日",
    "en": "Other weekday",
    "zh-Hans": "其他工作日"
  },
  "when.serviceDayToday": {
    "ja": "今日",
    "en": "Today",
    "zh-Hans": "今天"
  },
  "when.serviceDayTodayName": {
    "ja": "今日",
    "en": "Today",
    "zh-Hans": "今天"
  },
  "when.title": {
    "ja": "いつのバス",
    "en": "When",
    "zh-Hans": "何时的班次"
  },
  "widget.departedShort": {
    "ja": "出発済",
    "en": "Departed",
    "zh-Hans": "已出发"
  },
  "widget.description": {
    "ja": "次とその次のバスを表示します",
    "en": "Shows the next two departures",
    "zh-Hans": "显示接下来两班车"
  },
  "widget.displayName": {
    "ja": "次のバス",
    "en": "Next Bus",
    "zh-Hans": "下一班车"
  },
  "widget.followingLabel": {
    "ja": "その次",
    "en": "Then",
    "zh-Hans": "再下一班"
  },
  "widget.nextLabel": {
    "ja": "次",
    "en": "Next",
    "zh-Hans": "下一班"
  },
  "widget.noService": {
    "ja": "便が見つかりません",
    "en": "No departures found",
    "zh-Hans": "未找到班次"
  },
  "widget.untilDeparture": {
    "ja": "出発まで",
    "en": "Until departure",
    "zh-Hans": "距出发"
  }
};
