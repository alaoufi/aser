import { Suspense } from "react";
import { T } from "@/components/site-texts";
import { Messages } from "@/components/forms/chat";
import type { Metadata } from "next";
import { pageTitle } from "@/app/page-title";
export async function generateMetadata(): Promise<Metadata> {
  return { title: await pageTitle("x.misc.title.messages") };
}
export default function Page() {
  return (
    <Suspense
      fallback={
        <p role="status">
          <T k="x.pages.messages.loading" />
        </p>
      }
    >
      <Messages />
    </Suspense>
  );
}
