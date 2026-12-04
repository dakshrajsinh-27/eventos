import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, LoadingScreen, PageHeader } from "@/components/common/misc";
import { SuggestionList } from "@/components/common/TeamWidgets";
import { SuggestionForm } from "./MentorForms";
import { fetchTeams } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import type { Suggestion } from "@/types/database";

export default function GiveSuggestionsPage() {
  const teams = useQuery(fetchTeams);
  const list = useQuery(async () => unwrap(await supabase.from("project_suggestions").select("*, team:teams(name)").order("created_at", { ascending: false }).limit(50)) as (Suggestion & { team: { name: string } })[]);
  if (teams.loading) return <LoadingScreen />;
  if (teams.error) return <ErrorState message={teams.error} onRetry={teams.reload} />;
  return (
    <div>
      <PageHeader title="Give Suggestions" description="Suggestions appear instantly in the team's portal." crumbs={[{ label: "Dashboard", to: "/mentor" }, { label: "Give Suggestions" }]} />
      <div className="grid gap-6 xl:grid-cols-[480px_1fr]">
        <Card className="h-fit">
          <CardHeader><CardTitle>New suggestion</CardTitle><CardDescription>Choose one of your assigned teams.</CardDescription></CardHeader>
          <CardContent><SuggestionForm teams={teams.data ?? []} onDone={() => void list.reload()} /></CardContent>
        </Card>
        <div>
          <h2 className="mb-3 font-semibold text-navy">Recently shared</h2>
          <SuggestionList items={(list.data ?? []).map((s) => ({ ...s, title: `${s.title}`, mentor: { full_name: `Team: ${s.team?.name ?? ""}` } }))} />
        </div>
      </div>
    </div>
  );
}
