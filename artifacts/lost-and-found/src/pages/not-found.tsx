import { Compass, Home } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/clay/button";
import { EmptyState } from "@/components/clay/feedback";
import { ClayUmbrella } from "@/components/clay/clay-3d";

export default function NotFoundPage() {
  return (
    <div className="grid min-h-[60dvh] place-items-center">
      <EmptyState
        art={<ClayUmbrella tone="coral" />}
        title="That page does not exist"
        description="The link may be out of date, or the item it pointed at has been removed."
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link href="/feed">
                <Home aria-hidden="true" />
                Go to explore
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/activity">My activity</Link>
            </Button>
          </div>
        }
      />
    </div>
  );
}
