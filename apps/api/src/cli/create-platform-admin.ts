/**
 * Crée (ou promeut) le gestionnaire de la plateforme, celui qui crée les écoles.
 *
 *   pnpm --filter @ecole/api platform:admin --email moi@exemple.bj --name "Prénom NOM"
 *   pnpm --filter @ecole/api platform:admin --phone 0197000000 --name "Prénom NOM"
 *
 * - Compte inexistant : il est créé avec un mot de passe provisoire, affiché une seule fois.
 * - Compte existant : il reçoit le rôle de gestionnaire, son mot de passe ne change pas.
 */
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { normalizeBeninPhone, BENIN_PHONE_REGEX, uuidv7 } from '@ecole/shared';
import { PrismaClient } from '../generated/prisma/client.js';
import { generateTemporaryPassword, hashPassword } from '../auth/password.js';
import { audit } from '../audit/audit.js';

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const { values } = parseArgs({
    options: { email: { type: 'string' }, phone: { type: 'string' }, name: { type: 'string' } },
  });
  const email = values.email?.trim().toLowerCase() || null;
  const phone = values.phone ? normalizeBeninPhone(values.phone) : null;
  if (!email && !phone) throw new Error('Indiquez --email ou --phone');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('E-mail invalide');
  if (phone && !BENIN_PHONE_REGEX.test(phone))
    throw new Error('Téléphone invalide (format 01 XX XX XX XX)');

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL manquant');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    const existing = await prisma.user.findFirst({
      where: { OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] },
    });
    if (existing) {
      await prisma.user.update({ where: { id: existing.id }, data: { isPlatformAdmin: true } });
      await audit(prisma, {
        schoolId: null,
        userId: null, // action en ligne de commande, sur le serveur
        byPlatform: true,
        action: 'platform.admin_grant',
        entity: 'user',
        entityId: existing.id,
        entityLabel: existing.fullName,
        newValue: { via: 'cli', login: email ?? phone },
      });
      console.log(
        `✔ ${existing.fullName} est maintenant gestionnaire de la plateforme (mot de passe inchangé).`,
      );
      return;
    }
    const name = values.name?.trim();
    if (!name || name.length < 2) throw new Error('Indiquez --name pour un nouveau compte');
    const temporaryPassword = generateTemporaryPassword();
    const id = uuidv7();
    await prisma.user.create({
      data: {
        id,
        fullName: name,
        email,
        phone,
        passwordHash: await hashPassword(temporaryPassword),
        mustChangePassword: true,
        isPlatformAdmin: true,
      },
    });
    await audit(prisma, {
      schoolId: null,
      userId: null,
      byPlatform: true,
      action: 'platform.admin_create',
      entity: 'user',
      entityId: id,
      entityLabel: name,
      newValue: { via: 'cli', login: email ?? phone },
    });
    console.log(`✔ Compte gestionnaire créé pour ${name}.`);
    console.log(`  Identifiant : ${email ?? phone}`);
    console.log(
      `  Mot de passe provisoire : ${temporaryPassword}  (à changer à la première connexion)`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`✘ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
