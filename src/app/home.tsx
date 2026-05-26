import { useState } from "react";
import ShiroLayout from "@/features/shell/layout";
import Dashboard from "@/features/dashboard/dashboard";

export function Component() {
  return (
    <ShiroLayout>
      <Dashboard />
    </ShiroLayout>
  );
}