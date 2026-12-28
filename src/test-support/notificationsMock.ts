/** Stands in for Android's notifications. */
export const testNotices = {
  granted: true,
  canAskAgain: true,
  asked: 0,
  /** Planned and not yet cancelled, by id. */
  planned: new Map<string, { title: string; at: number }>(),
  reset() {
    this.granted = true;
    this.canAskAgain = true;
    this.asked = 0;
    this.planned.clear();
  },
};

export const AndroidImportance = { HIGH: 6 };
export const SchedulableTriggerInputTypes = { DATE: 'date' };
export const setNotificationHandler = () => {};
export const setNotificationChannelAsync = async () => null;
const permission = () => ({ granted: testNotices.granted, canAskAgain: testNotices.canAskAgain });
export const getPermissionsAsync = async () => permission();
export const requestPermissionsAsync = async () => {
  testNotices.asked++;
  return permission();
};
export const scheduleNotificationAsync = async (request: {
  identifier: string;
  content: { title: string };
  trigger: { date: number };
}) => {
  testNotices.planned.set(request.identifier, { title: request.content.title, at: request.trigger.date });
  return request.identifier;
};
export const cancelScheduledNotificationAsync = async (id: string) => {
  testNotices.planned.delete(id);
};
export const dismissNotificationAsync = async () => {};
