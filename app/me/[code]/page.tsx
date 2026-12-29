import type { Metadata } from "next";
import { Me } from "@/components/candidate/Me";

// The address is the only key to this page, so it is never passed on or indexed.
export const metadata: Metadata = { title: "Your application", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <Me code={(await params).code.toUpperCase()} />;
}
