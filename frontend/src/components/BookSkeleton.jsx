export default function BookSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-2xl glass-panel p-3 animate-pulse">
          <div className="aspect-[5/7] w-full rounded-xl bg-slate-200 dark:bg-obsidian-700" />
          <div className="mt-3 h-3 w-1/2 rounded bg-slate-200 dark:bg-obsidian-700" />
          <div className="mt-2 h-4 w-4/5 rounded bg-slate-200 dark:bg-obsidian-700" />
          <div className="mt-2 h-3 w-2/5 rounded bg-slate-200 dark:bg-obsidian-700" />
          <div className="mt-4 flex justify-between">
            <div className="h-4 w-14 rounded bg-slate-200 dark:bg-obsidian-700" />
            <div className="h-4 w-10 rounded bg-slate-200 dark:bg-obsidian-700" />
          </div>
        </div>
      ))}
    </div>
  );
}
