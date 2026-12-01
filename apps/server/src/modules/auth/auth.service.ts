/**
 * Admin sign-up and login.
 *
 * Signing up creates a new workspace (the business) and its first admin in
 * one transaction, so there is never a workspace without an owner.
 */
import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import { hashPassword, signAdminToken, verifyPassword } from "../../lib/auth.js";
import { conflict, unauthorized } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

/** Public view of an admin and their workspace (never includes the password hash). */
const adminSelect = {
  id: true,
  email: true,
  name: true,
  createdAt: true,
  workspace: { select: { id: true, name: true, widgetKey: true, handoffEmail: true } },
} satisfies Prisma.AdminUserSelect;

export type AdminProfile = Prisma.AdminUserGetPayload<{ select: typeof adminSelect }>;

export interface AuthResult {
  token: string;
  admin: AdminProfile;
}

/**
 * A bcrypt hash of a random string, created once at startup. Comparing against
 * it when the email doesn't exist keeps login timing the same, so attackers
 * can't use response time to discover which emails are registered.
 */
const dummyHash = hashPassword(randomUUID());

export async function register(input: RegisterInput): Promise<AuthResult> {
  const passwordHash = await hashPassword(input.password);

  try {
    const admin = await prisma.adminUser.create({
      data: {
        email: input.email,
        name: input.name,
        passwordHash,
        // The signing-up admin's email is the default handoff address.
        workspace: { create: { name: input.businessName, handoffEmail: input.email } },
      },
      select: adminSelect,
    });
    return { token: signAdminToken({ sub: admin.id, workspaceId: admin.workspace.id }), admin };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw conflict("An account with this email already exists");
    }
    throw error;
  }
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await prisma.adminUser.findUnique({
    where: { email: input.email },
    select: { ...adminSelect, passwordHash: true },
  });

  const passwordOk = await verifyPassword(input.password, user?.passwordHash ?? (await dummyHash));
  if (!user || !passwordOk) throw unauthorized("Incorrect email or password");

  const admin: AdminProfile = {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
    workspace: user.workspace,
  };
  return { token: signAdminToken({ sub: admin.id, workspaceId: admin.workspace.id }), admin };
}

export function getProfile(adminId: string): Promise<AdminProfile | null> {
  return prisma.adminUser.findUnique({ where: { id: adminId }, select: adminSelect });
}

/** Signs a token for an existing admin, e.g. the one-click demo account. */
export async function authResultFor(adminId: string): Promise<AuthResult> {
  const admin = await getProfile(adminId);
  if (!admin) throw unauthorized("Account not found");
  return { token: signAdminToken({ sub: admin.id, workspaceId: admin.workspace.id }), admin };
}
