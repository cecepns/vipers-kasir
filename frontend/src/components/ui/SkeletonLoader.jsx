export default function SkeletonLoader({ rows = 5 }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-14 bg-slate-100 rounded-xl border border-slate-100"
        />
      ))}
    </div>
  );
}
