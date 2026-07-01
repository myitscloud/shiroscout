// System Monitor — redirect parent to the first tab (Services)
import { Navigate } from "react-router";

export function Component() {
  return <Navigate to="/fix/services" replace />;
}