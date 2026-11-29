import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { type AuthResponse } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";

type AuthContextValue = {
  isAuthenticated: boolean;
  userName: string | null;
  user: AuthResponse['user'] | null;
  signIn: (token: string, user: AuthResponse['user']) => void;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<AuthResponse['user'] | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    // Check for stored auth token
    const token = localStorage.getItem("hrim_auth_token");
    const storedUser = localStorage.getItem("hrim_user");
    
    if (token && storedUser) {
      try {
        const userData = JSON.parse(storedUser);
        setUser(userData);
        setIsAuthenticated(true);
        
        // Optionally validate token with backend
        // authApi.getCurrentUser().catch(() => signOut());
      } catch {
        // Invalid stored data
        localStorage.removeItem("hrim_auth_token");
        localStorage.removeItem("hrim_user");
      }
    }
  }, []);

  const signIn = (token: string, userData: AuthResponse['user']) => {
    localStorage.setItem("hrim_auth_token", token);
    localStorage.setItem("hrim_user", JSON.stringify(userData));
    setUser(userData);
    setIsAuthenticated(true);
  };

  const signOut = () => {
    localStorage.removeItem("hrim_auth_token");
    localStorage.removeItem("hrim_user");
    setUser(null);
    setIsAuthenticated(false);
    // Clear all React Query cache
    queryClient.clear();
  };

  const userName = user?.name || null;

  const value = useMemo(
    () => ({ isAuthenticated, userName, user, signIn, signOut }),
    [isAuthenticated, userName, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

