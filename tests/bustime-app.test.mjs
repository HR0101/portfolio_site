import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

const moduleCache = new Map();

async function loadTsModule(relPath) {
  const url = new URL(relPath, import.meta.url);
  const key = url.href;
  if (moduleCache.has(key)) return moduleCache.get(key);

  const source = await readFile(url, 'utf8');
  const rewritten = await replaceRelativeImports(source, url);
  const compiled = ts.transpileModule(rewritten, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
  const mod = await import(dataUrl);
  moduleCache.set(key, mod);
  return mod;
}

async function replaceRelativeImports(source, baseUrl) {
  const importRegex = /(from\s+['"])(\.[^'"]+)(['"])/g;
  const replacements = [];
  let match;
  while ((match = importRegex.exec(source)) !== null) {
    const targetPath = match[2].endsWith('.ts') ? match[2] : `${match[2]}.ts`;
    const childUrl = new URL(targetPath, baseUrl);
    const childRel = childUrl.pathname;
    if (!moduleCache.has(childUrl.href)) {
      const childSource = await readFile(childUrl, 'utf8');
      const childRewritten = await replaceRelativeImports(childSource, childUrl);
      const childCompiled = ts.transpileModule(childRewritten, {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
        },
      }).outputText;
      const childDataUrl = `data:text/javascript;base64,${Buffer.from(childCompiled).toString('base64')}`;
      moduleCache.set(childUrl.href, childDataUrl);
    }
    let resolved = moduleCache.get(childUrl.href);
    if (typeof resolved !== 'string') {
      const childSource = await readFile(childUrl, 'utf8');
      const childRewritten = await replaceRelativeImports(childSource, childUrl);
      const childCompiled = ts.transpileModule(childRewritten, {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
        },
      }).outputText;
      resolved = `data:text/javascript;base64,${Buffer.from(childCompiled).toString('base64')}`;
    }
    replacements.push({ start: match.index, end: match.index + match[0].length, text: `${match[1]}${resolved}${match[3]}`, childRel });
  }
  let out = source;
  for (let i = replacements.length - 1; i >= 0; i -= 1) {
    const r = replacements[i];
    out = out.slice(0, r.start) + r.text + out.slice(r.end);
  }
  return out;
}

const l10nData = await loadTsModule('../src/lib/bustime/l10nData.ts');
const l10n = await loadTsModule('../src/lib/bustime/l10n.ts');
const cal = await loadTsModule('../src/lib/bustime/calendar.ts');
const sched = await loadTsModule('../src/lib/bustime/schedule.ts');
const search = await loadTsModule('../src/lib/bustime/search.ts');
const weatherMod = await loadTsModule('../src/lib/bustime/weather.ts');
const skyPalette = await loadTsModule('../src/lib/bustime/skyPalette.ts');
const skyRenderer = await loadTsModule('../src/lib/bustime/skyRenderer.ts');

test('全5経路の時刻表の便数と経由停留所がSwift版と一致する', () => {
  assert.equal(sched.TIMETABLES.mansionToStation.length, 47);
  assert.equal(sched.TIMETABLES.stationToMansion.length, 47);
  assert.equal(sched.TIMETABLES.mansionToYokado.length, 7);
  assert.equal(sched.TIMETABLES.stationToYokado.length, 7);
  assert.equal(sched.TIMETABLES.yokadoToMansion.length, 7);

  const shoppingReturn = sched.TIMETABLES.stationToMansion.find((b) => b.departure === '9:38');
  assert.ok(shoppingReturn);
  assert.equal(shoppingReturn.arrival, '9:53');
  assert.equal(shoppingReturn.intermediateStops.length, 1);
  assert.equal(shoppingReturn.intermediateStops[0].name, 'ヨーカドー前');
  assert.equal(shoppingReturn.noteKey, 'busNote.viaYokado');

  const toYokado = sched.TIMETABLES.mansionToYokado[0];
  assert.equal(toYokado.departure, '9:30');
  assert.equal(toYokado.arrival, '9:46');
  assert.equal(toYokado.intermediateStops[0].name, '海浜幕張駅');
  assert.equal(toYokado.noteKey, 'busNote.viaStation');
});

test('土日祝カレンダーと午前4時の運行日境界を正しく判定する', () => {
  // 2026-07-16 Thu: operating weekday
  assert.equal(cal.isServiceDay(cal.makeJapanDate(2026, 7, 16, 12, 0)), true);
  // 2026-07-18 Sat: weekend
  assert.equal(cal.suspensionReasonKey(cal.makeJapanDate(2026, 7, 18, 12, 0)), 'holiday.weekend');
  // 2026-07-20 Mon (Marine Day): public holiday
  assert.equal(cal.suspensionReasonKey(cal.makeJapanDate(2026, 7, 20, 12, 0)), 'holiday.publicHoliday');

  // Saturday 00:04 AM belongs to Friday's service day -> still operates!
  const satLateNight = cal.makeJapanDate(2026, 7, 18, 0, 2);
  const lateDep = cal.departureDateForCurrentServiceDay('0:04', satLateNight);
  assert.ok(lateDep);
  assert.equal(cal.getJapanParts(lateDep).day, 18);
  assert.equal(cal.getJapanParts(cal.serviceDayStart(satLateNight)).day, 17);
  assert.equal(search.getHolidayMessage(satLateNight, 'ja'), null);

  // Monday 01:30 AM belongs to Sunday service day (suspended), but Monday operates -> skips to Monday's service!
  const monEarly = cal.makeJapanDate(2026, 7, 13, 1, 30);
  assert.equal(search.shouldSkipToTodaysService(monEarly), true);
  assert.equal(search.getHolidayMessage(monEarly, 'ja'), null);
});

test('出発時刻・到着時刻検索と終電後の翌朝折り返しが一致する', () => {
  // Morning 07:52 -> next bus 08:00 (8 minutes left)
  const morning = cal.makeJapanDate(2026, 7, 16, 7, 52);
  const out = search.performBusSearch('mansionToStation', 'today', 'departure', morning, morning, 'ja');
  assert.equal(out.results.length, 4);
  assert.equal(out.results[0].departure, '8:00');
  assert.equal(out.remainingMinutes[out.results[0].id], 8);
  assert.equal(out.showsNextServiceDay, false);

  // After last bus 01:30 on a weekday night (Friday 01:30) -> wraps to first bus 6:03
  const afterLast = cal.makeJapanDate(2026, 7, 17, 1, 30);
  const wrapOut = search.performBusSearch('mansionToStation', 'today', 'departure', afterLast, afterLast, 'ja');
  assert.equal(wrapOut.showsNextServiceDay, true);
  assert.equal(wrapOut.results[0].departure, '6:03');

  // Arrival search descending arrival order (max 4): from 07:52, deadline 08:45 yields 8:38, 8:28, 8:18, 8:08
  const arrivalRef = cal.makeJapanDate(2026, 7, 16, 8, 45);
  const arrOut = search.performBusSearch('mansionToStation', 'today', 'arrival', arrivalRef, morning, 'ja');
  assert.equal(arrOut.results.length, 4);
  assert.equal(arrOut.results[0].arrival, '8:38');
  assert.equal(arrOut.results[1].arrival, '8:28');

  // Initial arrival deadline defaults to +30 min or earliest arrival
  const deadline = search.initialArrivalDeadline('mansionToStation', morning);
  assert.equal(deadline.getTime() >= morning.getTime() + 30 * 60_000, true);
});

test('時間帯・現在地・残便による経路判断が正しく動く', () => {
  const morning = cal.makeJapanDate(2026, 7, 16, 7, 52);
  const evening = cal.makeJapanDate(2026, 7, 16, 18, 0);
  assert.equal(search.routeFromTimeOfDay(morning, 'station'), 'mansionToStation');
  assert.equal(search.routeFromTimeOfDay(evening, 'station'), 'stationToMansion');

  // Near station -> picks route from station
  const nearStation = sched.BUS_STOPS.station;
  const resolved = search.resolveLocationRoute(nearStation, 'mansionToStation', 'today', morning, 'station', 'ja');
  assert.equal(resolved.decision, 'automatic');
  assert.equal(resolved.route, 'stationToMansion');

  // Far away -> null nearestStop -> timeOfDay
  assert.equal(sched.nearestStop({ latitude: 35.6812, longitude: 139.7671 }), null);

  // After 16:46, yokado destination routes are finished -> mansionToYokado replaced with mansionToStation
  const late = cal.makeJapanDate(2026, 7, 16, 17, 0);
  const avail = search.refreshRouteAvailability('mansionToYokado', 'mansion', 'today', late, 'ja');
  assert.equal(avail.nextRoute, 'mansionToStation');
  assert.ok(avail.availabilityMessage);
});

test('通知時刻計算が運休日をスキップし過去時刻を除外する', () => {
  // Friday 2026-07-17 17:43 -> 17:46 bus: 5 min before is already past -> null; next day Sat/Sun/Mon(holiday!) skipped -> Tue 2026-07-21!
  const fri = cal.makeJapanDate(2026, 7, 17, 17, 43);
  assert.equal(cal.notificationDate('17:46', 5, fri), null);
  const futureNotif = cal.notificationDate('8:00', 10, fri);
  assert.ok(futureNotif);
  assert.equal(cal.getJapanParts(futureNotif.departureDate).day, 21);
  assert.equal(cal.getJapanParts(futureNotif.notificationDate).hour, 7);
  assert.equal(cal.getJapanParts(futureNotif.notificationDate).minute, 50);
});

test('NOAA太陽計算とSkyPaletteコントラスト比が全時間帯・全季節で保たれる', () => {
  const summer = skyPalette.makuhariDaylight(197, 365); // mid-July
  const winter = skyPalette.makuhariDaylight(15, 365); // mid-January
  assert.ok(summer.sunrise < 5.0 && summer.sunrise > 4.2);
  assert.ok(summer.sunset > 18.5 && summer.sunset < 19.3);
  assert.ok(winter.sunrise > 6.5 && winter.sunrise < 7.2);
  assert.ok(winter.sunset > 16.5 && winter.sunset < 17.3);

  for (const season of skyPalette.ALL_SEASONS) {
    const day = skyPalette.seasonalDayForSeason(season);
    for (let h = 0; h < 24; h += 1) {
      const p = skyPalette.computeSkyPalette(h + 0.5, day, null);
      const ratio = skyPalette.contrastRatio(p.inkRgb, p.surfaceOpaqueRgb);
      assert.ok(ratio >= 4.5, `Contrast failed at season=${season} hour=${h + 0.5}: ${ratio}`);
    }
  }
});

test('WMO天気コード・月齢・決定論的乱数が正しく動作する', () => {
  const clear = weatherMod.interpretWeatherCode(0, 0, 10, 2);
  assert.equal(clear.precipitation.kind, 'none');
  const heavy = weatherMod.interpretWeatherCode(65, 5.2, 100, 12);
  assert.equal(heavy.precipitation.kind, 'rain');
  assert.equal(heavy.precipitation.intensity, 'heavy');
  const thunder = weatherMod.interpretWeatherCode(95, 0.2, 95, 14);
  assert.equal(thunder.hasThunder, true);
  assert.equal(thunder.precipitation.kind, 'rain');
  assert.equal(thunder.precipitation.intensity, 'heavy');
  const snow = weatherMod.interpretWeatherCode(73, 1.5, 80, 3);
  assert.equal(snow.precipitation.kind, 'snow');
  assert.equal(snow.precipitation.intensity, 'moderate');
  const fog = weatherMod.interpretWeatherCode(45, 0, 40, 1);
  assert.equal(fog.isFoggy, true);

  const phase = skyRenderer.moonPhase(cal.makeJapanDate(2026, 7, 16, 22, 0));
  assert.ok(phase >= 0 && phase < 1);
  for (let i = -50; i < 50; i += 1) {
    const r = skyRenderer.pseudoRandom(i * 97);
    assert.ok(r >= 0 && r < 1);
    assert.equal(r, skyRenderer.pseudoRandom(i * 97));
  }
});

test('L10n 全272キーが日英中で欠落なく揃い複数形も正しく展開される', () => {
  const keys = Object.keys(l10nData.L10N_STRINGS);
  assert.equal(keys.length, 272);
  for (const k of keys) {
    for (const lang of ['ja', 'en', 'zh-Hans']) {
      const val = l10nData.L10N_STRINGS[k][lang];
      assert.ok(val, `Missing ${k}.${lang}`);
      if (typeof val === 'object') {
        assert.ok(val.one && val.other);
      }
    }
  }
  assert.equal(l10n.t('en', 'timetable.serviceCount', 1), '1 service');
  assert.equal(l10n.t('en', 'timetable.serviceCount', 47), '47 services');
  assert.equal(l10n.t('en', 'search.resultCount', 1, 'Earliest first'), '1 service · Earliest first');
  assert.equal(l10n.t('en', 'search.resultCount', 4, 'Earliest first'), '4 services · Earliest first');
  assert.equal(l10n.t('ja', 'timetable.serviceCount', 47), '47便');

  // Web-adapted overrides replace iOS-specific hardware/Settings phrasing across all 3 locales
  for (const lang of ['ja', 'en', 'zh-Hans']) {
    for (const key of [
      'options.allowInSettings',
      'manage.permissionMessage',
      'route.locationPermissionDenied',
      'scheduleError.notAuthorized',
    ]) {
      const resolved = l10n.t(lang, key);
      assert.ok(!/iPhone/i.test(resolved), `Unexpected iPhone wording in ${key}.${lang}: ${resolved}`);
    }
  }
  assert.equal(l10n.t('ja', 'settings.legalWebsiteNotice'), '本文はこのサイト内の別ページで開きます。');
});
