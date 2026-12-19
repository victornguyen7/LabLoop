/** Shown in place of the surface while the campaign is still in seed design. */
export function SeedNotice() {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-paper-2 text-center">
      <p className="label">No model yet — space-filling seed design</p>
      <p className="label label-muted max-w-xs normal-case tracking-normal">
        Nothing is fitted until there are twice as many points as variables. Without this the
        first batch is nonsense.
      </p>
    </div>
  );
}
