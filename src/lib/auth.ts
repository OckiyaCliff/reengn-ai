import dns from "node:dns";
import net from "node:net";
import { NextAuthOptions } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { grantTrialIfEligible, ensureBalance } from "./ledger";

dns.setDefaultResultOrder("ipv4first");
net.setDefaultAutoSelectFamily(false);

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma) as any,
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      allowDangerousEmailAccountLinking: true,
      httpOptions: {
        timeout: 15000,
      },
    }),
    CredentialsProvider({
      name: "Email",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email.toLowerCase() },
        });

        if (!user || !user.passwordHash) return null;

        const valid = await bcrypt.compare(
          credentials.password,
          user.passwordHash
        );
        if (!valid) return null;

        if (user.status === "SUSPENDED" || user.status === "CLOSED") {
          throw new Error("Account suspended or closed");
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
          status: user.status,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
        token.role = (user as any).role;
        token.status = (user as any).status;
      } else if (token.id && trigger === "update") {
        const fresh = await prisma.user.findUnique({
          where: { id: String(token.id) },
          select: { role: true, status: true, name: true },
        });
        if (fresh) {
          token.role = fresh.role;
          token.status = fresh.status;
          token.name = fresh.name;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).role = token.role;
        (session.user as any).status = token.status;
      }
      return session;
    },
    async signIn({ user, account }) {
      if (user.email) {
        const existing = await prisma.user.findUnique({
          where: { email: user.email.toLowerCase() },
        });
        if (existing && (existing.status === "SUSPENDED" || existing.status === "CLOSED")) {
          return false;
        }
        if (account?.provider === "google" && existing && !existing.trialUsedAt) {
          await ensureBalance(existing.id);
          await grantTrialIfEligible(existing.id);
        }
      }
      return true;
    },
  },
  events: {
    async createUser({ user }) {
      // Grant trial on OAuth registration
      if (user.id) {
        await ensureBalance(user.id);
        await grantTrialIfEligible(user.id);
      }
    },
  },
};

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email?: string | null;
      name?: string | null;
      image?: string | null;
      role?: string;
      status?: string;
    };
  }
}
