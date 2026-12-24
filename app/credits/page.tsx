import Link from "next/link";
import type { Metadata } from "next";
import { DEMO_PHOTO_CREDITS, type PhotoCredit } from "@/lib/demo/photoCredits";
import { DISH_PHOTO_CREDITS } from "@/lib/dishPhotoCredits";

export const metadata: Metadata = {
  title: "Food photo credits",
};

// Attribution for the sample-menu food photos used in the demo shop. Most are
// CC BY-SA 4.0 from Wikimedia Commons; our 800×800 crops are adaptations and are
// shared under the same licence.
export default function CreditsPage() {
  return (
    <div className="min-h-screen bg-[var(--gold-bg)] px-5 py-10">
      <div className="max-w-2xl mx-auto">
        <Link href="/login" className="text-sm text-[var(--brown)] hover:underline">← Back</Link>
        <h1 className="mt-4 text-2xl font-bold text-[var(--maroon-deep)]">Food photo credits</h1>
        <p className="mt-2 text-sm text-[var(--muted-warm)] leading-relaxed">
          When a shop hasn&apos;t uploaded its own photo for a dish, the menu shows a representative photo of that
          dish, and the demo shop&apos;s sample menu uses photos too. They come from Wikimedia Commons and
          Openverse and were cropped to squares and resized. Each adapted photo is shared under the same licence
          as its original.
        </p>
        {DISH_PHOTO_CREDITS.length > 0 && <CreditList title="Meal photos" credits={DISH_PHOTO_CREDITS} />}
        <CreditList title="Snack & drink photos" credits={DEMO_PHOTO_CREDITS} />
      </div>
    </div>
  );
}

function CreditList({ title, credits }: { title: string; credits: PhotoCredit[] }) {
  return (
    <>
      <h2 className="mt-8 text-sm font-bold uppercase tracking-wide text-[var(--ink)]">{title}</h2>
      <ul className="mt-2 divide-y divide-[var(--border-warm)] bg-white rounded-xl border border-[var(--border-warm)]">
        {credits.map((c) => (
          <li key={c.slug} className="px-4 py-3 text-sm">
            <p className="font-semibold text-[var(--ink)]">{c.name}</p>
            <p className="text-[12px] text-[var(--muted-warm)] mt-0.5">
              Photo by {c.creator} ·{" "}
              <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-[var(--brown)]">
                source
              </a>{" "}
              ·{" "}
              {c.licenseUrl ? (
                <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer license" className="underline hover:text-[var(--brown)]">
                  {c.license}
                </a>
              ) : (
                c.license
              )}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
