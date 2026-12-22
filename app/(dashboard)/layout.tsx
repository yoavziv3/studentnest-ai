import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { TopNav } from "@/components/layout/top-nav";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const unread = await prisma.notification.count({ where: { userId: user.id, readAt: null } });
  return (
    <>
      <TopNav userName={user.name} unread={unread} />
      <main className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 py-8 flex-1">{children}</main>
      <footer className="mx-auto w-full max-w-[1440px] px-6 py-6 text-xs text-ink-500 flex flex-wrap gap-x-4 gap-y-1">
        <span>StudentNest AI · פרויקט קורס יסודות מערכות מידע</span>
        <span>ה-AI מציע, אתם מאשרים. האתר אינו שולח הודעות בשמכם.</span>
      </footer>
    </>
  );
}
