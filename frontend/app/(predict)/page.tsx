// Static placeholder for the predict page (010 phase B, plan 6.1). Phase E replaces the body with the sidebar
// and the PredictApp island; the layout (navy sidebar beside a light work area) is already DS 10.1's.
export const dynamic = "error";

export default function Page() {
  return (
    <div className="flex min-h-dvh flex-wrap">
      <aside aria-label="About this tool" className="side flex flex-[1_1_290px] flex-col gap-11 px-9 pt-11 pb-9">
        <h1 className="text-title text-side-heading">SeaBed-Net</h1>
      </aside>
      <main id="main" className="flex flex-[999_1_560px] flex-col gap-7 bg-background px-14 pt-9 pb-14">
        <p className="text-body text-text-2">This page is coming in feature 010.</p>
      </main>
    </div>
  );
}
