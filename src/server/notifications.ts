import { loadStore, SystemNotification } from './store.ts';
import { fetchLiveWeather } from './weather.ts';

export async function getCentralizedNotifications(params: {
  village?: string;
  mandal?: string;
  district?: string;
  state?: string;
}) {
  const store = loadStore();
  const notifications: SystemNotification[] = [...store.notifications];

  let weatherFetchedAt: string | null = null;
  let weatherSource = 'Open-Meteo Live Weather API';
  try {
    const weather = await fetchLiveWeather(params);
    weatherFetchedAt = weather.fetchedAt;
    weatherSource = weather.source;
    for (const wxAlert of weather.generatedAlerts) {
      notifications.unshift({
        id: `${wxAlert.id}_${weather.fetchedAt.slice(0, 13)}`,
        category: 'weather',
        title: wxAlert.title,
        description: `${wxAlert.description} Action: ${wxAlert.actionTip}`,
        severity: wxAlert.severity,
        source: `Live Weather (${weather.location})`,
        createdAt: weather.fetchedAt,
      });
    }
  } catch (err) {
    console.warn('Could not synthesize live weather notifications:', err);
  }

  // Add seasonal agronomic advisory notice if notifications list is sparse
  if (notifications.length === 0) {
    notifications.push({
      id: 'advisory_soil_health',
      category: 'advisory',
      title: 'Soil Health Card & Balanced Fertilizer Check',
      description:
        'Test soil N-P-K and micronutrients before applying basal or top-dressing fertilizers at your nearest Rythu Vedika or KVK.',
      severity: 'info',
      source: 'RythuSathi Agronomic Advisory',
      createdAt: new Date().toISOString(),
    });
  }

  // Deduplicate by id
  const seen = new Set<string>();
  const unique = notifications.filter((n) => {
    if (seen.has(n.id)) return false;
    seen.add(n.id);
    return true;
  });

  return {
    notifications: unique.slice(0, 20),
    syncStatus: {
      schemeLastSyncedAt: store.schemeSyncMeta.lastSuccessfulAt,
      schemeLastAttemptedAt: store.schemeSyncMeta.lastAttemptedAt,
      schemeSyncFrequencyHours: 6,
      schemeStaleWarning: store.schemeSyncMeta.staleWarning,
      weatherLastSyncedAt: weatherFetchedAt,
      weatherSource,
      note: 'Notifications synchronize periodically (weather every 10 min on refresh, government schemes every 6 hours).',
    },
  };
}
