import { Skeleton, SkeletonPage, SkeletonList } from "@/src/shared_components/ui/Skeleton";

export default function Loading() {
  return (
    <SkeletonPage label="Loading designer">
      <Skeleton className="h-10 w-64" />
      <SkeletonList rows={2} height="h-64" />
    </SkeletonPage>
  );
}
