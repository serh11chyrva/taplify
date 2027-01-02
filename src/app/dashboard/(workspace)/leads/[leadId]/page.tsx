import Link from "@/app/dashboard/_components/dashboard-link";
import { ArrowLeft, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LeadNoteForm, LeadNoteItem } from "@/app/dashboard/_components/lead-note-form";
import { LeadText } from "@/app/dashboard/_components/lead-text";
import { LeadAnswers } from "@/app/dashboard/_components/lead-answers";
import { SubmittedTime } from "@/app/dashboard/_components/submitted-time";
import { LeadActions } from "@/app/dashboard/_components/lead-actions";
import { Workspace } from "@/app/dashboard/_components/workspace";
import { leadFilters, leadQueryString, leadTitle } from "@/lib/dashboard/leads";
import { pageApiPath, type DashboardSearch } from "@/lib/dashboard/pages";
import { pagePath } from "@/lib/dashboard/paths";
import { readLead } from "@/server/dashboard/leads";
import { dashboardRead, leadRoute } from "@/server/dashboard/read";

export default async function LeadPage({ params, searchParams }: {
  params: Promise<{ leadId: string }>; searchParams: Promise<DashboardSearch>;
}) {
  const { user, organization, organizationId, page, pageId, leadId } = await leadRoute(await params);
  const lead = await dashboardRead(() => readLead(user.id, organizationId, pageId, leadId));
  const endpoint = `${pageApiPath(organizationId, pageId)}/leads/${leadId}`;
  const email = lead.answers.find((answer) => answer.kind === "email" && typeof answer.value === "string")?.value;
  const back = `${pagePath(pageId)}/leads${leadQueryString(leadFilters(await searchParams))}`;
  return (
    <Workspace organizationId={organizationId} page={page}>
      <article className="grid gap-5">
        <Link href={back} className="flex w-fit items-center gap-2 text-sm text-muted-foreground hover:underline"><ArrowLeft size={15} /> Back to leads</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="break-all text-3xl font-semibold tracking-tight">{leadTitle(lead)}</h1>
          {typeof email === "string" && email && (
            <Button asChild>
              <a href={`mailto:${encodeURIComponent(email).replace("%40", "@")}`} title={`Reply to ${email}`}>
                <Mail size={16} aria-hidden="true" /> Reply by email
              </a>
            </Button>
          )}
        </div>
        <LeadActions key={lead.id} lead={{ status: lead.status, readAt: lead.readAt }} endpoint={endpoint} back={back} canDelete={organization.role === "owner"} />
        <div className="grid gap-4 items-start md:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
          <LeadAnswers answers={lead.answers} />
          <section className="space-y-3 rounded-xl border bg-surface p-5">
            <h2 className="font-semibold">Submission details</h2>
            <dl className="grid gap-3 text-sm">
              <div><dt className="text-muted-foreground">Submitted</dt><dd><SubmittedTime value={lead.submittedAt} /></dd></div>
              <div><dt className="text-muted-foreground">Source</dt><dd className="wrap-anywhere"><LeadText value={lead.source ?? "Unattributed"} /></dd></div>
              <div>
                <dt className="text-muted-foreground">Form version</dt>
                <dd className="flex flex-wrap items-baseline gap-x-1.5" title={`Version ${lead.formVersion}`}>
                  {lead.formPublishedAt ? <SubmittedTime value={lead.formPublishedAt} /> : `Version ${lead.formVersion}`}
                  {lead.formHash && <code className="text-xs text-muted-foreground">({lead.formHash})</code>}
                </dd>
              </div>
            </dl>
          </section>
          <section aria-labelledby="lead-notes" className="min-w-0 space-y-4 rounded-xl border bg-surface p-5 md:col-span-2">
            <h2 id="lead-notes" className="font-semibold">Internal notes</h2>
            <LeadNoteForm key={lead.id} endpoint={`${endpoint}/notes`} />
            {lead.notes.length > 0 && (
              <ol className="space-y-4" aria-live="polite">
                {lead.notes.map((note) => (
                  <LeadNoteItem key={note.id} endpoint={`${endpoint}/notes/${note.id}`} note={note}
                    isAuthor={note.authorId === user.id} isOwner={organization.role === "owner"} />
                ))}
              </ol>
            )}
          </section>
        </div>
      </article>
    </Workspace>
  );
}
