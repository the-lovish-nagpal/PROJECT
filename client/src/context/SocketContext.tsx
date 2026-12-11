import { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getAccessToken } from '../services/api';
import { useAuth } from './AuthContext';

export interface LiveOrderEvent {
  orderId: string;
  status: string;
  reason?: string;
  timestamp: string;
}

interface SocketContextValue {
  connected: boolean;
  lastEvent: LiveOrderEvent | null;
}

const SocketContext = createContext<SocketContextValue>({
  connected: false,
  lastEvent: null,
});

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<LiveOrderEvent | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!user || !token) {
      setConnected(false);
      return;
    }

    const socket: Socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('order:updated', (payload: LiveOrderEvent) => {
      setLastEvent(payload);
    });

    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [user]);

  return (
    <SocketContext.Provider value={{ connected, lastEvent }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
