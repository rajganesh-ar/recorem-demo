import type { Metadata } from "next";
import { Portal } from "@/components/portal/Portal";
import "../../talent/talent.css";
import "@/components/portal/portal.css";

export const metadata: Metadata = { title: "Recorem", description: "Hire people whose skills are checked." };
export default function Page() {
  return <Portal />;
}
