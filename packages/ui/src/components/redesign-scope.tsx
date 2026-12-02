import { createContext, useContext, type ReactNode } from 'react';

const Redesign = createContext(false);

/**
 * Gives the components inside it the look of the redesign (ADR-044). Without
 * it they keep the look of screens not yet redesigned. A context, so that it
 * also reaches what a dialog or a list renders through a portal.
 */
export function RedesignScope({ children }: { children: ReactNode }) {
  return <Redesign value>{children}</Redesign>;
}

export function useRedesign(): boolean {
  return useContext(Redesign);
}
