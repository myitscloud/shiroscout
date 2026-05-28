import Dashboard from "@/features/dashboard/dashboard";
import ShiroLayout from "@/features/shell/layout";

export function Component() {
  return (
    <ShiroLayout>
      <Dashboard />
    </ShiroLayout>
  );
}
