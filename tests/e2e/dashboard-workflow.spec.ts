import { strFromU8, unzipSync } from "fflate";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { MongoClient } from "mongodb";
import { expect, test, type BrowserContext } from "@playwright/test";
import { createBlock } from "../../src/lib/dashboard/draft";
import { expandId, invitationPath, leadPath, organizationPath, pagePath } from "../../src/lib/dashboard/paths";

test.skip(process.env.TAPLIFY_DASHBOARD_E2E !== "true", "Requires the isolated dashboard replica set");

const origin = "http://127.0.0.1:3000";
const password = "dashboard-test-only-password";

function dashboardTestDatabase() {
  const database = process.env.MONGODB_URI;
  if (!database?.startsWith("mongodb://127.0.0.1:27017/taplify_dashboard_test?")) throw new Error("Expected an isolated dashboard database.");
  return new MongoClient(database).connect();
}

async function register(context: BrowserContext) {
  const id = randomUUID();
  const email = `dashboard-${id}@example.test`;
  const signUp = () => context.request.post(`${origin}/api/auth/sign-up/email`, {
    headers: { origin },
    data: { email, password, name: "Dashboard QA", username: id.replaceAll("-", "") },
  });
  let response = await signUp();
  for (let attempt = 0; response.status() === 429 && attempt < 3; attempt += 1) {
    const wait = Math.min(Number(response.headers()["retry-after"]) || 10, 10);
    await new Promise((resolve) => setTimeout(resolve, (wait + 1) * 1000));
    response = await signUp();
  }
  expect(response.status()).toBe(200);
  const page = await context.newPage();
  await page.goto(`${origin}/dashboard`);
  await expect(page).toHaveURL(/\/dashboard\/org\/[A-Za-z0-9_-]{22}$/);
  const organizationId = expandId(new URL(page.url()).pathname.split("/")[3]);
  if (!organizationId) throw new Error("Expected a compact organization ID");
  return { page, email, organizationId };
}

test("creates, publishes, archives, and restores a page", async ({ context, browser }) => {
  const { page, organizationId } = await register(context);
  await page.goto(`${origin}/`);
  await expect(page).toHaveURL(`${origin}${organizationPath(organizationId)}`);
  await expect(page.getByRole("heading", { name: "No pages yet" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 780 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("dialog", { name: "Dashboard navigation" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Dashboard navigation" })).not.toBeVisible();

  await page.getByRole("link", { name: "New page" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Page name").fill("Field Notes");
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Page name")).toHaveValue("Field Notes");
  const creation = page.waitForResponse((response) => response.url().endsWith(`/api/organizations/${organizationId}/pages`) && response.request().method() === "POST");
  await page.getByRole("button", { name: "Create draft" }).click();
  const created = await creation;
  expect(created.status()).toBe(201);
  await expect(page).toHaveURL(/\/dashboard\/pages\/[A-Za-z0-9_-]{22}\/editor$/);
  const pageId = expandId(new URL(page.url()).pathname.split("/")[3]);
  if (!pageId) throw new Error("Expected a compact page ID");
  const privatePath = pagePath(pageId);
  await expect(page.getByLabel("Display name")).toHaveValue("Field Notes");

  const guest = await browser.newContext();
  try {
    const visitor = await guest.newPage();
    await visitor.goto(`${origin}${privatePath}/editor`);
    expect(new URL(visitor.url()).searchParams.get("next")).toBe(`${privatePath}/editor`);

    const slug = `field-notes-${randomUUID()}`;
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await page.getByLabel("Public slug").fill(slug);
    await page.getByRole("button", { name: "Publish saved draft" }).click();
    await expect(page.getByRole("button", { name: "Publish changes" })).toBeVisible();
    const published = await visitor.goto(`${origin}/p/${slug}`);
    expect(published?.status()).toBe(200);
    await expect(visitor.getByRole("heading", { name: "Field Notes", level: 2 })).toBeVisible();

    await page.getByLabel("Display name").fill("Draft only");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Draft saved.", { exact: true })).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByRole("heading", { name: "Field Notes", level: 2 })).toBeVisible();

    const tabs = page.getByRole("navigation", { name: "Page sections" }).getByRole("link");
    const labels = await tabs.allTextContents();
    await page.getByRole("button", { name: "Open navigation" }).click();
    const drawer = page.getByRole("dialog", { name: "Dashboard navigation" });
    const sections = drawer.getByRole("group", { name: "Field Notes sections" });
    await expect(sections.getByRole("link")).toHaveText(labels);
    await expect(sections.getByRole("link", { name: "Editor" })).toHaveAttribute("aria-current", "page");
    await sections.getByRole("link", { name: "Settings" }).click();
    await expect(drawer).not.toBeVisible();
    await expect(page).toHaveURL(`${origin}${privatePath}/settings`);
    await page.getByRole("button", { name: "Archive page", exact: true }).click();
    await page.getByLabel("Type the page name to confirm").fill("Field Notes");
    await page.getByRole("button", { name: "Confirm archive" }).click();
    await expect(page.getByRole("button", { name: "Restore draft" })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    const sidebar = page.getByRole("complementary").getByRole("group", { name: "Field Notes sections" });
    await expect(sidebar.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    await expect(sidebar.getByRole("link", { name: "Editor" })).toHaveCount(0);
    expect((await guest.request.get(`${origin}/p/${slug}`)).status()).toBe(404);
    await page.getByRole("button", { name: "Restore draft" }).click();
    await expect(page.getByRole("button", { name: "Archive page", exact: true })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "Editor" })).toBeVisible();
    await expect(page.getByLabel("Public URL")).toHaveValue(`${origin}/p/${slug}`);
  } finally {
    await guest.close();
  }
});

test("scopes resources and resolves concurrent page writes", async ({ context, browser }) => {
  const { organizationId } = await register(context);
  const url = `/api/organizations/${organizationId}/pages`;
  const data = { name: "Concurrent draft", type: "Personal", requestId: randomUUID() };
  const created = await Promise.all([context.request.post(url, { data }), context.request.post(url, { data })]);
  const ids = await Promise.all(created.map(async (response) => {
    expect(response.status()).toBe(201);
    return (await response.json()).id as string;
  }));
  expect(ids[0]).toBe(ids[1]);
  const route = `${url}/${ids[0]}`;
  const { draft, revision } = await (await context.request.get(route)).json();
  const writes = await Promise.all(["First edit", "Second edit"].map((name) =>
    context.request.put(`${route}/draft`, { data: { expectedRevision: revision, draft: { ...draft, name } } })));
  expect(writes.map((response) => response.status()).sort()).toEqual([200, 409]);

  const outsider = await browser.newContext();
  try {
    await register(outsider);
    expect((await outsider.request.get(`${origin}${route}`)).status()).toBe(404);
  } finally {
    await outsider.close();
  }
});

test("validates form versions and records a submission once", async ({ context }) => {
  const { organizationId, page } = await register(context);
  const api = `/api/organizations/${organizationId}/pages`;
  const { id: pageId } = await (await context.request.post(api, {
    data: { name: "Contact page", type: "Personal", requestId: randomUUID() },
  })).json();
  const route = `${api}/${pageId}`;
  const { draft, revision } = await (await context.request.get(route)).json();
  const form = createBlock("contact");
  if (form.type !== "contact") throw new Error("Expected a contact form");
  const [email, message] = form.fields;
  const saved = await context.request.put(`${route}/draft`, {
    data: { expectedRevision: revision, draft: { ...draft, blocks: [...draft.blocks, form] } },
  });
  expect(saved.status()).toBe(200);
  const slug = `contact-${randomUUID()}`;
  expect((await context.request.post(`${route}/publish`, { data: { expectedRevision: revision + 1, slug } })).status()).toBe(200);

  const publicApi = `/api/public/pages/${slug}`;
  const { version } = await (await context.request.get(`${publicApi}/form`)).json();
  const data = { submissionId: randomUUID(), formVersion: version, answers: { [email.id]: "visitor@example.test", [message.id]: "=1+1" } };
  expect((await context.request.post(`${publicApi}/submissions`, { data: { ...data, formVersion: version + 1 } })).status()).toBe(409);
  expect((await context.request.post(`${publicApi}/submissions`, { data: { ...data, answers: { [email.id]: "invalid" } } })).status()).toBe(422);
  const delivery = await Promise.all([
    context.request.post(`${publicApi}/submissions`, { data }), context.request.post(`${publicApi}/submissions`, { data }),
  ]);
  expect(delivery.map((response) => response.status())).toEqual([200, 200]);
  expect(await delivery[0].json()).toEqual(await delivery[1].json());
  const inbox = await context.request.get(`${route}/leads`);
  expect(inbox.status()).toBe(200);
  const { items, total } = await inbox.json();
  expect(total).toBe(1);
  const leadUrl = `${route}/leads/${items[0].id}`;
  const updated = await context.request.patch(leadUrl, { data: { status: "in_progress", read: true } });
  expect(updated.status()).toBe(200);
  expect(await updated.json()).toMatchObject({ status: "in_progress", readAt: expect.any(String), formVersion: version });
  const details = await (await context.request.get(leadUrl)).json();
  expect(details.formHash).toMatch(/^[0-9a-f]{7}$/);
  expect(Date.parse(details.formPublishedAt)).toBeLessThanOrEqual(Date.parse(details.submittedAt));
  const leadsPath = `${pagePath(pageId)}/leads`;
  async function expectUnreadBadges(count: number) {
    for (const name of ["Projects", "Page sections"]) {
      const link = page.getByRole("navigation", { name }).getByRole("link", { name: /^Leads/ });
      if (count) await expect(link.getByText(String(count), { exact: true })).toBeVisible();
      else await expect(link).toHaveAccessibleName("Leads");
    }
  }
  await test.step("Filter leads and open a row outside the inquiry link", async () => {
    await page.goto(leadsPath);
    await expect(page.getByText("0 unread", { exact: true })).toBeVisible();
    await expect(page.locator("tbody th[scope=row]")).toHaveAttribute("data-read", "true");
    await expect(page.getByRole("columnheader", { name: "Read state" })).toHaveCount(0);
    await expect(page.getByRole("columnheader", { name: "Submitted", exact: true })).toBeVisible();
    const timestamp = page.locator("tbody time");
    const month = await page.evaluate((value: string) =>
      new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(value)), items[0].submittedAt);
    await expect(timestamp).toContainText(month);
    await expect(timestamp).toHaveAttribute("datetime", items[0].submittedAt);
    await expect(timestamp).toHaveAttribute("title", / UTC$/);

    const search = page.getByRole("searchbox", { name: "Search", exact: true });
    await expect(search).toHaveAttribute("name", "taplify-leads-search");
    await search.fill("visitor@example.test");
    await page.getByRole("button", { name: "Status: Not archived" }).click();
    await page.getByRole("button", { name: "In Progress", exact: true }).click();
    await page.getByRole("button", { name: "Read state: All inquiries" }).click();
    await page.getByRole("button", { name: "Read", exact: true }).click();
    await page.getByRole("button", { name: "To (UTC): Any date" }).click();
    await page.getByRole("button", { name: "Previous month" }).click();
    await page.getByRole("button", { name: "Today", exact: true }).click();
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(({ searchParams }) =>
      searchParams.get("search") === "visitor@example.test" && !searchParams.has("taplify-leads-search") &&
      searchParams.get("status") === "in_progress" && searchParams.get("read") === "read" &&
      /^\d{4}-\d{2}-\d{2}$/.test(searchParams.get("to") ?? ""));

    const answer = page.getByRole("cell", { name: "=1+1", exact: true });
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await answer.scrollIntoViewIfNeeded();
    const box = await answer.boundingBox();
    if (!box) throw new Error("Expected a visible answer cell");

    const destination = leadPath(items[0].id);
    const progress = page.getByRole("progressbar", { name: "Loading page" });
    let resumeNavigation!: () => void;
    const navigationGate = new Promise<void>((resolve) => {
      resumeNavigation = resolve;
    });
    await page.route((url) => url.pathname === destination, async (route) => {
      await navigationGate;
      await route.continue();
    }, { times: 1 });
    try {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(progress).toBeVisible();
      await expect(answer).toBeVisible();
      await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
    } finally {
      resumeNavigation();
    }
    await expect(page).toHaveURL((url) => url.pathname === destination && url.searchParams.get("read") === "read");
    await expect(progress).toBeHidden();
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    const projects = page.getByRole("navigation", { name: "Projects" });
    await expect(projects.getByRole("link", { name: "Leads" })).toHaveAttribute("aria-current", "page");
  });

  await test.step("Copy a visitor answer and offer an email reply", async () => {
    await expect(page.getByRole("link", { name: "Reply by email" })).toHaveAttribute("href", "mailto:visitor@example.test");
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    await page.getByRole("button", { name: /Copy .*visitor@example\.test/ }).click();
    await expect(page.getByText("Text copied to clipboard.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("visitor@example.test");
  });

  const submissionDetails = page.locator("section").filter({ has: page.getByRole("heading", { name: "Submission details" }) });
  await expect(submissionDetails.locator("time").first()).toHaveAttribute("datetime", details.submittedAt);
  await expect(submissionDetails.locator("time").last()).toHaveAttribute("datetime", details.formPublishedAt);
  await expect(submissionDetails.locator("code")).toHaveText(`(${details.formHash})`);

  await test.step("Keep internal notes attributed and separate from visitor answers", async () => {
    const endpoint = `${leadUrl}/notes`;
    expect((await context.request.post(endpoint, { data: { text: "  " } })).status()).toBe(422);
    const response = await context.request.post(endpoint, {
      data: { text: "Initial contact", authorName: "Visitor", authorId: "visitor", createdAt: "2000-01-01" },
    });
    expect(response.status()).toBe(201);
    const note = await response.json();
    expect(note.authorName).toBe("Dashboard QA");
    expect(note.authorId).not.toBe("visitor");
    expect(Date.parse(note.createdAt)).toBeGreaterThanOrEqual(Date.parse(details.submittedAt));

    const notes = page.getByRole("region", { name: "Internal notes" });
    await notes.getByRole("textbox", { name: "Internal note" }).fill("Schedule a follow-up at https://example.test/meeting.");
    const [created] = await Promise.all([
      page.waitForResponse((result) => result.request().method() === "POST" && new URL(result.url()).pathname === endpoint),
      notes.getByRole("button", { name: "Add note" }).click(),
    ]);
    expect(created.status()).toBe(201);
    const entries = notes.getByRole("listitem");
    await expect(entries.first()).toContainText("Schedule a follow-up");
    await page.reload();
    await expect(entries).toHaveCount(2);
    await expect(entries.first()).toContainText("Schedule a follow-up");
    const link = entries.first().getByRole("button", { name: "https://example.test/meeting", exact: true });
    await link.click();
    const external = page.getByRole("dialog", { name: "Open external link?" });
    await expect(external.getByRole("link", { name: "Open link" })).toHaveAttribute("href", "https://example.test/meeting");
    await external.getByRole("button", { name: "Cancel" }).click();
    await expect(external).toBeHidden();
    await expect(link).toBeFocused();
    const original = entries.last();
    await expect(original).toContainText("Dashboard QA");
    await expect(original.locator("time")).toHaveAttribute("datetime", note.createdAt);
    await original.getByRole("button", { name: "Edit note" }).click();
    const field = original.getByRole("textbox", { name: "Edit note" });
    await expect(field).toHaveValue("Initial contact");
    await expect(original.getByRole("button", { name: "Save changes" })).toBeDisabled();
    await field.fill("Contact confirmed");
    await original.getByRole("button", { name: "Save changes" }).click();
    await expect(original).toContainText("(edited at ");
    await page.reload();
    await expect(original).toContainText("Contact confirmed");
    await expect(original.locator("time").first()).toHaveAttribute("datetime", note.createdAt);
    const saved = (await (await context.request.get(leadUrl)).json()).notes[1];
    expect(saved).toMatchObject({ id: note.id, authorId: note.authorId, createdAt: note.createdAt });
    expect(Date.parse(saved.editedAt)).toBeGreaterThanOrEqual(Date.parse(note.createdAt));
    await expect(original.locator("time").last()).toHaveAttribute("datetime", saved.editedAt);

    const remove = original.getByRole("button", { name: "Delete note" });
    const confirmation = page.getByRole("dialog", { name: "Delete note?" });
    await remove.click();
    await expect(confirmation.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(confirmation).not.toBeVisible();
    await expect(remove).toBeFocused();
    await expect(entries).toHaveCount(2);

    await remove.click();
    await page.route(`**/leads/${items[0].id}/notes/${note.id}`, (route) => route.fulfill({
      status: 503, json: { error: { code: "SERVICE_UNAVAILABLE", message: "Try again shortly." } },
    }), { times: 1 });
    const confirmDelete = confirmation.getByRole("button", { name: "Delete note" });
    await confirmDelete.click();
    await expect(confirmation.getByRole("alert")).toHaveText("Try again shortly.");
    await confirmDelete.click();
    await expect(confirmation).not.toBeVisible();
    await expect(entries).toHaveCount(1);
    await expect(entries.first()).toContainText("Schedule a follow-up");
    expect((await context.request.delete(`${endpoint}/${note.id}`)).status()).toBe(404);
  });

  const columns = `${route}/lead-columns`;
  expect((await context.request.put(columns, { data: { columns: [`answer:${email.id}`, "status"] } })).status()).toBe(200);
  expect(await (await context.request.get(columns)).json()).toMatchObject({ selected: [`answer:${email.id}`, "status"], automatic: false });

  await test.step("Reorder hidden columns and change visibility", async () => {
    await page.goto(leadsPath);
    const toggle = page.locator("summary").filter({ hasText: "Columns" });
    await toggle.click();
    const list = page.getByRole("list", { name: "Table columns" });
    const rows = list.getByRole("listitem");
    await expect(rows).toHaveCount(5 + form.fields.length);
    await list.getByRole("button", { name: /^Reorder Read state,/ }).dragTo(rows.nth(1));
    await expect(rows.nth(1)).toHaveText("Read state");
    await list.getByRole("button", { name: "Show Source", pressed: false }).click();
    const privacy = page.getByRole("switch", { name: "Hide sensitive data" });
    await privacy.check();
    await page.getByRole("button", { name: "Save columns" }).click();
    await expect(page.getByRole("columnheader", { name: "Source" })).toBeVisible();

    await page.reload();
    await toggle.click();
    await expect(rows.nth(1)).toHaveText("Read state");
    await expect(privacy).toBeChecked();
    await expect(page.locator("tbody")).not.toContainText("visitor@example.test");
    await expect(page.getByRole("link", { name: "v***@example.test", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "v***@example.test", exact: true })).toBeVisible();
    await expect(rows.nth(1).getByRole("button", { name: "Show Read state", pressed: false })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Read state" })).toHaveCount(0);
    await expect(page.getByRole("columnheader", { name: "Source" })).toBeVisible();
  });

  const exported = await context.request.get(`${route}/leads/export?status=in_progress`);
  expect(exported.status()).toBe(200);
  expect(await exported.text()).toContain(`"'=1+1"`);
  expect(await exported.text()).not.toContain("Schedule a follow-up");
  const json = await context.request.get(`${route}/leads/export?format=json&status=in_progress`);
  expect(json.headers()["content-disposition"]).toContain('.json"');
  const exportedLeads = await json.json();
  expect(exportedLeads).toMatchObject([{ id: items[0].id, status: "in_progress", answers: items[0].answers }]);
  expect(exportedLeads[0]).not.toHaveProperty("notes");
  const empty = await context.request.get(`${route}/leads/export?format=json&status=closed`);
  expect(await empty.json()).toEqual([]);

  const xlsx = await context.request.get(`${route}/leads/export?format=xlsx&status=in_progress`);
  expect(xlsx.headers()["content-disposition"]).toContain('.xlsx"');
  const files = unzipSync(await xlsx.body());
  const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
  expect(sheet).toContain("visitor@example.test");
  expect(sheet).toContain(">=1+1</t>");
  expect(sheet).not.toContain("<f>");
  expect(sheet).not.toContain("Schedule a follow-up");
  expect((await context.request.get(`${route}/leads/export?format=xml`)).status()).toBe(422);
  const otherStatus = await context.request.get(`${route}/leads/export?status=closed`);
  expect(await otherStatus.text()).not.toContain("visitor@example.test");

  await test.step("Keep the form identity across page republication", async () => {
    expect((await context.request.post(`${route}/publish`, { data: { expectedRevision: revision + 1 } })).status()).toBe(200);
    expect((await context.request.post(`${publicApi}/submissions`, { data: { ...data, submissionId: randomUUID() } })).status()).toBe(200);
    const after = await (await context.request.get(`${route}/leads`)).json();
    const other = after.items.find((item: { id: string }) => item.id !== details.id);
    expect(await (await context.request.get(`${route}/leads/${other.id}`)).json()).toMatchObject({
      formHash: details.formHash, formPublishedAt: details.formPublishedAt,
    });
  });

  await test.step("Archive a lead, filter the archive and restore it", async () => {
    const id = items[0].id;
    const inquiry = page.getByRole("article");
    await page.goto(leadPath(id));
    await inquiry.getByRole("button", { name: "Status: In Progress" }).click();
    await inquiry.getByRole("button", { name: "Archived", exact: true }).click();
    await expect(inquiry.getByRole("button", { name: "Status: Archived" })).toBeVisible();
    await page.getByRole("link", { name: "Back to leads" }).click();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.getByRole("table").getByRole("button", { name: "Status: New", exact: true })).toBeVisible();

    const search = await context.request.get(`${route}/leads?search=visitor&read=read`);
    expect(await search.json()).toMatchObject({ total: 0, items: [] });
    const active = await context.request.get(`${route}/leads/export?format=json`);
    expect(await active.json()).toMatchObject([{ status: "new" }]);

    await page.getByRole("button", { name: "Status: Not archived" }).click();
    await page.getByRole("button", { name: "Archived", exact: true }).click();
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByRole("table").getByRole("button", { name: "Status: Archived", exact: true })).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(1);
    const archived = await context.request.get(`${route}/leads/export?format=json&status=archived`);
    expect(await archived.json()).toMatchObject([{ id, status: "archived" }]);

    await page.getByRole("link", { name: "v***@example.test", exact: true }).click();
    await expect(page).toHaveURL(`${origin}${leadPath(id)}?status=archived`);
    await inquiry.getByRole("button", { name: "Status: Archived" }).click();
    await inquiry.getByRole("button", { name: "In Progress", exact: true }).click();
    await expect(inquiry.getByRole("button", { name: "Status: In Progress" })).toBeVisible();
    await page.getByRole("link", { name: "Back to leads" }).click();
    await expect(page.getByRole("heading", { name: "No matching inquiries" })).toBeVisible();
    await page.getByRole("link", { name: "Clear filters" }).click();
    await expect(page.locator("tbody tr")).toHaveCount(2);
  });

  await test.step("Change a status in the table without opening or reading the inquiry", async () => {
    const table = page.getByRole("table", { name: "Page inquiries" });
    await table.getByRole("button", { name: "Status: New" }).click();
    await table.getByRole("button", { name: "Closed", exact: true }).click();
    await expect(table.getByRole("button", { name: "Status: Closed" })).toBeVisible();
    await expect(page).toHaveURL(`${origin}${leadsPath}`);
    await expect(page.getByText("1 unread", { exact: true })).toBeVisible();
    await expectUnreadBadges(1);
    const closed = await context.request.get(`${route}/leads?status=closed`);
    expect(await closed.json()).toMatchObject({ total: 1, items: [{ status: "closed", readAt: null }] });
  });

  await test.step("Select, archive and restore multiple inquiries", async () => {
    const stale = await context.request.patch(`${route}/leads`, {
      data: { ids: [items[0].id, randomUUID()], status: "archived" },
    });
    expect(stale.status()).toBe(409);
    const staleDelete = await context.request.delete(`${route}/leads`, { data: { ids: [items[0].id, randomUUID()] } });
    expect(staleDelete.status()).toBe(409);
    expect((await context.request.get(`${route}/leads/export?ids=invalid`)).status()).toBe(422);
    const selected = await context.request.get(`${route}/leads/export?format=json&ids=${items[0].id}`);
    expect(await selected.json()).toMatchObject([{ id: items[0].id }]);
    expect(await (await context.request.get(leadUrl)).json()).toMatchObject({ status: "in_progress" });

    const table = page.getByRole("table", { name: "Page inquiries" });
    const actions = page.getByRole("group", { name: "Selected inquiries" });
    const all = table.getByRole("checkbox", { name: "Select all inquiries on this page" });
    const first = table.locator("tbody tr").first();
    await first.hover();
    await first.getByRole("checkbox").check();
    await expect(actions).toContainText("1 selected");
    await expect(all).toHaveJSProperty("indeterminate", true);
    await actions.getByRole("button", { name: "Clear selection" }).click();
    await expect(actions).toHaveCount(0);
    const start = await first.getByRole("checkbox").boundingBox();
    const end = await table.locator("tbody tr").last().getByRole("checkbox").boundingBox();
    if (!start || !end) throw new Error("Expected two inquiry checkboxes");
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(actions).toContainText("2 selected");
    await expect(all).toBeChecked();
    await actions.getByRole("button", { name: "Mark as read", exact: true }).click();
    await expect(page.getByText("0 unread", { exact: true })).toBeVisible();
    await expectUnreadBadges(0);
    await expect(table.locator('tbody th[data-read="true"]')).toHaveCount(2);
    await all.check();
    await actions.getByRole("button", { name: "Mark as unread" }).click();
    await expect(page.getByText("2 unread", { exact: true })).toBeVisible();
    await expectUnreadBadges(2);
    await expect(table.locator('tbody th[data-read="false"]')).toHaveCount(2);
    await all.check();
    await expect(actions).toContainText("2 selected");
    const more = actions.getByRole("button", { name: "More actions" });
    await more.click();
    for (const format of ["csv", "json", "xlsx"]) {
      const href = await actions.getByRole("link", { name: `Export ${format.toUpperCase()}` }).getAttribute("href");
      const params = new URL(href!, origin).searchParams;
      expect(params.get("format")).toBe(format);
      expect(params.get("ids")?.split(",")).toHaveLength(2);
    }
    await actions.getByRole("button", { name: "Delete", exact: true }).click();
    const confirm = page.getByRole("dialog", { name: "Delete 2 inquiries?" });
    await expect(confirm).toContainText("internal notes");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(actions).toContainText("2 selected");
    await more.click();
    await actions.getByRole("button", { name: "Archive", exact: true }).click();
    await expect(page.getByRole("heading", { name: "No inquiries in the inbox" })).toBeVisible();
    await expectUnreadBadges(0);

    await page.goto(`${leadsPath}?status=archived`);
    await expect(table.getByRole("button", { name: "Status: Archived" })).toHaveCount(2);
    await expect(page.getByText("0 unread", { exact: true })).toBeVisible();
    await all.check();
    await actions.getByRole("button", { name: "Change status" }).click();
    await actions.getByRole("button", { name: "In Progress" }).click();
    await expect(page.getByRole("heading", { name: "No matching inquiries" })).toBeVisible();
    const restored = await context.request.get(`${route}/leads?status=in_progress`);
    expect(await restored.json()).toMatchObject({ total: 2 });
  });

  await test.step("Cancel and confirm inquiry deletion", async () => {
    await page.goto(`/dashboard/${organizationId}/pages/${pageId}/leads/${items[0].id}?status=in_progress`);
    await expect(page).toHaveURL(`${origin}${leadPath(items[0].id)}?status=in_progress`);
    await expectUnreadBadges(1);
    const remove = page.getByRole("button", { name: "Delete inquiry" });
    const confirmation = page.getByRole("dialog", { name: "Delete inquiry?" });
    await remove.click();
    await expect(confirmation).toContainText("internal notes");
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmation).not.toBeVisible();
    expect((await context.request.get(leadUrl)).status()).toBe(200);

    await remove.click();
    await confirmation.getByRole("button", { name: "Delete inquiry" }).click();
    await expect(page).toHaveURL(`${origin}${leadsPath}?status=in_progress`);
    expect((await context.request.get(leadUrl)).status()).toBe(404);
  });

  const [submission, unpublish] = await Promise.all([
    context.request.post(`${publicApi}/submissions`, { data: { ...data, submissionId: randomUUID() } }),
    context.request.post(`${route}/unpublish`),
  ]);
  expect([200, 404, 409]).toContain(submission.status());
  expect(unpublish.status()).toBe(200);
  expect((await context.request.post(`${publicApi}/submissions`, { data })).status()).toBe(404);
});

test("collects consented views across pages and stops after withdrawal", async ({ context, browser }) => {
  test.setTimeout(60000);
  const { organizationId, page: dashboard } = await register(context);
  const api = `/api/organizations/${organizationId}`;
  const slugs = [`traffic-one-${randomUUID()}`, `traffic-two-${randomUUID()}`];
  for (const [index, slug] of slugs.entries()) {
    const draft = await context.request.post(`${api}/pages`, { data: { name: `Traffic page ${index + 1}`, type: "Personal", requestId: randomUUID() } });
    expect(draft.status()).toBe(201);
    const { id } = await draft.json();
    expect((await context.request.post(`${api}/pages/${id}/publish`, { data: { expectedRevision: 1, slug } })).status()).toBe(200);
  }
  const guest = await browser.newContext({ baseURL: origin });
  try {
    const visitor = await guest.newPage();
    const endpoint = (slug: string) => `/api/public/pages/${slug}/events`;
    const syntheticView = (slug: string) => {
      const id = randomUUID();
      return guest.request.post(endpoint(slug), { timeout: 8000, data: { type: "view", eventId: id, pageViewId: id, publicationVersion: 1 } });
    };
    async function report() {
      const result = await context.request.get(`${api}/analytics?range=7`, { timeout: 8000 });
      expect(result.status()).toBe(200);
      return result.json();
    }
    await test.step("Decline measurement until consent is granted", async () => {
      const opened = await visitor.goto(`/p/${slugs[0]}?utm_source=Newsletter`, { waitUntil: "domcontentloaded", timeout: 10000 });
      expect(opened?.status()).toBe(200);
      expect(await (await syntheticView(slugs[0])).json()).toEqual({ recorded: false });
    });
    await test.step("Grant consent and record the first view", async () => {
      const allow = visitor.getByRole("complementary", { name: "Page analytics" }).getByRole("button", { name: "Allow page analytics", exact: true });
      await expect(allow).toBeVisible();
      const [, viewed] = await Promise.all([
        visitor.waitForResponse((response) => response.url().endsWith("/api/public/pages/consent"), { timeout: 10000 })
          .then(async (response) => {
            expect(response.status()).toBe(200);
            expect(await response.json()).toEqual({ granted: true });
          }),
        visitor.waitForResponse((response) => response.url().endsWith(endpoint(slugs[0])), { timeout: 12000 }),
        allow.click({ timeout: 8000 }),
      ]);
      expect((await guest.cookies()).some((cookie) => cookie.name === "taplify_page_analytics")).toBe(true);
      expect(viewed.status()).toBe(200);
      // The collector uses keepalive, so the report is the durable receipt for a browser view.
      await expect.poll(async () => (await report()).report.totals.views).toBe(1);
      const payload = viewed.request().postDataJSON();
      expect(payload).toMatchObject({ type: "view", eventId: expect.any(String) });
      const repeated = await guest.request.post(endpoint(slugs[0]), { data: payload, timeout: 8000 });
      expect(await repeated.json()).toEqual({ recorded: true });
      expect((await report()).report.totals.views).toBe(1);
    });
    await test.step("Record the second view and withdraw consent", async () => {
      const [second] = await Promise.all([
        visitor.waitForResponse((response) => response.url().endsWith(endpoint(slugs[1])), { timeout: 12000 }),
        visitor.goto(`/p/${slugs[1]}`, { waitUntil: "domcontentloaded", timeout: 10000 }),
      ]);
      expect(second.status()).toBe(200);
      await expect.poll(async () => (await report()).report.totals.views).toBe(2);
      await visitor.getByRole("button", { name: "Page analytics settings", exact: true }).click({ timeout: 8000 });
      const settings = visitor.getByRole("dialog", { name: "Page analytics settings" });
      await settings.getByRole("button", { name: "Decline page analytics", exact: true }).click({ timeout: 8000 });
      await expect(settings).not.toBeVisible();
      expect(await (await syntheticView(slugs[1])).json()).toEqual({ recorded: false });
    });
    await test.step("Verify the organization report", async () => {
      expect(await report()).toMatchObject({
        report: { totals: { views: 2, uniqueVisitors: 1 }, campaigns: [{ label: "Newsletter", count: 1 }] },
      });
      await dashboard.goto(`/dashboard/${organizationId}/analytics?range=7`, { waitUntil: "domcontentloaded", timeout: 10000 });
      await expect(dashboard).toHaveURL(`${origin}${organizationPath(organizationId)}/analytics?range=7`);
      await expect(dashboard.getByRole("heading", { name: "Organization analytics" })).toBeVisible();
    });
  } finally {
    await guest.close().catch(() => {});
  }
});

async function mailLink(email: string, subject: string): Promise<string> {
  const mailbox = process.env.TAPLIFY_TEST_MAILBOX;
  if (!mailbox) throw new Error("The dashboard test mailbox is unavailable.");
  let link: string | undefined;
  await expect.poll(async () => {
    const messages = (await readFile(mailbox, "utf8").catch(() => "")).split("\n").filter(Boolean)
      .map((line) => JSON.parse(line) as { to: string[]; subject: string; text: string });
    const message = messages.reverse().find((item) => item.to.includes(email) && item.subject.includes(subject));
    link = message?.text.match(/https?:\/\/[^\s]+/)?.[0];
    return Boolean(link);
  }).toBe(true);
  if (!link) throw new Error("The expected email was not captured.");
  return link;
}

test("verifies invitation recipients, enforces roles, and revokes access", async ({ context, browser }) => {
  test.skip(!process.env.TAPLIFY_TEST_MAILBOX, "Requires the test mail transport");
  test.setTimeout(90000);
  await register(context);
  const created = await context.request.post("/api/organizations", { data: { name: "Dashboard team" } });
  expect(created.status(), await created.text()).toBe(201);
  const { id: organizationId } = await created.json();
  const base = `/api/organizations/${organizationId}`;
  const draft = await context.request.post(`${base}/pages`, {
    data: { name: "Team page", type: "Personal", requestId: randomUUID() },
  });
  expect(draft.status()).toBe(201);
  const { id: pageId } = await draft.json();
  const pageEndpoint = `${base}/pages/${pageId}`;
  const editor = await browser.newContext({ baseURL: origin });
  const operator = await browser.newContext({ baseURL: origin });
  try {
    const editing = await register(editor);
    const operating = await register(operator);
    async function invite(email: string, role: "editor" | "operator") {
      const response = await context.request.post(`${base}/invitations`, { data: { email, role, requestId: randomUUID() } });
      expect(response.status(), await response.text()).toBe(201);
      return (await response.json()).id as string;
    }
    const editorId = await invite(editing.email, "editor");
    const editorEndpoint = `/api/organization-invitations/${editorId}`;
    expect((await operator.request.post(`${editorEndpoint}/accept`)).status()).toBe(404);
    expect((await editor.request.post(`${editorEndpoint}/accept`)).status()).toBe(403);

    const outdated = await invite(operating.email, "operator");
    const teamLead = {
      _id: randomUUID(), organizationId, pageId, submittedAt: new Date(), status: "new", formVersion: 1, answers: [],
    };
    const mongo = await dashboardTestDatabase();
    try {
      await mongo.db("taplify_dashboard_test").collection<typeof teamLead>("leads").insertOne(teamLead);
      await mongo.db("taplify_dashboard_test").collection<{ _id: string; expiresAt: Date }>("organization_invitations")
        .updateOne({ _id: outdated }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    } finally {
      await mongo.close();
    }
    await operating.page.goto(`/dashboard/invitations/${outdated}`);
    await expect(operating.page).toHaveURL(`${origin}${invitationPath(outdated)}`);
    await expect(operating.page.getByText("This invitation expired.")).toBeVisible();
    const revoked = await invite(operating.email, "operator");
    expect((await context.request.post(`${base}/invitations/${revoked}/revoke`)).status()).toBe(200);
    await operating.page.goto(`/dashboard/invitations/${revoked}`);
    await expect(operating.page.getByText("This invitation was revoked.")).toBeVisible();
    const operatorId = await invite(operating.email, "operator");

    for (const [recipient, id] of [[editing, editorId], [operating, operatorId]] as const) {
      const inviteUrl = await mailLink(recipient.email, "invited");
      expect(new URL(inviteUrl).pathname).toBe(invitationPath(id));
      await recipient.page.goto(inviteUrl);
      await recipient.page.getByRole("button", { name: "Send verification email" }).click();
      await expect(recipient.page.getByText("Open the link in your verification email")).toBeVisible();
      await recipient.page.goto(await mailLink(recipient.email, "Verify"));
      await recipient.page.getByRole("button", { name: "Accept invitation" }).click();
      await expect(recipient.page).toHaveURL(`${origin}${organizationPath(organizationId)}`);
    }

    await editing.page.goto(leadPath(teamLead._id));
    await expect(editing.page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await operating.page.goto(leadPath(teamLead._id));
    await expect(operating.page.getByRole("link", { name: "Back to leads" })).toHaveAttribute("href", `${pagePath(pageId)}/leads`);
    await expect(operating.page.getByRole("button", { name: "Select organization" })).toContainText("Dashboard team");
    expect((await editor.request.get(pageEndpoint)).status()).toBe(200);
    expect((await editor.request.post(`${pageEndpoint}/publish`, { data: { expectedRevision: 1, slug: "editor-publish" } })).status()).toBe(403);
    expect((await editor.request.get(`${pageEndpoint}/leads`)).status()).toBe(403);
    const archive = { data: { ids: [teamLead._id], status: "archived" } };
    expect((await editor.request.patch(`${pageEndpoint}/leads`, archive)).status()).toBe(403);
    const selection = { ids: [teamLead._id] };
    expect((await operator.request.patch(`${pageEndpoint}/leads`, { data: { ...selection, read: true } })).status()).toBe(200);
    expect((await operator.request.delete(`${pageEndpoint}/leads`, { data: selection })).status()).toBe(403);
    expect((await operator.request.get(`${pageEndpoint}/leads/export?ids=${teamLead._id}`)).status()).toBe(403);
    expect((await operator.request.patch(`${pageEndpoint}/leads`, archive)).status()).toBe(200);
    const missingNotes = `${pageEndpoint}/leads/${randomUUID()}/notes`;
    expect((await editor.request.post(missingNotes, { data: { text: "Test" } })).status()).toBe(403);
    expect((await operator.request.post(missingNotes, { data: { text: "Test" } })).status()).toBe(404);
    expect((await operator.request.get(`${pageEndpoint}/leads`)).status()).toBe(200);
    expect((await operator.request.get(`${base}/analytics`)).status()).toBe(200);
    expect((await operator.request.get(`${pageEndpoint}/leads/export`)).status()).toBe(403);
    expect((await operator.request.get(pageEndpoint)).status()).toBe(403);
    expect((await editor.request.post(`${editorEndpoint}/accept`)).status()).toBe(200);

    const members = await (await context.request.get(`${base}/members`)).json() as { id: string; email: string }[];
    const membership = members.find((member) => member.email === editing.email);
    expect(membership).toBeDefined();
    expect((await context.request.patch(`${base}/members/${membership?.id}`, { data: { role: "operator" } })).status()).toBe(200);
    expect((await editor.request.get(pageEndpoint)).status()).toBe(403);
    expect((await editor.request.get(`${base}/analytics`)).status()).toBe(200);

    await test.step("Only authors can edit notes and owners can delete other members' notes", async () => {
      const endpoint = `${pageEndpoint}/leads/${teamLead._id}/notes`;
      const add = async () => {
        const response = await operator.request.post(endpoint, { data: { text: "Contacted" } });
        expect(response.status()).toBe(201);
        return `${endpoint}/${(await response.json()).id}`;
      };
      const note = await add();
      const edit = { data: { text: "Updated" } };
      expect((await context.request.patch(note, edit)).status()).toBe(403);
      expect((await editor.request.patch(note, edit)).status()).toBe(403);
      expect((await editor.request.delete(note)).status()).toBe(403);
      expect((await operator.request.patch(note, edit)).status()).toBe(200);
      expect((await operator.request.delete(note)).status()).toBe(200);
      expect((await context.request.delete(await add())).status()).toBe(200);
    });

    expect((await context.request.delete(`${base}/members/${membership?.id}`)).status()).toBe(200);
    expect((await editor.request.get(`${base}/analytics`)).status()).toBe(404);
    expect((await editor.request.post(`${editorEndpoint}/accept`)).status()).toBe(409);
  } finally {
    await editor.close();
    await operator.close();
  }
});

test("keeps filters when deleting the last page of selected inquiries", async ({ context }) => {
  const { organizationId, page } = await register(context);
  const created = await context.request.post(`/api/organizations/${organizationId}/pages`, {
    data: { name: "Pagination", type: "Personal", requestId: randomUUID() },
  });
  expect(created.status()).toBe(201);
  const { id: pageId } = await created.json();
  const records = Array.from({ length: 100 }, (_, index) => ({
    _id: randomUUID(), organizationId, pageId, status: "new", submittedAt: new Date(Date.now() - index * 1000),
    formVersion: 1, answers: [], source: index < 27 ? "pagination" : "other",
  }));
  const mongo = await dashboardTestDatabase();
  try {
    await mongo.db("taplify_dashboard_test").collection<typeof records[number]>("leads").insertMany(records);
  } finally {
    await mongo.close();
  }

  const inbox = `${pagePath(pageId)}/leads?search=pagination&read=unread`;
  await page.goto(inbox);
  for (const name of ["Projects", "Page sections"]) {
    const link = page.getByRole("navigation", { name }).getByRole("link", { name: /^Leads/ });
    await expect(link.getByText("99+", { exact: true })).toBeVisible();
  }
  await expect(page.getByText("27 inquiries (25 shown)", { exact: true })).toBeVisible();
  const pages = page.getByRole("navigation", { name: "Inquiry pages" });
  await expect(pages.getByRole("button", { name: "Previous page" })).toBeDisabled();
  await pages.getByRole("link", { name: "Page 2" }).click();
  await expect(page).toHaveURL(`${origin}${inbox}&page=2`);
  await expect(pages.getByRole("link", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("27 inquiries (2 shown)", { exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: "Select all inquiries on this page" }).check();
  const actions = page.getByRole("group", { name: "Selected inquiries" });
  await actions.getByRole("button", { name: "More actions" }).click();
  await actions.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog", { name: "Delete 2 inquiries?" }).getByRole("button", { name: "Delete 2 inquiries" }).click();
  await expect(page).toHaveURL(`${origin}${inbox}`);
  await expect(page.getByText("25 inquiries (25 shown)", { exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Page sections" }).getByText("98", { exact: true })).toBeVisible();
  await expect(pages).toHaveCount(0);
});
