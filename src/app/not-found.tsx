import Link from "next/link";
import { T } from "@/components/site-texts";
export default function NotFound() {
  return (
    <div className="state-page">
      <p className="eyebrow">
        <T k="x.pages.state.notFoundEyebrow" />
      </p>
      <h1>
        <T k="x.pages.state.notFoundTitle" />
      </h1>
      <p>
        <T k="x.pages.state.notFoundText" />
      </p>
      <Link className="button" href="/browse">
        <T k="x.pages.state.notFoundBrowse" />
      </Link>
      <Link className="text-link" href="/">
        <T k="x.pages.state.backHome" />
      </Link>
    </div>
  );
}
