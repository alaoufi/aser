import { Suspense } from "react";
import { T } from "@/components/site-texts";
import { Messages } from "@/components/forms/chat";
export const metadata = { title: "المحادثات" };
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
