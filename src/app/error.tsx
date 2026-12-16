"use client";
import { T } from "@/components/site-texts";
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="state-page">
      <p className="eyebrow">
        <T k="x.pages.state.errorEyebrow" />
      </p>
      <h1>
        <T k="x.pages.state.errorTitle" />
      </h1>
      <p>
        <T k="x.pages.state.errorText" />
      </p>
      <button className="button" onClick={reset}>
        <T k="x.pages.state.errorRetry" />
      </button>
      <a className="text-link" href="/">
        <T k="x.pages.state.backHome" />
      </a>
    </div>
  );
}
