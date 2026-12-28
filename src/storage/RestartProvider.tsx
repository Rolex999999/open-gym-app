import { createContext, Fragment, useContext, useState, type ReactNode } from 'react';

const RestartContext = createContext<(() => void) | null>(null);

/** Lets the app start again on changed storage, so nothing old stays in memory. */
export function RestartProvider({ children }: { children: ReactNode }) {
  const [round, setRound] = useState(0);
  const [restart] = useState(() => () => setRound((old) => old + 1));
  return (
    <RestartContext.Provider value={restart}>
      <Fragment key={round}>{children}</Fragment>
    </RestartContext.Provider>
  );
}

export function useRestart(): () => void {
  const restart = useContext(RestartContext);
  if (!restart) throw new Error('useRestart must be used within a <RestartProvider>');
  return restart;
}
