import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useState, type ReactNode } from 'react';

import { phoneLanguage, setCurrentLanguage } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';

import { migrate } from './migrations';
import { RestartProvider } from './RestartProvider';
import { StorageError } from './StorageError';

/** Android reuses an open connection, so close a failed one to give "Try again" a fresh start. */
async function upgrade(db: SQLiteDatabase): Promise<void> {
  try {
    await migrate(db);
  } catch (error) {
    await db.closeAsync().catch(() => {});
    throw error;
  }
}

/** Opens the database and upgrades it before showing the app. */
export function StorageProvider({ children }: { children: ReactNode }) {
  const [error, setError] = useState<Error | null>(null);
  // Until the saved language is read, such as for the error page below.
  useState(() => setCurrentLanguage(phoneLanguage()));

  // expo-sqlite reports errors while rendering, when state cannot be changed yet.
  const handleError = useCallback((e: Error) => {
    queueMicrotask(() => {
      if (__DEV__) console.warn('Storage error:', e.message);
      setError(e);
    });
  }, []);

  if (error) {
    return <StorageError error={error} onRetry={() => setError(null)} />;
  }
  return (
    <SQLiteProvider databaseName="gymapp.db" onInit={upgrade} onError={handleError}>
      <RestartProvider>
        <LanguageProvider>{children}</LanguageProvider>
      </RestartProvider>
    </SQLiteProvider>
  );
}
