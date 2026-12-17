import { Prisma, Role } from '@prisma/client';
import { prisma } from '../db';

// Use the same visibility as the ticket list for related detail endpoints.
export function ticketReadScope(user: { userId: string; role: string }): Prisma.IncidentTicketWhereInput {
  if (user.role === Role.BMB) return { deletedAt: null };
  if (user.role === Role.RESIDENT) return { deletedAt: null, residentId: user.userId };
  if (user.role === Role.TECHNICIAN) return { deletedAt: null, assignedTechId: user.userId };
  return { id: { in: [] } };
}

// Hold the ticket row until dependent writes commit, so they serialize with soft deletion.
export async function lockActiveIncidentTicket(tx: Prisma.TransactionClient, ticketId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "IncidentTicket" WHERE id = ${ticketId} AND "deletedAt" IS NULL FOR UPDATE
  `;
  return rows.length === 1;
}

export function withActiveIncidentTicket<T>(
  ticketId: string,
  write: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T | null> {
  return prisma.$transaction(async (tx) => {
    if (!await lockActiveIncidentTicket(tx, ticketId)) return null;
    return write(tx);
  });
}
