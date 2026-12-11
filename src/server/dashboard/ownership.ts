import "server-only";
import { z } from "zod";
import { getAuth } from "@/server/auth";
import { getMembershipModel, getOrganizationModel } from "@/server/db/models/organization";
import { connectMongoose } from "@/server/db/mongoose";
import { DashboardError, validate } from "./errors";
import { requireTeamOwner } from "./invitations";
import { accountDeleted, lifecycleDb, withLifecycleLock } from "./lifecycle";

export async function transferOwnership(actorId: string, organizationId: string, raw: unknown) {
  const { memberId, confirmation, requestId } = validate(z.object({ memberId: z.string().min(1).max(128), confirmation: z.string().max(45), requestId: z.uuid() }), raw);
  const db = await lifecycleDb();
  const transfers = db.collection<{ _id: string; actorId: string; organizationId: string; memberId: string }>("ownership_transfers");
  const prior = await transfers.findOne({ _id: requestId });
  if (prior) {
    if (prior.actorId !== actorId || prior.organizationId !== organizationId || prior.memberId !== memberId) throw new DashboardError(409, "TRANSFER_CONFLICT", "This transfer request has already been used.");
    return { transferred: true };
  }
  const organization = await requireTeamOwner(actorId, organizationId);
  if (confirmation !== organization.name) throw new DashboardError(422, "NAME_MISMATCH", "Enter the organization name exactly as shown.");
  return withLifecycleLock("user:" + memberId, async () => {
    const recipient = await (await (await getAuth()).$context).internalAdapter.findUserById(memberId);
    if (!recipient || memberId === actorId || await accountDeleted(memberId)) throw new DashboardError(422, "INVALID_MEMBER", "Choose an active member of this organization.");
    const mongoose = await connectMongoose();
    await mongoose.connection.transaction(async (session) => {
      const org = await getOrganizationModel().findOneAndUpdate({ _id: organizationId, personalOwnerId: { $exists: false } }, { $set: { name: organization.name } }, { session }).lean();
      if (!org) throw new DashboardError(409, "TRANSFER_CONFLICT", "This organization changed.");
      const promoted = await getMembershipModel().updateOne({ organizationId, userId: memberId, role: { $in: ["editor", "operator"] } }, { $set: { role: "owner" } }, { session });
      const demoted = await getMembershipModel().updateOne({ organizationId, userId: actorId, role: "owner" }, { $set: { role: "editor" } }, { session });
      if (!promoted.modifiedCount || !demoted.modifiedCount) throw new DashboardError(409, "TRANSFER_CONFLICT", "Membership changed. Reload before transferring ownership.");
      // The receipt commits with both role changes using the same MongoDB transaction.
      await mongoose.connection.db!.collection<{ _id: string; actorId: string; organizationId: string; memberId: string }>("ownership_transfers").insertOne({ _id: requestId, actorId, organizationId, memberId }, { session });
    });
    return { transferred: true };
  });
}
