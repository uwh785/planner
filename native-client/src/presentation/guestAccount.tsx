import { createContext, useContext } from 'react';

/**
 * Lets a guest open the sign-in form from inside the app (Settings) without
 * leaving guest mode; SessionGate provides it. Null outside guest mode.
 */
export const GuestAccountContext = createContext<(() => void) | null>(null);

export const useOpenGuestSignIn = () => useContext(GuestAccountContext);
