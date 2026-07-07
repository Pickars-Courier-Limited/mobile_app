import { Redirect } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";

export default function AppEntryIndex() {
  const { isLoading, isAuthenticated } = useAuth();

  if (isLoading) return null;

  return <Redirect href={isAuthenticated ? "/(tabs)/home" : "/(auth)/onboarding"} />;
}