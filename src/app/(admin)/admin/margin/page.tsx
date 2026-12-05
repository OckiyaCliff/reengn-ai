import { prisma } from "@/lib/db";
import { viduCostCentsPerMin, sellCentsPerMin } from "@/lib/pricing";
import { CornerArrow } from "@/components/ui/telemetry";

export const dynamic = "force-dynamic";

export default async function MarginPage() {
  const sessions = await prisma.liveSession.findMany({
    where: { state: { in: ["ENDED", "FAILED"] }, billedSeconds: { gt: 0 } },
    orderBy: { endedAt: "desc" },
    take: 200,
    select: { billedSeconds: true, costCents: true },
  });

  const revenue = sessions.reduce((a, s) => a + s.costCents, 0);
  const minutes = sessions.reduce(
    (a, s) => a + Math.ceil(s.billedSeconds / 60),
    0
  );
  const viduCost = minutes * viduCostCentsPerMin();
  const gross = revenue - viduCost;
  const marginPct = revenue > 0 ? (gross / revenue) * 100 : 0;

  return (
    <div className="space-y-6 animate-enter">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Margin</h1>
        <p className="text-zinc-400 text-sm mt-1">
          Sell ${(sellCentsPerMin() / 100).toFixed(2)}/min · Vidu cost $
          {(viduCostCentsPerMin() / 100).toFixed(2)}/min · markup +50%
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Card label="Revenue" value={`$${(revenue / 100).toFixed(2)}`} />
        <Card label="Vidu cost" value={`$${(viduCost / 100).toFixed(2)}`} />
        <Card label="Gross" value={`$${(gross / 100).toFixed(2)}`} />
        <Card label="Margin %" value={`${marginPct.toFixed(1)}%`} />
      </div>
      <p className="text-xs text-zinc-500">
        Based on last {sessions.length} completed sessions with billing.
      </p>
    </div>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="bento-light rounded-3xl p-5 group">
      <div className="flex items-center justify-between text-xs text-zinc-500">
        <span>{label}</span>
        <CornerArrow className="text-zinc-700" />
      </div>
      <div className="text-3xl font-semibold tabular-nums mt-3">{value}</div>
    </div>
  );
}
