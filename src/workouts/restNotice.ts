import * as Notifications from 'expo-notifications';

import { t } from '@/i18n';

/** Tells the person that a rest is over while Photo Gym is closed or the phone is locked. */
const ID = 'rest';
const CHANNEL = 'rest';

// In the app itself the timer already shows it and the phone vibrates.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

let work: Promise<unknown> = Promise.resolve();
let newest = 0;

/** One change at a time, and only the newest one, so quick taps cannot leave an old notice behind. */
function queue(task: () => Promise<unknown>): Promise<void> {
  const mine = ++newest;
  // The timer works without notices, so a problem here must not stop anything.
  const next = work.then(() => (mine === newest ? task() : undefined)).catch(() => {});
  work = next;
  return next.then(() => {});
}

export const cancelRestNotice = (): Promise<void> =>
  queue(async () => {
    await Notifications.cancelScheduledNotificationAsync(ID);
    await Notifications.dismissNotificationAsync(ID);
  });

/** Replaces the one before. Android asks for permission the first time. */
export const planRestNotice = (endsAt: number, exercise: string): Promise<void> =>
  queue(async () => {
    await Notifications.cancelScheduledNotificationAsync(ID);
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: t('Rest timer'),
      // eslint-disable-next-line import/namespace -- it is there, but the checker cannot see it
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 400, 200, 400],
    });
    let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
    // The question may have been open for longer than the rest.
    if (!granted || endsAt <= Date.now()) return;
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: { title: t('Rest is over'), body: exercise },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: endsAt,
        channelId: CHANNEL,
      },
    });
  });
