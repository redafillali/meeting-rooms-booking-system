import { AcceptInvitationForm } from '@/features/users/components/accept-invitation-form';

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <AcceptInvitationForm token={token} />
    </main>
  );
}
