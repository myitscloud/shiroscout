// Log Viewer — redirect parent to the first tab (Event Viewer)
import { Navigate } from "react-router";

export function Component() {
  return <Navigate to="/logs/event-logs" replace />;
}