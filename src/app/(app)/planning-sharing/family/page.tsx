import { auth } from "@/auth";
import { FamilyClient } from "@/components/planning-sharing/family/FamilyClient";
import { FamilyErrorBoundary } from "@/components/planning-sharing/family/FamilyErrorBoundary";
import { getFamilyOverview } from "@/lib/family-service";

export default async function FamilyPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const overview = await getFamilyOverview(session.user.id);

  return (
    <>
      <FamilyErrorBoundary>
        <FamilyClient overview={overview} />
      </FamilyErrorBoundary>
    </>
  );
}
