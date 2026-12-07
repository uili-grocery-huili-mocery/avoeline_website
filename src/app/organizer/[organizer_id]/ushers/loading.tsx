import { Skeleton, SkeletonPage, SkeletonList } from "@/src/shared_components/ui/Skeleton";

export default function Loading() {
  return (
    <SkeletonPage label="Loading ushers">
      <Skeleton className="h-10 w-64" />
      <SkeletonList rows={5} height="h-16" />
    </SkeletonPage>
  );
}
