import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import type { AuditPage } from '@ecole/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { CurrentUser, PlatformAdmin, RequirePermissions } from '../auth/decorators.js';
import type { SessionUser } from '../auth/auth.types.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { schoolOf } from '../access/roles.service.js';
import type { Prisma } from '../generated/prisma/client.js';

const PAGE_SIZE = 50;
const querySchema = z.object({ cursor: z.string().uuid().optional() });
type AuditQuery = z.infer<typeof querySchema>;

async function readPage(
  prisma: PrismaService,
  where: Prisma.AuditLogWhereInput,
  cursor?: string,
): Promise<AuditPage> {
  const rows = await prisma.auditLog.findMany({
    where,
    include: { user: { select: { fullName: true } }, school: { select: { name: true } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = rows.slice(0, PAGE_SIZE);
  return {
    entries: page.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      action: r.action,
      entity: r.entity,
      entityLabel: r.entityLabel,
      actor: r.user ? { name: r.user.fullName, platform: r.byPlatform } : null,
      schoolName: r.school?.name ?? null,
      oldValue: r.oldValue,
      newValue: r.newValue,
      ipAddress: r.ipAddress,
      userAgent: r.userAgent,
    })),
    nextCursor: rows.length > PAGE_SIZE ? (page.at(-1)?.id ?? null) : null,
  };
}

/** Journal de l'école active : actions de son personnel et actions de la plateforme sur l'école. */
@Controller('audit')
export class SchoolAuditController {
  constructor(private readonly prisma: PrismaService) {}

  @RequirePermissions('audit.view')
  @Get()
  list(
    @CurrentUser() user: SessionUser,
    @Query(new ZodValidationPipe(querySchema)) query: AuditQuery,
  ): Promise<AuditPage> {
    return readPage(this.prisma, { schoolId: schoolOf(user) }, query.cursor);
  }
}

/** Journal de la plateforme : actions des gestionnaires et événements hors école (connexions échouées…). */
@PlatformAdmin()
@Controller('platform/audit')
export class PlatformAuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list(@Query(new ZodValidationPipe(querySchema)) query: AuditQuery): Promise<AuditPage> {
    return readPage(this.prisma, { OR: [{ byPlatform: true }, { schoolId: null }] }, query.cursor);
  }
}
