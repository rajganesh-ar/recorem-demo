import type { Metadata } from "next";
import { Careers } from "@/components/candidate/Careers";

export const metadata: Metadata = { title: "Open jobs", description: "Every open job from employers who hire with Recorem. Free to apply, and a person makes every decision." };
export default function Page() {
  return <Careers slug="all" />;
}
