import { configure } from '@testing-library/react-native';

import { testHealth } from '@/test-support/healthConnectMock';
import { testNotices } from '@/test-support/notificationsMock';
import { testPhotos } from '@/test-support/photoMocks';
import { testKeys } from '@/test-support/secureStoreMock';

jest.mock('react-native-health-connect', () =>
  jest.requireActual('@/test-support/healthConnectMock'),
);
jest.mock('expo-secure-store', () => jest.requireActual('@/test-support/secureStoreMock'));
jest.mock('expo-image-picker', () => jest.requireActual('@/test-support/photoMocks'));
jest.mock('expo-image-manipulator', () => jest.requireActual('@/test-support/photoMocks'));
jest.mock('expo-file-system', () => jest.requireActual('@/test-support/photoMocks'));
jest.mock('expo-sharing', () => jest.requireActual('@/test-support/photoMocks'));
jest.mock('expo-notifications', () => jest.requireActual('@/test-support/notificationsMock'));
beforeEach(() => {
  testNotices.reset();
  testHealth.reset();
  testKeys.reset();
  testPhotos.reset();
});

// GitHub's computers are much slower than ours. This only changes how long a failure takes.
configure({ asyncUtilTimeout: 10_000 });
